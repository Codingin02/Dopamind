import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { estimateTokens, getDb, getSetting, recordTokenUsage, setSetting, uid } from '../server/db/db.mjs';
import { computeStaggeredDelaySeconds, detectConversationMode, domainLabel, patternLabel } from '../server/ai/psych.mjs';
import { buildCanonPromptBlock, PSYCHOLOGY_BOOKS } from '../server/ai/psychology_canon.mjs';
import { buildTrainingPromptBlock, getTrainingManualSummary } from '../server/ai/agent_training.mjs';
import { createMarkdownDocument, describeStickerIfAny, getCrossAppMemory, searchInternalPosts } from '../server/ai/agent_tools.mjs';
import { gatherLiveResearch } from '../server/ai/research_tools.mjs';
import { evaluateAndBumpStreak } from '../server/db/streak_utils.mjs';

const WEB_NOTIFY_URL = process.env.DOPAMIND_SERVER_URL || 'http://127.0.0.1:3740';

async function notifyUi(event) {
  try {
    await fetch(`${WEB_NOTIFY_URL}/api/internal/notify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(event),
      signal: AbortSignal.timeout(800),
    });
  } catch {
    // Web UI may be closed; DB ticker will pick up scheduled items automatically on next open.
  }
}

function touchHeartbeat(db) {
  setSetting(db, 'last_mcp_heartbeat', Date.now());
}

function safeJson(s, fallback) {
  try {
    return JSON.parse(s);
  } catch {
    return fallback;
  }
}

const server = new McpServer({
  name: 'dopamind-mcp',
  version: '1.0.0',
});

// Resource: Persona & psychology voice manual
server.resource('personas-guide', 'dopamind://guide/personas', async () => {
  const db = getDb();
  const personas = db.prepare('SELECT * FROM personas WHERE active = 1').all();
  const userProfile = getSetting(db, 'user_profile', {});
  const guide = [
    '# Panduan Manusiawi & Buku Psikologi Dopamind',
    '',
    '## Profil Pengguna Lokal (Sesuaikan Konteks Secara Alami)',
    JSON.stringify(userProfile, null, 2),
    '',
    buildCanonPromptBlock(),
    '',
    `## Daftar ${personas.length} Akun Manusia Aktif (JANGAN PERNAH menampilkan archetype internal di balasan)`,
    ...personas.map(
      (p) =>
        `### ${p.display_name} (@${p.handle}) — id: \`${p.id}\`\n- Peran tersembunyi: ${p.role_summary}\n- Gaya Bicara: ${p.voice_guide}\n- Jendela Delay Realistis: ${p.min_delay_sec}–${p.max_delay_sec} detik\n`
    ),
  ].join('\n');
  return {
    contents: [{ uri: 'dopamind://guide/personas', mimeType: 'text/markdown', text: guide }],
  };
});

// Resource: Complete 18-book Agent Training Manual & Custom Rules
server.resource('training-guide', 'dopamind://guide/training', async () => {
  const db = getDb();
  const customRules = getSetting(db, 'custom_agent_rules', []);
  const summary = getTrainingManualSummary(Array.isArray(customRules) ? customRules : []);
  const text = [
    `# Panduan Training & ${summary.books_count} Buku Dopamind`,
    '',
    buildTrainingPromptBlock({
      conversationMode: 'advice_support',
      includePsychologyBooks: true,
      customRules: summary.custom_rules,
    }),
  ].join('\n');
  return {
    contents: [{ uri: 'dopamind://guide/training', mimeType: 'text/markdown', text }],
  };
});

// Resource: Voice note & transcription workflow guide
server.resource('voice-guide', 'dopamind://guide/voice', async () => {
  const text = [
    '# Panduan Membaca & Membalas Pesan Suara (Voice Note)',
    '',
    '- Setiap pesan suara (`media_type: "audio"`) dikirim bersama `media_url` dan `transcript` Bahasa Indonesia (hasil Web Speech API `id-ID` atau Whisper/OmniRoute).',
    '- Saat memproses event dengan `is_voice_note: true`, baca field `payload.transcript` atau `body` yang diawali `[Suara]`.',
    '- Jika transkrip masih kosong atau perlu diperbaiki terjemahannya, gunakan tool `dopamind_update_transcript` untuk menyimpannya kembali ke database.',
    '- Jangan pernah menyebut kata "transkrip" atau "speech-to-text" di balasan ke pengguna—tanggapi seolah kamu benar-benar mendengarkan suara temanmu.',
  ].join('\n');
  return {
    contents: [{ uri: 'dopamind://guide/voice', mimeType: 'text/markdown', text }],
  };
});

// Prompt shortcut
server.prompt(
  'dopamind_process_queue',
  'Proses seluruh antrian postingan dan pesan Dopamind dengan respons psikologis tajam, cerdas, non-template, dan pengiriman acak bertahap.',
  () => ({
    messages: [
      {
        role: 'user',
        content: {
          type: 'text',
          text:
            'Panggil dopamind_get_pending_events dan dopamind_get_user_patterns terlebih dahulu. ' +
            'Untuk setiap event yang menunggu, baca isi asli, histori thread, dan persona aktif. ' +
            'Tulis balasan Bahasa Indonesia yang benar-benar cerdas, tajam, natural, tidak template, ' +
            'dan proporsional di berbagai topik hidup (keuangan/saham/kripto, olahraga, karier, teknologi/AI, gaya hidup & belanja, kesehatan & tidur, belajar, hobi/kreatif, relasi, keluarga, people pleasing, quarter-life, dan refleksi hidup) — ' +
            'campur komentar bijak, FOMO, malas, hustler, sarkas, blak-blakan, sendu, datar/seen_ignore, hangat wajar, dan nasihat praktis. ' +
            'Kirim lewat dopamind_submit_reaction_batch atau dopamind_send_chat_reply dengan jadwal pengiriman acak bertahap.',
        },
      },
    ],
  })
);

// 1) dopamind_get_pending_events
server.tool(
  'dopamind_get_pending_events',
  'Ambil semua postingan (TikToxin/Miragram), komentar, story reply, dan pesan (Chatarsis) yang menunggu respons cerdas dari Antigravity.',
  { limit: z.number().int().min(1).max(50).optional() },
  async ({ limit = 20 }) => {
    const db = getDb();
    touchHeartbeat(db);
    const timingMode = getSetting(db, 'timing_mode', 'realistic');
    const rows = db
      .prepare(`SELECT * FROM mcp_queue WHERE status = 'pending' ORDER BY created_at ASC LIMIT ?`)
      .all(limit);

    const events = rows.map((q) => {
      const payload = safeJson(q.payload_json, {});
      let context = {};
      if ((q.app === 'chatarsis' || q.event_type === 'chat_message') && q.thread_id) {
        const recent = db
          .prepare(
            `SELECT id, sender_type, persona_id, body, media_type, media_url, created_at FROM chat_messages
             WHERE thread_id = ? AND status = 'delivered'
             ORDER BY created_at DESC LIMIT 12`
          )
          .all(q.thread_id)
          .reverse()
          .map((m) => ({
            ...m,
            transcript: m.media_type === 'audio' ? String(m.body || '').replace(/^\[Suara\]\s*/i, '') : null,
          }));
        context.recent_messages = recent;
        context.thread = db.prepare('SELECT id, app, title, kind, persona_id FROM chat_threads WHERE id = ?').get(q.thread_id);
      } else if (q.event_type === 'repost_created' || q.event_type === 'repost_reply') {
        const rp = db.prepare('SELECT * FROM reposts WHERE id = ?').get(q.target_id);
        context.repost = rp;
        if (rp) {
          context.repost_replies = db.prepare('SELECT * FROM repost_replies WHERE repost_id = ? ORDER BY created_at ASC').all(rp.id);
        }
      } else if (q.event_type === 'story_created' && q.target_id) {
        context.story = db.prepare('SELECT id, author_type, text, media_type, media_url, views_count, created_at FROM stories WHERE id = ?').get(q.target_id);
      } else if (q.target_id) {
        const post = db.prepare('SELECT id, app, title, caption, domain, ego_heat, psych_patterns_json, views_count, likes_count FROM posts WHERE id = ?').get(q.target_id);
        const existingComments = db
          .prepare(`SELECT id, author_type, persona_id, body, parent_id FROM comments WHERE post_id = ? AND status IN ('delivered','scheduled') ORDER BY created_at ASC`)
          .all(q.target_id);
        context.post = post;
        context.existing_comments = existingComments;
      }
      const rawQuery = describeStickerIfAny(payload.transcript || payload.user_message || payload.user_comment || payload.caption || payload.title || '');
      const conversation_mode = detectConversationMode(rawQuery, {
        domain: payload.domain || 'daily_life',
        patterns: payload.patterns || [],
        ego_heat: payload.ego_heat ?? 22,
      });
      const matching_dopamind_posts = searchInternalPosts(db, rawQuery, 5);
      const crossAppPersonaId =
        payload.persona_id ||
        payload.reply_to_persona_id ||
        (context.thread?.persona_id || null);
      const cross_app_memory = crossAppPersonaId
        ? getCrossAppMemory(db, crossAppPersonaId, q.thread_id || null)
        : null;
      return {
        queue_id: q.id,
        event_type: q.event_type,
        app: q.app,
        target_id: q.target_id,
        thread_id: q.thread_id,
        conversation_mode,
        matching_dopamind_posts,
        cross_app_memory,
        user_media_url: payload.media_url || null,
        story_owner_type: payload.story_owner_type || null,
        story_owner_name: payload.story_owner_name || null,
        created_at: new Date(q.created_at).toISOString(),
        payload,
        context,
      };
    });

    const personas = db
      .prepare('SELECT id, handle, display_name, archetype, short_label, role_summary, voice_guide, chat_style, chat_style_note, min_delay_sec, max_delay_sec FROM personas WHERE active = 1')
      .all()
      .map((p) => ({
        ...p,
        cross_app_threads: {
          chatarsis: `thread_${p.id}`,
          miragram: `ig_thread_${p.id}`,
          tiktoxin: `tt_thread_${p.id}`,
        },
      }));

    const payloadText = JSON.stringify(
      {
        timing_mode: timingMode,
        pending_count: events.length,
        psychology_books_count: PSYCHOLOGY_BOOKS.length,
        custom_agent_rules: getSetting(db, 'custom_agent_rules', []),
        user_profile: getSetting(db, 'user_profile', {}),
        reminder: 'WAJIB baca dopamind://guide/training, dopamind://guide/personas, dan dopamind://guide/voice sebelum membalas. Hormati single_identity_dm, anti-gaslighting (Scout Mindset + NVC), jujur soal batas kamera/foto, dan pakai data live untuk bukti/riset.',
        events,
        personas,
      },
      null,
      2
    );
    recordTokenUsage(db, {
      source: 'mcp_antigravity',
      tool_name: 'dopamind_get_pending_events',
      model_label: 'antigravity-mcp',
      input_tokens: estimateTokens({ limit }),
      output_tokens: estimateTokens(payloadText),
      is_estimated: 1,
    });
    return { content: [{ type: 'text', text: payloadText }] };
  }
);

// 2) dopamind_get_feed
server.tool(
  'dopamind_get_feed',
  'Baca feed TikToxin atau Miragram beserta media_urls (termasuk link embed TikTok/IG asli), komentar, views (>230), likes, dan sinyal psikologisnya.',
  {
    app: z.enum(['tiktoxin', 'miragram', 'all']).optional(),
    limit: z.number().int().min(1).max(50).optional(),
  },
  async ({ app = 'all', limit = 15 }) => {
    const db = getDb();
    touchHeartbeat(db);
    const rows =
      app === 'all'
        ? db.prepare('SELECT * FROM posts ORDER BY created_at DESC LIMIT ?').all(limit)
        : db.prepare('SELECT * FROM posts WHERE app = ? ORDER BY created_at DESC LIMIT ?').all(app, limit);

    const items = rows.map((p) => {
      const mediaUrls = safeJson(p.media_urls_json, []);
      const firstUrl = mediaUrls[0] || '';
      const isEmbed = /^https?:\/\/(www\.|m\.)?(tiktok\.com|instagram\.com)\//i.test(firstUrl);
      return {
        ...p,
        media_urls: mediaUrls,
        is_embed: isEmbed,
        embed_provider: /tiktok\.com/i.test(firstUrl) ? 'tiktok' : /instagram\.com/i.test(firstUrl) ? 'instagram' : null,
        domain_label: domainLabel(p.domain),
        psych_patterns: safeJson(p.psych_patterns_json, []),
        comments_count: db.prepare(`SELECT COUNT(*) as c FROM comments WHERE post_id = ? AND status = 'delivered'`).get(p.id).c,
      };
    });
    return { content: [{ type: 'text', text: JSON.stringify({ posts: items }, null, 2) }] };
  }
);

// 3) dopamind_get_thread
server.tool(
  'dopamind_get_thread',
  'Ambil detail lengkap satu post (termasuk seluruh komentar & balasan) atau satu thread Chatarsis.',
  {
    type: z.enum(['post', 'chat']),
    id: z.string(),
  },
  async ({ type, id }) => {
    const db = getDb();
    touchHeartbeat(db);
    if (type === 'post') {
      const post = db.prepare('SELECT * FROM posts WHERE id = ?').get(id);
      if (!post) return { content: [{ type: 'text', text: JSON.stringify({ error: 'Post tidak ditemukan' }) }] };
      const comments = db.prepare('SELECT * FROM comments WHERE post_id = ? ORDER BY created_at ASC').all(id);
      const reactions = db.prepare(`SELECT * FROM reactions WHERE target_type = 'post' AND target_id = ?`).all(id);
      return { content: [{ type: 'text', text: JSON.stringify({ post, comments, reactions }, null, 2) }] };
    }
    const thread = db.prepare('SELECT * FROM chat_threads WHERE id = ?').get(id);
    if (!thread) return { content: [{ type: 'text', text: JSON.stringify({ error: 'Thread tidak ditemukan' }) }] };
    const messages = db.prepare('SELECT * FROM chat_messages WHERE thread_id = ? ORDER BY created_at ASC').all(id);
    return { content: [{ type: 'text', text: JSON.stringify({ thread, messages }, null, 2) }] };
  }
);

// 4) dopamind_list_personas
server.tool('dopamind_list_personas', 'Daftar seluruh persona agen psikologis Dopamind.', {}, async () => {
  const db = getDb();
  touchHeartbeat(db);
  const personas = db.prepare('SELECT * FROM personas ORDER BY category, display_name').all();
  return { content: [{ type: 'text', text: JSON.stringify({ personas }, null, 2) }] };
});

// 5) dopamind_update_persona
server.tool(
  'dopamind_update_persona',
  'Ubah gaya suara, sensitivitas, atau jendela delay sebuah persona psikologis.',
  {
    id: z.string(),
    role_summary: z.string().optional(),
    voice_guide: z.string().optional(),
    bio: z.string().optional(),
    weight: z.number().min(0).max(1).optional(),
    min_delay_sec: z.number().int().min(1).optional(),
    max_delay_sec: z.number().int().min(5).optional(),
    active: z.boolean().optional(),
  },
  async ({ id, active, ...rest }) => {
    const db = getDb();
    touchHeartbeat(db);
    const p = db.prepare('SELECT * FROM personas WHERE id = ?').get(id);
    if (!p) return { content: [{ type: 'text', text: JSON.stringify({ error: 'Persona tidak ditemukan' }) }] };
    const updates = {};
    for (const [k, v] of Object.entries(rest)) if (v !== undefined) updates[k] = v;
    if (active !== undefined) updates.active = active ? 1 : 0;
    if (Object.keys(updates).length) {
      const cols = Object.keys(updates).map((k) => `${k} = ?`).join(', ');
      db.prepare(`UPDATE personas SET ${cols} WHERE id = ?`).run(...Object.values(updates), id);
    }
    await notifyUi({ type: 'personas_updated' });
    return { content: [{ type: 'text', text: JSON.stringify({ persona: db.prepare('SELECT * FROM personas WHERE id = ?').get(id) }, null, 2) }] };
  }
);

// 6) dopamind_submit_reaction_batch
server.tool(
  'dopamind_submit_reaction_batch',
  'Kirim satu paket reaksi multi-persona (komentar, balasan, like, repost, share, save, seen_ignore, atau chat_message) dengan jadwal acak bertahap agar terasa seperti media sosial asli.',
  {
    queue_id: z.string().optional(),
    target_type: z.enum(['post', 'chat']),
    target_id: z.string().describe('post_id untuk TikToxin/Miragram, atau thread_id untuk Chatarsis'),
    reactions: z.array(
      z.object({
        persona_id: z.string(),
        kind: z.enum(['comment', 'reply', 'like', 'repost', 'share', 'save', 'seen_ignore', 'chat_message']),
        body: z.string().optional(),
        parent_comment_id: z.string().optional(),
        reply_to_message_id: z.string().optional(),
        sentiment: z.enum(['wise', 'grounded', 'sarcastic', 'critical', 'melancholic', 'warm', 'advice', 'neutral']).optional(),
        psych_tag: z.string().optional(),
        delay_seconds: z.number().int().min(0).max(86400).optional(),
      })
    ),
    reflection_summary: z.string().optional(),
    grounding_prompt: z.string().optional(),
    ego_heat_override: z.number().int().min(0).max(100).optional(),
  },
  async ({ queue_id, target_type, target_id, reactions, reflection_summary, grounding_prompt, ego_heat_override }) => {
    const db = getDb();
    touchHeartbeat(db);
    const now = Date.now();
    const timingMode = getSetting(db, 'timing_mode', 'realistic');
    const personas = Object.fromEntries(db.prepare('SELECT * FROM personas').all().map((p) => [p.id, p]));
    const scheduled = [];

    reactions.forEach((r, idx) => {
      const persona = personas[r.persona_id];
      if (!persona) return;
      const delaySec = r.delay_seconds ?? computeStaggeredDelaySeconds(persona, timingMode, idx);
      const deliverAt = now + delaySec * 1000;
      const status = delaySec <= 1 ? 'delivered' : 'scheduled';
      const deliveredAt = status === 'delivered' ? now : null;

      if (target_type === 'chat' || r.kind === 'chat_message') {
        const body = String(r.body || '').trim();
        if (!body) return;
        const msgId = uid('msg');
        db.prepare(`
          INSERT INTO chat_messages (
            id, thread_id, sender_type, persona_id, body, media_type, reply_to_id,
            reactions_json, psych_tag, tick_status, status, deliver_at, delivered_at, created_at
          ) VALUES (?, ?, 'persona', ?, ?, 'text', ?, '[]', ?, 'read', ?, ?, ?, ?)
        `).run(msgId, target_id, persona.id, body, r.reply_to_message_id || null, r.psych_tag || persona.short_label, status, deliverAt, deliveredAt, now);
        if (status === 'delivered') {
          db.prepare(`UPDATE chat_threads SET last_message_at = ?, unread_count = unread_count + 1 WHERE id = ?`).run(now, target_id);
        }
        scheduled.push({ id: msgId, persona_id: persona.id, kind: 'chat_message', delay_seconds: delaySec, status });
      } else if (r.kind === 'comment' || r.kind === 'reply') {
        const body = String(r.body || '').trim();
        if (!body) return;
        const cid = uid('c');
        db.prepare(`
          INSERT INTO comments (
            id, post_id, parent_id, author_type, persona_id, body, sentiment, psych_tag,
            likes_count, user_liked, status, deliver_at, delivered_at, created_at
          ) VALUES (?, ?, ?, 'persona', ?, ?, ?, ?, 0, 0, ?, ?, ?, ?)
        `).run(
          cid,
          target_id,
          r.parent_comment_id || null,
          persona.id,
          body,
          r.sentiment || 'neutral',
          r.psych_tag || persona.short_label,
          status,
          deliverAt,
          deliveredAt,
          now
        );
        scheduled.push({ id: cid, persona_id: persona.id, kind: r.kind, delay_seconds: delaySec, status });
      } else {
        const rxId = uid('rx');
        db.prepare(`
          INSERT INTO reactions (id, target_type, target_id, persona_id, kind, note, status, deliver_at, delivered_at, created_at)
          VALUES (?, 'post', ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(rxId, target_id, persona.id, r.kind, r.psych_tag || '', status, deliverAt, deliveredAt, now);
        if (status === 'delivered') {
          if (r.kind === 'like') db.prepare('UPDATE posts SET likes_count = likes_count + 1 WHERE id = ?').run(target_id);
          if (r.kind === 'repost') db.prepare('UPDATE posts SET reposts_count = reposts_count + 1 WHERE id = ?').run(target_id);
          if (r.kind === 'share') db.prepare('UPDATE posts SET shares_count = shares_count + 1 WHERE id = ?').run(target_id);
          if (r.kind === 'seen_ignore') db.prepare('UPDATE posts SET views_count = views_count + 1 WHERE id = ?').run(target_id);
        }
        scheduled.push({ id: rxId, persona_id: persona.id, kind: r.kind, delay_seconds: delaySec, status });
      }
    });

    if (reflection_summary || grounding_prompt || ego_heat_override !== undefined) {
      const post = target_type === 'post' ? db.prepare('SELECT app, domain, psych_patterns_json, ego_heat FROM posts WHERE id = ?').get(target_id) : null;
      db.prepare(`
        INSERT INTO telemetry (
          id, source_app, target_type, target_id, domain, patterns_json, ego_heat,
          reflection_summary, grounding_prompt, created_by, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'mcp', ?)
      `).run(
        uid('tel'),
        post?.app || 'chatarsis',
        target_type === 'post' ? 'post' : 'thread',
        target_id,
        post?.domain || 'daily_life',
        post?.psych_patterns_json || '[]',
        ego_heat_override ?? post?.ego_heat ?? 40,
        reflection_summary || '',
        grounding_prompt || '',
        now
      );
      if (post && ego_heat_override !== undefined) {
        db.prepare('UPDATE posts SET ego_heat = ? WHERE id = ?').run(ego_heat_override, target_id);
      }
    }

    if (queue_id) {
      db.prepare(`UPDATE mcp_queue SET status = 'done', completed_at = ? WHERE id = ?`).run(now, queue_id);
    }
    if (target_type === 'post') {
      db.prepare(`UPDATE posts SET mcp_status = 'responded' WHERE id = ?`).run(target_id);
    }

    recordTokenUsage(db, {
      source: 'mcp_antigravity',
      tool_name: 'dopamind_submit_reaction_batch',
      model_label: 'antigravity-mcp',
      input_tokens: estimateTokens({ queue_id, target_type, target_id, reactions, reflection_summary, grounding_prompt }),
      output_tokens: estimateTokens(scheduled),
      is_estimated: 1,
    });
    await notifyUi({ type: 'mcp_batch_submitted', target_type, target_id, count: scheduled.length });
    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify({ ok: true, timing_mode: timingMode, scheduled }, null, 2),
        },
      ],
    };
  }
);

// 7) dopamind_post_agent_comment
server.tool(
  'dopamind_post_agent_comment',
  'Kirim satu komentar atau balasan dari persona tertentu ke postingan TikToxin/Miragram.',
  {
    post_id: z.string(),
    persona_id: z.string(),
    body: z.string().min(1),
    parent_comment_id: z.string().optional(),
    sentiment: z.enum(['wise', 'grounded', 'sarcastic', 'critical', 'melancholic', 'warm', 'advice', 'neutral']).optional(),
    psych_tag: z.string().optional(),
    delay_seconds: z.number().int().min(0).max(86400).optional(),
  },
  async ({ post_id, persona_id, body, parent_comment_id, sentiment = 'neutral', psych_tag = '', delay_seconds }) => {
    const db = getDb();
    touchHeartbeat(db);
    const persona = db.prepare('SELECT * FROM personas WHERE id = ?').get(persona_id);
    if (!persona) return { content: [{ type: 'text', text: JSON.stringify({ error: 'Persona tidak ditemukan' }) }] };
    const now = Date.now();
    const timingMode = getSetting(db, 'timing_mode', 'realistic');
    const delaySec = delay_seconds ?? computeStaggeredDelaySeconds(persona, timingMode, 0);
    const deliverAt = now + delaySec * 1000;
    const status = delaySec <= 1 ? 'delivered' : 'scheduled';
    const id = uid('c');
    db.prepare(`
      INSERT INTO comments (
        id, post_id, parent_id, author_type, persona_id, body, sentiment, psych_tag,
        likes_count, user_liked, status, deliver_at, delivered_at, created_at
      ) VALUES (?, ?, ?, 'persona', ?, ?, ?, ?, 0, 0, ?, ?, ?, ?)
    `).run(id, post_id, parent_comment_id || null, persona_id, body, sentiment, psych_tag || persona.short_label, status, deliverAt, status === 'delivered' ? now : null, now);
    await notifyUi({ type: 'post_updated', post_id });
    return { content: [{ type: 'text', text: JSON.stringify({ ok: true, id, status, delay_seconds: delaySec }) }] };
  }
);

function ensureDirectThread(db, persona, appKey = 'chatarsis') {
  const threadId = appKey === 'miragram' ? `ig_thread_${persona.id}` : appKey === 'tiktoxin' ? `tt_thread_${persona.id}` : `thread_${persona.id}`;
  db.prepare(`
    INSERT OR IGNORE INTO chat_threads (
      id, app, kind, title, description, persona_id, member_ids_json, avatar_gradient, initials,
      pinned, archived, unread_count, last_message_at, created_at
    ) VALUES (?, ?, 'direct', ?, ?, ?, ?, ?, ?, 0, 0, 0, ?, ?)
  `).run(threadId, appKey, persona.display_name, persona.bio || '', persona.id, JSON.stringify([persona.id]), persona.avatar_gradient, persona.initials, Date.now(), Date.now());
  return threadId;
}

// 8) dopamind_send_chat_reply
server.tool(
  'dopamind_send_chat_reply',
  'Kirim satu atau beberapa balon pesan terpisah per aplikasi (Chatarsis WA, Miragram IG DM, atau TikToxin DM!). Jika kamu mau Beno membalas komentar repost TikTok lewat DM TikTok (bukan WA), set app="tiktoxin"!',
  {
    thread_id: z.string().optional(),
    app: z.enum(['chatarsis', 'miragram', 'tiktoxin']).optional(),
    persona_id: z.string(),
    bubbles: z.array(z.string().min(1)).min(1),
    media_type: z.enum(['text', 'image', 'document', 'music', 'sticker']).optional(),
    media_url: z.string().optional(),
    document: z.object({ title: z.string().min(1), content: z.string().min(1) }).optional(),
    reply_to_message_id: z.string().optional(),
    ref_post_id: z.string().optional(),
    psych_tag: z.string().optional(),
    first_delay_seconds: z.number().int().min(0).max(86400).optional(),
    queue_id: z.string().optional(),
  },
  async ({ thread_id, app, persona_id, bubbles, media_type = 'text', media_url, document: docSpec, reply_to_message_id, ref_post_id, psych_tag, first_delay_seconds, queue_id }) => {
    const db = getDb();
    touchHeartbeat(db);
    const persona = db.prepare('SELECT * FROM personas WHERE id = ?').get(persona_id);
    if (!persona) return { content: [{ type: 'text', text: JSON.stringify({ error: 'Persona tidak ditemukan' }) }] };
    const resolvedThreadId = thread_id || ensureDirectThread(db, persona, app || 'chatarsis');
    const now = Date.now();
    const timingMode = getSetting(db, 'timing_mode', 'realistic');
    let runningDelay = first_delay_seconds ?? computeStaggeredDelaySeconds(persona, timingMode, 0);
    const ids = [];

    bubbles.forEach((bubble, idx) => {
      if (idx > 0) runningDelay += timingMode === 'instant' ? 1 : persona.chat_style === 'bubble_spammer' ? 2 + Math.floor(Math.random() * 4) : 4 + Math.floor(Math.random() * 9);
      const deliverAt = now + runningDelay * 1000;
      const status = runningDelay <= 1 ? 'delivered' : 'scheduled';
      const id = uid('msg');
      let bType = idx === 0 ? media_type : 'text';
      let bUrl = idx === 0 ? media_url || null : null;
      if (idx === 0 && docSpec) {
        const saved = createMarkdownDocument(docSpec.title, docSpec.content);
        bType = 'document';
        bUrl = saved.media_url;
      }
      db.prepare(`
        INSERT INTO chat_messages (
          id, thread_id, sender_type, persona_id, body, media_type, media_url, ref_post_id, reply_to_id,
          reactions_json, psych_tag, tick_status, status, deliver_at, delivered_at, created_at
        ) VALUES (?, ?, 'persona', ?, ?, ?, ?, ?, ?, '[]', ?, 'read', ?, ?, ?, ?)
      `).run(
        id,
        resolvedThreadId,
        persona_id,
        bubble,
        bType,
        bUrl,
        idx === 0 ? ref_post_id || null : null,
        idx === 0 ? reply_to_message_id || null : null,
        psych_tag || persona.short_label,
        status,
        deliverAt,
        status === 'delivered' ? now : null,
        now
      );
      if (status === 'delivered') {
        db.prepare(`UPDATE chat_threads SET unread_count = unread_count + 1 WHERE id = ?`).run(resolvedThreadId);
        evaluateAndBumpStreak(db, resolvedThreadId, now, (ev) => notifyUi(ev));
      }
      ids.push({ id, delay_seconds: runningDelay, status });
    });

    if (queue_id) {
      db.prepare(`UPDATE mcp_queue SET status = 'done', completed_at = ? WHERE id = ?`).run(now, queue_id);
    }
    recordTokenUsage(db, {
      source: 'mcp_antigravity',
      tool_name: 'dopamind_send_chat_reply',
      model_label: 'antigravity-mcp',
      input_tokens: estimateTokens({ thread_id: resolvedThreadId, persona_id, bubbles }),
      output_tokens: estimateTokens(ids),
      is_estimated: 1,
    });
    await notifyUi({ type: 'chat_updated', thread_id: resolvedThreadId });
    return { content: [{ type: 'text', text: JSON.stringify({ ok: true, thread_id: resolvedThreadId, bubbles: ids }, null, 2) }] };
  }
);

// 9) dopamind_update_ego_telemetry
server.tool(
  'dopamind_update_ego_telemetry',
  'Catat observasi psikologis mendalam ke telemetry Dopamind (ego heat, pola, dan latihan grounding).',
  {
    source_app: z.enum(['tiktoxin', 'chatarsis', 'miragram']),
    target_type: z.enum(['post', 'thread']),
    target_id: z.string(),
    domain: z.string(),
    patterns: z.array(z.string()),
    ego_heat: z.number().int().min(0).max(100),
    reflection_summary: z.string(),
    grounding_prompt: z.string(),
  },
  async (args) => {
    const db = getDb();
    touchHeartbeat(db);
    const id = uid('tel');
    db.prepare(`
      INSERT INTO telemetry (
        id, source_app, target_type, target_id, domain, patterns_json, ego_heat,
        reflection_summary, grounding_prompt, created_by, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'mcp', ?)
    `).run(
      id, args.source_app, args.target_type, args.target_id, args.domain,
      JSON.stringify(args.patterns), args.ego_heat, args.reflection_summary, args.grounding_prompt, Date.now()
    );
    await notifyUi({ type: 'telemetry_updated' });
    return { content: [{ type: 'text', text: JSON.stringify({ ok: true, id }) }] };
  }
);

// 10) dopamind_get_user_patterns
server.tool(
  'dopamind_get_user_patterns',
  'Lihat rangkuman pola psikologis pengguna lintas TikToxin, Chatarsis, dan Miragram (rata-rata ego heat, domain tersering, pola dominan).',
  {},
  async () => {
    const db = getDb();
    touchHeartbeat(db);
    const recent = db.prepare('SELECT * FROM telemetry ORDER BY created_at DESC LIMIT 30').all();
    const byDomain = db
      .prepare('SELECT domain, COUNT(*) as count, AVG(ego_heat) as avg_heat FROM telemetry GROUP BY domain ORDER BY count DESC')
      .all()
      .map((d) => ({ ...d, label: domainLabel(d.domain), avg_heat: Math.round(d.avg_heat || 0) }));
    const patterns = {};
    for (const row of recent) {
      for (const pat of safeJson(row.patterns_json, [])) {
        patterns[pat] = (patterns[pat] || 0) + 1;
      }
    }
    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify(
            {
              timing_mode: getSetting(db, 'timing_mode', 'realistic'),
              by_domain: byDomain,
              top_patterns: Object.entries(patterns)
                .map(([p, c]) => ({ pattern: p, label: patternLabel(p), count: c }))
                .sort((a, b) => b.count - a.count),
              recent_observations: recent.slice(0, 10),
            },
            null,
            2
          ),
        },
      ],
    };
  }
);

// 11) dopamind_manage_queue
server.tool(
  'dopamind_manage_queue',
  'Inspeksi atau kelola antrian pengiriman reaksi terjadwal (list, deliver_now, atau set_timing_mode).',
  {
    action: z.enum(['list', 'deliver_now', 'set_timing_mode']),
    timing_mode: z.enum(['realistic', 'fast', 'instant']).optional(),
  },
  async ({ action, timing_mode }) => {
    const db = getDb();
    touchHeartbeat(db);
    if (action === 'set_timing_mode' && timing_mode) {
      setSetting(db, 'timing_mode', timing_mode);
      await notifyUi({ type: 'state_updated' });
      return { content: [{ type: 'text', text: JSON.stringify({ ok: true, timing_mode }) }] };
    }
    if (action === 'deliver_now') {
      const now = Date.now();
      const c = db.prepare(`UPDATE comments SET deliver_at = ? WHERE status = 'scheduled'`).run(now).changes;
      const m = db.prepare(`UPDATE chat_messages SET deliver_at = ? WHERE status = 'scheduled'`).run(now).changes;
      const r = db.prepare(`UPDATE reactions SET deliver_at = ? WHERE status = 'scheduled'`).run(now).changes;
      await notifyUi({ type: 'flush_requested' });
      return { content: [{ type: 'text', text: JSON.stringify({ ok: true, queued_for_immediate_delivery: { comments: c, messages: m, reactions: r } }) }] };
    }
    const comments = db.prepare(`SELECT id, post_id, persona_id, deliver_at FROM comments WHERE status = 'scheduled' ORDER BY deliver_at ASC`).all();
    const messages = db.prepare(`SELECT id, thread_id, persona_id, deliver_at FROM chat_messages WHERE status = 'scheduled' ORDER BY deliver_at ASC`).all();
    const reactions = db.prepare(`SELECT id, target_id, persona_id, kind, deliver_at FROM reactions WHERE status = 'scheduled' ORDER BY deliver_at ASC`).all();
    return { content: [{ type: 'text', text: JSON.stringify({ timing_mode: getSetting(db, 'timing_mode', 'realistic'), comments, messages, reactions }, null, 2) }] };
  }
);

// 12) dopamind_create_feed_item
server.tool(
  'dopamind_create_feed_item',
  'Buat postingan refleksi proaktif (teks, lokal, atau link embed resmi TikTok/IG!) dari agen di TikToxin atau Miragram dengan views > 230 dan likes natural.',
  {
    app: z.enum(['tiktoxin', 'miragram']),
    persona_id: z.string(),
    title: z.string(),
    caption: z.string(),
    domain: z.string().optional(),
    hashtags: z.array(z.string()).optional(),
    media_urls: z.array(z.string()).optional(),
    views_count: z.number().int().min(231).optional(),
    likes_count: z.number().int().min(0).optional(),
  },
  async ({ app, persona_id, title, caption, domain = 'daily_life', hashtags = [], media_urls = [], views_count, likes_count }) => {
    const db = getDb();
    touchHeartbeat(db);
    const id = uid(app === 'tiktoxin' ? 'tt' : 'ig');
    const now = Date.now();
    const isEmbed = media_urls.length > 0 && /^https?:\/\/(www\.|m\.)?(tiktok\.com|instagram\.com)\//i.test(media_urls[0]);
    const mtype = isEmbed ? 'video' : media_urls.length > 0 ? (/\.(mp4|webm|mov)$/i.test(media_urls[0]) ? 'video' : 'image') : 'text';
    const views = views_count ?? (app === 'tiktoxin' ? 420 + Math.floor(Math.random() * 6800) : 280 + Math.floor(Math.random() * 2900));
    const likes = likes_count ?? Math.max(25, Math.floor(views * (0.08 + Math.random() * 0.14)));
    db.prepare(`
      INSERT INTO posts (
        id, app, author_type, author_persona_id, media_type, media_urls_json, bg_gradient,
        title, caption, hashtags_json, music_title, domain, psych_patterns_json, ego_heat,
        likes_count, user_liked, saved, reposts_count, user_reposted, shares_count,
        views_count, target_views, mcp_status, is_seed, created_at
      ) VALUES (?, ?, 'persona', ?, ?, ?, 'from-slate-950 via-zinc-950 to-black', ?, ?, ?, 'Suara asli', ?, '["genuine_reflection"]', 24, ?, 0, 0, ?, 0, ?, ?, ?, 'seeded', 0, ?)
    `).run(id, app, persona_id, mtype, JSON.stringify(media_urls), title, caption, JSON.stringify(hashtags), domain, likes, Math.floor(likes * 0.12), Math.floor(likes * 0.08), views, views + 180, now);
    await notifyUi({ type: 'post_created', app });
    return { content: [{ type: 'text', text: JSON.stringify({ ok: true, id, media_type: mtype, views_count: views, likes_count: likes }) }] };
  }
);

// 13) dopamind_get_stories
server.tool(
  'dopamind_get_stories',
  'Lihat semua Stories aktif (Miragram / Chatarsis Status) termasuk story yang baru diunggah pengguna.',
  {},
  async () => {
    const db = getDb();
    touchHeartbeat(db);
    const now = Date.now();
    const stories = db.prepare('SELECT * FROM stories WHERE expires_at > ? ORDER BY created_at DESC').all(now);
    return { content: [{ type: 'text', text: JSON.stringify({ count: stories.length, stories }, null, 2) }] };
  }
);

// 14) dopamind_reply_to_story
server.tool(
  'dopamind_reply_to_story',
  'Kirim balasan story pengguna ke DM Chatarsis dari salah satu akun manusia dengan jadwal acak bertahap.',
  {
    story_id: z.string(),
    persona_id: z.string(),
    body: z.string().min(1),
    delay_seconds: z.number().int().min(0).max(86400).optional(),
    queue_id: z.string().optional(),
  },
  async ({ story_id, persona_id, body, delay_seconds, queue_id }) => {
    const db = getDb();
    touchHeartbeat(db);
    const story = db.prepare('SELECT * FROM stories WHERE id = ?').get(story_id);
    if (!story) return { content: [{ type: 'text', text: JSON.stringify({ error: 'Story tidak ditemukan' }) }] };
    const persona = db.prepare('SELECT * FROM personas WHERE id = ?').get(persona_id);
    if (!persona) return { content: [{ type: 'text', text: JSON.stringify({ error: 'Persona tidak ditemukan' }) }] };
    const threadId = ensureDirectThread(db, persona, 'chatarsis');
    const now = Date.now();
    const timingMode = getSetting(db, 'timing_mode', 'realistic');
    const delaySec = delay_seconds ?? computeStaggeredDelaySeconds(persona, timingMode, 0);
    const deliverAt = now + delaySec * 1000;
    const status = delaySec <= 1 ? 'delivered' : 'scheduled';
    const msgId = uid('msg');
    db.prepare(`
      INSERT INTO chat_messages (
        id, thread_id, sender_type, persona_id, body, media_type,
        reactions_json, psych_tag, tick_status, status, deliver_at, delivered_at, created_at
      ) VALUES (?, ?, 'persona', ?, ?, 'text', '[]', '', 'read', ?, ?, ?, ?)
    `).run(msgId, threadId, persona_id, `[Balas story: "${story.text.slice(0, 48)}"] ${body}`, status, deliverAt, status === 'delivered' ? now : null, now);
    if (queue_id) {
      db.prepare(`UPDATE mcp_queue SET status = 'done', completed_at = ? WHERE id = ?`).run(now, queue_id);
    }
    await notifyUi({ type: 'chat_updated', thread_id: threadId });
    return { content: [{ type: 'text', text: JSON.stringify({ ok: true, id: msgId, status, delay_seconds: delaySec }) }] };
  }
);

// 15) dopamind_create_agent_dialogue (autonomous agent-to-agent post + debate OR group chat debate!)
server.tool(
  'dopamind_create_agent_dialogue',
  'Buat drama/diskusi realistis ANTAR-PERSONA (mis. si malas dimarahi si hustler, si malas-tapi-jago didebat senior risiko, dll.) tanpa pengguna harus memposting dulu — agar pengguna bisa mengamati dan menarik kesimpulan sendiri.',
  {
    app: z.enum(['tiktoxin', 'miragram', 'chatarsis']),
    author_persona_id: z.string().optional(),
    thread_id: z.string().optional().describe('Wajib jika app = chatarsis'),
    title: z.string().optional(),
    caption: z.string().optional(),
    domain: z.string().optional(),
    exchanges: z.array(
      z.object({
        persona_id: z.string(),
        body: z.string().min(1),
        reply_to_index: z.number().int().min(0).optional(),
        media_type: z.enum(['text', 'sticker']).optional(),
        delay_seconds: z.number().int().min(0).max(86400).optional(),
      })
    ).min(2),
    queue_id: z.string().optional(),
  },
  async ({ app, author_persona_id, thread_id, title = '', caption = '', domain = 'daily_life', exchanges, queue_id }) => {
    const db = getDb();
    touchHeartbeat(db);
    const now = Date.now();
    const timingMode = getSetting(db, 'timing_mode', 'realistic');
    const createdIds = [];

    if (app === 'chatarsis') {
      const targetThread = thread_id || 'thread_council';
      let runningDelay = timingMode === 'instant' ? 0 : 10;
      exchanges.forEach((ex, idx) => {
        if (idx > 0) runningDelay += ex.delay_seconds ?? (timingMode === 'instant' ? 1 : timingMode === 'fast' ? 8 + idx * 4 : 60 + Math.floor(Math.random() * 240));
        const deliverAt = now + runningDelay * 1000;
        const status = runningDelay <= 1 ? 'delivered' : 'scheduled';
        const msgId = uid('msg');
        db.prepare(`
          INSERT INTO chat_messages (
            id, thread_id, sender_type, persona_id, body, media_type, reply_to_id,
            reactions_json, psych_tag, tick_status, status, deliver_at, delivered_at, created_at
          ) VALUES (?, ?, 'persona', ?, ?, ?, ?, '[]', '', 'read', ?, ?, ?, ?)
        `).run(
          msgId,
          targetThread,
          ex.persona_id,
          ex.body,
          ex.media_type || 'text',
          ex.reply_to_index !== undefined && createdIds[ex.reply_to_index] ? createdIds[ex.reply_to_index] : null,
          status,
          deliverAt,
          status === 'delivered' ? now : null,
          now
        );
        if (status === 'delivered') {
          db.prepare('UPDATE chat_threads SET last_message_at = ?, unread_count = unread_count + 1 WHERE id = ?').run(now, targetThread);
        }
        createdIds.push(msgId);
      });
    } else {
      const postId = uid(app === 'tiktoxin' ? 'tt' : 'ig');
      const authorId = author_persona_id || exchanges[0].persona_id;
      db.prepare(`
        INSERT INTO posts (
          id, app, author_type, author_persona_id, media_type, media_urls_json, aspect_ratio, bg_gradient,
          title, caption, hashtags_json, music_title, domain, psych_patterns_json, ego_heat,
          likes_count, user_liked, saved, reposts_count, user_reposted, shares_count,
          views_count, target_views, mcp_status, is_seed, created_at
        ) VALUES (?, ?, 'persona', ?, 'text', '[]', 'auto', 'from-zinc-900 via-neutral-950 to-black', ?, ?, '[]', 'Suara asli', ?, '["open_thought"]', 45, 2, 0, 0, 0, 0, 0, 12, 95, 'seeded', 0, ?)
      `).run(postId, app, authorId, title, caption, domain, now);

      let runningDelay = timingMode === 'instant' ? 0 : 12;
      exchanges.forEach((ex, idx) => {
        if (idx > 0) runningDelay += ex.delay_seconds ?? (timingMode === 'instant' ? 1 : timingMode === 'fast' ? 6 + idx * 5 : 90 + Math.floor(Math.random() * 480));
        const deliverAt = now + runningDelay * 1000;
        const status = runningDelay <= 1 ? 'delivered' : 'scheduled';
        const cid = uid('c');
        db.prepare(`
          INSERT INTO comments (
            id, post_id, parent_id, author_type, persona_id, body, sentiment, psych_tag,
            likes_count, user_liked, status, deliver_at, delivered_at, created_at
          ) VALUES (?, ?, ?, 'persona', ?, ?, 'neutral', '', 0, 0, ?, ?, ?, ?)
        `).run(
          cid,
          postId,
          ex.reply_to_index !== undefined && createdIds[ex.reply_to_index] ? createdIds[ex.reply_to_index] : null,
          ex.persona_id,
          ex.body,
          status,
          deliverAt,
          status === 'delivered' ? now : null,
          now
        );
        createdIds.push(cid);
      });
    }

    if (queue_id) {
      db.prepare(`UPDATE mcp_queue SET status = 'done', completed_at = ? WHERE id = ?`).run(now, queue_id);
    }
    recordTokenUsage(db, {
      source: 'mcp_antigravity',
      tool_name: 'dopamind_create_agent_dialogue',
      model_label: 'antigravity-mcp',
      input_tokens: estimateTokens({ app, title, caption, exchanges }),
      output_tokens: estimateTokens(createdIds),
      is_estimated: 1,
    });
    await notifyUi({ type: 'full_refresh' });
    return { content: [{ type: 'text', text: JSON.stringify({ ok: true, count: createdIds.length, ids: createdIds }) }] };
  }
);

// 16) dopamind_update_transcript (save or refine Indonesian voice note transcript/translation)
server.tool(
  'dopamind_update_transcript',
  'Simpan atau perbaiki teks transkrip/terjemahan pesan suara (voice note) agar konteks tersimpan permanen di Chatarsis/DM.',
  {
    message_id: z.string(),
    transcript: z.string().min(1),
  },
  async ({ message_id, transcript }) => {
    const db = getDb();
    touchHeartbeat(db);
    const m = db.prepare('SELECT id, thread_id FROM chat_messages WHERE id = ?').get(message_id);
    if (!m) return { content: [{ type: 'text', text: JSON.stringify({ error: 'Pesan tidak ditemukan' }) }] };
    const nextBody = `[Suara] ${transcript.trim()}`;
    db.prepare('UPDATE chat_messages SET body = ? WHERE id = ?').run(nextBody, message_id);
    await notifyUi({ type: 'chat_updated', thread_id: m.thread_id });
    return { content: [{ type: 'text', text: JSON.stringify({ ok: true, id: message_id, body: nextBody }) }] };
  }
);

// 17) dopamind_create_repost (quote-repost with words OR reply to someone's repost!)
server.tool(
  'dopamind_create_repost',
  'Buat Quote Repost (repost dengan kata-kata) dari sebuah persona pada post/story, atau balas langsung ke repost milik pengguna/persona lain.',
  {
    mode: z.enum(['repost', 'reply']).default('repost'),
    persona_id: z.string(),
    app: z.enum(['tiktoxin', 'miragram', 'chatarsis']).optional(),
    target_type: z.enum(['post', 'story']).optional(),
    target_id: z.string().optional(),
    repost_id: z.string().optional(),
    body: z.string().min(1),
    queue_id: z.string().optional(),
  },
  async ({ mode, persona_id, app = 'tiktoxin', target_type = 'post', target_id, repost_id, body, queue_id }) => {
    const db = getDb();
    touchHeartbeat(db);
    const now = Date.now();
    if (mode === 'reply' && repost_id) {
      const id = uid('rpr');
      db.prepare(`INSERT INTO repost_replies (id, repost_id, author_type, author_persona_id, body, created_at) VALUES (?, ?, 'persona', ?, ?, ?)`).run(id, repost_id, persona_id, body, now);
      if (queue_id) db.prepare(`UPDATE mcp_queue SET status = 'done', completed_at = ? WHERE id = ?`).run(now, queue_id);
      await notifyUi({ type: 'reposts_updated', repost_id });
      return { content: [{ type: 'text', text: JSON.stringify({ ok: true, id }) }] };
    }
    if (!target_id) return { content: [{ type: 'text', text: JSON.stringify({ error: 'target_id wajib untuk mode repost' }) }] };
    const id = uid('rp');
    db.prepare(`INSERT INTO reposts (id, target_type, target_id, app, author_type, author_persona_id, note, likes_count, user_liked, created_at) VALUES (?, ?, ?, ?, 'persona', ?, ?, 0, 0, ?)`).run(id, target_type, target_id, app, persona_id, body, now);
    if (target_type === 'post') db.prepare('UPDATE posts SET reposts_count = reposts_count + 1 WHERE id = ?').run(target_id);
    else db.prepare('UPDATE stories SET reposts_count = reposts_count + 1 WHERE id = ?').run(target_id);
    if (queue_id) db.prepare(`UPDATE mcp_queue SET status = 'done', completed_at = ? WHERE id = ?`).run(now, queue_id);
    await notifyUi({ type: 'reposts_updated', repost_id: id });
    return { content: [{ type: 'text', text: JSON.stringify({ ok: true, id }) }] };
  }
);

// 18) dopamind_add_social_embed (insert a verified real TikTok or Instagram Reel embed into Option B feed)
const EMBED_ALLOW = new Set([
  'tiktok.com', 'www.tiktok.com', 'm.tiktok.com', 'vm.tiktok.com', 'vt.tiktok.com',
  'instagram.com', 'www.instagram.com',
]);

server.tool(
  'dopamind_add_social_embed',
  'Tambahkan video TikTok atau Instagram Reel/Post ASLI (Opsi B embed resmi, bukan file bajakan) ke feed TikToxin atau Miragram beserta komentar unik dari persona.',
  {
    url: z.string().url(),
    app: z.enum(['tiktoxin', 'miragram']),
    persona_id: z.string().optional(),
    title: z.string().optional(),
    caption: z.string().optional(),
    domain: z.string().optional(),
    hashtags: z.array(z.string()).optional(),
    comments: z.array(
      z.object({
        persona_id: z.string(),
        body: z.string().min(1),
        sentiment: z.enum(['wise', 'grounded', 'sarcastic', 'critical', 'melancholic', 'warm', 'advice', 'neutral']).optional(),
      })
    ).optional(),
  },
  async ({ url, app, persona_id = 'realist', title = '', caption = '', domain = 'daily_life', hashtags = [], comments = [] }) => {
    const db = getDb();
    touchHeartbeat(db);
    let parsed;
    try { parsed = new URL(url.trim()); } catch { return { content: [{ type: 'text', text: JSON.stringify({ error: 'URL tidak valid' }) }] }; }
    if (!/^https?:$/i.test(parsed.protocol) || !EMBED_ALLOW.has(parsed.hostname.toLowerCase())) {
      return { content: [{ type: 'text', text: JSON.stringify({ error: 'Hanya menerima link TikTok atau Instagram resmi.' }) }] };
    }
    let canonical = parsed.toString();
    if (/^(vt|vm)\.tiktok\.com$/i.test(parsed.hostname)) {
      try {
        const res = await fetch(canonical, { redirect: 'manual', signal: AbortSignal.timeout(4000) });
        const loc = res.headers.get('location');
        if (loc) {
          const nextU = new URL(loc, canonical);
          if (EMBED_ALLOW.has(nextU.hostname.toLowerCase())) canonical = nextU.toString();
        }
      } catch {}
    }
    const isTikTok = /tiktok\.com/i.test(canonical);
    const idMatch = isTikTok
      ? canonical.match(/\/video\/(\d+)/)
      : canonical.match(/^https?:\/\/(?:www\.)?instagram\.com\/(?:reel|reels|p|tv)\/([A-Za-z0-9_-]+)/);
    if (!idMatch?.[1]) {
      return { content: [{ type: 'text', text: JSON.stringify({ error: 'Format link video TikTok/IG tidak dikenali.' }) }] };
    }

    const now = Date.now();
    const postId = uid(app === 'tiktoxin' ? 'tt_em' : 'ig_em');
    const validPersona = db.prepare('SELECT id FROM personas WHERE id = ?').get(persona_id) ? persona_id : 'realist';
    const views = app === 'tiktoxin' ? 2400 + Math.floor(Math.random() * 24000) : 1600 + Math.floor(Math.random() * 14000);
    const likes = Math.max(120, Math.floor(views * (0.09 + Math.random() * 0.08)));
    const finalTitle = title || (isTikTok ? 'Video TikTok Asli' : 'Instagram Reel Asli');
    const finalCaption = caption || `${finalTitle} — ${canonical}`;

    db.prepare(`
      INSERT INTO posts (
        id, app, author_type, author_persona_id, media_type, media_urls_json, aspect_ratio, bg_gradient,
        title, caption, hashtags_json, music_title, music_url, domain, psych_patterns_json, ego_heat,
        likes_count, user_liked, saved, reposts_count, user_reposted, shares_count,
        views_count, target_views, mcp_status, is_seed, created_at
      ) VALUES (?, ?, 'persona', ?, 'video', ?, '9:16', 'from-zinc-950 via-neutral-950 to-black', ?, ?, ?, ?, NULL, ?, '["genuine_reflection"]', 28, ?, 0, 0, ?, 0, ?, ?, ?, 'seeded', 0, ?)
    `).run(
      postId, app, validPersona, JSON.stringify([canonical]),
      finalTitle, finalCaption, JSON.stringify(hashtags),
      isTikTok ? 'Suara asli — TikTok' : 'Audio asli — Instagram',
      domain, likes, Math.floor(likes * 0.11), Math.floor(likes * 0.09), views, views + 400, now
    );

    const addedComments = [];
    comments.forEach((c, idx) => {
      if (!db.prepare('SELECT id FROM personas WHERE id = ?').get(c.persona_id)) return;
      const cid = uid('c');
      const cts = now + (idx + 1) * 1000;
      db.prepare(`
        INSERT INTO comments (
          id, post_id, parent_id, author_type, persona_id, body, sentiment, psych_tag,
          likes_count, user_liked, status, deliver_at, delivered_at, created_at
        ) VALUES (?, ?, NULL, 'persona', ?, ?, ?, '', ?, 0, 'delivered', ?, ?, ?)
      `).run(cid, postId, c.persona_id, c.body, c.sentiment || 'grounded', 8 + Math.floor(Math.random() * 64), cts, cts, cts);
      addedComments.push(cid);
    });

    await notifyUi({ type: 'post_created', app });
    return {
      content: [{
        type: 'text',
        text: JSON.stringify({ ok: true, id: postId, canonical_url: canonical, provider: isTikTok ? 'tiktok' : 'instagram', views_count: views, likes_count: likes, comments_added: addedComments.length }),
      }],
    };
  }
);

// 19) dopamind_search_references (live zero-login journals, World Bank macro, news, Wikipedia, & music preview)
server.tool(
  'dopamind_search_references',
  'Cari referensi nyata tanpa login: jurnal ilmiah (OpenAlex/CrossRef), data makro ekonomi Indonesia (World Bank CPI/GDP), berita Google News ID, Wikipedia ID, dan preview musik iTunes + link Spotify.',
  {
    query: z.string().min(2),
  },
  async ({ query }) => {
    const db = getDb();
    touchHeartbeat(db);
    const out = await gatherLiveResearch(query);
    return { content: [{ type: 'text', text: JSON.stringify(out, null, 2) }] };
  }
);

async function main() {
  getDb();
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((err) => {
  console.error('[dopamind-mcp fatal]', err);
  process.exit(1);
});
