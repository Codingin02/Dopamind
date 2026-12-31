import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, '..');
const LIBRARY_DIR = path.join(PROJECT_ROOT, 'data', 'library');
const MANIFEST_PATH = path.join(LIBRARY_DIR, 'manifest.json');
const MAX_BYTES_PER_APP = 3 * 1024 * 1024 * 1024; // 3 GB cap per app (9 GB total)
const MIN_DURATION_SEC = 900; // 15 minutes minimum

const args = process.argv.slice(2);
const getArg = (name, fb) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] ? Number(args[i + 1]) : fb;
};
const TARGET_GB_PER_APP = Math.min(3, Math.max(0.2, getArg('gb-per-app', 2.9)));
const CAP_BYTES = Math.min(MAX_BYTES_PER_APP, Math.floor(TARGET_GB_PER_APP * 1024 ** 3));
const CONCURRENCY = Math.min(6, Math.max(1, getArg('concurrency', 4)));

// Real, legal Creative Commons (BY-NC-SA) 40–70 min university lectures from Archive.org MIT OCW
const COLLECTIONS = [
  { id: 'MIT6.002S07', bucket: 'electrical_engineering', domain: 'electrical_engineering', label: 'MIT 6.002 Rangkaian & Elektronika', personas: ['cold_strategist', 'lazy_genius', 'perfectionist', 'trend_chaser'], hashtags: ['teknikelektro', 'rangkaian', 'kuliah'] },
  { id: 'MIT9.00SCF11', bucket: 'psychology', domain: 'life_meaning', label: 'MIT 9.00SC Pengantar Psikologi', personas: ['stoic', 'psych_nerd', 'idealist_thinker', 'empath'], hashtags: ['psikologi', 'mindset', 'kuliah'] },
  { id: 'MIT8.02S02', bucket: 'electrical_engineering', domain: 'electrical_engineering', label: 'MIT 8.02 Listrik & Magnetisme', personas: ['advisor', 'wise_elder', 'rookie_honest', 'stoic'], hashtags: ['teknikelektro', 'fisika', 'listrik'] },
  { id: 'MIT6.868JS07', bucket: 'psychology', domain: 'tech_ai', label: 'MIT 6.868J Pikiran & Sistem', personas: ['psych_nerd', 'cold_strategist', 'idealist_thinker'], hashtags: ['psikologi', 'teknologi', 'kognitif'] },
  { id: 'MITRES.9-003SU15', bucket: 'study_focus', domain: 'learning_growth', label: 'MIT Otak, Pikiran & Mesin', personas: ['wise_elder', 'quiet_reader', 'perfectionist'], hashtags: ['belajar', 'otak', 'psikologi'] },
];

for (const app of ['tiktoxin', 'miragram', 'chatarsis']) {
  fs.mkdirSync(path.join(LIBRARY_DIR, app), { recursive: true });
}

function dirBytes(dir) {
  if (!fs.existsSync(dir)) return 0;
  let total = 0;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.isFile() && !e.name.endsWith('.part')) total += fs.statSync(path.join(dir, e.name)).size;
  }
  return total;
}

function loadManifest() {
  if (fs.existsSync(MANIFEST_PATH)) {
    try { return JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8')); } catch {}
  }
  return { updated_at: new Date().toISOString(), items: [], audio_tracks: [] };
}

function saveManifest(m) {
  m.updated_at = new Date().toISOString();
  fs.writeFileSync(MANIFEST_PATH, JSON.stringify(m, null, 2));
}

async function fetchCatalog() {
  const catalog = [];
  for (const col of COLLECTIONS) {
    try {
      const res = await fetch(`https://archive.org/metadata/${col.id}`, {
        headers: { 'User-Agent': 'DopamindPersonalApp/1.0' },
        signal: AbortSignal.timeout(20000),
      });
      const json = await res.json();
      const files = (json.files || []).filter((f) => {
        const name = String(f.name || '');
        const size = Number(f.size || 0);
        const dur = Number(f.length || 0);
        return name.endsWith('.mp4') && dur >= MIN_DURATION_SEC && size >= 40_000_000 && size <= 360_000_000;
      });
      for (const f of files) {
        catalog.push({
          collection: col,
          filename: path.basename(f.name),
          sourcePath: f.name,
          size: Number(f.size),
          duration: Math.round(Number(f.length)),
          url: `https://archive.org/download/${col.id}/${encodeURIComponent(f.name).replace(/%2F/g, '/')}`,
          key: `${col.id}/${path.basename(f.name)}`,
        });
      }
      console.log(`[catalog] ${col.id}: ${files.length} videos (>=15 min)`);
    } catch (e) {
      console.warn(`[catalog] skip ${col.id}: ${e.message}`);
    }
  }
  return catalog;
}

async function downloadResumable(item, destPath) {
  const partPath = `${destPath}.part`;
  if (fs.existsSync(destPath)) {
    const sz = fs.statSync(destPath).size;
    if (sz >= item.size * 0.95) return sz;
  }

  for (let attempt = 1; attempt <= 5; attempt++) {
    const existing = fs.existsSync(partPath) ? fs.statSync(partPath).size : 0;
    const headers = { 'User-Agent': 'DopamindPersonalApp/1.0' };
    if (existing > 0) headers.Range = `bytes=${existing}-`;
    const ac = new AbortController();
    let lastBytes = 0;
    let lastCheckAt = Date.now();
    let stallTimer = setTimeout(() => ac.abort(new Error('stalled')), 20_000);
    const bump = (chunkLen) => {
      lastBytes += chunkLen;
      clearTimeout(stallTimer);
      stallTimer = setTimeout(() => ac.abort(new Error('stalled')), 20_000);
      const dt = Date.now() - lastCheckAt;
      if (dt >= 25_000) {
        const bps = lastBytes / (dt / 1000);
        lastBytes = 0;
        lastCheckAt = Date.now();
        if (bps < 200_000) ac.abort(new Error(`too slow (${Math.round(bps / 1024)} KB/s)`));
      }
    };
    try {
      const res = await fetch(item.url, { headers, signal: ac.signal });
      if (res.status === 416) {
        clearTimeout(stallTimer);
        fs.renameSync(partPath, destPath);
        return fs.statSync(destPath).size;
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const append = res.status === 206 && existing > 0;
      const ws = fs.createWriteStream(partPath, { flags: append ? 'a' : 'w' });
      const reader = res.body.getReader();
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        bump(value.byteLength);
        if (!ws.write(value)) await new Promise((r) => ws.once('drain', r));
      }
      clearTimeout(stallTimer);
      await new Promise((resClose, rejClose) => ws.end((err) => (err ? rejClose(err) : resClose())));
      fs.renameSync(partPath, destPath);
      return fs.statSync(destPath).size;
    } catch (e) {
      clearTimeout(stallTimer);
      console.warn(`[retry ${attempt}/5] ${path.basename(destPath)}: ${e.message}`);
      if (attempt === 5) throw e;
      await new Promise((r) => setTimeout(r, 1500));
    }
  }
}

async function main() {
  console.log(`=== Dopamind Long-Form Library Downloader (15+ min real CC videos) ===`);
  console.log(`Target cap: ${TARGET_GB_PER_APP.toFixed(2)} GB/app (${(TARGET_GB_PER_APP * 3).toFixed(2)} GB total) · concurrency=${CONCURRENCY}`);

  const manifest = loadManifest();
  const usedKeys = new Set(manifest.items.map((i) => String(i.source_id)));
  const catalog = await fetchCatalog();

  // Interleave EE and Psychology lectures evenly so every app gets a rich mix
  const byBucket = {};
  for (const c of catalog) {
    if (usedKeys.has(c.key)) continue;
    (byBucket[c.collection.bucket] ||= []).push(c);
  }
  const bucketNames = Object.keys(byBucket);
  const ordered = [];
  let more = true;
  while (more) {
    more = false;
    for (const b of bucketNames) {
      const next = byBucket[b].shift();
      if (next) { ordered.push(next); more = true; }
    }
  }

  // Assign items round-robin to tiktoxin, miragram, chatarsis up to CAP_BYTES each
  const apps = ['tiktoxin', 'miragram', 'chatarsis'];
  const projBytes = Object.fromEntries(apps.map((a) => [a, dirBytes(path.join(LIBRARY_DIR, a))]));
  const tasks = [];
  let appIdx = 0;

  for (const c of ordered) {
    let placed = false;
    for (let tried = 0; tried < apps.length; tried++) {
      const app = apps[(appIdx + tried) % apps.length];
      if (projBytes[app] + c.size <= CAP_BYTES) {
        projBytes[app] += c.size;
        tasks.push({ app, item: c });
        appIdx = (appIdx + tried + 1) % apps.length;
        placed = true;
        break;
      }
    }
    if (!placed && apps.every((a) => projBytes[a] >= CAP_BYTES - 120 * 1024 ** 2)) break;
  }

  console.log(`Queued ${tasks.length} long-form videos (projected GB: TT=${(projBytes.tiktoxin / 1024 ** 3).toFixed(2)}, IG=${(projBytes.miragram / 1024 ** 3).toFixed(2)}, WA=${(projBytes.chatarsis / 1024 ** 3).toFixed(2)})`);

  let cursor = 0;
  let doneCount = 0;
  const startMs = Date.now();

  async function worker() {
    while (cursor < tasks.length) {
      const myIdx = cursor++;
      const { app, item } = tasks[myIdx];
      const appDir = path.join(LIBRARY_DIR, app);
      if (dirBytes(appDir) + item.size > MAX_BYTES_PER_APP) continue;

      const safeName = `ocw-${item.collection.id.replace(/[^a-zA-Z0-9]/g, '').toLowerCase()}-${item.filename.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
      const destPath = path.join(appDir, safeName);
      try {
        const bytes = await downloadResumable(item, destPath);
        const mins = Math.round(item.duration / 60);
        const cleanEp = path.basename(item.filename, '.mp4').replace(/[-_]+/g, ' ').slice(0, 48);
        const persona = item.collection.personas[myIdx % item.collection.personas.length];
        manifest.items.push({
          id: `ocw_${app.slice(0, 2)}_${myIdx}_${Date.now().toString(36)}`,
          app,
          source_id: item.key,
          bucket: item.collection.bucket,
          domain: item.collection.domain,
          persona_id: persona,
          filename: safeName,
          media_type: 'video',
          url: `/library/${app}/${safeName}`,
          title: `${item.collection.label} (${mins} mnt)`,
          caption: `sesi penuh ${mins} menit dari ${item.collection.label} — "${cleanEp}". cocok buat nemenin belajar pelan & jaga fokus. #${item.collection.hashtags.join(' #')}`,
          hashtags: item.collection.hashtags,
          music_title: `Audio Kuliah Asli (${mins} mnt)`,
          music_url: null,
          duration: item.duration,
          aspect_ratio: 'auto',
          bytes,
        });
        doneCount++;
        saveManifest(manifest);
        const elapsed = ((Date.now() - startMs) / 1000).toFixed(0);
        console.log(`[${doneCount}/${tasks.length}] [${app}] OK ${safeName} (${(bytes / 1024 ** 2).toFixed(1)} MB, ${mins}m) | TT=${(dirBytes(path.join(LIBRARY_DIR, 'tiktoxin')) / 1024 ** 3).toFixed(2)}G IG=${(dirBytes(path.join(LIBRARY_DIR, 'miragram')) / 1024 ** 3).toFixed(2)}G WA=${(dirBytes(path.join(LIBRARY_DIR, 'chatarsis')) / 1024 ** 3).toFixed(2)}G (${elapsed}s)`);

        // Poke live server to sync new video immediately into SQLite
        fetch('http://127.0.0.1:3740/api/library/sync', { method: 'POST', signal: AbortSignal.timeout(2000) }).catch(() => {});
      } catch (e) {
        console.warn(`[${app}] SKIP ${safeName}: ${e.message}`);
      }
    }
  }

  await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));
  console.log('=== LONG-FORM DOWNLOAD FINISHED ===');
}

main().catch((err) => { console.error(err); process.exit(1); });
