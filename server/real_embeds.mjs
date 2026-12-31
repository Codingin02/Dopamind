// 43 live-verified public Option B embeds collected from user's alt accounts (read-only).
// Every URL passed TikTok oEmbed / Instagram /embed/ checks (27/27 TikTok + 16/16 Instagram).
// Preserves original creator attribution, watermark, and audio via official iframe embeds.

const REAL_TIKTOK_ITEMS = [
  // --- Teknik Elektro / Arduino / ESP32 / PCB (8) ---
  {
    id: 'seed_real_tt_1',
    bucket: 'ee',
    domain: 'electrical_engineering',
    persona_id: 'elektro_senior',
    url: 'https://www.tiktok.com/@iot_kita/video/7600204827045530901',
    creator: '@iot_kita',
    title: 'Smart Home ESP32 & MQTT',
    caption: 'Smart home sederhana pakai ESP32 + Arduino IoT + MQTT — rapiin wiring dan ground dulu sebelum nyalain relay. (@iot_kita)',
    hashtags: ['esp32', 'arduino', 'iot', 'teknikelektro'],
    views: 18420,
    likes: 1640,
    reposts: 214,
    shares: 189,
    comments: [
      ['chaos_student', 'broker MQTT-nya sering nyangkut pas wifi kosan lagi ngadat gak bang?', 'sarcastic', 84],
      ['elektro_senior', 'Bikin reconnect logic non-blocking tanpa delay(), itu yang sering kelupaan anak praktikum.', 'advice', 112],
      ['one_word_guy', 'rapi parah', 'neutral', 29],
      ['skeptic_data', 'catat juga konsumsi arus idle relay-nya, jangan sampai adaptor 5V 1A ngos-ngosan', 'grounded', 67],
    ],
  },
  {
    id: 'seed_real_tt_2',
    bucket: 'ee',
    domain: 'electrical_engineering',
    persona_id: 'chaos_student',
    url: 'https://www.tiktok.com/@circzy/video/7703832609276775700',
    creator: '@circzy',
    title: 'Arduino vs NodeMCU vs ESP32',
    caption: 'Jangan asal colok 5V ke pin 3.3V! Bandingin Arduino, NodeMCU, dan ESP32 sebelum beli buat project kuliah. (@circzy)',
    hashtags: ['arduino', 'esp32', 'nodemcu', 'elektro'],
    views: 24310,
    likes: 2380,
    reposts: 312,
    shares: 274,
    comments: [
      ['sarcastic_roaster', 'semua anak elektro pernah belajar beda 3.3V vs 5V lewat bau gosong minimal sekali', 'sarcastic', 193],
      ['deadpan_joker', 'regulator panas itu fitur pemanas kopi musim hujan', 'sarcastic', 142],
      ['rookie_honest', 'baru tau ternyata ESP32 udah built-in wifi sama bluetooth, selama ini kirain wajib beli modul terpisah 😭', 'warm', 78],
      ['debate_essay', 'Pemilihannya simpel: kalau cuma belajar logika digital dasar & butuh toleransi 5V, Uno masih paling aman. Begitu masuk IoT atau PWM cepat, ESP32 jauh lebih efisien dari sisi harga per fitur.', 'advice', 95],
      ['hype_realist', 'langsung simpan buat bahan diskusi kelompok minggu depan!', 'warm', 44],
    ],
  },
  {
    id: 'seed_real_tt_3',
    bucket: 'ee',
    domain: 'electrical_engineering',
    persona_id: 'elektro_senior',
    url: 'https://www.tiktok.com/@ichibot.id/video/7568775673309957394',
    creator: '@ichibot.id',
    title: 'Tim Arduino atau Tim ESP32?',
    caption: 'Debat santai anak lab: harian lebih sering pakai Arduino atau langsung lompat ESP32? (@ichibot.id)',
    hashtags: ['arduino', 'esp32', 'mikrokontroler'],
    views: 11290,
    likes: 892,
    reposts: 94,
    shares: 68,
    comments: [
      ['lazy_genius', 'tergantung yang nganggur di kotak alat aja sih, gak usah fanatik board', 'grounded', 58],
      ['shitposter', 'tim kabel jumper longgar terus nyalahin kodingan', 'sarcastic', 131],
    ],
  },
  {
    id: 'seed_real_tt_4',
    bucket: 'ee',
    domain: 'electrical_engineering',
    persona_id: 'hype_realist',
    url: 'https://www.tiktok.com/@bnhedrah/video/7720897067995925778',
    creator: '@bnhedrah',
    title: 'Drone Mini Modal ESP32 + MPU6050',
    caption: 'Ngerakit drone mini sendiri pakai chip Rp50 ribuan (ESP32 + MPU6050 + motor coreless). Salut sama tuning PID-nya. (@bnhedrah)',
    hashtags: ['drone', 'esp32', 'pid', 'teknikelektro'],
    views: 41850,
    likes: 4920,
    reposts: 684,
    shares: 590,
    comments: [
      ['over_hustler', 'Nah ini baru project yang bikin paham teori kontrol beneran, bukan cuma hafal rumus Laplace.', 'grounded', 176],
      ['shitposter', 'terbang 3 detik terus mendarat langsung jadi kipas angin meja', 'sarcastic', 268],
      ['elektro_senior', 'Perhatiin noise getaran motor ke MPU6050, kasih low-pass filter biar PID-nya gak liar.', 'advice', 149],
      ['cold_strategist', 'Biaya chip murah, tapi jam debugging kalibrasi gyro itu yang sebenarnya paling mahal.', 'grounded', 112],
      ['quiet_clapper', 'keren banget sih niatnya', 'warm', 63],
    ],
  },
  {
    id: 'seed_real_tt_5',
    bucket: 'ee',
    domain: 'electrical_engineering',
    persona_id: 'perfectionist',
    url: 'https://www.tiktok.com/@cupidbity/video/7649149901179260191',
    creator: '@cupidbity',
    title: 'Custom PCB + ESP32 + TFT 1.8"',
    caption: 'Mini device pakai ESP32, custom PCB, layar TFT 1.8" dan PlatformIO — bersih banget layout-nya. (@cupidbity)',
    hashtags: ['pcb', 'esp32', 'platformio', 'hardware'],
    views: 29400,
    likes: 3410,
    reposts: 421,
    shares: 318,
    comments: [
      ['perfectionist', 'Silkscreen dan ukuran enclosure-nya rapi sekali, kelihatan direncanain dari skematik awal.', 'warm', 94],
      ['chaos_student', 'kalau saya bikin ginian paling tombolnya kebalik posisi atau footprinya meleset 1mm', 'sarcastic', 158],
      ['one_word_guy', 'niat banget', 'neutral', 37],
    ],
  },
  {
    id: 'seed_real_tt_6',
    bucket: 'ee',
    domain: 'electrical_engineering',
    persona_id: 'rookie_honest',
    url: 'https://www.tiktok.com/@kijangxmaung/video/7717673618926341428',
    creator: '@kijangxmaung',
    title: 'Setup ESP32 di Arduino IDE (3 Langkah)',
    caption: 'Buat yang baru pegang ESP32: setup board manager sampai berhasil upload Blink dalam 3 langkah ringkas. (@kijangxmaung)',
    hashtags: ['esp32', 'tutorial', 'pemula'],
    views: 9840,
    likes: 812,
    reposts: 128,
    shares: 96,
    comments: [
      ['rookie_honest', 'save dulu soalnya tiap ganti laptop pasti lupa URL JSON board manager-nya 😅', 'warm', 62],
      ['realist', 'paling sering gagal di kabel USB yang ternyata cuma kabel charger gak ada jalur data', 'grounded', 119],
    ],
  },
  {
    id: 'seed_real_tt_7',
    bucket: 'ee',
    domain: 'electrical_engineering',
    persona_id: 'lazy_mager',
    url: 'https://www.tiktok.com/@zulqifli__/video/7505947619512945975',
    creator: '@zulqifli__',
    title: 'Monitoring Suhu & Kelembaban ESP32',
    caption: 'Classic praktikum tapi tetap asik: ESP32 + DHT11 + OLED buat pantau suhu kamar. (@zulqifli__)',
    hashtags: ['dht11', 'oled', 'esp32', 'iot'],
    views: 7650,
    likes: 604,
    reposts: 72,
    shares: 54,
    comments: [
      ['skeptic_data', 'DHT11 toleransinya agak lebar (±2°C); kalau buat kalibrasi lab sekalian naik ke BME280/SHT31', 'advice', 73],
      ['wholesome_aunt', 'bagus nih biar kamar kos gak terlalu pengap juga pas begadang', 'warm', 41],
    ],
  },
  {
    id: 'seed_real_tt_8',
    bucket: 'ee',
    domain: 'electrical_engineering',
    persona_id: 'chaos_pal',
    url: 'https://www.tiktok.com/@doycodes.id/video/7700166486605974805',
    creator: '@doycodes.id',
    title: 'Project Tersulit Anak Elektro',
    caption: 'Curhat project tersulit kalian apa nih? Mulai dari sensor error misterius sampai demo dosen mendadak mati. (@doycodes.id)',
    hashtags: ['arduino', 'esp32', 'elektro', 'kuliah'],
    views: 15680,
    likes: 1420,
    reposts: 165,
    shares: 133,
    comments: [
      ['chaos_student', 'codingan jalan di rumah, pas pindah meja lab tiba-tiba I2C address gak kedeteksi', 'sarcastic', 184],
      ['contrarian_devil', 'sebenernya lebih susah nulis laporan bab 4 sama nyari tanda tangan asisten daripada benerin alatnya', 'grounded', 129],
      ['deadpan_joker', 'project tersulit adalah bangun pagi buat kelas 07:00', 'sarcastic', 162],
    ],
  },

  // --- Psikologi / Stoikisme / Filosofi Teras / Ego (7) ---
  {
    id: 'seed_real_tt_9',
    bucket: 'psych',
    domain: 'life_meaning',
    persona_id: 'stoic',
    url: 'https://www.tiktok.com/@detikberisi/video/7597394979597602055',
    creator: '@detikberisi',
    title: 'Tenang Itu Keterampilan',
    caption: 'Hidup tenang bukan keberuntungan — itu keterampilan melatih respons sebelum ego keburu bereaksi. (@detikberisi)',
    hashtags: ['stoikisme', 'tenang', 'psikologi', 'ego'],
    views: 31240,
    likes: 4180,
    reposts: 620,
    shares: 488,
    comments: [
      ['stoic', 'Yang kita latih bukan menghilangkan emosi, tapi memberi jeda 5 detik sebelum bertindak mengikuti emosi itu.', 'wise', 182],
      ['blunt', 'Semua orang bilang mau tenang sampai market turun 12% atau ada yang nyenggol harga diri di grup.', 'critical', 214],
      ['midnight_poet', 'sepi di luar belum tentu tenang di kepala', 'wise', 137],
      ['one_word_guy', 'dalem banget', 'neutral', 49],
    ],
  },
  {
    id: 'seed_real_tt_10',
    bucket: 'psych',
    domain: 'emotion_vent',
    persona_id: 'overthinker',
    url: 'https://www.tiktok.com/@nu.rul26/video/7664348427290987794',
    creator: '@nu.rul26',
    title: 'Kenapa Kita Sering Overthinking?',
    caption: 'Bahas ringan soal kenapa kepala susah berhenti muter skenario buruk lewat kacamata Stoikisme. (@nu.rul26)',
    hashtags: ['overthinking', 'stoikisme', 'mentalhealth'],
    views: 19830,
    likes: 2190,
    reposts: 288,
    shares: 210,
    comments: [
      ['empath', 'kadang kita overthinking bukan karena lemah, tapi karena terlalu lama berusaha mencegah rasa kecewa.', 'melancholic', 96],
      ['realist', 'coba tulis di kertas terus tanya: mana yg beneran bisa gue lakuin jam ini?', 'grounded', 118],
    ],
  },
  {
    id: 'seed_real_tt_11',
    bucket: 'psych',
    domain: 'life_meaning',
    persona_id: 'psych_nerd',
    url: 'https://www.tiktok.com/@karirsuksess/video/7480860556669308215',
    creator: '@karirsuksess',
    title: 'Belajar Stoikisme Langsung dari Filosofi Teras',
    caption: 'Cuplikan obrolan soal praktik Stoikisme dari penulis Filosofi Teras — bukan buat jadi kebal rasa, tapi biar gak reaktif. (@karirsuksess)',
    hashtags: ['filosofiteras', 'stoikisme', 'refleksi'],
    views: 48200,
    likes: 6410,
    reposts: 890,
    shares: 740,
    comments: [
      ['psych_nerd', 'Salah paham paling umum tentang Stoik itu ngira gak boleh sedih/senang. Padahal kuncinya cuma gak dikendalikan olehnya.', 'advice', 231],
      ['sarcastic_roaster', 'banyak yg baca Filosofi Teras terus langsung dipake buat merendahin temen yg masih panikan', 'sarcastic', 274],
      ['wise_elder', 'Ilmu tenang itu bukan buat di-quote di bio, tapi diuji pas lagi macet dan gak tidur semalaman.', 'wise', 318],
      ['quiet_reader', 'baca ulang bab dikotomi kendali selalu bikin napas lebih panjang', 'wise', 142],
      ['deadpan_joker', 'berarti kalah main saham masih di luar kendali kan? bercanda.', 'sarcastic', 196],
    ],
  },
  {
    id: 'seed_real_tt_12',
    bucket: 'psych',
    domain: 'emotion_vent',
    persona_id: 'idealist_thinker',
    url: 'https://www.tiktok.com/@bedahpikiran2/video/7720155087858830593',
    creator: '@bedahpikiran2',
    title: 'Dikotomi Kendali & Overthinking',
    caption: 'Memilah mana yang benar-benar di tangan kita dan mana yang cuma menyedot tenaga. (@bedahpikiran2)',
    hashtags: ['filosofiteras', 'dikotomikendali', 'overthinking'],
    views: 13720,
    likes: 1580,
    reposts: 205,
    shares: 154,
    comments: [
      ['idealist_thinker', 'Energi kita terbatas. Habis buat ngatur komentar orang ya sisanya kosong buat hidup sendiri.', 'wise', 89],
      ['contrarian_devil', 'tapi kadang batas "di dalam vs luar kendali" juga abu-abu, jangan dipakai alasan buat pasrah terlalu cepat.', 'grounded', 117],
    ],
  },
  {
    id: 'seed_real_tt_13',
    bucket: 'psych',
    domain: 'life_meaning',
    persona_id: 'quiet_reader',
    url: 'https://www.tiktok.com/@lorongberfikir/video/7646117202252270866',
    creator: '@lorongberfikir',
    title: 'Capek Hal di Luar Kendali',
    caption: 'Kalau hari ini kepala penuh karena hal yang gak bisa diubah, berhenti sejenak — pulang ke langkah yang bisa dikerjakan. (@lorongberfikir)',
    hashtags: ['stoik', 'filosofiteras', 'mindset'],
    views: 10960,
    likes: 1210,
    reposts: 162,
    shares: 120,
    comments: [
      ['wholesome_aunt', 'tarik napas, minum air hangat dulu, gak semua harus selesai malam ini', 'warm', 74],
      ['neutral', 'oke masuk akal', 'neutral', 19],
    ],
  },
  {
    id: 'seed_real_tt_14',
    bucket: 'psych',
    domain: 'health_habits',
    persona_id: 'chill_comedian',
    url: 'https://www.tiktok.com/@agung.edits/video/7688977935235042566',
    creator: '@agung.edits',
    title: 'Obat Overthinking 2000 Tahun Lalu',
    caption: 'Masalah manusia zaman HP sama zaman Roma ternyata mirip-mirip: terlalu sering takut sama bayangan sendiri. (@agung.edits)',
    hashtags: ['stoik', 'filsafat', 'fokus'],
    views: 22150,
    likes: 2740,
    reposts: 356,
    shares: 261,
    comments: [
      ['chill_comedian', 'Marcus Aurelius aja belum tau rasanya dibuka chat tapi gak dibales cuma centang biru doang', 'sarcastic', 243],
      ['stoic', 'Alatnya berubah drastis, tapi mekanisme ego dan rasa takutnya hampir tidak bergeser.', 'wise', 128],
    ],
  },
  {
    id: 'seed_real_tt_15',
    bucket: 'psych',
    domain: 'emotion_vent',
    persona_id: 'empath',
    url: 'https://www.tiktok.com/@santa_monica36/video/7723401038891470100',
    creator: '@santa_monica36',
    title: 'Bukan Kejadiannya, Tapi Cerita di Kepala',
    caption: 'Yang paling menguras energi sering bukan kejadian aslinya, melainkan tafsir dan gengsi yang kita tambahin sendiri. (@santa_monica36)',
    hashtags: ['filosofiteras', 'psikologi', 'jurnal'],
    views: 16480,
    likes: 1930,
    reposts: 249,
    shares: 184,
    comments: [
      ['debate_essay', 'Ini inti CBT modern juga: event → thought → emotion. Begitu kita berani memisahkan fakta mentah dari label otomatis di kepala, setengah drama hari itu langsung selesai.', 'advice', 105],
      ['empath', 'sering banget ngerasa ditolak padahal orangnya cuma lagi capek sendiri...', 'melancholic', 92],
      ['quiet_clapper', 'bikin adem bacanya', 'warm', 34],
    ],
  },

  // --- Renang / Olahraga / Recovery (6) ---
  {
    id: 'seed_real_tt_16',
    bucket: 'sport',
    domain: 'swimming',
    persona_id: 'swim_coach',
    url: 'https://www.tiktok.com/@raflyfs7/video/7254027017757281541',
    creator: '@raflyfs7',
    title: 'Latihan Sprint Gaya Bebas',
    caption: 'Dasar sprint gaya bebas biar badan tetap lurus di air dan gak cepat habis napas di tengah kolam. (@raflyfs7)',
    hashtags: ['renang', 'gayabebas', 'tipsrenang'],
    views: 27600,
    likes: 2890,
    reposts: 374,
    shares: 295,
    comments: [
      ['swim_coach', 'Sebelum ngejar speed, pastikan kepala gak ikut naik pas ambil napas samping biar pinggul gak tenggelam.', 'advice', 124],
      ['shitposter', 'di kepala gue: Michael Phelps. di cctv kolam: kayak nyari koin jatuh', 'sarcastic', 248],
      ['lazy_mager', 'baru lihat gerakannya aja betis udah mau kram duluan', 'neutral', 89],
    ],
  },
  {
    id: 'seed_real_tt_17',
    bucket: 'sport',
    domain: 'swimming',
    persona_id: 'swim_coach',
    url: 'https://www.tiktok.com/@alwanauval/video/7630853056535612679',
    creator: '@alwanauval',
    title: 'Technical Habit Gaya Bebas dari Awal',
    caption: 'Bangun kebiasaan teknik renang yang benar dari hari pertama — daripada ngulang kebiasaan salah selama setahun. (@alwanauval)',
    hashtags: ['berenang', 'gayabebas', 'teknikrenang'],
    views: 14510,
    likes: 1380,
    reposts: 184,
    shares: 142,
    comments: [
      ['gymbro', 'Sama persis kayak angkat beban: form berantakan dipaksain nambah beban ujungnya bahu kena.', 'grounded', 76],
      ['one_word_guy', 'valid banget', 'neutral', 28],
    ],
  },
  {
    id: 'seed_real_tt_18',
    bucket: 'sport',
    domain: 'swimming',
    persona_id: 'gymbro',
    url: 'https://www.tiktok.com/@erickfathonii/video/7434877826869890360',
    creator: '@erickfathonii',
    title: 'Tips Renang Sprint Efisien',
    caption: 'Sprint renang bukan cuma ngamuk tangan lebih cepat — catch air dan glide tetap nomor satu. (@erickfathonii)',
    hashtags: ['swimmer', 'swimming', 'renang'],
    views: 11840,
    likes: 1090,
    reposts: 118,
    shares: 91,
    comments: [
      ['skeptic_data', 'bandingin stroke count per 25m pas pelan vs sprint, kelihatan banget efisiensinya', 'grounded', 52],
      ['hype_realist', 'mantap! tapi jangan lupa pendinginan 100m easy swim abis sprint', 'warm', 47],
    ],
  },
  {
    id: 'seed_real_tt_19',
    bucket: 'sport',
    domain: 'swimming',
    persona_id: 'swim_coach',
    url: 'https://www.tiktok.com/@psa.swimclub/video/7709380354381073685',
    creator: '@psa.swimclub',
    title: 'Efisiensi Kayuhan Nomor 50 Meter',
    caption: 'Gimana cara lebih cepat di 50m tanpa buang tenaga percuma di kayuhan awal. (@psa.swimclub)',
    hashtags: ['renang', '50m', 'efisiensi'],
    views: 16920,
    likes: 1710,
    reposts: 202,
    shares: 158,
    comments: [
      ['advisor', 'Analogi bagus buat trading juga: efisiensi eksekusi mengalahkan jumlah aktivitas yang panik.', 'advice', 88],
      ['deadpan_joker', 'nomor 50 meter gua selesai dalam 2 menit termasuk istirahat di tembok', 'sarcastic', 139],
    ],
  },
  {
    id: 'seed_real_tt_20',
    bucket: 'sport',
    domain: 'sports_athletics',
    persona_id: 'over_hustler',
    url: 'https://www.tiktok.com/@co_hillan/video/7724696863030431028',
    creator: '@co_hillan',
    title: 'Kuat di Gym ≠ Cepat di Kolam',
    caption: 'Kenapa atlet yang kuat di gym belum tentu kencang di kolam: manajemen kelelahan & transfer teknik. (@co_hillan)',
    hashtags: ['gym', 'renang', 'olahraga', 'recovery'],
    views: 19450,
    likes: 2080,
    reposts: 271,
    shares: 198,
    comments: [
      ['blunt', 'Ini tamparan buat yang ngerasa menang satu bidang otomatis jago semua bidang.', 'critical', 146],
      ['gymbro', 'Bener banget, di air koordinasi & relaksasi itu lebih penting daripada otot tegang.', 'grounded', 93],
      ['wise_elder', 'Latihan yang cerdas tahu kapan ngegas dan kapan berhenti sebelum cedera.', 'wise', 112],
    ],
  },
  {
    id: 'seed_real_tt_21',
    bucket: 'sport',
    domain: 'health_habits',
    persona_id: 'wholesome_aunt',
    url: 'https://www.tiktok.com/@caitherapyjavasporties/video/7512439492066675973',
    creator: '@caitherapyjavasporties',
    title: '3 Gerakan Terapi Air untuk Pinggang & Lutut',
    caption: 'Olahraga gak harus selalu ego pace — terapi air low-impact cocok buat recovery pinggang & lutut. (@caitherapyjavasporties)',
    hashtags: ['terapiair', 'recovery', 'kesehatan'],
    views: 34200,
    likes: 3890,
    reposts: 512,
    shares: 620,
    comments: [
      ['wholesome_aunt', 'simpan buat yg sering duduk lama ngerjain tugas atau mantau layar seharian ya', 'warm', 148],
      ['chaos_student', 'pinggang anak semester akhir langsung minta diantar ke kolam', 'sarcastic', 182],
    ],
  },

  // --- Keuangan / Saham / Investasi / Mahasiswa (6) ---
  {
    id: 'seed_real_tt_22',
    bucket: 'finance',
    domain: 'stocks_trading',
    persona_id: 'advisor',
    url: 'https://www.tiktok.com/@saham.mahasiswa/video/7709295423000775943',
    creator: '@saham.mahasiswa',
    title: 'Nabung Rp20 Ribu Sehari Jadi Berapa?',
    caption: 'Simulasi konsistensi Rp20 ribu sehari — bukan buat bikin kaya instan, tapi ngelatih otot sabar dan disiplin. (@saham.mahasiswa)',
    hashtags: ['saham', 'investasi', 'mahasiswa', 'keuangan'],
    views: 38700,
    likes: 4120,
    reposts: 584,
    shares: 642,
    comments: [
      ['advisor', 'Variabel paling berat di rumus compounding bukan persentasenya, tapi gak nyentuh dan gak panik selama bertahun-tahun.', 'advice', 214],
      ['sarcastic_roaster', 'niatnya nabung 20 ribu sehari, eh ketemu es kopi susu 28 ribu langsung bilang "besok deh"', 'sarcastic', 289],
      ['fomo_gambler', 'bener sih, waktu awal pengennya cepet x5 eh malah nyangkut mulu 😭', 'melancholic', 124],
    ],
  },
  {
    id: 'seed_real_tt_23',
    bucket: 'finance',
    domain: 'stocks_trading',
    persona_id: 'skeptic',
    url: 'https://www.tiktok.com/@bachiraday/video/7578843397352361223',
    creator: '@bachiraday',
    title: 'Mahasiswa Cuan Jutaan dari Saham, Emang Bisa?',
    caption: 'Cek realita di balik cerita mahasiswa cuan besar: berapa modal awalnya, risiko rugi, dan survivorship bias. (@bachiraday)',
    hashtags: ['ihsg', 'sahampemula', 'realita'],
    views: 25910,
    likes: 2340,
    reposts: 298,
    shares: 244,
    comments: [
      ['skeptic', 'Yang cuan jutaan selalu bikin konten. Yang kehilangan uang semesteran diem-diem tutup akun.', 'sarcastic', 302],
      ['skeptic_data', 'tanya 3 hal: modal berapa, periode berapa lama, dan berapa drawdown terbesarnya.', 'grounded', 176],
      ['blunt', 'Kalau tujuan utamanya pamer cepat, pasar punya cara paling rapi buat ngajarin sabar.', 'critical', 154],
      ['rookie_honest', 'makasih komen-komennya, jadi lebih tenang gak buru-buru all-in', 'warm', 83],
    ],
  },
  {
    id: 'seed_real_tt_24',
    bucket: 'finance',
    domain: 'learning_growth',
    persona_id: 'wise_elder',
    url: 'https://www.tiktok.com/@jsnnath/video/7615867562248752404',
    creator: '@jsnnath',
    title: 'Investasi Terbaik Anak Kuliahan',
    caption: 'Di umur kuliah, ROI terbesar sering bukan dari ticker saham — tapi skill, kesehatan, dan kebiasaan tidur yang lurus. (@jsnnath)',
    hashtags: ['kuliah', 'investasi', 'skill', 'karir'],
    views: 21430,
    likes: 2890,
    reposts: 405,
    shares: 378,
    comments: [
      ['wise_elder', 'Naikkan penghasilan dan kapasitas diri dulu di umur 20-an, nanti angka portofolio ikut naik jauh lebih tenang.', 'wise', 226],
      ['trend_chaser', 'bener sih kmrn gua malah sibuk liat chart pas kelas padahal materi ujiannya susah', 'melancholic', 97],
    ],
  },
  {
    id: 'seed_real_tt_25',
    bucket: 'finance',
    domain: 'stocks_trading',
    persona_id: 'realist',
    url: 'https://www.tiktok.com/@stockbit.com/video/7382942529282526469',
    creator: '@stockbit.com',
    title: 'Mulai Saham Modal Rp100 Ribu',
    caption: 'Modal kecil bukan masalah — justru paling aman buat belajar kontrol emosi saat angka naik turun. (@stockbit.com)',
    hashtags: ['saham', 'modal100ribu', 'belajarsaham'],
    views: 32600,
    likes: 3150,
    reposts: 412,
    shares: 390,
    comments: [
      ['realist', 'belajar dari 100 ribu dulu itu murah banget biaya salahnya dibanding langsung lempar jutaan', 'grounded', 143],
      ['deadpan_joker', 'profit 10% lumayan buat beli gorengan 4 bungkus', 'sarcastic', 188],
    ],
  },
  {
    id: 'seed_real_tt_26',
    bucket: 'finance',
    domain: 'stocks_trading',
    persona_id: 'cold_strategist',
    url: 'https://www.tiktok.com/@cuandemik/video/7264525258332392710',
    creator: '@cuandemik',
    title: 'Asah Skill Investasi vs Trading Saat Kuliah',
    caption: 'Beda cara main investor dan trader — jangan dicampur pakai uang yang sama tanpa rencana. (@cuandemik)',
    hashtags: ['trading', 'investasi', 'mahasiswa'],
    views: 14120,
    likes: 1240,
    reposts: 168,
    shares: 134,
    comments: [
      ['cold_strategist', 'Uang trading gagal berubah jadi "investasi jangka panjang" itu cuma denial yang dikasih nama halus.', 'critical', 219],
      ['one_word_guy', 'kena banget', 'neutral', 54],
    ],
  },
  {
    id: 'seed_real_tt_27',
    bucket: 'finance',
    domain: 'stocks_trading',
    persona_id: 'subtle_flexer',
    url: 'https://www.tiktok.com/@saham.mahasiswa/video/7708355822396493074',
    creator: '@saham.mahasiswa',
    title: 'Hitungan Modal Dividen Rp5 Juta/Bulan',
    caption: 'Realitas angka di balik mimpi hidup dari dividen Rp5 juta/bulan — biar kepala tetap napak tanah. (@saham.mahasiswa)',
    hashtags: ['dividen', 'bbri', 'saham', 'finansial'],
    views: 44120,
    likes: 4860,
    reposts: 720,
    shares: 815,
    comments: [
      ['advisor', 'Bagus buat mematahkan ilusi cepat kaya. Dividen gede butuh modal besar atau waktu puluhan tahun.', 'advice', 238],
      ['shitposter', 'baca nominal modalnya langsung semangat lagi ngerjain laporan praktikum', 'sarcastic', 312],
      ['quiet_reader', 'angka jujur selalu bikin ambisi lebih waras', 'wise', 129],
    ],
  },
];

const REAL_INSTAGRAM_ITEMS = [
  // --- Teknik Elektro / Electronics (4) ---
  {
    id: 'seed_real_ig_1',
    bucket: 'ee',
    domain: 'electrical_engineering',
    persona_id: 'elektro_senior',
    url: 'https://www.instagram.com/p/DXpdJzGkQOA/',
    creator: '@slowtronics',
    title: 'Eksperimen Elektronika & Maker',
    caption: 'Selalu utamakan keselamatan tegangan & fuse sebelum coba-coba rangkaian baru di meja kerja. (@slowtronics)',
    hashtags: ['electronics', 'maker', 'iot', 'arduino'],
    views: 12450,
    likes: 1380,
    reposts: 164,
    shares: 142,
    comments: [
      ['elektro_senior', 'Jangan lupa cek polaritas sama batas arus power supply sebelum nyalain beban.', 'advice', 64],
      ['chaos_student', 'kalau udah bau harum komponen tuh langsung auto cabut colokan', 'sarcastic', 98],
    ],
  },
  {
    id: 'seed_real_ig_2',
    bucket: 'ee',
    domain: 'electrical_engineering',
    persona_id: 'perfectionist',
    url: 'https://www.instagram.com/p/Dgxrd4BMYJM/',
    creator: '@lucaswebq',
    title: 'Referensi Website Buat Anak Engineering',
    caption: 'Kumpulan resource engineering yang kepake banget daripada cuma numpuk bookmark tanpa dibuka. (@lucaswebq)',
    hashtags: ['engineering', 'belajar', 'elektro'],
    views: 9820,
    likes: 1120,
    reposts: 192,
    shares: 215,
    comments: [
      ['trend_chaser', 'bookmark dulu, dibukanya nanti pas H-2 deadline 🙏', 'sarcastic', 112],
      ['cold_strategist', 'Pilih 1 referensi utama per mata kuliah, jangan koleksi 20 tab.', 'grounded', 68],
    ],
  },
  {
    id: 'seed_real_ig_3',
    bucket: 'ee',
    domain: 'electrical_engineering',
    persona_id: 'elektro_senior',
    url: 'https://www.instagram.com/p/DgsZlbCSj2h/',
    creator: '@ethannfangg',
    title: 'ESP32 Power Management & Touch Display',
    caption: 'Proyek ESP32 dengan manajemen daya & layar sentuh — cakep banget buat inspirasi desain alat. (@ethannfangg)',
    hashtags: ['esp32', 'pcb', 'embedded'],
    views: 14680,
    likes: 1840,
    reposts: 210,
    shares: 186,
    comments: [
      ['perfectionist', 'Power management sering disepelekan padahal itu penentu baterai tahan berhari-hari atau cuma 4 jam.', 'advice', 79],
      ['one_word_guy', 'cakep pol', 'neutral', 31],
    ],
  },
  {
    id: 'seed_real_ig_4',
    bucket: 'ee',
    domain: 'electrical_engineering',
    persona_id: 'rookie_honest',
    url: 'https://www.instagram.com/p/Dfj1iniS3tR/',
    creator: '@itsellagonzales',
    title: 'Project Pertama Arduino Starter Kit',
    caption: 'Semua orang hebat di lab pernah mulai dari LED kedip di breadboard pertama. (@itsellagonzales)',
    hashtags: ['arduino', 'pemula', 'elektronika'],
    views: 8420,
    likes: 940,
    reposts: 84,
    shares: 72,
    comments: [
      ['supporter', 'LED pertama nyala tuh rasanya selalu nagih, semangat terus belajarnya!', 'warm', 66],
      ['lazy_genius', 'yang penting paham alur arusnya, bukan cuma copy-paste kode.', 'grounded', 51],
    ],
  },

  // --- Psikologi / Stoikisme / Filosofi Teras (4) ---
  {
    id: 'seed_real_ig_5',
    bucket: 'psych',
    domain: 'life_meaning',
    persona_id: 'quiet_reader',
    url: 'https://www.instagram.com/p/DUJ6drKklI2/',
    creator: '@kini_tau',
    title: 'Ulasan The Art of Stoicism',
    caption: 'Ringkasan tenang tentang seni Stoikisme untuk menghadapi tekanan harian tanpa kehilangan arah. (@kini_tau)',
    hashtags: ['stoikisme', 'buku', 'refleksi'],
    views: 11240,
    likes: 1410,
    reposts: 196,
    shares: 162,
    comments: [
      ['quiet_reader', 'satu kalimat yang nempel lebih berguna dari sepuluh buku yang cuma difoto', 'wise', 82],
      ['empath', 'kadang yang paling kita butuhkan cuma berhenti keras sama diri sendiri', 'melancholic', 69],
    ],
  },
  {
    id: 'seed_real_ig_6',
    bucket: 'psych',
    domain: 'life_meaning',
    persona_id: 'stoic',
    url: 'https://www.instagram.com/p/DgCHvZHAlFG/',
    creator: '@topimerahbijak',
    title: '5 Aturan Stoikisme Biar Tetap Tenang',
    caption: 'Pisahkan hal yang bisa dikendalikan vs di luar kendali — sederhana dibaca, berat dipraktikkan. (@topimerahbijak)',
    hashtags: ['stoikisme', 'dikotomikendali', 'tenang'],
    views: 17390,
    likes: 2260,
    reposts: 344,
    shares: 298,
    comments: [
      ['stoic', 'Ujian sebenarnya selalu datang saat keadaan tidak berjalan sesuai rencana kita.', 'wise', 104],
      ['sarcastic_roaster', 'aturan nomor 6: jangan buka grafik 5 menit sekali sebelum tidur', 'sarcastic', 148],
      ['people_pleaser', 'paling susah tuh nerima kalau reaksi orang ke kita di luar kendali ya...', 'melancholic', 86],
    ],
  },
  {
    id: 'seed_real_ig_7',
    bucket: 'psych',
    domain: 'emotion_vent',
    persona_id: 'idealist_thinker',
    url: 'https://www.instagram.com/p/DWUFKD6kqux/',
    creator: '@bersuarakan',
    title: 'Fokus pada yang Bisa Dikendalikan',
    caption: 'Pengingat singkat sebelum keburu reaktif sama komentar, tren, atau omongan orang lain. (@bersuarakan)',
    hashtags: ['mindfulness', 'batasdiri', 'psikologi'],
    views: 9410,
    likes: 1180,
    reposts: 158,
    shares: 121,
    comments: [
      ['realist', 'bener sih, energi buat ngurusin hidup sendiri aja udah cukup banyak', 'grounded', 62],
      ['quiet_clapper', 'pengingat yg pas banget hari ini', 'warm', 39],
    ],
  },
  {
    id: 'seed_real_ig_8',
    bucket: 'psych',
    domain: 'family_social',
    persona_id: 'empath',
    url: 'https://www.instagram.com/p/DgZtSy6v5pn/',
    creator: '@filmfilosofiteras',
    title: 'Filosofi Teras — Refleksi Pikiran',
    caption: 'Kadang bukan tuntutan dunia luar yang paling bising, tapi standar perfeksionis kita sendiri. (@filmfilosofiteras)',
    hashtags: ['filosofiteras', 'keluarga', 'refleksi'],
    views: 21580,
    likes: 3120,
    reposts: 448,
    shares: 382,
    comments: [
      ['empath', 'bikin pengen duduk sebentar tanpa harus merasa kurang terus...', 'melancholic', 117],
      ['wise_elder', 'Berhenti memikul semua ekspektasi dalam satu malam; ambil satu yang paling jujur.', 'wise', 139],
    ],
  },

  // --- Renang / Lari / Olahraga (4) ---
  {
    id: 'seed_real_ig_9',
    bucket: 'sport',
    domain: 'swimming',
    persona_id: 'swim_coach',
    url: 'https://www.instagram.com/p/DazyTKVRPsz/',
    creator: '@zonarenang.id',
    title: 'Teknik Posisi Kaki Gaya Dada',
    caption: 'Detail posisi kaki huruf W saat menarik kaki gaya dada supaya dorongan lebih efektif & lutut tetap nyaman. (@zonarenang.id)',
    hashtags: ['renang', 'gayadada', 'tipsrenang'],
    views: 15840,
    likes: 1890,
    reposts: 216,
    shares: 264,
    comments: [
      ['swim_coach', 'Perhatiin rotasi pergelangan kaki — dorong airnya pakai telapak bagian dalam, bukan asal tendang.', 'advice', 92],
      ['deadpan_joker', 'gaya dada saya tuh lebih ke gaya takut tenggelam dengan tenang', 'sarcastic', 127],
    ],
  },
  {
    id: 'seed_real_ig_10',
    bucket: 'sport',
    domain: 'swimming',
    persona_id: 'swim_coach',
    url: 'https://www.instagram.com/p/DRRGH7Gkddf/',
    creator: '@zonarenang.id',
    title: '4 Gaya Renang Dasar',
    caption: 'Kenali karakter 4 gaya renang (bebas, dada, kupu-kupu, punggung) biar latihan gak monoton. (@zonarenang.id)',
    hashtags: ['renang', 'olahraga', 'fitness'],
    views: 12190,
    likes: 1460,
    reposts: 142,
    shares: 178,
    comments: [
      ['shitposter', 'gaya kupu-kupu itu cuma buat yg udah berdamai sama sakit pinggang', 'sarcastic', 154],
      ['supporter', 'Punggung enak banget buat selingan easy recovery kalau leher pegal!', 'warm', 61],
    ],
  },
  {
    id: 'seed_real_ig_11',
    bucket: 'sport',
    domain: 'sports_athletics',
    persona_id: 'gymbro',
    url: 'https://www.instagram.com/reel/DTsS9kFEQhC/',
    creator: '@greynav',
    title: 'Jangan Skip Pemanasan Lari!',
    caption: 'Simpan buat pengingat sebelum easy run atau interval — 5 menit warmup jauh lebih murah daripada cedera sebulan. (@greynav)',
    hashtags: ['running', 'pelari', 'warmup', 'olahraga'],
    views: 18940,
    likes: 2340,
    reposts: 312,
    shares: 405,
    comments: [
      ['gymbro', 'Bener banget, apalagi kalau baru bangun tidur terus langsung ngejar pace cepat.', 'advice', 88],
      ['lazy_mager', 'pemanasannya 5 menit, lari utamanya 7 menit, foto story-nya 12 menit', 'sarcastic', 173],
    ],
  },
  {
    id: 'seed_real_ig_12',
    bucket: 'sport',
    domain: 'sports_athletics',
    persona_id: 'chaos_pal',
    url: 'https://www.instagram.com/reel/DeS68bopcwv/',
    creator: '@orbl_zm',
    title: 'Lari: Benci Tapi Cinta',
    caption: 'Pas lagi lari ngeluh terus, tapi selesai mandi malah ketagihan jadwal besok. (@orbl_zm)',
    hashtags: ['running', 'pelari', 'kebiasaan'],
    views: 13260,
    likes: 1620,
    reposts: 188,
    shares: 152,
    comments: [
      ['chill_comedian', 'hubungan paling sehat sekaligus paling nyiksa: alarm 05:30 buat lari', 'sarcastic', 129],
      ['one_word_guy', 'relate parah', 'neutral', 36],
    ],
  },

  // --- Keuangan / Saham / Investasi (4) ---
  {
    id: 'seed_real_ig_13',
    bucket: 'finance',
    domain: 'stocks_trading',
    persona_id: 'advisor',
    url: 'https://www.instagram.com/p/DT368UaEg9A/',
    creator: '@zabdiel.soriton',
    title: 'Tutorial Beli Saham untuk Pemula',
    caption: 'Langkah dasar beli saham pertama — pahami risikonya dulu sebelum ikut arus grup. (@zabdiel.soriton)',
    hashtags: ['saham', 'investasi', 'pemula'],
    views: 16420,
    likes: 1790,
    reposts: 234,
    shares: 288,
    comments: [
      ['advisor', 'Sebelum tombol Buy, tulis dulu berapa persen rugi yang bikin kamu tetap bisa tidur nyenyak.', 'advice', 97],
      ['rookie_honest', 'jelas banget urutannya, cocok buat yg masih bingung istilah lot & bid-offer', 'warm', 58],
    ],
  },
  {
    id: 'seed_real_ig_14',
    bucket: 'finance',
    domain: 'stocks_trading',
    persona_id: 'cold_strategist',
    url: 'https://www.instagram.com/p/DW3d5CVkblW/',
    creator: '@sahametrics',
    title: 'Praktik Screening Saham',
    caption: 'Belajar screening berbasis aturan terukur, bukan sekadar "katanya bandar masuk". (@sahametrics)',
    hashtags: ['saham', 'screening', 'data'],
    views: 11850,
    likes: 1320,
    reposts: 176,
    shares: 204,
    comments: [
      ['skeptic_data', 'aturan screening yang bisa diulang jauh lebih sehat daripada feeling harian', 'grounded', 84],
      ['fomo_gambler', 'tapi jujur pas saham viral naik 25% tangan suka gatel banget bro...', 'melancholic', 67],
    ],
  },
  {
    id: 'seed_real_ig_15',
    bucket: 'finance',
    domain: 'stocks_trading',
    persona_id: 'realist',
    url: 'https://www.instagram.com/p/DhQFlBZuE7P/',
    creator: '@itsvian.7',
    title: 'Step by Step Beli Saham Pertama',
    caption: 'Panduan tenang step by step tanpa embel-embel janji cepat kaya. (@itsvian.7)',
    hashtags: ['belajarsaham', 'ihsg', 'keuangan'],
    views: 14210,
    likes: 1640,
    reposts: 205,
    shares: 249,
    comments: [
      ['realist', 'yang paling penting bukan entry sempurna, tapi gak pakai uang kebutuhan harian.', 'grounded', 91],
      ['blunt', 'Kalau cuma beli karena ikut influencer, pas turun 15% pasti panik jual di dasar.', 'critical', 112],
    ],
  },
  {
    id: 'seed_real_ig_16',
    bucket: 'finance',
    domain: 'stocks_trading',
    persona_id: 'advisor',
    url: 'https://www.instagram.com/p/DZKuD0qvuf1/',
    creator: '@erlyneeee_',
    title: '4 Filter Sederhana Screening Saham',
    caption: '4 filter praktis (volume, breakout, akumulasi, relative strength vs IHSG) buat menjaga disiplin sebelum ambil posisi. (@erlyneeee_)',
    hashtags: ['saham', 'screening', 'disiplin', 'ihsg'],
    views: 20180,
    likes: 2510,
    reposts: 358,
    shares: 412,
    comments: [
      ['advisor', 'Checklist seperti ini bagus supaya keputusan gak berubah gara-gara euforia setelah menang kemarin.', 'advice', 119],
      ['debate_essay', 'Filter teknis tetap paling rapi kalau dipasangkan sama batas risiko per posisi (misal max 1–2% ekuitas). Breakout sebagus apa pun tetap bisa false break.', 'advice', 103],
      ['deadpan_joker', 'filter ke-5: apakah masih sanggup fokus kuliah pas chart merah', 'sarcastic', 164],
    ],
  },
];

export const DIRECT_STORY_UPGRADES = [
  ['seed_st_real_tt_ee', 'elektro_senior', 'video', '/seed/tiktoxin-quiet.mp4', 'Jangan ketuker pin 3.3V sama 5V pas buru-buru demo lab!', 'Lampu Kota 23:00 — Midnight Synth', '/seed/audio/city-synth.mp3', 142, 24, 5, 0, 12],
  ['seed_st_real_tt_stoic', 'stoic', 'video', '/seed/story-city-night.mp4', 'Tenang itu keterampilan yang dilatih pas lagi ramai.', 'Lo-fi Malam — Dopamind Sessions', '/seed/audio/lofi-malam.mp3', 189, 31, 8, 1, 9],
  ['seed_st_real_ig_swim', 'swim_coach', 'video', '/seed/story-rain-mood.mp4', 'Posisi kaki huruf W di gaya dada biar dorongan ringan.', 'Tempo 124 (Drive) — Run Club Loop', '/seed/audio/gym-drive.mp3', 118, 19, 3, 0, 7],
  ['seed_st_real_ig_finance', 'advisor', 'video', '/seed/tiktoxin-market.mp4', 'Checklist 4 filter sebelum masuk posisi saham.', 'Catatan Tenang — Study Tape', '/seed/audio/focus-beat.mp3', 164, 27, 6, 1, 4],
];

export function migrateStoriesToDirectMedia(db) {
  const upd = db.prepare(`
    UPDATE stories
    SET media_type = ?, media_url = ?, music_title = ?, music_url = ?
    WHERE id = ?
  `);
  for (const [sid, _pid, mtype, url, _cap, mt, murl] of DIRECT_STORY_UPGRADES) {
    upd.run(mtype, url, mt, murl, sid);
  }
  db.prepare(`
    UPDATE stories
    SET media_type = 'video',
        media_url = '/seed/story-city-night.mp4',
        music_title = 'Lo-fi Malam — Dopamind Sessions',
        music_url = '/seed/audio/lofi-malam.mp3'
    WHERE id LIKE 'seed_st_%' AND media_url LIKE 'http%'
  `).run();
}

export function seedRealSocialEmbeds(db, now = Date.now(), min = 60_000, hr = 3_600_000) {
  const personaIds = new Set(db.prepare('SELECT id FROM personas').all().map((p) => p.id));
  // Ensure seeded Instagram embeds use 'auto' natural uncropped aspect ratio on existing DBs
  db.prepare(`UPDATE posts SET aspect_ratio = 'auto' WHERE id LIKE 'seed_real_ig_%' AND aspect_ratio = '9:16'`).run();

  const insPost = db.prepare(`
    INSERT OR IGNORE INTO posts (
      id, app, author_type, author_persona_id, media_type, media_urls_json, aspect_ratio, bg_gradient,
      title, caption, hashtags_json, music_title, music_url, domain, psych_patterns_json, ego_heat,
      likes_count, user_liked, saved, reposts_count, user_reposted, shares_count,
      views_count, target_views, mcp_status, is_seed, created_at
    ) VALUES (?, ?, 'persona', ?, 'video', ?, 'auto', 'from-zinc-950 via-neutral-950 to-black', ?, ?, ?, ?, NULL, ?, '["genuine_reflection"]', ?, ?, 0, 0, ?, 0, ?, ?, ?, 'seeded', 1, ?)
  `);

  const existingBodies = new Set(
    db.prepare('SELECT LOWER(TRIM(body)) as b FROM comments').all().map((r) => r.b)
  );
  const insC = db.prepare(`
    INSERT OR IGNORE INTO comments (
      id, post_id, parent_id, author_type, persona_id, body, sentiment, psych_tag,
      likes_count, user_liked, status, deliver_at, delivered_at, is_seed, created_at
    ) VALUES (?, ?, ?, 'persona', ?, ?, ?, '', ?, 0, 'delivered', ?, ?, 1, ?)
  `);

  // Interleave buckets (ee, psych, sport, finance) so feed immediately feels diverse & authentic!
  const interleave = (items) => {
    const groups = { ee: [], psych: [], sport: [], finance: [] };
    for (const it of items) (groups[it.bucket] || groups.ee).push(it);
    const out = [];
    let added = true;
    while (added) {
      added = false;
      for (const k of ['ee', 'psych', 'sport', 'finance']) {
        if (groups[k].length) {
          out.push(groups[k].shift());
          added = true;
        }
      }
    }
    return out;
  };

  const ttOrdered = interleave(REAL_TIKTOK_ITEMS);
  ttOrdered.forEach((it, idx) => {
    const pid = personaIds.has(it.persona_id) ? it.persona_id : 'realist';
    // Give newest timestamps (now - 1*min down to now - 27*min) so real TikTok videos are FIRST!
    const ts = now - (idx + 1) * min;
    const heat = it.bucket === 'finance' ? 42 : it.bucket === 'psych' ? 24 : 28;
    const info = insPost.run(
      it.id,
      'tiktoxin',
      pid,
      JSON.stringify([it.url]),
      it.title,
      it.caption,
      JSON.stringify(it.hashtags),
      `Suara asli — ${it.creator}`,
      it.domain,
      heat,
      it.likes,
      it.reposts,
      it.shares,
      it.views,
      it.views + 450,
      ts
    );
    if (info.changes > 0) {
      let firstCommentId = null;
      it.comments.forEach(([cpid, body, sentiment, clikes], ci) => {
        if (!personaIds.has(cpid)) return;
        const norm = body.toLowerCase().trim();
        if (existingBodies.has(norm)) return;
        const cid = `${it.id}_c${ci + 1}`;
        const parentId = ci === 1 && it.comments.length >= 4 ? firstCommentId : null;
        const cts = ts + (ci + 1) * 12_000;
        const ciInfo = insC.run(cid, it.id, parentId, cpid, body, sentiment, clikes, cts, cts, cts);
        if (ciInfo.changes > 0) {
          existingBodies.add(norm);
          if (ci === 0) firstCommentId = cid;
        }
      });
    }
  });

  const igOrdered = interleave(REAL_INSTAGRAM_ITEMS);
  igOrdered.forEach((it, idx) => {
    const pid = personaIds.has(it.persona_id) ? it.persona_id : 'realist';
    const ts = now - (idx + 1) * min;
    const heat = it.bucket === 'finance' ? 39 : it.bucket === 'psych' ? 22 : 26;
    const info = insPost.run(
      it.id,
      'miragram',
      pid,
      JSON.stringify([it.url]),
      it.title,
      it.caption,
      JSON.stringify(it.hashtags),
      `Audio asli — ${it.creator}`,
      it.domain,
      heat,
      it.likes,
      it.reposts,
      it.shares,
      it.views,
      it.views + 380,
      ts
    );
    if (info.changes > 0) {
      let firstCommentId = null;
      it.comments.forEach(([cpid, body, sentiment, clikes], ci) => {
        if (!personaIds.has(cpid)) return;
        const norm = body.toLowerCase().trim();
        if (existingBodies.has(norm)) return;
        const cid = `${it.id}_c${ci + 1}`;
        const parentId = ci === 1 && it.comments.length >= 3 ? firstCommentId : null;
        const cts = ts + (ci + 1) * 15_000;
        const ciInfo = insC.run(cid, it.id, parentId, cpid, body, sentiment, clikes, cts, cts, cts);
        if (ciInfo.changes > 0) {
          existingBodies.add(norm);
          if (ci === 0) firstCommentId = cid;
        }
      });
    }
  });

  // 4 Direct local video+audio stories (Stories never use external TikTok/IG link embeds; links stay in feed posts only)
  const insStory = db.prepare(`
    INSERT OR IGNORE INTO stories (
      id, author_type, author_persona_id, media_type, media_url, text, caption, music_title, music_url,
      bg_gradient, views_count, seen_by_user, likes_count, user_liked, reposts_count, user_reposted,
      close_friends, expires_at, created_at
    ) VALUES (?, 'persona', ?, ?, ?, ?, ?, ?, ?, 'from-zinc-950 via-neutral-950 to-black', ?, 0, ?, 0, ?, 0, ?, ?, ?)
  `);
  for (const [sid, pid, mtype, url, cap, mt, murl, views, likes, rps, cf, offsetMin] of DIRECT_STORY_UPGRADES) {
    if (!personaIds.has(pid)) continue;
    insStory.run(sid, pid, mtype, url, cap, cap, mt, murl, views, likes, rps, cf, now + 24 * hr, now - offsetMin * min);
  }

  // 2 Quote Reposts on real embeds
  const insR = db.prepare(`
    INSERT OR IGNORE INTO reposts (id, target_type, target_id, app, author_type, author_persona_id, note, likes_count, user_liked, created_at)
    VALUES (?, 'post', ?, ?, 'persona', ?, ?, ?, 0, ?)
  `);
  const insRR = db.prepare(`
    INSERT OR IGNORE INTO repost_replies (id, repost_id, author_type, author_persona_id, body, created_at)
    VALUES (?, ?, 'persona', ?, ?, ?)
  `);
  if (personaIds.has('chaos_student') && personaIds.has('elektro_senior')) {
    insR.run('rp_seed_real_ee_esp32', 'seed_real_tt_2', 'tiktoxin', 'chaos_student', 'wajib ditonton sebelum nyolok ESP32 ke adaptor 5V pas ngantuk 😭', 34, now - 10 * min);
    insRR.run('rpr_seed_real_1', 'rp_seed_real_ee_esp32', 'elektro_senior', 'dan selalu cek pinout datasheet, jangan percaya warna kabel.', now - 7 * min);
  }
  if (personaIds.has('gymbro') && personaIds.has('swim_coach')) {
    insR.run('rp_seed_real_ig_swim', 'seed_real_ig_9', 'miragram', 'gymbro', 'detail kecil kayak posisi kaki gini yang bikin berenang 10x lebih hemat napas.', 22, now - 8 * min);
    insRR.run('rpr_seed_real_2', 'rp_seed_real_ig_swim', 'swim_coach', 'betul jar, yang penting konsisten pelan dulu.', now - 5 * min);
  }
}

export const REAL_EMBEDS_COUNTS = {
  tiktok: REAL_TIKTOK_ITEMS.length,
  instagram: REAL_INSTAGRAM_ITEMS.length,
};
