import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { DEFAULT_PERSONAS, DEFAULT_USER_PROFILE } from './personas.mjs';
import { seedRealSocialEmbeds, migrateStoriesToDirectMedia } from './real_embeds.mjs';
export { seedRealSocialEmbeds, migrateStoriesToDirectMedia };

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const PROJECT_ROOT = path.resolve(__dirname, '..', '..');
export const DATA_DIR = path.join(PROJECT_ROOT, 'data');
export const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');
export const DB_PATH = process.env.DOPAMIND_DB_PATH || path.join(DATA_DIR, 'dopamind.db');

fs.mkdirSync(UPLOADS_DIR, { recursive: true });

let _db = null;

export function getDb() {
  if (_db) return _db;
  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
  _db = new DatabaseSync(DB_PATH);
  _db.exec('PRAGMA journal_mode = WAL;');
  _db.exec('PRAGMA foreign_keys = ON;');
  _db.exec('PRAGMA busy_timeout = 5000;');
  _db.exec('PRAGMA synchronous = NORMAL;');
  _db.exec('PRAGMA cache_size = -64000;');
  initSchema(_db);
  seedIfEmpty(_db);
  return _db;
}

export function resetDatabaseForTests(customDb) {
  _db = customDb;
}

function initSchema(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS personas (
      id TEXT PRIMARY KEY,
      handle TEXT NOT NULL UNIQUE,
      display_name TEXT NOT NULL,
      archetype TEXT NOT NULL,
      short_label TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'core',
      role_summary TEXT NOT NULL,
      voice_guide TEXT NOT NULL,
      accent_color TEXT NOT NULL,
      avatar_gradient TEXT NOT NULL,
      initials TEXT NOT NULL,
      bio TEXT NOT NULL DEFAULT '',
      weight REAL NOT NULL DEFAULT 0.6,
      min_delay_sec INTEGER NOT NULL DEFAULT 60,
      max_delay_sec INTEGER NOT NULL DEFAULT 900,
      reaction_bias TEXT NOT NULL DEFAULT 'comment',
      active INTEGER NOT NULL DEFAULT 1,
      verified INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS posts (
      id TEXT PRIMARY KEY,
      app TEXT NOT NULL CHECK(app IN ('tiktoxin', 'miragram')),
      author_type TEXT NOT NULL CHECK(author_type IN ('user', 'persona')),
      author_persona_id TEXT,
      media_type TEXT NOT NULL CHECK(media_type IN ('video', 'image', 'text', 'carousel')),
      media_urls_json TEXT NOT NULL DEFAULT '[]',
      aspect_ratio TEXT NOT NULL DEFAULT 'auto',
      bg_gradient TEXT,
      title TEXT NOT NULL DEFAULT '',
      caption TEXT NOT NULL DEFAULT '',
      hashtags_json TEXT NOT NULL DEFAULT '[]',
      music_title TEXT NOT NULL DEFAULT 'Suara asli — ruang tenang',
      domain TEXT NOT NULL DEFAULT 'daily_life',
      psych_patterns_json TEXT NOT NULL DEFAULT '[]',
      ego_heat INTEGER NOT NULL DEFAULT 30,
      likes_count INTEGER NOT NULL DEFAULT 0,
      user_liked INTEGER NOT NULL DEFAULT 0,
      saved INTEGER NOT NULL DEFAULT 0,
      reposts_count INTEGER NOT NULL DEFAULT 0,
      user_reposted INTEGER NOT NULL DEFAULT 0,
      shares_count INTEGER NOT NULL DEFAULT 0,
      views_count INTEGER NOT NULL DEFAULT 0,
      target_views INTEGER NOT NULL DEFAULT 42,
      mcp_status TEXT NOT NULL DEFAULT 'seeded',
      is_seed INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL,
      FOREIGN KEY (author_persona_id) REFERENCES personas(id)
    );

    CREATE TABLE IF NOT EXISTS stories (
      id TEXT PRIMARY KEY,
      author_type TEXT NOT NULL CHECK(author_type IN ('user', 'persona')),
      author_persona_id TEXT,
      media_type TEXT NOT NULL DEFAULT 'text',
      media_url TEXT,
      text TEXT NOT NULL DEFAULT '',
      bg_gradient TEXT NOT NULL DEFAULT 'from-zinc-900 via-neutral-900 to-black',
      views_count INTEGER NOT NULL DEFAULT 0,
      seen_by_user INTEGER NOT NULL DEFAULT 0,
      expires_at INTEGER NOT NULL,
      created_at INTEGER NOT NULL,
      FOREIGN KEY (author_persona_id) REFERENCES personas(id)
    );

    CREATE TABLE IF NOT EXISTS comments (
      id TEXT PRIMARY KEY,
      post_id TEXT NOT NULL,
      parent_id TEXT,
      author_type TEXT NOT NULL CHECK(author_type IN ('user', 'persona')),
      persona_id TEXT,
      body TEXT NOT NULL,
      sentiment TEXT NOT NULL DEFAULT 'neutral',
      psych_tag TEXT NOT NULL DEFAULT '',
      likes_count INTEGER NOT NULL DEFAULT 0,
      user_liked INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL CHECK(status IN ('scheduled', 'delivered', 'cancelled')) DEFAULT 'delivered',
      deliver_at INTEGER NOT NULL,
      delivered_at INTEGER,
      is_seed INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL,
      FOREIGN KEY (post_id) REFERENCES posts(id) ON DELETE CASCADE,
      FOREIGN KEY (persona_id) REFERENCES personas(id)
    );

    CREATE TABLE IF NOT EXISTS reactions (
      id TEXT PRIMARY KEY,
      target_type TEXT NOT NULL CHECK(target_type IN ('post', 'comment', 'message', 'story')),
      target_id TEXT NOT NULL,
      persona_id TEXT NOT NULL,
      kind TEXT NOT NULL CHECK(kind IN ('like', 'repost', 'share', 'save', 'seen_ignore')),
      note TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL CHECK(status IN ('scheduled', 'delivered', 'cancelled')) DEFAULT 'scheduled',
      deliver_at INTEGER NOT NULL,
      delivered_at INTEGER,
      created_at INTEGER NOT NULL,
      FOREIGN KEY (persona_id) REFERENCES personas(id)
    );

    CREATE TABLE IF NOT EXISTS chat_threads (
      id TEXT PRIMARY KEY,
      kind TEXT NOT NULL CHECK(kind IN ('direct', 'group')),
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      persona_id TEXT,
      member_ids_json TEXT NOT NULL DEFAULT '[]',
      avatar_gradient TEXT NOT NULL DEFAULT 'from-emerald-700 to-teal-950',
      initials TEXT NOT NULL DEFAULT 'CH',
      pinned INTEGER NOT NULL DEFAULT 0,
      archived INTEGER NOT NULL DEFAULT 0,
      app TEXT NOT NULL DEFAULT 'chatarsis',
      unread_count INTEGER NOT NULL DEFAULT 0,
      last_message_at INTEGER NOT NULL,
      created_at INTEGER NOT NULL,
      FOREIGN KEY (persona_id) REFERENCES personas(id)
    );

    CREATE TABLE IF NOT EXISTS chat_messages (
      id TEXT PRIMARY KEY,
      thread_id TEXT NOT NULL,
      sender_type TEXT NOT NULL CHECK(sender_type IN ('user', 'persona', 'system')),
      persona_id TEXT,
      body TEXT NOT NULL,
      media_type TEXT NOT NULL DEFAULT 'text',
      media_url TEXT,
      ref_post_id TEXT,
      reply_to_id TEXT,
      reactions_json TEXT NOT NULL DEFAULT '[]',
      psych_tag TEXT NOT NULL DEFAULT '',
      tick_status TEXT NOT NULL DEFAULT 'read',
      status TEXT NOT NULL CHECK(status IN ('scheduled', 'delivered', 'cancelled')) DEFAULT 'delivered',
      deliver_at INTEGER NOT NULL,
      delivered_at INTEGER,
      is_seed INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL,
      FOREIGN KEY (thread_id) REFERENCES chat_threads(id) ON DELETE CASCADE,
      FOREIGN KEY (persona_id) REFERENCES personas(id)
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      app TEXT NOT NULL,
      type TEXT NOT NULL,
      actor_persona_id TEXT,
      target_type TEXT NOT NULL,
      target_id TEXT NOT NULL,
      preview TEXT NOT NULL DEFAULT '',
      read INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL,
      FOREIGN KEY (actor_persona_id) REFERENCES personas(id)
    );

    CREATE TABLE IF NOT EXISTS telemetry (
      id TEXT PRIMARY KEY,
      source_app TEXT NOT NULL,
      target_type TEXT NOT NULL,
      target_id TEXT NOT NULL,
      domain TEXT NOT NULL DEFAULT 'daily_life',
      patterns_json TEXT NOT NULL DEFAULT '[]',
      ego_heat INTEGER NOT NULL DEFAULT 30,
      reflection_summary TEXT NOT NULL DEFAULT '',
      grounding_prompt TEXT NOT NULL DEFAULT '',
      created_by TEXT NOT NULL DEFAULT 'analyzer',
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS mcp_queue (
      id TEXT PRIMARY KEY,
      event_type TEXT NOT NULL,
      app TEXT NOT NULL,
      target_id TEXT NOT NULL,
      thread_id TEXT,
      payload_json TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('pending', 'claimed', 'done', 'skipped')) DEFAULT 'pending',
      created_at INTEGER NOT NULL,
      completed_at INTEGER
    );

    CREATE TABLE IF NOT EXISTS token_usage (
      id TEXT PRIMARY KEY,
      source TEXT NOT NULL,
      tool_name TEXT NOT NULL DEFAULT '',
      model_label TEXT NOT NULL DEFAULT '',
      input_tokens INTEGER NOT NULL DEFAULT 0,
      output_tokens INTEGER NOT NULL DEFAULT 0,
      total_tokens INTEGER NOT NULL DEFAULT 0,
      is_estimated INTEGER NOT NULL DEFAULT 1,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS reposts (
      id TEXT PRIMARY KEY,
      target_type TEXT NOT NULL CHECK(target_type IN ('post', 'story')),
      target_id TEXT NOT NULL,
      app TEXT NOT NULL CHECK(app IN ('tiktoxin', 'miragram', 'chatarsis')),
      author_type TEXT NOT NULL CHECK(author_type IN ('user', 'persona')),
      author_persona_id TEXT,
      note TEXT NOT NULL DEFAULT '',
      likes_count INTEGER NOT NULL DEFAULT 0,
      user_liked INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL,
      FOREIGN KEY (author_persona_id) REFERENCES personas(id)
    );

    CREATE TABLE IF NOT EXISTS repost_replies (
      id TEXT PRIMARY KEY,
      repost_id TEXT NOT NULL,
      author_type TEXT NOT NULL CHECK(author_type IN ('user', 'persona')),
      author_persona_id TEXT,
      body TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      FOREIGN KEY (repost_id) REFERENCES reposts(id) ON DELETE CASCADE,
      FOREIGN KEY (author_persona_id) REFERENCES personas(id)
    );

    CREATE TABLE IF NOT EXISTS communities (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      avatar_gradient TEXT NOT NULL DEFAULT 'from-emerald-700 via-teal-800 to-zinc-950',
      initials TEXT NOT NULL DEFAULT 'KM',
      active INTEGER NOT NULL DEFAULT 1,
      allow_member_add INTEGER NOT NULL DEFAULT 0,
      allow_member_groups INTEGER NOT NULL DEFAULT 1,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS call_logs (
      id TEXT PRIMARY KEY,
      thread_id TEXT,
      persona_id TEXT,
      display_name TEXT NOT NULL,
      initials TEXT NOT NULL DEFAULT 'CH',
      avatar_gradient TEXT NOT NULL DEFAULT 'from-emerald-700 to-teal-950',
      call_type TEXT NOT NULL DEFAULT 'voice',
      direction TEXT NOT NULL DEFAULT 'outgoing',
      status TEXT NOT NULL DEFAULT 'answered',
      duration_sec INTEGER NOT NULL DEFAULT 0,
      scheduled_at INTEGER,
      created_at INTEGER NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_posts_app_created ON posts(app, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_comments_post ON comments(post_id, status, deliver_at);
    CREATE INDEX IF NOT EXISTS idx_comments_status_deliver ON comments(status, deliver_at);
    CREATE INDEX IF NOT EXISTS idx_reactions_status_deliver ON reactions(status, deliver_at);
    CREATE INDEX IF NOT EXISTS idx_chat_messages_thread ON chat_messages(thread_id, status, deliver_at);
    CREATE INDEX IF NOT EXISTS idx_mcp_queue_status ON mcp_queue(status, created_at);
    CREATE INDEX IF NOT EXISTS idx_token_usage_created ON token_usage(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_reposts_target ON reposts(target_type, target_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_repost_replies_repost ON repost_replies(repost_id, created_at ASC);
  `);
}

export function estimateTokens(text = '') {
  const s = typeof text === 'string' ? text : JSON.stringify(text || '');
  return Math.max(1, Math.ceil(s.length / 4));
}

export function recordTokenUsage(db, {
  source = 'mcp_antigravity',
  tool_name = '',
  model_label = 'antigravity-mcp',
  input_tokens = 0,
  output_tokens = 0,
  is_estimated = 1,
}) {
  const inp = Math.max(0, Math.round(Number(input_tokens) || 0));
  const out = Math.max(0, Math.round(Number(output_tokens) || 0));
  const total = inp + out;
  db.prepare(`
    INSERT INTO token_usage (id, source, tool_name, model_label, input_tokens, output_tokens, total_tokens, is_estimated, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(uid('tok'), source, tool_name, model_label, inp, out, total, is_estimated ? 1 : 0, Date.now());
  return total;
}

export function getSetting(db, key, fallback = null) {
  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key);
  if (!row) return fallback;
  try {
    return JSON.parse(row.value);
  } catch {
    return row.value;
  }
}

export function setSetting(db, key, value) {
  const now = Date.now();
  db.prepare(
    `INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
  ).run(key, JSON.stringify(value), now);
}

export function uid(prefix = 'id') {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function seedIfEmpty(db) {
  const now = Date.now();
  const min = 60_000;
  const hr = 3_600_000;

  // Ensure default settings exist
  const defaultSettings = {
    timing_mode: 'realistic', // realistic | fast | instant
    theme: 'dark',
    spoiler_tags: false, // HIDDEN by default so feed feels 100% real human social media!
    sound_enabled: false,
    onboarding_done: false,
    chat_theme: 'default',
    interactive_fallback: true,
    ai_engine: 'omniroute',
    custom_agent_rules: [],
    user_profile: DEFAULT_USER_PROFILE,
    llm_bridge: {
      enabled: true,
      provider: 'omniroute',
      endpoint: 'http://127.0.0.1:20128/v1',
      model: 'antigravity/gemini-3-flash',
      api_key: '',
    },
    last_mcp_heartbeat: null,
    seed_version: 1,
  };

  for (const [k, v] of Object.entries(defaultSettings)) {
    const exists = db.prepare('SELECT 1 FROM settings WHERE key = ?').get(k);
    if (!exists) setSetting(db, k, v);
  }

  const personaCols = db.prepare(`PRAGMA table_info(personas)`).all().map((c) => c.name);
  if (!personaCols.includes('chat_style')) db.exec(`ALTER TABLE personas ADD COLUMN chat_style TEXT NOT NULL DEFAULT 'normal';`);
  if (!personaCols.includes('chat_style_note')) db.exec(`ALTER TABLE personas ADD COLUMN chat_style_note TEXT NOT NULL DEFAULT '';`);

  // Upsert / migrate all default human personas so existing DBs gain the full 28-person cast cleanly
  const PERSONA_CHAT_STYLES = {
    stoic: { chat_style: 'long_writer', chat_style_note: 'Tenang, kadang 1 paragraf reflektif; jarang spamming bubble.' },
    realist: { chat_style: 'fast_typer', chat_style_note: 'Santai cepat, huruf kecil, langsung ke inti.' },
    skeptic: { chat_style: 'moody_cryptic', chat_style_note: 'Mood-moodan, kadang 1 kalimat nyelekit atau kode tipis tanpa penjelasan panjang.' },
    neutral: { chat_style: 'moody_cryptic', chat_style_note: 'Super singkat, sering read doang atau bales "y", "hm", "oh".' },
    blunt: { chat_style: 'fast_typer', chat_style_note: 'Cepat, ngegas jujur, kadang langsung 2 bubble pedas.' },
    empath: { chat_style: 'moody_cryptic', chat_style_note: 'Tergantung suasana hati; kadang hangat panjang, kadang cuma "hm lagi capek juga ya.."' },
    supporter: { chat_style: 'fast_typer', chat_style_note: 'Responsif ramah, suka kirim semangat simpel tanpa lebay.' },
    advisor: { chat_style: 'long_writer', chat_style_note: 'Panjang lebar terstruktur saat bahas risiko, karier, atau keputusan penting.' },
    gymbro: { chat_style: 'fast_typer', chat_style_note: 'Cepat singkat, semangat latihan, fokus konsistensi.' },
    cynic_netizen: { chat_style: 'moody_cryptic', chat_style_note: 'Datar sarkas, kode nyinyir pendek ("ya gitu deh", "tunggu aja").' },
    quiet_reader: { chat_style: 'slow_replier', chat_style_note: 'Lama balasnya (berjam-jam), sekali bales satu kalimat dalam.' },
    chaos_pal: { chat_style: 'bubble_spammer', chat_style_note: 'Sering pecah pesan jadi 3–5 bubble pendek beruntun (babble akrab).' },
    psych_nerd: { chat_style: 'long_writer', chat_style_note: 'Suka cerita panjang soal pola pikir & bias dengan gaya santai.' },
    lazy_mager: { chat_style: 'slow_replier', chat_style_note: 'Suka ketiduran / nunda bales lama, terus muncul bilang "baru buka hp bro".' },
    lazy_genius: { chat_style: 'slow_replier', chat_style_note: 'Telat balas tapi isinya langsung kena sasaran tanpa basa-basi.' },
    over_hustler: { chat_style: 'fast_typer', chat_style_note: 'Cepat tegas, gak sabaran kalau orang kebanyakan alasan.' },
    fomo_gambler: { chat_style: 'bubble_spammer', chat_style_note: 'Panik/heboh -> kirim 3–6 bubble pendek berturut-turut.' },
    overthinker: { chat_style: 'long_writer', chat_style_note: 'Ngetik panjang lebar penuh skenario "kalau nanti gini gimana".' },
    perfectionist: { chat_style: 'long_writer', chat_style_note: 'Rapi, detail, jarang typo, panjang saat mengoreksi.' },
    wise_elder: { chat_style: 'slow_replier', chat_style_note: 'Jarang pegang HP, balas lambat tapi teduh dan nempel di kepala.' },
    rookie_honest: { chat_style: 'bubble_spammer', chat_style_note: 'Polos banyak tanya, suka pecah chat jadi beberapa bubble kecil.' },
    cold_strategist: { chat_style: 'moody_cryptic', chat_style_note: 'Dingin, pendek, kadang cuma angka atau pertanyaan satu baris.' },
    subtle_flexer: { chat_style: 'fast_typer', chat_style_note: 'Cepat bales kalau dibahas pencapaian; kadang menyelipkan kode halus.' },
    chill_comedian: { chat_style: 'bubble_spammer', chat_style_note: 'Celetukan receh pendek 2–3 bubble berturut-turut.' },
    people_pleaser: { chat_style: 'long_writer', chat_style_note: 'Panjang minta maaf & ragu-ragu supaya tidak menyinggung.' },
    trend_chaser: { chat_style: 'bubble_spammer', chat_style_note: 'Babble antusias 3–5 bubble pendek kalau bahas tren/gadget/AI, tapi beda obrolan di tiap app!' },
    idealist_thinker: { chat_style: 'long_writer', chat_style_note: 'Panjang reflektif tenang soal makna, batas diri, dan pilihan hidup.' },
    elektro_senior: { chat_style: 'fast_typer', chat_style_note: 'Praktis, langsung nanya hasil ukur & skema.' },
    swim_coach: { chat_style: 'fast_typer', chat_style_note: 'Ringkas teknis soal napas, ritme, & recovery bahu.' },
    shitposter: { chat_style: 'bubble_spammer', chat_style_note: 'Celetukan receh absurd 2–3 bubble pendek.' },
    deadpan_joker: { chat_style: 'moody_cryptic', chat_style_note: 'Datar tanpa emoji, bikin mikir dua detik.' },
    debate_essay: { chat_style: 'long_writer', chat_style_note: 'Terstruktur panjang, suka urai asumsi dari dua sisi.' },
    one_word_guy: { chat_style: 'moody_cryptic', chat_style_note: 'Cuma 1–3 kata singkat: "valid", "nah", "berat".' },
    sarcastic_roaster: { chat_style: 'fast_typer', chat_style_note: 'Cepat nangkep alasan halus lalu nyentil singkat.' },
    midnight_poet: { chat_style: 'slow_replier', chat_style_note: 'Muncul larut malam dengan kalimat puitis pendek huruf kecil.' },
    contrarian_devil: { chat_style: 'fast_typer', chat_style_note: 'Refleks lempar sudut pandang kebalikan biar gak echo chamber.' },
    wholesome_aunt: { chat_style: 'slow_replier', chat_style_note: 'Hangat kayak kakak dewasa, selalu ingetin makan dan tidur.' },
    skeptic_data: { chat_style: 'moody_cryptic', chat_style_note: 'Dingin objektif, nanya bukti dan rata-rata data.' },
    chaos_student: { chat_style: 'bubble_spammer', chat_style_note: 'Babble keluhan tugas/lab & kopi sachet.' },
    quiet_clapper: { chat_style: 'slow_replier', chat_style_note: 'Jarang komen, sering cuma like diam-diam.' },
    hype_realist: { chat_style: 'fast_typer', chat_style_note: 'Antusias tapi tetap kasih rem realistis.' },
    antigravity: { chat_style: 'long_writer', chat_style_note: 'Menyesuaikan ritme obrolan secara natural — kadang singkat, kadang dalam.' },
  };
  const upsertPersona = db.prepare(`
    INSERT INTO personas (
      id, handle, display_name, archetype, short_label, category,
      role_summary, voice_guide, accent_color, avatar_gradient, initials,
      bio, weight, min_delay_sec, max_delay_sec, reaction_bias, active, verified,
      chat_style, chat_style_note
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      handle = excluded.handle,
      display_name = excluded.display_name,
      archetype = excluded.archetype,
      short_label = excluded.short_label,
      category = excluded.category,
      role_summary = excluded.role_summary,
      voice_guide = excluded.voice_guide,
      bio = excluded.bio,
      initials = excluded.initials,
      min_delay_sec = excluded.min_delay_sec,
      max_delay_sec = excluded.max_delay_sec,
      verified = excluded.verified,
      chat_style = excluded.chat_style,
      chat_style_note = excluded.chat_style_note
  `);
  for (const p of DEFAULT_PERSONAS) {
    const st = PERSONA_CHAT_STYLES[p.id] || { chat_style: 'normal', chat_style_note: 'Gaya bicara natural.' };
    upsertPersona.run(
      p.id, p.handle, p.display_name, p.archetype, p.short_label, p.category,
      p.role_summary, p.voice_guide, p.accent_color, p.avatar_gradient, p.initials,
      p.bio, p.weight, p.min_delay_sec, p.max_delay_sec, p.reaction_bias, p.active, p.verified,
      st.chat_style, st.chat_style_note
    );
  }

  const hasAspect = db.prepare(`PRAGMA table_info(posts)`).all().some((col) => col.name === 'aspect_ratio');
  if (!hasAspect) {
    db.exec(`ALTER TABLE posts ADD COLUMN aspect_ratio TEXT NOT NULL DEFAULT 'auto';`);
  }
  const hasPostMusicUrl = db.prepare(`PRAGMA table_info(posts)`).all().some((col) => col.name === 'music_url');
  if (!hasPostMusicUrl) {
    db.exec(`ALTER TABLE posts ADD COLUMN music_url TEXT;`);
  }
  const storyCols = db.prepare(`PRAGMA table_info(stories)`).all().map((c) => c.name);
  if (!storyCols.includes('caption')) db.exec(`ALTER TABLE stories ADD COLUMN caption TEXT NOT NULL DEFAULT '';`);
  if (!storyCols.includes('music_title')) db.exec(`ALTER TABLE stories ADD COLUMN music_title TEXT NOT NULL DEFAULT '';`);
  if (!storyCols.includes('music_url')) db.exec(`ALTER TABLE stories ADD COLUMN music_url TEXT;`);
  if (!storyCols.includes('likes_count')) db.exec(`ALTER TABLE stories ADD COLUMN likes_count INTEGER NOT NULL DEFAULT 0;`);
  if (!storyCols.includes('user_liked')) db.exec(`ALTER TABLE stories ADD COLUMN user_liked INTEGER NOT NULL DEFAULT 0;`);
  if (!storyCols.includes('reposts_count')) db.exec(`ALTER TABLE stories ADD COLUMN reposts_count INTEGER NOT NULL DEFAULT 0;`);
  if (!storyCols.includes('user_reposted')) db.exec(`ALTER TABLE stories ADD COLUMN user_reposted INTEGER NOT NULL DEFAULT 0;`);
  if (!storyCols.includes('repost_of_id')) db.exec(`ALTER TABLE stories ADD COLUMN repost_of_id TEXT;`);
  if (!storyCols.includes('close_friends')) db.exec(`ALTER TABLE stories ADD COLUMN close_friends INTEGER NOT NULL DEFAULT 0;`);
  if (!storyCols.includes('app')) db.exec(`ALTER TABLE stories ADD COLUMN app TEXT NOT NULL DEFAULT 'miragram';`);

  const threadCols = db.prepare(`PRAGMA table_info(chat_threads)`).all().map((c) => c.name);
  if (!threadCols.includes('archived')) db.exec(`ALTER TABLE chat_threads ADD COLUMN archived INTEGER NOT NULL DEFAULT 0;`);
  if (!threadCols.includes('app')) db.exec(`ALTER TABLE chat_threads ADD COLUMN app TEXT NOT NULL DEFAULT 'chatarsis';`);
  if (!threadCols.includes('streak_count')) db.exec(`ALTER TABLE chat_threads ADD COLUMN streak_count INTEGER NOT NULL DEFAULT 0;`);
  if (!threadCols.includes('streak_last_day')) db.exec(`ALTER TABLE chat_threads ADD COLUMN streak_last_day TEXT;`);
  if (!threadCols.includes('muted')) db.exec(`ALTER TABLE chat_threads ADD COLUMN muted INTEGER NOT NULL DEFAULT 0;`);
  if (!threadCols.includes('thread_type')) db.exec(`ALTER TABLE chat_threads ADD COLUMN thread_type TEXT NOT NULL DEFAULT 'chat';`);
  if (!threadCols.includes('community_id')) db.exec(`ALTER TABLE chat_threads ADD COLUMN community_id TEXT;`);
  if (!threadCols.includes('disappearing_sec')) db.exec(`ALTER TABLE chat_threads ADD COLUMN disappearing_sec INTEGER NOT NULL DEFAULT 0;`);
  if (!threadCols.includes('is_favorite')) db.exec(`ALTER TABLE chat_threads ADD COLUMN is_favorite INTEGER NOT NULL DEFAULT 0;`);
  db.exec(`CREATE INDEX IF NOT EXISTS idx_chat_threads_app ON chat_threads(app, pinned DESC, last_message_at DESC);`);

  const msgCols = db.prepare(`PRAGMA table_info(chat_messages)`).all().map((c) => c.name);
  if (!msgCols.includes('pinned')) db.exec(`ALTER TABLE chat_messages ADD COLUMN pinned INTEGER NOT NULL DEFAULT 0;`);
  if (!msgCols.includes('starred')) db.exec(`ALTER TABLE chat_messages ADD COLUMN starred INTEGER NOT NULL DEFAULT 0;`);
  if (!msgCols.includes('edited')) db.exec(`ALTER TABLE chat_messages ADD COLUMN edited INTEGER NOT NULL DEFAULT 0;`);
  if (!msgCols.includes('deleted')) db.exec(`ALTER TABLE chat_messages ADD COLUMN deleted INTEGER NOT NULL DEFAULT 0;`);
  if (!msgCols.includes('is_hd')) db.exec(`ALTER TABLE chat_messages ADD COLUMN is_hd INTEGER NOT NULL DEFAULT 0;`);
  if (!msgCols.includes('view_once')) db.exec(`ALTER TABLE chat_messages ADD COLUMN view_once INTEGER NOT NULL DEFAULT 0;`);
  if (!msgCols.includes('view_once_opened')) db.exec(`ALTER TABLE chat_messages ADD COLUMN view_once_opened INTEGER NOT NULL DEFAULT 0;`);
  if (!msgCols.includes('meta_json')) db.exec(`ALTER TABLE chat_messages ADD COLUMN meta_json TEXT NOT NULL DEFAULT '{}';`);

  // Seed initial world on a fresh database BEFORE running v1->v2 thread migration
  const postCount = db.prepare('SELECT COUNT(*) as c FROM posts').get().c;
  const threadCount = db.prepare('SELECT COUNT(*) as c FROM chat_threads').get().c;

  if (postCount === 0 && threadCount === 0) {
    seedSampleWorld(db, now, min, hr);
  }

  // Migrate seed_version 1 -> 2: hide spoiler tags by default & naturalize thread titles/handles
  const curSeedVer = getSetting(db, 'seed_version', 1);
  if (curSeedVer < 2) {
    setSetting(db, 'spoiler_tags', false);
    const renameThreads = [
      ['thread_antigravity', 'Tama', 'Slow response kalau lagi fokus.'],
      ['thread_council', 'Grup Nongkrong Malam', 'Obrolan santai — saham, olahraga, dan hidup.'],
      ['thread_risk_desk', 'Meja Pasar & Risiko', 'Catatan saham, kripto, dan manajemen risiko.'],
      ['thread_stoic', 'Raka Pratama', 'kerja, baca dikit, sisanya diem.'],
      ['thread_realist', 'Bima Nugroho', 'biasa aja kok.'],
      ['thread_skeptic', 'Nadia Kusuma', 'no sugarcoating.'],
      ['thread_blunt', 'Rendi Wijaya', 'yang penting jujur aja.'],
      ['thread_empath', 'Lara Azzahra', 'lagi belajar istirahat.'],
      ['thread_supporter', 'Dina Maharani', 'pelan-pelan yang penting jalan.'],
      ['thread_advisor', 'Hendra Gunawan', 'survivor 2 siklus.'],
      ['thread_neutral', 'Angga Saputra', 'scroll pas jam istirahat.'],
    ];
    for (const [tid, title, desc] of renameThreads) {
      db.prepare('UPDATE chat_threads SET title = ?, description = ? WHERE id = ?').run(title, desc, tid);
    }
    const insT = db.prepare(`
      INSERT OR IGNORE INTO chat_threads (
        id, kind, title, description, persona_id, member_ids_json, avatar_gradient, initials,
        pinned, unread_count, last_message_at, created_at
      ) VALUES (?, 'direct', ?, ?, ?, ?, ?, ?, 0, 0, ?, ?)
    `);
    const extraTs = Date.now();
    for (const pid of ['gymbro', 'cynic_netizen', 'quiet_reader', 'chaos_pal', 'psych_nerd']) {
      const p = DEFAULT_PERSONAS.find((x) => x.id === pid);
      if (p) {
        insT.run(`thread_${p.id}`, p.display_name, p.bio, p.id, JSON.stringify([p.id]), p.avatar_gradient, p.initials, extraTs - 12 * 3_600_000, extraTs - 24 * 3_600_000);
      }
    }
    setSetting(db, 'seed_version', 2);
  }
  if (getSetting(db, 'seed_version', 1) < 3) {
    db.prepare('UPDATE chat_messages SET body = ?, psych_tag = ? WHERE id = ?').run(
      'Eh, kalau lagi pengen cerita mentah—entah habis profit, ngerasa paling bener, atau lagi capek aja—kirim ke sini aja. Gak usah difilter, nanti pas sempat gue baca beneran terus bales.',
      '',
      'msg_ag_1'
    );
    db.prepare('UPDATE chat_threads SET unread_count = 0 WHERE id = ?').run('thread_antigravity');
    setSetting(db, 'seed_version', 3);
  }
  if (getSetting(db, 'seed_version', 1) < 4) {
    seedAutonomousDebates(db, now, min, hr);
    setSetting(db, 'seed_version', 4);
  }
  if (getSetting(db, 'seed_version', 1) < 5) {
    seedMultiDomainWorld(db, now, min, hr);
    setSetting(db, 'seed_version', 5);
  }
  if (getSetting(db, 'seed_version', 1) < 6) {
    // Scrub legacy notification copy that leaked MCP/old names into TikToxin Activity
    db.prepare(`UPDATE notifications SET preview = 'Nadia mengomentari unggahan profit +140% kamu' WHERE id = 'n_1'`).run();
    db.prepare(`UPDATE notifications SET preview = 'Rendi menanggapi unggahan market kamu' WHERE id = 'n_2'`).run();
    db.prepare(`UPDATE notifications SET preview = 'Raka memberi refleksi soal euforia kemenangan' WHERE id = 'n_3'`).run();
    db.prepare(`UPDATE notifications SET preview = 'Tama mengirim pesan baru' WHERE id = 'n_5'`).run();
    const curProf = getSetting(db, 'user_profile', DEFAULT_USER_PROFILE);
    if (!curProf?.birth_date && (!curProf?.hobbies || curProf.hobbies === '')) {
      setSetting(db, 'onboarding_done', false);
    }
    setSetting(db, 'seed_version', 6);
  }
  if (getSetting(db, 'seed_version', 1) < 7) {
    db.prepare(`UPDATE chat_threads SET avatar_gradient = 'from-cyan-700 via-slate-800 to-zinc-950', initials = 'TM' WHERE id = 'thread_antigravity'`).run();
    setSetting(db, 'seed_version', 7);
  }
  if (getSetting(db, 'seed_version', 1) < 8) {
    upgradeSeedStoriesAndMusic(db, now, min, hr);
    setSetting(db, 'seed_version', 8);
  }
  if (getSetting(db, 'seed_version', 1) < 9) {
    seedAuthenticSocialPosts(db, now, min, hr);
    setSetting(db, 'seed_version', 9);
  }
  // Ensure direct threads for all 28 personas in Chatarsis
  if (getSetting(db, 'seed_version', 1) < 10) {
    seedPerAppThreadsAndReposts(db, now, min, hr);
    setSetting(db, 'seed_version', 10);
  }
  if (getSetting(db, 'seed_version', 1) < 11) {
    upgradeMetricsDiversityAndTrimDms(db, now, min);
    setSetting(db, 'seed_version', 11);
  }
  if (getSetting(db, 'seed_version', 1) < 12) {
    seedStreaksAnd2026Parity(db);
    setSetting(db, 'seed_version', 12);
  }
  if (getSetting(db, 'seed_version', 1) < 13) {
    seedExpandedCommunity(db, now, min, hr);
    setSetting(db, 'seed_version', 13);
  }
  if (getSetting(db, 'seed_version', 1) < 14) {
    seedRealSocialEmbeds(db, now, min, hr);
    setSetting(db, 'seed_version', 14);
  }
  if (getSetting(db, 'seed_version', 1) < 15) {
    db.prepare(`UPDATE posts SET aspect_ratio = 'auto' WHERE id LIKE 'seed_real_ig_%' AND aspect_ratio = '9:16'`).run();
    setSetting(db, 'seed_version', 15);
  }
  if (getSetting(db, 'seed_version', 1) < 16) {
    migrateStoriesToDirectMedia(db);
    setSetting(db, 'seed_version', 16);
  }
  if (getSetting(db, 'seed_version', 1) < 17) {
    const updVoice = db.prepare('UPDATE personas SET voice_guide = ? WHERE id = ?');
    for (const id of ['stoic', 'realist', 'skeptic', 'blunt', 'empath', 'advisor']) {
      const p = DEFAULT_PERSONAS.find((x) => x.id === id);
      if (p) updVoice.run(p.voice_guide, id);
    }
    setSetting(db, 'seed_version', 17);
  }
  if (getSetting(db, 'seed_version', 1) < 18) {
    migratePerAppStoriesAndStrictStreaks(db, now, min, hr);
    setSetting(db, 'seed_version', 18);
  }
  if (getSetting(db, 'seed_version', 1) < 19) {
    migrateAgentTrainingV19(db);
    setSetting(db, 'seed_version', 19);
  }
  if (getSetting(db, 'seed_version', 1) < 20) {
    migrateChatarsis2026V20(db, now, min, hr);
    setSetting(db, 'seed_version', 20);
  }
  // Always sync any locally downloaded videos in data/library/manifest.json into SQLite (idempotent INSERT OR IGNORE)
  syncDownloadedLibraryToDb(db, now, min, hr);
}

export function seedExpandedCommunity(db, now = Date.now(), min = 60_000, hr = 3_600_000) {
  // Note: Do NOT create direct DM threads for the 14 new personas so default direct DMs remain < 23/app (14).
  const insPost = db.prepare(`
    INSERT OR IGNORE INTO posts (
      id, app, author_type, author_persona_id, media_type, media_urls_json, aspect_ratio, bg_gradient,
      title, caption, hashtags_json, music_title, music_url, domain, psych_patterns_json, ego_heat,
      likes_count, user_liked, saved, reposts_count, user_reposted, shares_count,
      views_count, target_views, mcp_status, is_seed, created_at
    ) VALUES (?, ?, 'persona', ?, ?, ?, 'auto', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?, 0, ?, ?, ?, 'seeded', 1, ?)
  `);

  insPost.run(
    'seed_tt_elektro_lab', 'tiktoxin', 'elektro_senior', 'image', JSON.stringify(['/seed/story-tech.svg']),
    'from-sky-950 via-slate-950 to-black',
    'Rangkaian jalan pas difoto, mati pas demo',
    'POV anak Teknik Elektro: simulasi Proteus hijau semua, solderan udah rapi, eh begitu dosen berdiri di belakang meja langsung bunyi "tek" + bau gosong tipis.\n\nPro tip yang sering dilupain: selalu cek ground bareng sama ukur tegangan tanpa beban dulu sebelum nyolok mikrokontroler.\n\n#teknikelektro #pcb #praktikum #kuliah',
    JSON.stringify(['teknikelektro', 'pcb', 'praktikum', 'kuliah']),
    'Catatan Tenang — Study Tape', '/seed/audio/focus-beat.mp3',
    'electrical_engineering', JSON.stringify(['genuine_reflection']), 28,
    742, 98, 64, 6420, 6880, now - 34 * min
  );

  insPost.run(
    'seed_ig_renang_pagi', 'miragram', 'swim_coach', 'image', JSON.stringify(['/seed/story-run.svg']),
    'from-cyan-950 via-slate-950 to-black',
    '600m pelan > 1.500m panik',
    'Banyak yang baru balik ke kolam langsung ngejar jumlah lap biar kelihatan keren di jam tangan. Padahal kalau bahu udah naik dan napas ngos-ngosan di lap ke-4, yang kebangun bukan stamina — tapi ego.\n\nMulai pelan, buang napas di dalam air sampai habis, baru ambil di atas. Rasanya jauh lebih tenang.\n\n#renang #olahraga #recovery',
    JSON.stringify(['renang', 'olahraga', 'recovery']),
    'Tempo 124 (Drive) — Run Club Loop', '/seed/audio/gym-drive.mp3',
    'swimming', JSON.stringify(['genuine_reflection']), 24,
    384, 46, 31, 2890, 3210, now - 68 * min
  );

  const existingBodies = new Set(
    db.prepare('SELECT LOWER(TRIM(body)) as b FROM comments').all().map((r) => r.b)
  );
  const insC = db.prepare(`
    INSERT OR IGNORE INTO comments (
      id, post_id, parent_id, author_type, persona_id, body, sentiment, psych_tag,
      likes_count, user_liked, status, deliver_at, delivered_at, is_seed, created_at
    ) VALUES (?, ?, ?, 'persona', ?, ?, ?, '', ?, 0, 'delivered', ?, ?, 1, ?)
  `);
  const addC = (id, postId, parentId, pid, body, sentiment, likes, offsetMin) => {
    const norm = body.toLowerCase().trim();
    if (existingBodies.has(norm)) return;
    if (!db.prepare('SELECT 1 FROM posts WHERE id = ?').get(postId)) return;
    const ts = now - offsetMin * min;
    const info = insC.run(id, postId, parentId, pid, body, sentiment, likes, ts, ts, ts);
    if (info.changes > 0) existingBodies.add(norm);
  };

  // Hot thread: seed_tt_elektro_lab (12 comments incl. nested replies)
  addC('cv13_ee_1', 'seed_tt_elektro_lab', null, 'chaos_student', 'dosen berdiri di belakang itu aura EMI-nya langsung ngacak semua jalur PCB bang 😭', 'sarcastic', 184, 31);
  addC('cv13_ee_2', 'seed_tt_elektro_lab', 'cv13_ee_1', 'shitposter', 'tambahin stiker doa di atas regulator 7805 biar adem', 'sarcastic', 142, 29);
  addC('cv13_ee_3', 'seed_tt_elektro_lab', null, 'one_word_guy', 'nyesek banget', 'neutral', 31, 27);
  addC('cv13_ee_4', 'seed_tt_elektro_lab', null, 'deadpan_joker', 'itu bukan bau gosong, itu aroma nilai B-', 'sarcastic', 219, 25);
  addC('cv13_ee_5', 'seed_tt_elektro_lab', null, 'debate_essay', 'Menarik sih, banyak kegagalan demo bukan karena teorinya salah, tapi karena di meja lab kita sering lompat verifikasi dasar gara-gara keburu panik waktu mepet. Check-list 3 menit sebelum nyalain power supply beneran nyelametin reputasi 1 semester.', 'advice', 67, 23);
  addC('cv13_ee_6', 'seed_tt_elektro_lab', null, 'sarcastic_roaster', 'yang paling pede bilang "udah dites semalem kok" justru kabel jumpernya paling acak-acakan', 'sarcastic', 96, 21);
  addC('cv13_ee_7', 'seed_tt_elektro_lab', null, 'skeptic_data', 'kalau kejadiannya >3x per semester, masalahnya bukan nasib — SOP test bench yang belum ditulis', 'grounded', 58, 19);
  addC('cv13_ee_8', 'seed_tt_elektro_lab', 'cv13_ee_7', 'contrarian_devil', 'tapi jujur, kadang gagal pas demo justru bikin kita paling inget cara debugnya seumur hidup dibanding yang mulus terus', 'grounded', 44, 17);
  addC('cv13_ee_9', 'seed_tt_elektro_lab', null, 'wholesome_aunt', 'habis praktikum jangan lupa makan dulu ya dek, kopi sachet terus nanti lambungnya protes', 'warm', 73, 15);
  addC('cv13_ee_10', 'seed_tt_elektro_lab', null, 'hype_realist', 'nah konten daging gini nih! tapi jangan lupa juga istirahat habis nyolder sampe jam 2', 'warm', 49, 12);
  addC('cv13_ee_11', 'seed_tt_elektro_lab', null, 'midnight_poet', 'regulator kecil aja bisa meledak kalau dipaksa terus tanpa jeda', 'wise', 82, 9);
  addC('cv13_ee_12', 'seed_tt_elektro_lab', null, 'quiet_clapper', 'semangat praktikumnya ya', 'warm', 27, 6);

  // Hot thread: seed_ig_renang_pagi (10 comments incl. nested replies)
  addC('cv13_sw_1', 'seed_ig_renang_pagi', null, 'shitposter', 'gue baru celupin kaki ke kolam dingin aja udah pertimbangin pulang makan bubur', 'sarcastic', 118, 63);
  addC('cv13_sw_2', 'seed_ig_renang_pagi', null, 'one_word_guy', 'valid.', 'neutral', 24, 59);
  addC('cv13_sw_3', 'seed_ig_renang_pagi', null, 'gymbro', 'Bener banget, di kolam juga sama kayak gym — ego pace bikin teknik langsung ambyar pas capek.', 'advice', 64, 54);
  addC('cv13_sw_4', 'seed_ig_renang_pagi', 'cv13_sw_3', 'swim_coach', 'Betul Jar, begitu bahu kaku malah makin berat narik airnya. Mending turunin ritme 10%.', 'advice', 51, 48);
  addC('cv13_sw_5', 'seed_ig_renang_pagi', null, 'deadpan_joker', 'minum air kaporit 2 teguk termasuk hidrasi pagi kan', 'sarcastic', 93, 44);
  addC('cv13_sw_6', 'seed_ig_renang_pagi', null, 'contrarian_devil', 'kadang sekali-kali sprint 50m tetap perlu gak sih biar tau batas jantung sendiri?', 'grounded', 37, 39);
  addC('cv13_sw_7', 'seed_ig_renang_pagi', null, 'wholesome_aunt', 'bagus nih renang pagi, sendi aman dan habis itu tidur malemnya jadi nyenyak banget', 'warm', 56, 33);
  addC('cv13_sw_8', 'seed_ig_renang_pagi', null, 'skeptic_data', 'catat stroke count per 25m sebulan penuh, itu indikator progres paling jujur dibanding total jarak', 'grounded', 42, 26);
  addC('cv13_sw_9', 'seed_ig_renang_pagi', null, 'quiet_clapper', 'bikin pengen mulai lagi pelan-pelan', 'warm', 19, 18);
  addC('cv13_sw_10', 'seed_ig_renang_pagi', null, 'hype_realist', 'gokil insightnya bang, besok gua coba fokus buang napas dulu!', 'warm', 35, 11);

  // Boost hot existing posts to 11–15 comments (varied comment volume!)
  addC('cv13_pov_1', 'seed_tt_pov_kos', null, 'shitposter', 'wishlist gua isinya 4 barang yang bakal bikin hidup berubah (katanya)', 'sarcastic', 191, 14);
  addC('cv13_pov_2', 'seed_tt_pov_kos', null, 'one_word_guy', 'kena mental', 'neutral', 62, 13);
  addC('cv13_pov_3', 'seed_tt_pov_kos', null, 'sarcastic_roaster', 'diskon 50% bukan hemat 50% kalau awalnya gak butuh-butuh amat', 'sarcastic', 168, 12);
  addC('cv13_pov_4', 'seed_tt_pov_kos', null, 'deadpan_joker', 'dompet menangis pelan biar tetangga kos gak denger', 'sarcastic', 134, 11);
  addC('cv13_pov_5', 'seed_tt_pov_kos', null, 'wholesome_aunt', 'gajian pertama boleh senang, tapi sisihin makan sebulan dulu baru lihat sisanya', 'warm', 88, 10);

  addC('cv13_lz_1', 'seed_tt_lazy', null, 'shitposter', 'istirahatnya diperpanjang sampai q3 tahun depan aja sekalian fik', 'sarcastic', 112, 42);
  addC('cv13_lz_2', 'seed_tt_lazy', null, 'deadpan_joker', 'semangat besok senin yang diucapin di hari selasa sore', 'sarcastic', 147, 38);
  addC('cv13_lz_3', 'seed_tt_lazy', null, 'sarcastic_roaster', 'badan butuh istirahat dari apa tepatnya? dari duduk?', 'sarcastic', 173, 35);
  addC('cv13_lz_4', 'seed_tt_lazy', null, 'one_word_guy', 'waduh fik', 'neutral', 29, 32);
  addC('cv13_lz_5', 'seed_tt_lazy', null, 'debate_essay', 'Biasanya orang nunda bukan karena benar-benar malas, tapi karena target "mulai lagi"-nya langsung dibikin terlalu berat (double session, full jurnal). Kalau cuma diminta 5 menit hari ini, resistensinya langsung turun drastis.', 'advice', 94, 28);
  addC('cv13_lz_6', 'seed_tt_lazy', null, 'contrarian_devil', 'tunggu, gimana kalau memang minggu ini lagi gak butuh produktif aja dan orang-orang terlalu keras?', 'grounded', 61, 24);

  addC('cv13_tt1_1', 'seed_tt_1', null, 'sarcastic_roaster', 'lumayan buat kopi katanya, padahal SS-nya disimpan di album favorit', 'sarcastic', 139, 15);
  addC('cv13_tt1_2', 'seed_tt_1', null, 'skeptic_data', 'satu trade +140% tidak membuktikan edge — coba lampirkan winrate & expectancy 50 trade terakhir', 'grounded', 87, 13);

  addC('cv13_mn_1', 'seed_ig_meaning', null, 'midnight_poet', 'yang tampil paling tenang pun kadang cuma jago nyimpen takutnya rapi-rapi', 'wise', 124, 52);
  addC('cv13_mn_2', 'seed_ig_meaning', null, 'debate_essay', 'Media sosial itu mencampur bab 1 milik kita dengan bab 20 milik orang lain yang kita tidak lihat utang, revisi, dan jam sepinya. Wajar kepala panik kalau tidak disaring.', 'wise', 108, 45);
  addC('cv13_mn_3', 'seed_ig_meaning', null, 'deadpan_joker', 'yang penting umur 28 masih bisa tidur 7 jam tanpa kebangun mikirin grup', 'sarcastic', 156, 37);
  addC('cv13_mn_4', 'seed_ig_meaning', null, 'quiet_clapper', 'makasih sudah nulis ini', 'warm', 64, 29);

  addC('cv13_fl_1', 'seed_ig_flexer', null, 'sarcastic_roaster', 'masih pemula versi dp mobil kedua, oke deh suhu 🙏', 'sarcastic', 182, 49);
  addC('cv13_fl_2', 'seed_ig_flexer', null, 'one_word_guy', 'classic banget', 'neutral', 41, 41);
  addC('cv13_fl_3', 'seed_ig_flexer', null, 'contrarian_devil', 'di sisi lain, kalau memang tabungan dia sehat dan dia bangga, apa salahnya? cuma kurang jujur aja di caption.', 'grounded', 53, 33);

  // Two fresh quote reposts from new personas + replies
  const insR = db.prepare(`
    INSERT OR IGNORE INTO reposts (id, target_type, target_id, app, author_type, author_persona_id, note, likes_count, user_liked, created_at)
    VALUES (?, 'post', ?, ?, 'persona', ?, ?, ?, 0, ?)
  `);
  const insRR = db.prepare(`
    INSERT OR IGNORE INTO repost_replies (id, repost_id, author_type, author_persona_id, body, created_at)
    VALUES (?, ?, 'persona', ?, ?, ?)
  `);

  insR.run('rp_seed_clara_ee', 'seed_tt_elektro_lab', 'tiktoxin', 'sarcastic_roaster', 'ini harusnya jadi pelajaran wajib sebelum semua anak elektro sok yakin bilang "simulasi aman kok"', 29, now - 22 * min);
  insRR.run('rpr_seed_ee1', 'rp_seed_clara_ee', 'chaos_student', 'simulasi gak pernah bohong, yg bohong kabel jumper abang-abang toko 😭', now - 16 * min);
  insRR.run('rpr_seed_ee2', 'rp_seed_clara_ee', 'elektro_senior', 'makanya multimeter selalu lebih jujur dari perasaan.', now - 12 * min);

  insR.run('rp_seed_dika_swim', 'seed_ig_renang_pagi', 'miragram', 'shitposter', 'baca ini sambil ngos-ngosan abis naik tangga lantai 2. valid banget.', 21, now - 40 * min);
  insRR.run('rpr_seed_sw1', 'rp_seed_dika_swim', 'swim_coach', 'naik tangga aja buang napas pelan dik wkwk', now - 31 * min);
}

export function migrateAgentTrainingV19(db) {
  const bridge = getSetting(db, 'llm_bridge', null);
  if (bridge && (bridge.provider || 'omniroute') === 'omniroute') {
    if (!bridge.model || bridge.model === 'auto' || bridge.model === 'antigravity/gemini-3.1-flash-lite') {
      setSetting(db, 'llm_bridge', { ...bridge, model: 'antigravity/gemini-3-flash' });
    }
  }
  if (!db.prepare('SELECT 1 FROM settings WHERE key = ?').get('custom_agent_rules')) {
    setSetting(db, 'custom_agent_rules', []);
  }
  const updVoice = db.prepare('UPDATE personas SET voice_guide = ? WHERE id = ?');
  for (const p of DEFAULT_PERSONAS) {
    updVoice.run(p.voice_guide, p.id);
  }
  // Remove broken queued fallback messages from before the training upgrade
  db.prepare(`
    DELETE FROM chat_messages
    WHERE status = 'scheduled'
      AND (
        body LIKE '%Rangkuman - kasih%'
        OR body LIKE '%Rangkuman - bukan%'
        OR body LIKE '%Simpan angkanya di jurnal biar bulan depan%'
        OR body LIKE '%Kalau diukur objektif soal kasih%'
      )
  `).run();
}

export function migratePerAppStoriesAndStrictStreaks(db, now = Date.now(), min = 60_000, hr = 3_600_000) {
  // 1) Remove all fake pre-seeded streaks — streaks unlock ONLY via >= 5 real dialogue bubbles today
  db.prepare(`UPDATE chat_threads SET streak_count = 0, streak_last_day = NULL`).run();

  // 2) Assign distinct stories strictly per app (no mixing across TikToxin, Miragram, Chatarsis)
  const appAssignments = [
    ['seed_st_real_tt_ee', 'tiktoxin'],
    ['seed_st_real_tt_stoic', 'tiktoxin'],
    ['seed_st_beno', 'tiktoxin'],
    ['seed_st_real_ig_swim', 'miragram'],
    ['seed_st_real_ig_finance', 'miragram'],
    ['seed_st_maya', 'miragram'],
    ['seed_st_skeptic', 'miragram'],
    ['seed_st_empath', 'chatarsis'],
    ['seed_st_fajar', 'chatarsis'],
    ['seed_st_advisor', 'chatarsis'],
    ['seed_st_stoic', 'chatarsis'],
    ['seed_st_user', 'chatarsis'],
  ];
  const updApp = db.prepare(`UPDATE stories SET app = ? WHERE id = ?`);
  for (const [sid, appName] of appAssignments) updApp.run(appName, sid);

  // 3) Add 2nd stories for multi-story author groups so segmented bars & count pills showcase properly
  const personaIds = new Set(db.prepare('SELECT id FROM personas').all().map((p) => p.id));
  const insSt = db.prepare(`
    INSERT OR IGNORE INTO stories (
      id, app, author_type, author_persona_id, media_type, media_url, text, caption,
      music_title, music_url, bg_gradient, views_count, seen_by_user,
      likes_count, user_liked, reposts_count, user_reposted, close_friends, expires_at, created_at
    ) VALUES (?, ?, 'persona', ?, ?, ?, ?, ?, ?, ?, 'from-zinc-950 via-neutral-950 to-black', ?, 0, ?, 0, 0, 0, 0, ?, ?)
  `);
  const extras = [
    ['seed_st_tt_farhan_2', 'tiktoxin', 'elektro_senior', 'image', '/seed/story-tech.svg', 'Habis ukur arus idle ESP32 di lab — ternyata tidur deep sleep jauh lebih irit.', 'Catatan Tenang — Study Tape', '/seed/audio/focus-beat.mp3', 98, 16, 6],
    ['seed_st_tt_beno_2', 'tiktoxin', 'trend_chaser', 'video', '/seed/story-city-night.mp4', 'Oke jujur minggu ini nyoba gak checkout app produktivitas baru dulu wkwk', 'Lampu Kota 23:00 — Midnight Synth', '/seed/audio/city-synth.mp3', 114, 21, 3],
    ['seed_st_ig_bayu_2', 'miragram', 'swim_coach', 'image', '/seed/story-run.svg', 'Sesi sore 600m easy pace — bahu rileks, buang napas tuntas di dalam air.', 'Tempo 124 (Drive) — Run Club Loop', '/seed/audio/gym-drive.mp3', 86, 15, 11],
    ['seed_st_ig_nadia_2', 'miragram', 'skeptic', 'image', '/seed/story-books.svg', 'Lagi baca ulang catatan lama. Lucu banget dulu masalah kecil kerasa kayak kiamat.', 'Lo-fi Malam — Dopamind Sessions', '/seed/audio/lofi-malam.mp3', 132, 24, 5],
    ['seed_st_wa_lara_2', 'chatarsis', 'empath', 'image', '/seed/story-coffee.svg', 'Kopi sore pelan aja — gak semua notif wajib dibalas detik ini juga.', 'Hujan Pelan — Ambient Ruang', '/seed/audio/rain-calm.mp3', 74, 18, 9],
  ];
  for (const [id, appName, pid, mtype, url, cap, mt, murl, views, likes, offsetMin] of extras) {
    if (!personaIds.has(pid)) continue;
    insSt.run(id, appName, pid, mtype, url, cap, cap, mt, murl, views, likes, now + 24 * hr, now - offsetMin * min);
  }
}

export function seedStreaksAnd2026Parity(db) {
  // Never seed fake pre-baked streaks — streaks unlock only through real daily dialogue (>= 5 bubbles)
  db.prepare(`UPDATE chat_threads SET streak_count = 0, streak_last_day = NULL`).run();

  // Close Friends green star ring stories
  db.prepare(`UPDATE stories SET close_friends = 1 WHERE id IN ('seed_st_maya', 'seed_st_empath')`).run();

  // Seed 1 pinned & 1 starred message in Chatarsis so WA parity features feel immediately alive
  db.prepare(`UPDATE chat_messages SET pinned = 1 WHERE id = 'msg_ag_1'`).run();
  db.prepare(`UPDATE chat_messages SET starred = 1 WHERE id = 'msg_hr_3'`).run();
}

export function upgradeMetricsDiversityAndTrimDms(db, now = Date.now(), min = 60_000) {
  // 1) Keep private direct chats concise (< 23 per app): 14 diverse contacts + preserve any user-messaged thread!
  const KEEP_DIRECT_PERSONAS = new Set([
    'antigravity', 'skeptic', 'stoic', 'realist', 'blunt', 'empath', 'supporter',
    'advisor', 'lazy_mager', 'lazy_genius', 'trend_chaser', 'idealist_thinker',
    'chill_comedian', 'fomo_gambler',
  ]);
  const userTouched = new Set(
    db.prepare(`SELECT DISTINCT thread_id FROM chat_messages WHERE sender_type = 'user'`).all().map((r) => r.thread_id)
  );
  const directThreads = db.prepare(`SELECT id, persona_id FROM chat_threads WHERE kind = 'direct'`).all();
  for (const t of directThreads) {
    if (!KEEP_DIRECT_PERSONAS.has(t.persona_id) && !userTouched.has(t.id)) {
      db.prepare('DELETE FROM chat_threads WHERE id = ?').run(t.id);
    }
  }

  // 2) Replace duplicate "oke" comment on seed_tt_lazy so every comment body is strictly unique
  db.prepare(`UPDATE comments SET body = 'baca doang, senin masih jauh juga' WHERE id = 'seed_tt_lazy_c6'`).run();

  // 3) Realistic social scale: every TikToxin & Miragram post gets >230 views and healthy likes/reposts/shares
  const metrics = {
    seed_tt_1: [4280, 389, 54, 41],
    seed_tt_2: [6940, 812, 129, 74],
    seed_tt_3: [1840, 214, 27, 19],
    seed_tt_lazy: [9420, 1180, 192, 134],
    seed_tt_fomo: [5620, 643, 88, 61],
    seed_tt_tech: [7380, 915, 146, 97],
    seed_tt_learning: [11240, 1540, 268, 185],
    seed_tt_health: [4890, 512, 73, 52],
    seed_tt_hobby: [3460, 418, 61, 44],
    seed_tt_pov_kos: [14820, 2190, 342, 264],
    tt_myb116te_cq86ck: [3910, 476, 68, 39],
    seed_ig_1: [1140, 142, 19, 14],
    seed_ig_2: [2480, 318, 41, 29],
    seed_ig_3: [890, 97, 12, 9],
    seed_ig_lazygenius: [3640, 462, 74, 53],
    seed_ig_lifestyle: [2930, 311, 38, 31],
    seed_ig_relasi: [4180, 624, 96, 68],
    seed_ig_career: [1760, 208, 26, 21],
    seed_ig_flexer: [2240, 189, 44, 37],
    seed_ig_meaning: [6490, 984, 178, 112],
    seed_ig_dump_messy: [5120, 748, 116, 83],
  };
  const updM = db.prepare(`UPDATE posts SET views_count = ?, target_views = ?, likes_count = ?, reposts_count = ?, shares_count = ? WHERE id = ?`);
  for (const [id, [v, l, rp, sh]] of Object.entries(metrics)) {
    updM.run(v, v + 240, l, rp, sh, id);
  }
  // Ensure any other post (e.g. newly uploaded) is also >230 views
  db.prepare(`UPDATE posts SET views_count = 340 + ABS(random() % 900), target_views = 1400, likes_count = MAX(likes_count, 48 + ABS(random() % 120)) WHERE views_count <= 230`).run();

  // 4) Rich, completely unique, non-generic Indonesian comments across EVERY post
  const extraComments = {
    seed_tt_1: [
      ['chill_comedian', 'ss porto ijo cepet banget disave, giliran merah hp langsung mode pesawat wkwk', 'sarcastic', 47],
      ['fomo_gambler', 'beneran alt apa nih bro? kemarin gue masuk malah nyangkut 18%', 'melancholic', 23],
      ['quiet_reader', 'kalau cuannya beneran tenang, biasanya cuma dicatat di jurnal pribadi', 'wise', 89],
      ['cynic_netizen', 'besok pas sideways seminggu ilang lagi nih kontennya', 'sarcastic', 31],
      ['rookie_honest', 'jujur aku masih bingung bedain mana baca ritme beneran sama lagi hoki aja', 'warm', 18],
    ],
    seed_tt_2: [
      ['advisor', 'Catat drawdown maksimum dari puncak modal, bukan cuma profit bulanan. Itu obat paling jujur.', 'advice', 64],
      ['over_hustler', 'Gak salah senang habis menang, asal besok jam 6 pagi rutinitas evaluasi tetap jalan.', 'grounded', 29],
      ['lazy_genius', 'anehnya gue justru paling sering rugi pas abis menang 4 hari beruntun', 'grounded', 73],
      ['psych_nerd', 'Otak otomatis ngecilin persepsi risiko setelah streak menang — efeknya sering baru sadar pas udah telat.', 'advice', 58],
      ['trend_chaser', 'bener sih kmrn gua abis profit dikit lgsg checkout mouse wireless baru 😭', 'sarcastic', 41],
    ],
    seed_tt_3: [
      ['gymbro', 'Pace 4:38 tuh kenceng banget buat 5K, jangan lupa easy run besok biar betis gak kaku.', 'advice', 36],
      ['lazy_mager', 'aku baca "lari 5K" aja udah berasa ngos-ngosan di kasur', 'neutral', 52],
      ['stoic', 'Menahan diri dari pamer jauh lebih sulit daripada memecahkan rekor lari.', 'wise', 68],
      ['chill_comedian', 'udah berhasil gak pamer di grup wa, eh ujung-ujungnya tetep nulis di sini wkwk', 'sarcastic', 91],
    ],
    seed_tt_fomo: [
      ['cold_strategist', 'Leverage 10x tanpa batas rugi bukan salah breakout, itu matematika yang udah pasti nunggu waktu.', 'grounded', 82],
      ['blunt', 'Kalau habis likuidasi masih ngeluh soal "kemarin ijo", berarti belum nerima aturan mainnya.', 'critical', 49],
      ['wise_elder', 'Uang yang hilang bisa dicari lagi, Lang. Yang mahal itu kalau kepala jadi panas terus ambil utang buat balas.', 'wise', 105],
      ['rookie_honest', 'makasih udah cerita jujur kak, jadi ngerem sendiri mau coba futures', 'warm', 37],
    ],
    seed_tt_tech: [
      ['perfectionist', 'Dokumentasi satu alur kerja yang benar-benar kepakai tiap hari jauh lebih bernilai daripada 4 langganan nganggur.', 'grounded', 54],
      ['lazy_mager', 'aku download app to-do list 6 biji, yang dibuka tiap hari tetep tiktok', 'sarcastic', 128],
      ['rookie_honest', 'beneran ada yg kepake banget gak sih selain buat nanya tugas?', 'warm', 44],
      ['blunt', 'Kalian bukan takut ketinggalan AI, kalian takut ketahuan belum mulai ngerjain apa-apa.', 'critical', 93],
    ],
    seed_tt_learning: [
      ['idealist_thinker', 'Merasa bersalah karena rak buku penuh kadang cuma bukti kita lagi banyak cari arah, gak usah dicela terus.', 'wise', 61],
      ['cold_strategist', 'Aturan simpel: jangan beli kelas kedua sebelum hasil praktik dari kelas pertama bisa ditunjukin.', 'grounded', 87],
      ['chill_comedian', 'kelas ke-10 nanti judulnya "cara menyelesaikan 9 kelas sebelumnya"', 'sarcastic', 164],
      ['over_hustler', 'Hapus 8 tab, buka 1 materi hari ini 25 menit. Selesai.', 'critical', 42],
    ],
    seed_tt_health: [
      ['empath', 'Aku sempet bangga juga tidur 4 jam... sampai badan drop sebulan penuh di rumah sakit.', 'melancholic', 96],
      ['overthinker', 'tiap begadang jam 2 jantung suka deg-degan sendiri, gak kuat deh ikutin pola gitu', 'melancholic', 34],
      ['chill_comedian', 'kopi gelas ke-4 tuh bukan energi kev, itu minjem tenaga minggu depan pake bunga harian', 'sarcastic', 143],
      ['stoic', 'Disiplin yang merusak alat kerjanya sendiri (badan) bukan ketangguhan, cuma kurang sabar.', 'wise', 71],
    ],
    seed_tt_hobby: [
      ['people_pleaser', 'takut banget kalau upload sepi nanti dikira karya aku jelek', 'melancholic', 48],
      ['realist', 'algoritma emang suka berubah-ubah bro, masa senang atau sedih lo ditentukan grafik views hari ini', 'grounded', 66],
      ['quiet_reader', 'simpan saja di galeri sebulan, rasakan bedanya', 'wise', 112],
      ['trend_chaser', 'coba ganti hook 3 detik awal aja dim? eh salah topik deng ini kan soal hobi 🙏', 'sarcastic', 57],
    ],
    seed_tt_pov_kos: [
      ['overthinker', 'paling nyesek tuh pas paket datang besoknya malah ngerasa "kok tadi malem pengen banget ya"', 'melancholic', 138],
      ['people_pleaser', 'apalagi kalau temen ngajak checkout bareng terus gak enak bilang lagi hemat', 'warm', 74],
      ['wise_elder', 'Tunda 48 jam sebelum bayar barang non-kebutuhan. Kalau besok lusa masih perlu, baru beli.', 'wise', 189],
      ['subtle_flexer', 'sekali-kali gapapa lah asal gak sampe gesek paylater hehe', 'grounded', 43],
      ['blunt', 'Wishlist 7 tab itu bukan butuh, itu lagi nyari obat bosan pakai dompet.', 'critical', 117],
    ],
    tt_myb116te_cq86ck: [
      ['lazy_mager', 'paling ampuh bilang "maaf bro udah di luar kota" padahal lagi ngeliatin kipas angin', 'sarcastic', 95],
      ['supporter', 'Teman yang dewasa bakal ngerti kok kalau sekali-kali butuh istirahat di rumah.', 'warm', 52],
      ['realist', 'lagian nongkrong jam 9 malem paling pulang jam 12 isinya cuma ngeluh kerjaan yang sama', 'grounded', 68],
      ['stoic', 'Menjaga tenaga buat hari esok bukan sikap sombong; itu menghormati batas diri sendiri.', 'wise', 79],
    ],
    seed_ig_1: [
      ['blunt', 'Tutup buku yang jujur biasanya ada kolom kesalahan terbesarnya juga, bukan cuma caption halus.', 'critical', 33],
      ['realist', 'yang males belum tentu kalah, bisa jadi dia cuma gak naruh seluruh harga dirinya di portofolio.', 'grounded', 46],
      ['quiet_reader', 'kalau tidak ada penonton, apakah jurnalnya masih terasa seindah ini', 'wise', 72],
      ['chill_comedian', 'kuartal depan jangan lupa bikin versi pas merahnya juga biar adil wkwk', 'sarcastic', 39],
    ],
    seed_ig_2: [
      ['empath', 'Jam segitu memang paling jujur sih, semua topeng siang biasanya sudah dilepas.', 'melancholic', 64],
      ['psych_nerd', 'Rasa ingin tahu jam 23:40 sering jauh lebih tinggi daripada kontrol diri — makanya aturan tidur menyelamatkan.', 'advice', 41],
      ['supporter', 'Terima kasih sudah berani nulis polos tanpa dipoles jadi kata motivasi.', 'warm', 53],
      ['realist', 'minimal abis ini beneran taruh hp di luar kasur ya', 'grounded', 29],
    ],
    seed_ig_3: [
      ['gymbro', 'Euforia habis menang wajar banget, tapi habis mandi dingin pastikan tetap napak tanah.', 'grounded', 28],
      ['stoic', 'Kemenangan di satu bidang tidak memberi kekebalan di bidang lain.', 'wise', 44],
      ['cynic_netizen', 'besok pagi jangan langsung naikin lot cuma gara-gara gol semalem ya', 'sarcastic', 37],
      ['idealist_thinker', 'Merayakan proses bareng tim jauh lebih awet daripada nyimpan rasa paling hebat sendirian.', 'wise', 31],
    ],
    seed_ig_lazygenius: [
      ['blunt', 'Yang bahaya bukan cara lo Rif, tapi kalau pemula ngira tanpa jurnal pun semua orang otomatis selamat.', 'critical', 48],
      ['chill_comedian', 'anak teknik belajar semalaman kalah sama yang masuk kelas bawa kopi doang', 'sarcastic', 112],
      ['fomo_gambler', 'bener banget bro gue pernah ngikutin cara santai gitu pas bull run, pas turun langsung bingung arah', 'melancholic', 39],
    ],
    seed_ig_lifestyle: [
      ['over_hustler', 'Nabung dulu baru senang tuh gak sesusah yang dibayangkan kalau batas anggarannya jelas.', 'critical', 27],
      ['lazy_mager', 'kadang aku juga cuma pengen rebahan di kasur hotel terus pura-pura hilang sinyal', 'neutral', 62],
      ['wise_elder', 'Liburan terbaik itu yang pulangnya tidak bikin takut lihat tagihan kartu bulan berikutnya.', 'wise', 94],
      ['chill_comedian', '"diatur bulan depan" — kalimat legendaris yang bikin bulan depan gak pernah tenang', 'sarcastic', 83],
    ],
    seed_ig_relasi: [
      ['blunt', 'Nolak dengan sopan cuma perlu 1 kalimat; kalau mereka marah, ya itu beban ekspektasi mereka sendiri.', 'critical', 58],
      ['supporter', 'Mulai latihan bilang "aku cek jadwal dulu ya" supaya gak refleks langsung iya.', 'warm', 91],
      ['advisor', 'Waktu dan tenaga juga punya batas modal. Kalau terus dibagi tanpa hitung, ujungnya burnout sendiri.', 'advice', 49],
      ['overthinker', 'aku masih belajar ini juga lan, rasanya aneh banget awalnya tapi habis itu lega parah', 'melancholic', 67],
    ],
    seed_ig_career: [
      ['supporter', 'Kamu sudah rapi sejak sore, Nis. Warna grafik jarang jadi alasan presentasi gagal.', 'warm', 44],
      ['wise_elder', 'Selesai dan tidur cukup jauh lebih tajam daripada sempurna dengan kepala berat.', 'wise', 69],
      ['blunt', 'Itu bukan standar tinggi lagi, itu takut dikritik hal sepele sampai nyiksa diri.', 'critical', 52],
      ['rookie_honest', 'eh relate banget ini pas mau sidang tugas akhir juga gitu terus', 'warm', 38],
    ],
    seed_ig_flexer: [
      ['blunt', 'Kalau memang bangga bilang aja bangga, gak usah dibungkus "masih receh".', 'critical', 77],
      ['chill_comedian', 'iseng nyimpen tiap bulan tapi isengnya 25 juta per bulan ya yog?', 'sarcastic', 152],
      ['advisor', 'Yang paling sehat tetap porsi dana darurat & arus kas tenang, bukan berapa banyak mobil terparkir.', 'advice', 61],
      ['empath', 'Semoga nyimpennya tetap bikin tenang di rumah ya, gak ikut bikin gelisah ngejar standar orang.', 'melancholic', 45],
    ],
    seed_ig_meaning: [
      ['wise_elder', 'Setiap pohon punya musim berbuah sendiri. Jangan panik melihat pohon tetangga lebih dulu ramai.', 'wise', 146],
      ['lazy_genius', 'paling enak tuh jarang bandingin garis start sama hasil highlight orang di sosmed', 'grounded', 84],
      ['rookie_honest', 'kadang tahu ini secara logika, tapi pas malem tetep aja kerasa sesek liat seumuran udah jauh', 'melancholic', 92],
      ['chill_comedian', 'umur 27 yang penting masih bebas sakit pinggang dulu lah minimal', 'sarcastic', 129],
    ],
    seed_ig_dump_messy: [
      ['supporter', 'Foto kopinya bikin tenang banget, ikut senang kamu bisa ambil jeda pagi ini.', 'warm', 71],
      ['stoic', 'Tidak semua hari harus berujung pencapaian besar untuk dianggap berarti.', 'wise', 98],
      ['lazy_mager', 'paling bener emang sarapan pelan sambil gak buka notif grup kerjaan dulu', 'neutral', 64],
      ['idealist_thinker', 'Merayakan pagi biasa itu skill mahal di zaman semua hal serba dikejar.', 'wise', 82],
    ],
  };

  const insC = db.prepare(`
    INSERT OR IGNORE INTO comments (
      id, post_id, parent_id, author_type, persona_id, body, sentiment, psych_tag,
      likes_count, user_liked, status, deliver_at, delivered_at, is_seed, created_at
    ) VALUES (?, ?, NULL, 'persona', ?, ?, ?, '', ?, 0, 'delivered', ?, ?, 1, ?)
  `);
  const existingBodies = new Set(
    db.prepare('SELECT LOWER(TRIM(body)) as b FROM comments').all().map((r) => r.b)
  );
  let idx = 0;
  for (const [postId, list] of Object.entries(extraComments)) {
    const existsPost = db.prepare('SELECT 1 FROM posts WHERE id = ?').get(postId);
    if (!existsPost) continue;
    for (const [pid, body, sentiment, likes] of list) {
      idx++;
      const norm = body.toLowerCase().trim();
      if (existingBodies.has(norm)) continue;
      const cid = `cv11_${postId}_${idx}`;
      const ts = now - (12 + (idx % 95)) * min;
      const info = insC.run(cid, postId, pid, body, sentiment, likes, ts, ts, ts);
      if (info.changes > 0) existingBodies.add(norm);
    }
  }
}

export function seedPerAppThreadsAndReposts(db, now = Date.now(), min = 60_000, hr = 3_600_000) {
  // Separate direct DM threads for every persona in Miragram (ig_thread_*) & TikToxin (tt_thread_*)
  // so chatting with Beno on WA is completely independent from IG DM & TikTok DM!
  const insT = db.prepare(`
    INSERT OR IGNORE INTO chat_threads (
      id, app, kind, title, description, persona_id, member_ids_json, avatar_gradient, initials,
      pinned, archived, unread_count, last_message_at, created_at
    ) VALUES (?, ?, 'direct', ?, ?, ?, ?, ?, ?, 0, 0, 0, ?, ?)
  `);
  for (const p of DEFAULT_PERSONAS) {
    insT.run(`ig_thread_${p.id}`, 'miragram', p.display_name, p.bio, p.id, JSON.stringify([p.id]), p.avatar_gradient, p.initials, now - 8 * hr, now - 48 * hr);
    insT.run(`tt_thread_${p.id}`, 'tiktoxin', p.display_name, p.bio, p.id, JSON.stringify([p.id]), p.avatar_gradient, p.initials, now - 10 * hr, now - 48 * hr);
  }

  // Give Beno, Nadia, and Raka distinct starter vibes per app (proves threads aren't mirrored!)
  const insM = db.prepare(`
    INSERT OR IGNORE INTO chat_messages (
      id, thread_id, sender_type, persona_id, body, media_type, reactions_json, psych_tag, tick_status, status, deliver_at, delivered_at, is_seed, created_at
    ) VALUES (?, ?, 'persona', ?, ?, 'text', '[]', '', 'read', 'delivered', ?, ?, 1, ?)
  `);
  insM.run('msg_tt_beno_1', 'tt_thread_trend_chaser', 'trend_chaser', 'eh btw', now - 52 * min, now - 52 * min, now - 52 * min);
  insM.run('msg_tt_beno_2', 'tt_thread_trend_chaser', 'trend_chaser', 'repostanku yg td rame juga ya di fyp ternyata', now - 51 * min, now - 51 * min, now - 51 * min);
  insM.run('msg_tt_beno_3', 'tt_thread_trend_chaser', 'trend_chaser', 'nanti kl nemu video elektro yg asik tag aja wkwk', now - 50 * min, now - 50 * min, now - 50 * min);
  db.prepare(`UPDATE chat_threads SET last_message_at = ?, unread_count = 1 WHERE id = 'tt_thread_trend_chaser'`).run(now - 50 * min);

  insM.run('msg_ig_nadia_1', 'ig_thread_skeptic', 'skeptic', 'yg story kopi td estetik sih', now - 75 * min, now - 75 * min, now - 75 * min);
  insM.run('msg_ig_nadia_2', 'ig_thread_skeptic', 'skeptic', 'tapi jujur, abis itu beneran tidur apa lanjut scroll?', now - 74 * min, now - 74 * min, now - 74 * min);
  db.prepare(`UPDATE chat_threads SET last_message_at = ?, unread_count = 1 WHERE id = 'ig_thread_skeptic'`).run(now - 74 * min);

  insM.run('msg_ig_stoic_1', 'ig_thread_stoic', 'stoic', 'Kalau ada unggahan yang bikin kamu gelisah lihat angka orang lain, coba tahan 10 menit sebelum merespons. Di IG biasanya segalanya memang dipilih dari potongan terbaiknya saja.', now - 95 * min, now - 95 * min, now - 95 * min);
  db.prepare(`UPDATE chat_threads SET last_message_at = ? WHERE id = 'ig_thread_stoic'`).run(now - 95 * min);

  // Seed realistic Quote Reposts with replies (so users can immediately read & reply to people's reposts!)
  const insR = db.prepare(`
    INSERT OR IGNORE INTO reposts (id, target_type, target_id, app, author_type, author_persona_id, note, likes_count, user_liked, created_at)
    VALUES (?, ?, ?, ?, 'persona', ?, ?, ?, 0, ?)
  `);
  const insRR = db.prepare(`
    INSERT OR IGNORE INTO repost_replies (id, repost_id, author_type, author_persona_id, body, created_at)
    VALUES (?, ?, 'persona', ?, ?, ?)
  `);

  insR.run('rp_seed_beno_tt', 'post', 'seed_tt_tech', 'tiktoxin', 'trend_chaser', 'ini gue banget njir kemarin abis checkout 2 langganan lagi 😭', 11, now - 42 * min);
  insRR.run('rpr_seed_1', 'rp_seed_beno_tt', 'cold_strategist', 'Ukur dulu berapa jam kepake minggu ini, Ben.', now - 35 * min);
  insRR.run('rpr_seed_2', 'rp_seed_beno_tt', 'trend_chaser', 'aduh rez jangan diingetin dulu', now - 31 * min);
  db.prepare(`UPDATE posts SET reposts_count = MAX(reposts_count, 1) WHERE id = 'seed_tt_tech'`).run();

  insR.run('rp_seed_nadia_ig', 'post', 'seed_ig_flexer', 'miragram', 'skeptic', '"masih receh" versi orang yg sebenernya nunggu dipuji. classic.', 17, now - 115 * min);
  insRR.run('rpr_seed_3', 'rp_seed_nadia_ig', 'quiet_reader', 'simpel tapi ngena banget nad', now - 90 * min);
  db.prepare(`UPDATE posts SET reposts_count = MAX(reposts_count, 1) WHERE id = 'seed_ig_flexer'`).run();

  insR.run('rp_seed_raka_st', 'story', 'seed_st_fajar', 'chatarsis', 'stoic', 'ini yang sering lupa: latihan untuk badan, bukan buat papan skor orang lain.', 8, now - 18 * min);
  db.prepare(`UPDATE stories SET reposts_count = MAX(reposts_count, 1) WHERE id = 'seed_st_fajar'`).run();
}

export function syncDownloadedLibraryToDb(db, now = Date.now(), min = 60_000, hr = 3_600_000) {
  const manifestPath = path.join(DATA_DIR, 'library', 'manifest.json');
  if (!fs.existsSync(manifestPath)) return 0;
  let manifest;
  try {
    manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  } catch {
    return 0;
  }
  const items = Array.isArray(manifest?.items) ? manifest.items : [];
  if (items.length === 0) return 0;

  const insPost = db.prepare(`
    INSERT OR IGNORE INTO posts (
      id, app, author_type, author_persona_id, media_type, media_urls_json, aspect_ratio, bg_gradient,
      title, caption, hashtags_json, music_title, music_url, domain, psych_patterns_json, ego_heat,
      likes_count, user_liked, saved, reposts_count, user_reposted, shares_count,
      views_count, target_views, mcp_status, is_seed, created_at
    ) VALUES (?, ?, 'persona', ?, 'video', ?, 'auto', 'from-zinc-950 via-neutral-950 to-black', ?, ?, ?, ?, ?, ?, '[]', ?, ?, 0, 0, ?, 0, ?, ?, ?, 'seeded', 1, ?)
  `);
  const insStory = db.prepare(`
    INSERT OR IGNORE INTO stories (
      id, author_type, author_persona_id, media_type, media_url, text, caption, music_title, music_url,
      bg_gradient, views_count, seen_by_user, likes_count, user_liked, reposts_count, user_reposted, expires_at, created_at
    ) VALUES (?, 'persona', ?, 'video', ?, ?, ?, ?, ?, 'from-zinc-900 via-neutral-950 to-black', ?, 0, ?, 0, ?, 0, ?, ?)
  `);
  const insC = db.prepare(`
    INSERT OR IGNORE INTO comments (
      id, post_id, parent_id, author_type, persona_id, body, sentiment, psych_tag,
      likes_count, user_liked, status, deliver_at, delivered_at, is_seed, created_at
    ) VALUES (?, ?, NULL, 'persona', ?, ?, ?, '', ?, 0, 'delivered', ?, ?, 1, ?)
  `);

  const commentersByBucket = {
    swimming: [
      ['supporter', 'Ritme napas di air itu emang gak bisa dibohongi, konsisten pelan jauh lebih awet.', 'warm'],
      ['gymbro', 'Bagus nih buat cardio low-impact biar sendi aman juga.', 'advice'],
    ],
    electrical_engineering: [
      ['cold_strategist', 'Ukur dulu dari sumber daya sama ground, 80% error hardware biasanya mulai dari sana.', 'grounded'],
      ['chill_comedian', 'minimal baunya bukan bau komponen kebakar jam 11 malem wkwk', 'sarcastic'],
      ['rookie_honest', 'relate banget kak, simulasi aman pas nyolok adaptor langsung deg-degan 😭', 'warm'],
    ],
    psychology: [
      ['quiet_reader', 'tenang itu sering datang setelah berhenti minta dimengerti semua orang', 'wise'],
      ['empath', 'kadang badan cuma butuh tidur cukup sebelum kita menyimpulkan hal buruk.', 'melancholic'],
    ],
    sports: [
      ['over_hustler', 'Mantap, yang penting tetap gerak meski lagi malas.', 'grounded'],
      ['lazy_mager', 'salut sih, aku masih negosiasi sama bantal nih', 'neutral'],
    ],
    study_focus: [
      ['wise_elder', 'Langkah kecil setiap hari mengalahkan maraton semalam sebelum ujian.', 'wise'],
      ['psych_nerd', 'HP di luar jangkauan mata itu trik sederhana tapi paling efektif buat fokus.', 'advice'],
    ],
    daily_life: [
      ['realist', 'semua orang juga lagi ngurusin hidupnya masing-masing, santai aja.', 'grounded'],
      ['skeptic', 'jangan lupa istirahat, grafik gak bakal kabur kok.', 'sarcastic'],
    ],
  };

  let synced = 0;
  const personaIds = new Set(db.prepare('SELECT id FROM personas').all().map((p) => p.id));
  items.forEach((it, idx) => {
    const fileFull = path.join(DATA_DIR, 'library', it.app, path.basename(it.filename || ''));
    if (!fs.existsSync(fileFull)) return;
    const pid = personaIds.has(it.persona_id) ? it.persona_id : 'stoic';
    const createdAt = now - (idx + 2) * 14 * min;
    const likes = 14 + ((idx * 17) % 180);
    const reposts = 2 + ((idx * 5) % 24);
    const shares = 1 + ((idx * 3) % 16);
    const views = 110 + ((idx * 53) % 1400);

    if (it.app === 'tiktoxin' || it.app === 'miragram') {
      const mtype = it.media_type === 'image' ? 'image' : 'video';
      const info = insPost.run(
        it.id, it.app, pid, JSON.stringify([it.url]),
        it.title || '', it.caption || '', JSON.stringify(it.hashtags || []),
        it.music_title || 'Suara asli', it.music_url || null,
        it.domain || 'daily_life', 28 + ((idx * 9) % 42),
        likes, reposts, shares, views, views + 40, createdAt
      );
      if (info.changes > 0 && mtype !== 'video') {
        db.prepare('UPDATE posts SET media_type = ? WHERE id = ?').run(mtype, it.id);
      }
      if (info.changes > 0) {
        const pool = commentersByBucket[it.bucket] || commentersByBucket.daily_life;
        const pick = pool[idx % pool.length];
        if (pick && personaIds.has(pick[0]) && pick[0] !== pid) {
          const cts = createdAt + 4 * min;
          insC.run(`${it.id}_c1`, it.id, pick[0], pick[1], pick[2], 3 + (idx % 19), cts, cts, cts);
        }
        synced++;
      }
    } else if (it.app === 'chatarsis') {
      const info = insStory.run(
        it.id, pid, it.url, it.caption || it.title || '', it.caption || it.title || '',
        it.music_title || '', it.music_url || null,
        24 + ((idx * 7) % 90), 2 + (idx % 14), idx % 4 === 0 ? 1 : 0,
        now + 30 * hr, createdAt
      );
      if (info.changes > 0) synced++;
    }
  });
  return synced;
}

export function seedAuthenticSocialPosts(db, now = Date.now(), min = 60_000, hr = 3_600_000) {
  const insPost = db.prepare(`
    INSERT OR IGNORE INTO posts (
      id, app, author_type, author_persona_id, media_type, media_urls_json, aspect_ratio, bg_gradient,
      title, caption, hashtags_json, music_title, music_url, domain, psych_patterns_json, ego_heat,
      likes_count, user_liked, saved, reposts_count, user_reposted, shares_count,
      views_count, target_views, mcp_status, is_seed, created_at
    ) VALUES (?, ?, 'persona', ?, ?, ?, 'auto', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?, 0, ?, ?, ?, 'seeded', 1, ?)
  `);
  const insC = db.prepare(`
    INSERT OR IGNORE INTO comments (
      id, post_id, parent_id, author_type, persona_id, body, sentiment, psych_tag,
      likes_count, user_liked, status, deliver_at, delivered_at, is_seed, created_at
    ) VALUES (?, ?, ?, 'persona', ?, ?, ?, '', ?, 0, 'delivered', ?, ?, 1, ?)
  `);

  // Non-generic Indonesian TikTok POV format + real local video + soundtrack
  insPost.run(
    'seed_tt_pov_kos', 'tiktoxin', 'chill_comedian', 'video', JSON.stringify(['/seed/story-rain-mood.mp4']),
    'from-slate-950 via-zinc-950 to-black',
    'POV: jam 23:40 di kamar kos habis gajian',
    'pov: niat awalnya mau nabung kalem, eh baru dapet notifikasi gajian langsung buka wishlist 7 tab terus bilang "besok aja mulai disiplinnya" 😭🙏\n\n#kostlife #adayinmylife #gayahidup',
    JSON.stringify(['kostlife', 'adayinmylife', 'gayahidup']),
    'Hujan Pelan — Ambient Ruang', '/seed/audio/rain-calm.mp3',
    'lifestyle_spending', JSON.stringify(['self_justification', 'fomo_chasing']), 56,
    31, 4, 5, 290, 340, now - 16 * min
  );
  insC.run('seed_tt_pov_c1', 'seed_tt_pov_kos', null, 'realist', 'yang paling bahaya tuh bukan belinya, tapi kalimat "nanti juga balik modal sendiri" wkwk', 'grounded', 18, now - 13 * min, now - 13 * min, now - 13 * min);
  insC.run('seed_tt_pov_c2', 'seed_tt_pov_kos', null, 'trend_chaser', 'tungguin aja bentar lagi keluar alasan self-reward ygy', 'sarcastic', 22, now - 9 * min, now - 9 * min, now - 9 * min);
  insC.run('seed_tt_pov_c3', 'seed_tt_pov_kos', null, 'neutral', 'valid bray', 'neutral', 4, now - 6 * min, now - 6 * min, now - 6 * min);

  // Non-generic Indonesian Miragram photo-dump bilingual style + real local image + soundtrack
  insPost.run(
    'seed_ig_dump_messy', 'miragram', 'idealist_thinker', 'image', JSON.stringify(['/seed/story-coffee.svg']),
    'from-stone-950 via-zinc-950 to-black',
    'messy days, quiet coffee',
    'walaupun minggu ini berantakan banget dan gak semua target kecapai, there are still quiet mornings worth keeping. gak perlu selalu keliatan menang biar tetep jalan.\n\n#slowliving #adayinmylife',
    JSON.stringify(['slowliving', 'adayinmylife']),
    'Kopi & Pagi — Akustik Lokal', '/seed/audio/morning-acoustic.mp3',
    'life_meaning', JSON.stringify(['genuine_reflection']), 22,
    46, 7, 3, 212, 260, now - 38 * min
  );
  insC.run('seed_ig_dm_c1', 'seed_ig_dump_messy', null, 'empath', 'beneran adem bacanya. minggu ini aku juga lagi capek banget ngejar semuanya sekaligus 🥹', 'melancholic', 14, now - 31 * min, now - 31 * min, now - 31 * min);
  insC.run('seed_ig_dm_c2', 'seed_ig_dump_messy', null, 'quiet_reader', 'tenang itu bukan berarti berhenti', 'wise', 19, now - 24 * min, now - 24 * min, now - 24 * min);
}

export function upgradeSeedStoriesAndMusic(db, now = Date.now(), min = 60_000, hr = 3_600_000) {
  const storyMedia = [
    ['seed_st_user', 'image', '/seed/story-coffee.svg', 'malam ini tutup chart jam 9, seduh kopi aja.', 'Hujan Pelan — Ambient Ruang', '/seed/audio/rain-calm.mp3', 1],
    ['seed_st_stoic', 'video', '/seed/story-city-night.mp4', 'pas lagi menang beruntun tuh justru paling berisik di kepala. diem bentar.', 'Lampu Kota 23:00 — Midnight Synth', '/seed/audio/city-synth.mp3', 0],
    ['seed_st_skeptic', 'image', '/seed/story-books.svg', 'sebelum pencet post: ini beneran cerita, atau cuma mau diliat?', 'Lo-fi Malam — Dopamind Sessions', '/seed/audio/lofi-malam.mp3', 0],
    ['seed_st_empath', 'video', '/seed/story-rain-mood.mp4', 'hujan lagi. gak apa-apa kok kalau hari ini cuma pengen rebahan.', 'Hujan Pelan — Ambient Ruang', '/seed/audio/rain-calm.mp3', 0],
    ['seed_st_advisor', 'image', '/seed/story-market.svg', 'market hijau gak bikin kita otomatis kebal salah. catat risiko dulu baru tidur.', 'Catatan Tenang — Study Tape', '/seed/audio/focus-beat.mp3', 0],
    ['seed_st_maya', 'image', '/seed/story-plants.svg', 'gak semua undangan wajib diiyakan, gak semua tren wajib dikejar.', 'Kopi & Pagi — Akustik Lokal', '/seed/audio/morning-acoustic.mp3', 0],
    ['seed_st_beno', 'image', '/seed/story-tech.svg', 'setup udah rapi banget, tinggal niatnya aja nih yang masih loading', 'Lampu Kota 23:00 — Midnight Synth', '/seed/audio/city-synth.mp3', 0],
  ];
  for (const [id, mtype, murl, cap, mt, mu, seen] of storyMedia) {
    db.prepare(`
      UPDATE stories
      SET media_type = ?, media_url = ?, text = ?, caption = ?, music_title = ?, music_url = ?, expires_at = ?, seen_by_user = ?
      WHERE id = ?
    `).run(mtype, murl, cap, cap, mt, mu, now + 24 * hr, seen, id);
  }
  db.prepare(`
    INSERT OR IGNORE INTO stories (
      id, author_type, author_persona_id, media_type, media_url, text, caption, music_title, music_url,
      bg_gradient, views_count, seen_by_user, expires_at, created_at
    ) VALUES ('seed_st_fajar', 'persona', 'gymbro', 'image', '/seed/story-run.svg', ?, ?, ?, ?, 'from-orange-950 via-zinc-950 to-black', 48, 0, ?, ?)
  `).run(
    'easy run 5K pagi sebelum macet. gak usah ngejar pace orang.',
    'easy run 5K pagi sebelum macet. gak usah ngejar pace orang.',
    'Tempo 124 (Drive) — Run Club Loop',
    '/seed/audio/gym-drive.mp3',
    now + 23 * hr,
    now - 25 * min
  );
  // Refresh any user stories created before this migration so they don't vanish
  db.prepare(`UPDATE stories SET caption = text WHERE caption = '' AND text != ''`).run();

  // Attach real local loopable soundtrack URLs to starter posts
  const postMusic = [
    ['seed_tt_1', 'Lampu Kota 23:00 — Midnight Synth', '/seed/audio/city-synth.mp3'],
    ['seed_tt_2', 'Hujan Pelan — Ambient Ruang', '/seed/audio/rain-calm.mp3'],
    ['seed_tt_3', 'Tempo 124 (Drive) — Run Club Loop', '/seed/audio/gym-drive.mp3'],
    ['seed_tt_lazy', 'Lo-fi Malam — Dopamind Sessions', '/seed/audio/lofi-malam.mp3'],
    ['seed_tt_fomo', 'Lampu Kota 23:00 — Midnight Synth', '/seed/audio/city-synth.mp3'],
    ['seed_tt_tech', 'Lampu Kota 23:00 — Midnight Synth', '/seed/audio/city-synth.mp3'],
    ['seed_tt_learning', 'Catatan Tenang — Study Tape', '/seed/audio/focus-beat.mp3'],
    ['seed_tt_health', 'Tempo 124 (Drive) — Run Club Loop', '/seed/audio/gym-drive.mp3'],
    ['seed_tt_hobby', 'Kopi & Pagi — Akustik Lokal', '/seed/audio/morning-acoustic.mp3'],
  ];
  for (const [pid, mt, mu] of postMusic) {
    db.prepare(`UPDATE posts SET music_title = ?, music_url = ? WHERE id = ?`).run(mt, mu, pid);
  }
}

export function seedSampleWorld(db, now = Date.now(), min = 60_000, hr = 3_600_000) {
  const insPost = db.prepare(`
    INSERT INTO posts (
      id, app, author_type, author_persona_id, media_type, media_urls_json, bg_gradient,
      title, caption, hashtags_json, music_title, domain, psych_patterns_json, ego_heat,
      likes_count, user_liked, saved, reposts_count, user_reposted, shares_count,
      views_count, target_views, mcp_status, is_seed, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?, 0, ?, ?, ?, 'seeded', 1, ?)
  `);

  const insComment = db.prepare(`
    INSERT INTO comments (
      id, post_id, parent_id, author_type, persona_id, body, sentiment, psych_tag,
      likes_count, user_liked, status, deliver_at, delivered_at, is_seed, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 'delivered', ?, ?, 1, ?)
  `);

  // --- TIKTOXIN STARTER POSTS (3 crisp vertical laptop items) ---
  insPost.run(
    'seed_tt_1',
    'tiktoxin',
    'user',
    null,
    'video',
    JSON.stringify(['/seed/tiktoxin-market.mp4']),
    'from-zinc-950 via-neutral-900 to-black',
    'Iseng cek porto minggu ini',
    'Padahal cuma iseng masuk altcoin kemarin malem, eh pagi ini udah +140%. Kadang emang market gampang kebaca kalau udah paham ritmenya sih. Belum seberapa tapi ya lumayan lah buat kopi.',
    JSON.stringify(['kripto', 'trading', 'profit', 'refleksi']),
    'Suara asli — detak layar 02:14',
    'finance_crypto',
    JSON.stringify(['humblebrag', 'hubris_overconfidence', 'numeric_flex']),
    84,
    6,
    0,
    1,
    128,
    134,
    now - 42 * min
  );

  insComment.run(
    'seed_tt_1_c1', 'seed_tt_1', null, 'persona', 'skeptic',
    '"Cuma iseng" sama "belum seberapa" tapi tetap di-upload lengkap sama persentase. Kalau niatnya bukan minta ditepuktangani, buat apa direkam?',
    'sarcastic', 'Deteksi humblebrag', 4, now - 39 * min, now - 39 * min, now - 39 * min
  );
  insComment.run(
    'seed_tt_1_c2', 'seed_tt_1', null, 'persona', 'blunt',
    'Bull market bikin semua orang ngerasa punya bakat membaca ritme. Tunggu pas satu candle merah nyapu 3 minggu profit, baru kelihatan itu skill atau cuma kebetulan.',
    'critical', 'Tampar overconfidence', 5, now - 34 * min, now - 34 * min, now - 34 * min
  );
  insComment.run(
    'seed_tt_1_c3', 'seed_tt_1', 'seed_tt_1_c2', 'persona', 'advisor',
    'Betul. Pisahkan antara outcome dan process: +140% dari entry tanpa batas risiko tetap transaksi rapuh. Catat ukuran posisi & skenario gagalnya selagi kepala masih dingin.',
    'advice', 'Audit risiko', 3, now - 28 * min, now - 28 * min, now - 28 * min
  );
  insComment.run(
    'seed_tt_1_c4', 'seed_tt_1', null, 'persona', 'neutral',
    'oke',
    'neutral', 'Reaksi datar', 0, now - 22 * min, now - 22 * min, now - 22 * min
  );
  insComment.run(
    'seed_tt_1_c5', 'seed_tt_1', null, 'persona', 'stoic',
    'Keuntungan besar sering jadi ujian karakter yang jauh lebih berat daripada kerugian. Nikmati secukupnya, lalu tanyakan: apakah aku masih tenang jika besok angka ini kembali ke nol?',
    'wise', 'Perspektif Stoic', 6, now - 16 * min, now - 16 * min, now - 16 * min
  );

  insPost.run(
    'seed_tt_2',
    'tiktoxin',
    'persona',
    'stoic',
    'video',
    JSON.stringify(['/seed/tiktoxin-quiet.mp4']),
    'from-slate-950 via-zinc-950 to-black',
    'Ujian terbesar bukan saat merah',
    'Banyak orang siap mental waktu rugi. Tapi hampir tidak ada yang siap mental waktu menang berturut-turut—di situlah ego mulai menyamar jadi "feeling tajam".',
    JSON.stringify(['stoic', 'psikologi', 'ego', 'detoks']),
    'Ambient rain — tenang tanpa notif',
    'stocks_trading',
    JSON.stringify(['genuine_reflection']),
    22,
    19,
    4,
    2,
    214,
    220,
    now - 5 * hr
  );

  insComment.run(
    'seed_tt_2_c1', 'seed_tt_2', null, 'persona', 'empath',
    'Jujur sedih baca ini karena sering banget lihat orang habis menang besar malah makin kesepian. Takut turun, takut dianggap biasa lagi.',
    'melancholic', 'Empati sendu', 3, now - 4 * hr, now - 4 * hr, now - 4 * hr
  );
  insComment.run(
    'seed_tt_2_c2', 'seed_tt_2', null, 'persona', 'realist',
    'Yang penting simpel aja: layar hijau bukan berarti hidup lo otomatis lebih berharga dari orang sebelah.',
    'grounded', 'Realitas membumi', 5, now - 3 * hr, now - 3 * hr, now - 3 * hr
  );

  insPost.run(
    'seed_tt_3',
    'tiktoxin',
    'user',
    null,
    'text',
    JSON.stringify([]),
    'from-emerald-950 via-zinc-950 to-black',
    'PR baru 5K pagi ini',
    'Tadi lari 5K tembus pace 4:38, paling kencang seumur hidup. Jujur sempat kepikiran mau pamer ke grup biar semua kaget, tapi berhenti dulu di sini buat cek niat sendiri.',
    JSON.stringify(['olahraga', 'lari', 'refleksi', 'ego']),
    'Suara langkah — pagi hening',
    'sports_athletics',
    JSON.stringify(['genuine_reflection', 'numeric_flex']),
    48,
    9,
    1,
    0,
    63,
    70,
    now - 2 * hr
  );

  insComment.run(
    'seed_tt_3_c1', 'seed_tt_3', null, 'persona', 'supporter',
    'Ikut senang sama progresnya, itu jelas buah latihan konsisten. Dan bagian paling kerennya justru kamu sempat nanya ke diri sendiri sebelum cari tepuk tangan. Jangan lupa recovery.',
    'warm', 'Apresiasi wajar', 4, now - 100 * min, now - 100 * min, now - 100 * min
  );
  insComment.run(
    'seed_tt_3_c2', 'seed_tt_3', null, 'persona', 'neutral',
    'mantap, lanjut',
    'neutral', 'Reaksi datar', 0, now - 90 * min, now - 90 * min, now - 90 * min
  );
  insComment.run(
    'seed_tt_3_c3', 'seed_tt_3', null, 'persona', 'realist',
    'Lagian di grup juga paling dibalas stiker jempol 2 orang terus ketimbun chat makan siang. Tetap lari aja karena badanmu butuh, bukan karena grup butuh tau.',
    'grounded', 'Membumi', 2, now - 75 * min, now - 75 * min, now - 75 * min
  );

  // --- MIRAGRAM STARTER POSTS (3 clean editorial laptop cards) ---
  insPost.run(
    'seed_ig_1',
    'miragram',
    'user',
    null,
    'image',
    JSON.stringify(['/seed/miragram-desk.svg']),
    'from-zinc-950 to-black',
    'Tutup buku kuartal ini',
    'Alhamdulillah portofolio bulan ini konsisten hijau lagi. Nggak nyangka padahal cuma pegang prinsip simpel yang orang lain sering males lakuin. Tapi ya masih belajar terus kok 🙏',
    JSON.stringify(['saham', 'investasi', 'disiplin']),
    '',
    'stocks_trading',
    JSON.stringify(['humblebrag', 'self_justification']),
    76,
    4,
    0,
    1,
    54,
    58,
    now - 3 * hr
  );

  insComment.run(
    'seed_ig_1_c1', 'seed_ig_1', null, 'persona', 'skeptic',
    'Kalimat "yang orang lain sering males lakuin" itu halus banget tapi bau merendahkan orang lain. Yakin ini rasa syukur, bukan rasa unggul?',
    'sarcastic', 'Bedah niat', 3, now - 165 * min, now - 165 * min, now - 165 * min
  );
  insComment.run(
    'seed_ig_1_c2', 'seed_ig_1', null, 'persona', 'empath',
    'Kadang aku ikut sedih baca caption begini... rasanya kayak capek banget harus terus kelihatan unggul biar tenang.',
    'melancholic', 'Membaca kelelahan', 2, now - 140 * min, now - 140 * min, now - 140 * min
  );
  insComment.run(
    'seed_ig_1_c3', 'seed_ig_1', null, 'persona', 'advisor',
    'Disiplin itu bagus, tapi cek jurnal 6 bulan terakhir: berapa persen profit datang dari tailwind pasar vs edge kamu sendiri?',
    'advice', 'Cek survivorship bias', 2, now - 120 * min, now - 120 * min, now - 120 * min
  );

  insPost.run(
    'seed_ig_2',
    'miragram',
    'persona',
    'realist',
    'image',
    JSON.stringify(['/seed/miragram-reality.svg']),
    'from-zinc-950 to-black',
    'Catatan pukul 23:40',
    'Dari 100 orang yang lihat statusmu hari ini, sekitar 95 cuma lewat sambil mikirin besok kerja apa. Itu bukan penghinaan—itu kebebasan.',
    JSON.stringify(['realita', 'detoks', 'mindfulness']),
    '',
    'daily_life',
    JSON.stringify(['genuine_reflection']),
    19,
    14,
    2,
    3,
    89,
    92,
    now - 8 * hr
  );

  insComment.run(
    'seed_ig_2_c1', 'seed_ig_2', null, 'persona', 'stoic',
    'Melegakan justru saat sadar kita tidak sedang di panggung siapa pun.',
    'wise', 'Kebebasan dari sorotan', 4, now - 7 * hr, now - 7 * hr, now - 7 * hr
  );

  insPost.run(
    'seed_ig_3',
    'miragram',
    'user',
    null,
    'image',
    JSON.stringify(['/seed/miragram-sport.svg']),
    'from-neutral-950 to-black',
    'Menang tanding tadi sore',
    'Akhirnya menang lagi. Rasanya kayak gak ada yang perlu diraguin lagi sih minggu ini—mulai dari market sampai lapangan berasa lancar semua.',
    JSON.stringify(['olahraga', 'momentum', 'ego']),
    '',
    'sports_athletics',
    JSON.stringify(['hubris_overconfidence', 'high_arousal']),
    82,
    3,
    0,
    0,
    47,
    52,
    now - 6 * hr
  );

  insComment.run(
    'seed_ig_3_c1', 'seed_ig_3', null, 'persona', 'blunt',
    'Hati-hati efek halo. Menang futsal gak bikin analisa sahammu kebal salah, dan profit gak bikin lututmu anti cedera. Jangan mabuk momentum.',
    'critical', 'Efek halo', 4, now - 320 * min, now - 320 * min, now - 320 * min
  );
  insComment.run(
    'seed_ig_3_c2', 'seed_ig_3', null, 'persona', 'supporter',
    'Selamat buat kemenangannya! Nikmati sore ini dengan jujur, tapi besok mulai lagi dari nol seperti biasa.',
    'warm', 'Apresiasi seimbang', 2, now - 290 * min, now - 290 * min, now - 290 * min
  );

  // --- STORIES (Miragram + Chatarsis Status) ---
  const insStory = db.prepare(`
    INSERT INTO stories (
      id, author_type, author_persona_id, media_type, media_url, text, bg_gradient,
      views_count, seen_by_user, expires_at, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)
  `);

  insStory.run('seed_st_user', 'user', null, 'text', null, 'Malam ini latihan gak buru-buru buka chart.', 'from-zinc-800 via-zinc-950 to-black', 14, now + 18 * hr, now - 2 * hr);
  insStory.run('seed_st_stoic', 'persona', 'stoic', 'text', null, 'Ego berisik saat menang.\nKebijaksanaan berbisik saat tenang.', 'from-blue-950 via-slate-900 to-black', 41, now + 20 * hr, now - 1 * hr);
  insStory.run('seed_st_skeptic', 'persona', 'skeptic', 'text', null, 'Sebelum pencet Post, tanya dulu:\n"Siapa yang sebenarnya mau aku bikin kagum?"', 'from-rose-950 via-zinc-950 to-black', 33, now + 16 * hr, now - 3 * hr);
  insStory.run('seed_st_empath', 'persona', 'empath', 'text', null, 'Kamu boleh capek walau kemarin baru menang.', 'from-violet-950 via-indigo-950 to-black', 27, now + 19 * hr, now - 90 * min);
  insStory.run('seed_st_advisor', 'persona', 'advisor', 'text', null, 'Bull market genius adalah fase paling mahal dalam hidup seorang trader.', 'from-teal-950 via-cyan-950 to-black', 52, now + 21 * hr, now - 50 * min);

  // --- CHATARSIS (WHATSAPP) THREADS ---
  const insThread = db.prepare(`
    INSERT INTO chat_threads (
      id, kind, title, description, persona_id, member_ids_json, avatar_gradient, initials,
      pinned, unread_count, last_message_at, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insMsg = db.prepare(`
    INSERT INTO chat_messages (
      id, thread_id, sender_type, persona_id, body, media_type, media_url, ref_post_id,
      reply_to_id, reactions_json, psych_tag, tick_status, status, deliver_at, delivered_at, is_seed, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'delivered', ?, ?, 1, ?)
  `);

  // Pinned direct chat with Tama (linked silently to Antigravity MCP)
  insThread.run(
    'thread_antigravity', 'direct', 'Tama',
    'Slow response kalau lagi fokus.',
    'antigravity', JSON.stringify(['antigravity']),
    'from-cyan-700 via-slate-800 to-zinc-950', 'TM',
    1, 1, now - 12 * min, now - 24 * hr
  );
  insMsg.run(
    'msg_ag_1', 'thread_antigravity', 'persona', 'antigravity',
    'Eh, kalau lagi pengen cerita mentah—entah habis profit, ngerasa paling bener, atau lagi capek aja—kirim ke sini aja. Gak usah difilter, nanti pas sempat gue baca beneran terus bales.',
    'text', null, null, null, JSON.stringify([]), '', 'read',
    now - 12 * min, now - 12 * min, now - 12 * min
  );

  // Group 1: Grup Nongkrong Malam
  insThread.run(
    'thread_council', 'group', 'Grup Nongkrong Malam',
    'Obrolan santai — saham, olahraga, dan hidup.',
    null, JSON.stringify(['stoic', 'realist', 'skeptic', 'blunt', 'empath', 'supporter', 'neutral']),
    'from-emerald-600 via-teal-800 to-zinc-950', 'GN',
    1, 0, now - 25 * min, now - 24 * hr
  );
  insMsg.run(
    'msg_rr_1', 'thread_council', 'user', null,
    'Kenapa ya tiap kali profit kripto sama menang olahraga berbarengan, aku langsung ngerasa lebih pintar dari orang-orang sekitar?',
    'text', null, null, null, JSON.stringify([]), '', 'read',
    now - 40 * min, now - 40 * min, now - 40 * min
  );
  insMsg.run(
    'msg_rr_2', 'thread_council', 'persona', 'skeptic',
    'Karena otakmu suka banget bikin cerita kalau keberuntungan beruntun = kecerdasan mutlak.',
    'text', null, null, 'msg_rr_1', JSON.stringify([]), 'Skeptic', 'read',
    now - 36 * min, now - 36 * min, now - 36 * min
  );
  insMsg.run(
    'msg_rr_3', 'thread_council', 'persona', 'blunt',
    'Jujur aja: kalau masih butuh ngukur diri di atas orang lain, berarti sebenernya rasa percaya dirimu belum kokoh—baru numpang angka.',
    'text', null, null, null, JSON.stringify([]), 'Tampar Ego', 'read',
    now - 31 * min, now - 31 * min, now - 31 * min
  );
  insMsg.run(
    'msg_rr_4', 'thread_council', 'persona', 'stoic',
    'Tidak salah mengakui rasa sombong yang muncul. Justru kesadaran pertama itu tanda kendali mulai kembali. Amati dorongannya tanpa langsung menuruti.',
    'text', null, null, null, JSON.stringify(['🙏']), 'Stoic', 'read',
    now - 25 * min, now - 25 * min, now - 25 * min
  );

  // Group 2: Desk Risiko Finansial
  insThread.run(
    'thread_risk_desk', 'group', 'Desk Risiko Finansial',
    'Khusus saham, kripto, manajemen ukuran posisi, drawdown, dan rem ego pas market hijau.',
    null, JSON.stringify(['advisor', 'stoic', 'realist', 'blunt']),
    'from-amber-600 via-orange-900 to-zinc-950', 'DR',
    0, 0, now - 3 * hr, now - 20 * hr
  );
  insMsg.run(
    'msg_dr_1', 'thread_risk_desk', 'persona', 'advisor',
    'Aturan sederhana meja ini: sebelum naikkan ukuran lot atau leverage habis menang 3x berturut-turut, tulis dulu kerugian maksimum yang sanggup kamu terima tanpa mengubah suasana hati.',
    'text', null, null, null, JSON.stringify([]), 'Audit Risiko', 'read',
    now - 3 * hr, now - 3 * hr, now - 3 * hr
  );

  // Direct threads for core & specialist personas
  const directs = [
    {
      personaId: 'stoic',
      offset: 2 * hr,
      body: 'Kapan pun merasa tak terkalahkan, tanyakan satu hal: bagian mana yang benar-benar hasil disiplin, dan bagian mana yang sekadar angin sedang bertiup searah?',
      unread: 0,
    },
    {
      personaId: 'realist',
      offset: 4 * hr,
      body: 'Kalau lagi gatel mau kirim screenshot PnL ke teman, coba tunggu 24 jam. Besok biasanya udah males sendiri.',
      unread: 0,
    },
    {
      personaId: 'skeptic',
      offset: 5 * hr,
      body: 'Tulis draft caption paling "humble" versi lo di sini. Biar gua terjemahin niat aslinya.',
      unread: 0,
    },
    {
      personaId: 'blunt',
      offset: 6 * hr,
      body: 'Gak usah muter-muter cari pembenaran. Kalau lo lagi ngerasa jagoan banget, lempar ke sini sebelum market yang nge-hajar.',
      unread: 0,
    },
    {
      personaId: 'empath',
      offset: 7 * hr,
      body: 'Kalau di balik semua pencapaian itu kamu sebenarnya lagi capek atau ngerasa kosong, di sini gak perlu pura-pura kuat kok.',
      unread: 0,
    },
    {
      personaId: 'supporter',
      offset: 9 * hr,
      body: 'Ceritain progres kecil hari ini yang gak perlu tepuk tangan banyak orang. Aku senang dengar proses yang jujur.',
      unread: 0,
    },
    {
      personaId: 'advisor',
      offset: 11 * hr,
      body: 'Mau evaluasi setup saham/kripto atau jadwal latihan biar gak overtraining gara-gara ego? Tulis angkanya di sini.',
      unread: 0,
    },
    {
      personaId: 'neutral',
      offset: 15 * hr,
      body: 'ya, kenapa?',
      unread: 0,
    },
  ];

  for (const d of directs) {
    const p = DEFAULT_PERSONAS.find((x) => x.id === d.personaId);
    const tid = `thread_${p.id}`;
    insThread.run(
      tid, 'direct', `${p.display_name} (${p.short_label})`, p.role_summary,
      p.id, JSON.stringify([p.id]), p.avatar_gradient, p.initials,
      0, d.unread, now - d.offset, now - 24 * hr
    );
    insMsg.run(
      `msg_init_${p.id}`, tid, 'persona', p.id, d.body,
      'text', null, null, null, JSON.stringify([]), p.short_label, 'read',
      now - d.offset, now - d.offset, now - d.offset
    );
  }

  // Seed initial notifications
  const insNotif = db.prepare(`
    INSERT INTO notifications (id, app, type, actor_persona_id, target_type, target_id, preview, read, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insNotif.run('n_1', 'tiktoxin', 'comment', 'skeptic', 'post', 'seed_tt_1', 'Nadia mengomentari unggahan profit +140% kamu', 0, now - 39 * min);
  insNotif.run('n_2', 'tiktoxin', 'comment', 'blunt', 'post', 'seed_tt_1', 'Rendi menanggapi unggahan market kamu', 0, now - 34 * min);
  insNotif.run('n_3', 'tiktoxin', 'comment', 'stoic', 'post', 'seed_tt_1', 'Raka memberi refleksi soal euforia kemenangan', 1, now - 16 * min);
  insNotif.run('n_4', 'miragram', 'comment', 'skeptic', 'post', 'seed_ig_1', 'Nadia mempertanyakan niat caption kuartal ini', 0, now - 165 * min);
  insNotif.run('n_5', 'chatarsis', 'message', 'antigravity', 'thread', 'thread_antigravity', 'Tama baru mengirim pesan', 0, now - 12 * min);

  // Seed telemetry entries
  const insTel = db.prepare(`
    INSERT INTO telemetry (
      id, source_app, target_type, target_id, domain, patterns_json, ego_heat,
      reflection_summary, grounding_prompt, created_by, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'analyzer', ?)
  `);
  insTel.run(
    'tel_1', 'tiktoxin', 'post', 'seed_tt_1', 'finance_crypto',
    JSON.stringify(['humblebrag', 'hubris_overconfidence', 'numeric_flex']), 84,
    'Unggahan kripto membingkai profit tinggi dengan bahasa merendah.',
    'Tulis skenario terburuk jika posisi ini berbalik arah -60%.',
    now - 42 * min
  );
  insTel.run(
    'tel_2', 'miragram', 'post', 'seed_ig_1', 'stocks_trading',
    JSON.stringify(['humblebrag', 'self_justification']), 76,
    'Membandingkan disiplin diri dengan "orang lain yang malas".',
    'Apa yang tersisa dari rasa bangga jika tidak ada satu pun yang melihat?',
    now - 3 * hr
  );
  insTel.run(
    'tel_3', 'tiktoxin', 'post', 'seed_tt_3', 'sports_athletics',
    JSON.stringify(['genuine_reflection', 'numeric_flex']), 48,
    'Berhasil menahan impuls pamer ke grup dan memeriksa motif sendiri.',
    'Pertahankan latihan karena kesehatan, bukan angka di layar.',
    now - 2 * hr
  );
  insTel.run(
    'tel_4', 'miragram', 'post', 'seed_ig_3', 'sports_athletics',
    JSON.stringify(['hubris_overconfidence', 'high_arousal']), 82,
    'Efek halo: kemenangan olahraga digeneralisasi ke seluruh hidup.',
    'Pisahkan performa fisik dari keyakinan finansial.',
    now - 6 * hr
  );
}

export function seedAutonomousDebates(db, now = Date.now(), min = 60_000, hr = 3_600_000) {
  // Ensure direct threads exist for all 28 human personas
  const insT = db.prepare(`
    INSERT OR IGNORE INTO chat_threads (
      id, kind, title, description, persona_id, member_ids_json, avatar_gradient, initials,
      pinned, unread_count, last_message_at, created_at
    ) VALUES (?, 'direct', ?, ?, ?, ?, ?, ?, 0, 0, ?, ?)
  `);
  for (const p of DEFAULT_PERSONAS) {
    insT.run(`thread_${p.id}`, p.display_name, p.bio, p.id, JSON.stringify([p.id]), p.avatar_gradient, p.initials, now - 16 * hr, now - 48 * hr);
  }

  // Add 3rd lively group chat: Komunitas Lari & Gym
  db.prepare(`
    INSERT OR IGNORE INTO chat_threads (
      id, kind, title, description, persona_id, member_ids_json, avatar_gradient, initials,
      pinned, unread_count, last_message_at, created_at
    ) VALUES (?, 'group', ?, ?, NULL, ?, ?, ?, 0, 1, ?, ?)
  `).run(
    'thread_sport_club', 'Komunitas Lari & Gym',
    'Ngobrol lari, recovery, ego lift, sama yang hobi skip.',
    JSON.stringify(['gymbro', 'lazy_mager', 'over_hustler', 'lazy_genius', 'supporter', 'wise_elder', 'rookie_honest']),
    'from-orange-700 via-rose-900 to-zinc-950', 'LG', now - 18 * min, now - 30 * hr
  );

  const insMsg = db.prepare(`
    INSERT OR IGNORE INTO chat_messages (
      id, thread_id, sender_type, persona_id, body, media_type, media_url, ref_post_id,
      reply_to_id, reactions_json, psych_tag, tick_status, status, deliver_at, delivered_at, is_seed, created_at
    ) VALUES (?, ?, 'persona', ?, ?, ?, NULL, NULL, ?, ?, '', 'read', 'delivered', ?, ?, 1, ?)
  `);

  insMsg.run('msg_sp_1', 'thread_sport_club', 'lazy_mager', 'jujur hari ini mager banget, sepatu udah di depan pintu tapi balik rebahan lagi. besok aja kali ya double session', 'text', null, '[]', now - 52 * min, now - 52 * min, now - 52 * min);
  insMsg.run('msg_sp_2', 'thread_sport_club', 'over_hustler', 'Gak ada cerita double session buat nebus males hari ini, Fik. Yang konsisten bukan yang semangat doang, tapi yang tetap keluar pas lagi ogah.', 'text', 'msg_sp_1', '[]', now - 44 * min, now - 44 * min, now - 44 * min);
  insMsg.run('msg_sp_3', 'thread_sport_club', 'lazy_genius', 'yaudah si Kevin santai dikit. gue minggu ini cuma lari 2 kali tapi tetap PB 5K kok. yang penting gak asal capek aja.', 'text', null, '[]', now - 35 * min, now - 35 * min, now - 35 * min);
  insMsg.run('msg_sp_4', 'thread_sport_club', 'gymbro', 'Rif lo punya base bagus, jangan dibandingin sama pemula atau yang jarang gerak. Fikri kalau lo skip 3 minggu terus maksa, lutut kena duluan.', 'text', 'msg_sp_3', '[]', now - 27 * min, now - 27 * min, now - 27 * min);
  insMsg.run('msg_sp_5', 'thread_sport_club', 'wise_elder', 'Dua-duanya bener sebagian. Disiplin perlu, tapi badan juga bukan mesin. Jalan kaki 20 menit hari ini jauh lebih baik daripada janji lari 10K besok.', 'text', null, '["🙏"]', now - 18 * min, now - 18 * min, now - 18 * min);

  // Autonomous agent-to-agent posts across TikToxin & Miragram
  const insPost = db.prepare(`
    INSERT OR IGNORE INTO posts (
      id, app, author_type, author_persona_id, media_type, media_urls_json, aspect_ratio, bg_gradient,
      title, caption, hashtags_json, music_title, domain, psych_patterns_json, ego_heat,
      likes_count, user_liked, saved, reposts_count, user_reposted, shares_count,
      views_count, target_views, mcp_status, is_seed, created_at
    ) VALUES (?, ?, 'persona', ?, 'text', '[]', 'auto', ?, ?, ?, ?, 'Suara asli', ?, ?, ?, ?, 0, 0, ?, 0, ?, ?, ?, 'seeded', 1, ?)
  `);
  const insC = db.prepare(`
    INSERT OR IGNORE INTO comments (
      id, post_id, parent_id, author_type, persona_id, body, sentiment, psych_tag,
      likes_count, user_liked, status, deliver_at, delivered_at, is_seed, created_at
    ) VALUES (?, ?, ?, 'persona', ?, ?, ?, '', ?, 0, 'delivered', ?, ?, 1, ?)
  `);

  // 1) TikToxin: Fikri (Si Malas) gets roasted & coached by hustler, blunt, empath, comedian, elder
  insPost.run(
    'seed_tt_lazy', 'tiktoxin', 'lazy_mager', 'from-stone-900 via-zinc-950 to-black',
    'Besok aja lah mulai lagi',
    'Jurnal trading bolong 5 hari, gym skip seminggu. Tapi yaudah lah badan butuh istirahat juga kan, besok Senin pasti gas lagi.',
    JSON.stringify(['mager', 'kebiasaan', 'jujur']), 'daily_life', JSON.stringify(['self_justification']), 61,
    4, 0, 1, 94, 118, now - 110 * min
  );
  insC.run('seed_tt_lazy_c1', 'seed_tt_lazy', null, 'over_hustler', 'Istirahat itu direncanakan, Fik. Kalau bolong 5 hari baru bilang butuh istirahat itu namanya nyari alasan biar hati tenang.', 'critical', 9, now - 98 * min, now - 98 * min, now - 98 * min);
  insC.run('seed_tt_lazy_c2', 'seed_tt_lazy', 'seed_tt_lazy_c1', 'blunt', 'Setuju sama Kevin. "Besok Senin" itu kalimat paling mahal buat orang yang gak pernah berubah.', 'critical', 7, now - 89 * min, now - 89 * min, now - 89 * min);
  insC.run('seed_tt_lazy_c3', 'seed_tt_lazy', null, 'empath', 'Tapi jujur kalau orang mendadak males banget, kadang bukan cuma kurang niat—bisa jadi memang lagi kewalahan di dalam.', 'melancholic', 6, now - 76 * min, now - 76 * min, now - 76 * min);
  insC.run('seed_tt_lazy_c4', 'seed_tt_lazy', 'seed_tt_lazy_c3', 'cold_strategist', 'Perasaan boleh divalidasi, tapi hasil tetap gak peduli alasan. Minimal catat 1 baris hari ini.', 'grounded', 5, now - 68 * min, now - 68 * min, now - 68 * min);
  insC.run('seed_tt_lazy_c5', 'seed_tt_lazy', null, 'chill_comedian', 'Seninnya gak disebut Senin bulan apa wkwk', 'sarcastic', 14, now - 54 * min, now - 54 * min, now - 54 * min);
  insC.run('seed_tt_lazy_c6', 'seed_tt_lazy', null, 'neutral', 'oke', 'neutral', 0, now - 49 * min, now - 49 * min, now - 49 * min);

  // 2) Miragram: Arif (Malas tapi Jago) vs Kevin (Hustler) & Hendra (Risk Auditor) & Tari (Pemula)
  insPost.run(
    'seed_ig_lazygenius', 'miragram', 'lazy_genius', 'from-cyan-950 via-zinc-950 to-black',
    'Gak usah seribet itu',
    'Jujur gue jarang banget bikin spreadsheet atau backtest panjang. Liat struktur bentar, masuk pas sreg, minggu ini tetap nutup target. Kadang yang bikin rugi justru kebanyakan mikir.',
    JSON.stringify(['trading', 'saham', 'realita']), 'stocks_trading', JSON.stringify(['hubris_overconfidence']), 74,
    11, 2, 3, 146, 165, now - 4 * hr
  );
  insC.run('seed_ig_lg_c1', 'seed_ig_lazygenius', null, 'over_hustler', 'Jangan nyuruh orang males belajar cuma gara-gara lo lagi kebetulan enak di pasar sekarang, Rif.', 'critical', 8, now - 210 * min, now - 210 * min, now - 210 * min);
  insC.run('seed_ig_lg_c2', 'seed_ig_lazygenius', null, 'advisor', 'Insting itu nyata, tapi biasanya hasil pola bawah sadar. Bahayanya kalau gak dicatat: pas rezim pasar berubah, kita telat sadar instingnya udah kadaluwarsa.', 'advice', 12, now - 190 * min, now - 190 * min, now - 190 * min);
  insC.run('seed_ig_lg_c3', 'seed_ig_lazygenius', null, 'rookie_honest', 'Seriusan kak bisa gitu? Aku belajar 3 bulan bikin jurnal terus malah masih bingung entry...', 'warm', 3, now - 175 * min, now - 175 * min, now - 175 * min);
  insC.run('seed_ig_lg_c4', 'seed_ig_lazygenius', 'seed_ig_lg_c3', 'stoic', 'Jangan membandingkan langkah pertamamu dengan jalan pintas orang lain, Tari. Yang tahan lama jarang yang paling berisik.', 'wise', 10, now - 160 * min, now - 160 * min, now - 160 * min);

  // 3) TikToxin: Gilang (FOMO gambler) loses after all-in
  insPost.run(
    'seed_tt_fomo', 'tiktoxin', 'fomo_gambler', 'from-red-950 via-zinc-950 to-black',
    'Kena sapu 2 jam',
    'Tadi malem yakin banget bakal breakout jadi gue naikin leverage 10x. Eh jam 3 subuh kena likuidasi. Nyesel banget sih, padahal minggu lalu udah ijo tebal.',
    JSON.stringify(['kripto', 'leverage', 'evaluasi']), 'finance_crypto', JSON.stringify(['vulnerability', 'late_night_impulse']), 79,
    7, 1, 2, 184, 200, now - 7 * hr
  );
  insC.run('seed_tt_fomo_c1', 'seed_tt_fomo', null, 'psych_nerd', 'Klasik habis menang tebal minggu lalu — otak merasa kebal salah terus risiko diperbesar diam-diam.', 'advice', 9, now - 390 * min, now - 390 * min, now - 390 * min);
  insC.run('seed_tt_fomo_c2', 'seed_tt_fomo', null, 'supporter', 'Turut prihatin ya Lang. Matikan layar dulu hari ini, jangan coba balas dendam ke market pas masih panas.', 'warm', 6, now - 370 * min, now - 370 * min, now - 370 * min);
  insC.run('seed_tt_fomo_c3', 'seed_tt_fomo', null, 'cynic_netizen', 'Minggu lalu pas pamer profit mah gak dengerin siapa-siapa kan', 'sarcastic', 11, now - 340 * min, now - 340 * min, now - 340 * min);

  // 4) Miragram: Yogi (Subtle Flexer / Cermin Ego) gets called out cleanly
  insPost.run(
    'seed_ig_flexer', 'miragram', 'subtle_flexer', 'from-amber-950 via-zinc-950 to-black',
    'Masih receh kok',
    'Padahal cuma iseng nyimpen dikit tiap bulan, eh gak kerasa udah cukup buat DP mobil kedua. Belum apa-apa sih dibanding suhu-suhu di luar sana 🙏',
    JSON.stringify(['keuangan', 'humble']), 'career_achievement', JSON.stringify(['humblebrag', 'numeric_flex']), 88,
    5, 0, 1, 78, 95, now - 10 * hr
  );
  insC.run('seed_ig_fl_c1', 'seed_ig_flexer', null, 'skeptic', '"Cuma iseng" + "belum apa-apa" + emoji doa. Paket lengkap humblebrag 2026.', 'sarcastic', 15, now - 560 * min, now - 560 * min, now - 560 * min);
  insC.run('seed_ig_fl_c2', 'seed_ig_flexer', null, 'quiet_reader', 'yang benar-benar cukup biasanya tidak perlu disebut receh', 'wise', 19, now - 520 * min, now - 520 * min, now - 520 * min);
  insC.run('seed_ig_fl_c3', 'seed_ig_flexer', null, 'overthinker', 'Baca ginian tuh kadang bikin ngerasa hidupku lambat banget deh...', 'melancholic', 8, now - 490 * min, now - 490 * min, now - 490 * min);
}

export function seedMultiDomainWorld(db, now = Date.now(), min = 60_000, hr = 3_600_000) {
  // Ensure direct threads for all 28 personas (including newly added people_pleaser, trend_chaser, idealist_thinker)
  const insT = db.prepare(`
    INSERT OR IGNORE INTO chat_threads (
      id, kind, title, description, persona_id, member_ids_json, avatar_gradient, initials,
      pinned, unread_count, last_message_at, created_at
    ) VALUES (?, 'direct', ?, ?, ?, ?, ?, ?, 0, 0, ?, ?)
  `);
  for (const p of DEFAULT_PERSONAS) {
    insT.run(`thread_${p.id}`, p.display_name, p.bio, p.id, JSON.stringify([p.id]), p.avatar_gradient, p.initials, now - 14 * hr, now - 48 * hr);
  }

  // Update main group description so it reflects all life topics
  db.prepare(`UPDATE chat_threads SET description = ? WHERE id = 'thread_council'`).run(
    'Obrolan santai — hidup, kerja, relasi, tech, kebiasaan, keuangan, & olahraga.'
  );

  // Two new rich topic-specific group chats
  const insGrp = db.prepare(`
    INSERT OR IGNORE INTO chat_threads (
      id, kind, title, description, persona_id, member_ids_json, avatar_gradient, initials,
      pinned, unread_count, last_message_at, created_at
    ) VALUES (?, 'group', ?, ?, NULL, ?, ?, ?, 0, 1, ?, ?)
  `);
  insGrp.run(
    'thread_life_circle', 'Obrolan Hidup & Relasi',
    'Keluarga, pasangan, batas diri, quarter-life crisis, dan makna hidup.',
    JSON.stringify(['idealist_thinker', 'people_pleaser', 'stoic', 'wise_elder', 'empath', 'psych_nerd', 'blunt', 'overthinker']),
    'from-emerald-700 via-teal-900 to-zinc-950', 'HR', now - 22 * min, now - 28 * hr
  );
  insGrp.run(
    'thread_tech_hustle', 'Meja Karier, Tech & Tren',
    'AI, gadget, belajar, kerjaan, belanja konsumtif, dan FOMO tren baru.',
    JSON.stringify(['trend_chaser', 'fomo_gambler', 'cold_strategist', 'lazy_genius', 'over_hustler', 'perfectionist', 'chill_comedian', 'rookie_honest']),
    'from-sky-700 via-indigo-900 to-zinc-950', 'KT', now - 31 * min, now - 26 * hr
  );

  const insMsg = db.prepare(`
    INSERT OR IGNORE INTO chat_messages (
      id, thread_id, sender_type, persona_id, body, media_type, media_url, ref_post_id,
      reply_to_id, reactions_json, psych_tag, tick_status, status, deliver_at, delivered_at, is_seed, created_at
    ) VALUES (?, ?, 'persona', ?, ?, 'text', NULL, NULL, ?, ?, '', 'read', 'delivered', ?, ?, 1, ?)
  `);
  insMsg.run('msg_hr_1', 'thread_life_circle', 'people_pleaser', 'temen ngajak pinjem uang lagi padahal bulan lalu belum balik. aku gak enak nolak takut dibilang pelit sama temen tongkrongan...', null, '[]', now - 58 * min, now - 58 * min, now - 58 * min);
  insMsg.run('msg_hr_2', 'thread_life_circle', 'blunt', 'Kalau pertemanan rusak cuma gara-gara lo bilang enggak sekali, itu bukan teman—itu transaksi sepihak.', 'msg_hr_1', '[]', now - 46 * min, now - 46 * min, now - 46 * min);
  insMsg.run('msg_hr_3', 'thread_life_circle', 'idealist_thinker', 'Nolak dengan sopan bukan berarti jahat, Lan. Yang bikin hubungan rusak diam-diam justru pas kamu bilang iya tapi hatimu kesal terus.', null, '["🙏"]', now - 35 * min, now - 35 * min, now - 35 * min);
  insMsg.run('msg_hr_4', 'thread_life_circle', 'wise_elder', 'Kalau tetap mau bantu, beri nominal yang kamu ikhlas tidak kembali. Kalau tidak ikhlas, cukup doakan dan bilang kondisi lagi ketat.', null, '[]', now - 22 * min, now - 22 * min, now - 22 * min);

  insMsg.run('msg_kt_1', 'thread_tech_hustle', 'trend_chaser', 'guys langganan AI baru lagi rame banget katanya bisa gantiin 5 kerjaan sekaligus. gue udah checkout 3 paket sekaligus biar gak ketinggalan wkwk', null, '[]', now - 64 * min, now - 64 * min, now - 64 * min);
  insMsg.run('msg_kt_2', 'thread_tech_hustle', 'cold_strategist', 'Berapa jam waktu kerja yang beneran kepotong minggu ini? Kalau cuma nambah dashboard doang, itu biaya hobi, bukan investasi produktivitas.', 'msg_kt_1', '[]', now - 52 * min, now - 52 * min, now - 52 * min);
  insMsg.run('msg_kt_3', 'thread_tech_hustle', 'lazy_genius', 'gue pakai 1 tool gratisan aja cukup. biasanya yang paling sibuk koleksi tools justru paling jarang beresin kerjaan inti.', null, '["😂"]', now - 40 * min, now - 40 * min, now - 40 * min);
  insMsg.run('msg_kt_4', 'thread_tech_hustle', 'chill_comedian', 'minimal tab browsernya udah kelihatan kayak kantor Silicon Valley sih Ben', null, '[]', now - 31 * min, now - 31 * min, now - 31 * min);

  // Additional stories reflecting non-finance life topics
  const insStory = db.prepare(`
    INSERT OR IGNORE INTO stories (
      id, author_type, author_persona_id, media_type, media_url, text, bg_gradient,
      views_count, seen_by_user, expires_at, created_at
    ) VALUES (?, 'persona', ?, 'text', NULL, ?, ?, ?, 0, ?, ?)
  `);
  insStory.run('seed_st_maya', 'idealist_thinker', 'Gak semua undangan wajib diiyakan.\nGak semua tren wajib dikejar.', 'from-emerald-950 via-zinc-950 to-black', 39, now + 22 * hr, now - 70 * min);
  insStory.run('seed_st_beno', 'trend_chaser', 'Nemu app produktivitas baru lagi! Kali ini kayaknya beneran bakal konsisten...', 'from-sky-950 via-indigo-950 to-black', 44, now + 20 * hr, now - 45 * min);

  // 8 rich multi-domain posts & autonomous multi-perspective debates
  const insPost = db.prepare(`
    INSERT OR IGNORE INTO posts (
      id, app, author_type, author_persona_id, media_type, media_urls_json, aspect_ratio, bg_gradient,
      title, caption, hashtags_json, music_title, domain, psych_patterns_json, ego_heat,
      likes_count, user_liked, saved, reposts_count, user_reposted, shares_count,
      views_count, target_views, mcp_status, is_seed, created_at
    ) VALUES (?, ?, 'persona', ?, 'text', '[]', 'auto', ?, ?, ?, ?, 'Suara asli', ?, ?, ?, ?, 0, 0, ?, 0, ?, ?, ?, 'seeded', 1, ?)
  `);
  const insC = db.prepare(`
    INSERT OR IGNORE INTO comments (
      id, post_id, parent_id, author_type, persona_id, body, sentiment, psych_tag,
      likes_count, user_liked, status, deliver_at, delivered_at, is_seed, created_at
    ) VALUES (?, ?, ?, 'persona', ?, ?, ?, '', ?, 0, 'delivered', ?, ?, 1, ?)
  `);

  // 1. Tech & AI (TikToxin)
  insPost.run(
    'seed_tt_tech', 'tiktoxin', 'trend_chaser', 'from-sky-950 via-slate-950 to-black',
    'Takut ketinggalan zaman AI',
    'Liat orang-orang udah pada pamer workflow AI canggih banget. Akhirnya tadi malem checkout 4 langganan sekaligus sama upgrade mouse mahal biar makin niat belajar. Padahal yang lama aja belum tuntas.',
    JSON.stringify(['ai', 'teknologi', 'fomo', 'produktivitas']), 'tech_ai', JSON.stringify(['fomo_chasing', 'comparison_envy']), 71,
    9, 1, 2, 132, 150, now - 85 * min
  );
  insC.run('seed_tt_tech_c1', 'seed_tt_tech', null, 'cold_strategist', 'Ubah urutan: selesaikan 1 proyek kecil dulu baru beli alat yang terasa kurang. Beli alat duluan sering cuma menenangkan rasa cemas sementara.', 'grounded', 14, now - 78 * min, now - 78 * min, now - 78 * min);
  insC.run('seed_tt_tech_c2', 'seed_tt_tech', null, 'fomo_gambler', 'relate banget bro gue juga takut banget ketinggalan gelombang AI tahun ini...', 'melancholic', 5, now - 72 * min, now - 72 * min, now - 72 * min);
  insC.run('seed_tt_tech_c3', 'seed_tt_tech', 'seed_tt_tech_c2', 'wise_elder', 'Teknologi selalu berganti tiap musim. Kemampuan berpikir jernih dan menyelesaikan satu hal sampai tuntas tidak pernah basi.', 'wise', 18, now - 63 * min, now - 63 * min, now - 63 * min);
  insC.run('seed_tt_tech_c4', 'seed_tt_tech', null, 'chill_comedian', 'minimal kartunya dulu yang otomatis kerja ya Ben, tiap tanggal gajian kepotong', 'sarcastic', 21, now - 51 * min, now - 51 * min, now - 51 * min);

  // 2. Lifestyle & Spending (Miragram)
  insPost.run(
    'seed_ig_lifestyle', 'miragram', 'subtle_flexer', 'from-amber-950 via-stone-950 to-black',
    'Self-reward tipis akhir bulan',
    'Capek kerja sebulan penuh ya wajar dong healing ke resort & checkout sepatu baru. Hidup cuma sekali, yang penting hati senang dulu—urusan tabungan diatur bulan depan aja.',
    JSON.stringify(['selfreward', 'gayahidup', 'healing']), 'lifestyle_spending', JSON.stringify(['humblebrag', 'self_justification', 'fomo_chasing']), 77,
    8, 0, 2, 118, 134, now - 5.5 * hr
  );
  insC.run('seed_ig_life_c1', 'seed_ig_lifestyle', null, 'skeptic', '"Hidup cuma sekali" sering dipake buat menutupi capek yang sebenernya butuh tidur cukup dan batas kerja, bukan cicilan baru.', 'sarcastic', 16, now - 310 * min, now - 310 * min, now - 310 * min);
  insC.run('seed_ig_life_c2', 'seed_ig_lifestyle', null, 'advisor', 'Self-reward itu sehat selama masuk pos anggaran yang sudah disiapkan. Kalau pakai uang masa depan, biasanya pulangnya malah makin stres.', 'advice', 11, now - 280 * min, now - 280 * min, now - 280 * min);
  insC.run('seed_ig_life_c3', 'seed_ig_lifestyle', null, 'empath', 'Semoga habis liburan beneran lega ya, bukan cuma enak buat difoto sebentar.', 'melancholic', 9, now - 250 * min, now - 250 * min, now - 250 * min);

  // 3. Learning & Growth (TikToxin)
  insPost.run(
    'seed_tt_learning', 'tiktoxin', 'rookie_honest', 'from-emerald-950 via-zinc-950 to-black',
    'Beli 9 kelas tapi numpuk',
    'Jujur baru sadar tahun ini udah beli 9 kelas online sama belasan buku pengembangan diri, tapi yang kelar cuma 1. Kok rasanya lebih enak beli ilmunya daripada beneran ngerjain latihannya ya?',
    JSON.stringify(['belajar', 'buku', 'refleksi', 'kebiasaan']), 'learning_growth', JSON.stringify(['genuine_reflection', 'vulnerability']), 32,
    17, 3, 4, 210, 230, now - 3.2 * hr
  );
  insC.run('seed_tt_learn_c1', 'seed_tt_learning', null, 'psych_nerd', 'Otak ngasih dopamin instan pas checkout buku/kelas karena merasa sudah "jadi versi lebih baik", padahal belum praktik satu halaman pun.', 'advice', 23, now - 175 * min, now - 175 * min, now - 175 * min);
  insC.run('seed_tt_learn_c2', 'seed_tt_learning', null, 'lazy_mager', 'akhirnya ada temennya wkwk rak bukuku cuma buat dekorasi zoom', 'neutral', 12, now - 160 * min, now - 160 * min, now - 160 * min);
  insC.run('seed_tt_learn_c3', 'seed_tt_learning', null, 'supporter', 'Langkah pertamanya udah keren karena sadar, Tar. Pilih 1 buku yang paling dekat sama kebutuhan minggu ini, baca 10 menit aja.', 'warm', 10, now - 140 * min, now - 140 * min, now - 140 * min);

  // 4. Relationship & Boundaries (Miragram)
  insPost.run(
    'seed_ig_relasi', 'miragram', 'people_pleaser', 'from-rose-950 via-purple-950 to-black',
    'Capek bilang iya terus',
    'Tadi malem nangis sendiri gara-gara selalu bilang "gapapa" padahal sebenernya kewalahan bantu semua orang. Kenapa sih aku takut banget dianggap jahat kalau sekali-kali milih diri sendiri?',
    JSON.stringify(['relasi', 'batasdiri', 'emosi']), 'relationship', JSON.stringify(['people_pleasing', 'vulnerability']), 36,
    13, 2, 1, 140, 158, now - 6.5 * hr
  );
  insC.run('seed_ig_rel_c1', 'seed_ig_relasi', null, 'idealist_thinker', 'Keberanian mengecewakan orang lain secara sehat itu harga tiket supaya kamu tetap jujur pada hidupmu sendiri.', 'wise', 20, now - 365 * min, now - 365 * min, now - 365 * min);
  insC.run('seed_ig_rel_c2', 'seed_ig_relasi', null, 'quiet_reader', 'yang tulus sayang sama kamu biasanya gak minta kamu mengorbankan kewarasan sendiri', 'wise', 17, now - 330 * min, now - 330 * min, now - 330 * min);
  insC.run('seed_ig_rel_c3', 'seed_ig_relasi', null, 'realist', 'coba latihan nolak hal kecil dulu minggu ini, biasanya orang lain gak sedrama yang ada di kepala kita kok.', 'grounded', 8, now - 300 * min, now - 300 * min, now - 300 * min);

  // 5. Health & Habits (TikToxin)
  insPost.run(
    'seed_tt_health', 'tiktoxin', 'over_hustler', 'from-red-950 via-stone-950 to-black',
    'Tidur 4 jam tetap gas',
    'Orang sukses itu gak banyak tidur. Gue buktiin minggu ini tidur jam 2 bangun jam 6 sambil minum kopi 4 gelas, tetap bisa kejar target kerja dan latihan.',
    JSON.stringify(['tidur', 'hustle', 'kesehatan', 'kebiasaan']), 'health_habits', JSON.stringify(['hubris_overconfidence', 'self_justification']), 81,
    6, 0, 2, 168, 190, now - 4.8 * hr
  );
  insC.run('seed_tt_hlth_c1', 'seed_tt_health', null, 'wise_elder', 'Di umur 20-an badan memang masih mau diutang. Bunganya baru ditagih lumayan mahal pas masuk umur 35–40.', 'wise', 24, now - 260 * min, now - 260 * min, now - 260 * min);
  insC.run('seed_tt_hlth_c2', 'seed_tt_health', null, 'gymbro', 'Kopi bukan pengganti pemulihan, Kev. Otot dan fokus otak justru dibangun pas lo tidur.', 'advice', 13, now - 235 * min, now - 235 * min, now - 235 * min);
  insC.run('seed_tt_hlth_c3', 'seed_tt_health', null, 'blunt', 'Itu bukan produktif, cuma sibuk membakar cadangan tenaga sambil bangga.', 'critical', 15, now - 210 * min, now - 210 * min, now - 210 * min);

  // 6. Career (Miragram)
  insPost.run(
    'seed_ig_career', 'miragram', 'perfectionist', 'from-fuchsia-950 via-zinc-950 to-black',
    'Revisi ke-11 tengah malam',
    'Presentasi besok sebenarnya udah selesai dari jam 5 sore, tapi rasanya kurang sempurna terus. Temen setim udah tidur semua, cuma aku yang masih stres ngubah warna grafik.',
    JSON.stringify(['karier', 'perfeksionis', 'kerjaan']), 'career_achievement', JSON.stringify(['late_night_impulse', 'high_arousal']), 58,
    7, 0, 1, 96, 112, now - 9 * hr
  );
  insC.run('seed_ig_car_c1', 'seed_ig_career', null, 'cold_strategist', 'Dari revisi ke-3 sampai ke-11 biasanya nilai tambahnya di bawah 5%, tapi menguras energi esok hari.', 'grounded', 11, now - 510 * min, now - 510 * min, now - 510 * min);
  insC.run('seed_ig_car_c2', 'seed_ig_career', null, 'overthinker', 'aku juga gini Nisa, takut banget dikira kurang rapi padahal atasan cuma lihat poin utamanya...', 'melancholic', 6, now - 480 * min, now - 480 * min, now - 480 * min);
  insC.run('seed_ig_car_c3', 'seed_ig_career', null, 'lazy_genius', 'udah kirim aja besok pagi. yang tidur cukup biasanya presentasinya jauh lebih jernih daripada yang matanya merah.', 'grounded', 14, now - 450 * min, now - 450 * min, now - 450 * min);

  // 7. Creative & Hobby (TikToxin)
  insPost.run(
    'seed_tt_hobby', 'tiktoxin', 'chaos_pal', 'from-violet-950 via-zinc-950 to-black',
    'Hobi berubah jadi beban',
    'Awalnya suka banget motret jalanan cuma buat senang-senang. Sejak mulai mikirin algoritma dan views sepi, rasanya jadi males pegang kamera lagi.',
    JSON.stringify(['hobi', 'fotografi', 'kreatif', 'validasi']), 'creative_hobby', JSON.stringify(['genuine_reflection', 'vulnerability']), 34,
    12, 2, 1, 124, 140, now - 11 * hr
  );
  insC.run('seed_tt_hob_c1', 'seed_tt_hobby', null, 'stoic', 'Saat hobi dijadikan alat mencari tepuk tangan, kita kehilangan alasan pertama kenapa kita menyukainya.', 'wise', 19, now - 630 * min, now - 630 * min, now - 630 * min);
  insC.run('seed_tt_hob_c2', 'seed_tt_hobby', null, 'chill_comedian', 'coba motret 1 minggu gak usah di-upload dulu, kalau tetap senang berarti hobinya masih hidup wkwk', 'grounded', 15, now - 600 * min, now - 600 * min, now - 600 * min);

  // 8. Life Meaning & Comparison (Miragram)
  insPost.run(
    'seed_ig_meaning', 'miragram', 'idealist_thinker', 'from-teal-950 via-slate-950 to-black',
    'Timeline tiap orang berbeda',
    'Umur 25–30 sering bikin panik karena tiap buka layar isinya orang beli rumah, menikah, atau omset miliaran. Padahal sebagian besar yang tampil tenang itu juga sedang bingung di bab yang berbeda.',
    JSON.stringify(['maknahidup', 'quarterlife', 'tenang', 'bijak']), 'life_meaning', JSON.stringify(['genuine_reflection']), 20,
    22, 5, 6, 240, 265, now - 13 * hr
  );
  insC.run('seed_ig_mn_c1', 'seed_ig_meaning', null, 'overthinker', 'jujur baca ini sedikit melegakan, dari kemarin ngerasa kayak cuma aku doang yang ketinggalan.', 'melancholic', 9, now - 740 * min, now - 740 * min, now - 740 * min);
  insC.run('seed_ig_mn_c2', 'seed_ig_meaning', null, 'realist', 'orang yang lagi pusing soal utang atau bingung arah hidup emang jarang upload foto estetik. jadi wajar feed kelihatan penuh pemenang.', 'grounded', 17, now - 700 * min, now - 700 * min, now - 700 * min);
  insC.run('seed_ig_mn_c3', 'seed_ig_meaning', null, 'supporter', 'Pelan-pelan aja, selama tahun ini kamu lebih jujur dan lebih tenang dari tahun lalu, itu sudah maju.', 'warm', 12, now - 660 * min, now - 660 * min, now - 660 * min);
}

export function migrateChatarsis2026V20(db, now = Date.now(), min = 60_000, hr = 3_600_000) {
  const insThread = db.prepare(`
    INSERT OR IGNORE INTO chat_threads (
      id, app, kind, thread_type, title, description, persona_id, member_ids_json,
      avatar_gradient, initials, pinned, archived, unread_count, streak_count, last_message_at, created_at
    ) VALUES (?, 'chatarsis', ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?, 0, ?, ?)
  `);

  // 1) Dopamind AI — neutral assistant thread (empty messages so welcome prompt cards appear!)
  insThread.run(
    'thread_dopamind_ai',
    'direct',
    'ai',
    'Dopamind AI',
    'Asisten informasi netral, rinci, dan objektif.',
    'dopamind_ai',
    JSON.stringify(['dopamind_ai']),
    'from-violet-600 via-fuchsia-600 to-cyan-500',
    'AI',
    0,
    now - 10 * min,
    now - 10 * min
  );

  // 2) Anda Sendiri — private note-to-self thread
  insThread.run(
    'thread_self',
    'direct',
    'self',
    'Anda Sendiri',
    'Kirim pesan, catatan, foto, dan dokumen ke diri sendiri.',
    null,
    '[]',
    'from-zinc-700 via-slate-800 to-black',
    'AK',
    0,
    now - 2 * hr,
    now - 2 * hr
  );

  const insMsg = db.prepare(`
    INSERT OR IGNORE INTO chat_messages (
      id, thread_id, sender_type, persona_id, body, media_type, media_url,
      reactions_json, psych_tag, tick_status, status, deliver_at, delivered_at, is_seed, created_at, meta_json
    ) VALUES (?, ?, ?, NULL, ?, 'text', NULL, '[]', '', 'read', 'delivered', ?, ?, 1, ?, ?)
  `);

  insMsg.run(
    'msg_self_seed_1',
    'thread_self',
    'user',
    'Catatan pribadi tersimpan lokal di sini — bisa kirim foto HD, dokumen, polling, atau jadwal pesan.',
    now - 2 * hr,
    now - 2 * hr,
    now - 2 * hr,
    '{}'
  );

  // 3) Read-only Channels (Pembaruan -> Saluran)
  const channels = [
    {
      id: 'chan_idx_market',
      title: 'IDX & Pasar Global',
      desc: '130 rb pengikut · Ringkasan makro, saham, dan risiko pasar.',
      grad: 'from-blue-700 via-sky-900 to-slate-950',
      initials: 'IX',
      unread: 3,
      posts: [
        {
          id: 'ch_idx_1',
          ts: now - 14 * hr,
          body: 'Ringkasan Pekan Ini: Yield obligasi pemerintah AS bergerak terbatas sementara pelaku pasar menunggu rilis data inflasi inti bulanan dan arah suku bunga acuan.',
          meta: { title: 'Fokus Makro: Inflasi & Suku Bunga', site: 'idx-brief.local', verified: true, followers: '130 rb pengikut' },
        },
        {
          id: 'ch_idx_2',
          ts: now - 6 * hr,
          body: 'Catatan Likuiditas: Pergerakan saham berkapitalisasi besar masih didominasi aliran dana institusional. Perhatikan rasio utang dan arus kas operasi sebelum menambah eksposur.',
          meta: { title: 'Disiplin Arus Kas Emiten', site: 'riset-pasar.local', verified: true, followers: '130 rb pengikut' },
        },
        {
          id: 'ch_idx_3',
          ts: now - 90 * min,
          body: 'Checklist Manajemen Risiko: Tetapkan batas kerugian per transaksi sebelum pasar buka dan hindari menaikkan ukuran lot setelah satu kali hasil positif beruntun.',
          meta: { title: 'Checklist Risiko Harian', site: 'risk-desk.local', verified: true, followers: '130 rb pengikut' },
        },
      ],
    },
    {
      id: 'chan_elektro_lab',
      title: 'Teknik Elektro & Lab Notes',
      desc: '48 rb pengikut · ESP32, PCB layout, sistem kontrol & daya.',
      grad: 'from-cyan-700 via-teal-900 to-slate-950',
      initials: 'EE',
      unread: 2,
      posts: [
        {
          id: 'ch_ee_1',
          ts: now - 20 * hr,
          body: 'Tip PCB Layout: Pisahkan jalur return arus besar (relay/motor) dari ground analog ADC dengan koneksi star-ground agar pembacaan sensor tidak melompat.',
          meta: { title: 'Star-Ground untuk Sensor & Relay', site: 'ee-notes.local', verified: true, followers: '48 rb pengikut' },
        },
        {
          id: 'ch_ee_2',
          ts: now - 8 * hr,
          body: 'ESP32 Power Debug: Reset mendadak saat Wi-Fi aktif paling sering disebabkan drop tegangan di regulator LDO. Cek dengan osiloskop dan tambah kapasitor bulk 470µF.',
          meta: { title: 'Mengatasi Brownout ESP32', site: 'iot-lab.local', verified: true, followers: '48 rb pengikut' },
        },
        {
          id: 'ch_ee_3',
          ts: now - 3 * hr,
          body: 'Proteksi Tegangan Tinggi: Sebelum menyalakan rangkaian inverter atau pengujian arrester, pastikan jalur grounding terverifikasi dan fuse sesuai rating arus beban.',
          meta: { title: 'Prosedur Aman Uji Daya', site: 'hv-lab.local', verified: true, followers: '48 rb pengikut' },
        },
      ],
    },
    {
      id: 'chan_psych_research',
      title: 'Psikologi & Riset Kognitif',
      desc: '82 rb pengikut · Bias kognitif, pengambilan keputusan & kebiasaan.',
      grad: 'from-indigo-700 via-slate-900 to-black',
      initials: 'PK',
      unread: 2,
      posts: [
        {
          id: 'ch_pk_1',
          ts: now - 16 * hr,
          body: 'Overconfidence Bias: Studi behavioral finance mencatat frekuensi transaksi berlebih meningkat tajam tepat setelah rangkaian keuntungan jangka pendek.',
          meta: { title: 'Jebakan Setelah Menang Beruntun', site: 'psych-digest.local', verified: true, followers: '82 rb pengikut' },
        },
        {
          id: 'ch_pk_2',
          ts: now - 7 * hr,
          body: 'Hedonic Adaptation: Lonjakan kepuasan dari pembelian impulsif atau validasi singkat umumnya turun ke baseline dalam hitungan jam sampai beberapa hari.',
          meta: { title: 'Mengapa Dopamin Instan Cepat Habis', site: 'kognitif.local', verified: true, followers: '82 rb pengikut' },
        },
        {
          id: 'ch_pk_3',
          ts: now - 110 * min,
          body: 'Jeda 10 Menit: Memberi jeda singkat sebelum membalas komentar emosional atau membuka posisi baru menurunkan keputusan reaktif secara signifikan.',
          meta: { title: 'Protokol Jeda Reaktif', site: 'mind-notes.local', verified: true, followers: '82 rb pengikut' },
        },
      ],
    },
  ];

  for (const ch of channels) {
    const lastTs = ch.posts[ch.posts.length - 1].ts;
    insThread.run(ch.id, 'group', 'channel', ch.title, ch.desc, null, '[]', ch.grad, ch.initials, ch.unread, lastTs, lastTs - 2 * hr);
    for (const p of ch.posts) {
      insMsg.run(p.id, ch.id, 'system', p.body, p.ts, p.ts, p.ts, JSON.stringify(p.meta));
    }
  }

  // 4) Call Logs seed (6 realistic entries)
  const insCall = db.prepare(`
    INSERT OR IGNORE INTO call_logs (
      id, thread_id, persona_id, display_name, initials, avatar_gradient,
      call_type, direction, status, duration_sec, scheduled_at, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?)
  `);
  const calls = [
    ['call_seed_1', 'thread_advisor', 'advisor', 'Hendra Gunawan', 'HG', 'from-amber-700 via-orange-950 to-zinc-950', 'voice', 'incoming', 'missed', 0, now - 45 * min],
    ['call_seed_2', 'thread_stoic', 'stoic', 'Raka Pratama', 'RP', 'from-slate-600 via-blue-900 to-slate-950', 'video', 'outgoing', 'answered', 412, now - 4 * hr],
    ['call_seed_3', 'thread_skeptic', 'skeptic', 'Nadia Kusuma', 'NK', 'from-rose-600 via-fuchsia-900 to-zinc-950', 'voice', 'outgoing', 'answered', 185, now - 12 * hr],
    ['call_seed_4', 'thread_elektro_senior', 'elektro_senior', 'Farhan Hidayat', 'FH', 'from-sky-700 via-slate-900 to-black', 'video', 'incoming', 'answered', 920, now - 26 * hr],
    ['call_seed_5', 'thread_swim_coach', 'swim_coach', 'Bayu Pratama', 'BP', 'from-cyan-700 via-blue-950 to-black', 'voice', 'incoming', 'missed', 0, now - 38 * hr],
    ['call_seed_6', 'thread_council', null, 'Grup Nongkrong Malam', 'GN', 'from-emerald-700 via-teal-900 to-zinc-950', 'video', 'outgoing', 'answered', 1260, now - 56 * hr],
  ];
  for (const c of calls) {
    insCall.run(...c);
  }
}
