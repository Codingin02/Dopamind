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
    domain: 'electrical_engineering',
    keywords: [
      'elektro', 'teknik elektro', 'rangkaian', 'pcb', 'arduino', 'esp32', 'mikrokontroler',
      'osiloskop', 'solder', 'multimeter', 'sensor', 'iot', 'tegangan', 'arus', 'resistor',
      'kapasitor', 'dioda', 'transistor', 'op-amp', 'matlab', 'proteus', 'kicad', 'elektronika',
      'plc', 'robotik', 'robot', 'listrik', 'sinyal', 'kontrol', 'pid', 'praktikum', 'lab',
    ],
  },
  {
    domain: 'swimming',
    keywords: [
      'renang', 'berenang', 'kolam', 'swimming', 'pool', 'freestyle', 'gaya bebas', 'gaya dada',
      'klorin', 'lap', 'kickboard', 'pull buoy', 'diving',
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
      'resign', 'kerjaan', 'kantor', 'bos', 'atasan', 'lembur', 'interview', 'karir', 'karier',
    ],
  },
  {
    domain: 'tech_ai',
    keywords: [
      'ai', 'chatgpt', 'gemini', 'claude', 'coding', 'ngoding', 'developer', 'programmer',
      'laptop', 'macbook', 'iphone', 'gadget', 'hp baru', 'aplikasi', 'software', 'framework',
      'tool', 'tools', 'langganan', 'saas', 'setup', 'monitor', 'gpu', 'teknologi', 'tech',
      'startup tech', 'otomasi', 'prompt', 'update baru', 'rilis',
    ],
  },
  {
    domain: 'lifestyle_spending',
    keywords: [
      'checkout', 'belanja', 'self reward', 'self-reward', 'healing', 'liburan', 'staycation',
      'kafe', 'ngopi', 'nongkrong', 'outfit', 'branded', 'sepatu baru', 'tas', 'mobil', 'motor',
      'cicilan', 'paylater', 'gaya hidup', 'konsumtif', 'hedon', 'viral', 'cafe', 'tiket konser',
      'hotel', 'mewah', 'luxury', 'wishlist', 'flash sale', 'diskon',
    ],
  },
  {
    domain: 'health_habits',
    keywords: [
      'tidur', 'begadang', 'insomnia', 'kopi', 'kafein', 'diet', 'puasa', 'makan', 'sehat',
      'sakit', 'lelah fisik', 'pegel', 'dokter', 'checkup', 'kebiasaan', 'habit', 'rutinitas',
      'bangun pagi', 'skincare', 'air putih', 'overtraining', 'cedera', 'dopamin', 'detoks',
      'scroll', 'rebahan', 'mager', 'prokrastinasi', 'nunda', 'jurnal',
    ],
  },
  {
    domain: 'learning_growth',
    keywords: [
      'belajar', 'buku', 'baca', 'kelas', 'kursus', 'course', 'sertifikat', 'kuliah', 'skripsi',
      'kampus', 'ujian', 'nilai', 'ipk', 'beasiswa', 'seminar', 'webinar', 'skill', 'mentor',
      'produktivitas', 'produktif', 'fokus', 'catatan', 'resume', 'bahasa inggris', 'podcast',
    ],
  },
  {
    domain: 'creative_hobby',
    keywords: [
      'foto', 'fotografi', 'kamera', 'desain', 'design', 'musik', 'gitar', 'nyanyi', 'video',
      'editing', 'konten', 'youtube', 'podcast', 'game', 'gaming', 'rank', 'mlbb', 'valorant',
      'menulis', 'nulis', 'gambar', 'ilustrasi', 'karya', 'hobi', 'koleksi', 'travel', 'film',
    ],
  },
  {
    domain: 'family_social',
    keywords: [
      'keluarga', 'ortu', 'orang tua', 'ibu', 'ayah', 'bapak', 'mama', 'papa', 'kakak', 'adik',
      'saudara', 'mertua', 'lebaran', 'ekspektasi', 'tetangga', 'tongkrongan', 'circle',
      'teman lama', 'reuni', 'bandingkan', 'dibandingin', 'gengsi', 'sungkan', 'gak enakan',
    ],
  },
  {
    domain: 'life_meaning',
    keywords: [
      'arah hidup', 'tujuan hidup', 'makna', 'quarter life', 'umur', 'timeline', 'terlambat',
      'ketinggalan', 'sukses cepat', 'filsafat', 'stoic', 'bodo amat', 'tenang', 'cukup',
      'prioritas', 'waktu', 'menyesal', 'pilihan hidup', 'pindah kota', 'sendirian', 'dewasa',
    ],
  },
  {
    domain: 'food_culinary',
    keywords: [
      'makan', 'makanan', 'kuliner', 'nasi goreng', 'bakso', 'mie', 'ramen', 'sate', 'soto',
      'geprek', 'kopi', 'kafe', 'cafe', 'restoran', 'warung', 'masak', 'resep', 'pedas',
      'manis', 'jajan', 'cemilan', 'sarapan', 'makan siang', 'makan malam', 'enak', 'laper',
      'lapar', 'minuman', 'boba', 'matcha', 'es teh', 'steak', 'sushi', 'burger', 'pizza',
    ],
  },
  {
    domain: 'travel_places',
    keywords: [
      'wisata', 'tempat wisata', 'liburan', 'jalan-jalan', 'pantai', 'gunung', 'bukit',
      'air terjun', 'danau', 'curug', 'camping', 'hotel', 'villa', 'jogja', 'bandung',
      'malang', 'batu', 'bali', 'surabaya', 'jakarta', 'bogor', 'puncak', 'semarang',
      'solo', 'bromo', 'dieng', 'labuan bajo', 'destinasi', 'spot foto', 'pemandangan',
      'museum', 'roadtrip',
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
    re: /\b(wajar lah|pantas aja|soalnya gue kerja keras|kalian gak tau perjuanganku|mereka cuma iri|haters|sirik|pada baper|salah sendiri|besok aja|besok senin|butuh istirahat juga)\b/i,
  },
  {
    pattern: 'fomo_chasing',
    weight: 22,
    re: /\b(fomo|takut ketinggalan|tertinggal|semua orang udah|lagi viral|lagi hype|wajib coba|kali ini beda|ikut-ikutan|checkout sekarang|flash sale|buru-buru beli|langganan lagi|all-in|all in)\b/i,
  },
  {
    pattern: 'people_pleasing',
    weight: 16,
    re: /\b(gak enakan|nggak enakan|sungkan|takut dijauhi|takut dibilang egois|gak bisa nolak|susah nolak|yaudah gapapa|ngikut aja|takut ngecewain|takut tersinggung)\b/i,
  },
  {
    pattern: 'comparison_envy',
    weight: 18,
    re: /\b(seumuranku udah|ketinggalan jauh|hidupku lambat|iri banget|iri sih|kenapa dia bisa|kok aku gini-gini|bandingin diri|kalah start|kalah jauh)\b/i,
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

export function detectConversationMode(text = '', { domain = 'daily_life', patterns = [], ego_heat = 22 } = {}) {
  const raw = String(text || '');
  const wantsResource = /(\blink\b|tautan|video|konten|reel|rekomendasi video|kasih lihat|liatin|screenshot|\bss\b|dokumen|\bpdf\b|\bfile\b|catatan|rangkuman|checklist|cariin|cari\s+dong)/i.test(raw);
  if (wantsResource) return 'resource_request';

  const hasEgoPattern = patterns.some((p) =>
    ['hubris_overconfidence', 'humblebrag', 'sadfishing', 'fomo_chasing', 'dopamine_bait', 'numeric_flex'].includes(p)
  );
  if (ego_heat >= 62 && hasEgoPattern) return 'ego_intervention';

  if (
    patterns.includes('genuine_reflection') ||
    patterns.includes('vulnerability') ||
    /\b(butuh saran|minta saran|menurutmu gimana|tolong nasihat|refleksi|bingung harus)\b/i.test(raw)
  ) {
    return 'advice_support';
  }

  if (['food_culinary', 'travel_places', 'creative_hobby', 'daily_life'].includes(domain)) {
    return 'casual_human';
  }
  return 'casual_human';
}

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
  let heat = 22; // relaxed baseline for normal everyday conversation

  for (const rule of PATTERN_RULES) {
    if (rule.re.test(raw)) {
      patterns.push(rule.pattern);
      heat += rule.weight;
    }
  }

  const hasSignal = patterns.some((p) => !['genuine_reflection', 'vulnerability'].includes(p));

  // Late-night impulsive posting nudge (23:00–04:59 local) ONLY when an impulse/ego signal is already present
  const hour = new Date().getHours();
  if ((hour >= 23 || hour < 5) && hasSignal) {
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

  if (options.mediaType === 'video' && hasSignal) heat += 5;
  if (options.app === 'tiktoxin' && hasSignal) heat += 6;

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

  const conversation_mode = detectConversationMode(raw, { domain, patterns, ego_heat });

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
    conversation_mode,
    recommended_cast,
  };
}

export function planReactionCast({ domain, patterns, ego_heat, app }) {
  const candidates = new Set();
  const hasEgoSignal = patterns.some((p) =>
    ['hubris_overconfidence', 'humblebrag', 'sadfishing', 'fomo_chasing', 'dopamine_bait', 'numeric_flex'].includes(p)
  );
  if (domain === 'food_culinary' || domain === 'travel_places' || (ego_heat < 55 && !hasEgoSignal)) {
    ['realist', 'supporter', 'chaos_pal', 'chill_comedian', 'trend_chaser', 'neutral', 'coffee_chill', 'rookie_honest'].forEach((id) =>
      candidates.add(id)
    );
  } else {
    ['neutral', 'realist'].forEach((id) => candidates.add(id));
  }

  if (patterns.includes('hubris_overconfidence') || patterns.includes('numeric_flex') || ego_heat >= 68) {
    candidates.add('skeptic');
    candidates.add('blunt');
    candidates.add('stoic');
    candidates.add('chill_comedian');
  }
  if (patterns.includes('humblebrag') || patterns.includes('dopamine_bait')) {
    candidates.add('skeptic');
    candidates.add('realist');
    candidates.add('quiet_reader');
  }
  if (patterns.includes('fomo_chasing')) {
    candidates.add('fomo_gambler');
    candidates.add('trend_chaser');
    candidates.add('advisor');
    candidates.add('cold_strategist');
  }
  if (patterns.includes('people_pleasing') || domain === 'family_social') {
    candidates.add('people_pleaser');
    candidates.add('idealist_thinker');
    candidates.add('blunt');
    candidates.add('psych_nerd');
  }
  if (patterns.includes('comparison_envy') || domain === 'life_meaning') {
    candidates.add('idealist_thinker');
    candidates.add('wise_elder');
    candidates.add('overthinker');
    candidates.add('stoic');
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
    candidates.add('idealist_thinker');
  }
  if (['finance_crypto', 'stocks_trading', 'sports_athletics', 'career_achievement'].includes(domain)) {
    candidates.add('advisor');
    candidates.add('stoic');
    candidates.add('over_hustler');
  }
  if (['tech_ai', 'lifestyle_spending', 'learning_growth', 'creative_hobby'].includes(domain)) {
    candidates.add('trend_chaser');
    candidates.add('lazy_genius');
    candidates.add('rookie_honest');
    candidates.add('cold_strategist');
    candidates.add('chill_comedian');
  }
  if (domain === 'health_habits') {
    candidates.add('gymbro');
    candidates.add('lazy_mager');
    candidates.add('over_hustler');
    candidates.add('wise_elder');
    candidates.add('supporter');
  }
  if (app === 'chatarsis') {
    candidates.add('stoic');
    candidates.add('advisor');
    candidates.add('idealist_thinker');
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

  // Realistic social reach: TikTok & IG posts always cross 230+ views organically
  const silent_views_min = app === 'tiktoxin' ? 320 : app === 'miragram' ? 245 : 1;
  const silent_views_max = app === 'tiktoxin' ? 9800 : app === 'miragram' ? 4200 : 1;

  return {
    personas: picked,
    suggested_silent_views:
      silent_views_min + Math.floor(Math.random() * Math.max(1, silent_views_max - silent_views_min)),
  };
}

export function computeStaggeredDelaySeconds(persona, timingMode = 'realistic', index = 0) {
  if (timingMode === 'instant') {
    return 2 + index * 2;
  }

  if (timingMode === 'fast') {
    // Realistic short testing window (~18–75s), never 1-second robotic spam
    return 18 + index * 14 + Math.floor(Math.random() * 16);
  }

  // realistic mode: authentic human wall-clock delays anchored to persona chat_style
  const styleRanges = {
    fast_typer: [120, 480],      // 2–8 min
    bubble_spammer: [180, 720],  // 3–12 min
    long_writer: [420, 1500],    // 7–25 min
    moody_cryptic: [360, 2100],  // 6–35 min
    slow_replier: [900, 3300],   // 15–55 min
  };
  const styleRange = persona?.chat_style ? styleRanges[persona.chat_style] : null;
  const minBase = styleRange ? styleRange[0] : Math.max(120, persona?.min_delay_sec ?? 180);
  const maxBase = styleRange
    ? styleRange[1]
    : Math.min(3300, Math.max(600, persona?.max_delay_sec ?? 1800));
  const raw = minBase + (maxBase - minBase) * Math.random();
  const spread = Math.round(raw + index * (90 + Math.floor(Math.random() * 240)));
  return Math.max(120, Math.min(3540, spread));
}

export function domainLabel(domain) {
  const map = {
    finance_crypto: 'Kripto',
    stocks_trading: 'Saham & Trading',
    sports_athletics: 'Olahraga',
    swimming: 'Renang',
    electrical_engineering: 'Teknik Elektro',
    career_achievement: 'Karier & Bisnis',
    tech_ai: 'Teknologi & AI',
    lifestyle_spending: 'Gaya Hidup & Belanja',
    health_habits: 'Kesehatan & Kebiasaan',
    learning_growth: 'Belajar & Diri',
    creative_hobby: 'Hobi & Kreatif',
    emotion_vent: 'Luapan Emosi',
    relationship: 'Relasi',
    family_social: 'Keluarga & Sosial',
    life_meaning: 'Makna & Arah Hidup',
    food_culinary: 'Kuliner & Makanan',
    travel_places: 'Wisata & Tempat',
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
    fomo_chasing: 'FOMO / Ikut Tren',
    people_pleasing: 'Gak Enakan (People Pleasing)',
    comparison_envy: 'Bandingkan Diri / Iri',
    genuine_reflection: 'Refleksi Jujur',
    vulnerability: 'Rentan / Terbuka',
    late_night_impulse: 'Impuls Larut Malam',
    high_arousal: 'Emosi Tinggi',
    open_thought: 'Pikiran Terbuka',
    casual_share: 'Berbagi Santai',
  };
  return map[pattern] || pattern;
}

const ID_STOPWORDS = new Set([
  'yang', 'dan', 'di', 'ke', 'dari', 'ini', 'itu', 'aja', 'kok', 'sih', 'ya', 'ga', 'gak',
  'nggak', 'tidak', 'yg', 'dg', 'dengan', 'untuk', 'pada', 'juga', 'ada', 'bisa', 'udah',
  'sudah', 'lagi', 'kalau', 'kalo', 'cuma', 'padahal', 'tapi', 'namun', 'atau', 'karena',
  'jadi', 'kayak', 'seperti', 'apa', 'saja', 'lah', 'deh', 'nih', 'tuh', 'nya', 'kan',
  'mau', 'biar', 'sama', 'buat', 'lebih', 'masih', 'belum', 'emang', 'bikin', 'terus',
  'semua', 'orang', 'hari', 'minggu', 'bulan', 'tadi', 'kemarin', 'besok', 'kita', 'kamu',
  'aku', 'gue', 'gua', 'lo', 'lu', 'nya', 'pun', 'banget', 'sekali', 'hanya', 'akan',
]);

const EGO_WORDS = new Set([
  'gampang', 'mudah', 'ez', 'jenius', 'paling', 'jago', 'level', 'profit', 'cuan', 'menang',
  'juara', 'rekor', 'altcoin', 'kripto', 'crypto', 'saham', 'porto', 'portofolio', 'pamer',
  'iseng', 'seberapa', 'hebat', 'sombong', 'unggul', 'lancar', 'dewa', 'mudahnya',
  'fomo', 'viral', 'trending', 'hype', 'upgrade', 'branded', 'healing', 'tertinggal',
  'ketinggalan', 'gengsi', 'validasi', 'flex', 'hustle', 'checkout', 'all-in',
]);

const REFLECTION_WORDS = new Set([
  'belajar', 'sadar', 'tenang', 'evaluasi', 'refleksi', 'jujur', 'maaf', 'salah', 'syukur',
  'alhamdulillah', 'istirahat', 'rem', 'ego', 'takut', 'ragu', 'proses', 'sabar', 'disiplin',
  'batas', 'risiko', 'kendali', 'introspeksi', 'terima', 'kasih', 'niat', 'capek',
  'cukup', 'sederhana', 'konsisten', 'tidur', 'pulih', 'hadir', 'tolak', 'jeda', 'makna',
]);

const WRONG_PATTERNS = new Set([
  'hubris_overconfidence', 'humblebrag', 'sadfishing', 'dopamine_bait',
  'numeric_flex', 'self_justification', 'fomo_chasing', 'comparison_envy',
  'late_night_impulse', 'high_arousal',
]);
const RIGHT_PATTERNS = new Set(['genuine_reflection', 'vulnerability']);

export function computeUserEvaluation(db) {
  const posts = db
    .prepare(`SELECT id, app, title, caption, domain, psych_patterns_json, ego_heat, created_at FROM posts WHERE author_type = 'user' ORDER BY created_at ASC`)
    .all();
  const comments = db
    .prepare(`SELECT id, post_id, body, created_at FROM comments WHERE author_type = 'user' ORDER BY created_at ASC`)
    .all();
  const stories = db
    .prepare(`SELECT id, text, created_at FROM stories WHERE author_type = 'user' ORDER BY created_at ASC`)
    .all();
  const chats = db
    .prepare(`SELECT id, thread_id, body, media_type, created_at FROM chat_messages WHERE sender_type = 'user' AND media_type != 'sticker' ORDER BY created_at ASC`)
    .all();

  const allEntries = [
    ...posts.map((p) => ({ text: `${p.title} ${p.caption}`.trim(), app: p.app, created_at: p.created_at })),
    ...comments.map((c) => ({ text: c.body, app: 'comment', created_at: c.created_at })),
    ...stories.map((s) => ({ text: s.text, app: 'story', created_at: s.created_at })),
    ...chats.map((m) => ({ text: m.body, app: 'chat', created_at: m.created_at })),
  ].filter((e) => e.text.length > 0);

  let totalWords = 0;
  let totalSentences = 0;
  let egoWords = 0;
  let reflectionWords = 0;
  const wordFreq = {};
  const hourHistogram = Array.from({ length: 24 }, (_, hour) => ({ hour, count: 0 }));

  for (const entry of allEntries) {
    const h = new Date(entry.created_at).getHours();
    if (hourHistogram[h]) hourHistogram[h].count += 1;

    const sentences = entry.text
      .split(/[.!?\n]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    totalSentences += Math.max(1, sentences.length);

    const words = entry.text
      .toLowerCase()
      .replace(/[^a-z0-9%+\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 2);
    totalWords += words.length;

    for (const w of words) {
      if (EGO_WORDS.has(w)) egoWords += 1;
      if (REFLECTION_WORDS.has(w)) reflectionWords += 1;
      if (w.length >= 3 && !ID_STOPWORDS.has(w) && !/^\d+$/.test(w)) {
        wordFreq[w] = (wordFreq[w] || 0) + 1;
      }
    }
  }

  const topWords = Object.entries(wordFreq)
    .map(([word, count]) => ({ word, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 14);

  // Ego trend & "Kapan Aku Salah vs Kapan Aku Benar" from telemetry + user posts
  const telRows = db
    .prepare(`SELECT * FROM telemetry ORDER BY created_at ASC LIMIT 40`)
    .all()
    .map((t) => {
      let pats = [];
      try {
        pats = JSON.parse(t.patterns_json || '[]');
      } catch {}
      return { ...t, patterns: pats };
    });

  const egoTrend = telRows.map((t, i) => ({
    index: i + 1,
    ego_heat: t.ego_heat,
    source_app: t.source_app,
    domain_label: domainLabel(t.domain),
    date_label: new Date(t.created_at).toLocaleDateString('id-ID', { day: '2-digit', month: 'short' }),
    summary: t.reflection_summary || domainLabel(t.domain),
  }));

  const wrongMap = {};
  const rightMap = {};
  const wrongExamples = [];
  const rightExamples = [];

  for (const t of telRows) {
    const isGenuine = t.patterns.includes('genuine_reflection') && t.ego_heat < 60;
    const hasWrong = !isGenuine && (t.patterns.some((p) => WRONG_PATTERNS.has(p)) || t.ego_heat >= 62);
    const hasRight = isGenuine || t.patterns.some((p) => RIGHT_PATTERNS.has(p)) || t.ego_heat <= 42;
    for (const p of t.patterns) {
      if (!isGenuine && WRONG_PATTERNS.has(p)) wrongMap[p] = (wrongMap[p] || 0) + 1;
      if (RIGHT_PATTERNS.has(p)) rightMap[p] = (rightMap[p] || 0) + 1;
    }
    if (hasWrong && t.reflection_summary) {
      wrongExamples.push({ app: t.source_app, domain_label: domainLabel(t.domain), ego_heat: t.ego_heat, text: t.reflection_summary });
    }
    if (hasRight && t.reflection_summary) {
      rightExamples.push({ app: t.source_app, domain_label: domainLabel(t.domain), ego_heat: t.ego_heat, text: t.reflection_summary });
    }
  }

  const wrongReasons = Object.entries(wrongMap)
    .map(([k, count]) => ({ pattern: k, label: patternLabel(k), count }))
    .sort((a, b) => b.count - a.count);
  const rightReasons = Object.entries(rightMap)
    .map(([k, count]) => ({ pattern: k, label: patternLabel(k), count }))
    .sort((a, b) => b.count - a.count);

  const avgHeat = telRows.length
    ? telRows.reduce((s, t) => s + (t.ego_heat || 0), 0) / telRows.length
    : 35;

  const lateCount = allEntries.filter((e) => {
    const h = new Date(e.created_at).getHours();
    return h >= 23 || h < 5;
  }).length;
  const fomoCount = (wrongMap.fomo_chasing || 0) + (wrongMap.comparison_envy || 0) + (wrongMap.dopamine_bait || 0);
  const boundaryIssues = wrongMap.people_pleasing || 0;
  const egoBiasCount =
    (wrongMap.hubris_overconfidence || 0) + (wrongMap.humblebrag || 0) + (wrongMap.self_justification || 0);
  const genuineTotal = (rightMap.genuine_reflection || 0) + (rightMap.vulnerability || 0);
  const totalWordsSafe = Math.max(1, egoWords + reflectionWords);
  const reflRatio = reflectionWords / totalWordsSafe;

  const clamp = (n) => Math.max(18, Math.min(98, Math.round(n)));
  const selfControl = clamp(100 - avgHeat * 0.55 - egoBiasCount * 4 + genuineTotal * 3);
  const honesty = clamp(45 + reflRatio * 48 + genuineTotal * 5 - (wrongMap.humblebrag || 0) * 8);
  const fomoResistance = clamp(92 - fomoCount * 13 - (wrongMap.numeric_flex || 0) * 4);
  const socialBoundary = clamp(84 - boundaryIssues * 14 - (wrongMap.sadfishing || 0) * 10 + (rightMap.genuine_reflection || 0) * 3);
  const rhythmDiscipline = clamp(
    90 - (allEntries.length ? (lateCount / allEntries.length) * 45 : 0) - (wrongMap.late_night_impulse || 0) * 8
  );

  const dimensions = [
    { key: 'self_control', label: 'Kendali Ego', score: selfControl },
    { key: 'honesty', label: 'Kejujuran Diri', score: honesty },
    { key: 'fomo_resistance', label: 'Tahan FOMO', score: fomoResistance },
    { key: 'social_boundary', label: 'Batas Sosial', score: socialBoundary },
    { key: 'rhythm_discipline', label: 'Ritme & Jam', score: rhythmDiscipline },
  ];
  const clarity_score = Math.round(
    dimensions.reduce((sum, d) => sum + d.score, 0) / dimensions.length
  );

  const peakHourEntry = [...hourHistogram].sort((a, b) => b.count - a.count)[0];
  const action_tips = [];
  if (fomoResistance < 70 || fomoCount > 0) {
    action_tips.push('Terapkan jeda 24 jam sebelum ikut tren, beli barang non-kebutuhan, atau naikkan risiko di pasar.');
  }
  if (selfControl < 70 || egoBiasCount > 0) {
    action_tips.push('Pisahkan hasil hoki dari kemampuan: tulis 1 skenario terburuk setiap kali merasa paling yakin.');
  }
  if (rhythmDiscipline < 75 || lateCount > 0) {
    action_tips.push(`Kurangi posting impulsif larut malam${peakHourEntry?.count ? ` (jam paling aktifmu sekitar ${String(peakHourEntry.hour).padStart(2, '0')}:00)` : ''}.`);
  }
  if (honesty < 68) {
    action_tips.push('Buang kalimat pembungkus "cuma iseng/receh" — kalau bangga, akui jujur tanpa merendah untuk dipuji.');
  }
  if (socialBoundary < 72) {
    action_tips.push('Latih menolak 1 ajakan atau permintaan kecil minggu ini dengan kalimat sopan tanpa alasan panjang.');
  }
  const fallbackTips = [
    'Pertahankan check-in singkat 10 detik setiap pagi sebelum membuka feed atau grafik.',
    'Balas 1 komentar paling kritis dengan pertanyaan balik yang tenang, bukan pembelaan.',
    'Catat minimal 1 progres tanpa membandingkan garis start dengan orang lain.',
  ];
  for (const ft of fallbackTips) {
    if (action_tips.length >= 3) break;
    if (!action_tips.includes(ft)) action_tips.push(ft);
  }

  // Community mirror stats (how the 42-person community mirrors the user)
  const challengeAgg = db
    .prepare(`
      SELECT p.id, p.display_name, p.handle, p.accent_color, COUNT(*) as c
      FROM comments c
      JOIN personas p ON p.id = c.persona_id
      WHERE c.status = 'delivered' AND c.sentiment IN ('critical', 'sarcastic')
      GROUP BY p.id ORDER BY c DESC LIMIT 1
    `)
    .get();
  const supportAgg = db
    .prepare(`
      SELECT p.id, p.display_name, p.handle, p.accent_color, COUNT(*) as c
      FROM comments c
      JOIN personas p ON p.id = c.persona_id
      WHERE c.status = 'delivered' AND c.sentiment IN ('warm', 'wise', 'advice', 'grounded')
      GROUP BY p.id ORDER BY c DESC LIMIT 1
    `)
    .get();
  const totalCommentsReceived = db
    .prepare(`SELECT COUNT(*) as c FROM comments c JOIN posts po ON po.id = c.post_id WHERE po.author_type = 'user' AND c.author_type = 'persona' AND c.status = 'delivered'`)
    .get().c;
  const activePersonasCount = db.prepare(`SELECT COUNT(*) as c FROM personas WHERE active = 1`).get().c;

  return {
    clarity_score,
    dimensions,
    action_tips: action_tips.slice(0, 3),
    community_mirror: {
      total_comments_received: totalCommentsReceived,
      top_challenger: challengeAgg || null,
      top_supporter: supportAgg || null,
      active_personas_count: activePersonasCount,
    },
    ego_trend: egoTrend,
    balance: {
      wrong_count: wrongExamples.length,
      right_count: rightExamples.length,
      wrong_reasons: wrongReasons,
      right_reasons: rightReasons,
      wrong_examples: wrongExamples.slice(-4).reverse(),
      right_examples: rightExamples.slice(-4).reverse(),
    },
    word_stats: {
      total_entries: allEntries.length,
      total_words: totalWords,
      total_sentences: totalSentences,
      avg_words_per_entry: allEntries.length ? Math.round((totalWords / allEntries.length) * 10) / 10 : 0,
      avg_words_per_sentence: totalSentences ? Math.round((totalWords / totalSentences) * 10) / 10 : 0,
      ego_word_count: egoWords,
      reflection_word_count: reflectionWords,
      top_words: topWords,
      hour_histogram: hourHistogram,
    },
  };
}
