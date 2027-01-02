// Smart local interactive fallback engine (used when OmniRoute & Antigravity MCP are offline/idle).
// Eliminates broken word-slot interpolation, handles corrections/protests & photo limits honestly,
// and fetches real live evidence docs (OpenAlex/World Bank/News/Wiki) & Spotify/iTunes music previews.

import { getSetting, uid } from '../db/db.mjs';
import { analyzePsychology, computeStaggeredDelaySeconds, domainLabel } from './psych.mjs';
import { getActiveAiEngine, isBridgeEnabled } from './llm_bridge.mjs';
import { createMarkdownDocument, describeStickerIfAny, getCrossAppMemory, searchInternalPosts } from './agent_tools.mjs';
import { cleanResearchQuery, detectResearchIntent, gatherLiveResearch, searchMusicNoLogin } from './research_tools.mjs';
import { evaluateAndBumpStreak } from '../db/streak_utils.mjs';

let _fallbackRunning = false;

function safeJson(s, fallback) {
  try { return JSON.parse(s); } catch { return fallback; }
}

function pickUnique(pool, recentTexts = []) {
  const used = new Set(recentTexts.map((t) => String(t || '').toLowerCase().trim()));
  const fresh = pool.filter((item) => !used.has(String(item).toLowerCase().trim()));
  const list = fresh.length ? fresh : pool;
  return list[Math.floor(Math.random() * list.length)];
}

const SLANG_STOP_WORDS = new Set([
  'yang', 'dan', 'atau', 'tapi', 'kalau', 'kalo', 'buat', 'bisa', 'udah', 'sudah',
  'lagi', 'banget', 'sama', 'dari', 'pada', 'saya', 'aku', 'gue', 'gua', 'kamu',
  'ini', 'itu', 'aja', 'kok', 'sih', 'gak', 'nggak', 'tidak', 'jadi', 'mau', 'apa',
  'kenapa', 'gimana', 'cuma', 'padahal', 'dong', 'nih', 'tuh', 'kan', 'yah', 'bro',
  'kaga', 'kagak', 'terlalu', 'bukan', 'kasih', 'mksd', 'maksud', 'apaan', 'apasih',
  'katanya', 'sekarang', 'tadi', 'baru', 'nanti', 'langsung', 'kirim', 'loh', 'deh',
  'yg', 'dg', 'utk', 'dgn', 'bgt', 'nih', 'saja', 'tolong', 'cari', 'cariin', 'dong',
  'dokumen', 'bukti', 'riset', 'data', 'angka', 'link', 'video', 'foto', 'fotoin',
  'file', 'info', 'tahu', 'tau', 'ada', 'punya', 'berhubungan', 'tentang', 'soal',
  'jelaskan', 'penyebab', 'mengapa', 'bagaimana', 'rangkum', 'rangkuman', 'susun',
  'bandingkan', 'secara', 'rinci', 'terbaru', 'sebutkan', 'tuliskan', 'uraikan',
  'pengertian', 'contoh', 'daftar', 'cara', 'untuk', 'dalam', 'dengan', 'sebuah',
  'serta', 'perbedaan', 'faktor', 'dampak', 'manfaat', 'fungsi', 'proses', 'jenis',
  'solusi', 'mengatasi', 'detail', 'singkat', 'lengkap', 'bantu', 'saran',
]);

function extractTopicLabel(text = '') {
  const cleaned = cleanResearchQuery(text)
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !SLANG_STOP_WORDS.has(w))
    .slice(0, 4)
    .join(' ')
    .trim();
  return cleaned;
}

function isProtestOrCorrection(text = '') {
  return /\b(kaga\s*nyambung|gak\s*nyambung|nggak\s*nyambung|salah\s*paham|apasih|apa\s*sih|puitis|npd|bukan\s*maksud|bukan\s*mksd|maksud\s*saya|katanya\s*mau|gimana\s*si|ngelantur|goblok)\b/i.test(String(text || ''));
}

function isPhotoRequest(text = '') {
  return /\b(foto\s*in|fotoin|foto\s+meja|mana\s+foto|kirim\s+foto|screenshot|ss\s+dong|liatin\s+foto|lihat\s+foto)\b/i.test(String(text || ''));
}

function wantsInternalVideo(text = '') {
  return /\b(video|konten|reel|tiktok|tiktoxin|miragram|postingan|tontonan|link\s+video)\b/i.test(String(text || ''));
}

function formatEvidenceMarkdown(topicLabel, research) {
  const lines = [
    `# Bukti & Referensi: ${topicLabel}`,
    '',
    `Disusun otomatis dari sumber publik bebas-login pada ${new Date().toLocaleDateString('id-ID', { day: '2-digit', month: 'long', year: 'numeric' })}.`,
  ];

  if (research.macro_data?.length > 0) {
    lines.push('', '## Data Makro Resmi (World Bank — Indonesia)');
    for (const m of research.macro_data) {
      lines.push(`- **${m.label}** (${m.country})${m.last_updated ? ` · update ${m.last_updated}` : ''}`);
      for (const pt of m.points || []) {
        lines.push(`  - ${pt.year}: **${pt.value}${m.unit || ''}**`);
      }
      if (m.url) lines.push(`  - Sumber: ${m.url}`);
    }
  }

  if (research.journals?.length > 0) {
    lines.push('', '## Jurnal Ilmiah (OpenAlex / CrossRef)');
    for (const j of research.journals) {
      lines.push(
        `- **${j.title}** (${j.year || 'n.d.'}) — *${j.authors}* · ${j.venue} (dikutip ${j.cited_by}x)`
      );
      if (j.snippet) lines.push(`  > ${j.snippet}`);
      if (j.url) lines.push(`  - Link: ${j.url}`);
    }
  }

  if (research.news_and_web?.length > 0) {
    lines.push('', '## Berita & Artikel Referensi (Google News ID / Wikipedia ID)');
    for (const n of research.news_and_web) {
      lines.push(`- **${n.title}** — ${n.publisher || n.source}`);
      if (n.snippet) lines.push(`  - ${n.snippet}`);
      if (n.url) lines.push(`  - Link: ${n.url}`);
    }
  }

  return lines.join('\n');
}

function summarizeEvidenceInline(topicLabel, research) {
  const parts = [];
  if (research.macro_data?.length > 0) {
    const m = research.macro_data[0];
    const recent = (m.points || []).slice(-2).map((p) => `${p.year}: ${p.value}${m.unit || ''}`).join(', ');
    if (recent) parts.push(`data World Bank ${m.label} (${recent})`);
  }
  if (research.journals?.length > 0) {
    parts.push(`${research.journals.length} jurnal ilmiah (mis. "${research.journals[0].title.slice(0, 60)}")`);
  }
  if (research.news_and_web?.length > 0) {
    parts.push(`${research.news_and_web.length} berita/artikel referensi`);
  }
  if (parts.length === 0) {
    return `Aku sudah coba cari referensi soal "${topicLabel}" tapi belum ketemu sumber kuat yang cocok.`;
  }
  return `Nih aku rangkumin dokumen bukti untuk "${topicLabel}" berisi ${parts.join(', ')}. File .md-nya langsung aku lampirkan di atas ya.`;
}

function composePersonaReply(persona, context) {
  const text = describeStickerIfAny(String(context.text || '').trim());
  const {
    domain = 'daily_life',
    patterns = [],
    recentTexts = [],
    ego_heat = 22,
    conversation_mode = 'casual_human',
    isStoryReply = false,
    storyOwnerIsSelf = false,
    storyText = '',
  } = context;
  const lower = text.toLowerCase();
  const isGreeting = /^(hi|halo|hai|hello|p|tes|test|woy|oy|bro|min)\b/i.test(lower) && text.length < 24;
  const isBanter = /\b(wkwk|haha|hehe|anjir|bjir|ngakak|becanda|bercanda|santuy|santai)\b/i.test(lower);
  const isQuestion = text.includes('?') || /\b(gimana|kenapa|menurut|bagus gak|valid gak|aman gak|apa)\b/i.test(lower);
  const isFlex = ego_heat >= 62 && (patterns.includes('hubris_overconfidence') || patterns.includes('humblebrag') || patterns.includes('numeric_flex'));
  const isSad = patterns.includes('sadfishing') || patterns.includes('vulnerability') || /\b(capek|sedih|rugi|nyangkut|burnout|stres|males|mager|down)\b/i.test(lower);

  const pid = persona.id;

  // 1) User protest / correction / misunderstanding -> admit honestly, ZERO gaslighting!
  if (isProtestOrCorrection(text)) {
    if (pid === 'skeptic' || pid === 'blunt' || pid === 'sarcastic_roaster') {
      return pickUnique([
        'Eh iya sori, tadi gue salah tangkap maksud lu. Coba sebutin inti yang lu tanya biar gue jawab lurus.',
        'Fair, tadi respons gue malah melenceng. Balik ke topik lu — bagian mana yang mau kita bahas sekarang?',
      ], recentTexts);
    }
    return pickUnique([
      'Eh sori bro, tadi aku malah salah tangkap maksudmu. Biar gak melenceng lagi, kamu pengen bahas bagian mananya nih?',
      'Iya sori ya, jawaban tadi malah gak nyambung sama pertanyaanmu. Coba kasih tau singkat intinya, nanti aku jawab langsung ke topik.',
      'Fair banget koreksinya, aku salah baca konteks tadi. Lanjut bahas yang kamu maksud aja — bagian mana nih?',
    ], recentTexts);
  }

  // 2) Real-time photo/screenshot request -> honest capability limit, ZERO hallucinated messy desk!
  if (isPhotoRequest(text)) {
    return pickUnique([
      'Sori bro, aku belum bisa ambil foto atau screenshot langsung sekarang. Kalau mau, aku jelasin detail angkanya atau cariin referensi datanya di sini.',
      'Lagi belum bisa kirim foto/SS live sekarang bro. Mau aku tulis poin-poinnya langsung di chat aja?',
    ], recentTexts);
  }

  // 3) Reply to persona's OWN story -> speak as the owner of that story!
  if (isStoryReply && storyOwnerIsSelf) {
    const shortSt = storyText ? ` ("${storyText.slice(0, 42)}")` : '';
    return pickUnique([
      `Soal story yang tadi${shortSt}, masih aku pantau pelan-pelan kok — belum buru-buru ambil keputusan. Kamu sendiri gimana, lagi ngikutin juga?`,
      `Iya masih sesuai catatan di story tadi${shortSt} bro. Intinya tetap disiplin nunggu konfirmasi, gak mau asal gas.`,
    ], recentTexts);
  }

  if (isGreeting) {
    return pickUnique([
      'eh iya, lagi santai aja nih. ada cerita apa hari ini?',
      'halo! lagi bahas apa nih?',
      'yo, gimana kabarnya? aman kan hari ini?',
      'halo, baru buka hp nih. kenapa?',
    ], recentTexts);
  }

  if (domain === 'food_culinary') {
    return pickUnique([
      'jujur bahas makanan enak gini jadi ikut laper wkwk. kamu biasa langganan di daerah mana?',
      'nah iya, yang penting bumbunya berasa dan porsinya masuk akal. makan pas masih panas paling mantap haha',
      'wah itu sih jarang salah buat naikin mood. pedes atau kalem nih seleramu?',
    ], recentTexts);
  }

  if (domain === 'travel_places') {
    return pickUnique([
      'kalau jalan ke tempat wisata paling enak berangkat pagi biar gak kejebak macet sama masih sepi',
      'wah seru juga tuh buat ganti suasana. cuaca di sana lagi adem gak?',
      'jujur tempat yang gak terlalu rame emang lebih nyaman buat santai sih',
    ], recentTexts);
  }

  if (isBanter && conversation_mode === 'casual_human') {
    return pickUnique([
      'wkwk iya juga sih, santai aja gak usah dibikin serius',
      'haha oke fair, gue ngakak juga baca balasanmu barusan',
      'nah gitu dong, santai aja ngobrolnya wkwk',
    ], recentTexts);
  }

  if (pid === 'one_word_guy') {
    return pickUnique(
      isFlex ? ['klasik sih', 'hati-hati aja'] : isSad ? ['berat sih', 'istirahat dulu'] : ['valid', 'gas pelan', 'masuk akal'],
      recentTexts
    );
  }

  if (pid === 'elektro_senior' || domain === 'electrical_engineering') {
    if (isQuestion) {
      return pickUnique([
        'Coba cek tegangan tanpa beban dan common ground dulu sebelum nuduh kodenya.',
        'Urutan paling aman: ukur supply pakai multimeter, cek pin 3.3V vs 5V, baru naik ke debug serial monitor.',
      ], recentTexts);
    }
    return pickUnique([
      'Kalau pinout dan ground udah beres, setengah drama lab elektro biasanya langsung hilang.',
      'Mantap! Pastikan adaptor nggak drop tegangan pas beban puncak ya.',
    ], recentTexts);
  }

  if (pid === 'swim_coach' || domain === 'swimming') {
    return pickUnique([
      'Fokus buang napas di air sampai habis dulu baru naik — bahu otomatis lebih rileks.',
      'Jangan buru-buru ngejar lap atau waktu. Jaga ritme luncuran dulu, biasanya pace ikut turun sendiri.',
    ], recentTexts);
  }

  if (pid === 'skeptic' || pid === 'sarcastic_roaster') {
    if (isFlex) {
      return pickUnique([
        'Kedengarannya santai banget, tapi jujur ini lagi pengen diakui kan?',
        'Coba tulis: bagian mana yang beneran skill dan mana yang kebetulan searah angin?',
      ], recentTexts);
    }
    return pickUnique([
      'Oke, aku denger — cuma jangan lupa lihat sisi yang paling males kita akui sendiri.',
      'Pertanyaan simpel: minggu depan kamu masih bakal bangga atau malah nyesel sama pilihan ini?',
    ], recentTexts);
  }

  if (pid === 'blunt' || pid === 'over_hustler') {
    if (isFlex) {
      return pickUnique([
        'Jangan mabuk momentum gara-gara satu kemenangan. Besok mulai lagi dari disiplin nol.',
        'Percaya diri boleh, tapi jangan sampai berhenti belajar cuma karena angka minggu ini lagi hijau.',
      ], recentTexts);
    }
    if (isSad) {
      return pickUnique([
        'Boleh capek sebentar, tapi abis tidur cukup pilih satu langkah kecil paling nyata hari ini.',
      ], recentTexts);
    }
    return pickUnique([
      'Intinya simpel: kurangin alasan, eksekusi bagian paling kecil dulu.',
      'Konsisten pas lagi males jauh lebih berharga daripada semangat meledak sehari.',
    ], recentTexts);
  }

  if (pid === 'shitposter' || pid === 'deadpan_joker' || pid === 'chill_comedian') {
    return pickUnique([
      'catatan diterima. besok jangan lupa minum air putih sebelum overthinking ronde kedua wkwk',
      'kalau dipikir-pikir otak kita emang sering kebanyakan tab terbuka ya.',
    ], recentTexts);
  }

  if (pid === 'empath' || pid === 'wholesome_aunt' || pid === 'midnight_poet') {
    if (isSad) {
      return pickUnique([
        'Wajar banget kalau lagi terasa berat. Gak usah semua diselesaikan malam ini — makan, minum, tidur cukup dulu ya.',
        'Pelan-pelan aja, gak ada yang ngejar kok. Cerita aja bagian yang paling kerasa penuh.',
      ], recentTexts);
    }
    return pickUnique([
      'Semoga habis ini beneran lega ya, bukan cuma kelihatan rapi dari luar.',
      'Dengerin ritme badan sendiri juga penting kok, santai aja dulu.',
    ], recentTexts);
  }

  if (pid === 'advisor' || pid === 'cold_strategist' || pid === 'skeptic_data') {
    if (conversation_mode === 'casual_human' && !isFlex && !isSad) {
      return pickUnique([
        'Oke, jelas kok. Ada bagian spesifik yang lagi mau dicek atau dibandingin?',
        'Sip, santai aja. Kalau butuh data atau angka pembandingnya sebutin topiknya biar aku cariin.',
      ], recentTexts);
    }
    return pickUnique([
      'Pisahkan fakta dari emosi sementara: keputusan yang bagus tetap tahan banting waktu kondisi berbalik arah.',
      'Kalau diukur objektif, cek baseline datanya dulu dan tentukan batas risiko terburuk sebelum melangkah.',
    ], recentTexts);
  }

  if (pid === 'stoic' || pid === 'wise_elder' || pid === 'idealist_thinker') {
    if (conversation_mode === 'casual_human' && !isFlex && !isSad) {
      return pickUnique([
        'Menarik sih, kamu sendiri paling suka bagian mananya?',
        'Santai aja, kedengarannya asik tuh buat dijalanin pas waktu luang.',
      ], recentTexts);
    }
    return pickUnique([
      'Coba tarik napas sebentar: bagian mana yang benar-benar ada di tanganmu sekarang?',
      'Yang penting tetap tenang di dua kondisi — pas lagi enak maupun pas lagi kurang oke.',
    ], recentTexts);
  }

  if (pid === 'antigravity') {
    if (isFlex) {
      return pickUnique([
        'Aku tangkap euforianya. Jujur sebentar: bagian mana yang bikin kamu yakin ini bukan sekadar hoki sesaat?',
        'Kalau besok hasilnya mendadak balik arah ke nol, perasaanmu bakal tetap tenang atau langsung gelisah?',
      ], recentTexts);
    }
    if (isSad) {
      return pickUnique([
        'Kedengarannya lagi berat banget ya. Bagian mana yang sebenarnya paling nguras tenaga sekarang?',
        'Gak perlu sok optimis dulu. Cerita aja mentah — hal apa yang paling bikin kepalamu rame hari ini?',
      ], recentTexts);
    }
    if (isQuestion) {
      return pickUnique([
        'Biar tepat sasaran, kamu lagi pengen cek data/fakta praktisnya atau mau diskusi sudut pandangnya?',
        'Kalau bisa pilih satu langkah paling simpel yang langsung bisa dicoba hari ini, mana yang paling masuk akal buatmu?',
      ], recentTexts);
    }
    return pickUnique([
      'Oke masuk. Mau lanjut bahas detailnya atau cari referensi/data buat ini?',
      'Sip, paham. Habis ini rencanamu mau ngapain?',
    ], recentTexts);
  }

  return pickUnique([
    'Oke, nyambung kok. Gimana kelanjutannya?',
    'Haha iya masuk akal sih. Santai aja dijalanin sesuai ritme.',
    'Sip, noted! Kalau ada topik spesifik tinggal lempar aja.',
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

function getNextMonotonicDeliverAt(db, threadId, desiredDeliverAt) {
  const row = db
    .prepare(`SELECT COALESCE(MAX(deliver_at), 0) as ms FROM chat_messages WHERE thread_id = ? AND status = 'scheduled'`)
    .get(threadId);
  const maxScheduled = Number(row?.ms || 0);
  if (maxScheduled > 0 && desiredDeliverAt <= maxScheduled) {
    return maxScheduled + 2000;
  }
  return desiredDeliverAt;
}

export async function runInteractiveFallbackTick(db, broadcast, opts = {}) {
  if (_fallbackRunning && !opts.force) return 0;
  if (!getSetting(db, 'interactive_fallback', true)) return 0;

  _fallbackRunning = true;
  try {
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
    const socialPersonaRows = personaRows.filter((p) => p.id !== 'dopamind_ai');
    let handled = 0;

    const claimStmt = db.prepare(`UPDATE mcp_queue SET status = 'claimed' WHERE id = ? AND status = 'pending'`);

    for (const q of pending) {
      const claimed = claimStmt.run(q.id);
      if (claimed.changes !== 1) continue;

      const payload = safeJson(q.payload_json, {});
      const et = q.event_type;
      const originTs = Number(q.created_at) || now;

      if ((et === 'chat_message' || et === 'story_reply') && q.thread_id) {
        const thread = db.prepare('SELECT * FROM chat_threads WHERE id = ?').get(q.thread_id);
        if (!thread || thread.thread_type === 'self' || thread.id === 'thread_self' || thread.thread_type === 'channel') {
          db.prepare(`UPDATE mcp_queue SET status = 'done', completed_at = ? WHERE id = ?`).run(now, q.id);
          continue;
        }
        const isDopamindAi = thread.thread_type === 'ai' || thread.id === 'thread_dopamind_ai';
        const userText = String(payload.transcript || payload.reply || payload.user_message || '').replace(/^\[Suara\]\s*/i, '').trim();
        const prevMsgs = db
          .prepare(`SELECT sender_type, body FROM chat_messages WHERE thread_id = ? AND status IN ('delivered','scheduled') ORDER BY created_at DESC LIMIT 8`)
          .all(thread.id)
          .reverse();
        const recentTexts = prevMsgs.filter((r) => r.sender_type === 'persona').map((r) => r.body);
        const analysis = analyzePsychology(userText, { app: thread.app || 'chatarsis' });

        const memberIds = safeJson(thread.member_ids_json, []);
        const responders = isDopamindAi
          ? [pMap.dopamind_ai].filter(Boolean)
          : et === 'story_reply' && payload.persona_id && pMap[payload.persona_id] && payload.persona_id !== 'dopamind_ai'
            ? [pMap[payload.persona_id]]
            : thread.kind === 'direct'
              ? [pMap[thread.persona_id] || pMap.antigravity].filter(Boolean)
              : (memberIds.length ? memberIds : ['stoic', 'skeptic', 'realist'])
                  .filter((id) => id !== 'dopamind_ai')
                  .map((id) => pMap[id])
                  .filter(Boolean)
                  .sort(() => Math.random() - 0.5)
                  .slice(0, Math.min(2, memberIds.length || 2));

        let deliveredAny = false;
        let readNow = false;

        // Gather live research/music ONCE per event if requested
        const wantsDoc = /\b(dokumen|catatan|rangkuman|checklist|file|bukti)\b/i.test(userText);
        const intent = detectResearchIntent(userText);
        let combinedTopic = extractTopicLabel(userText);
        if (!combinedTopic && (wantsDoc || intent.wantsResearch)) {
          const histText = prevMsgs
            .slice(-4)
            .map((m) => String(m.body || ''))
            .join(' ');
          combinedTopic = extractTopicLabel(histText);
        }

        let liveResearch = null;
        if ((wantsDoc || intent.wantsResearch || (isDopamindAi && userText.length > 8)) && combinedTopic) {
          liveResearch = await gatherLiveResearch(combinedTopic).catch(() => null);
        }
        let musicTrack = null;
        if (intent.wantsMusic) {
          const tracks = await searchMusicNoLogin(userText, 1).catch(() => []);
          musicTrack = tracks[0] || null;
        }

        for (let rIdx = 0; rIdx < responders.length; rIdx++) {
          const persona = responders[rIdx];
          const isInternalVideoReq = wantsInternalVideo(userText);
          const matchedPosts = isInternalVideoReq ? searchInternalPosts(db, userText, 3) : [];
          let refPostId = null;
          let mediaUrl = null;
          let msgMediaType = 'text';
          let rawReply = '';

          const recentCross = getCrossAppMemory(db, persona.id, thread.id);
          const crossSnippet = recentCross.cross_app_chats.slice(-1)[0];

          if (isDopamindAi || persona.id === 'dopamind_ai') {
            const hasRealData =
              liveResearch &&
              ((liveResearch.journals?.length || 0) > 0 ||
                (liveResearch.macro_data?.length || 0) > 0 ||
                (liveResearch.news_and_web?.length || 0) > 0);
            if (hasRealData) {
              const sections = [`Ringkasan informasi untuk: "${combinedTopic || userText}"`];
              if (liveResearch.macro_data?.length > 0) {
                const m = liveResearch.macro_data[0];
                const pts = (m.points || []).slice(-4).map((p) => `- ${p.year}: ${p.value}${m.unit || ''}`).join('\n');
                sections.push(`\nData Makro (${m.label} — ${m.country}):\n${pts}`);
              }
              if (liveResearch.journals?.length > 0) {
                const jList = liveResearch.journals.slice(0, 3).map((j) => `- ${j.title} (${j.year || 'n.d.'}) — ${j.venue}`).join('\n');
                sections.push(`\nReferensi Ilmiah:\n${jList}`);
              }
              if (liveResearch.news_and_web?.length > 0) {
                const nList = liveResearch.news_and_web.slice(0, 3).map((n) => `- ${n.title} (${n.publisher || n.source})`).join('\n');
                sections.push(`\nSumber Terkini:\n${nList}`);
              }
              if (wantsDoc) {
                const docContent = formatEvidenceMarkdown(combinedTopic || userText, liveResearch);
                const saved = createMarkdownDocument(`Ringkasan - ${combinedTopic || 'Informasi'}`, docContent);
                mediaUrl = saved.media_url;
                msgMediaType = 'document';
              }
              rawReply = sections.join('\n');
            } else if (/tulis|pesan|email|draft|rapikan/i.test(userText)) {
              rawReply = [
                'Berikut struktur pesan yang jelas dan profesional:',
                '',
                '1. Pembuka: Salam singkat dan konteks tujuan pesan.',
                '2. Inti informasi: Sampaikan fakta atau permintaan utama dalam 1–2 kalimat langsung.',
                '3. Tindak lanjut: Sebutkan tenggat waktu atau langkah berikutnya secara spesifik.',
                '4. Penutup: Ucapan terima kasih singkat.',
                '',
                'Kirimkan draf teks Anda untuk disunting langsung.',
              ].join('\n');
            } else {
              rawReply = [
                `Ringkasan untuk pertanyaan: "${userText.slice(0, 140)}"`,
                '',
                'Saat ini layanan LLM OmniRoute lokal sedang tidak aktif, sehingga jawaban sintesis mendalam terbatas. Berikut langkah yang tersedia secara langsung:',
                '- Gunakan kata kunci spesifik (mis. "inflasi indonesia", "esp32 brownout", "overconfidence bias") untuk menarik referensi publik (World Bank, OpenAlex, Wikipedia, Berita).',
                '- Kirim perintah "dokumen <topik>" untuk menghasilkan lampiran ringkasan .md.',
                '- Aktifkan OmniRoute di Pusat Kontrol untuk jawaban analitis lengkap secara real-time.',
              ].join('\n');
            }
          } else if (rIdx === 0 && musicTrack) {
            msgMediaType = 'music';
            mediaUrl = JSON.stringify(musicTrack);
            rawReply = `Coba dengerin **${musicTrack.title} — ${musicTrack.artist}** ini bro. Preview 30 detiknya bisa langsung diputar, atau klik Spotify di bawah.`;
          } else if (rIdx === 0 && (wantsDoc || intent.wantsResearch)) {
            if (!combinedTopic) {
              rawReply = 'Mau bukti data/riset soal topik apa tepatnya bro (mis. inflasi Indonesia, saham tertentu, atau psikologi)? Sebutin kata kuncinya biar langsung aku cariin jurnal & datanya.';
            } else {
              const hasRealData =
                liveResearch &&
                ((liveResearch.journals?.length || 0) > 0 ||
                  (liveResearch.macro_data?.length || 0) > 0 ||
                  (liveResearch.news_and_web?.length || 0) > 0);
              if (hasRealData) {
                const docContent = formatEvidenceMarkdown(combinedTopic, liveResearch);
                const saved = createMarkdownDocument(`Bukti & Referensi - ${combinedTopic}`, docContent);
                mediaUrl = saved.media_url;
                msgMediaType = 'document';
                rawReply = summarizeEvidenceInline(combinedTopic, liveResearch);
              } else {
                rawReply = `Aku coba cari jurnal/data untuk "${combinedTopic}" tapi belum ketemu sumber publik yang cocok. Coba perjelas kata kuncinya (mis. "inflasi indonesia" atau "psikologi overconfidence").`;
              }
            }
          } else if (rIdx === 0 && isInternalVideoReq && matchedPosts.length > 0) {
            const top = matchedPosts[0];
            refPostId = top.id;
            rawReply = `Ketemu nih video yang relevan di ${top.app === 'tiktoxin' ? 'TikToxin' : 'Miragram'}: "${top.title}"\n${top.internal_link}`;
          } else {
            rawReply = composePersonaReply(persona, {
              text: userText,
              domain: payload.domain || analysis.domain,
              patterns: payload.patterns || analysis.patterns,
              ego_heat: analysis.ego_heat,
              conversation_mode: analysis.conversation_mode,
              recentTexts,
              isStoryReply: et === 'story_reply',
              storyOwnerIsSelf: et === 'story_reply' && payload.story_owner_type !== 'user',
              storyText: payload.story_text || '',
            });
            if (crossSnippet && !isProtestOrCorrection(userText) && !isPhotoRequest(userText) && Math.random() < 0.2) {
              const appLabel = crossSnippet.app === 'tiktoxin' ? 'TikToxin' : crossSnippet.app === 'miragram' ? 'Miragram' : 'Chatarsis';
              rawReply = `${rawReply} (btw gue masih inget obrolan kita di ${appLabel} kemarin).`;
            }
          }

          const bubbles = msgMediaType === 'text' && !isDopamindAi ? splitForStyle(persona, rawReply) : [rawReply];
          const baseDelaySec = opts.force || isDopamindAi ? 0 : computeStaggeredDelaySeconds(persona, timingMode, rIdx);
          let bubbleDeliverAt = isDopamindAi ? now : originTs + baseDelaySec * 1000;

          for (let bIdx = 0; bIdx < bubbles.length; bIdx++) {
            const bubble = bubbles[bIdx];
            if (bIdx > 0) {
              bubbleDeliverAt += opts.force || isDopamindAi ? 0 : 3_000 + Math.floor(Math.random() * 5_000);
            }
            if (!opts.force && !isDopamindAi) {
              bubbleDeliverAt = getNextMonotonicDeliverAt(db, thread.id, bubbleDeliverAt);
            }
            const isDueNow = bubbleDeliverAt <= now;
            const effectiveTs = isDueNow ? Math.min(now, bubbleDeliverAt) : bubbleDeliverAt;
            const status = isDueNow ? 'delivered' : 'scheduled';
            if (isDueNow || bubbleDeliverAt <= now + 25_000) readNow = true;

            db.prepare(`
              INSERT INTO chat_messages (
                id, thread_id, sender_type, persona_id, body, media_type, media_url, ref_post_id, reply_to_id,
                reactions_json, psych_tag, tick_status, status, deliver_at, delivered_at, created_at
              ) VALUES (?, ?, 'persona', ?, ?, ?, ?, ?, ?, '[]', ?, 'read', ?, ?, ?, ?)
            `).run(
              uid('msg'),
              thread.id,
              persona.id,
              bubble,
              bIdx === 0 ? msgMediaType : 'text',
              bIdx === 0 ? mediaUrl : null,
              bIdx === 0 ? refPostId : null,
              rIdx === 0 && bIdx === 0 ? payload.user_message_id || null : null,
              isDopamindAi ? '' : persona.short_label || '',
              status,
              bubbleDeliverAt,
              isDueNow ? effectiveTs : null,
              effectiveTs
            );

            if (isDueNow) {
              deliveredAny = true;
              db.prepare(`UPDATE chat_threads SET unread_count = unread_count + 1 WHERE id = ?`).run(thread.id);
              if (!isDopamindAi) evaluateAndBumpStreak(db, thread.id, effectiveTs, broadcast);
              db.prepare(`
                INSERT INTO notifications (id, app, type, actor_persona_id, target_type, target_id, preview, read, created_at)
                VALUES (?, ?, 'message', ?, 'thread', ?, ?, 0, ?)
              `).run(uid('n'), thread.app || 'chatarsis', persona.id, thread.id, `${persona.display_name}: ${bubble.slice(0, 72)}`, effectiveTs);
            }
            recentTexts.push(bubble);
          }
        }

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
          const recIds = (payload.reply_to_persona_id && payload.reply_to_persona_id !== 'dopamind_ai'
            ? [payload.reply_to_persona_id, ...baseRec.filter((id) => id !== payload.reply_to_persona_id)]
            : baseRec).filter((id) => id !== 'dopamind_ai');
          const chosen = recIds.map((id) => pMap[id]).filter(Boolean).slice(0, 2);
          if (chosen.length === 0 && pMap.realist) chosen.push(pMap.realist);
          const existing = db.prepare('SELECT body FROM comments WHERE post_id = ?').all(post.id).map((r) => r.body);
          let anyDue = false;
          chosen.forEach((persona, idx) => {
            const body = composePersonaReply(persona, {
              text: payload.user_comment || post.title || '',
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
              `).run(uid('n'), post.app, persona.id, post.id, `${persona.display_name} membalas komentarmu: ${describeStickerIfAny(body).slice(0, 72)}`, effectiveTs);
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
          const rec = (payload.recommended_personas || ['stoic', 'skeptic', 'realist']).filter((id) => id !== 'dopamind_ai').map((id) => pMap[id]).filter(Boolean).slice(0, 3);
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
              `).run(uid('n'), post.app, persona.id, post.id, `${persona.display_name}: ${describeStickerIfAny(body).slice(0, 72)}`, effectiveTs);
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
      } else if (et === 'story_created' && q.target_id) {
        const storyApp = ['tiktoxin', 'miragram', 'chatarsis'].includes(payload.app) ? payload.app : 'miragram';
        const prefix = storyApp === 'tiktoxin' ? 'tt_thread_' : storyApp === 'miragram' ? 'ig_thread_' : 'thread_';
        const persona = (payload.persona_id && payload.persona_id !== 'dopamind_ai' ? pMap[payload.persona_id] : null) || pMap.realist || socialPersonaRows[0];
        if (persona) {
          const threadId = `${prefix}${persona.id}`;
          db.prepare(`
            INSERT OR IGNORE INTO chat_threads (
              id, app, kind, title, description, persona_id, member_ids_json, avatar_gradient, initials,
              pinned, archived, unread_count, last_message_at, created_at
            ) VALUES (?, ?, 'direct', ?, ?, ?, ?, ?, ?, 0, 0, 0, ?, ?)
          `).run(threadId, storyApp, persona.display_name, persona.bio || '', persona.id, JSON.stringify([persona.id]), persona.avatar_gradient, persona.initials, originTs, originTs);
          const reply = composePersonaReply(persona, {
            text: payload.caption || payload.text || 'story kamu',
            domain: payload.domain || 'daily_life',
            patterns: payload.patterns || [],
          });
          const delaySec = opts.force ? 0 : computeStaggeredDelaySeconds(persona, timingMode, 0);
          let deliverAt = originTs + delaySec * 1000;
          if (!opts.force) deliverAt = getNextMonotonicDeliverAt(db, threadId, deliverAt);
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
            db.prepare(`UPDATE chat_threads SET unread_count = unread_count + 1 WHERE id = ?`).run(threadId);
            evaluateAndBumpStreak(db, threadId, effectiveTs, broadcast);
            db.prepare(`
              INSERT INTO notifications (id, app, type, actor_persona_id, target_type, target_id, preview, read, created_at)
              VALUES (?, ?, 'message', ?, 'thread', ?, ?, 0, ?)
            `).run(uid('n'), storyApp, persona.id, threadId, `${persona.display_name}: ${reply.slice(0, 72)}`, effectiveTs);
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
        db.prepare(`UPDATE mcp_queue SET status = 'done', completed_at = ? WHERE id = ?`).run(now, q.id);
      }
    }

    return handled;
  } finally {
    _fallbackRunning = false;
  }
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
