import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';

const execFileAsync = promisify(execFile);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, '..');
const LIBRARY_DIR = path.join(PROJECT_ROOT, 'data', 'library');
const AUDIO_DIR = path.join(LIBRARY_DIR, 'audio');
const MANIFEST_PATH = path.join(LIBRARY_DIR, 'manifest.json');

const MAX_BYTES_PER_APP = 3 * 1024 * 1024 * 1024; // 3 GB hard cap per app (9 GB total)
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

// Parse CLI args: --videos-per-app 24 --audio-count 10 --max-gb-per-app 3
const args = process.argv.slice(2);
function getArg(name, fallback) {
  const idx = args.indexOf(`--${name}`);
  return idx >= 0 && args[idx + 1] ? Number(args[idx + 1]) : fallback;
}
const TARGET_TT = Math.max(1, getArg('tiktoxin', 26));
const TARGET_IG = Math.max(1, getArg('miragram', 22));
const TARGET_WA = Math.max(1, getArg('chatarsis', 14));
const TARGET_AUDIO = Math.max(2, getArg('audio', 10));
const CAP_BYTES = Math.min(MAX_BYTES_PER_APP, Math.max(10 * 1024 * 1024, getArg('max-gb-per-app', 3) * 1024 ** 3));

for (const d of [
  LIBRARY_DIR,
  AUDIO_DIR,
  path.join(LIBRARY_DIR, 'tiktoxin'),
  path.join(LIBRARY_DIR, 'miragram'),
  path.join(LIBRARY_DIR, 'chatarsis'),
]) {
  fs.mkdirSync(d, { recursive: true });
}

const MUSIC_CATEGORIES = [
  { slug: 'chill', mood: 'Santai · Malam', label: 'Chill Malam' },
  { slug: 'lofi', mood: 'Belajar · Fokus', label: 'Lo-Fi Lab' },
  { slug: 'ambient', mood: 'Psikologi · Tenang', label: 'Ambient Tenang' },
  { slug: 'acoustic', mood: 'Pagi · Refleksi', label: 'Akustik Pagi' },
  { slug: 'electronic', mood: 'Teknik · Fokus', label: 'Synth Elektro' },
  { slug: 'uplifting', mood: 'Olahraga · Renang', label: 'Energi Latihan' },
];

const TOPIC_BUCKETS = [
  {
    key: 'swimming',
    domain: 'swimming',
    musicMoods: ['uplifting', 'ambient', 'chill'],
    slugs: ['swimming', 'pool'],
    personas: ['gymbro', 'rookie_honest', 'supporter', 'stoic'],
    captions: [
      { title: 'POV: 1000m gaya bebas pagi ini', caption: 'awal masuk kolam dingin banget sampai pengen balik pulang, tapi habis lap ke-10 kepala langsung hening. air selalu jujur sama napas kita. #renang #olahraga #pagi' },
      { title: 'hari ke-14 benerin napas', caption: 'kirain renang cuma soal tangan cepet, ternyata yang bikin ngos-ngosan itu panik pas buang napas di air. pelan-pelan yang penting ritme rapi. #swimming #belajar' },
      { title: 'habis renang pikiran enteng', caption: 'beda rasanya capek layar sama capek kolam. di dalam air gak ada notif, gak ada chart, cuma hitungan lap sama napas. #renang #detoks' },
      { title: 'recovery day di kolam', caption: 'gak tiap sesi harus ngejar PB. kadang berenang santai 30 menit aja udah cukup buat nurunin ego habis minggu yang berisik. #berenang #kesehatan' },
      { title: 'klorin + kopi pagi = reset', caption: 'rutinitas simpel sebelum kuliah mulai: renang ringan dulu biar badan melek tanpa harus ngandelin 3 gelas kopi. #renang #kebiasaan' },
      { title: 'still learning the glide', caption: 'jangan bandingin kecepatan lap sama atlet sebelah. fokus lurusin badan sama jaga pace napas sendiri dulu 🥹 #swimming #olahraga' },
    ],
  },
  {
    key: 'electrical_engineering',
    domain: 'electrical_engineering',
    musicMoods: ['electronic', 'lofi', 'chill'],
    slugs: ['circuit-board', 'electronics', 'engineering', 'robot', 'coding'],
    personas: ['cold_strategist', 'lazy_genius', 'perfectionist', 'trend_chaser', 'psych_nerd', 'rookie_honest'],
    captions: [
      { title: 'POV: rangkaian jalan pas asisten gak liat', caption: 'udah debug PCB 3 jam gak ketemu salahnya, ternyata cuma kabel jumper kendor satu biji 😭🙏 hidup anak teknik elektro emang penuh kejutan. #teknikelektro #kuliah #pcb' },
      { title: 'simulasi hijau, hardware berasap', caption: 'di proteus mulus banget 100% tanpa error, pas disolder beneran langsung anget gak wajar. pelajaran mahal hari ini: cek ground dulu! #elektro #praktikum' },
      { title: 'ngoding mikrokontroler jam 11 malem', caption: 'sensor akhirnya ngasih angka stabil tanpa noise. kepuasan kecil yang bikin lupa tadi sore sempet mau ganti jurusan wkwk #esp32 #teknikelektro' },
      { title: 'lab elektro sebelum deadline laporan', caption: 'temen sekelompok udah tidur semua, tinggal osiloskop sama kopi dingin yang nemenin baca sinyal. semoga besok presentasi lancar. #kuliah #lab' },
      { title: 'jangan asal beli modul baru', caption: 'refleksi anak elektro: rak penuh Arduino, ESP32, sensor numpuk tapi proyek semester lalu aja belum beres. selesaikan satu dulu baru checkout. #teknikelektro #fomo' },
      { title: 'tuning kontrol PID versi sabar', caption: 'overshoot terus gara-gara nafsu pengen cepet respon. mirip hidup juga ternyata—kalau terlalu agresif malah gak stabil. #kontrol #teknikelektro' },
      { title: 'belajar pelan di bangku teknik', caption: 'kalau temen udah jago desain PCB 4 layer gak usah minder. semua mulai dari nyalain LED kedip dulu. #elektro #belajar' },
      { title: 'robotika & sabar debugging', caption: 'masalah teknis gak pernah selesai dengan panik. pecah satu-satu, ukur tegangannya, catat log-nya, baru ubah kode. #robotik #engineering' },
    ],
  },
  {
    key: 'psychology',
    domain: 'life_meaning',
    musicMoods: ['ambient', 'acoustic', 'lofi'],
    slugs: ['psychology', 'meditation', 'brain', 'writing', 'rain'],
    personas: ['stoic', 'empath', 'psych_nerd', 'idealist_thinker', 'quiet_reader', 'wise_elder'],
    captions: [
      { title: 'bedanya percaya diri sama ego', caption: 'percaya diri itu tenang walau gak ada yang muji. ego itu gelisah kalau sehari aja gak dapat tepuk tangan. #psikologi #refleksi' },
      { title: 'overthinking pas hujan malam', caption: 'otak manusia emang suka bikin skenario paling serem kalau badan kurang tidur. kadang solusinya bukan mikir lebih keras, tapi tidur dulu. #psikologi #tenang' },
      { title: 'dopamin murah bikin hampa', caption: 'makin sering cari validasi cepat dari notif dan pujian, makin berat rasanya duduk diam 10 menit tanpa pegang hp. #dopamindetoks #mindset' },
      { title: 'tulis dulu sebelum diposting', caption: 'aturan sederhana dari jurnal refleksi: tulis apa yang bikin bangga atau kesal di buku, tunggu besok pagi. biasanya 70% udah gak perlu di-upload. #jurnal #psikologi' },
      { title: 'gak semua pikiran wajib dipercaya', caption: 'pikiran yang muncul pas lagi emosi tinggi itu cuma cuaca sementara, bukan fakta permanen tentang siapa diri kita. #stoik #mentalhealth' },
      { title: 'napas dulu 4 detik', caption: 'sebelum bales chat yang bikin panas atau masuk posisi trading karena dendam, berhenti bentar. jarak 4 detik sering nyelametin banyak hal. #kesadaran #psikologi' },
      { title: 'mengenal bias diri sendiri', caption: 'habis menang berturut-turut, otak gampang kena ilusi kendali. di situlah pengingat paling jujur justru dibutuhkan. #bias #psikologi' },
    ],
  },
  {
    key: 'sports',
    domain: 'sports_athletics',
    musicMoods: ['uplifting', 'electronic'],
    slugs: ['workout', 'gym', 'running', 'basketball', 'bicycle'],
    personas: ['gymbro', 'over_hustler', 'lazy_mager', 'supporter', 'blunt'],
    captions: [
      { title: 'POV: sepatu udah dipakai tapi masih mager', caption: 'hari ini niatnya cuma pemanasan 10 menit biar gak bolong total. ternyata begitu mulai jalan, badan ikut jalan juga. #olahraga #kebiasaan' },
      { title: 'ego lifting gak pernah menang', caption: 'beban turun dikit tapi teknik bersih jauh lebih awet daripada pamer angka berat terus cedera 3 bulan. #gym #olahraga' },
      { title: 'easy run sore tanpa strava flex', caption: 'sekali-kali lari gak usah mikirin pace buat di-screenshot. cukup dengerin napas sama lihat langit berubah warna. #lari #healthylife' },
      { title: 'konsisten ngalahin niat besar', caption: 'mending olahraga 20 menit seminggu 4 kali daripada janji 2 jam tiap hari tapi cuma tahan seminggu. #workout #disiplin' },
      { title: 'sepedaan pagi biar otak adem', caption: 'kuliah numpuk + grafik merah bikin sumpek. gowes santai keliling kampus langsung berasa reset. #olahraga #gowes' },
      { title: 'main basket bukan buat buktiin diri', caption: 'seru itu pas main lepas sama tim, bukan pas marah-marah gara-gara gak mau kelihatan kalah. #basket #sport' },
    ],
  },
  {
    key: 'study_focus',
    domain: 'learning_growth',
    musicMoods: ['lofi', 'acoustic', 'ambient'],
    slugs: ['study', 'university', 'science'],
    personas: ['rookie_honest', 'perfectionist', 'wise_elder', 'lazy_genius', 'chill_comedian'],
    captions: [
      { title: 'deep work 45 menit tanpa hp', caption: 'hp ditaruh di ujung kamar biar gak refleks buka sosmed tiap 3 menit. baru kerasa satu bab selesai ternyata gak selama itu. #kuliah #fokus' },
      { title: 'skripsi pelan tapi gerak', caption: 'hari ini cuma nambah 2 paragraf dan rapiin 1 grafik. gapapa kecil, yang penting besok gak mulai dari nol lagi. #mahasiswa #skripsi' },
      { title: 'kualitas tidur > lembur kosong', caption: 'baca rumus jam 2 subuh biasanya cuma muter di baris yang sama. tidur 7 jam besok paginya kelar 20 menit. #belajar #kesehatan' },
      { title: 'notes rapi gak sama dengan paham', caption: 'dulu sibuk ganti warna stabilo, ternyata pas ditanya konsep dasarnya masih bingung. coba jelasin pakai kalimat sendiri dulu. #belajar #kuliah' },
    ],
  },
  {
    key: 'daily_life',
    domain: 'daily_life',
    musicMoods: ['chill', 'acoustic', 'ambient'],
    slugs: ['coffee', 'city-night', 'stock-market', 'sunset', 'ocean'],
    personas: ['realist', 'skeptic', 'chill_comedian', 'quiet_reader', 'fomo_gambler'],
    captions: [
      { title: 'malam tenang habis tutup chart', caption: 'grafik bakal terus gerak 24 jam, tapi kesehatan sama fokus kita ada batasnya. tutup layar jam 10 itu bentuk disiplin paling susah. #saham #tenang' },
      { title: 'kopi sore & evaluasi diri', caption: 'nggak perlu tiap minggu ada pencapaian gede buat di-upload. hidup yang normal dan tenang itu juga hasil kerja keras. #slowliving #keseharian' },
      { title: 'lampu kota bikin sadar skala', caption: 'dari atas kelihatan banget ribuan orang juga lagi punya urusan sendiri. jadi gak perlu merasa semua mata selalu ngeliatin kita. #malam #refleksi' },
      { title: 'laut gak pernah buru-buru', caption: 'ombak tetap datang dan pergi tanpa perlu pembuktian ke siapa pun. kadang cukup duduk diam ngelihat air aja. #sunset #tenang' },
      { title: 'catatan market: proses dulu', caption: 'layar ijo bikin semua terasa mudah, layar merah bikin panik. tetap ikut rencana awal dan ukuran risiko yang waras. #trading #realita' },
    ],
  },
];

function dirSizeBytes(dirPath) {
  if (!fs.existsSync(dirPath)) return 0;
  let total = 0;
  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    const full = path.join(dirPath, entry.name);
    if (entry.isDirectory()) total += dirSizeBytes(full);
    else total += fs.statSync(full).size;
  }
  return total;
}

async function fetchText(url) {
  const res = await fetch(url, {
    headers: { 'User-Agent': UA },
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return res.text();
}

async function downloadFile(url, dest) {
  const res = await fetch(url, {
    headers: { 'User-Agent': UA },
    signal: AbortSignal.timeout(60000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const arr = Buffer.from(await res.arrayBuffer());
  if (arr.length < 25_000) throw new Error(`File too small (${arr.length} B)`);
  fs.writeFileSync(dest, arr);
  return arr.length;
}

async function probeMedia(filePath) {
  try {
    const { stdout } = await execFileAsync('ffprobe', [
      '-v', 'error',
      '-print_format', 'json',
      '-show_streams',
      '-show_format',
      filePath,
    ]);
    const info = JSON.parse(stdout);
    const streams = info.streams || [];
    const vs = streams.find((s) => s.codec_type === 'video');
    const as = streams.find((s) => s.codec_type === 'audio');
    return {
      hasAudio: Boolean(as),
      width: vs?.width || 0,
      height: vs?.height || 0,
      duration: Number(info.format?.duration || vs?.duration || 0),
    };
  } catch {
    return { hasAudio: false, width: 0, height: 0, duration: 0 };
  }
}

async function muxAudioIntoVideo(rawVideoPath, audioPath, outVideoPath) {
  await execFileAsync('ffmpeg', [
    '-y',
    '-i', rawVideoPath,
    '-stream_loop', '-1',
    '-i', audioPath,
    '-map', '0:v:0',
    '-map', '1:a:0',
    '-c:v', 'copy',
    '-c:a', 'aac',
    '-b:a', '128k',
    '-af', 'volume=0.5',
    '-shortest',
    '-movflags', '+faststart',
    outVideoPath,
  ]);
}

function loadManifest() {
  if (fs.existsSync(MANIFEST_PATH)) {
    try {
      return JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
    } catch {}
  }
  return {
    updated_at: new Date().toISOString(),
    license_note: 'Mixkit Free Stock Video & Free Stock Music (royalty-free, non-watermarked)',
    max_bytes_per_app: MAX_BYTES_PER_APP,
    audio_tracks: [],
    items: [],
  };
}

function saveManifest(manifest) {
  manifest.updated_at = new Date().toISOString();
  fs.writeFileSync(MANIFEST_PATH, JSON.stringify(manifest, null, 2));
}

async function scrapeAudioTracks() {
  const existing = loadManifest().audio_tracks || [];
  const existingIds = new Set(existing.map((a) => String(a.source_id)));
  const tracks = [...existing];

  for (const cat of MUSIC_CATEGORIES) {
    if (tracks.length >= TARGET_AUDIO) break;
    let html = '';
    try {
      html = await fetchText(`https://mixkit.co/free-stock-music/${cat.slug}/`);
    } catch (e) {
      console.warn(`[audio] gagal fetch ${cat.slug}: ${e.message}`);
      continue;
    }
    const matches = [...html.matchAll(/https:\/\/assets\.mixkit\.co\/music\/([0-9]+)\/\1\.mp3/g)];
    const uniqueIds = [...new Set(matches.map((m) => m[1]))].filter((id) => !existingIds.has(id));
    let added = 0;
    for (const id of uniqueIds) {
      if (tracks.length >= TARGET_AUDIO || added >= 2) break;
      const filename = `${cat.slug}-${id}.mp3`;
      const dest = path.join(AUDIO_DIR, filename);
      try {
        if (!fs.existsSync(dest)) {
          const bytes = await downloadFile(`https://assets.mixkit.co/music/${id}/${id}.mp3`, dest);
          console.log(`[audio] OK ${filename} (${(bytes / 1024 / 1024).toFixed(2)} MB)`);
        }
        tracks.push({
          id: `mix_${id}`,
          source_id: id,
          category: cat.slug,
          title: `${cat.label} #${id}`,
          artist: 'Mixkit Free Music',
          mood: cat.mood,
          url: `/library/audio/${filename}`,
          file: dest,
          bytes: fs.statSync(dest).size,
        });
        existingIds.add(id);
        added++;
      } catch (e) {
        console.warn(`[audio] skip ${id}: ${e.message}`);
      }
    }
  }
  return tracks;
}

async function scrapeVideoIdsByBucket() {
  const pool = {};
  const globalSeen = new Set();
  for (const bucket of TOPIC_BUCKETS) {
    pool[bucket.key] = [];
    for (const slug of bucket.slugs) {
      try {
        const html = await fetchText(`https://mixkit.co/free-stock-video/${slug}/`);
        const matches = [...html.matchAll(/https:\/\/assets\.mixkit\.co\/videos\/([0-9]+)\/\1-(?:360|720)\.mp4/g)];
        for (const m of matches) {
          const id = m[1];
          if (!globalSeen.has(id)) {
            globalSeen.add(id);
            pool[bucket.key].push({ id, slug });
          }
        }
      } catch (e) {
        console.warn(`[video-index] skip ${slug}: ${e.message}`);
      }
    }
    console.log(`[index] ${bucket.key}: ${pool[bucket.key].length} unique clips`);
  }
  return pool;
}

function pickAudioTrack(tracks, preferredMoods, idx) {
  const matching = tracks.filter((t) => preferredMoods.includes(t.category));
  if (matching.length > 0) return matching[idx % matching.length];
  return tracks[idx % tracks.length] || null;
}

async function main() {
  const manifest = loadManifest();
  console.log('=== Dopamind Real Media Library Downloader ===');
  console.log(`Hard cap: ${(CAP_BYTES / 1024 ** 3).toFixed(2)} GB/app (${(CAP_BYTES * 3 / 1024 ** 3).toFixed(2)} GB total)`);

  manifest.audio_tracks = await scrapeAudioTracks();
  saveManifest(manifest);
  console.log(`Audio library ready: ${manifest.audio_tracks.length} tracks (${(dirSizeBytes(AUDIO_DIR) / 1024 ** 2).toFixed(1)} MB)`);

  const pool = await scrapeVideoIdsByBucket();
  const usedIds = new Set(manifest.items.map((it) => String(it.source_id)));

  // Build balanced round-robin download plan per app
  const appTargets = [
    { app: 'tiktoxin', target: TARGET_TT },
    { app: 'miragram', target: TARGET_IG },
    { app: 'chatarsis', target: TARGET_WA },
  ];

  const bucketCursor = Object.fromEntries(TOPIC_BUCKETS.map((b) => [b.key, 0]));
  const captionCursor = Object.fromEntries(TOPIC_BUCKETS.map((b) => [b.key, 0]));

  for (const { app, target } of appTargets) {
    const appDir = path.join(LIBRARY_DIR, app);
    const existingCount = manifest.items.filter((i) => i.app === app && fs.existsSync(path.join(appDir, i.filename))).length;
    let needed = target - existingCount;
    if (needed <= 0) {
      console.log(`[${app}] sudah punya ${existingCount}/${target} video.`);
      continue;
    }

    let bIdx = 0;
    let downloadedNow = 0;
    let consecutiveMiss = 0;

    while (downloadedNow < needed && consecutiveMiss < 30) {
      const usedBytes = dirSizeBytes(appDir);
      if (usedBytes >= CAP_BYTES) {
        console.log(`[${app}] berhenti karena menyentuh batas ${(CAP_BYTES / 1024 ** 3).toFixed(2)} GB.`);
        break;
      }

      const bucket = TOPIC_BUCKETS[bIdx % TOPIC_BUCKETS.length];
      bIdx++;
      const list = pool[bucket.key] || [];
      let candidate = null;
      while (bucketCursor[bucket.key] < list.length) {
        const next = list[bucketCursor[bucket.key]++];
        if (!usedIds.has(next.id)) {
          candidate = next;
          break;
        }
      }
      if (!candidate) {
        consecutiveMiss++;
        continue;
      }
      consecutiveMiss = 0;
      usedIds.add(candidate.id);

      const finalName = `${bucket.key}-${candidate.id}.mp4`;
      const rawPath = path.join(appDir, `_raw_${candidate.id}.mp4`);
      const finalPath = path.join(appDir, finalName);

      // Prefer 720p HD, fallback to 360p if unavailable
      let downloaded = false;
      for (const quality of ['720', '360']) {
        try {
          await downloadFile(`https://assets.mixkit.co/videos/${candidate.id}/${candidate.id}-${quality}.mp4`, rawPath);
          downloaded = true;
          break;
        } catch {}
      }
      if (!downloaded) {
        console.warn(`[${app}] gagal download clip ${candidate.id}`);
        continue;
      }

      const info = await probeMedia(rawPath);
      const track = pickAudioTrack(manifest.audio_tracks, bucket.musicMoods, captionCursor[bucket.key]);

      if (!info.hasAudio && track && fs.existsSync(track.file)) {
        try {
          await muxAudioIntoVideo(rawPath, track.file, finalPath);
          fs.unlinkSync(rawPath);
        } catch (e) {
          console.warn(`[${app}] mux audio gagal (${e.message}), simpan video asli.`);
          fs.renameSync(rawPath, finalPath);
        }
      } else {
        fs.renameSync(rawPath, finalPath);
      }

      const finalBytes = fs.statSync(finalPath).size;
      if (dirSizeBytes(appDir) > CAP_BYTES) {
        fs.unlinkSync(finalPath);
        console.log(`[${app}] hapus ${finalName} agar tidak melewati batas 3 GB.`);
        break;
      }

      const capIdx = captionCursor[bucket.key]++;
      const capObj = bucket.captions[capIdx % bucket.captions.length];
      const personaId = bucket.personas[capIdx % bucket.personas.length];
      const tags = [...new Set((capObj.caption.match(/#([\w]+)/g) || []).map((t) => t.slice(1).toLowerCase()))];

      manifest.items.push({
        id: `lib_${app.slice(0, 2)}_${candidate.id}`,
        app,
        source_id: candidate.id,
        source_slug: candidate.slug,
        bucket: bucket.key,
        domain: bucket.domain,
        persona_id: personaId,
        filename: finalName,
        url: `/library/${app}/${finalName}`,
        title: capObj.title,
        caption: capObj.caption,
        hashtags: tags,
        music_title: track ? `${track.title} — ${track.artist}` : 'Suara asli',
        music_url: track ? track.url : null,
        width: info.width,
        height: info.height,
        duration: Number(info.duration.toFixed(1)),
        aspect_ratio: 'auto',
        bytes: finalBytes,
      });

      downloadedNow++;
      saveManifest(manifest);
      console.log(`[${app}] ${downloadedNow}/${needed} OK ${finalName} (${(finalBytes / 1024 ** 2).toFixed(2)} MB, ${info.width}x${info.height}) [${bucket.key}]`);
    }
  }

  const summary = {
    tiktoxin_mb: (dirSizeBytes(path.join(LIBRARY_DIR, 'tiktoxin')) / 1024 ** 2).toFixed(1),
    miragram_mb: (dirSizeBytes(path.join(LIBRARY_DIR, 'miragram')) / 1024 ** 2).toFixed(1),
    chatarsis_mb: (dirSizeBytes(path.join(LIBRARY_DIR, 'chatarsis')) / 1024 ** 2).toFixed(1),
    audio_mb: (dirSizeBytes(AUDIO_DIR) / 1024 ** 2).toFixed(1),
    total_videos: manifest.items.length,
    total_audio: manifest.audio_tracks.length,
  };
  console.log('=== DONE ===', summary);
}

main().catch((err) => {
  console.error('Downloader failed:', err);
  process.exit(1);
});
