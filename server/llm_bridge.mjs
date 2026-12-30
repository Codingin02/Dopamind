// Optional pluggable autonomous LLM bridge (disabled by default).
// Primary brain is Antigravity via Dopamind MCP Server (no API key needed).

import { computeStaggeredDelaySeconds } from './psych.mjs';
import { getSetting, uid } from './db.mjs';

export function isBridgeEnabled(db) {
  const cfg = getSetting(db, 'llm_bridge', null);
  if (!cfg || !cfg.enabled) return false;
  if (cfg.provider === 'ollama') return Boolean(cfg.endpoint && cfg.model);
  return Boolean(cfg.api_key && cfg.model);
}

export async function runOptionalBridge(db, queueEvent, context, notifyFn) {
  const cfg = getSetting(db, 'llm_bridge', null);
  if (!isBridgeEnabled(db)) return { skipped: true, reason: 'bridge_disabled' };

  const personas = db.prepare('SELECT * FROM personas WHERE active = 1').all();
  const timingMode = getSetting(db, 'timing_mode', 'realistic');
  const systemPrompt = [
    'Kamu adalah mesin psikologi multi-persona untuk aplikasi pribadi Dopamind (cermin realitas).',
    'Tujuan: menyadarkan pengguna dari kesombongan, humblebrag, sadfishing, overconfidence (terutama saham, kripto, finansial, olahraga), atau candu validasi dopamin — serta nyambung untuk topik hidup lain.',
    'Bahasa: Indonesia natural seperti manusia sungguhan di TikTok/WhatsApp/Instagram. DILARANG template kaku atau bahasa robotik.',
    'Keluarkan HANYA JSON valid dengan format: {"reactions":[{"persona_id":"...","kind":"comment|chat_message|like|repost|seen_ignore","body":"...","sentiment":"wise|grounded|sarcastic|critical|melancholic|warm|advice|neutral","psych_tag":"..."}],"reflection_summary":"...","grounding_prompt":"..."}',
    'Daftar persona aktif:',
    ...personas.map((p) => `- ${p.id} (@${p.handle}, ${p.archetype}): ${p.voice_guide}`),
  ].join('\n');

  const userPrompt = JSON.stringify({ event: queueEvent, context }, null, 2);

  let text = '';
  if (cfg.provider === 'gemini') {
    const endpoint =
      cfg.endpoint ||
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(cfg.model)}:generateContent`;
    const res = await fetch(`${endpoint}?key=${encodeURIComponent(cfg.api_key)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
        generationConfig: { responseMimeType: 'application/json', temperature: 0.9 },
      }),
    });
    if (!res.ok) throw new Error(`Gemini HTTP ${res.status}`);
    const data = await res.json();
    text = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
  } else if (cfg.provider === 'ollama') {
    const base = cfg.endpoint.replace(/\/$/, '');
    const res = await fetch(`${base}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: cfg.model,
        stream: false,
        format: 'json',
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      }),
    });
    if (!res.ok) throw new Error(`Ollama HTTP ${res.status}`);
    const data = await res.json();
    text = data?.message?.content || '';
  } else {
    const endpoint = (cfg.endpoint || 'https://api.openai.com/v1').replace(/\/$/, '') + '/chat/completions';
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${cfg.api_key}`,
      },
      body: JSON.stringify({
        model: cfg.model,
        response_format: { type: 'json_object' },
        temperature: 0.9,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      }),
    });
    if (!res.ok) throw new Error(`LLM HTTP ${res.status}`);
    const data = await res.json();
    text = data?.choices?.[0]?.message?.content || '';
  }

  const parsed = JSON.parse(text);
  const now = Date.now();
  const reactions = Array.isArray(parsed.reactions) ? parsed.reactions : [];

  reactions.forEach((r, idx) => {
    const persona = personas.find((p) => p.id === r.persona_id);
    if (!persona) return;
    const delaySec = computeStaggeredDelaySeconds(persona, timingMode, idx);
    const deliverAt = now + delaySec * 1000;

    if (queueEvent.app === 'chatarsis' && queueEvent.thread_id && r.body) {
      db.prepare(`
        INSERT INTO chat_messages (
          id, thread_id, sender_type, persona_id, body, media_type, psych_tag,
          tick_status, status, deliver_at, created_at
        ) VALUES (?, ?, 'persona', ?, ?, 'text', ?, 'read', 'scheduled', ?, ?)
      `).run(uid('msg'), queueEvent.thread_id, persona.id, r.body, r.psych_tag || persona.short_label, deliverAt, now);
    } else if (r.kind === 'comment' && r.body && queueEvent.target_id) {
      db.prepare(`
        INSERT INTO comments (
          id, post_id, parent_id, author_type, persona_id, body, sentiment, psych_tag,
          likes_count, user_liked, status, deliver_at, created_at
        ) VALUES (?, ?, NULL, 'persona', ?, ?, ?, ?, 0, 0, 'scheduled', ?, ?)
      `).run(uid('c'), queueEvent.target_id, persona.id, r.body, r.sentiment || 'neutral', r.psych_tag || '', deliverAt, now);
    } else if (['like', 'repost', 'share', 'save', 'seen_ignore'].includes(r.kind)) {
      db.prepare(`
        INSERT INTO reactions (id, target_type, target_id, persona_id, kind, note, status, deliver_at, created_at)
        VALUES (?, 'post', ?, ?, ?, ?, 'scheduled', ?, ?)
      `).run(uid('rx'), queueEvent.target_id, persona.id, r.kind, r.psych_tag || '', deliverAt, now);
    }
  });

  if (parsed.reflection_summary || parsed.grounding_prompt) {
    db.prepare(`
      INSERT INTO telemetry (
        id, source_app, target_type, target_id, domain, patterns_json, ego_heat,
        reflection_summary, grounding_prompt, created_by, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'llm_bridge', ?)
    `).run(
      uid('tel'),
      queueEvent.app,
      queueEvent.app === 'chatarsis' ? 'thread' : 'post',
      queueEvent.target_id,
      context?.domain || 'daily_life',
      JSON.stringify(context?.patterns || []),
      context?.ego_heat ?? 40,
      parsed.reflection_summary || '',
      parsed.grounding_prompt || '',
      now
    );
  }

  db.prepare(`UPDATE mcp_queue SET status = 'done', completed_at = ? WHERE id = ?`).run(now, queueEvent.id);
  if (queueEvent.app !== 'chatarsis') {
    db.prepare(`UPDATE posts SET mcp_status = 'responded' WHERE id = ?`).run(queueEvent.target_id);
  }
  notifyFn?.({ type: 'queue_updated', queueId: queueEvent.id });
  return { skipped: false, count: reactions.length };
}
