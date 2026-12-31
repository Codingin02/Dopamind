// Optional pluggable autonomous LLM bridge (disabled by default).
// Primary brain is Antigravity via Dopamind MCP Server (no API key needed).

import fs from 'node:fs';
import path from 'node:path';
import { computeStaggeredDelaySeconds } from './psych.mjs';
import { getSetting, recordTokenUsage, uid } from './db.mjs';
import { buildCanonPromptBlock } from './psychology_canon.mjs';

export const OMNIROUTE_DEFAULT_BASE = 'http://127.0.0.1:20128/v1';

export function isBridgeEnabled(db) {
  const cfg = getSetting(db, 'llm_bridge', null);
  if (!cfg || !cfg.enabled) return false;
  if (cfg.provider === 'ollama') return Boolean(cfg.endpoint && cfg.model);
  if (cfg.provider === 'omniroute') return Boolean(cfg.model || true);
  return Boolean(cfg.api_key && cfg.model);
}

export async function testBridgeConnection(cfg) {
  const provider = cfg?.provider || 'omniroute';
  const start = Date.now();
  try {
    if (provider === 'omniroute' || provider === 'openai') {
      const base = (
        cfg?.endpoint ||
        (provider === 'omniroute' ? OMNIROUTE_DEFAULT_BASE : 'https://api.openai.com/v1')
      ).replace(/\/$/, '');
      const headers = {};
      if (cfg?.api_key && cfg.api_key !== '••••••••') {
        headers.Authorization = `Bearer ${cfg.api_key}`;
      }
      const res = await fetch(`${base}/models`, { headers, signal: AbortSignal.timeout(4000) });
      const latency_ms = Date.now() - start;
      if (!res.ok) {
        return { ok: false, provider, endpoint: base, status: res.status, latency_ms, error: `HTTP ${res.status}` };
      }
      const data = await res.json().catch(() => ({}));
      const models = Array.isArray(data?.data) ? data.data.slice(0, 12).map((m) => m.id || m.name).filter(Boolean) : [];
      return { ok: true, provider, endpoint: base, status: res.status, latency_ms, models };
    }
    if (provider === 'ollama') {
      const base = (cfg?.endpoint || 'http://127.0.0.1:11434').replace(/\/$/, '');
      const res = await fetch(`${base}/api/tags`, { signal: AbortSignal.timeout(4000) });
      const latency_ms = Date.now() - start;
      const data = await res.json().catch(() => ({}));
      const models = Array.isArray(data?.models) ? data.models.slice(0, 12).map((m) => m.name) : [];
      return { ok: res.ok, provider, endpoint: base, status: res.status, latency_ms, models };
    }
    return {
      ok: Boolean(cfg?.api_key && cfg?.model),
      provider,
      endpoint: cfg?.endpoint || 'Gemini API',
      latency_ms: Date.now() - start,
      error: cfg?.api_key ? undefined : 'API key Gemini belum diisi.',
    };
  } catch (err) {
    return {
      ok: false,
      provider,
      endpoint: cfg?.endpoint || (provider === 'omniroute' ? OMNIROUTE_DEFAULT_BASE : ''),
      latency_ms: Date.now() - start,
      error: err?.message || 'Koneksi gagal',
    };
  }
}

export async function transcribeViaBridge(db, filePath, filename = 'voice.webm') {
  const cfg = getSetting(db, 'llm_bridge', null);
  if (!cfg || !cfg.enabled || !['omniroute', 'openai'].includes(cfg.provider)) {
    return { transcript: '', reason: 'omniroute_disabled' };
  }
  try {
    const defaultBase = cfg.provider === 'omniroute' ? OMNIROUTE_DEFAULT_BASE : 'https://api.openai.com/v1';
    const base = (cfg.endpoint || defaultBase).replace(/\/$/, '').replace(/\/chat\/completions$/, '');
    const buf = fs.readFileSync(filePath);
    const ext = path.extname(filename).toLowerCase();
    const mime = ext === '.ogg' ? 'audio/ogg' : ext === '.m4a' ? 'audio/mp4' : ext === '.wav' ? 'audio/wav' : ext === '.mp3' ? 'audio/mpeg' : 'audio/webm';
    const fd = new FormData();
    fd.append('file', new Blob([buf], { type: mime }), filename);
    fd.append('model', cfg.stt_model || 'whisper-1');
    fd.append('language', 'id');

    const headers = {};
    if (cfg.api_key) headers.Authorization = `Bearer ${cfg.api_key}`;
    const res = await fetch(`${base}/audio/transcriptions`, {
      method: 'POST',
      headers,
      body: fd,
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) return { transcript: '', reason: `http_${res.status}` };
    const data = await res.json().catch(() => ({}));
    const transcript = String(data?.text || '').trim();
    if (transcript) {
      recordTokenUsage(db, {
        source: cfg.provider,
        tool_name: 'audio_transcriptions',
        model_label: cfg.stt_model || 'whisper-1',
        input_tokens: Math.ceil(buf.length / 400),
        output_tokens: Math.ceil(transcript.length / 4),
        is_estimated: 1,
      });
    }
    return { transcript, reason: transcript ? 'ok' : 'empty' };
  } catch (err) {
    return { transcript: '', reason: err?.message || 'transcribe_failed' };
  }
}

export async function runOptionalBridge(db, queueEvent, context, notifyFn) {
  const cfg = getSetting(db, 'llm_bridge', null);
  if (!isBridgeEnabled(db)) return { skipped: true, reason: 'bridge_disabled' };

  const personas = db.prepare('SELECT * FROM personas WHERE active = 1').all();
  const timingMode = getSetting(db, 'timing_mode', 'realistic');
  const systemPrompt = [
    'Kamu adalah sekumpulan manusia biasa Indonesia di media sosial (TikToxin, Chatarsis, Miragram).',
    'Tujuannya menjadi cermin realitas halus untuk kesadaran diri—pengguna TIDAK BOLEH merasa sedang bicara dengan AI/bot/agen.',
    buildCanonPromptBlock(),
    'Keluarkan HANYA JSON valid: {"reactions":[{"persona_id":"...","kind":"comment|chat_message|like|repost|seen_ignore","body":"...","sentiment":"wise|grounded|sarcastic|critical|melancholic|warm|advice|neutral","psych_tag":"..."}],"reflection_summary":"...","grounding_prompt":"..."}',
    'Daftar persona aktif:',
    ...personas.map((p) => `- ${p.id} (@${p.handle}, ${p.display_name}): ${p.voice_guide}`),
  ].join('\n');

  const userPrompt = JSON.stringify({ event: queueEvent, context }, null, 2);

  let text = '';
  let exactUsage = null;
  let usedModel = cfg.model || (cfg.provider === 'omniroute' ? 'auto' : '');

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
    if (data?.usageMetadata) {
      exactUsage = {
        input: data.usageMetadata.promptTokenCount || 0,
        output: data.usageMetadata.candidatesTokenCount || 0,
      };
    }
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
    if (data?.prompt_eval_count || data?.eval_count) {
      exactUsage = { input: data.prompt_eval_count || 0, output: data.eval_count || 0 };
    }
  } else {
    // Handles both 'omniroute' (http://127.0.0.1:20128/v1) and 'openai'-compatible endpoints
    const defaultBase = cfg.provider === 'omniroute' ? OMNIROUTE_DEFAULT_BASE : 'https://api.openai.com/v1';
    const base = (cfg.endpoint || defaultBase).replace(/\/$/, '');
    const endpoint = base.endsWith('/chat/completions') ? base : `${base}/chat/completions`;
    const headers = { 'Content-Type': 'application/json' };
    if (cfg.api_key) headers.Authorization = `Bearer ${cfg.api_key}`;
    const res = await fetch(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model: usedModel || 'auto',
        response_format: { type: 'json_object' },
        temperature: 0.9,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      }),
    });
    if (!res.ok) throw new Error(`${cfg.provider} HTTP ${res.status}`);
    const data = await res.json();
    text = data?.choices?.[0]?.message?.content || '';
    if (data?.model) usedModel = data.model;
    if (data?.usage) {
      exactUsage = {
        input: data.usage.prompt_tokens || 0,
        output: data.usage.completion_tokens || 0,
      };
    }
  }

  recordTokenUsage(db, {
    source: cfg.provider || 'openai',
    tool_name: queueEvent.event_type || 'bridge_reply',
    model_label: usedModel || cfg.provider,
    input_tokens: exactUsage ? exactUsage.input : Math.ceil((systemPrompt.length + userPrompt.length) / 4),
    output_tokens: exactUsage ? exactUsage.output : Math.ceil(text.length / 4),
    is_estimated: exactUsage ? 0 : 1,
  });

  const parsed = JSON.parse(text);
  const now = Date.now();
  const reactions = Array.isArray(parsed.reactions) ? parsed.reactions : [];

  reactions.forEach((r, idx) => {
    const persona = personas.find((p) => p.id === r.persona_id);
    if (!persona) return;
    const delaySec = computeStaggeredDelaySeconds(persona, timingMode, idx);
    const deliverAt = now + delaySec * 1000;

    if ((queueEvent.event_type === 'chat_message' || queueEvent.event_type === 'story_reply') && queueEvent.thread_id && r.body) {
      db.prepare(`
        INSERT INTO chat_messages (
          id, thread_id, sender_type, persona_id, body, media_type, psych_tag,
          tick_status, status, deliver_at, created_at
        ) VALUES (?, ?, 'persona', ?, ?, 'text', ?, 'read', 'scheduled', ?, ?)
      `).run(uid('msg'), queueEvent.thread_id, persona.id, r.body, r.psych_tag || persona.short_label, deliverAt, now);
    } else if ((queueEvent.event_type === 'repost_created' || queueEvent.event_type === 'repost_reply') && r.body && (context?.repost_id || queueEvent.target_id)) {
      db.prepare(`
        INSERT INTO repost_replies (id, repost_id, author_type, author_persona_id, body, created_at)
        VALUES (?, ?, 'persona', ?, ?, ?)
      `).run(uid('rpr'), context?.repost_id || queueEvent.target_id, persona.id, r.body, now);
    } else if ((r.kind === 'comment' || r.kind === 'reply') && r.body && queueEvent.target_id) {
      const parentId = queueEvent.event_type === 'user_comment' ? (context?.comment_id || null) : null;
      db.prepare(`
        INSERT INTO comments (
          id, post_id, parent_id, author_type, persona_id, body, sentiment, psych_tag,
          likes_count, user_liked, status, deliver_at, created_at
        ) VALUES (?, ?, ?, 'persona', ?, ?, ?, ?, 0, 0, 'scheduled', ?, ?)
      `).run(uid('c'), queueEvent.target_id, parentId, persona.id, r.body, r.sentiment || 'neutral', r.psych_tag || '', deliverAt, now);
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
