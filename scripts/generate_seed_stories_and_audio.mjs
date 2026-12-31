import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SEED_DIR = path.resolve(__dirname, '..', 'public', 'seed');
const AUDIO_DIR = path.join(SEED_DIR, 'audio');
fs.mkdirSync(AUDIO_DIR, { recursive: true });

// 1) Crisp 9:16 illustrated photo-style SVGs for Stories/Status (zero centered caption text!)
const storyCoffee = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 1920">
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#1b1410"/><stop offset="48%" stop-color="#362218"/><stop offset="100%" stop-color="#0d0a08"/>
    </linearGradient>
    <radialGradient id="lamp" cx="65%" cy="32%" r="48%">
      <stop offset="0%" stop-color="#f59e0b" stop-opacity="0.42"/><stop offset="100%" stop-color="#f59e0b" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="1080" height="1920" fill="url(#sky)"/>
  <rect width="1080" height="1920" fill="url(#lamp)"/>
  <!-- Window rain streaks -->
  <g stroke="#fde68a" stroke-opacity="0.09" stroke-width="3">
    <line x1="140" y1="120" x2="140" y2="960"/><line x1="360" y1="80" x2="360" y2="980"/>
    <line x1="580" y1="150" x2="580" y2="940"/><line x1="820" y1="100" x2="820" y2="960"/>
    <rect x="90" y="130" width="900" height="820" rx="28" fill="none" stroke="#ffffff" stroke-opacity="0.14" stroke-width="5"/>
  </g>
  <!-- Distant warm bokeh city lights -->
  <g>
    <circle cx="260" cy="700" r="34" fill="#fbbf24" opacity="0.22"/><circle cx="340" cy="760" r="22" fill="#f97316" opacity="0.28"/>
    <circle cx="520" cy="670" r="42" fill="#fde68a" opacity="0.18"/><circle cx="710" cy="720" r="28" fill="#fb7185" opacity="0.2"/>
    <circle cx="800" cy="640" r="18" fill="#38bdf8" opacity="0.22"/>
  </g>
  <!-- Desk surface -->
  <rect x="0" y="1140" width="1080" height="780" fill="#18120e"/>
  <rect x="0" y="1140" width="1080" height="12" fill="#453022" opacity="0.6"/>
  <!-- Coffee mug -->
  <g transform="translate(360,1040)">
    <path d="M200 60c58 0 62 96 0 100" fill="none" stroke="#e7e5e4" stroke-width="24" stroke-linecap="round"/>
    <rect x="0" y="0" width="210" height="230" rx="34" fill="#d6d3d1"/>
    <ellipse cx="105" cy="18" rx="95" ry="20" fill="#3f2414"/>
    <path d="M62 -30c-18-45 20-70 2-115M112 -25c-18-45 20-70 2-120M158 -32c-16-40 16-64 2-104" fill="none" stroke="#ffffff" stroke-opacity="0.28" stroke-width="8" stroke-linecap="round"/>
  </g>
  <!-- Open notebook -->
  <g transform="translate(150,1360) rotate(-3)">
    <rect width="760" height="240" rx="20" fill="#f5f5f4" opacity="0.92"/>
    <line x1="380" y1="0" x2="380" y2="240" stroke="#a8a29e" stroke-width="4"/>
    <g stroke="#78716c" stroke-opacity="0.45" stroke-width="5">
      <line x1="48" y1="62" x2="320" y2="62"/><line x1="48" y1="104" x2="290" y2="104"/><line x1="48" y1="146" x2="240" y2="146"/>
      <line x1="428" y1="62" x2="700" y2="62"/><line x1="428" y1="104" x2="660" y2="104"/>
    </g>
  </g>
</svg>`;

const storyRun = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 1920">
  <defs>
    <linearGradient id="dawn" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#0b132b"/><stop offset="42%" stop-color="#3a2c4f"/><stop offset="66%" stop-color="#f97316"/><stop offset="76%" stop-color="#1f2937"/><stop offset="100%" stop-color="#090d16"/>
    </linearGradient>
    <radialGradient id="sun" cx="50%" cy="62%" r="28%">
      <stop offset="0%" stop-color="#fde047" stop-opacity="0.92"/><stop offset="45%" stop-color="#fb923c" stop-opacity="0.45"/><stop offset="100%" stop-color="#fb923c" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="1080" height="1920" fill="url(#dawn)"/>
  <circle cx="540" cy="1120" r="240" fill="url(#sun)"/>
  <circle cx="540" cy="1130" r="108" fill="#fef08a" opacity="0.92"/>
  <!-- Running track horizon lines -->
  <path d="M0 1320 L1080 1320 L1080 1920 L0 1920 Z" fill="#181214"/>
  <g stroke="#fb923c" stroke-opacity="0.38" stroke-width="6">
    <line x1="540" y1="1240" x2="60" y2="1920"/><line x1="540" y1="1240" x2="290" y2="1920"/>
    <line x1="540" y1="1240" x2="540" y2="1920"/><line x1="540" y1="1240" x2="790" y2="1920"/>
    <line x1="540" y1="1240" x2="1020" y2="1920"/>
  </g>
  <!-- Distant skyline silhouette -->
  <path d="M0 1240h90v-80h70v80h60v-130h90v130h120v-60h60v60h110v-110h80v110h90v-145h80v145h230v85H0Z" fill="#0d0b12"/>
  <!-- Subtle minimal stats badge top-left (not centered!) -->
  <g transform="translate(80,260)" font-family="Inter, Segoe UI, sans-serif">
    <rect width="260" height="92" rx="22" fill="#000000" fill-opacity="0.38" stroke="#ffffff" stroke-opacity="0.18" stroke-width="2"/>
    <text x="26" y="40" fill="#fde68a" font-size="22" font-weight="700" letter-spacing="2">05:42 WIB</text>
    <text x="26" y="72" fill="#ffffff" font-size="28" font-weight="800">5.02 km · Easy</text>
  </g>
</svg>`;

const storyTech = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 1920">
  <defs>
    <linearGradient id="tbg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#07111e"/><stop offset="55%" stop-color="#0f172a"/><stop offset="100%" stop-color="#030712"/>
    </linearGradient>
    <radialGradient id="cglow" cx="50%" cy="46%" r="44%">
      <stop offset="0%" stop-color="#22d3ee" stop-opacity="0.28"/><stop offset="100%" stop-color="#22d3ee" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="1080" height="1920" fill="url(#tbg)"/>
  <rect width="1080" height="1920" fill="url(#cglow)"/>
  <!-- Monitor mockup -->
  <rect x="130" y="560" width="820" height="510" rx="34" fill="#0b1220" stroke="#38bdf8" stroke-opacity="0.35" stroke-width="4"/>
  <rect x="158" y="588" width="764" height="454" rx="20" fill="#020617"/>
  <!-- Abstract code lines -->
  <g stroke-linecap="round" stroke-width="14">
    <line x1="206" y1="658" x2="410" y2="658" stroke="#38bdf8" stroke-opacity="0.75"/>
    <line x1="206" y1="708" x2="620" y2="708" stroke="#94a3b8" stroke-opacity="0.45"/>
    <line x1="246" y1="758" x2="710" y2="758" stroke="#34d399" stroke-opacity="0.7"/>
    <line x1="246" y1="808" x2="540" y2="808" stroke="#a78bfa" stroke-opacity="0.7"/>
    <line x1="246" y1="858" x2="660" y2="858" stroke="#94a3b8" stroke-opacity="0.38"/>
    <line x1="206" y1="908" x2="470" y2="908" stroke="#fb7185" stroke-opacity="0.65"/>
    <line x1="206" y1="958" x2="360" y2="958" stroke="#38bdf8" stroke-opacity="0.45"/>
  </g>
  <!-- Stand + glowing desk edge -->
  <rect x="495" y="1070" width="90" height="120" fill="#1e293b"/>
  <rect x="360" y="1182" width="360" height="22" rx="11" fill="#334155"/>
  <rect x="0" y="1204" width="1080" height="716" fill="#0a0d14"/>
  <line x1="0" y1="1204" x2="1080" y2="1204" stroke="#22d3ee" stroke-opacity="0.45" stroke-width="5"/>
  <!-- Minimalist keyboard -->
  <rect x="240" y="1310" width="600" height="160" rx="22" fill="#111827" stroke="#ffffff" stroke-opacity="0.12" stroke-width="3"/>
</svg>`;

const storyMarket = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 1920">
  <defs>
    <linearGradient id="mbg" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#041512"/><stop offset="55%" stop-color="#0a1618"/><stop offset="100%" stop-color="#050709"/>
    </linearGradient>
    <radialGradient id="mglow" cx="62%" cy="44%" r="45%">
      <stop offset="0%" stop-color="#10b981" stop-opacity="0.28"/><stop offset="100%" stop-color="#10b981" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="1080" height="1920" fill="url(#mbg)"/>
  <rect width="1080" height="1920" fill="url(#mglow)"/>
  <g stroke="#ffffff" stroke-opacity="0.06" stroke-width="2">
    <line x1="90" y1="540" x2="990" y2="540"/><line x1="90" y1="740" x2="990" y2="740"/>
    <line x1="90" y1="940" x2="990" y2="940"/><line x1="90" y1="1140" x2="990" y2="1140"/>
    <line x1="90" y1="1340" x2="990" y2="1340"/>
  </g>
  <!-- Candlesticks -->
  <g>
    <line x1="180" y1="1100" x2="180" y2="1280" stroke="#34d399" stroke-width="5"/><rect x="158" y="1140" width="44" height="100" rx="8" fill="#10b981"/>
    <line x1="280" y1="1040" x2="280" y2="1220" stroke="#f43f5e" stroke-width="5"/><rect x="258" y="1090" width="44" height="80" rx="8" fill="#f43f5e"/>
    <line x1="380" y1="940" x2="380" y2="1160" stroke="#34d399" stroke-width="5"/><rect x="358" y="990" width="44" height="130" rx="8" fill="#10b981"/>
    <line x1="480" y1="860" x2="480" y2="1080" stroke="#34d399" stroke-width="5"/><rect x="458" y="890" width="44" height="120" rx="8" fill="#34d399"/>
    <line x1="580" y1="810" x2="580" y2="1020" stroke="#f43f5e" stroke-width="5"/><rect x="558" y="850" width="44" height="110" rx="8" fill="#f43f5e"/>
    <line x1="680" y1="680" x2="680" y2="960" stroke="#34d399" stroke-width="5"/><rect x="658" y="720" width="44" height="180" rx="8" fill="#10b981"/>
    <line x1="780" y1="590" x2="780" y2="850" stroke="#34d399" stroke-width="5"/><rect x="758" y="620" width="44" height="160" rx="8" fill="#34d399"/>
    <line x1="880" y1="640" x2="880" y2="890" stroke="#f43f5e" stroke-width="5"/><rect x="858" y="670" width="44" height="150" rx="8" fill="#f43f5e"/>
  </g>
</svg>`;

const storyBooks = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 1920">
  <defs>
    <linearGradient id="bbg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#171123"/><stop offset="52%" stop-color="#0f141f"/><stop offset="100%" stop-color="#090a0d"/>
    </linearGradient>
    <radialGradient id="pglow" cx="35%" cy="38%" r="48%">
      <stop offset="0%" stop-color="#a78bfa" stop-opacity="0.3"/><stop offset="100%" stop-color="#a78bfa" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="1080" height="1920" fill="url(#bbg)"/>
  <rect width="1080" height="1920" fill="url(#pglow)"/>
  <!-- Warm moon -->
  <circle cx="800" cy="400" r="95" fill="#fef3c7" opacity="0.86"/>
  <circle cx="835" cy="370" r="88" fill="#13101d"/>
  <!-- Stacked books -->
  <g transform="translate(180,980)">
    <rect x="0" y="210" width="700" height="110" rx="18" fill="#334155"/><rect x="24" y="232" width="652" height="66" rx="10" fill="#475569"/>
    <rect x="46" y="108" width="610" height="106" rx="18" fill="#0f766e"/><rect x="70" y="128" width="562" height="66" rx="10" fill="#115e59"/>
    <rect x="92" y="12" width="520" height="100" rx="18" fill="#6d28d9"/><rect x="114" y="32" width="476" height="60" rx="10" fill="#5b21b6"/>
  </g>
</svg>`;

const storyPlants = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 1920">
  <defs>
    <linearGradient id="gbg" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#071f17"/><stop offset="56%" stop-color="#0b1815"/><stop offset="100%" stop-color="#060809"/>
    </linearGradient>
    <radialGradient id="eglow" cx="50%" cy="42%" r="46%">
      <stop offset="0%" stop-color="#21c063" stop-opacity="0.28"/><stop offset="100%" stop-color="#21c063" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="1080" height="1920" fill="url(#gbg)"/>
  <rect width="1080" height="1920" fill="url(#eglow)"/>
  <g transform="translate(540,1220)">
    <path d="M0 0 C-180 -140 -260 -360 -20 -520 C120 -360 110 -140 0 0Z" fill="#10b981" opacity="0.72"/>
    <path d="M0 0 C180 -120 270 -310 70 -460 C-60 -310 -70 -140 0 0Z" fill="#34d399" opacity="0.58"/>
    <path d="M0 0 C-120 -60 -250 -160 -220 -330 C-70 -260 -20 -130 0 0Z" fill="#059669" opacity="0.78"/>
    <path d="M0 0 C130 -60 260 -150 230 -320 C70 -250 30 -130 0 0Z" fill="#6ee7b7" opacity="0.46"/>
    <path d="M-110 0 L110 0 L84 210 L-84 210 Z" fill="#292524"/>
  </g>
</svg>`;

const svgs = {
  'story-coffee.svg': storyCoffee,
  'story-run.svg': storyRun,
  'story-tech.svg': storyTech,
  'story-market.svg': storyMarket,
  'story-books.svg': storyBooks,
  'story-plants.svg': storyPlants,
};
for (const [name, content] of Object.entries(svgs)) {
  fs.writeFileSync(path.join(SEED_DIR, name), content);
}
console.log(`Generated ${Object.keys(svgs).length} 9:16 story visuals.`);

// 2) Two smooth 9:16 animated story videos (zero centered text clutter!)
const hasFfmpeg = (() => {
  try {
    execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
})();

if (!hasFfmpeg) {
  console.log('ffmpeg not found — skipping MP4 & audio synthesis.');
  process.exit(0);
}

const mkStoryVideo = (outName, expr, cbExpr, crExpr) => {
  const outPath = path.join(SEED_DIR, outName);
  execFileSync(
    'ffmpeg',
    [
      '-y',
      '-f', 'lavfi',
      '-i', 'color=c=#0b1020:s=540x960:d=6:r=24',
      '-vf', `geq=lum='${expr}':cb='${cbExpr}':cr='${crExpr}',format=yuv420p`,
      '-c:v', 'libx264',
      '-preset', 'ultrafast',
      '-crf', '29',
      '-movflags', '+faststart',
      '-t', '6',
      outPath,
    ],
    { stdio: 'ignore' }
  );
  console.log(`Generated ${outName} (${Math.round(fs.statSync(outPath).size / 1024)} KB)`);
};

mkStoryVideo(
  'story-city-night.mp4',
  'clip(28+14*sin(Y/120+T*0.9)+10*cos(X/90-T*0.8),12,56)',
  'clip(148+18*sin(X/140+T*0.6),120,175)',
  'clip(138+18*cos(Y/160-T*0.5),115,168)'
);
mkStoryVideo(
  'story-rain-mood.mp4',
  'clip(22+10*sin((X+Y)/110+T*0.7)+12*sin(Y/28-T*5.5)*gt(sin(X*0.18),0.7),10,48)',
  'clip(140+12*sin(Y/200+T*0.4),124,158)',
  'clip(124+8*cos(X/180+T*0.3),114,136)'
);

// 3) Synthesize 6 pleasant royalty-free musical MP3 loops via pure PCM -> ffmpeg
const SR = 22050;
function writeLoopMp3(filename, durationSec, renderSample) {
  const n = Math.floor(SR * durationSec);
  const pcm = Buffer.alloc(n * 2);
  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    // Soft fade in/out 0.12s so looping never clicks
    const env = Math.min(1, t / 0.12, (durationSec - t) / 0.12);
    const val = Math.max(-0.92, Math.min(0.92, renderSample(t, rand) * env));
    pcm.writeInt16LE(Math.round(val * 32767), i * 2);
  }
  const tmpRaw = path.join(AUDIO_DIR, `${filename}.raw`);
  const outMp3 = path.join(AUDIO_DIR, `${filename}.mp3`);
  fs.writeFileSync(tmpRaw, pcm);
  execFileSync(
    'ffmpeg',
    [
      '-y', '-f', 's16le', '-ar', String(SR), '-ac', '1', '-i', tmpRaw,
      '-codec:a', 'libmp3lame', '-b:a', '96k', '-q:a', '5', outMp3,
    ],
    { stdio: 'ignore' }
  );
  fs.unlinkSync(tmpRaw);
  console.log(`Generated audio/${filename}.mp3 (${Math.round(fs.statSync(outMp3).size / 1024)} KB)`);
}

const chordAt = (t, chords, barLen) => chords[Math.floor(t / barLen) % chords.length];
const epiano = (freq, dt) => Math.exp(-dt * 2.2) * (0.65 * Math.sin(2 * Math.PI * freq * dt) + 0.25 * Math.sin(4 * Math.PI * freq * dt) + 0.08 * Math.sin(6 * Math.PI * freq * dt));

// 1. Lo-fi Malam (warm Dm7 -> G7 -> Cmaj7 -> Am7, 78 BPM)
writeLoopMp3('lofi-malam', 12, (t, rand) => {
  const bar = 3.0;
  const chords = [
    [146.83, 220.0, 261.63, 329.63],
    [196.0, 246.94, 293.66, 349.23],
    [130.81, 196.0, 246.94, 329.63],
    [110.0, 164.81, 220.0, 261.63],
  ];
  const ch = chordAt(t, chords, bar);
  const dt = t % bar;
  const pad = ch.reduce((s, f) => s + epiano(f, dt), 0) * 0.14;
  const beatDt = t % 0.75;
  const kick = Math.sin(2 * Math.PI * (52 + 80 * Math.exp(-beatDt * 28)) * beatDt) * Math.exp(-beatDt * 10) * 0.22;
  const hat = ((t % 0.375) < 0.04 ? (rand() * 2 - 1) * Math.exp(-(t % 0.375) * 90) * 0.05 : 0);
  const vinyl = (rand() * 2 - 1) * 0.012;
  return pad + kick + hat + vinyl;
});

// 2. Rain Calm (gentle pink-ish rain + slow ambient chord)
writeLoopMp3('rain-calm', 12, (t, rand) => {
  const chords = [
    [130.81, 196.0, 233.08],
    [116.54, 174.61, 220.0],
    [110.0, 164.81, 196.0],
    [146.83, 220.0, 261.63],
  ];
  const ch = chordAt(t, chords, 3.0);
  const pad = ch.reduce((s, f) => s + Math.sin(2 * Math.PI * f * t), 0) * 0.09 * (0.7 + 0.3 * Math.sin(2 * Math.PI * 0.25 * t));
  const rain = (rand() * 2 - 1) * 0.045 * (0.85 + 0.15 * Math.sin(t * 0.7));
  return pad + rain;
});

// 3. Morning Acoustic (bright major-7 plucked arpeggio)
writeLoopMp3('morning-acoustic', 10, (t) => {
  const chords = [
    [261.63, 329.63, 392.0, 493.88],
    [220.0, 261.63, 329.63, 392.0],
    [174.61, 220.0, 261.63, 329.63],
    [196.0, 246.94, 293.66, 392.0],
  ];
  const ch = chordAt(t, chords, 2.5);
  const step = Math.floor((t % 2.5) / 0.3125) % 4;
  const dt = t % 0.3125;
  const pluck = epiano(ch[step], dt) * 0.32;
  const bass = Math.sin(2 * Math.PI * (ch[0] / 2) * t) * Math.exp(-(t % 2.5) * 1.4) * 0.18;
  return pluck + bass;
});

// 4. Gym Drive (punchy 124 BPM bass & beat)
writeLoopMp3('gym-drive', 9.68, (t, rand) => {
  const beat = 60 / 124;
  const bDt = t % beat;
  const kick = Math.sin(2 * Math.PI * (48 + 120 * Math.exp(-bDt * 35)) * bDt) * Math.exp(-bDt * 12) * 0.38;
  const bassNotes = [73.42, 73.42, 87.31, 65.41];
  const f = bassNotes[Math.floor(t / (beat * 4)) % bassNotes.length];
  const bass = Math.tanh(Math.sin(2 * Math.PI * f * t) * 2.2) * 0.14 * (bDt > 0.08 ? 1 : 0.35);
  const hatDt = t % (beat / 2);
  const hat = (hatDt > beat / 4 && hatDt < beat / 4 + 0.04) ? (rand() * 2 - 1) * 0.07 : 0;
  return kick + bass + hat;
});

// 5. City Synth (dreamy synthwave pad & pulse)
writeLoopMp3('city-synth', 12, (t) => {
  const chords = [
    [146.83, 220.0, 293.66, 349.23],
    [116.54, 174.61, 233.08, 293.66],
    [130.81, 196.0, 261.63, 329.63],
    [110.0, 164.81, 220.0, 261.63],
  ];
  const ch = chordAt(t, chords, 3.0);
  const shimmer = ch.reduce((s, f, i) => s + Math.sin(2 * Math.PI * (f + i * 0.35) * t), 0) * 0.1;
  const arp = Math.sin(2 * Math.PI * ch[Math.floor(t / 0.25) % 4] * 2 * t) * Math.exp(-(t % 0.25) * 9) * 0.11;
  return shimmer + arp;
});

// 6. Focus Beat (minimal mellow study loop)
writeLoopMp3('focus-beat', 10, (t, rand) => {
  const notes = [220.0, 261.63, 329.63, 293.66, 196.0, 246.94, 293.66, 261.63];
  const idx = Math.floor(t / 0.625) % notes.length;
  const dt = t % 0.625;
  const chime = epiano(notes[idx], dt) * 0.24;
  const kickDt = t % 1.25;
  const kick = Math.sin(2 * Math.PI * (50 + 60 * Math.exp(-kickDt * 30)) * kickDt) * Math.exp(-kickDt * 12) * 0.18;
  const hiss = (rand() * 2 - 1) * 0.01;
  return chime + kick + hiss;
});
