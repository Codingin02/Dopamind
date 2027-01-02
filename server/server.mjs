import express from 'express';
import cors from 'cors';
import multer from 'multer';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getDb, getSetting, setSetting, seedSampleWorld, seedAutonomousDebates, seedMultiDomainWorld, upgradeSeedStoriesAndMusic, seedAuthenticSocialPosts, seedPerAppThreadsAndReposts, upgradeMetricsDiversityAndTrimDms, seedStreaksAnd2026Parity, migratePerAppStoriesAndStrictStreaks, seedExpandedCommunity, seedRealSocialEmbeds, syncDownloadedLibraryToDb, DATA_DIR, UPLOADS_DIR, PROJECT_ROOT, uid } from './db/db.mjs';
import { analyzePsychology, computeStaggeredDelaySeconds, computeUserEvaluation, domainLabel, patternLabel } from './ai/psych.mjs';
import { detectLocalOmniRoute, generateNeutralWritingHelp, getActiveAiEngine, hasLocalOmniRouteAuth, isBridgeEnabled, launchLocalOmniRoute, OMNIROUTE_DEFAULT_BASE, OMNIROUTE_DEFAULT_MODEL, runOptionalBridge, testBridgeConnection, transcribeViaBridge } from './ai/llm_bridge.mjs';
import { isValidTikTokId, streamTikTokVideo } from './media/tiktok_stream.mjs';
import { runInteractiveFallbackTick, answerTakoQuestion } from './ai/interactive_ai.mjs';
import { gatherLiveResearch, searchMusicNoLogin } from './ai/research_tools.mjs';
import { evaluateAndBumpStreak, expireStaleStreaks, getDailyBubbleStats } from './db/streak_utils.mjs';
import { getTrainingManualSummary } from './ai/agent_training.mjs';
import { DEFAULT_PERSONAS, DEFAULT_USER_PROFILE } from './db/personas.mjs';

const _threadBridgeTimers = new Map();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.join(PROJECT_ROOT, 'dist');
const PUBLIC_SEED_DIR = path.join(PROJECT_ROOT, 'public', 'seed');
const PORT = Number(process.env.PORT || 3740);
const HOST = process.env.HOST || '0.0.0.0';
const ALLOWED_CHAT_THEMES = ['default', 'midnight', 'forest', 'slate', 'warm'];

function getLanAddresses() {
  const ifaces = os.networkInterfaces();
  const candidates = [];
  for (const [name, list] of Object.entries(ifaces)) {
    for (const info of list || []) {
      if (info.family !== 'IPv4' || info.internal) continue;
      const ip = info.address;
      if (ip.startsWith('169.254.') || ip.startsWith('192.168.56.')) continue; // skip link-local & VirtualBox host-only
      if (/vethernet|wsl|docker|virtualbox|hyper-v/i.test(name)) continue;
      candidates.push({ name, ip, url: `http://${ip}:${PORT}` });
    }
  }
  candidates.sort((a, b) => {
    const score = (x) => (x.ip.startsWith('192.168.') ? 3 : x.ip.startsWith('10.') ? 2 : 1);
    return score(b) - score(a);
  });
  return candidates;
}

const _stickerCache = new Map();
const GIPHY_PUBLIC_KEY = process.env.GIPHY_API_KEY || 'GlVGYHkr3WSBnllca54iNt0yFbjz7L65';

function bumpThreadActivityAndStreak(db, thread, now) {
  return evaluateAndBumpStreak(db, thread.id, now, broadcast).streak_count;
}

const ALLOWED_MEDIA_EXTS = new Set([
  '.jpg', '.jpeg', '.png', '.webp', '.gif',
  '.mp4', '.webm', '.mov', '.m4v',
  '.mp3', '.wav', '.m4a', '.ogg', '.opus',
  '.md', '.txt',
]);

const MIME_MAP = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime',
  '.m4v': 'video/x-m4v',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.m4a': 'audio/mp4',
  '.ogg': 'audio/ogg',
  '.opus': 'audio/ogg',
  '.md': 'text/markdown; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
};

const app = express();
function isAllowedLocalOrigin(origin) {
  if (!origin) return true;
  let u;
  try { u = new URL(origin); } catch { return false; }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return false;
  const h = u.hostname.toLowerCase();
  if (h === 'localhost' || h === '127.0.0.1' || h === '::1' || h === '[::1]') return true;
  const parts = h.split('.');
  if (parts.length !== 4) return false;
  const nums = parts.map((p) => Number(p));
  if (nums.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return false;
  return nums[0] === 10 || (nums[0] === 192 && nums[1] === 168) || (nums[0] === 172 && nums[1] >= 16 && nums[1] <= 31);
}

function requireLoopback(req, res, next) {
  const addr = String(req.socket?.remoteAddress || '');
  if (addr === '127.0.0.1' || addr === '::1' || addr === '::ffff:127.0.0.1') {
    return next();
  }
  return res.status(403).json({ error: 'Akses ditolak: hanya boleh dijalankan langsung dari laptop host.' });
}

app.use(
  cors({
    origin: (origin, cb) => cb(null, isAllowedLocalOrigin(origin)),
  })
);
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Permissions-Policy', 'geolocation=(), camera=(), usb=()');
  next();
});
app.use(express.json({ limit: '4mb' }));

// SSE subscribers
const sseClients = new Set();

function broadcast(event) {
  const payload = `data: ${JSON.stringify({ ...event, ts: Date.now() })}\n\n`;
  for (const res of sseClients) {
    try {
      res.write(payload);
    } catch {
      sseClients.delete(res);
    }
  }
}

// Multer disk storage with strict extension allowlist & random filename
const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOADS_DIR),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const safeExt = ALLOWED_MEDIA_EXTS.has(ext) ? ext : '.bin';
    cb(null, `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}${safeExt}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 120 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (!ALLOWED_MEDIA_EXTS.has(ext)) {
      return cb(new Error(`Tipe file ${ext || 'tidak dikenal'} tidak didukung.`));
    }
    cb(null, true);
  },
});

function inferMediaType(filename = '') {
  const ext = path.extname(filename).toLowerCase();
  if (['.mp4', '.webm', '.mov', '.m4v'].includes(ext)) return 'video';
  if (['.mp3', '.wav', '.m4a', '.ogg', '.opus'].includes(ext)) return 'audio';
  return 'image';
}

function safeParseJson(str, fallback) {
  if (!str) return fallback;
  try {
    return JSON.parse(str);
  } catch {
    return fallback;
  }
}

function streamFileWithRange(req, res, filePath) {
  if (!fs.existsSync(filePath)) return res.status(404).end('Not found');
  const stat = fs.statSync(filePath);
  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_MAP[ext] || 'application/octet-stream';
  const range = req.headers.range;

  if (range) {
    const match = /bytes=(\d*)-(\d*)/.exec(range);
    if (!match) return res.status(416).end();
    const start = match[1] ? Number.parseInt(match[1], 10) : 0;
    const end = match[2] ? Math.min(Number.parseInt(match[2], 10), stat.size - 1) : stat.size - 1;
    if (Number.isNaN(start) || Number.isNaN(end) || start > end || start >= stat.size) {
      res.setHeader('Content-Range', `bytes */${stat.size}`);
      return res.status(416).end();
    }
    res.writeHead(206, {
      'Content-Range': `bytes ${start}-${end}/${stat.size}`,
      'Accept-Ranges': 'bytes',
      'Content-Length': end - start + 1,
      'Content-Type': contentType,
      'Cache-Control': 'private, max-age=3600',
    });
    fs.createReadStream(filePath, { start, end }).pipe(res);
  } else {
    res.writeHead(200, {
      'Content-Length': stat.size,
      'Accept-Ranges': 'bytes',
      'Content-Type': contentType,
      'Cache-Control': 'private, max-age=3600',
    });
    fs.createReadStream(filePath).pipe(res);
  }
}

// Media endpoints (strict basename guard against path traversal)
app.get('/media/:filename', (req, res) => {
  const clean = path.basename(req.params.filename);
  const full = path.join(UPLOADS_DIR, clean);
  if (!full.startsWith(UPLOADS_DIR)) return res.status(403).end();
  streamFileWithRange(req, res, full);
});

app.get('/seed/audio/:filename', (req, res) => {
  const clean = path.basename(req.params.filename);
  const audioDir = path.join(PUBLIC_SEED_DIR, 'audio');
  const full = path.join(audioDir, clean);
  if (!full.startsWith(audioDir)) return res.status(403).end();
  streamFileWithRange(req, res, full);
});

app.get('/seed/:filename', (req, res) => {
  const clean = path.basename(req.params.filename);
  const full = path.join(PUBLIC_SEED_DIR, clean);
  if (!full.startsWith(PUBLIC_SEED_DIR)) return res.status(403).end();
  streamFileWithRange(req, res, full);
});

const LIBRARY_ROOT = path.join(DATA_DIR, 'library');
const LIBRARY_ALLOWED_APPS = new Set(['tiktoxin', 'miragram', 'chatarsis', 'audio']);
const MAX_APP_LIBRARY_BYTES = 3 * 1024 * 1024 * 1024;

function folderSize(dirPath) {
  if (!fs.existsSync(dirPath)) return { bytes: 0, files: 0 };
  let bytes = 0;
  let files = 0;
  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    const full = path.join(dirPath, entry.name);
    if (entry.isFile() && !entry.name.startsWith('_raw_')) {
      bytes += fs.statSync(full).size;
      files++;
    }
  }
  return { bytes, files };
}

app.get('/library/:app/:filename', (req, res) => {
  const appKey = String(req.params.app || '').toLowerCase();
  if (!LIBRARY_ALLOWED_APPS.has(appKey)) return res.status(403).end();
  const clean = path.basename(req.params.filename);
  const dir = path.join(LIBRARY_ROOT, appKey);
  const full = path.join(dir, clean);
  if (!full.startsWith(dir)) return res.status(403).end();
  streamFileWithRange(req, res, full);
});

app.get('/api/library/stats', (_req, res) => {
  const tt = folderSize(path.join(LIBRARY_ROOT, 'tiktoxin'));
  const ig = folderSize(path.join(LIBRARY_ROOT, 'miragram'));
  const wa = folderSize(path.join(LIBRARY_ROOT, 'chatarsis'));
  const au = folderSize(path.join(LIBRARY_ROOT, 'audio'));
  let audioTracks = [];
  const manifestPath = path.join(LIBRARY_ROOT, 'manifest.json');
  if (fs.existsSync(manifestPath)) {
    try {
      const m = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
      audioTracks = (m.audio_tracks || []).map((t) => ({
        id: t.id,
        title: t.title,
        artist: t.artist,
        mood: t.mood,
        url: t.url,
      }));
    } catch {}
  }
  res.json({
    cap_per_app_bytes: MAX_APP_LIBRARY_BYTES,
    cap_total_bytes: MAX_APP_LIBRARY_BYTES * 3,
    total_bytes: tt.bytes + ig.bytes + wa.bytes + au.bytes,
    apps: {
      tiktoxin: { ...tt, cap_bytes: MAX_APP_LIBRARY_BYTES },
      miragram: { ...ig, cap_bytes: MAX_APP_LIBRARY_BYTES },
      chatarsis: { ...wa, cap_bytes: MAX_APP_LIBRARY_BYTES },
      audio: au,
    },
    audio_tracks: audioTracks,
  });
});

app.post('/api/library/sync', (_req, res) => {
  const db = getDb();
  const synced = syncDownloadedLibraryToDb(db);
  broadcast({ type: 'full_refresh' });
  res.json({ ok: true, synced });
});

const EMBED_ALLOWED_HOSTS = new Set([
  'tiktok.com', 'www.tiktok.com', 'm.tiktok.com', 'vm.tiktok.com', 'vt.tiktok.com',
  'instagram.com', 'www.instagram.com',
]);

function parseEmbedServer(rawUrl) {
  let u;
  try { u = new URL(String(rawUrl || '').trim()); } catch { return null; }
  if (!/^https?:$/i.test(u.protocol)) return null;
  const host = u.hostname.replace(/^www\./i, '').replace(/^m\./i, '').toLowerCase();
  if (host === 'tiktok.com') {
    const m = u.pathname.match(/\/video\/(\d+)/) || u.pathname.match(/\/player\/v1\/(\d+)/) || u.pathname.match(/\/embed\/v2\/(\d+)/);
    if (m?.[1]) {
      return {
        provider: 'tiktok',
        id: m[1],
        embed_url: `https://www.tiktok.com/player/v1/${m[1]}?embed_from=oembed&music_info=1&description=1&rel=0`,
        canonical_url: u.toString(),
      };
    }
  }
  if (host === 'instagram.com') {
    const m = u.pathname.match(/^\/(reel|reels|p|tv)\/([A-Za-z0-9_-]+)/);
    if (m?.[2]) {
      const kind = m[1] === 'p' ? 'p' : 'reel';
      return {
        provider: 'instagram',
        id: m[2],
        embed_url: `https://www.instagram.com/${kind}/${m[2]}/embed`,
        canonical_url: `https://www.instagram.com/${kind}/${m[2]}/`,
      };
    }
  }
  return null;
}

// Official TikTok / Instagram link resolver (strict allowlist; never fetches arbitrary URLs)
app.post('/api/embed/resolve', async (req, res) => {
  const rawUrl = String(req.body?.url || '').trim();
  let u;
  try { u = new URL(rawUrl); } catch { return res.status(400).json({ error: 'Format link tidak valid.' }); }
  if (!/^https?:$/i.test(u.protocol) || !EMBED_ALLOWED_HOSTS.has(u.hostname.toLowerCase())) {
    return res.status(400).json({ error: 'Hanya mendukung link TikTok (tiktok.com / vt.tiktok.com) dan Instagram (instagram.com).' });
  }

  let resolvedUrl = u.toString();
  if (u.hostname.toLowerCase() === 'vt.tiktok.com' || u.hostname.toLowerCase() === 'vm.tiktok.com') {
    try {
      const head = await fetch(resolvedUrl, { method: 'GET', redirect: 'manual', signal: AbortSignal.timeout(5000) });
      const loc = head.headers.get('location');
      if (loc) {
        const nextUrl = new URL(loc, resolvedUrl);
        if (EMBED_ALLOWED_HOSTS.has(nextUrl.hostname.toLowerCase())) resolvedUrl = nextUrl.toString();
      }
    } catch {}
  }

  const parsed = parseEmbedServer(resolvedUrl);
  if (!parsed) {
    return res.status(400).json({ error: 'Link video/reel TikTok atau Instagram tidak dikenali. Pastikan link mengarah ke satu video/postingan.' });
  }

  let title = '';
  let author_name = '';
  if (parsed.provider === 'tiktok') {
    try {
      const oe = await fetch(`https://www.tiktok.com/oembed?url=${encodeURIComponent(parsed.canonical_url)}`, {
        signal: AbortSignal.timeout(5000),
      });
      if (oe.ok) {
        const info = await oe.json();
        title = String(info.title || '').slice(0, 140);
        author_name = String(info.author_name || '').slice(0, 60);
      }
    } catch {}
  }

  res.json({ ok: true, ...parsed, title, author_name });
});

const libraryStorage = multer.diskStorage({
  destination: (req, _file, cb) => {
    const appKey = ['tiktoxin', 'miragram', 'chatarsis', 'audio'].includes(String(req.body?.app || req.query?.app || '').toLowerCase())
      ? String(req.body?.app || req.query?.app).toLowerCase()
      : 'tiktoxin';
    const dest = path.join(LIBRARY_ROOT, appKey);
    fs.mkdirSync(dest, { recursive: true });
    cb(null, dest);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const safeExt = ALLOWED_MEDIA_EXTS.has(ext) ? ext : '.mp4';
    const base = path.basename(file.originalname || 'clip', ext).replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 36);
    cb(null, `${base}_${Date.now().toString(36)}${safeExt}`);
  },
});
const libraryUpload = multer({
  storage: libraryStorage,
  limits: { fileSize: 250 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (!ALLOWED_MEDIA_EXTS.has(ext)) return cb(new Error(`Tipe file ${ext || 'tidak dikenal'} tidak didukung.`));
    cb(null, true);
  },
});

app.post('/api/library/upload-backup', libraryUpload.single('file'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'File video/foto tidak ditemukan.' });
  const appKey = ['tiktoxin', 'miragram', 'chatarsis'].includes(String(req.body?.app || req.query?.app || '').toLowerCase())
    ? String(req.body?.app || req.query?.app).toLowerCase()
    : 'tiktoxin';
  const db = getDb();
  const manifestPath = path.join(LIBRARY_ROOT, 'manifest.json');
  let manifest = { updated_at: new Date().toISOString(), items: [], audio_tracks: [] };
  if (fs.existsSync(manifestPath)) {
    try { manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')); } catch {}
  }
  const f = req.file.filename;
  const ext = path.extname(f).toLowerCase();
  const isImg = ['.jpg', '.jpeg', '.png', '.webp'].includes(ext);
  const title = String(req.body?.title || path.basename(req.file.originalname || f, ext).replace(/[-_]+/g, ' ')).trim().slice(0, 80);
  const caption = String(req.body?.caption || title).trim();
  const domain = String(req.body?.domain || 'daily_life').trim();
  manifest.items = manifest.items || [];
  manifest.items.push({
    id: `local_${appKey.slice(0, 2)}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    app: appKey,
    source_id: f,
    bucket: 'local',
    domain,
    persona_id: 'realist',
    filename: f,
    media_type: isImg ? 'image' : 'video',
    url: `/library/${appKey}/${f}`,
    title,
    caption,
    hashtags: ['lokal', 'cadangan'],
    music_title: isImg ? '' : 'Suara asli',
    music_url: null,
    aspect_ratio: 'auto',
    bytes: req.file.size,
  });
  fs.mkdirSync(LIBRARY_ROOT, { recursive: true });
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
  const synced = syncDownloadedLibraryToDb(db);
  broadcast({ type: 'full_refresh' });
  res.status(201).json({ ok: true, filename: f, url: `/library/${appKey}/${f}`, synced });
});

app.post('/api/library/import-local', requireLoopback, (_req, res) => {
  const db = getDb();
  const manifestPath = path.join(LIBRARY_ROOT, 'manifest.json');
  let manifest = { updated_at: new Date().toISOString(), items: [], audio_tracks: [] };
  if (fs.existsSync(manifestPath)) {
    try { manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')); } catch {}
  }
  const known = new Set((manifest.items || []).map((i) => `${i.app}/${i.filename}`));
  const knownAudio = new Set((manifest.audio_tracks || []).map((a) => a.url));
  let added = 0;
  const audioDir = path.join(LIBRARY_ROOT, 'audio');
  if (fs.existsSync(audioDir)) {
    for (const f of fs.readdirSync(audioDir)) {
      const ext = path.extname(f).toLowerCase();
      if (!['.mp3', '.wav', '.m4a', '.ogg'].includes(ext)) continue;
      const url = `/library/audio/${f}`;
      if (knownAudio.has(url)) continue;
      manifest.audio_tracks = manifest.audio_tracks || [];
      manifest.audio_tracks.push({
        id: `local_au_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        title: path.basename(f, ext).replace(/[-_]+/g, ' '),
        artist: 'Lokal',
        mood: 'File Lokal',
        url,
      });
      knownAudio.add(url);
      added++;
    }
  }
  for (const appKey of ['tiktoxin', 'miragram', 'chatarsis']) {
    const dir = path.join(LIBRARY_ROOT, appKey);
    if (!fs.existsSync(dir)) continue;
    for (const f of fs.readdirSync(dir)) {
      if (f.startsWith('_raw_') || f.endsWith('.part')) continue;
      const ext = path.extname(f).toLowerCase();
      if (!['.mp4', '.webm', '.mov', '.jpg', '.jpeg', '.png', '.webp'].includes(ext)) continue;
      if (known.has(`${appKey}/${f}`)) continue;
      const full = path.join(dir, f);
      const isImg = ['.jpg', '.jpeg', '.png', '.webp'].includes(ext);
      manifest.items.push({
        id: `local_${appKey.slice(0, 2)}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        app: appKey,
        source_id: f,
        bucket: 'local',
        domain: 'daily_life',
        persona_id: 'realist',
        filename: f,
        media_type: isImg ? 'image' : 'video',
        url: `/library/${appKey}/${f}`,
        title: path.basename(f, ext).replace(/[-_]+/g, ' ').slice(0, 60),
        caption: path.basename(f, ext).replace(/[-_]+/g, ' '),
        hashtags: ['lokal'],
        music_title: isImg ? '' : 'Suara asli',
        music_url: null,
        aspect_ratio: 'auto',
        bytes: fs.statSync(full).size,
      });
      known.add(`${appKey}/${f}`);
      added++;
    }
  }
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
  const synced = syncDownloadedLibraryToDb(db);
  broadcast({ type: 'full_refresh' });
  res.json({ ok: true, added, synced });
});

// Quote Reposts (repost with note/words + replies on anyone's repost!)
function enrichRepost(db, row, pMap) {
  const replies = db
    .prepare('SELECT * FROM repost_replies WHERE repost_id = ? ORDER BY created_at ASC')
    .all(row.id)
    .map((rr) => ({ ...rr, persona: rr.author_persona_id ? pMap[rr.author_persona_id] || null : null }));
  const target =
    row.target_type === 'post'
      ? db.prepare('SELECT id, app, title, caption, media_type, media_urls_json FROM posts WHERE id = ?').get(row.target_id)
      : db.prepare('SELECT id, media_type, media_url, text, caption FROM stories WHERE id = ?').get(row.target_id);
  return {
    ...row,
    persona: row.author_persona_id ? pMap[row.author_persona_id] || null : null,
    replies,
    target: target || null,
  };
}

app.get('/api/reposts', (req, res) => {
  const db = getDb();
  const pMap = getPersonaMap(db);
  let sql = 'SELECT * FROM reposts WHERE 1=1';
  const params = [];
  if (req.query.target_type) { sql += ' AND target_type = ?'; params.push(req.query.target_type); }
  if (req.query.target_id) { sql += ' AND target_id = ?'; params.push(req.query.target_id); }
  if (req.query.app && req.query.app !== 'all') { sql += ' AND app = ?'; params.push(req.query.app); }
  sql += ' ORDER BY created_at DESC LIMIT 80';
  const rows = db.prepare(sql).all(...params).map((r) => enrichRepost(db, r, pMap));
  res.json({ reposts: rows });
});

app.post('/api/reposts', (req, res) => {
  const db = getDb();
  const targetType = req.body?.target_type === 'story' ? 'story' : 'post';
  const targetId = String(req.body?.target_id || '').trim();
  const note = String(req.body?.note || '').trim();
  const appKey = ['tiktoxin', 'miragram', 'chatarsis'].includes(req.body?.app) ? req.body.app : 'tiktoxin';
  if (!targetId) return res.status(400).json({ error: 'Target repost wajib diisi.' });
  const now = Date.now();
  const id = uid('rp');
  db.prepare(`
    INSERT INTO reposts (id, target_type, target_id, app, author_type, author_persona_id, note, likes_count, user_liked, created_at)
    VALUES (?, ?, ?, ?, 'user', NULL, ?, 0, 0, ?)
  `).run(id, targetType, targetId, appKey, note, now);

  if (targetType === 'post') {
    db.prepare('UPDATE posts SET reposts_count = reposts_count + 1, user_reposted = 1 WHERE id = ?').run(targetId);
  } else {
    db.prepare('UPDATE stories SET reposts_count = reposts_count + 1, user_reposted = 1 WHERE id = ?').run(targetId);
  }

  const rpQId = uid('mcpq');
  const rpPayload = { repost_id: id, target_type: targetType, target_id: targetId, app: appKey, note };
  db.prepare(`
    INSERT INTO mcp_queue (id, event_type, app, target_id, thread_id, payload_json, status, created_at)
    VALUES (?, 'repost_created', ?, ?, NULL, ?, 'pending', ?)
  `).run(rpQId, appKey, id, JSON.stringify(rpPayload), now);

  if (isBridgeEnabled(db)) {
    runOptionalBridge(db, { id: rpQId, event_type: 'repost_created', app: appKey, target_id: id, created_at: now }, rpPayload, broadcast).catch(() => {});
  }

  broadcast({ type: targetType === 'post' ? 'post_updated' : 'stories_updated', target_id: targetId });
  const pMap = getPersonaMap(db);
  res.status(201).json({ ok: true, repost: enrichRepost(db, db.prepare('SELECT * FROM reposts WHERE id = ?').get(id), pMap) });
});

app.post('/api/reposts/:id/reply', (req, res) => {
  const db = getDb();
  const rp = db.prepare('SELECT * FROM reposts WHERE id = ?').get(req.params.id);
  if (!rp) return res.status(404).json({ error: 'Repost tidak ditemukan' });
  const body = String(req.body?.body || '').trim();
  if (!body) return res.status(400).json({ error: 'Balasan kosong' });
  const now = Date.now();
  const rid = uid('rpr');
  db.prepare(`
    INSERT INTO repost_replies (id, repost_id, author_type, author_persona_id, body, created_at)
    VALUES (?, ?, 'user', NULL, ?, ?)
  `).run(rid, rp.id, body, now);

  const rprQId = uid('mcpq');
  const rprPayload = {
    repost_id: rp.id,
    repost_author_persona_id: rp.author_persona_id,
    repost_note: rp.note,
    target_type: rp.target_type,
    target_id: rp.target_id,
    app: rp.app,
    reply_id: rid,
    user_reply: body,
  };
  db.prepare(`
    INSERT INTO mcp_queue (id, event_type, app, target_id, thread_id, payload_json, status, created_at)
    VALUES (?, 'repost_reply', ?, ?, NULL, ?, 'pending', ?)
  `).run(rprQId, rp.app, rp.id, JSON.stringify(rprPayload), now);

  if (isBridgeEnabled(db)) {
    runOptionalBridge(db, { id: rprQId, event_type: 'repost_reply', app: rp.app, target_id: rp.id, created_at: now }, rprPayload, broadcast).catch(() => {});
  }

  broadcast({ type: 'reposts_updated', repost_id: rp.id });
  const pMap = getPersonaMap(db);
  res.status(201).json({ ok: true, repost: enrichRepost(db, rp, pMap) });
});

app.post('/api/reposts/:id/like', (req, res) => {
  const db = getDb();
  const rp = db.prepare('SELECT * FROM reposts WHERE id = ?').get(req.params.id);
  if (!rp) return res.status(404).json({ error: 'Repost tidak ditemukan' });
  const next = rp.user_liked ? 0 : 1;
  const count = Math.max(0, (rp.likes_count || 0) + (next ? 1 : -1));
  db.prepare('UPDATE reposts SET user_liked = ?, likes_count = ? WHERE id = ?').run(next, count, rp.id);
  broadcast({ type: 'reposts_updated', repost_id: rp.id });
  res.json({ ok: true, user_liked: next, likes_count: count });
});

app.delete('/api/reposts/:id', (req, res) => {
  const db = getDb();
  const rp = db.prepare('SELECT * FROM reposts WHERE id = ?').get(req.params.id);
  if (!rp) return res.status(404).json({ error: 'Repost tidak ditemukan' });
  if (rp.author_type !== 'user') return res.status(403).json({ error: 'Hanya bisa menghapus repost milik sendiri.' });
  db.prepare('DELETE FROM reposts WHERE id = ?').run(rp.id);
  if (rp.target_type === 'post') {
    db.prepare('UPDATE posts SET reposts_count = MAX(0, reposts_count - 1), user_reposted = 0 WHERE id = ?').run(rp.target_id);
  } else {
    db.prepare('UPDATE stories SET reposts_count = MAX(0, reposts_count - 1), user_reposted = 0 WHERE id = ?').run(rp.target_id);
  }
  broadcast({ type: 'reposts_updated', repost_id: rp.id });
  broadcast({ type: rp.target_type === 'post' ? 'post_updated' : 'stories_updated', target_id: rp.target_id });
  res.json({ ok: true });
});

// Helper serializers
function getPersonaMap(db) {
  const rows = db.prepare('SELECT * FROM personas').all();
  return Object.fromEntries(rows.map((p) => [p.id, p]));
}

function enrichPost(db, row, pMap) {
  const comments = db
    .prepare(
      `SELECT * FROM comments
       WHERE post_id = ? AND status = 'delivered'
       ORDER BY created_at ASC`
    )
    .all(row.id)
    .map((c) => ({
      ...c,
      persona: c.persona_id ? pMap[c.persona_id] || null : null,
    }));

  const scheduledComments = db
    .prepare(
      `SELECT COUNT(*) as c, MIN(deliver_at) as next_at
       FROM comments WHERE post_id = ? AND status = 'scheduled'`
    )
    .get(row.id);

  const scheduledReactions = db
    .prepare(
      `SELECT COUNT(*) as c, MIN(deliver_at) as next_at
       FROM reactions WHERE target_type = 'post' AND target_id = ? AND status = 'scheduled'`
    )
    .get(row.id);

  const seenCount = db
    .prepare(
      `SELECT COUNT(*) as c FROM reactions
       WHERE target_type = 'post' AND target_id = ? AND kind = 'seen_ignore' AND status = 'delivered'`
    )
    .get(row.id).c;

  const psychPatterns = safeParseJson(row.psych_patterns_json, []);
  const latestRepost = db
    .prepare(
      `SELECT id, author_type, author_persona_id, note, likes_count, created_at
       FROM reposts WHERE target_type = 'post' AND target_id = ?
       ORDER BY created_at DESC LIMIT 1`
    )
    .get(row.id);
  const repostNotesCount = db
    .prepare(`SELECT COUNT(*) as c FROM reposts WHERE target_type = 'post' AND target_id = ?`)
    .get(row.id).c;

  return {
    ...row,
    media_urls: safeParseJson(row.media_urls_json, []),
    hashtags: safeParseJson(row.hashtags_json, []),
    psych_patterns: psychPatterns,
    psych_pattern_labels: psychPatterns.map(patternLabel),
    domain_label: domainLabel(row.domain),
    author_persona: row.author_persona_id ? pMap[row.author_persona_id] || null : null,
    comments,
    comments_count: comments.length,
    scheduled_count: (scheduledComments?.c || 0) + (scheduledReactions?.c || 0),
    next_delivery_at: [scheduledComments?.next_at, scheduledReactions?.next_at]
      .filter(Boolean)
      .sort((a, b) => a - b)[0] || null,
    seen_ignore_count: seenCount,
    repost_notes_count: repostNotesCount,
    latest_repost: latestRepost
      ? {
          ...latestRepost,
          author_name: latestRepost.author_type === 'user' ? 'Kamu' : pMap[latestRepost.author_persona_id]?.display_name || 'Seseorang',
        }
      : null,
  };
}

function getOverviewState(db) {
  const pendingMcp = db.prepare(`SELECT COUNT(*) as c FROM mcp_queue WHERE status = 'pending'`).get().c;
  const scheduledComments = db.prepare(`SELECT COUNT(*) as c FROM comments WHERE status = 'scheduled'`).get().c;
  const scheduledMessages = db.prepare(`SELECT COUNT(*) as c FROM chat_messages WHERE status = 'scheduled'`).get().c;
  const scheduledReactions = db.prepare(`SELECT COUNT(*) as c FROM reactions WHERE status = 'scheduled'`).get().c;
  const unreadNotifs = db.prepare(`SELECT COUNT(*) as c FROM notifications WHERE read = 0`).get().c;
  const unreadByAppRows = db
    .prepare(`SELECT app, COALESCE(SUM(unread_count), 0) as c FROM chat_threads WHERE archived = 0 GROUP BY app`)
    .all();
  const unreadByApp = { chatarsis: 0, miragram: 0, tiktoxin: 0 };
  for (const r of unreadByAppRows) {
    if (r.app in unreadByApp) unreadByApp[r.app] = r.c;
  }
  const unreadChats = unreadByApp.chatarsis + unreadByApp.miragram + unreadByApp.tiktoxin;
  const maxStreak = db.prepare(`SELECT COALESCE(MAX(streak_count), 0) as ms FROM chat_threads`).get().ms || 0;
  const latestTel = db
    .prepare(`SELECT AVG(ego_heat) as avg_heat FROM (SELECT ego_heat FROM telemetry ORDER BY created_at DESC LIMIT 10)`)
    .get();

  return {
    timing_mode: getSetting(db, 'timing_mode', 'realistic'),
    theme: getSetting(db, 'theme', 'dark'),
    chat_theme: getSetting(db, 'chat_theme', 'default'),
    interactive_fallback: Boolean(getSetting(db, 'interactive_fallback', true)),
    ai_engine: getActiveAiEngine(db),
    custom_agent_rules: (() => {
      const r = getSetting(db, 'custom_agent_rules', []);
      return Array.isArray(r) ? r : [];
    })(),
    spoiler_tags: getSetting(db, 'spoiler_tags', true),
    sound_enabled: getSetting(db, 'sound_enabled', false),
    onboarding_done: Boolean(getSetting(db, 'onboarding_done', false)),
    followed_personas: getSetting(db, 'followed_personas', []),
    user_profile: getSetting(db, 'user_profile', DEFAULT_USER_PROFILE),
    llm_bridge: (() => {
      const cfg = getSetting(db, 'llm_bridge', {
        enabled: true,
        provider: 'omniroute',
        endpoint: OMNIROUTE_DEFAULT_BASE,
        model: OMNIROUTE_DEFAULT_MODEL,
        api_key: '',
      });
      const envAuth = cfg.provider === 'omniroute' && hasLocalOmniRouteAuth();
      return {
        ...cfg,
        api_key: cfg.api_key ? '••••••••' : '',
        has_key: Boolean(cfg.api_key || envAuth),
        using_env_auth: Boolean(!cfg.api_key && envAuth),
      };
    })(),
    last_mcp_heartbeat: getSetting(db, 'last_mcp_heartbeat', null),
    counts: {
      pending_mcp: pendingMcp,
      scheduled_total: scheduledComments + scheduledMessages + scheduledReactions,
      scheduled_comments: scheduledComments,
      scheduled_messages: scheduledMessages,
      scheduled_reactions: scheduledReactions,
      unread_notifications: unreadNotifs,
      unread_chats: unreadChats,
      unread_by_app: unreadByApp,
    },
    avg_ego_heat: Math.round(latestTel?.avg_heat || 0),
    max_streak: maxStreak,
  };
}

// SSE stream
app.get('/api/events', (req, res) => {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  });
  let catchup_delivered = 0;
  try {
    const db = getDb();
    catchup_delivered = runDeliveryTick(db);
    runInteractiveFallbackTick(db, broadcast)
      .then((n) => { if (n > 0) runDeliveryTick(db); })
      .catch(() => {});
  } catch {}
  res.write(`data: ${JSON.stringify({ type: 'connected', catchup_delivered, ts: Date.now() })}\n\n`);
  sseClients.add(res);
  req.on('close', () => sseClients.delete(res));
});

// Internal ping from MCP stdio server when it writes directly to SQLite
app.post('/api/internal/notify', requireLoopback, (req, res) => {
  broadcast(req.body || { type: 'mcp_update' });
  res.json({ ok: true });
});

// Health, network info & bootstrap
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, app: 'dopamind', time: Date.now() });
});

app.get('/api/network-info', (_req, res) => {
  const candidates = getLanAddresses();
  res.json({
    ok: true,
    hostname: os.hostname(),
    port: PORT,
    lan_ip: candidates[0]?.ip || null,
    lan_urls: candidates,
    android_url: candidates[0] ? `${candidates[0].url}/?platform=android` : null,
  });
});

app.get('/api/bootstrap', (_req, res) => {
  const db = getDb();
  try {
    expireStaleStreaks(db);
    runDeliveryTick(db);
    runInteractiveFallbackTick(db, broadcast)
      .then((n) => { if (n > 0) runDeliveryTick(db); })
      .catch(() => {});
  } catch {}
  const personas = db.prepare('SELECT * FROM personas ORDER BY category, display_name').all();
  res.json({
    state: getOverviewState(db),
    personas,
  });
});

// Complete Agent Training & Book Guide manual
app.get('/api/training-guide', (_req, res) => {
  const db = getDb();
  const customRules = getSetting(db, 'custom_agent_rules', []);
  res.json(getTrainingManualSummary(Array.isArray(customRules) ? customRules : []));
});

// Zero-login live research (journals, World Bank macro, news, Wikipedia)
app.get('/api/research', async (req, res) => {
  const q = String(req.query.q || '').trim();
  if (!q) return res.json({ query: '', intent: { wantsResearch: false, wantsMusic: false }, journals: [], macro_data: [], news_and_web: [], music_tracks: [] });
  try {
    const out = await gatherLiveResearch(q);
    res.json({ ok: true, ...out });
  } catch (err) {
    res.status(502).json({ ok: false, error: err?.message || 'Gagal mencari referensi.' });
  }
});

// Zero-login music search (Apple iTunes preview + constructed Spotify search link)
app.get('/api/music/search', async (req, res) => {
  const q = String(req.query.q || '').trim();
  const limit = Math.min(10, Math.max(1, Number(req.query.limit || 4)));
  if (!q) return res.json({ ok: true, tracks: [] });
  try {
    const tracks = await searchMusicNoLogin(q, limit);
    res.json({ ok: true, tracks });
  } catch (err) {
    res.status(502).json({ ok: false, tracks: [], error: err?.message || 'Gagal mencari lagu.' });
  }
});

// Live animated TikTok/GIPHY sticker search (30-min cache, max 18 WebP stickers)
app.get('/api/stickers/search', async (req, res) => {
  const q = String(req.query.q || 'funny').trim().slice(0, 60) || 'funny';
  const cacheKey = q.toLowerCase();
  const hit = _stickerCache.get(cacheKey);
  if (hit && Date.now() - hit.ts < 30 * 60_000) {
    return res.json({ ok: true, stickers: hit.items, cached: true });
  }
  try {
    const url = `https://api.giphy.com/v1/stickers/search?api_key=${encodeURIComponent(GIPHY_PUBLIC_KEY)}&q=${encodeURIComponent(q)}&limit=18&rating=pg-13&lang=id`;
    const r = await fetch(url, { signal: AbortSignal.timeout(5000) });
    if (!r.ok) return res.status(502).json({ ok: false, stickers: [], error: `Sticker API HTTP ${r.status}` });
    const data = await r.json();
    const items = (data?.data || [])
      .filter((s) => s?.id)
      .slice(0, 18)
      .map((s) => ({
        id: `giphy:${s.id}`,
        giphyId: String(s.id),
        label: String(s.title || q).slice(0, 40),
        url: `https://media.giphy.com/media/${s.id}/200w.webp`,
        category: 'online',
      }));
    if (_stickerCache.size > 80) {
      const oldest = _stickerCache.keys().next().value;
      if (oldest) _stickerCache.delete(oldest);
    }
    _stickerCache.set(cacheKey, { ts: Date.now(), items });
    res.json({ ok: true, stickers: items, cached: false });
  } catch (err) {
    res.status(502).json({ ok: false, stickers: [], error: err?.message || 'Gagal mencari stiker.' });
  }
});

// Settings
app.patch('/api/settings', (req, res) => {
  const db = getDb();
  const body = req.body || {};
  if (['realistic', 'fast', 'instant'].includes(body.timing_mode)) {
    setSetting(db, 'timing_mode', body.timing_mode);
  }
  if (['dark', 'light'].includes(body.theme)) {
    setSetting(db, 'theme', body.theme);
  }
  if (ALLOWED_CHAT_THEMES.includes(body.chat_theme)) {
    setSetting(db, 'chat_theme', body.chat_theme);
  }
  if (typeof body.interactive_fallback === 'boolean') {
    setSetting(db, 'interactive_fallback', body.interactive_fallback);
  }
  if (typeof body.spoiler_tags === 'boolean') {
    setSetting(db, 'spoiler_tags', body.spoiler_tags);
  }
  if (typeof body.sound_enabled === 'boolean') {
    setSetting(db, 'sound_enabled', body.sound_enabled);
  }
  if (typeof body.onboarding_done === 'boolean') {
    setSetting(db, 'onboarding_done', body.onboarding_done);
  }
  if (Array.isArray(body.custom_agent_rules)) {
    const cleanedRules = body.custom_agent_rules
      .map((r) => String(r || '').trim().slice(0, 240))
      .filter(Boolean)
      .slice(0, 20);
    setSetting(db, 'custom_agent_rules', cleanedRules);
  }
  if (body.user_profile && typeof body.user_profile === 'object') {
    const cur = getSetting(db, 'user_profile', DEFAULT_USER_PROFILE);
    setSetting(db, 'user_profile', { ...cur, ...body.user_profile });
  }
  if (body.ai_engine === 'omniroute' || body.ai_engine === 'antigravity') {
    setSetting(db, 'ai_engine', body.ai_engine);
    const curBridge = getSetting(db, 'llm_bridge', {
      enabled: true,
      provider: 'omniroute',
      endpoint: OMNIROUTE_DEFAULT_BASE,
      model: OMNIROUTE_DEFAULT_MODEL,
      api_key: '',
    });
    if (body.ai_engine === 'omniroute') {
      setSetting(db, 'llm_bridge', {
        ...curBridge,
        enabled: true,
        provider: curBridge.provider || 'omniroute',
        endpoint: curBridge.endpoint || OMNIROUTE_DEFAULT_BASE,
        model: !curBridge.model || curBridge.model === 'auto' ? OMNIROUTE_DEFAULT_MODEL : curBridge.model,
      });
    } else {
      setSetting(db, 'llm_bridge', {
        ...curBridge,
        enabled: false,
      });
    }
  }
  if (body.llm_bridge && typeof body.llm_bridge === 'object') {
    const cur = getSetting(db, 'llm_bridge', {});
    const next = { ...cur, ...body.llm_bridge };
    if (body.llm_bridge.api_key === '••••••••') next.api_key = cur.api_key || '';
    setSetting(db, 'llm_bridge', next);
    if (typeof body.llm_bridge.enabled === 'boolean' && body.ai_engine === undefined) {
      setSetting(db, 'ai_engine', body.llm_bridge.enabled ? 'omniroute' : 'antigravity');
    }
  }
  const state = getOverviewState(db);
  broadcast({ type: 'state_updated', state });
  res.json({ state });
});

// OmniRoute / LLM Bridge status & launcher (never leaks API keys)
app.get('/api/llm-bridge/status', async (_req, res) => {
  const db = getDb();
  const saved = getSetting(db, 'llm_bridge', { enabled: true, provider: 'omniroute', endpoint: '', model: '' });
  const detected = detectLocalOmniRoute();
  const provider = saved?.provider || 'omniroute';
  const endpoint =
    saved?.endpoint ||
    (provider === 'omniroute' ? detected.configured_base_url || OMNIROUTE_DEFAULT_BASE : '');
  const model =
    provider === 'omniroute' && (!saved?.model || saved.model === 'auto')
      ? OMNIROUTE_DEFAULT_MODEL
      : saved?.model || detected.configured_model || OMNIROUTE_DEFAULT_MODEL;
  const probe = await testBridgeConnection({
    provider,
    endpoint,
    api_key: saved?.api_key || '',
    model,
    timeout_ms: 2500,
  });
  res.json({
    ai_engine: getActiveAiEngine(db),
    detected,
    probe,
    saved_enabled: Boolean(saved?.enabled),
    saved_provider: provider,
    saved_endpoint: endpoint,
    saved_model: model,
  });
});

app.post('/api/llm-bridge/launch-omniroute', requireLoopback, async (_req, res) => {
  const db = getDb();
  const out = await launchLocalOmniRoute();
  if (out.ok) {
    const cur = getSetting(db, 'llm_bridge', {});
    if (!cur?.endpoint || cur?.model === 'auto') {
      setSetting(db, 'llm_bridge', {
        ...cur,
        provider: cur?.provider || 'omniroute',
        endpoint: cur?.endpoint || out.configured_base_url || OMNIROUTE_DEFAULT_BASE,
        model: !cur?.model || cur.model === 'auto' ? OMNIROUTE_DEFAULT_MODEL : cur.model,
      });
    }
    broadcast({ type: 'state_updated', state: getOverviewState(db) });
  }
  res.json(out);
});

// Test OmniRoute / Gemini / OpenAI / Ollama connection cleanly
app.post('/api/llm-bridge/test', requireLoopback, async (req, res) => {
  const db = getDb();
  const saved = getSetting(db, 'llm_bridge', {});
  const body = req.body || {};
  const cfg = {
    ...saved,
    ...body,
    api_key: body.api_key === '••••••••' ? saved.api_key || '' : (body.api_key ?? saved.api_key ?? ''),
  };
  const result = await testBridgeConnection(cfg);
  res.json(result);
});

// Personas
app.get('/api/personas', (_req, res) => {
  const db = getDb();
  res.json({ personas: db.prepare('SELECT * FROM personas ORDER BY category, display_name').all() });
});

app.get('/api/personas/:id/profile', (req, res) => {
  const db = getDb();
  const persona = db.prepare('SELECT * FROM personas WHERE id = ?').get(req.params.id);
  if (!persona) return res.status(404).json({ error: 'Persona tidak ditemukan' });
  const pMap = getPersonaMap(db);
  const posts = db
    .prepare(`SELECT * FROM posts WHERE author_persona_id = ? ORDER BY created_at DESC LIMIT 20`)
    .all(persona.id)
    .map((r) => enrichPost(db, r, pMap));
  const recentComments = db
    .prepare(`
      SELECT c.id, c.post_id, c.body, c.sentiment, c.likes_count, c.created_at,
             po.app as post_app, po.title as post_title, po.caption as post_caption
      FROM comments c
      JOIN posts po ON po.id = c.post_id
      WHERE c.persona_id = ? AND c.status = 'delivered'
      ORDER BY c.created_at DESC LIMIT 24
    `)
    .all(persona.id);
  const reposts = db
    .prepare(`SELECT * FROM reposts WHERE author_persona_id = ? ORDER BY created_at DESC LIMIT 12`)
    .all(persona.id)
    .map((r) => enrichRepost(db, r, pMap));
  const followed = new Set(getSetting(db, 'followed_personas', []));
  const directRows = db
    .prepare(`SELECT id, app FROM chat_threads WHERE kind = 'direct' AND persona_id = ?`)
    .all(persona.id);
  const direct_thread_ids = Object.fromEntries(directRows.map((d) => [d.app, d.id]));
  const totalComments = db
    .prepare(`SELECT COUNT(*) as c FROM comments WHERE persona_id = ? AND status = 'delivered'`)
    .get(persona.id).c;
  const totalLikes = posts.reduce((s, p) => s + (p.likes_count || 0), 0) +
    recentComments.reduce((s, c) => s + (c.likes_count || 0), 0);

  res.json({
    persona,
    is_following: followed.has(persona.id),
    posts,
    recent_comments: recentComments,
    reposts,
    direct_thread_ids,
    stats: {
      posts_count: posts.length,
      comments_count: totalComments,
      reposts_count: reposts.length,
      likes_received: totalLikes,
    },
  });
});

app.post('/api/personas/:id/follow', (req, res) => {
  const db = getDb();
  const persona = db.prepare('SELECT id FROM personas WHERE id = ?').get(req.params.id);
  if (!persona) return res.status(404).json({ error: 'Persona tidak ditemukan' });
  const list = new Set(getSetting(db, 'followed_personas', []));
  let isFollowing;
  if (list.has(persona.id)) {
    list.delete(persona.id);
    isFollowing = false;
  } else {
    list.add(persona.id);
    isFollowing = true;
  }
  setSetting(db, 'followed_personas', [...list]);
  broadcast({ type: 'state_updated', state: getOverviewState(db) });
  res.json({ ok: true, is_following: isFollowing, followed_personas: [...list] });
});

app.patch('/api/personas/:id', (req, res) => {
  const db = getDb();
  const p = db.prepare('SELECT * FROM personas WHERE id = ?').get(req.params.id);
  if (!p) return res.status(404).json({ error: 'Persona tidak ditemukan' });
  const allowed = ['display_name', 'role_summary', 'voice_guide', 'bio', 'weight', 'min_delay_sec', 'max_delay_sec', 'active'];
  const updates = {};
  for (const k of allowed) {
    if (req.body?.[k] !== undefined) updates[k] = req.body[k];
  }
  if (Object.keys(updates).length) {
    const cols = Object.keys(updates).map((k) => `${k} = ?`).join(', ');
    db.prepare(`UPDATE personas SET ${cols} WHERE id = ?`).run(...Object.values(updates), req.params.id);
  }
  broadcast({ type: 'personas_updated' });
  res.json({ persona: db.prepare('SELECT * FROM personas WHERE id = ?').get(req.params.id) });
});

// Media upload
app.post('/api/upload', upload.single('file'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'File tidak ditemukan.' });
  const url = `/media/${req.file.filename}`;
  res.json({
    url,
    filename: req.file.filename,
    original_name: req.file.originalname,
    media_type: inferMediaType(req.file.filename),
    size: req.file.size,
  });
});

// Audio transcription endpoint: keeps browser id-ID Web Speech transcript, or falls back to OmniRoute/OpenAI Whisper
app.post('/api/audio/transcribe', async (req, res) => {
  const db = getDb();
  const provided = String(req.body?.transcript || '').trim();
  const mediaUrl = String(req.body?.media_url || '').trim();
  if (provided) {
    return res.json({ ok: true, transcript: provided, source: 'speech_api' });
  }
  if (!mediaUrl.startsWith('/media/')) {
    return res.json({ ok: true, transcript: '', source: 'none' });
  }
  const clean = path.basename(mediaUrl);
  const full = path.join(UPLOADS_DIR, clean);
  if (!full.startsWith(UPLOADS_DIR) || !fs.existsSync(full)) {
    return res.status(404).json({ error: 'File audio tidak ditemukan.' });
  }
  const viaBridge = await transcribeViaBridge(db, full, clean);
  if (viaBridge?.transcript) {
    return res.json({ ok: true, transcript: viaBridge.transcript, source: 'whisper' });
  }
  return res.json({ ok: true, transcript: '', source: 'none', note: viaBridge?.reason || 'Belum ada transkrip otomatis.' });
});

app.patch('/api/messages/:id/transcript', (req, res) => {
  const db = getDb();
  const m = db.prepare('SELECT * FROM chat_messages WHERE id = ?').get(req.params.id);
  if (!m) return res.status(404).json({ error: 'Pesan tidak ditemukan' });
  const text = String(req.body?.transcript || '').trim();
  if (!text) return res.status(400).json({ error: 'Transkrip kosong' });
  const nextBody = `[Suara] ${text}`;
  db.prepare('UPDATE chat_messages SET body = ? WHERE id = ?').run(nextBody, m.id);
  broadcast({ type: 'chat_updated', thread_id: m.thread_id });
  res.json({ ok: true, id: m.id, body: nextBody, transcript: text });
});

// Posts (TikToxin & Miragram)
app.get('/api/posts', (req, res) => {
  const db = getDb();
  const appFilter = req.query.app;
  const domainFilter = req.query.domain;
  const platform = String(req.query.platform || '').toLowerCase();
  const source = String(req.query.source || 'all').toLowerCase();
  const limit = Math.min(100, Number(req.query.limit || 60));
  const pMap = getPersonaMap(db);

  let sql = 'SELECT * FROM posts WHERE 1=1';
  const params = [];
  if (appFilter === 'tiktoxin' || appFilter === 'miragram') {
    sql += ' AND app = ?';
    params.push(appFilter);
  }
  if (domainFilter && domainFilter !== 'all') {
    sql += ' AND domain = ?';
    params.push(domainFilter);
  }
  sql += ' ORDER BY created_at DESC LIMIT ?';
  params.push(limit);

  let rows = db.prepare(sql).all(...params);
  if (platform === 'android' || source === 'embed') {
    rows = rows.filter((r) => {
      const urls = safeParseJson(r.media_urls_json, []);
      const first = String(urls[0] || '');
      const isEmbed = /^https?:\/\/(www\.|m\.)?(tiktok\.com|instagram\.com)\//i.test(first);
      if (isEmbed) return true;
      if (platform === 'android' && r.author_type === 'user' && !/^\/(library|seed|media)\//i.test(first)) return true;
      return false;
    });
  } else if (source === 'local') {
    rows = rows.filter((r) => {
      const urls = safeParseJson(r.media_urls_json, []);
      const first = String(urls[0] || '');
      return /^\/(library|media|seed)\//i.test(first);
    });
  }

  res.json({ posts: rows.map((r) => enrichPost(db, r, pMap)) });
});

app.post('/api/tako/ask', async (req, res) => {
  const db = getDb();
  const postId = String(req.body?.post_id || '').trim();
  const question = String(req.body?.question || '').trim();
  const out = await answerTakoQuestion(db, { post_id: postId, question });
  res.json({ ok: true, ...out });
});

app.get('/api/posts/:id', (req, res) => {
  const db = getDb();
  const row = db.prepare('SELECT * FROM posts WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: 'Post tidak ditemukan' });
  const pMap = getPersonaMap(db);
  res.json({ post: enrichPost(db, row, pMap) });
});

app.post('/api/posts', async (req, res) => {
  const db = getDb();
  const body = req.body || {};
  const targetApp = body.app === 'miragram' ? 'miragram' : 'tiktoxin';
  const caption = String(body.caption || '').trim();
  const title = String(body.title || '').trim();
  const mediaUrls = Array.isArray(body.media_urls) ? body.media_urls.filter(Boolean) : [];
  const hasEmbed = mediaUrls.length === 1 && Boolean(parseEmbedServer(mediaUrls[0]));
  const mediaType = hasEmbed
    ? 'video'
    : ['video', 'image', 'text', 'carousel'].includes(body.media_type)
      ? body.media_type
      : mediaUrls.length > 1
        ? 'carousel'
        : mediaUrls.length === 1
          ? inferMediaType(mediaUrls[0])
          : 'text';

  if (!caption && !title && mediaUrls.length === 0) {
    return res.status(400).json({ error: 'Isi caption, judul, atau lampirkan foto/video.' });
  }

  const hashtags = Array.isArray(body.hashtags)
    ? body.hashtags
    : [...new Set((caption.match(/#([\w]+)/g) || []).map((t) => t.slice(1).toLowerCase()))];

  const analysis = analyzePsychology(`${title} ${caption}`, {
    app: targetApp,
    domain: body.domain || 'auto',
    mediaType,
  });

  const now = Date.now();
  const postId = uid(targetApp === 'tiktoxin' ? 'tt' : 'ig');
  const askAgents = body.request_agent_review !== false;

  const aspectRatio = ['auto', '1:1', '4:5', '4:3', '9:16', '16:9'].includes(body.aspect_ratio)
    ? body.aspect_ratio
    : 'auto';

  db.prepare(`
    INSERT INTO posts (
      id, app, author_type, author_persona_id, media_type, media_urls_json, aspect_ratio, bg_gradient,
      title, caption, hashtags_json, music_title, music_url, domain, psych_patterns_json, ego_heat,
      likes_count, user_liked, saved, reposts_count, user_reposted, shares_count,
      views_count, target_views, mcp_status, is_seed, created_at
    ) VALUES (?, ?, 'user', NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, 0, 0, 0, 0, 1, ?, ?, 0, ?)
  `).run(
    postId,
    targetApp,
    mediaType,
    JSON.stringify(mediaUrls),
    aspectRatio,
    body.bg_gradient || 'from-zinc-900 via-neutral-950 to-black',
    title,
    caption,
    JSON.stringify(hashtags),
    body.music_title || (targetApp === 'tiktoxin' ? 'Suara asli — ruang refleksi' : ''),
    body.music_url || null,
    analysis.domain,
    JSON.stringify(analysis.patterns),
    analysis.ego_heat,
    analysis.recommended_cast.suggested_silent_views,
    askAgents ? 'pending' : 'seeded',
    now
  );

  // Record analyzer telemetry
  db.prepare(`
    INSERT INTO telemetry (
      id, source_app, target_type, target_id, domain, patterns_json, ego_heat,
      reflection_summary, grounding_prompt, created_by, created_at
    ) VALUES (?, ?, 'post', ?, ?, ?, ?, ?, '', 'analyzer', ?)
  `).run(
    uid('tel'),
    targetApp,
    postId,
    analysis.domain,
    JSON.stringify(analysis.patterns),
    analysis.ego_heat,
    `Terdeteksi domain ${domainLabel(analysis.domain)} dengan pola: ${analysis.patterns.map(patternLabel).join(', ')}.`,
    now
  );

  let queueItem = null;
  if (askAgents) {
    const queueId = uid('mcpq');
    const payload = {
      post_id: postId,
      app: targetApp,
      media_type: mediaType,
      title,
      caption,
      hashtags,
      domain: analysis.domain,
      patterns: analysis.patterns,
      ego_heat: analysis.ego_heat,
      ego_risk_level: analysis.ego_risk_level,
      recommended_personas: analysis.recommended_cast.personas,
    };
    db.prepare(`
      INSERT INTO mcp_queue (id, event_type, app, target_id, thread_id, payload_json, status, created_at)
      VALUES (?, 'post_created', ?, ?, NULL, ?, 'pending', ?)
    `).run(queueId, targetApp, postId, JSON.stringify(payload), now);
    queueItem = { id: queueId, ...payload };

    if (isBridgeEnabled(db)) {
      runOptionalBridge(db, { id: queueId, event_type: 'post_created', app: targetApp, target_id: postId, created_at: now }, payload, broadcast).catch((err) => {
        console.error('[llm_bridge] failed:', err.message);
      });
    }
  }

  const created = db.prepare('SELECT * FROM posts WHERE id = ?').get(postId);
  const enriched = enrichPost(db, created, getPersonaMap(db));
  broadcast({ type: 'post_created', app: targetApp, post: enriched });
  res.status(201).json({ post: enriched, analysis, queue: queueItem });
});

app.delete('/api/posts/:id', (req, res) => {
  const db = getDb();
  const row = db.prepare('SELECT * FROM posts WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: 'Post tidak ditemukan' });
  db.prepare('DELETE FROM posts WHERE id = ?').run(req.params.id);
  db.prepare(`DELETE FROM mcp_queue WHERE target_id = ?`).run(req.params.id);
  broadcast({ type: 'post_deleted', post_id: req.params.id, app: row.app });
  res.json({ ok: true });
});

// Post interactions: like, save, repost, share (including share-to-Chatarsis!)
app.post('/api/posts/:id/interact', (req, res) => {
  const db = getDb();
  const post = db.prepare('SELECT * FROM posts WHERE id = ?').get(req.params.id);
  if (!post) return res.status(404).json({ error: 'Post tidak ditemukan' });
  const action = req.body?.action;

  if (action === 'like') {
    const next = post.user_liked ? 0 : 1;
    const count = Math.max(0, post.likes_count + (next ? 1 : -1));
    db.prepare('UPDATE posts SET user_liked = ?, likes_count = ? WHERE id = ?').run(next, count, post.id);
  } else if (action === 'save') {
    db.prepare('UPDATE posts SET saved = ? WHERE id = ?').run(post.saved ? 0 : 1, post.id);
  } else if (action === 'repost') {
    const next = post.user_reposted ? 0 : 1;
    const count = Math.max(0, post.reposts_count + (next ? 1 : -1));
    db.prepare('UPDATE posts SET user_reposted = ?, reposts_count = ? WHERE id = ?').run(next, count, post.id);
    if (next === 1 && req.body?.note) {
      db.prepare(`
        INSERT INTO reposts (id, target_type, target_id, app, author_type, author_persona_id, note, likes_count, user_liked, created_at)
        VALUES (?, 'post', ?, ?, 'user', NULL, ?, 0, 0, ?)
      `).run(uid('rp'), post.id, post.app, String(req.body.note).trim(), Date.now());
    }
  } else if (action === 'share') {
    db.prepare('UPDATE posts SET shares_count = shares_count + 1 WHERE id = ?').run(post.id);
    // Optional bridge directly to a Chatarsis thread
    const threadId = req.body?.thread_id;
    if (threadId) {
      const thread = db.prepare('SELECT * FROM chat_threads WHERE id = ?').get(threadId);
      if (thread) {
        const now = Date.now();
        const note = String(req.body?.note || '').trim();
        const msgBody = note || `Membagikan postingan dari ${post.app === 'tiktoxin' ? 'TikToxin' : 'Miragram'}: "${(post.title || post.caption).slice(0, 120)}"`;
        const msgId = uid('msg');
        db.prepare(`
          INSERT INTO chat_messages (
            id, thread_id, sender_type, persona_id, body, media_type, ref_post_id,
            tick_status, status, deliver_at, delivered_at, created_at
          ) VALUES (?, ?, 'user', NULL, ?, 'post_ref', ?, 'delivered', 'delivered', ?, ?, ?)
        `).run(msgId, thread.id, msgBody, post.id, now, now, now);
        bumpThreadActivityAndStreak(db, thread, now);
        const shareQId = uid('mcpq');
        const shareApp = thread.app || 'chatarsis';
        const sharePayload = {
          thread_id: thread.id,
          app: shareApp,
          thread_title: thread.title,
          persona_id: thread.persona_id,
          members: safeParseJson(thread.member_ids_json, []),
          shared_post_id: post.id,
          shared_post_app: post.app,
          shared_post_caption: post.caption,
          note,
        };
        db.prepare(`
          INSERT INTO mcp_queue (id, event_type, app, target_id, thread_id, payload_json, status, created_at)
          VALUES (?, 'post_shared', ?, ?, ?, ?, 'pending', ?)
        `).run(
          shareQId,
          shareApp,
          msgId,
          thread.id,
          JSON.stringify(sharePayload),
          now
        );
        if (isBridgeEnabled(db)) {
          runOptionalBridge(db, { id: shareQId, event_type: 'post_shared', app: shareApp, target_id: msgId, thread_id: thread.id, created_at: now }, sharePayload, broadcast).catch(() => {});
        }
        broadcast({ type: 'chat_updated', thread_id: thread.id });
      }
    }
  } else if (action === 'view') {
    db.prepare('UPDATE posts SET views_count = views_count + 1 WHERE id = ?').run(post.id);
  } else {
    return res.status(400).json({ error: 'Aksi tidak dikenal' });
  }

  const updated = enrichPost(db, db.prepare('SELECT * FROM posts WHERE id = ?').get(post.id), getPersonaMap(db));
  broadcast({ type: 'post_updated', post: updated });
  res.json({ post: updated });
});

// Comments on a post
app.post('/api/posts/:id/comments', (req, res) => {
  const db = getDb();
  const post = db.prepare('SELECT * FROM posts WHERE id = ?').get(req.params.id);
  if (!post) return res.status(404).json({ error: 'Post tidak ditemukan' });
  const text = String(req.body?.body || '').trim();
  const parentId = req.body?.parent_id || null;
  const replyToCommentId = req.body?.reply_to_comment_id || parentId || null;
  if (!text) return res.status(400).json({ error: 'Komentar kosong' });

  const repliedComment = replyToCommentId
    ? db.prepare('SELECT id, persona_id, body FROM comments WHERE id = ? AND post_id = ?').get(replyToCommentId, post.id)
    : null;

  const now = Date.now();
  const commentId = uid('c');
  db.prepare(`
    INSERT INTO comments (
      id, post_id, parent_id, author_type, persona_id, body, sentiment, psych_tag,
      likes_count, user_liked, status, deliver_at, delivered_at, created_at
    ) VALUES (?, ?, ?, 'user', NULL, ?, 'neutral', '', 0, 0, 'delivered', ?, ?, ?)
  `).run(commentId, post.id, parentId, text, now, now, now);

  const analysis = analyzePsychology(text, { app: post.app, domain: post.domain });
  const baseRec = analysis.recommended_cast.personas || [];
  const recommendedPersonas = repliedComment?.persona_id
    ? [repliedComment.persona_id, ...baseRec.filter((id) => id !== repliedComment.persona_id)]
    : baseRec;
  const cQId = uid('mcpq');
  const cPayload = {
    post_id: post.id,
    comment_id: commentId,
    parent_id: parentId,
    reply_to_comment_id: repliedComment?.id || null,
    reply_to_persona_id: repliedComment?.persona_id || null,
    reply_to_body: repliedComment?.body || null,
    user_comment: text,
    post_caption: post.caption,
    domain: analysis.domain,
    patterns: analysis.patterns,
    ego_heat: analysis.ego_heat,
    recommended_personas: recommendedPersonas,
  };
  db.prepare(`
    INSERT INTO mcp_queue (id, event_type, app, target_id, thread_id, payload_json, status, created_at)
    VALUES (?, 'user_comment', ?, ?, NULL, ?, 'pending', ?)
  `).run(cQId, post.app, post.id, JSON.stringify(cPayload), now);

  if (isBridgeEnabled(db)) {
    runOptionalBridge(db, { id: cQId, event_type: 'user_comment', app: post.app, target_id: post.id, created_at: now }, cPayload, broadcast).catch(() => {});
  }

  const updated = enrichPost(db, db.prepare('SELECT * FROM posts WHERE id = ?').get(post.id), getPersonaMap(db));
  broadcast({ type: 'post_updated', post: updated });
  res.status(201).json({ post: updated, comment_id: commentId });
});

app.post('/api/comments/:id/like', (req, res) => {
  const db = getDb();
  const c = db.prepare('SELECT * FROM comments WHERE id = ?').get(req.params.id);
  if (!c) return res.status(404).json({ error: 'Komentar tidak ditemukan' });
  const next = c.user_liked ? 0 : 1;
  const count = Math.max(0, c.likes_count + (next ? 1 : -1));
  db.prepare('UPDATE comments SET user_liked = ?, likes_count = ? WHERE id = ?').run(next, count, c.id);
  const updated = enrichPost(db, db.prepare('SELECT * FROM posts WHERE id = ?').get(c.post_id), getPersonaMap(db));
  broadcast({ type: 'post_updated', post: updated });
  res.json({ post: updated });
});

app.delete('/api/comments/:id', (req, res) => {
  const db = getDb();
  const c = db.prepare('SELECT * FROM comments WHERE id = ?').get(req.params.id);
  if (!c) return res.status(404).json({ error: 'Komentar tidak ditemukan' });
  if (c.author_type !== 'user') return res.status(403).json({ error: 'Hanya komentar sendiri yang dapat dihapus' });
  db.prepare('DELETE FROM comments WHERE id = ? OR parent_id = ?').run(c.id, c.id);
  const postRow = db.prepare('SELECT * FROM posts WHERE id = ?').get(c.post_id);
  const updated = postRow ? enrichPost(db, postRow, getPersonaMap(db)) : null;
  if (updated) broadcast({ type: 'post_updated', post: updated });
  res.json({ ok: true, post: updated });
});

app.post('/api/comments/:id/repost', (req, res) => {
  const db = getDb();
  const c = db.prepare('SELECT * FROM comments WHERE id = ?').get(req.params.id);
  if (!c) return res.status(404).json({ error: 'Komentar tidak ditemukan' });
  const postRow = db.prepare('SELECT * FROM posts WHERE id = ?').get(c.post_id);
  if (!postRow) return res.status(404).json({ error: 'Post tidak ditemukan' });
  const note = String(c.body || '').slice(0, 240);
  db.prepare(`
    INSERT INTO reposts (id, target_type, target_id, app, author_type, author_persona_id, note, likes_count, user_liked, created_at)
    VALUES (?, 'post', ?, ?, 'user', NULL, ?, 0, 0, ?)
  `).run(uid('rp'), c.post_id, postRow.app, note, Date.now());
  if (!postRow.user_reposted) {
    db.prepare('UPDATE posts SET user_reposted = 1, reposts_count = reposts_count + 1 WHERE id = ?').run(postRow.id);
  } else {
    db.prepare('UPDATE posts SET reposts_count = reposts_count + 1 WHERE id = ?').run(postRow.id);
  }
  const updated = enrichPost(db, db.prepare('SELECT * FROM posts WHERE id = ?').get(postRow.id), getPersonaMap(db));
  broadcast({ type: 'post_updated', post: updated });
  broadcast({ type: 'reposts_updated' });
  res.json({ ok: true, post: updated });
});

// Direct inline TikTok video stream proxy (supports Range requests on Laptop & Android LAN)
app.get('/api/tiktok/stream/:videoId', async (req, res) => {
  const videoId = String(req.params.videoId || '').trim();
  if (!isValidTikTokId(videoId)) {
    return res.status(400).json({ error: 'ID video TikTok tidak valid.' });
  }
  let rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
  if (!rawUrl) {
    try {
      const db = getDb();
      const row = db
        .prepare(`SELECT media_urls_json FROM posts WHERE media_urls_json LIKE ? LIMIT 1`)
        .get(`%${videoId}%`);
      if (row?.media_urls_json) {
        const arr = JSON.parse(row.media_urls_json);
        rawUrl = Array.isArray(arr) ? String(arr.find((u) => String(u).includes(videoId)) || '') : '';
      }
    } catch {}
  }
  const forceRefresh = req.query.refresh === '1';
  await streamTikTokVideo(req, res, { videoId, rawUrl, forceRefresh });
});

// Stories (Miragram, TikToxin & Chatarsis Status — strictly separated per app)
app.get('/api/stories', (req, res) => {
  const db = getDb();
  const pMap = getPersonaMap(db);
  const appFilter = String(req.query.app || '').toLowerCase();
  const now = Date.now();
  const activeCount = db.prepare('SELECT COUNT(*) as c FROM stories WHERE expires_at > ?').get(now).c;
  if (activeCount < 4) {
    db.prepare(`UPDATE stories SET expires_at = ? WHERE id LIKE 'seed_st_%'`).run(now + 24 * 3_600_000);
  }
  const sql =
    ['tiktoxin', 'miragram', 'chatarsis'].includes(appFilter)
      ? 'SELECT * FROM stories WHERE expires_at > ? AND app = ? ORDER BY created_at DESC'
      : 'SELECT * FROM stories WHERE expires_at > ? ORDER BY created_at DESC';
  const rows = (
    ['tiktoxin', 'miragram', 'chatarsis'].includes(appFilter)
      ? db.prepare(sql).all(now, appFilter)
      : db.prepare(sql).all(now)
  ).map((s) => ({ ...s, persona: s.author_persona_id ? pMap[s.author_persona_id] || null : null }));
  res.json({ stories: rows });
});

app.post('/api/stories', (req, res) => {
  const db = getDb();
  const targetApp = ['tiktoxin', 'miragram', 'chatarsis'].includes(req.body?.app) ? req.body.app : 'miragram';
  const text = String(req.body?.caption || req.body?.text || '').trim();
  const mediaUrl = req.body?.media_url ? String(req.body.media_url).trim() : null;
  if (mediaUrl && (/^https?:\/\//i.test(mediaUrl) || parseEmbedServer(mediaUrl))) {
    return res.status(400).json({
      error: 'Story hanya mendukung upload foto/video langsung dari perangkat atau teks (link TikTok/IG khusus untuk konten feed).',
    });
  }
  const mediaType = ['video', 'image', 'text'].includes(req.body?.media_type)
    ? req.body.media_type
    : mediaUrl
      ? inferMediaType(mediaUrl)
      : 'text';
  const musicTitle = String(req.body?.music_title || '').trim();
  const musicUrl = req.body?.music_url || null;
  const closeFriends = req.body?.close_friends ? 1 : 0;
  if (!text && !mediaUrl) return res.status(400).json({ error: 'Isi teks atau media story.' });
  const now = Date.now();
  const id = uid('st');
  db.prepare(`
    INSERT INTO stories (
      id, app, author_type, author_persona_id, media_type, media_url, text, caption, music_title, music_url,
      bg_gradient, views_count, seen_by_user, close_friends, expires_at, created_at
    ) VALUES (?, ?, 'user', NULL, ?, ?, ?, ?, ?, ?, ?, 1, 1, ?, ?, ?)
  `).run(
    id,
    targetApp,
    mediaType,
    mediaUrl,
    text,
    text,
    musicTitle,
    musicUrl,
    req.body?.bg_gradient || 'from-zinc-800 via-neutral-900 to-black',
    closeFriends,
    now + 24 * 3_600_000,
    now
  );

  // Also queue newly uploaded Story directly into mcp_queue so MCP immediately sees it!
  const analysis = analyzePsychology(text, { app: targetApp, mediaType });
  const queueId = uid('mcpq');
  const stPayload = {
    story_id: id,
    app: targetApp,
    media_type: mediaType,
    text,
    caption: text,
    media_url: mediaUrl,
    music_title: musicTitle,
    domain: analysis.domain,
    patterns: analysis.patterns,
    ego_heat: analysis.ego_heat,
    recommended_personas: analysis.recommended_cast.personas,
  };
  db.prepare(`
    INSERT INTO mcp_queue (id, event_type, app, target_id, thread_id, payload_json, status, created_at)
    VALUES (?, 'story_created', ?, ?, NULL, ?, 'pending', ?)
  `).run(queueId, targetApp, id, JSON.stringify(stPayload), now);

  if (isBridgeEnabled(db)) {
    runOptionalBridge(db, { id: queueId, event_type: 'story_created', app: targetApp, target_id: id, created_at: now }, stPayload, broadcast).catch(() => {});
  }

  broadcast({ type: 'stories_updated' });
  res.status(201).json({ story: db.prepare('SELECT * FROM stories WHERE id = ?').get(id), queue_id: queueId });
});

app.post('/api/stories/:id/seen', (req, res) => {
  const db = getDb();
  const info = db.prepare('UPDATE stories SET seen_by_user = 1 WHERE id = ? AND seen_by_user = 0').run(req.params.id);
  if (info.changes > 0) broadcast({ type: 'stories_updated' });
  res.json({ ok: true });
});

app.delete('/api/stories/:id', (req, res) => {
  const db = getDb();
  const s = db.prepare('SELECT * FROM stories WHERE id = ?').get(req.params.id);
  if (!s) return res.status(404).json({ error: 'Status tidak ditemukan' });
  if (s.author_type !== 'user') return res.status(403).json({ error: 'Hanya bisa menghapus status milik sendiri.' });
  db.prepare(`DELETE FROM reposts WHERE target_type = 'story' AND target_id = ?`).run(s.id);
  db.prepare('DELETE FROM stories WHERE id = ?').run(s.id);
  broadcast({ type: 'stories_updated' });
  res.json({ ok: true });
});

app.post('/api/check-in', (req, res) => {
  const db = getDb();
  const MOODS = {
    pede_tinggi: { label: 'Pede Tinggi', heat: 78, pattern: 'hubris_overconfidence' },
    fomo: { label: 'FOMO / Gelisah', heat: 70, pattern: 'fomo_chasing' },
    kesal: { label: 'Kesal / Panas', heat: 74, pattern: 'high_arousal' },
    capek: { label: 'Capek / Kosong', heat: 44, pattern: 'vulnerability' },
    tenang: { label: 'Tenang / Membumi', heat: 20, pattern: 'genuine_reflection' },
  };
  const key = String(req.body?.mood || 'tenang');
  const meta = MOODS[key] || MOODS.tenang;
  const note = String(req.body?.note || '').trim();
  const shareToTama = Boolean(req.body?.share_to_tama);
  const now = Date.now();
  const summary = note ? `Check-in (${meta.label}): ${note}` : `Check-in harian: ${meta.label}`;
  const telId = uid('tel');
  db.prepare(`
    INSERT INTO telemetry (
      id, source_app, target_type, target_id, domain, patterns_json, ego_heat,
      reflection_summary, grounding_prompt, created_by, created_at
    ) VALUES (?, 'chatarsis', 'check_in', ?, 'emotion_vent', ?, ?, ?, 'Tarik napas 4 detik sebelum ambil keputusan berikutnya.', 'user', ?)
  `).run(telId, telId, JSON.stringify([meta.pattern]), meta.heat, summary, now);

  if (shareToTama && note) {
    const msgId = uid('msg');
    db.prepare(`
      INSERT INTO chat_messages (
        id, thread_id, sender_type, persona_id, body, media_type, tick_status, status, deliver_at, delivered_at, created_at
      ) VALUES (?, 'thread_antigravity', 'user', NULL, ?, 'text', 'delivered', 'delivered', ?, ?, ?)
    `).run(msgId, `[Check-in · ${meta.label}] ${note}`, now, now, now);
    db.prepare('UPDATE chat_threads SET last_message_at = ? WHERE id = ?').run(now, 'thread_antigravity');
    db.prepare(`
      INSERT INTO mcp_queue (id, event_type, app, target_id, thread_id, payload_json, status, created_at)
      VALUES (?, 'chat_message', 'chatarsis', ?, 'thread_antigravity', ?, 'pending', ?)
    `).run(uid('mcpq'), msgId, JSON.stringify({ thread_id: 'thread_antigravity', app: 'chatarsis', user_message: note, mood: key, ego_heat: meta.heat }), now);
    broadcast({ type: 'chat_updated', thread_id: 'thread_antigravity' });
  }

  broadcast({ type: 'state_updated' });
  res.status(201).json({ ok: true, id: telId, ego_heat: meta.heat, mood: meta.label });
});

app.post('/api/stories/:id/like', (req, res) => {
  const db = getDb();
  const story = db.prepare('SELECT * FROM stories WHERE id = ?').get(req.params.id);
  if (!story) return res.status(404).json({ error: 'Status tidak ditemukan' });
  const next = story.user_liked ? 0 : 1;
  const count = Math.max(0, (story.likes_count || 0) + (next ? 1 : -1));
  db.prepare('UPDATE stories SET user_liked = ?, likes_count = ? WHERE id = ?').run(next, count, story.id);
  broadcast({ type: 'stories_updated' });
  res.json({ ok: true, story: db.prepare('SELECT * FROM stories WHERE id = ?').get(story.id) });
});

app.post('/api/stories/:id/repost', (req, res) => {
  const db = getDb();
  const story = db.prepare('SELECT * FROM stories WHERE id = ?').get(req.params.id);
  if (!story) return res.status(404).json({ error: 'Status tidak ditemukan' });
  const now = Date.now();
  const already = db.prepare(`SELECT id FROM stories WHERE author_type = 'user' AND repost_of_id = ?`).get(story.id);
  if (already) {
    db.prepare('DELETE FROM stories WHERE id = ?').run(already.id);
    db.prepare('UPDATE stories SET user_reposted = 0, reposts_count = MAX(0, reposts_count - 1) WHERE id = ?').run(story.id);
    broadcast({ type: 'stories_updated' });
    return res.json({ ok: true, reposted: false });
  }
  const origAuthor = story.author_persona_id
    ? db.prepare('SELECT display_name FROM personas WHERE id = ?').get(story.author_persona_id)?.display_name
    : null;
  const note = String(req.body?.note || '').trim();
  const baseCap = (story.caption || story.text || '').trim();
  const cap = note || (origAuthor ? `Repost dari ${origAuthor}${baseCap ? ` — ${baseCap}` : ''}` : baseCap);
  const newId = uid('st_rp');
  db.prepare(`
    INSERT INTO stories (
      id, app, author_type, author_persona_id, media_type, media_url, text, caption, music_title, music_url,
      bg_gradient, views_count, seen_by_user, likes_count, user_liked, reposts_count, user_reposted,
      repost_of_id, expires_at, created_at
    ) VALUES (?, ?, 'user', NULL, ?, ?, ?, ?, ?, ?, ?, 1, 1, 0, 0, 0, 0, ?, ?, ?)
  `).run(
    newId,
    story.app || 'miragram',
    story.media_type,
    story.media_url,
    cap,
    cap,
    story.music_title || '',
    story.music_url || null,
    story.bg_gradient || 'from-zinc-900 via-neutral-950 to-black',
    story.id,
    now + 24 * 3_600_000,
    now
  );
  db.prepare('UPDATE stories SET user_reposted = 1, reposts_count = reposts_count + 1 WHERE id = ?').run(story.id);
  broadcast({ type: 'stories_updated' });
  res.json({ ok: true, reposted: true, story: db.prepare('SELECT * FROM stories WHERE id = ?').get(newId) });
});

app.post('/api/posts/:id/repost-to-status', (req, res) => {
  const db = getDb();
  const post = db.prepare('SELECT * FROM posts WHERE id = ?').get(req.params.id);
  if (!post) return res.status(404).json({ error: 'Post tidak ditemukan' });
  const now = Date.now();
  const urls = safeParseJson(post.media_urls_json, []);
  const note = String(req.body?.note || '').trim();
  const baseCap = (post.title || post.caption || '').trim().slice(0, 180);
  const cap = note || `Repost ${post.app === 'tiktoxin' ? 'TikToxin' : 'Miragram'}: ${baseCap}`;
  const mediaType = urls[0] ? (post.media_type === 'video' ? 'video' : 'image') : 'text';
  const id = uid('st_post');
  db.prepare(`
    INSERT INTO stories (
      id, app, author_type, author_persona_id, media_type, media_url, text, caption, music_title, music_url,
      bg_gradient, views_count, seen_by_user, likes_count, user_liked, reposts_count, user_reposted,
      repost_of_id, expires_at, created_at
    ) VALUES (?, ?, 'user', NULL, ?, ?, ?, ?, ?, ?, ?, 1, 1, 0, 0, 0, 0, ?, ?, ?)
  `).run(
    id,
    post.app || 'miragram',
    mediaType,
    urls[0] || null,
    cap,
    cap,
    post.music_title || '',
    post.music_url || null,
    post.bg_gradient || 'from-zinc-900 via-neutral-950 to-black',
    post.id,
    now + 24 * 3_600_000,
    now
  );
  db.prepare('UPDATE posts SET reposts_count = reposts_count + 1, user_reposted = 1 WHERE id = ?').run(post.id);
  broadcast({ type: 'stories_updated' });
  broadcast({ type: 'post_updated', post_id: post.id });
  res.status(201).json({ ok: true, story: db.prepare('SELECT * FROM stories WHERE id = ?').get(id) });
});

app.post('/api/stories/:id/reply', (req, res) => {
  const db = getDb();
  const story = db.prepare('SELECT * FROM stories WHERE id = ?').get(req.params.id);
  if (!story) return res.status(404).json({ error: 'Story tidak ditemukan' });
  const text = String(req.body?.body || '').trim();
  if (!text) return res.status(400).json({ error: 'Pesan kosong' });
  const targetApp = ['tiktoxin', 'miragram', 'chatarsis'].includes(story.app) ? story.app : 'chatarsis';
  const prefix = targetApp === 'tiktoxin' ? 'tt_thread_' : targetApp === 'miragram' ? 'ig_thread_' : 'thread_';
  const targetPersona = story.author_persona_id || 'antigravity';
  const threadId = `${prefix}${targetPersona}`;
  let thread = db.prepare('SELECT * FROM chat_threads WHERE id = ?').get(threadId);
  if (!thread) {
    const p = db.prepare('SELECT * FROM personas WHERE id = ?').get(targetPersona);
    if (!p) return res.status(404).json({ error: 'Thread tidak ditemukan' });
    db.prepare(`
      INSERT OR IGNORE INTO chat_threads (
        id, app, kind, title, description, persona_id, member_ids_json, avatar_gradient, initials,
        pinned, archived, unread_count, last_message_at, created_at
      ) VALUES (?, ?, 'direct', ?, ?, ?, ?, ?, ?, 0, 0, 0, ?, ?)
    `).run(threadId, targetApp, p.display_name, p.bio || '', p.id, JSON.stringify([p.id]), p.avatar_gradient, p.initials, Date.now(), Date.now());
    thread = db.prepare('SELECT * FROM chat_threads WHERE id = ?').get(threadId);
  }
  const now = Date.now();
  const msgId = uid('msg');
  db.prepare(`
    INSERT INTO chat_messages (
      id, thread_id, sender_type, persona_id, body, media_type,
      tick_status, status, deliver_at, delivered_at, created_at
    ) VALUES (?, ?, 'user', NULL, ?, 'text', 'delivered', 'delivered', ?, ?, ?)
  `).run(msgId, thread.id, `[Balas Story: "${story.text.slice(0, 50)}"] ${text}`, now, now, now);
  bumpThreadActivityAndStreak(db, thread, now);
  const srQId = uid('mcpq');
  const ownerPersona = story.author_persona_id
    ? db.prepare('SELECT display_name FROM personas WHERE id = ?').get(story.author_persona_id)
    : null;
  const srPayload = {
    story_id: story.id,
    app: targetApp,
    story_text: story.text,
    story_owner_type: story.author_type,
    story_owner_persona_id: story.author_persona_id || null,
    story_owner_name: story.author_type === 'user' ? 'User' : (ownerPersona?.display_name || targetPersona),
    reply: text,
    persona_id: targetPersona,
  };
  db.prepare(`
    INSERT INTO mcp_queue (id, event_type, app, target_id, thread_id, payload_json, status, created_at)
    VALUES (?, 'story_reply', ?, ?, ?, ?, 'pending', ?)
  `).run(srQId, targetApp, msgId, thread.id, JSON.stringify(srPayload), now);

  if (isBridgeEnabled(db)) {
    runOptionalBridge(db, { id: srQId, event_type: 'story_reply', app: targetApp, target_id: msgId, thread_id: thread.id, created_at: now }, srPayload, broadcast).catch(() => {});
  }

  broadcast({ type: 'chat_updated', thread_id: thread.id });
  res.json({ ok: true, thread_id: thread.id, app: targetApp });
});

// Chatarsis (WhatsApp)
app.get('/api/chats', (req, res) => {
  const db = getDb();
  expireStaleStreaks(db);
  const pMap = getPersonaMap(db);
  const appFilter = req.query.app;
  let sql = 'SELECT * FROM chat_threads';
  const params = [];
  if (appFilter && ['chatarsis', 'miragram', 'tiktoxin'].includes(appFilter)) {
    sql += ' WHERE app = ?';
    params.push(appFilter);
  }
  sql += ' ORDER BY pinned DESC, last_message_at DESC';
  const threads = db
    .prepare(sql)
    .all(...params)
    .map((t) => {
      const last = db
        .prepare(
          `SELECT * FROM chat_messages
           WHERE thread_id = ? AND status = 'delivered'
           ORDER BY created_at DESC LIMIT 1`
        )
        .get(t.id);
      const typing = db
        .prepare(
          `SELECT persona_id, deliver_at FROM chat_messages
           WHERE thread_id = ? AND status = 'scheduled'
           ORDER BY deliver_at ASC LIMIT 1`
        )
        .get(t.id);
      return {
        ...t,
        daily_bubbles_today: getDailyBubbleStats(db, t.id).total,
        member_ids: safeParseJson(t.member_ids_json, []),
        persona: t.persona_id ? pMap[t.persona_id] || null : null,
        last_message: last
          ? { ...last, persona: last.persona_id ? pMap[last.persona_id] || null : null }
          : null,
        typing_persona:
          typing && typing.deliver_at > Date.now() && typing.deliver_at - Date.now() < 25_000
            ? pMap[typing.persona_id] || null
            : null,
        is_online: (() => {
          if (typing && typing.deliver_at > Date.now() && typing.deliver_at - Date.now() < 25_000) return true;
          const lastPersonaMsg = db
            .prepare(`SELECT MAX(delivered_at) as ts FROM chat_messages WHERE thread_id = ? AND sender_type = 'persona' AND status = 'delivered'`)
            .get(t.id)?.ts || 0;
          const hb = getSetting(db, 'last_mcp_heartbeat', 0) || 0;
          const bridgeOn = isBridgeEnabled(db);
          if (bridgeOn && lastPersonaMsg && Date.now() - lastPersonaMsg < 5 * 60_000) return true;
          if (hb && Date.now() - hb < 2 * 60_000) return true;
          return false;
        })(),
        last_seen_at: db
          .prepare(`SELECT MAX(delivered_at) as ts FROM chat_messages WHERE thread_id = ? AND sender_type = 'persona' AND status = 'delivered'`)
          .get(t.id)?.ts || t.last_message_at || null,
        scheduled_count: db
          .prepare(`SELECT COUNT(*) as c FROM chat_messages WHERE thread_id = ? AND status = 'scheduled'`)
          .get(t.id).c,
      };
    });
  res.json({ threads });
});

app.post('/api/chats/direct', (req, res) => {
  const db = getDb();
  const personaId = String(req.body?.persona_id || '').trim();
  const targetApp = ['chatarsis', 'miragram', 'tiktoxin'].includes(req.body?.app) ? req.body.app : 'chatarsis';
  const persona = db.prepare('SELECT * FROM personas WHERE id = ?').get(personaId);
  if (!persona) return res.status(404).json({ error: 'Persona tidak ditemukan' });

  const prefix = targetApp === 'miragram' ? 'ig_thread_' : targetApp === 'tiktoxin' ? 'tt_thread_' : 'thread_';
  const threadId = `${prefix}${persona.id}`;
  let thread = db.prepare('SELECT * FROM chat_threads WHERE id = ?').get(threadId);
  if (!thread) {
    const now = Date.now();
    db.prepare(`
      INSERT INTO chat_threads (
        id, app, kind, title, description, persona_id, member_ids_json, avatar_gradient, initials,
        pinned, archived, unread_count, last_message_at, created_at
      ) VALUES (?, ?, 'direct', ?, ?, ?, ?, ?, ?, 0, 0, 0, ?, ?)
    `).run(
      threadId,
      targetApp,
      persona.display_name,
      persona.bio || '',
      persona.id,
      JSON.stringify([persona.id]),
      persona.avatar_gradient,
      persona.initials,
      now,
      now
    );
    thread = db.prepare('SELECT * FROM chat_threads WHERE id = ?').get(threadId);
    broadcast({ type: 'chat_updated', thread_id: threadId });
  }
  res.json({ ok: true, thread_id: thread.id, thread: { ...thread, persona } });
});

app.post('/api/chats', (req, res) => {
  const db = getDb();
  const title = String(req.body?.title || '').trim();
  const memberIds = Array.isArray(req.body?.member_ids) ? req.body.member_ids.filter(Boolean) : [];
  if (!title || memberIds.length === 0) {
    return res.status(400).json({ error: 'Isi nama grup dan pilih minimal 1 persona.' });
  }
  const now = Date.now();
  const id = uid('grp');
  db.prepare(`
    INSERT INTO chat_threads (
      id, kind, title, description, persona_id, member_ids_json, avatar_gradient,
      initials, pinned, unread_count, last_message_at, created_at
    ) VALUES (?, 'group', ?, ?, NULL, ?, 'from-emerald-700 via-teal-900 to-zinc-950', ?, 0, 0, ?, ?)
  `).run(
    id,
    title,
    String(req.body?.description || 'Ruang refleksi kustom.'),
    JSON.stringify(memberIds),
    title.slice(0, 2).toUpperCase(),
    now,
    now
  );
  broadcast({ type: 'chat_updated', thread_id: id });
  res.status(201).json({ thread: db.prepare('SELECT * FROM chat_threads WHERE id = ?').get(id) });
});

app.get('/api/chats/:threadId/messages', (req, res) => {
  const db = getDb();
  const thread = db.prepare('SELECT * FROM chat_threads WHERE id = ?').get(req.params.threadId);
  if (!thread) return res.status(404).json({ error: 'Thread tidak ditemukan' });

  const pMap = getPersonaMap(db);
  db.prepare('UPDATE chat_threads SET unread_count = 0 WHERE id = ?').run(thread.id);

  const messages = db
    .prepare(
      `SELECT * FROM chat_messages
       WHERE thread_id = ? AND status = 'delivered'
       ORDER BY created_at ASC`
    )
    .all(thread.id)
    .map((m) => ({
      ...m,
      meta: safeParseJson(m.meta_json, {}),
      reactions: safeParseJson(m.reactions_json, []),
      persona: m.persona_id ? pMap[m.persona_id] || null : null,
      ref_post: m.ref_post_id
        ? db.prepare('SELECT id, app, title, caption, media_type, media_urls_json FROM posts WHERE id = ?').get(m.ref_post_id) || null
        : null,
    }));

  const scheduled = db
    .prepare(
      `SELECT id, persona_id, deliver_at FROM chat_messages
       WHERE thread_id = ? AND status = 'scheduled' AND sender_type = 'persona'
       ORDER BY deliver_at ASC`
    )
    .all(thread.id)
    .map((s) => ({ ...s, persona: s.persona_id ? pMap[s.persona_id] || null : null }));

  const userScheduled = db
    .prepare(
      `SELECT id, body, media_type, deliver_at FROM chat_messages
       WHERE thread_id = ? AND status = 'scheduled' AND sender_type = 'user'
       ORDER BY deliver_at ASC`
    )
    .all(thread.id);

  const pendingMcp = db
    .prepare(`SELECT COUNT(*) as c FROM mcp_queue WHERE thread_id = ? AND status = 'pending'`)
    .get(thread.id).c;

  res.json({
    thread: {
      ...thread,
      member_ids: safeParseJson(thread.member_ids_json, []),
      persona: thread.persona_id ? pMap[thread.persona_id] || null : null,
    },
    messages,
    scheduled,
    user_scheduled: userScheduled,
    pending_mcp: pendingMcp,
  });
});

app.post('/api/chats/:threadId/messages', async (req, res) => {
  const db = getDb();
  const thread = db.prepare('SELECT * FROM chat_threads WHERE id = ?').get(req.params.threadId);
  if (!thread) return res.status(404).json({ error: 'Thread tidak ditemukan' });

  const rawText = String(req.body?.body || '').trim();
  const transcript = String(req.body?.transcript || '').trim();
  const mediaUrl = req.body?.media_url || null;
  const mediaType = req.body?.media_type || (mediaUrl ? inferMediaType(mediaUrl) : 'text');
  const isVoiceNote = mediaType === 'audio';
  const text = isVoiceNote
    ? (transcript ? `[Suara] ${transcript}` : rawText || '[Suara — menunggu transkrip]')
    : rawText;
  const metaObj = req.body?.meta && typeof req.body.meta === 'object' ? req.body.meta : {};
  const isHd = req.body?.is_hd ? 1 : 0;
  const viewOnce = req.body?.view_once ? 1 : 0;
  const scheduleAt = Number(req.body?.schedule_at || 0);
  if (!text && !mediaUrl && !['poll', 'event', 'location', 'contact'].includes(mediaType)) {
    return res.status(400).json({ error: 'Pesan kosong' });
  }

  const now = Date.now();
  const msgId = uid('msg');
  const isUserScheduled = Number.isFinite(scheduleAt) && scheduleAt > now + 5000;
  const isSelf = thread.thread_type === 'self' || thread.id === 'thread_self';
  const isAi = thread.thread_type === 'ai' || thread.id === 'thread_dopamind_ai';
  const metaJson = JSON.stringify(isUserScheduled ? { ...metaObj, scheduled_by_user: true } : metaObj);

  db.prepare(`
    INSERT INTO chat_messages (
      id, thread_id, sender_type, persona_id, body, media_type, media_url,
      reply_to_id, reactions_json, psych_tag, tick_status, status, deliver_at, delivered_at, created_at,
      is_hd, view_once, meta_json
    ) VALUES (?, ?, 'user', NULL, ?, ?, ?, ?, '[]', '', ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    msgId,
    thread.id,
    text,
    mediaType,
    mediaUrl,
    req.body?.reply_to_id || null,
    isSelf ? 'read' : 'sent',
    isUserScheduled ? 'scheduled' : 'delivered',
    isUserScheduled ? scheduleAt : now,
    isUserScheduled ? null : now,
    now,
    isHd,
    viewOnce,
    metaJson
  );

  if (isUserScheduled) {
    broadcast({ type: 'chat_updated', thread_id: thread.id });
    return res.status(201).json({
      message: { ...db.prepare('SELECT * FROM chat_messages WHERE id = ?').get(msgId), meta: safeParseJson(metaJson, {}) },
      scheduled: true,
    });
  }

  if (isSelf || thread.thread_type === 'channel') {
    db.prepare('UPDATE chat_threads SET last_message_at = ? WHERE id = ?').run(now, thread.id);
    broadcast({ type: 'chat_updated', thread_id: thread.id });
    return res.status(201).json({
      message: { ...db.prepare('SELECT * FROM chat_messages WHERE id = ?').get(msgId), meta: safeParseJson(metaJson, {}) },
      self_note: true,
    });
  }

  bumpThreadActivityAndStreak(db, thread, now);

  const analysisText = isVoiceNote ? (transcript || '') : text;
  const analysis = analyzePsychology(analysisText, { app: 'chatarsis', mediaType });
  const queueId = uid('mcpq');
  const payload = {
    thread_id: thread.id,
    thread_kind: thread.kind,
    thread_title: thread.title,
    persona_id: thread.persona_id,
    member_ids: safeParseJson(thread.member_ids_json, []),
    user_message_id: msgId,
    user_message: text,
    is_voice_note: isVoiceNote,
    transcript: isVoiceNote ? (transcript || null) : null,
    media_url: mediaUrl,
    media_type: mediaType,
    domain: analysis.domain,
    patterns: analysis.patterns,
    ego_heat: analysis.ego_heat,
  };

  db.prepare(`
    INSERT INTO mcp_queue (id, event_type, app, target_id, thread_id, payload_json, status, created_at)
    VALUES (?, 'chat_message', ?, ?, ?, ?, 'pending', ?)
  `).run(queueId, thread.app || 'chatarsis', msgId, thread.id, JSON.stringify({ ...payload, app: thread.app || 'chatarsis' }), now);

  // Subtle read-receipt progression: delivered at ~1.5s; stays 'delivered' until persona actually reads/starts typing within 25s of replying
  setTimeout(() => {
    try {
      db.prepare(`UPDATE chat_messages SET tick_status = 'delivered' WHERE id = ? AND tick_status = 'sent'`).run(msgId);
      broadcast({ type: 'chat_updated', thread_id: thread.id });
    } catch {}
  }, isAi ? 150 : 1500);

  if (isBridgeEnabled(db)) {
    const appName = thread.app || 'chatarsis';
    let memberIds = [];
    try { memberIds = JSON.parse(thread.member_ids_json || '[]'); } catch {}
    const prevTimer = _threadBridgeTimers.get(thread.id);
    if (prevTimer) clearTimeout(prevTimer);
    const bridgeEvent = { id: queueId, event_type: 'chat_message', app: appName, target_id: msgId, thread_id: thread.id, created_at: now };
    const bridgeCtx = { ...payload, app: appName, thread_kind: thread.kind, persona_id: thread.persona_id || null, member_ids: memberIds };
    const timer = setTimeout(() => {
      _threadBridgeTimers.delete(thread.id);
      if (!isBridgeEnabled(db)) return;
      runOptionalBridge(db, bridgeEvent, bridgeCtx, broadcast).catch((err) => {
        console.error('[llm_bridge] chat failed:', err.message);
        if (isAi) runInteractiveFallbackTick(db, broadcast, { force: true }).catch(() => {});
      });
    }, isAi ? 150 : 2500);
    _threadBridgeTimers.set(thread.id, timer);
  } else if (isAi) {
    setTimeout(() => runInteractiveFallbackTick(db, broadcast, { force: true }).catch(() => {}), 80);
  }

  broadcast({ type: 'chat_updated', thread_id: thread.id });
  res.status(201).json({
    message: { ...db.prepare('SELECT * FROM chat_messages WHERE id = ?').get(msgId), meta: safeParseJson(metaJson, {}) },
    analysis,
    queue_id: queueId,
  });
});

app.patch('/api/messages/:id', (req, res) => {
  const db = getDb();
  const m = db.prepare('SELECT * FROM chat_messages WHERE id = ?').get(req.params.id);
  if (!m) return res.status(404).json({ error: 'Pesan tidak ditemukan' });
  if (m.sender_type !== 'user') return res.status(403).json({ error: 'Hanya bisa mengedit pesan sendiri.' });
  const body = String(req.body?.body || '').trim();
  if (!body) return res.status(400).json({ error: 'Isi pesan tidak boleh kosong.' });
  db.prepare('UPDATE chat_messages SET body = ?, edited = 1 WHERE id = ?').run(body, m.id);
  broadcast({ type: 'chat_updated', thread_id: m.thread_id });
  res.json({ ok: true, message: db.prepare('SELECT * FROM chat_messages WHERE id = ?').get(m.id) });
});

app.delete('/api/messages/:id', (req, res) => {
  const db = getDb();
  const m = db.prepare('SELECT * FROM chat_messages WHERE id = ?').get(req.params.id);
  if (!m) return res.status(404).json({ error: 'Pesan tidak ditemukan' });
  if (m.sender_type !== 'user') return res.status(403).json({ error: 'Hanya bisa menghapus pesan sendiri.' });
  db.prepare('DELETE FROM chat_messages WHERE id = ?').run(m.id);
  db.prepare(`DELETE FROM mcp_queue WHERE target_id = ?`).run(m.id);
  broadcast({ type: 'chat_updated', thread_id: m.thread_id });
  res.json({ ok: true, deleted_id: m.id, thread_id: m.thread_id });
});

app.post('/api/messages/:id/react', (req, res) => {
  const db = getDb();
  const m = db.prepare('SELECT * FROM chat_messages WHERE id = ?').get(req.params.id);
  if (!m) return res.status(404).json({ error: 'Pesan tidak ditemukan' });
  const emoji = String(req.body?.emoji || '').slice(0, 8);
  const current = safeParseJson(m.reactions_json, []);
  const next = current.includes(emoji) ? current.filter((e) => e !== emoji) : [...current, emoji];
  db.prepare('UPDATE chat_messages SET reactions_json = ? WHERE id = ?').run(JSON.stringify(next), m.id);
  broadcast({ type: 'chat_updated', thread_id: m.thread_id });
  res.json({ reactions: next });
});

app.post('/api/messages/:id/pin', (req, res) => {
  const db = getDb();
  const m = db.prepare('SELECT * FROM chat_messages WHERE id = ?').get(req.params.id);
  if (!m) return res.status(404).json({ error: 'Pesan tidak ditemukan' });
  const next = m.pinned ? 0 : 1;
  db.prepare('UPDATE chat_messages SET pinned = ? WHERE id = ?').run(next, m.id);
  broadcast({ type: 'chat_updated', thread_id: m.thread_id });
  res.json({ ok: true, pinned: Boolean(next) });
});

app.post('/api/messages/:id/star', (req, res) => {
  const db = getDb();
  const m = db.prepare('SELECT * FROM chat_messages WHERE id = ?').get(req.params.id);
  if (!m) return res.status(404).json({ error: 'Pesan tidak ditemukan' });
  const next = m.starred ? 0 : 1;
  db.prepare('UPDATE chat_messages SET starred = ? WHERE id = ?').run(next, m.id);
  broadcast({ type: 'chat_updated', thread_id: m.thread_id });
  res.json({ ok: true, starred: Boolean(next) });
});

app.get('/api/starred-messages', (_req, res) => {
  const db = getDb();
  const pMap = getPersonaMap(db);
  const rows = db.prepare(`
    SELECT m.*, t.title as thread_title, t.avatar_gradient as thread_gradient, t.initials as thread_initials
    FROM chat_messages m
    JOIN chat_threads t ON t.id = m.thread_id
    WHERE m.starred = 1 AND m.status = 'delivered'
    ORDER BY m.created_at DESC LIMIT 60
  `).all().map((m) => ({ ...m, persona: m.persona_id ? pMap[m.persona_id] || null : null }));
  res.json({ messages: rows });
});

app.post('/api/chats/:threadId/pin', (req, res) => {
  const db = getDb();
  const t = db.prepare('SELECT * FROM chat_threads WHERE id = ?').get(req.params.threadId);
  if (!t) return res.status(404).json({ error: 'Thread tidak ditemukan' });
  const next = t.pinned ? 0 : 1;
  db.prepare('UPDATE chat_threads SET pinned = ? WHERE id = ?').run(next, t.id);
  broadcast({ type: 'chat_updated', thread_id: t.id });
  res.json({ ok: true, pinned: Boolean(next) });
});

app.post('/api/chats/:threadId/mute', (req, res) => {
  const db = getDb();
  const t = db.prepare('SELECT * FROM chat_threads WHERE id = ?').get(req.params.threadId);
  if (!t) return res.status(404).json({ error: 'Thread tidak ditemukan' });
  const next = t.muted ? 0 : 1;
  db.prepare('UPDATE chat_threads SET muted = ? WHERE id = ?').run(next, t.id);
  broadcast({ type: 'chat_updated', thread_id: t.id });
  res.json({ ok: true, muted: Boolean(next) });
});

app.post('/api/messages/:id/forward', (req, res) => {
  const db = getDb();
  const m = db.prepare('SELECT * FROM chat_messages WHERE id = ?').get(req.params.id);
  if (!m) return res.status(404).json({ error: 'Pesan tidak ditemukan' });
  const now = Date.now();
  if (req.body?.to_status) {
    const sid = uid('st_fwd');
    const cap = String(req.body?.note || m.body || '').trim();
    const mtype = m.media_url && (m.media_type === 'image' || m.media_type === 'video') ? m.media_type : 'text';
    db.prepare(`
      INSERT INTO stories (
        id, app, author_type, author_persona_id, media_type, media_url, text, caption, music_title, music_url,
        bg_gradient, views_count, seen_by_user, likes_count, user_liked, reposts_count, user_reposted,
        repost_of_id, expires_at, created_at
      ) VALUES (?, 'chatarsis', 'user', NULL, ?, ?, ?, ?, '', NULL, 'from-emerald-950 via-teal-950 to-black', 1, 1, 0, 0, 0, 0, ?, ?, ?)
    `).run(sid, mtype, mtype === 'text' ? null : m.media_url, cap, cap, m.id, now + 24 * 3_600_000, now);
    broadcast({ type: 'stories_updated' });
    return res.status(201).json({ ok: true, story_id: sid });
  }
  const targetThreadId = req.body?.target_thread_id;
  const thread = db.prepare('SELECT * FROM chat_threads WHERE id = ?').get(targetThreadId);
  if (!thread) return res.status(404).json({ error: 'Thread tujuan tidak ditemukan' });
  const newMsgId = uid('msg');
  const text = m.media_type === 'sticker' ? m.body : `[Diteruskan] ${m.body}`;
  db.prepare(`
    INSERT INTO chat_messages (
      id, thread_id, sender_type, persona_id, body, media_type, media_url, ref_post_id,
      reactions_json, psych_tag, tick_status, status, deliver_at, delivered_at, created_at
    ) VALUES (?, ?, 'user', NULL, ?, ?, ?, ?, '[]', '', 'delivered', 'delivered', ?, ?, ?)
  `).run(newMsgId, thread.id, text, m.media_type, m.media_url, m.ref_post_id, now, now, now);
  bumpThreadActivityAndStreak(db, thread, now);
  broadcast({ type: 'chat_updated', thread_id: thread.id });
  res.status(201).json({ ok: true, message_id: newMsgId, thread_id: thread.id });
});

app.post('/api/chats/:threadId/archive', (req, res) => {
  const db = getDb();
  const t = db.prepare('SELECT * FROM chat_threads WHERE id = ?').get(req.params.threadId);
  if (!t) return res.status(404).json({ error: 'Thread tidak ditemukan' });
  const next = t.archived ? 0 : 1;
  db.prepare('UPDATE chat_threads SET archived = ? WHERE id = ?').run(next, t.id);
  broadcast({ type: 'chat_updated', thread_id: t.id });
  res.json({ ok: true, archived: Boolean(next) });
});

app.get('/api/voice-notes', (_req, res) => {
  const db = getDb();
  const pMap = getPersonaMap(db);
  const rows = db.prepare(`
    SELECT m.*, t.title as thread_title, t.avatar_gradient as thread_gradient, t.initials as thread_initials
    FROM chat_messages m
    JOIN chat_threads t ON t.id = m.thread_id
    WHERE m.media_type = 'audio' AND m.status = 'delivered'
    ORDER BY m.created_at DESC LIMIT 40
  `).all().map((m) => ({
    ...m,
    persona: m.persona_id ? pMap[m.persona_id] || null : null,
  }));
  res.json({ voice_notes: rows });
});

// Chatarsis 2026: Favorite, Disappearing, Clear, Delete, Read-All, Bulk-Delete, Poll Vote, View-Once, Schedule Cancel
app.post('/api/chats/:threadId/favorite', (req, res) => {
  const db = getDb();
  const t = db.prepare('SELECT * FROM chat_threads WHERE id = ?').get(req.params.threadId);
  if (!t) return res.status(404).json({ error: 'Thread tidak ditemukan' });
  const next = t.is_favorite ? 0 : 1;
  db.prepare('UPDATE chat_threads SET is_favorite = ? WHERE id = ?').run(next, t.id);
  broadcast({ type: 'chat_updated', thread_id: t.id });
  res.json({ ok: true, is_favorite: Boolean(next) });
});

app.patch('/api/chats/:threadId/disappearing', (req, res) => {
  const db = getDb();
  const t = db.prepare('SELECT * FROM chat_threads WHERE id = ?').get(req.params.threadId);
  if (!t) return res.status(404).json({ error: 'Thread tidak ditemukan' });
  const allowed = new Set([0, 86400, 604800, 7776000]);
  const val = Number(req.body?.disappearing_sec || 0);
  const next = allowed.has(val) ? val : 0;
  db.prepare('UPDATE chat_threads SET disappearing_sec = ? WHERE id = ?').run(next, t.id);
  broadcast({ type: 'chat_updated', thread_id: t.id });
  res.json({ ok: true, disappearing_sec: next });
});

app.post('/api/chats/:threadId/clear', (req, res) => {
  const db = getDb();
  const t = db.prepare('SELECT * FROM chat_threads WHERE id = ?').get(req.params.threadId);
  if (!t) return res.status(404).json({ error: 'Thread tidak ditemukan' });
  const keepStarred = Boolean(req.body?.keep_starred);
  if (keepStarred) {
    db.prepare(`DELETE FROM chat_messages WHERE thread_id = ? AND starred = 0`).run(t.id);
  } else {
    db.prepare(`DELETE FROM chat_messages WHERE thread_id = ?`).run(t.id);
  }
  db.prepare(`DELETE FROM mcp_queue WHERE thread_id = ? AND status = 'pending'`).run(t.id);
  db.prepare(`UPDATE chat_threads SET unread_count = 0 WHERE id = ?`).run(t.id);
  broadcast({ type: 'chat_updated', thread_id: t.id });
  res.json({ ok: true });
});

app.delete('/api/chats/:threadId', (req, res) => {
  const db = getDb();
  const t = db.prepare('SELECT * FROM chat_threads WHERE id = ?').get(req.params.threadId);
  if (!t) return res.status(404).json({ error: 'Thread tidak ditemukan' });
  if (t.id === 'thread_self' || t.id === 'thread_dopamind_ai' || t.id === 'thread_antigravity') {
    db.prepare('DELETE FROM chat_messages WHERE thread_id = ?').run(t.id);
    db.prepare(`UPDATE chat_threads SET unread_count = 0 WHERE id = ?`).run(t.id);
    broadcast({ type: 'chat_updated', thread_id: t.id });
    return res.json({ ok: true, cleared: true });
  }
  db.prepare('DELETE FROM mcp_queue WHERE thread_id = ?').run(t.id);
  db.prepare('DELETE FROM chat_threads WHERE id = ?').run(t.id);
  broadcast({ type: 'chat_updated', thread_id: t.id });
  res.json({ ok: true, deleted: true });
});

app.post('/api/chats/read-all', (_req, res) => {
  const db = getDb();
  db.prepare(`UPDATE chat_threads SET unread_count = 0 WHERE app = 'chatarsis'`).run();
  broadcast({ type: 'chat_updated' });
  res.json({ ok: true });
});

app.post('/api/messages/bulk-delete', (req, res) => {
  const db = getDb();
  const ids = Array.isArray(req.body?.ids) ? req.body.ids.filter(Boolean).slice(0, 100) : [];
  if (ids.length === 0) return res.status(400).json({ error: 'Tidak ada pesan yang dipilih.' });
  const forEveryone = Boolean(req.body?.for_everyone);
  const touched = new Set();
  for (const id of ids) {
    const m = db.prepare('SELECT * FROM chat_messages WHERE id = ?').get(id);
    if (!m) continue;
    touched.add(m.thread_id);
    if (forEveryone && m.sender_type === 'user') {
      db.prepare(`UPDATE chat_messages SET deleted = 1, body = '', media_url = NULL, media_type = 'text' WHERE id = ?`).run(id);
    } else {
      db.prepare('DELETE FROM chat_messages WHERE id = ?').run(id);
      db.prepare('DELETE FROM mcp_queue WHERE target_id = ?').run(id);
    }
  }
  for (const tid of touched) broadcast({ type: 'chat_updated', thread_id: tid });
  res.json({ ok: true, count: ids.length });
});

app.post('/api/messages/:id/vote', (req, res) => {
  const db = getDb();
  const m = db.prepare('SELECT * FROM chat_messages WHERE id = ?').get(req.params.id);
  if (!m || m.media_type !== 'poll') return res.status(404).json({ error: 'Polling tidak ditemukan.' });
  const idx = Number(req.body?.option_index);
  const meta = safeParseJson(m.meta_json, {});
  if (!Array.isArray(meta.options) || !meta.options[idx]) return res.status(400).json({ error: 'Pilihan tidak valid.' });
  const votes = Array.isArray(meta.options[idx].votes) ? meta.options[idx].votes : [];
  const hasUser = votes.includes('user');
  meta.options[idx].votes = hasUser ? votes.filter((v) => v !== 'user') : [...votes, 'user'];
  db.prepare('UPDATE chat_messages SET meta_json = ? WHERE id = ?').run(JSON.stringify(meta), m.id);
  broadcast({ type: 'chat_updated', thread_id: m.thread_id });
  res.json({ ok: true, meta });
});

app.post('/api/messages/:id/open-view-once', (req, res) => {
  const db = getDb();
  const m = db.prepare('SELECT * FROM chat_messages WHERE id = ?').get(req.params.id);
  if (!m) return res.status(404).json({ error: 'Pesan tidak ditemukan' });
  db.prepare('UPDATE chat_messages SET view_once_opened = 1 WHERE id = ?').run(m.id);
  broadcast({ type: 'chat_updated', thread_id: m.thread_id });
  res.json({ ok: true });
});

app.post('/api/messages/:id/cancel-schedule', (req, res) => {
  const db = getDb();
  const m = db.prepare(`SELECT * FROM chat_messages WHERE id = ? AND sender_type = 'user' AND status = 'scheduled'`).get(req.params.id);
  if (!m) return res.status(404).json({ error: 'Pesan terjadwal tidak ditemukan' });
  db.prepare('DELETE FROM chat_messages WHERE id = ?').run(m.id);
  broadcast({ type: 'chat_updated', thread_id: m.thread_id });
  res.json({ ok: true });
});

// Communities CRUD
app.get('/api/communities', (_req, res) => {
  const db = getDb();
  const rows = db.prepare('SELECT * FROM communities WHERE active = 1 ORDER BY created_at DESC').all();
  const communities = rows.map((c) => {
    const groups = db
      .prepare(`SELECT * FROM chat_threads WHERE community_id = ? ORDER BY CASE WHEN thread_type = 'community_announce' THEN 0 ELSE 1 END, last_message_at DESC`)
      .all(c.id)
      .map((g) => {
        const last = db.prepare(`SELECT body, sender_type, created_at FROM chat_messages WHERE thread_id = ? AND status = 'delivered' ORDER BY created_at DESC LIMIT 1`).get(g.id);
        return { ...g, member_ids: safeParseJson(g.member_ids_json, []), last_message: last || null };
      });
    return { ...c, groups };
  });
  res.json({ communities });
});

app.post('/api/communities', (req, res) => {
  const db = getDb();
  const name = String(req.body?.name || '').trim().slice(0, 100);
  const description = String(req.body?.description || '').trim().slice(0, 2048);
  if (!name) return res.status(400).json({ error: 'Nama komunitas wajib diisi.' });
  const now = Date.now();
  const cid = uid('comm');
  const initials = name.split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() || '').join('') || 'KM';
  db.prepare(`
    INSERT INTO communities (id, name, description, avatar_gradient, initials, active, allow_member_add, allow_member_groups, created_at)
    VALUES (?, ?, ?, 'from-emerald-700 via-teal-800 to-zinc-950', ?, 1, 0, 1, ?)
  `).run(cid, name, description || 'Ruang komunitas untuk koordinasi grup dan pengumuman.', initials, now);

  const annId = uid('grp_ann');
  const genId = uid('grp_gen');
  const insT = db.prepare(`
    INSERT INTO chat_threads (
      id, app, kind, thread_type, community_id, title, description, persona_id, member_ids_json,
      avatar_gradient, initials, pinned, archived, unread_count, streak_count, last_message_at, created_at
    ) VALUES (?, 'chatarsis', 'group', ?, ?, ?, ?, NULL, '[]', ?, ?, 0, 0, 0, 0, ?, ?)
  `);
  insT.run(annId, 'community_announce', cid, 'Pengumuman', `Saluran pengumuman komunitas ${name}.`, 'from-emerald-700 via-emerald-900 to-zinc-950', 'PG', now, now);
  insT.run(genId, 'community_group', cid, 'Umum', `Grup diskusi umum komunitas ${name}.`, 'from-zinc-700 via-slate-800 to-zinc-950', 'UM', now - 1000, now - 1000);

  const insSys = db.prepare(`
    INSERT INTO chat_messages (
      id, thread_id, sender_type, persona_id, body, media_type, reactions_json, psych_tag, tick_status, status, deliver_at, delivered_at, created_at
    ) VALUES (?, ?, 'system', NULL, ?, 'text', '[]', '', 'read', 'delivered', ?, ?, ?)
  `);
  insSys.run(uid('msg'), annId, `Selamat datang di komunitas "${name}". Gunakan ruang ini untuk mengirim pengumuman penting.`, now, now, now);
  insSys.run(uid('msg'), genId, `Selamat datang di grup Umum (${name}). Semua anggota dapat berdiskusi di sini.`, now, now, now);

  broadcast({ type: 'chat_updated' });
  res.status(201).json({ ok: true, id: cid, announce_thread_id: annId, general_thread_id: genId });
});

app.patch('/api/communities/:id', (req, res) => {
  const db = getDb();
  const c = db.prepare('SELECT * FROM communities WHERE id = ?').get(req.params.id);
  if (!c) return res.status(404).json({ error: 'Komunitas tidak ditemukan.' });
  const name = req.body?.name !== undefined ? String(req.body.name).trim().slice(0, 100) : c.name;
  const desc = req.body?.description !== undefined ? String(req.body.description).trim().slice(0, 2048) : c.description;
  const allowAdd = req.body?.allow_member_add !== undefined ? (req.body.allow_member_add ? 1 : 0) : c.allow_member_add;
  const allowGroups = req.body?.allow_member_groups !== undefined ? (req.body.allow_member_groups ? 1 : 0) : c.allow_member_groups;
  db.prepare(`UPDATE communities SET name = ?, description = ?, allow_member_add = ?, allow_member_groups = ? WHERE id = ?`)
    .run(name, desc, allowAdd, allowGroups, c.id);
  if (allowAdd !== c.allow_member_add || allowGroups !== c.allow_member_groups) {
    const ann = db.prepare(`SELECT id FROM chat_threads WHERE community_id = ? AND thread_type = 'community_announce' LIMIT 1`).get(c.id);
    if (ann) {
      const now = Date.now();
      const note = `Anda mengubah pengaturan komunitas (${allowAdd ? 'semua anggota boleh menambah anggota' : 'hanya admin yang boleh menambah anggota'}).`;
      db.prepare(`
        INSERT INTO chat_messages (
          id, thread_id, sender_type, persona_id, body, media_type, reactions_json, psych_tag, tick_status, status, deliver_at, delivered_at, created_at
        ) VALUES (?, ?, 'system', NULL, ?, 'text', '[]', '', 'read', 'delivered', ?, ?, ?)
      `).run(uid('msg'), ann.id, note, now, now, now);
      db.prepare('UPDATE chat_threads SET last_message_at = ? WHERE id = ?').run(now, ann.id);
    }
  }
  broadcast({ type: 'chat_updated' });
  res.json({ ok: true, community: db.prepare('SELECT * FROM communities WHERE id = ?').get(c.id) });
});

app.post('/api/communities/:id/groups', (req, res) => {
  const db = getDb();
  const c = db.prepare('SELECT * FROM communities WHERE id = ?').get(req.params.id);
  if (!c) return res.status(404).json({ error: 'Komunitas tidak ditemukan.' });
  const existingId = String(req.body?.thread_id || '').trim();
  if (existingId) {
    const t = db.prepare('SELECT * FROM chat_threads WHERE id = ?').get(existingId);
    if (!t) return res.status(404).json({ error: 'Grup tidak ditemukan.' });
    db.prepare('UPDATE chat_threads SET community_id = ? WHERE id = ?').run(c.id, t.id);
    broadcast({ type: 'chat_updated' });
    return res.json({ ok: true, thread_id: t.id });
  }
  const title = String(req.body?.title || '').trim();
  if (!title) return res.status(400).json({ error: 'Nama grup wajib diisi.' });
  const memberIds = Array.isArray(req.body?.member_ids) ? req.body.member_ids.filter(Boolean) : [];
  const now = Date.now();
  const tid = uid('grp');
  db.prepare(`
    INSERT INTO chat_threads (
      id, app, kind, thread_type, community_id, title, description, persona_id, member_ids_json,
      avatar_gradient, initials, pinned, archived, unread_count, streak_count, last_message_at, created_at
    ) VALUES (?, 'chatarsis', 'group', 'community_group', ?, ?, ?, NULL, ?, 'from-teal-700 via-emerald-900 to-zinc-950', ?, 0, 0, 0, 0, ?, ?)
  `).run(tid, c.id, title, `Bagian dari komunitas ${c.name}.`, JSON.stringify(memberIds), title.slice(0, 2).toUpperCase(), now, now);
  broadcast({ type: 'chat_updated' });
  res.status(201).json({ ok: true, thread_id: tid });
});

app.delete('/api/communities/:id/groups/:threadId', (req, res) => {
  const db = getDb();
  const c = db.prepare('SELECT * FROM communities WHERE id = ?').get(req.params.id);
  const t = db.prepare('SELECT * FROM chat_threads WHERE id = ? AND community_id = ?').get(req.params.threadId, req.params.id);
  if (!c || !t) return res.status(404).json({ error: 'Grup tidak ditemukan di komunitas ini.' });
  db.prepare(`UPDATE chat_threads SET community_id = NULL, thread_type = 'chat' WHERE id = ?`).run(t.id);
  const ann = db.prepare(`SELECT id FROM chat_threads WHERE community_id = ? AND thread_type = 'community_announce' LIMIT 1`).get(c.id);
  if (ann) {
    const now = Date.now();
    db.prepare(`
      INSERT INTO chat_messages (
        id, thread_id, sender_type, persona_id, body, media_type, reactions_json, psych_tag, tick_status, status, deliver_at, delivered_at, created_at
      ) VALUES (?, ?, 'system', NULL, ?, 'text', '[]', '', 'read', 'delivered', ?, ?, ?)
    `).run(uid('msg'), ann.id, `Anda menonaktifkan grup "${t.title}".`, now, now, now);
    db.prepare('UPDATE chat_threads SET last_message_at = ? WHERE id = ?').run(now, ann.id);
  }
  broadcast({ type: 'chat_updated' });
  res.json({ ok: true });
});

app.post('/api/communities/:id/deactivate', (req, res) => {
  const db = getDb();
  const c = db.prepare('SELECT * FROM communities WHERE id = ?').get(req.params.id);
  if (!c) return res.status(404).json({ error: 'Komunitas tidak ditemukan.' });
  const now = Date.now();
  const groups = db.prepare('SELECT id FROM chat_threads WHERE community_id = ?').all(c.id);
  db.prepare('UPDATE communities SET active = 0 WHERE id = ?').run(c.id);
  for (const g of groups) {
    db.prepare(`UPDATE chat_threads SET community_id = NULL, thread_type = 'chat', last_message_at = ? WHERE id = ?`).run(now, g.id);
    db.prepare(`
      INSERT INTO chat_messages (
        id, thread_id, sender_type, persona_id, body, media_type, reactions_json, psych_tag, tick_status, status, deliver_at, delivered_at, created_at
      ) VALUES (?, ?, 'system', NULL, ?, 'text', '[]', '', 'read', 'delivered', ?, ?, ?)
    `).run(uid('msg'), g.id, `Anda menonaktifkan komunitas "${c.name}".`, now, now, now);
  }
  broadcast({ type: 'chat_updated' });
  res.json({ ok: true });
});

// Calls CRUD
app.get('/api/calls', (_req, res) => {
  const db = getDb();
  res.json({ calls: db.prepare('SELECT * FROM call_logs ORDER BY created_at DESC LIMIT 60').all() });
});

app.post('/api/calls', (req, res) => {
  const db = getDb();
  const displayName = String(req.body?.display_name || 'Kontak').trim();
  const callType = req.body?.call_type === 'video' ? 'video' : 'voice';
  const direction = req.body?.direction === 'incoming' ? 'incoming' : 'outgoing';
  const status = ['answered', 'missed', 'scheduled'].includes(req.body?.status) ? req.body.status : 'answered';
  const now = Date.now();
  const id = uid('call');
  db.prepare(`
    INSERT INTO call_logs (id, thread_id, persona_id, display_name, initials, avatar_gradient, call_type, direction, status, duration_sec, scheduled_at, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    req.body?.thread_id || null,
    req.body?.persona_id || null,
    displayName,
    String(req.body?.initials || displayName.slice(0, 2).toUpperCase()),
    String(req.body?.avatar_gradient || 'from-emerald-700 to-teal-950'),
    callType,
    direction,
    status,
    Math.max(0, Number(req.body?.duration_sec || 0)),
    req.body?.scheduled_at ? Number(req.body.scheduled_at) : null,
    now
  );
  res.status(201).json({ ok: true, call: db.prepare('SELECT * FROM call_logs WHERE id = ?').get(id) });
});

app.delete('/api/calls', (_req, res) => {
  const db = getDb();
  db.prepare('DELETE FROM call_logs').run();
  res.json({ ok: true });
});

// Dopamind AI Neutral Writing Help
app.post('/api/dopamind-ai/writing-help', async (req, res) => {
  const db = getDb();
  const out = await generateNeutralWritingHelp(db, String(req.body?.draft || ''));
  res.json(out);
});

// Notifications
app.get('/api/notifications', (_req, res) => {
  const db = getDb();
  const pMap = getPersonaMap(db);
  const rows = db
    .prepare('SELECT * FROM notifications ORDER BY created_at DESC LIMIT 60')
    .all()
    .map((n) => ({ ...n, persona: n.actor_persona_id ? pMap[n.actor_persona_id] || null : null }));
  res.json({ notifications: rows });
});

app.post('/api/notifications/read-all', (_req, res) => {
  const db = getDb();
  db.prepare('UPDATE notifications SET read = 1 WHERE read = 0').run();
  broadcast({ type: 'notifications_updated' });
  res.json({ ok: true });
});

// Telemetry & MCP Queue Inspector
app.get('/api/analytics', (_req, res) => {
  const db = getDb();
  const telemetry = db.prepare('SELECT * FROM telemetry ORDER BY created_at DESC LIMIT 50').all().map((t) => ({
    ...t,
    patterns: safeParseJson(t.patterns_json, []),
    domain_label: domainLabel(t.domain),
  }));
  const byDomain = db
    .prepare('SELECT domain, COUNT(*) as count, AVG(ego_heat) as avg_heat FROM telemetry GROUP BY domain ORDER BY count DESC')
    .all()
    .map((d) => ({ ...d, label: domainLabel(d.domain), avg_heat: Math.round(d.avg_heat || 0) }));
  const personaStats = db
    .prepare(`
      SELECT p.id, p.display_name, p.short_label, p.accent_color,
        (SELECT COUNT(*) FROM comments c WHERE c.persona_id = p.id AND c.status = 'delivered') +
        (SELECT COUNT(*) FROM chat_messages m WHERE m.persona_id = p.id AND m.status = 'delivered') as delivered_count
      FROM personas p
      ORDER BY delivered_count DESC
    `)
    .all();

  const patternCounts = {};
  for (const t of telemetry) {
    for (const pat of t.patterns) {
      patternCounts[pat] = (patternCounts[pat] || 0) + 1;
    }
  }
  const topPatterns = Object.entries(patternCounts)
    .map(([pattern, count]) => ({ pattern, label: patternLabel(pattern), count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 8);

  const postsCount = db.prepare('SELECT app, COUNT(*) as c FROM posts GROUP BY app').all();
  const evaluation = computeUserEvaluation(db);
  const tokRows = db.prepare('SELECT * FROM token_usage ORDER BY created_at DESC LIMIT 30').all();
  const tokBySource = db
    .prepare('SELECT source, COUNT(*) as calls, COALESCE(SUM(input_tokens), 0) as input_tokens, COALESCE(SUM(output_tokens), 0) as output_tokens, COALESCE(SUM(total_tokens), 0) as total_tokens FROM token_usage GROUP BY source ORDER BY total_tokens DESC')
    .all();
  const tokSummary = db
    .prepare('SELECT COUNT(*) as total_calls, COALESCE(SUM(total_tokens), 0) as total_tokens, COALESCE(SUM(CASE WHEN is_estimated = 1 THEN 1 ELSE 0 END), 0) as estimated_calls, COALESCE(SUM(CASE WHEN is_estimated = 0 THEN 1 ELSE 0 END), 0) as exact_calls FROM token_usage')
    .get();

  res.json({
    overview: getOverviewState(db),
    by_domain: byDomain,
    top_patterns: topPatterns,
    persona_stats: personaStats,
    recent_telemetry: telemetry.slice(0, 15),
    posts_count: postsCount,
    evaluation,
    token_stats: {
      ...tokSummary,
      mcp_tokens: tokBySource.find((x) => x.source === 'mcp_antigravity')?.total_tokens || 0,
      omniroute_tokens: tokBySource.find((x) => x.source === 'omniroute')?.total_tokens || 0,
      by_source: tokBySource,
      recent_logs: tokRows.slice(0, 12),
    },
  });
});

app.get('/api/queue', (_req, res) => {
  const db = getDb();
  const pMap = getPersonaMap(db);
  const mcpPending = db
    .prepare(`SELECT * FROM mcp_queue WHERE status = 'pending' ORDER BY created_at DESC LIMIT 40`)
    .all()
    .map((q) => ({ ...q, payload: safeParseJson(q.payload_json, {}) }));
  const scheduledComments = db
    .prepare(`SELECT * FROM comments WHERE status = 'scheduled' ORDER BY deliver_at ASC LIMIT 40`)
    .all()
    .map((c) => ({ ...c, kind: 'comment', persona: c.persona_id ? pMap[c.persona_id] || null : null }));
  const scheduledMessages = db
    .prepare(`SELECT * FROM chat_messages WHERE status = 'scheduled' ORDER BY deliver_at ASC LIMIT 40`)
    .all()
    .map((m) => ({ ...m, kind: 'chat_message', persona: m.persona_id ? pMap[m.persona_id] || null : null }));
  const scheduledReactions = db
    .prepare(`SELECT * FROM reactions WHERE status = 'scheduled' ORDER BY deliver_at ASC LIMIT 40`)
    .all()
    .map((r) => ({ ...r, persona: r.persona_id ? pMap[r.persona_id] || null : null }));

  res.json({
    mcp_pending: mcpPending,
    scheduled_items: [...scheduledComments, ...scheduledMessages, ...scheduledReactions].sort(
      (a, b) => a.deliver_at - b.deliver_at
    ),
    overview: getOverviewState(db),
  });
});

app.post('/api/world/request-dialogue', (req, res) => {
  const db = getDb();
  const now = Date.now();
  const queueId = uid('mcpq');
  const topic = String(req.body?.topic || 'Debat spontan antar-warga lintas topik (karier, AI/gadget, FOMO belanja, relasi/batas diri, kesehatan tidur, belajar, hobi, keuangan, olahraga, dan makna hidup)').trim();
  const targetApp = ['tiktoxin', 'miragram', 'chatarsis'].includes(req.body?.app) ? req.body.app : 'tiktoxin';
  const payload = { topic, app: targetApp, requested_by: 'user_pulse' };
  db.prepare(`
    INSERT INTO mcp_queue (id, event_type, app, target_id, thread_id, payload_json, status, created_at)
    VALUES (?, 'autonomous_world_pulse', ?, ?, NULL, ?, 'pending', ?)
  `).run(queueId, targetApp, queueId, JSON.stringify(payload), now);
  broadcast({ type: 'state_updated' });
  res.status(201).json({ ok: true, queue_id: queueId, topic, app: targetApp });
});

app.post('/api/queue/flush-now', (_req, res) => {
  const db = getDb();
  const now = Date.now();
  db.prepare(`UPDATE comments SET deliver_at = ? WHERE status = 'scheduled'`).run(now);
  db.prepare(`UPDATE chat_messages SET deliver_at = ? WHERE status = 'scheduled'`).run(now);
  db.prepare(`UPDATE reactions SET deliver_at = ? WHERE status = 'scheduled'`).run(now);
  const delivered = runDeliveryTick(db);
  res.json({ ok: true, delivered });
});

app.post('/api/reset-seed', requireLoopback, (_req, res) => {
  const db = getDb();
  const tables = ['comments', 'reactions', 'chat_messages', 'chat_threads', 'notifications', 'telemetry', 'mcp_queue', 'stories', 'posts'];
  for (const t of tables) db.exec(`DELETE FROM ${t}`);
  seedSampleWorld(db);
  seedAutonomousDebates(db);
  seedMultiDomainWorld(db);
  upgradeSeedStoriesAndMusic(db);
  seedAuthenticSocialPosts(db);
  seedPerAppThreadsAndReposts(db);
  upgradeMetricsDiversityAndTrimDms(db);
  seedStreaksAnd2026Parity(db);
  migratePerAppStoriesAndStrictStreaks(db);
  seedExpandedCommunity(db);
  seedRealSocialEmbeds(db);
  syncDownloadedLibraryToDb(db);
  broadcast({ type: 'full_refresh' });
  res.json({ ok: true });
});

app.get('/api/weekly-wrapped', (_req, res) => {
  const db = getDb();
  const now = new Date();
  const day = now.getDay(); // 0 = Sunday, 6 = Saturday
  const weekAgo = Date.now() - 7 * 86_400_000;

  const evalAll = computeUserEvaluation(db);
  const weekPosts = db
    .prepare(`SELECT id, app, domain, ego_heat, psych_patterns_json, created_at FROM posts WHERE author_type = 'user' AND created_at >= ?`)
    .all(weekAgo);
  const fallbackPosts =
    weekPosts.length > 0
      ? weekPosts
      : db.prepare(`SELECT id, app, domain, ego_heat, psych_patterns_json, created_at FROM posts WHERE author_type = 'user' ORDER BY created_at DESC LIMIT 20`).all();

  const avgHeat = fallbackPosts.length
    ? Math.round(fallbackPosts.reduce((s, p) => s + (p.ego_heat || 0), 0) / fallbackPosts.length)
    : 0;

  const domainMap = {};
  for (const p of fallbackPosts) {
    domainMap[p.domain] = (domainMap[p.domain] || 0) + 1;
  }
  const topDomains = Object.entries(domainMap)
    .map(([d, count]) => ({ domain: d, label: domainLabel(d), count }))
    .sort((a, b) => b.count - a.count);

  const topVoices = db
    .prepare(`
      SELECT p.id, p.display_name, p.handle, p.accent_color, p.initials, p.avatar_gradient,
        (SELECT COUNT(*) FROM comments c WHERE c.persona_id = p.id AND c.status = 'delivered') +
        (SELECT COUNT(*) FROM chat_messages m WHERE m.persona_id = p.id AND m.status = 'delivered') as count
      FROM personas p
      WHERE p.id NOT IN ('antigravity', 'dopamind_ai')
      ORDER BY count DESC
      LIMIT 4
    `)
    .all();

  const sharpestComment = db
    .prepare(`
      SELECT c.body, p.display_name, p.handle
      FROM comments c
      JOIN personas p ON p.id = c.persona_id
      WHERE c.status = 'delivered' AND LENGTH(c.body) >= 35
      ORDER BY c.likes_count DESC, c.created_at DESC
      LIMIT 1
    `)
    .get();

  const peakHour = [...evalAll.word_stats.hour_histogram].sort((a, b) => b.count - a.count)[0];
  const weekNum = Math.ceil(((now - new Date(now.getFullYear(), 0, 1)) / 86_400_000 + 1) / 7);
  const weekKey = `${now.getFullYear()}-W${weekNum}`;
  const lastSeenWeek = getSetting(db, 'last_wrapped_seen_week', '');

  const personaTitle =
    avgHeat >= 72
      ? 'Api Tinggi — Perlu Rem'
      : avgHeat >= 50
        ? 'Pendaki Realitas'
        : avgHeat >= 30
          ? 'Pengamat Tenang'
          : 'Kaki di Tanah';

  const tokenSum = db.prepare(`SELECT COALESCE(SUM(total_tokens), 0) as total FROM token_usage`).get().total;

  res.json({
    week_key: weekKey,
    week_label: `Pekan ${weekNum}, ${now.getFullYear()}`,
    is_sunday: day === 0,
    is_weekend: day === 0 || day === 6,
    has_unseen_recap: (day === 0 || day === 6) && lastSeenWeek !== weekKey,
    persona_title: personaTitle,
    avg_ego_heat: avgHeat,
    entries_count: evalAll.word_stats.total_entries,
    total_words: evalAll.word_stats.total_words,
    total_sentences: evalAll.word_stats.total_sentences,
    ego_word_count: evalAll.word_stats.ego_word_count,
    reflection_word_count: evalAll.word_stats.reflection_word_count,
    top_words: evalAll.word_stats.top_words.slice(0, 6),
    peak_hour: peakHour?.count > 0 ? peakHour.hour : null,
    right_count: evalAll.balance.right_count,
    wrong_count: evalAll.balance.wrong_count,
    top_wrong_reason: evalAll.balance.wrong_reasons[0]?.label || 'Tidak ada pola dominan',
    top_domains: topDomains,
    top_voices: topVoices,
    sharpest_comment: sharpestComment || null,
    total_tokens: tokenSum,
  });
});

app.post('/api/weekly-wrapped/seen', (req, res) => {
  const db = getDb();
  if (req.body?.week_key) setSetting(db, 'last_wrapped_seen_week', String(req.body.week_key));
  res.json({ ok: true });
});

app.get('/api/export', requireLoopback, (_req, res) => {
  const db = getDb();
  const data = {
    exported_at: new Date().toISOString(),
    posts: db.prepare('SELECT * FROM posts ORDER BY created_at DESC').all(),
    comments: db.prepare('SELECT * FROM comments ORDER BY created_at ASC').all(),
    chat_threads: db.prepare('SELECT * FROM chat_threads').all(),
    chat_messages: db.prepare('SELECT * FROM chat_messages ORDER BY created_at ASC').all(),
    telemetry: db.prepare('SELECT * FROM telemetry ORDER BY created_at DESC').all(),
  };
  res.setHeader('Content-Disposition', 'attachment; filename="dopamind-journal.json"');
  res.json(data);
});

// Background delivery ticker (turns scheduled comments/reactions/messages live organically)
export function runDeliveryTick(db = getDb()) {
  const now = Date.now();
  let changed = 0;
  const touchedPosts = new Set();
  const touchedThreads = new Set();

  // 1) Deliver scheduled comments (time-anchored to deliver_at for authentic offline catch-up)
  const dueComments = db
    .prepare(`SELECT * FROM comments WHERE status = 'scheduled' AND deliver_at <= ?`)
    .all(now);
  for (const c of dueComments) {
    const effectiveTs = Math.min(now, Number(c.deliver_at) || now);
    db.prepare(`UPDATE comments SET status = 'delivered', delivered_at = ?, created_at = ? WHERE id = ?`).run(effectiveTs, effectiveTs, c.id);
    const p = db.prepare('SELECT display_name FROM personas WHERE id = ?').get(c.persona_id);
    const post = db.prepare('SELECT app FROM posts WHERE id = ?').get(c.post_id);
    if (post) {
      const parentComment = c.parent_id
        ? db.prepare('SELECT author_type FROM comments WHERE id = ?').get(c.parent_id)
        : null;
      const isReplyToUser = parentComment?.author_type === 'user';
      const previewText = isReplyToUser
        ? `${p?.display_name || 'Seseorang'} membalas komentarmu: ${c.body.slice(0, 72)}`
        : `${p?.display_name || 'Seseorang'}: ${c.body.slice(0, 72)}`;
      db.prepare(`
        INSERT INTO notifications (id, app, type, actor_persona_id, target_type, target_id, preview, read, created_at)
        VALUES (?, ?, 'comment', ?, 'post', ?, ?, 0, ?)
      `).run(uid('n'), post.app, c.persona_id, c.post_id, previewText, effectiveTs);
      touchedPosts.add(c.post_id);
    }
    changed++;
  }

  // 2) Deliver scheduled reactions (like/repost/share/save/seen_ignore)
  const dueReactions = db
    .prepare(`SELECT * FROM reactions WHERE status = 'scheduled' AND deliver_at <= ?`)
    .all(now);
  for (const r of dueReactions) {
    const effectiveTs = Math.min(now, Number(r.deliver_at) || now);
    db.prepare(`UPDATE reactions SET status = 'delivered', delivered_at = ? WHERE id = ?`).run(effectiveTs, r.id);
    if (r.target_type === 'post') {
      const post = db.prepare('SELECT app FROM posts WHERE id = ?').get(r.target_id);
      const p = db.prepare('SELECT display_name FROM personas WHERE id = ?').get(r.persona_id);
      if (post) {
        if (r.kind === 'like') {
          db.prepare('UPDATE posts SET likes_count = likes_count + 1 WHERE id = ?').run(r.target_id);
          db.prepare(`
            INSERT INTO notifications (id, app, type, actor_persona_id, target_type, target_id, preview, read, created_at)
            VALUES (?, ?, 'like', ?, 'post', ?, ?, 0, ?)
          `).run(uid('n'), post.app, r.persona_id, r.target_id, `${p?.display_name || 'Seseorang'} menyukai postinganmu`, effectiveTs);
        } else if (r.kind === 'repost') {
          db.prepare('UPDATE posts SET reposts_count = reposts_count + 1 WHERE id = ?').run(r.target_id);
          db.prepare(`
            INSERT INTO notifications (id, app, type, actor_persona_id, target_type, target_id, preview, read, created_at)
            VALUES (?, ?, 'repost', ?, 'post', ?, ?, 0, ?)
          `).run(uid('n'), post.app, r.persona_id, r.target_id, `${p?.display_name || 'Seseorang'} merepost postinganmu`, effectiveTs);
        } else if (r.kind === 'share') {
          db.prepare('UPDATE posts SET shares_count = shares_count + 1 WHERE id = ?').run(r.target_id);
        } else if (r.kind === 'seen_ignore') {
          db.prepare('UPDATE posts SET views_count = views_count + 1 WHERE id = ?').run(r.target_id);
        }
        touchedPosts.add(r.target_id);
      }
    }
    changed++;
  }

  // 3) Flip user messages to 'read' (blue ticks) when a persona starts typing (within 25s of reply delivery!)
  const soonTyping = db
    .prepare(`SELECT DISTINCT thread_id FROM chat_messages WHERE sender_type = 'persona' AND status = 'scheduled' AND deliver_at > ? AND deliver_at <= ?`)
    .all(now, now + 25_000);
  for (const st of soonTyping) {
    const upd = db
      .prepare(`UPDATE chat_messages SET tick_status = 'read' WHERE thread_id = ? AND sender_type = 'user' AND tick_status != 'read'`)
      .run(st.thread_id);
    if (upd.changes > 0) touchedThreads.add(st.thread_id);
  }

  // 4) Deliver scheduled messages (supports both user-scheduled messages and authentic mid-offline persona replies)
  const dueMessages = db
    .prepare(`SELECT * FROM chat_messages WHERE status = 'scheduled' AND deliver_at <= ?`)
    .all(now);
  for (const m of dueMessages) {
    const effectiveTs = Math.min(now, Number(m.deliver_at) || now);
    if (m.sender_type === 'user') {
      db.prepare(`UPDATE chat_messages SET status = 'delivered', delivered_at = ?, created_at = ?, tick_status = 'delivered' WHERE id = ?`).run(effectiveTs, effectiveTs, m.id);
      const th = db.prepare('SELECT * FROM chat_threads WHERE id = ?').get(m.thread_id);
      if (th) {
        db.prepare('UPDATE chat_threads SET last_message_at = MAX(last_message_at, ?) WHERE id = ?').run(effectiveTs, th.id);
        if (th.thread_type !== 'self' && th.id !== 'thread_self' && th.thread_type !== 'channel') {
          const analysis = analyzePsychology(m.body || '', { app: th.app || 'chatarsis', mediaType: m.media_type });
          const queueId = uid('mcpq');
          const payload = {
            thread_id: th.id,
            thread_kind: th.kind,
            thread_title: th.title,
            persona_id: th.persona_id,
            member_ids: safeParseJson(th.member_ids_json, []),
            user_message_id: m.id,
            user_message: m.body,
            media_url: m.media_url,
            media_type: m.media_type,
            domain: analysis.domain,
            patterns: analysis.patterns,
            ego_heat: analysis.ego_heat,
            app: th.app || 'chatarsis',
          };
          db.prepare(`
            INSERT INTO mcp_queue (id, event_type, app, target_id, thread_id, payload_json, status, created_at)
            VALUES (?, 'chat_message', ?, ?, ?, ?, 'pending', ?)
          `).run(queueId, th.app || 'chatarsis', m.id, th.id, JSON.stringify(payload), effectiveTs);
          if (isBridgeEnabled(db)) {
            runOptionalBridge(db, { id: queueId, event_type: 'chat_message', app: th.app || 'chatarsis', target_id: m.id, thread_id: th.id, created_at: effectiveTs }, payload, broadcast).catch(() => {});
          }
        }
      }
      touchedThreads.add(m.thread_id);
      changed++;
      continue;
    }
    db.prepare(`UPDATE chat_messages SET status = 'delivered', delivered_at = ?, created_at = ?, tick_status = 'read' WHERE id = ?`).run(effectiveTs, effectiveTs, m.id);
    db.prepare(`UPDATE chat_threads SET unread_count = unread_count + 1 WHERE id = ?`).run(m.thread_id);
    const th = db.prepare('SELECT app, thread_type FROM chat_threads WHERE id = ?').get(m.thread_id);
    if (th?.thread_type !== 'ai') evaluateAndBumpStreak(db, m.thread_id, effectiveTs, broadcast);
    db.prepare(`UPDATE chat_messages SET tick_status = 'read' WHERE thread_id = ? AND sender_type = 'user'`).run(m.thread_id);
    const p = db.prepare('SELECT display_name FROM personas WHERE id = ?').get(m.persona_id);
    db.prepare(`
      INSERT INTO notifications (id, app, type, actor_persona_id, target_type, target_id, preview, read, created_at)
      VALUES (?, ?, 'message', ?, 'thread', ?, ?, 0, ?)
    `).run(uid('n'), th?.app || 'chatarsis', m.persona_id, m.thread_id, `${p?.display_name || 'Pesan'}: ${m.body.slice(0, 72)}`, effectiveTs);
    touchedThreads.add(m.thread_id);
    changed++;
  }

  // 4) Organic silent view drift (crosses 230+ naturally on TikToxin/Miragram)
  const drifting = db.prepare(`SELECT id, views_count, target_views FROM posts WHERE views_count < target_views`).all();
  for (const row of drifting) {
    if (Math.random() < 0.35) {
      const bump = row.views_count < 230 ? 8 + Math.floor(Math.random() * 24) : 2 + Math.floor(Math.random() * 9);
      db.prepare('UPDATE posts SET views_count = MIN(target_views, views_count + ?) WHERE id = ?').run(bump, row.id);
      touchedPosts.add(row.id);
    }
  }

  if (changed > 0 || touchedPosts.size > 0 || touchedThreads.size > 0) {
    broadcast({
      type: 'tick_delivered',
      changed,
      post_ids: [...touchedPosts],
      thread_ids: [...touchedThreads],
    });
  }
  return changed;
}

// Serve built frontend SPA when present (no-store on index.html so updates appear immediately!)
if (fs.existsSync(DIST_DIR)) {
  app.use(
    express.static(DIST_DIR, {
      setHeaders: (res, filePath) => {
        if (filePath.endsWith('index.html')) {
          res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
        }
      },
    })
  );
  app.use((req, res, next) => {
    if (req.path.startsWith('/api/') || req.path.startsWith('/media/') || req.path.startsWith('/seed/') || req.path.startsWith('/library/')) {
      return next();
    }
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.sendFile(path.join(DIST_DIR, 'index.html'));
  });
}

// Error handler
app.use((err, _req, res, _next) => {
  console.error('[server error]', err.message);
  res.status(400).json({ error: err.message || 'Terjadi kesalahan server.' });
});

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const initDb = getDb();
  try {
    runDeliveryTick(initDb);
    runInteractiveFallbackTick(initDb, broadcast)
      .then((n) => { if (n > 0) runDeliveryTick(initDb); })
      .catch((err) => console.error('[startup catch-up]', err.message));
  } catch (err) {
    console.error('[startup catch-up]', err.message);
  }
  setInterval(() => {
    try {
      const db = getDb();
      expireStaleStreaks(db);
      runDeliveryTick(db);
      runInteractiveFallbackTick(db, broadcast)
        .then((n) => { if (n > 0) runDeliveryTick(db); })
        .catch((err) => console.error('[ticker]', err.message));
    } catch (err) {
      console.error('[ticker]', err.message);
    }
  }, 2000);

  app.listen(PORT, HOST, () => {
    console.log(`Dopamind server running at http://127.0.0.1:${PORT}`);
    const lans = getLanAddresses();
    if (lans.length > 0) {
      console.log(`LAN (Android client): ${lans.map((l) => l.url).join('  |  ')}`);
    }
  });
}
