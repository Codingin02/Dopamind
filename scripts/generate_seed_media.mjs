import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SEED_DIR = path.resolve(__dirname, '..', 'public', 'seed');
fs.mkdirSync(SEED_DIR, { recursive: true });

// 1) Clean editorial SVG visuals for Miragram starter posts
const svgDesk = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 1080">
  <defs>
    <linearGradient id="bg1" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#0b0f14"/>
      <stop offset="55%" stop-color="#111827"/>
      <stop offset="100%" stop-color="#05070a"/>
    </linearGradient>
    <linearGradient id="line1" x1="0" y1="1" x2="1" y2="0">
      <stop offset="0%" stop-color="#10b981" stop-opacity="0.15"/>
      <stop offset="100%" stop-color="#34d399" stop-opacity="0.95"/>
    </linearGradient>
    <linearGradient id="area1" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#10b981" stop-opacity="0.32"/>
      <stop offset="100%" stop-color="#10b981" stop-opacity="0"/>
    </linearGradient>
    <radialGradient id="glow1" cx="72%" cy="32%" r="42%">
      <stop offset="0%" stop-color="#10b981" stop-opacity="0.22"/>
      <stop offset="100%" stop-color="#10b981" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="1080" height="1080" fill="url(#bg1)"/>
  <rect width="1080" height="1080" fill="url(#glow1)"/>
  <g stroke="#ffffff" stroke-opacity="0.06" stroke-width="1">
    <line x1="80" y1="220" x2="1000" y2="220"/><line x1="80" y1="360" x2="1000" y2="360"/>
    <line x1="80" y1="500" x2="1000" y2="500"/><line x1="80" y1="640" x2="1000" y2="640"/>
    <line x1="80" y1="780" x2="1000" y2="780"/>
    <line x1="220" y1="180" x2="220" y2="820"/><line x1="420" y1="180" x2="420" y2="820"/>
    <line x1="620" y1="180" x2="620" y2="820"/><line x1="820" y1="180" x2="820" y2="820"/>
  </g>
  <path d="M 100 720 C 200 700, 260 640, 340 655 C 430 670, 500 540, 580 560 C 660 580, 720 410, 810 380 C 890 355, 930 270, 980 245 L 980 780 L 100 780 Z" fill="url(#area1)"/>
  <path d="M 100 720 C 200 700, 260 640, 340 655 C 430 670, 500 540, 580 560 C 660 580, 720 410, 810 380 C 890 355, 930 270, 980 245" fill="none" stroke="url(#line1)" stroke-width="6" stroke-linecap="round"/>
  <circle cx="980" cy="245" r="10" fill="#34d399"/>
  <circle cx="980" cy="245" r="24" fill="#34d399" fill-opacity="0.18"/>
  <g font-family="Inter, Segoe UI, sans-serif">
    <rect x="84" y="90" width="210" height="44" rx="22" fill="#10b981" fill-opacity="0.14" stroke="#34d399" stroke-opacity="0.4"/>
    <text x="189" y="119" text-anchor="middle" fill="#6ee7b7" font-size="20" font-weight="600" letter-spacing="2">Q4 JURNAL</text>
    <text x="84" y="885" fill="#9ca3af" font-size="24" font-weight="500" letter-spacing="1">CATATAN PORTOFOLIO</text>
    <text x="84" y="950" fill="#f9fafb" font-size="60" font-weight="700">Konsisten Hijau —</text>
    <text x="84" y="1008" fill="#6b7280" font-size="30" font-weight="400">“berapa persen skill, berapa persen tailwind pasar?”</text>
  </g>
</svg>`;

const svgReality = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 1080">
  <defs>
    <linearGradient id="bg2" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#141416"/>
      <stop offset="100%" stop-color="#050506"/>
    </linearGradient>
    <radialGradient id="spot" cx="50%" cy="46%" r="52%">
      <stop offset="0%" stop-color="#27272a" stop-opacity="0.8"/>
      <stop offset="100%" stop-color="#000000" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="1080" height="1080" fill="url(#bg2)"/>
  <rect width="1080" height="1080" fill="url(#spot)"/>
  <rect x="86" y="86" width="908" height="908" rx="40" fill="none" stroke="#ffffff" stroke-opacity="0.09" stroke-width="2"/>
  <g font-family="Inter, Segoe UI, sans-serif">
    <text x="150" y="195" fill="#71717a" font-size="22" font-weight="600" letter-spacing="4">23:40 WIB • REALITAS</text>
    <line x1="150" y1="228" x2="290" y2="228" stroke="#34d399" stroke-width="3"/>
    <text x="150" y="380" fill="#fafafa" font-size="78" font-weight="700">95 dari 100</text>
    <text x="150" y="468" fill="#fafafa" font-size="78" font-weight="700">orang cuma</text>
    <text x="150" y="556" fill="#a1a1aa" font-size="78" font-weight="700">lewat scroll.</text>
    <text x="150" y="690" fill="#d4d4d8" font-size="34" font-weight="400">Mereka juga sibuk memikirkan hidup,</text>
    <text x="150" y="742" fill="#d4d4d8" font-size="34" font-weight="400">pekerjaan, dan tagihannya sendiri.</text>
    <text x="150" y="838" fill="#34d399" font-size="30" font-weight="600">Itu bukan penghinaan. Itu kebebasan.</text>
    <text x="150" y="925" fill="#52525b" font-size="22" font-weight="500">@bima.realita  ·  Miragram</text>
  </g>
</svg>`;

const svgSport = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 1080">
  <defs>
    <linearGradient id="bg3" x1="0" y1="0" x2="0.8" y2="1">
      <stop offset="0%" stop-color="#1c120d"/>
      <stop offset="52%" stop-color="#111113"/>
      <stop offset="100%" stop-color="#040405"/>
    </linearGradient>
    <radialGradient id="amber" cx="30%" cy="28%" r="48%">
      <stop offset="0%" stop-color="#f97316" stop-opacity="0.28"/>
      <stop offset="100%" stop-color="#f97316" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="1080" height="1080" fill="url(#bg3)"/>
  <rect width="1080" height="1080" fill="url(#amber)"/>
  <g fill="none" stroke="#f97316" stroke-opacity="0.22" stroke-width="2">
    <circle cx="540" cy="490" r="190"/>
    <circle cx="540" cy="490" r="280"/>
    <circle cx="540" cy="490" r="370" stroke-dasharray="14 14"/>
    <line x1="120" y1="490" x2="960" y2="490"/>
    <line x1="540" y1="120" x2="540" y2="860"/>
  </g>
  <g font-family="Inter, Segoe UI, sans-serif" text-anchor="middle">
    <text x="540" y="458" fill="#fb923c" font-size="24" font-weight="600" letter-spacing="5">MATCH WIN · 17:45</text>
    <text x="540" y="545" fill="#fafafa" font-size="112" font-weight="800">5 – 2</text>
    <text x="540" y="610" fill="#a1a1aa" font-size="28" font-weight="500">Waspada efek halo setelah menang</text>
    <text x="540" y="950" fill="#e4e4e7" font-size="30" font-weight="600">Lapangan ≠ Market</text>
    <text x="540" y="998" fill="#71717a" font-size="24">Mulai besok tetap dari nol.</text>
  </g>
</svg>`;

fs.writeFileSync(path.join(SEED_DIR, 'miragram-desk.svg'), svgDesk);
fs.writeFileSync(path.join(SEED_DIR, 'miragram-reality.svg'), svgReality);
fs.writeFileSync(path.join(SEED_DIR, 'miragram-sport.svg'), svgSport);
console.log('Generated 3 Miragram editorial SVGs.');

// 2) Two sleek looping 540x960 vertical ambient MP4 videos via ffmpeg (real Range video playback!)
const hasFfmpeg = (() => {
  try {
    execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
})();

if (hasFfmpeg) {
  const mkVideo = (outName, expr, drawTitle, drawSub, colorHex) => {
    const outPath = path.join(SEED_DIR, outName);
    const vf = [
      `geq=lum='${expr}':cb=128:cr=128`,
      `drawbox=x=36:y=36:w=468:h=888:color=${colorHex}@0.28:t=2`,
      `drawtext=text='${drawTitle}':fontcolor=white:fontsize=34:x=(w-text_w)/2:y=380`,
      `drawtext=text='${drawSub}':fontcolor=0x9ca3af:fontsize=20:x=(w-text_w)/2:y=432`,
      `format=yuv420p`,
    ].join(',');
    try {
      execFileSync(
        'ffmpeg',
        [
          '-y',
          '-f', 'lavfi',
          '-i', 'color=c=#09090b:s=540x960:d=5:r=24',
          '-f', 'lavfi',
          '-i', 'anullsrc=r=44100:cl=stereo',
          '-t', '5',
          '-vf', vf,
          '-c:v', 'libx264',
          '-preset', 'ultrafast',
          '-crf', '30',
          '-movflags', '+faststart',
          '-c:a', 'aac',
          '-b:a', '32k',
          '-shortest',
          outPath,
        ],
        { stdio: 'pipe' }
      );
      console.log(`Generated ${outName} (${Math.round(fs.statSync(outPath).size / 1024)} KB)`);
    } catch (err) {
      // Fallback without drawtext (in case ffmpeg lacks libfreetype fontconfig default)
      execFileSync(
        'ffmpeg',
        [
          '-y',
          '-f', 'lavfi',
          '-i', 'color=c=#0b1220:s=540x960:d=5:r=24',
          '-vf', `geq=lum='${expr}':cb=128:cr=128,drawbox=x=44:y=44:w=452:h=872:color=${colorHex}@0.35:t=2,format=yuv420p`,
          '-c:v', 'libx264',
          '-preset', 'ultrafast',
          '-crf', '30',
          '-movflags', '+faststart',
          '-t', '5',
          outPath,
        ],
        { stdio: 'ignore' }
      );
      console.log(`Generated ${outName} (no-text fallback, ${Math.round(fs.statSync(outPath).size / 1024)} KB)`);
    }
  };

  mkVideo(
    'tiktoxin-market.mp4',
    'clip(22+8*sin(Y/95+T*1.4)+5*cos(X/75-T*1.1),10,42)',
    'ALTCOIN  +140%',
    'cek ulang niat unggahan ini',
    '0x25f4ee'
  );
  mkVideo(
    'tiktoxin-quiet.mp4',
    'clip(20+7*sin((X+Y)/120+T*0.9)+5*cos(Y/90-T*0.7),10,40)',
    'EGO  VS  TENANG',
    'ujian terbesar justru saat menang',
    '0x60a5fa'
  );
} else {
  console.log('ffmpeg not found — skipping MP4 generation.');
}
