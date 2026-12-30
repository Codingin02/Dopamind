// Psychological signal analyzer (metadata & randomized scheduling only — NOT canned replies).

const DOMAIN_RULES = [
  {
    domain: 'finance_crypto',
    keywords: [
      'crypto', 'kripto', 'btc', 'bitcoin', 'eth', 'ethereum', 'altcoin', 'sol', 'solana',
      'meme', 'memecoin', 'leverage', 'futures', 'long', 'short', 'liquidation', 'likuid',
      'airdrop', 'whale', 'pump', 'dump', 'bull', 'bear', 'to the moon', 'ath', 'pnl', 'cuan kripto',
    ],
  },
  {
    domain: 'stocks_trading',
    keywords: [
      'saham', 'ihsg', 'bbca', 'bbri', 'goto', 'ara', 'arb', 'bandar', 'emiten', 'dividen',
      'lot', 'scalping', 'swing', 'trading', 'trader', 'profit', 'cuan', 'loss', 'cutloss',
      'floating', 'portofolio', 'porto', 'equity', 'nasdaq', 'forex', 'gold', 'xau', 'roi',
      'winrate', 'market', 'investasi', 'bagger', 'multibagger', 'entry', 'tp', 'sl',
    ],
  },
  {
    domain: 'sports_athletics',
    keywords: [
      'gym', 'workout', 'fitness', 'pr', 'bench', 'squat', 'deadlift', 'lari', 'run', 'pace',
      'marathon', '5k', '10k', 'futsal', 'bola', 'basket', 'badminton', 'bultang', 'tennis',
      'padel', 'boxing', 'muaythai', 'mma', 'renang', 'sepeda', 'gowes', 'menang', 'juara',
      'tanding', 'turnamen', 'sparring', 'otot', 'abs', 'cutting', 'bulking', 'olahraga', 'match',
    ],
  },
  {
    domain: 'career_achievement',
    keywords: [
      'omset', 'omzet', 'gaji', 'bonus', 'promosi', 'client', 'klien', 'project', 'startup',
      'bisnis', 'business', 'deal', 'closing', 'revenue', 'sales', 'sukses', 'pencapaian',
      'target', 'milestone', 'lulus', 'award', 'menang lomba', 'freelance', 'founder', 'ceo',
    ],
  },
  {
    domain: 'emotion_vent',
    keywords: [
      'capek', 'lelah', 'burnout', 'kosong', 'hampa', 'sedih', 'galau', 'nangis', 'kecewa',
      'marah', 'kesal', 'muak', 'benci', 'iri', 'takut', 'cemas', 'anxiety', 'overthinking',
      'sendiri', 'kesepian', 'gak ada yang ngerti', 'tidak ada yang peduli', 'stres', 'stress',
      'bingung', 'down', 'patah', 'rugi', 'hancur', 'salah langkah', 'ego', 'sombong',
    ],
  },
  {
    domain: 'relationship',
    keywords: [
      'pacar', 'mantan', 'gebetan', 'doi', 'pasangan', 'keluarga', 'ortu', 'orang tua',
      'teman', 'sahabat', 'circle', 'toxic', 'diabaikan', 'ghosting', 'cemburu', 'putus',
      'nikah', 'rumah tangga', 'sayang', 'rindu', 'kangen', 'chat', 'balas',
    ],
  },
];

const PATTERN_RULES = [
  {
    pattern: 'hubris_overconfidence',
    weight: 28,
    re: /\b(gampang|mudah banget|terlalu mudah|ez|easy|ezpz|gak ada lawan|tanpa lawan|jenius|master|god|dewa|paling jago|selalu benar|selalu profit|100%|anti rugi|gak mungkin kalah|rekor lagi|udah beda level|level beda|kalian masih|orang biasa gak bakal|cuma aku|gue doang|gua doang|all in|all-in|full margin)\b/i,
  },
  {
    pattern: 'humblebrag',
    weight: 24,
    re: /\b(iseng aja|cuma iseng|padahal biasa aja|gak seberapa|bukan apa-apa|cuma hoki|kebetulan aja|gak niat|belum apa-apa|tipis-tipis|receh aja|malu sebenernya|gak pamer|bukan maksud pamer|no flex|humble|masih pemula sih tapi|cuma segini doang)\b/i,
  },
  {
    pattern: 'sadfishing',
    weight: 22,
    re: /\b(gak ada yang peduli|biar aku sendiri|yaudah lah|capek jadi orang kuat|purapura kuat|pura-pura kuat|gak usah ditanya|biasa aja kok padahal|percuma|sia-sia|siapa juga yang mau|hilang aja|menghilang|hapus akun)\b/i,
  },
  {
    pattern: 'dopamine_bait',
    weight: 18,
    re: /\b(rate dong|gimana menurut kalian|spill|kasih nilai|cakep gak|keren gak|gila gak|parah sih ini|cek ombak|tes dulu|valid gak|setuju gak|komen di bawah|like kalau|bukan kaleng)\b/i,
  },
  {
    pattern: 'numeric_flex',
    weight: 20,
    re: /(\b\d{2,4}\s?%|\bx[2-9]\d?\b|\b\d+\s?(jt|juta|miliar|milyar|k|rb|ribu|usd|usdt|\$|rp)\b|\bpace\s?[2-4][:.]\d{2}\b|\b\d{3}\s?kg\b)/i,
  },
  {
    pattern: 'self_justification',
    weight: 14,
    re: /\b(wajar lah|pantas aja|soalnya gue kerja keras|kalian gak tau perjuanganku|mereka cuma iri|haters|sirik|pada baper|salah sendiri)\b/i,
  },
  {
    pattern: 'genuine_reflection',
    weight: -18,
    re: /\b(belajar|evaluasi|sadar|refleksi|terima kasih|bersyukur|salahku|akui|koreksi|khawatir|takut kebablasan|takut sombong|rem ego|turunin ego|jurnal|introspeksi|pengen lebih tenang|minta masukan|jujur aja aku)\b/i,
  },
  {
    pattern: 'vulnerability',
    weight: -12,
    re: /\b(bingung|ragu|takut salah|jujur capek|butuh perspektif|butuh saran|lagi di bawah|lagi kalah|lagi loss|rugi tapi|nyerah|gak yakin)\b/i,
  },
];

export function analyzePsychology(text = '', options = {}) {
  const raw = String(text || '').trim();
  const lower = raw.toLowerCase();
  const explicitDomain = options.domain && options.domain !== 'auto' ? options.domain : null;

  let domain = explicitDomain || 'daily_life';
  let bestScore = 0;
  if (!explicitDomain && lower) {
    for (const rule of DOMAIN_RULES) {
      let score = 0;
      for (const kw of rule.keywords) {
        if (lower.includes(kw)) score += kw.includes(' ') ? 2 : 1;
      }
      if (score > bestScore) {
        bestScore = score;
        domain = rule.domain;
      }
    }
  }

  const patterns = [];
  let heat = 34; // baseline neutral social heat

  for (const rule of PATTERN_RULES) {
    if (rule.re.test(raw)) {
      patterns.push(rule.pattern);
      heat += rule.weight;
    }
  }

  // Late-night impulsive posting nudge (23:00–04:59 local)
  const hour = new Date().getHours();
  if (hour >= 23 || hour < 5) {
    patterns.push('late_night_impulse');
    heat += 10;
  }

  // Caps or heavy exclamation/emoji energy
  const exclCount = (raw.match(/!/g) || []).length;
  if (exclCount >= 3) {
    heat += 8;
    if (!patterns.includes('dopamine_bait')) patterns.push('high_arousal');
  }
  const letters = raw.replace(/[^a-zA-Z]/g, '');
  if (letters.length >= 12 && letters.replace(/[^A-Z]/g, '').length / letters.length > 0.55) {
    heat += 8;
    if (!patterns.includes('high_arousal')) patterns.push('high_arousal');
  }

  if (options.mediaType === 'video') heat += 5;
  if (options.app === 'tiktoxin') heat += 6;

  // Finance/crypto/sports wins tend to escalate overconfidence
  if (['finance_crypto', 'stocks_trading', 'sports_athletics'].includes(domain) && patterns.includes('numeric_flex')) {
    heat += 10;
  }

  if (patterns.length === 0) {
    patterns.push(raw.length > 120 ? 'open_thought' : 'casual_share');
  }

  const ego_heat = Math.max(5, Math.min(100, Math.round(heat)));

  const ego_risk_level =
    ego_heat >= 75 ? 'tinggi' : ego_heat >= 50 ? 'waspada' : ego_heat >= 28 ? 'seimbang' : 'membumi';

  // Suggest a realistic, proportional cast — NOT everyone replies to every post!
  const recommended_cast = planReactionCast({
    domain,
    patterns,
    ego_heat,
    app: options.app || 'tiktoxin',
  });

  return {
    domain,
    patterns,
    ego_heat,
    ego_risk_level,
    recommended_cast,
  };
}

export function planReactionCast({ domain, patterns, ego_heat, app }) {
  const candidates = new Set();
  const alwaysConsider = ['neutral', 'realist'];
  alwaysConsider.forEach((id) => candidates.add(id));

  if (patterns.includes('hubris_overconfidence') || patterns.includes('numeric_flex') || ego_heat >= 68) {
    candidates.add('skeptic');
    candidates.add('blunt');
    candidates.add('stoic');
  }
  if (patterns.includes('humblebrag') || patterns.includes('dopamine_bait')) {
    candidates.add('skeptic');
    candidates.add('realist');
  }
  if (patterns.includes('sadfishing') || patterns.includes('vulnerability') || domain === 'emotion_vent') {
    candidates.add('empath');
    candidates.add('stoic');
    candidates.add('skeptic');
  }
  if (patterns.includes('genuine_reflection') || domain === 'relationship') {
    candidates.add('supporter');
    candidates.add('stoic');
    candidates.add('empath');
  }
  if (['finance_crypto', 'stocks_trading', 'sports_athletics', 'career_achievement'].includes(domain)) {
    candidates.add('advisor');
    candidates.add('stoic');
  }
  if (app === 'chatarsis') {
    candidates.add('stoic');
    candidates.add('advisor');
  }

  const list = [...candidates];
  // Shuffle deterministically-ish with Math.random so real usage feels unpredictable
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }

  // Real social media: sometimes only 2 people react, occasionally 4-5, rarely all.
  const targetCount = app === 'chatarsis' ? 1 : ego_heat >= 70 ? 4 : Math.random() < 0.25 ? 2 : 3;
  const picked = list.slice(0, Math.max(1, Math.min(targetCount, list.length)));

  // Include silent "seen_ignore" count expectation
  const silent_views_min = app === 'tiktoxin' ? 18 : app === 'miragram' ? 11 : 1;
  const silent_views_max = app === 'tiktoxin' ? 140 : app === 'miragram' ? 62 : 1;

  return {
    personas: picked,
    suggested_silent_views:
      silent_views_min + Math.floor(Math.random() * Math.max(1, silent_views_max - silent_views_min)),
  };
}

export function computeStaggeredDelaySeconds(persona, timingMode = 'realistic', index = 0) {
  if (timingMode === 'instant') {
    return index === 0 ? 1 : 1 + index * 2;
  }

  const minBase = persona?.min_delay_sec ?? 45;
  const maxBase = persona?.max_delay_sec ?? 600;
  const jitter = Math.random();
  // Skew slightly earlier for some reactions, later for reflective ones
  const raw = minBase + (maxBase - minBase) * (0.2 + 0.8 * jitter);

  if (timingMode === 'fast') {
    // Scaled to 4s–95s so user can watch staggered organic arrivals live
    const scaled = Math.max(4, Math.min(95, Math.round((raw / 2400) * 85) + 4 + index * 7));
    return scaled + Math.floor(Math.random() * 6);
  }

  // realistic mode: spread randomly from ~25 seconds up to ~40 minutes
  const spread = Math.max(25, Math.round(raw + index * (40 + Math.random() * 140)));
  return spread;
}

export function domainLabel(domain) {
  const map = {
    finance_crypto: 'Kripto',
    stocks_trading: 'Saham & Trading',
    sports_athletics: 'Olahraga',
    career_achievement: 'Karier & Bisnis',
    emotion_vent: 'Luapan Emosi',
    relationship: 'Relasi',
    daily_life: 'Keseharian',
    general: 'Umum',
  };
  return map[domain] || 'Umum';
}

export function patternLabel(pattern) {
  const map = {
    hubris_overconfidence: 'Overconfidence / Ego Tinggi',
    humblebrag: 'Humblebrag',
    sadfishing: 'Sadfishing',
    dopamine_bait: 'Pancing Validasi',
    numeric_flex: 'Flex Angka',
    self_justification: 'Pembelaan Diri',
    genuine_reflection: 'Refleksi Jujur',
    vulnerability: 'Rentan / Terbuka',
    late_night_impulse: 'Impuls Larut Malam',
    high_arousal: 'Emosi Tinggi',
    open_thought: 'Pikiran Terbuka',
    casual_share: 'Berbagi Santai',
  };
  return map[pattern] || pattern;
}
