// Local interactive AI fallback engine (gives real contextual, non-repetitive Indonesian replies
// when live Antigravity MCP or OmniRoute/LLM bridge is idle/disabled).
// Priority order: Antigravity MCP (recent heartbeat) -> OmniRoute/LLM bridge -> Local Interactive AI.

import { getSetting, uid } from './db.mjs';
import { analyzePsychology, computeStaggeredDelaySeconds, domainLabel } from './psych.mjs';
import { getActiveAiEngine, isBridgeEnabled } from './llm_bridge.mjs';

function safeJson(s, fallback) {
  try { return JSON.parse(s); } catch { return fallback; }
}

function pickUnique(pool, recentTexts = []) {
  const used = new Set(recentTexts.map((t) => String(t || '').toLowerCase().trim()));
  const fresh = pool.filter((item) => !used.has(String(item).toLowerCase().trim()));
  const list = fresh.length ? fresh : pool;
  return list[Math.floor(Math.random() * list.length)];
}

function extractFocusWord(text = '') {
  const stop = new Set([
    'yang', 'dan', 'atau', 'tapi', 'kalau', 'kalo', 'buat', 'bisa', 'udah', 'sudah',
    'lagi', 'banget', 'sama', 'dari', 'pada', 'saya', 'aku', 'gue', 'gua', 'kamu',
    'ini', 'itu', 'aja', 'kok', 'sih', 'gak', 'nggak', 'tidak', 'jadi', 'mau', 'apa',
    'kenapa', 'gimana', 'cuma', 'padahal', 'dong', 'nih', 'tuh', 'kan', 'yah', 'bro',
  ]);
  const words = String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9%+\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 4 && !stop.has(w));
  const num = String(text || '').match(/(\+?-?\d+[%x]?|\d+\s?(?:jt|juta|rb|ribu|k|km|m|5k|10k))/i);
  if (num) return num[0];
  return words[0] || '';
}

function composePersonaReply(persona, context) {
  const text = String(context.text || '').trim();
  const focus = extractFocusWord(text);
  const { domain, patterns = [], recentTexts = [] } = context;
  const snippet = text.length > 42 ? `${text.slice(0, 42).trim()}...` : text;
  const lower = text.toLowerCase();
  const isGreeting = /^(hi|halo|hai|hello|p|tes|test|woy|oy|bro|min)\b/i.test(lower) && text.length < 24;
  const isQuestion = text.includes('?') || /\b(gimana|kenapa|menurut|bagus gak|valid gak|aman gak|apa)\b/i.test(lower);
  const isFlex = patterns.includes('hubris_overconfidence') || patterns.includes('humblebrag') || patterns.includes('numeric_flex');
  const isSad = patterns.includes('sadfishing') || patterns.includes('vulnerability') || /\b(capek|sedih|rugi|nyangkut|burnout|stres|males|mager|down)\b/i.test(lower);

  const pid = persona.id;

  if (isGreeting) {
    return pickUnique([
      'eh iya, lagi santai aja nih. ada cerita apa hari ini?',
      'masuk. lagi pengen bahas apa — kuliah, market, olahraga, atau pikiran yang lagi rame?',
      'yo, gimana kabarnya? aman kan hari ini?',
      'halo, baru buka hp nih. kenapa?',
    ], recentTexts);
  }

  if (pid === 'one_word_guy') {
    return pickUnique(
      isFlex ? ['klasik sih', 'hati-hati aja', 'lumayan pede'] : isSad ? ['berat sih', 'istirahat dulu', 'sabar ya'] : ['valid', 'gas pelan', 'nah ini', 'masuk akal'],
      recentTexts
    );
  }

  if (pid === 'elektro_senior' || domain === 'electrical_engineering') {
    if (isQuestion) {
      return pickUnique([
        `Kalau soal ${focus || 'rangkaian ini'}, coba cek tegangan tanpa beban dan common ground dulu sebelum nuduh kodenya.`,
        'Urutan paling aman: ukur supply pakai multimeter, cek pin 3.3V vs 5V, baru naik ke debug serial monitor.',
        'Simulasi hijau sering nipu pas masuk hardware nyata — pastiin decoupling capacitor sama jalur arus udah cukup.',
      ], recentTexts);
    }
    return pickUnique([
      `Menarik catatan soal ${focus || 'project ini'}. Yang penting dokumentasi hasil ukur biar pas demo gak nebak-nebak.`,
      'Kalau pinout dan ground udah beres, setengah drama lab elektro biasanya langsung hilang.',
      'Mantap! Pastikan adaptor nggak drop tegangan pas beban puncak ya.',
    ], recentTexts);
  }

  if (pid === 'swim_coach' || domain === 'swimming') {
    return pickUnique([
      `Buat ${focus || 'sesi kolamnya'}, fokus buang napas di air sampai habis dulu baru naik — bahu otomatis lebih rileks.`,
      'Jangan buru-buru ngejar lap atau waktu. Jaga ritme luncuran dulu, biasanya pace ikut turun sendiri.',
      'Kalau napas mulai panik di lap awal, turunin intensitas 10% dan evaluasi posisi kepala pas ambil napas.',
    ], recentTexts);
  }

  if (pid === 'skeptic' || pid === 'sarcastic_roaster') {
    if (isFlex) {
      return pickUnique([
        `Bilang "${snippet}" kedengarannya santai, tapi jujur ini lagi minta diakui kan?`,
        `Kalau ${focus || 'hasil ini'} benar-benar tenang, biasanya cukup masuk catatan pribadi — gak perlu panggung.`,
        `Oke ${focus || 'mantap'}, sekarang coba tulis: bagian mana yang beneran skill dan mana yang kebetulan searah angin?`,
      ], recentTexts);
    }
    return pickUnique([
      `Menarik sih "${snippet}". Tapi coba cek ulang, itu alasan jujur atau cuma cara halus biar tenang?`,
      'Oke, aku denger — cuma jangan lupa lihat sisi yang paling males kita akui sendiri.',
      `Pertanyaan simpel: minggu depan kamu masih bakal bangga atau malah nyesel sama ${focus || 'pilihan ini'}?`,
    ], recentTexts);
  }

  if (pid === 'blunt' || pid === 'over_hustler') {
    if (isFlex) {
      return pickUnique([
        `Jangan mabuk momentum gara-gara ${focus || 'satu kemenangan'}. Besok mulai lagi dari disiplin nol.`,
        'Percaya diri boleh, tapi jangan sampai berhenti belajar cuma karena angka minggu ini lagi hijau.',
      ], recentTexts);
    }
    if (isSad) {
      return pickUnique([
        'Boleh capek sebentar, tapi abis tidur cukup pilih satu langkah kecil paling nyata hari ini.',
        'Jangan biarin mood ngatur seluruh jadwalmu. Minimal kerjain 10 menit aja dulu.',
      ], recentTexts);
    }
    return pickUnique([
      `Intinya simpel: kurangin alasan di sekitar ${focus || 'rencana ini'}, eksekusi bagian paling kecil dulu.`,
      'Konsisten pas lagi males jauh lebih berharga daripada semangat meledak sehari.',
    ], recentTexts);
  }

  if (pid === 'shitposter' || pid === 'deadpan_joker' || pid === 'chill_comedian') {
    return pickUnique([
      `jujur bagian "${focus || 'ini'}" bikin gue ngakak tipis tapi ya ada benernya juga wkwk`,
      'catatan diterima. besok jangan lupa minum air putih sebelum overthinking ronde kedua.',
      'kalau dipikir-pikir otak kita emang sering kebanyakan tab terbuka ya.',
    ], recentTexts);
  }

  if (pid === 'empath' || pid === 'wholesome_aunt' || pid === 'midnight_poet') {
    if (isSad) {
      return pickUnique([
        'Wajar banget kalau lagi terasa berat. Gak usah semua diselesaikan malam ini — makan, minum, tidur cukup dulu ya.',
        'Aku ikut ngerasa tenang dengernya karena kamu berani jujur. Pelan-pelan aja, gak ada yang ngejar kok.',
      ], recentTexts);
    }
    return pickUnique([
      `Jujur kadang di balik ${focus || 'cerita kayak gini'} kita cuma butuh istirahat sebentar biar kepala adem lagi.`,
      'Semoga habis ini beneran lega ya, bukan cuma kelihatan rapi dari luar.',
    ], recentTexts);
  }

  if (pid === 'advisor' || pid === 'cold_strategist' || pid === 'skeptic_data') {
    return pickUnique([
      `Kalau diukur objektif soal ${focus || 'hal ini'}, cek dulu baseline 30 hari terakhir dan batas risiko terburuknya.`,
      `Pisahkan fakta dari emosi sementara: keputusan yang bagus tetap tahan banting waktu kondisi berbalik arah.`,
      'Simpan angkanya di jurnal biar bulan depan bisa evaluasi tanpa dibumbui perasaan hari ini.',
    ], recentTexts);
  }

  if (pid === 'stoic' || pid === 'wise_elder' || pid === 'idealist_thinker') {
    return pickUnique([
      `Coba tarik napas sebentar: bagian mana dari ${focus || 'situasi ini'} yang benar-benar ada di tanganmu, dan mana yang cuma ingin diakui orang lain?`,
      'Kemenangan dan rasa gagal sama-sama sementara. Yang bertahan lama adalah karakter waktu kamu merespons keduanya.',
      'Tidak semua hal hari ini perlu jawaban besar — cukup ambil satu langkah jujur yang bikin tidurmu tetap tenang.',
    ], recentTexts);
  }

  if (pid === 'antigravity') {
    if (isFlex) {
      return pickUnique([
        `Aku tangkap euforianya di "${snippet}". Sebelum lanjut, jujur sebentar: bagian mana yang bikin kamu paling yakin ini bukan sekadar hoki sesaat?`,
        `Kalau besok ${focus || 'hasil ini'} mendadak balik arah ke nol, perasaanmu bakal tetap tenang atau langsung gelisah?`,
      ], recentTexts);
    }
    if (isSad) {
      return pickUnique([
        `Kedengarannya lagi berat banget ya waktu kamu bilang "${snippet}". Bagian mana yang sebenarnya paling nguras tenaga sekarang?`,
        'Gak perlu langsung kuat atau sok optimis dulu. Cerita aja mentah — hal apa yang paling bikin kepalamu rame hari ini?',
      ], recentTexts);
    }
    if (isQuestion) {
      return pickUnique([
        `Soal "${snippet}" — menurutku kuncinya bukan buru-buru cari jawaban paling keren, tapi cek dulu: kamu pengen ini karena beneran butuh atau takut ketinggalan?`,
        `Kalau kamu harus ngasih saran yang sama ke teman dekat yang lagi di posisi "${focus || 'ini'}", kalimat jujur apa yang bakal kamu bilang?`,
      ], recentTexts);
    }
    return pickUnique([
      `Aku baca "${snippet}". Kalau direnungin pelan, motif utamamu waktu nulis ini lebih ke lega cerita atau lagi butuh validasi?`,
      `Oke, masuk. Terus langkah paling kecil dan realistis yang mau kamu lakuin habis ini apa?`,
      `Lumayan jujur buat dibahas nih. Menurutmu di bagian ${focus || 'cerita tadi'}, titik paling rawan ego atau biasnya di mana?`,
    ], recentTexts);
  }

  return pickUnique([
    `Bener juga soal ${focus || 'itu'}. Yang penting tetap napak tanah dan gak buru-buru.`,
    `Masuk akal sih "${snippet}". Pelan-pelan aja dijalani sambil dilihat hasilnya minggu depan.`,
    `Gue setuju sebagian — cuma tetap perlu cek realita biar gak keikut arus doang.`,
  ], recentTexts);
}

function splitForStyle(persona, text) {
  if (persona.chat_style !== 'bubble_spammer' || text.length < 28) return [text];
  const parts = text.split(/(?<=[.!?—])\s+/).filter(Boolean);
  if (parts.length >= 2) return parts.slice(0, 3);
  const mid = text.indexOf(' ', Math.floor(text.length * 0.45));
  if (mid > 0) return [text.slice(0, mid).trim(), text.slice(mid + 1).trim()];
  return [text];
}

export function runInteractiveFallbackTick(db, broadcast, opts = {}) {
  if (!getSetting(db, 'interactive_fallback', true)) return 0;

  const now = Date.now();
  const timingMode = getSetting(db, 'timing_mode', 'realistic');
  const bridgeOn = isBridgeEnabled(db);
  const aiEngine = getActiveAiEngine(db);
  const lastHb = Number(getSetting(db, 'last_mcp_heartbeat', 0) || 0);
  const mcpRecentlyActive = lastHb > 0 && now - lastHb < 90_000;
  const graceMs = opts.force
    ? 0
    : bridgeOn || aiEngine === 'antigravity' || mcpRecentlyActive
      ? 45_000
      : timingMode === 'instant'
        ? 1_000
        : 4_000;

  const pending = db
    .prepare(`SELECT * FROM mcp_queue WHERE status = 'pending' AND created_at <= ? ORDER BY created_at ASC LIMIT 8`)
    .all(now - graceMs);
  if (pending.length === 0) return 0;

  const personaRows = db.prepare('SELECT * FROM personas WHERE active = 1').all();
  const pMap = Object.fromEntries(personaRows.map((p) => [p.id, p]));
  let handled = 0;

  const claimStmt = db.prepare(`UPDATE mcp_queue SET status = 'claimed' WHERE id = ? AND status = 'pending'`);

  for (const q of pending) {
    // Atomic claim prevents duplicate replies across startup / SSE / bootstrap / interval ticks
    const claimed = claimStmt.run(q.id);
    if (claimed.changes !== 1) continue;

    const payload = safeJson(q.payload_json, {});
    const et = q.event_type;
    const originTs = Number(q.created_at) || now;

    if (et === 'chat_message' && q.thread_id) {
      const thread = db.prepare('SELECT * FROM chat_threads WHERE id = ?').get(q.thread_id);
      if (!thread) {
        db.prepare(`UPDATE mcp_queue SET status = 'done', completed_at = ? WHERE id = ?`).run(now, q.id);
        continue;
      }
      const userText = String(payload.transcript || payload.user_message || '').replace(/^\[Suara\]\s*/i, '').trim();
      const recentRows = db
        .prepare(`SELECT body FROM chat_messages WHERE thread_id = ? AND sender_type = 'persona' ORDER BY created_at DESC LIMIT 8`)
        .all(thread.id);
      const recentTexts = recentRows.map((r) => r.body);
      const analysis = analyzePsychology(userText, { app: thread.app || 'chatarsis' });

      const memberIds = safeJson(thread.member_ids_json, []);
      const responders =
        thread.kind === 'direct'
          ? [pMap[thread.persona_id] || pMap.antigravity].filter(Boolean)
          : (memberIds.length ? memberIds : ['stoic', 'skeptic', 'realist'])
              .map((id) => pMap[id])
              .filter(Boolean)
              .sort(() => Math.random() - 0.5)
              .slice(0, Math.min(2, memberIds.length || 2));

      let deliveredAny = false;
      let readNow = false;

      responders.forEach((persona, rIdx) => {
        const rawReply = composePersonaReply(persona, {
          text: userText,
          domain: payload.domain || analysis.domain,
          patterns: payload.patterns || analysis.patterns,
          recentTexts,
        });
        const bubbles = splitForStyle(persona, rawReply);
        const baseDelaySec = opts.force ? 0 : computeStaggeredDelaySeconds(persona, timingMode, rIdx);
        let bubbleDeliverAt = originTs + baseDelaySec * 1000;

        bubbles.forEach((bubble, bIdx) => {
          if (bIdx > 0) {
            bubbleDeliverAt += opts.force ? 0 : 3_000 + Math.floor(Math.random() * 5_000);
          }
          const isDueNow = bubbleDeliverAt <= now;
          const effectiveTs = isDueNow ? Math.min(now, bubbleDeliverAt) : bubbleDeliverAt;
          const status = isDueNow ? 'delivered' : 'scheduled';
          if (isDueNow || bubbleDeliverAt <= now + 25_000) readNow = true;

          db.prepare(`
            INSERT INTO chat_messages (
              id, thread_id, sender_type, persona_id, body, media_type, reply_to_id,
              reactions_json, psych_tag, tick_status, status, deliver_at, delivered_at, created_at
            ) VALUES (?, ?, 'persona', ?, ?, 'text', ?, '[]', ?, 'read', ?, ?, ?, ?)
          `).run(
            uid('msg'),
            thread.id,
            persona.id,
            bubble,
            rIdx === 0 && bIdx === 0 ? payload.user_message_id || null : null,
            persona.short_label || '',
            status,
            bubbleDeliverAt,
            isDueNow ? effectiveTs : null,
            effectiveTs
          );

          if (isDueNow) {
            deliveredAny = true;
            db.prepare(`UPDATE chat_threads SET last_message_at = MAX(last_message_at, ?), unread_count = unread_count + 1 WHERE id = ?`).run(effectiveTs, thread.id);
            db.prepare(`
              INSERT INTO notifications (id, app, type, actor_persona_id, target_type, target_id, preview, read, created_at)
              VALUES (?, ?, 'message', ?, 'thread', ?, ?, 0, ?)
            `).run(uid('n'), thread.app || 'chatarsis', persona.id, thread.id, `${persona.display_name}: ${bubble.slice(0, 72)}`, effectiveTs);
          }
          recentTexts.push(bubble);
        });
      });

      // Only flip user's message(s) to blue 'read' ticks if reply is already due or within typing window
      if (readNow) {
        db.prepare(`UPDATE chat_messages SET tick_status = 'read' WHERE thread_id = ? AND sender_type = 'user'`).run(thread.id);
      }

      db.prepare(`UPDATE mcp_queue SET status = 'done', completed_at = ? WHERE id = ?`).run(now, q.id);
      if (deliveredAny || readNow) broadcast?.({ type: 'chat_updated', thread_id: thread.id });
      handled++;
    } else if (et === 'user_comment' && q.target_id) {
      const post = db.prepare('SELECT * FROM posts WHERE id = ?').get(q.target_id);
      if (post) {
        const baseRec = Array.isArray(payload.recommended_personas) && payload.recommended_personas.length
          ? payload.recommended_personas
          : ['realist', 'skeptic'];
        const recIds = payload.reply_to_persona_id
          ? [payload.reply_to_persona_id, ...baseRec.filter((id) => id !== payload.reply_to_persona_id)]
          : baseRec;
        const chosen = recIds.map((id) => pMap[id]).filter(Boolean).slice(0, 2);
        if (chosen.length === 0 && pMap.realist) chosen.push(pMap.realist);
        const existing = db.prepare('SELECT body FROM comments WHERE post_id = ?').all(post.id).map((r) => r.body);
        const uText = `${payload.user_comment || ''} (topik: ${domainLabel(post.domain)})`;
        let anyDue = false;
        chosen.forEach((persona, idx) => {
          const body = composePersonaReply(persona, {
            text: payload.user_comment || post.title || uText,
            domain: post.domain,
            patterns: payload.patterns || [],
            recentTexts: existing,
          });
          const delaySec = opts.force ? 0 : computeStaggeredDelaySeconds(persona, timingMode, idx);
          const deliverAt = originTs + delaySec * 1000;
          const isDueNow = deliverAt <= now;
          const effectiveTs = isDueNow ? Math.min(now, deliverAt) : deliverAt;
          db.prepare(`
            INSERT INTO comments (
              id, post_id, parent_id, author_type, persona_id, body, sentiment, psych_tag,
              likes_count, user_liked, status, deliver_at, delivered_at, created_at
            ) VALUES (?, ?, ?, 'persona', ?, ?, ?, '', 0, 0, ?, ?, ?, ?)
          `).run(
            uid('c'),
            post.id,
            payload.parent_id || payload.comment_id || null,
            persona.id,
            body,
            persona.id === 'skeptic' || persona.id === 'sarcastic_roaster' ? 'sarcastic' : 'grounded',
            isDueNow ? 'delivered' : 'scheduled',
            deliverAt,
            isDueNow ? effectiveTs : null,
            effectiveTs
          );
          if (isDueNow) {
            anyDue = true;
            db.prepare(`
              INSERT INTO notifications (id, app, type, actor_persona_id, target_type, target_id, preview, read, created_at)
              VALUES (?, ?, 'comment', ?, 'post', ?, ?, 0, ?)
            `).run(uid('n'), post.app, persona.id, post.id, `${persona.display_name}: ${body.slice(0, 72)}`, effectiveTs);
          }
          existing.push(body);
        });
        if (chosen[0]) {
          const likeDeliverAt = originTs + (opts.force ? 0 : computeStaggeredDelaySeconds(chosen[0], timingMode, 0) * 1000);
          const likeDue = likeDeliverAt <= now;
          const likeEff = likeDue ? Math.min(now, likeDeliverAt) : likeDeliverAt;
          db.prepare(`
            INSERT INTO reactions (id, target_type, target_id, persona_id, kind, note, status, deliver_at, delivered_at, created_at)
            VALUES (?, 'post', ?, ?, 'like', '', ?, ?, ?, ?)
          `).run(uid('rx'), post.id, chosen[0].id, likeDue ? 'delivered' : 'scheduled', likeDeliverAt, likeDue ? likeEff : null, likeEff);
          if (likeDue) {
            db.prepare('UPDATE posts SET likes_count = likes_count + 1 WHERE id = ?').run(post.id);
          }
        }
        if (anyDue) broadcast?.({ type: 'post_updated', post_id: post.id });
      }
      db.prepare(`UPDATE mcp_queue SET status = 'done', completed_at = ? WHERE id = ?`).run(now, q.id);
      handled++;
    } else if (et === 'post_created' && q.target_id) {
      const post = db.prepare('SELECT * FROM posts WHERE id = ?').get(q.target_id);
      if (post) {
        const rec = (payload.recommended_personas || ['stoic', 'skeptic', 'realist']).map((id) => pMap[id]).filter(Boolean).slice(0, 3);
        const existing = db.prepare('SELECT body FROM comments WHERE post_id = ?').all(post.id).map((r) => r.body);
        let anyDue = false;
        rec.forEach((persona, idx) => {
          const body = composePersonaReply(persona, {
            text: `${post.title} ${post.caption}`,
            domain: post.domain,
            patterns: payload.patterns || [],
            recentTexts: existing,
          });
          const delaySec = opts.force ? 0 : computeStaggeredDelaySeconds(persona, timingMode, idx);
          const deliverAt = originTs + delaySec * 1000;
          const isDueNow = deliverAt <= now;
          const effectiveTs = isDueNow ? Math.min(now, deliverAt) : deliverAt;
          db.prepare(`
            INSERT INTO comments (
              id, post_id, parent_id, author_type, persona_id, body, sentiment, psych_tag,
              likes_count, user_liked, status, deliver_at, delivered_at, created_at
            ) VALUES (?, ?, NULL, 'persona', ?, ?, 'grounded', ?, 0, 0, ?, ?, ?, ?)
          `).run(
            uid('c'),
            post.id,
            persona.id,
            body,
            persona.short_label,
            isDueNow ? 'delivered' : 'scheduled',
            deliverAt,
            isDueNow ? effectiveTs : null,
            effectiveTs
          );
          if (isDueNow) {
            anyDue = true;
            db.prepare(`
              INSERT INTO notifications (id, app, type, actor_persona_id, target_type, target_id, preview, read, created_at)
              VALUES (?, ?, 'comment', ?, 'post', ?, ?, 0, ?)
            `).run(uid('n'), post.app, persona.id, post.id, `${persona.display_name}: ${body.slice(0, 72)}`, effectiveTs);
          }
          existing.push(body);
        });
        db.prepare(`UPDATE posts SET mcp_status = 'responded' WHERE id = ?`).run(post.id);
        if (anyDue) {
          db.prepare(`UPDATE posts SET likes_count = likes_count + 2 WHERE id = ?`).run(post.id);
          broadcast?.({ type: 'post_updated', post_id: post.id });
        }
      }
      db.prepare(`UPDATE mcp_queue SET status = 'done', completed_at = ? WHERE id = ?`).run(now, q.id);
      handled++;
    } else if ((et === 'story_created' || et === 'story_reply') && q.target_id) {
      const persona = pMap[payload.persona_id] || pMap.antigravity || personaRows[0];
      if (persona) {
        const threadId = `thread_${persona.id}`;
        db.prepare(`
          INSERT OR IGNORE INTO chat_threads (
            id, app, kind, title, description, persona_id, member_ids_json, avatar_gradient, initials,
            pinned, archived, unread_count, last_message_at, created_at
          ) VALUES (?, 'chatarsis', 'direct', ?, ?, ?, ?, ?, ?, 0, 0, 0, ?, ?)
        `).run(threadId, persona.display_name, persona.bio || '', persona.id, JSON.stringify([persona.id]), persona.avatar_gradient, persona.initials, originTs, originTs);
        const reply = composePersonaReply(persona, {
          text: payload.reply || payload.caption || payload.text || 'story kamu',
          domain: payload.domain || 'daily_life',
          patterns: payload.patterns || [],
        });
        const delaySec = opts.force ? 0 : computeStaggeredDelaySeconds(persona, timingMode, 0);
        const deliverAt = originTs + delaySec * 1000;
        const isDueNow = deliverAt <= now;
        const effectiveTs = isDueNow ? Math.min(now, deliverAt) : deliverAt;
        db.prepare(`
          INSERT INTO chat_messages (
            id, thread_id, sender_type, persona_id, body, media_type,
            reactions_json, psych_tag, tick_status, status, deliver_at, delivered_at, created_at
          ) VALUES (?, ?, 'persona', ?, ?, 'text', '[]', ?, 'read', ?, ?, ?, ?)
        `).run(
          uid('msg'),
          threadId,
          persona.id,
          reply,
          persona.short_label,
          isDueNow ? 'delivered' : 'scheduled',
          deliverAt,
          isDueNow ? effectiveTs : null,
          effectiveTs
        );
        if (isDueNow) {
          db.prepare(`UPDATE chat_threads SET last_message_at = MAX(last_message_at, ?), unread_count = unread_count + 1 WHERE id = ?`).run(effectiveTs, threadId);
          db.prepare(`
            INSERT INTO notifications (id, app, type, actor_persona_id, target_type, target_id, preview, read, created_at)
            VALUES (?, 'chatarsis', 'message', ?, 'thread', ?, ?, 0, ?)
          `).run(uid('n'), persona.id, threadId, `${persona.display_name}: ${reply.slice(0, 72)}`, effectiveTs);
          broadcast?.({ type: 'chat_updated', thread_id: threadId });
        }
      }
      db.prepare(`UPDATE mcp_queue SET status = 'done', completed_at = ? WHERE id = ?`).run(now, q.id);
      handled++;
    } else if ((et === 'repost_created' || et === 'repost_reply') && q.target_id) {
      const rp = db.prepare('SELECT * FROM reposts WHERE id = ?').get(payload.repost_id || q.target_id);
      if (rp) {
        const persona = pMap[rp.author_persona_id] || pMap.realist || personaRows[0];
        if (persona) {
          const reply = composePersonaReply(persona, {
            text: payload.user_reply || payload.note || rp.note || 'repost kamu',
            domain: 'daily_life',
          });
          const delaySec = opts.force ? 0 : computeStaggeredDelaySeconds(persona, timingMode, 0);
          const deliverAt = originTs + delaySec * 1000;
          const effectiveTs = Math.min(now, deliverAt);
          db.prepare(`
            INSERT INTO repost_replies (id, repost_id, author_type, author_persona_id, body, created_at)
            VALUES (?, ?, 'persona', ?, ?, ?)
          `).run(uid('rpr'), rp.id, persona.id, reply, effectiveTs);
          broadcast?.({ type: 'reposts_updated', repost_id: rp.id });
        }
      }
      db.prepare(`UPDATE mcp_queue SET status = 'done', completed_at = ? WHERE id = ?`).run(now, q.id);
      handled++;
    } else {
      // Never emit unsolicited cold DMs for unhandled events
      db.prepare(`UPDATE mcp_queue SET status = 'done', completed_at = ? WHERE id = ?`).run(now, q.id);
    }
  }

  return handled;
}

export async function answerTakoQuestion(db, { post_id, question }) {
  const q = String(question || '').trim();
  if (!q) return { answer: 'Tanyakan apa saja soal video ini, sudut pandang risiko, atau topik seperti elektro, renang, stoikisme, dan saham.', matched_post_ids: [] };
  const ql = q.toLowerCase();
  const post = post_id ? db.prepare('SELECT * FROM posts WHERE id = ?').get(post_id) : null;
  const allPosts = db.prepare('SELECT id, app, title, caption, domain, media_urls_json, views_count, likes_count FROM posts ORDER BY created_at DESC LIMIT 60').all();

  const matches = allPosts
    .filter((p) => {
      if (p.id === post_id) return false;
      const hay = `${p.title} ${p.caption} ${domainLabel(p.domain)}`.toLowerCase();
      return ql.split(/\s+/).filter((w) => w.length >= 3).some((w) => hay.includes(w));
    })
    .slice(0, 3);

  const comments = post
    ? db
        .prepare(`SELECT c.body, p.display_name, c.sentiment FROM comments c LEFT JOIN personas p ON p.id = c.persona_id WHERE c.post_id = ? AND c.status = 'delivered' ORDER BY c.likes_count DESC LIMIT 5`)
        .all(post.id)
    : [];

  let answer = '';
  if (post && (ql.includes('konteks') || ql.includes('maksud') || ql.includes('ringkas') || ql.includes('video ini') || ql.includes('siapa'))) {
    const isEmbed = /tiktok\.com|instagram\.com/i.test(post.media_urls_json || '');
    const topC = comments[0];
    answer = `**${post.title || 'Video ini'}** (${domainLabel(post.domain)}${isEmbed ? ' · sumber asli TikTok/IG' : ''}): ${post.caption.slice(0, 180)} ` +
      `Saat ini tercatat **${post.views_count.toLocaleString('id-ID')}** tayangan & **${post.likes_count.toLocaleString('id-ID')}** suka.` +
      (topC ? `\n\nReaksi paling banyak disukai (${topC.display_name || 'Warga'}): "${topC.body}"` : '');
  } else if (post && (ql.includes('objektif') || ql.includes('risiko') || ql.includes('sudut pandang') || ql.includes('komentar') || ql.includes('debat'))) {
    const crit = comments.find((c) => c.sentiment === 'critical' || c.sentiment === 'sarcastic');
    const advice = comments.find((c) => c.sentiment === 'advice' || c.sentiment === 'wise' || c.sentiment === 'grounded');
    answer = `Sudut pandang objektif buat **${post.title || domainLabel(post.domain)}**:\n` +
      (crit ? `- Sisi kritis (${crit.display_name}): "${crit.body}"\n` : '') +
      (advice ? `- Sisi membumi (${advice.display_name}): "${advice.body}"\n` : '') +
      `\nAmbil intinya tanpa terbawa euforia: praktikkan satu hal terukur yang bisa dicek lagi minggu depan.`;
  } else if (matches.length > 0) {
    answer = `Ketemu ${matches.length} video relevan untuk "${q}" (${matches.map((m) => m.title).filter(Boolean).join(', ')}). Klik kartunya di bawah buat langsung tonton.`;
  } else if (post) {
    answer = `Dari video **${post.title || domainLabel(post.domain)}**: intinya membahas ${post.caption.slice(0, 130)}. Kalau kamu mau sudut pandang lebih tajam, coba tanyakan "apa risiko atau sisi kritisnya?" atau sebut topik spesifik (esp32, renang, stoik, saham).`;
  } else {
    answer = `Coba ketik kata kunci seperti "esp32", "renang", "filosofi teras", "saham", atau tanyakan "konteks video ini".`;
  }

  return {
    answer,
    matched_post_ids: matches.map((m) => m.id),
  };
}
