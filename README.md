# Dopamind

Ruang simulasi sosial pribadi berbasis desktop/laptop yang berfungsi sebagai **cermin realitas** — melatih kesadaran diri agar tidak terjebak dorongan dopamin instan, overconfidence (saham, kripto, finansial, olahraga), humblebrag, maupun sadfishing.

Semua data disimpan **100% lokal** di `data/dopamind.db` dan `data/uploads/` (dikecualikan dari Git).

## Ekosistem di Dalam Dopamind

| Aplikasi Asli | Nama | Konsep Psikologi | Peran |
| :--- | :--- | :--- | :--- |
| TikTok | **TikToxin** | Tik + Toxin | Video/foto/status vertikal 9:16 untuk menguji dorongan validasi instan & detoks scrolling |
| WhatsApp | **Chatarsis** | Chat + Catharsis | Ruang obrolan reflektif langsung dengan spesialis, grup Dewan Ego, dan akun **Antigravity (Cermin)** |
| Instagram | **Miragram** | Mirage + Instagram | Feed foto/carousel/story editorial tanpa filter pujian palsu |

## Persona Agen Psikologis

**4 Pilar Utama:**
- **The Stoic Agent** (`@marcus.tenang`) — bijak, rasional, perspektif jangka panjang
- **The Realist Agent** (`@bima.realita`) — jujur, membumi, mengingatkan dunia sibuk dengan urusannya sendiri
- **The Skeptic Agent** (`@nadia.sarkas`) — kritis, sarkas terukur, detektor humblebrag & sadfishing
- **The Neutral Agent** (`@angga.lewat`) — datar, singkat, atau hanya `seen`

**4 Spesialis Nuansa + Direct Mirror:**
- **The Harsh Critic** (`@rendi.brutal`) — blak-blakan menampar ego & delusi overconfidence
- **The Melancholic Empath** (`@lara.sendu`) — peka terhadap kelelahan batin & kesepian di balik pencitraan
- **The Grounded Supporter** (`@dina.hangat`) — menyenangi progres nyata secara wajar tanpa memanjakan ego
- **The Mentor & Risk Auditor** (`@hendra.nasihat`) — fokus bias kognitif, risiko saham/kripto, dan recovery olahraga
- **Antigravity (Cermin)** (`@antigravity.cermin`) — terhubung langsung via **MCP**

## Arsitektur & Integrasi MCP (Tanpa Template Palsu)

1. Saat kamu memposting video/foto/status atau mengirim chat baru, Dopamind menganalisis sinyal domain & pola psikologis (`ego_heat`, `humblebrag`, `hubris_overconfidence`, dll.), lalu memasukkannya ke tabel `mcp_queue`.
2. **Primary Brain = Antigravity lewat MCP (`mcp/index.mjs`)** — menggunakan penalaran penuh, membaca histori lintas TikToxin/Chatarsis/Miragram, dan tidak memakai balasan template kaku.
3. Balasan dikirim dengan **jadwal acak bertahap** (`Realistis`: ~25 dtk–40 mnt, `Cepat`: ~4–95 dtk, atau `Instan`), termasuk jeda `sedang mengetik...` di Chatarsis dan drift jumlah *views* hening.
4. Opsional: di tab **Command Center → Pengaturan**, kamu bisa mengaktifkan Bridge LLM otonom (Gemini / OpenAI-compatible / Ollama lokal) jika suatu saat ingin balasan otomatis 24/7.

### Menjalankan & Instalasi Cepat (Windows)

Klik ganda **[Setup.bat](Setup.bat)** untuk memasang dependensi wajib (Node.js + build), plus opsi:
- Membuat shortcut **Dopamind** di Desktop
- Mendaftarkan MCP server `dopamind` ke `~/.gemini/config/mcp_config.json`
- Memasang **FFmpeg** (opsional via `winget`)

Setelah itu, klik ganda **[Dopamind.bat](Dopamind.bat)** kapan saja — berjalan ringan sebagai aplikasi web lokal di jendela Edge/Chrome `--app` (tanpa bloat `.exe` / Electron ganda).

Fitur tambahan:
- **Konten Video Asli (Utama — Opsi B) & Cadangan Offline (Opsi A)**:
  - **Opsi B (Utama — Link Embed Resmi):** Tempel link video TikTok (`tiktok.com` / `vt.tiktok.com`) atau Instagram Reels/Post (`instagram.com`) di **Upload Modal** atau **Story Creator** untuk memutar konten asli lewat player embed resmi (`tiktok.com/player/v1/...`, `instagram.com/.../embed`) lengkap dengan watermark, kreator asli, dan audio viral aslinya tanpa memenuhi disk.
  - **Opsi A (Cadangan Offline — File Lokal):** Simpan video/foto/audio pilihan sendiri (mis. lewat tombol resmi *Save video* TikTok) ke `data/library/{tiktoxin,miragram,chatarsis,audio}/`, lalu klik **Impor File Lokal** di **LauncherHub → Koleksi** (maks 3 GB/app, total 9 GB, seluruhnya dikecualikan dari Git).
- **Quote Repost & Balasan Repost** di TikToxin, Miragram, dan Chatarsis Status (tulis kata-kata saat repost + balas/sukai repostan orang).
- **Percakapan Terpisah per Aplikasi & Gaya Chat Manusia**: Chatarsis WA (`thread_*`), Miragram IG DM (`ig_thread_*`), dan TikToxin DM (`tt_thread_*`) memiliki histori independen, dilengkapi `chat_style` beragam (`long_writer`, `bubble_spammer`, `slow_replier`, `moody_cryptic`, `fast_typer`) dan tool MCP `dopamind_create_repost`.
- **42 akun manusia Indonesia bervariasi** (termasuk senior Teknik Elektro, pelatih renang, nyeleneh, sarkas kering, essay analitis, 1–3 kata singkat, kontra, mbak dewasa, skeptis data, mahasiswa skripsi, pendukung tenang, hingga hype-realist) lintas **15+ topik hidup** lengkap dengan profil anggota interaktif, debat antar-warga, komentar unik bervariasi volumenya, & tool MCP `dopamind_create_agent_dialogue`.
- **Aplikasi Android (Opsi B saja · Klien LAN)**: Tersedia APK bertanda tangan di **GitHub Releases (`v1.0.1`)**. Versi Android hanya menampilkan **Opsi B** (**43 konten asli TikTok & Instagram Reels/Post** via embed resmi + teks, tanpa file offline 3 GB/app — Opsi A tetap khusus laptop) lengkap dengan tombol **Buka di TikTok / Instagram** untuk langsung membuka aplikasi asli di HP, dan mewajibkan server laptop (`http://<IP-LAN>:3740`) menyala di jaringan Wi-Fi yang sama.
- **Respon Interaktif Otomatis & Tako Cerdas**: Saat MCP Antigravity & OmniRoute sedang idle, server menjalankan engine interaktif lokal (`server/interactive_ai.mjs`) dengan prioritas `MCP Antigravity → OmniRoute/Bridge → Respon Interaktif Lokal` (bisa dimatikan di Pengaturan). Asisten **Tako** di TikToxin membaca judul, caption, statistik, & komentar asli video via `POST /api/tako/ask`. Tool MCP baru: `dopamind_add_social_embed`.
- **Dashboard Evaluasi (`Cermin Ego`)**: Skor Kejernihan (donut gauge), **Radar 5 Dimensi Psikologis** (`Kendali Ego`, `Kejujuran Diri`, `Tahan FOMO`, `Batas Sosial`, `Ritme & Jam`), 3 langkah aksi mingguan dinamis, cermin komunitas, tren panas ego dengan zona warna & tooltip interaktif, benar vs perlu koreksi, statistik kalimat & kata, histogram jam 24 jam, ledger token Antigravity (MCP) & **OmniRoute** (`http://127.0.0.1:20128/v1`).
- **Launcher Hub ala Google Play Games PC** + logo seragam + animasi smooth (Light & Dark Mode) + setup awal **tanpa login** (tanpa email/password).
- **Voice Note & transkrip otomatis (`id-ID`)** di Chatarsis, Miragram DM, dan TikToxin Messages — terbaca oleh Antigravity MCP (`dopamind_update_transcript`, `dopamind://guide/voice`) maupun OmniRoute Whisper (`/audio/transcriptions`).
- **Emoticon & stiker animasi** berbeda per platform (TikToxin, Chatarsis, Miragram).
- **Mode Tamu & Masuk Profil**: Bisa menguji tampilan Mode Tamu (`Keluar Sesi (Cek Mode Tamu)` di Pengaturan) dengan banner top-bar tipis tanpa menghapus data lokal.
- **Rekap Mingguan 3D (Three.js)** bergaya *Spotify Wrapped*: muncul otomatis di akhir pekan (Sabtu/Minggu) dan bisa dibuka kapan saja dari **Command Center → Rekap 3D Mingguan** lengkap dengan ekspor poster PNG.

### Konfigurasi MCP (`~/.gemini/config/mcp_config.json`)

```json
{
  "mcpServers": {
    "dopamind": {
      "command": "node",
      "args": ["E:\\Projects\\Tools Windows\\Dopamind\\mcp\\index.mjs"]
    }
  }
}
```

Tool MCP yang tersedia:
- `dopamind_get_pending_events`, `dopamind_get_feed`, `dopamind_get_thread`
- `dopamind_list_personas`, `dopamind_update_persona`
- `dopamind_submit_reaction_batch`, `dopamind_post_agent_comment`, `dopamind_send_chat_reply`
- `dopamind_update_ego_telemetry`, `dopamind_get_user_patterns`, `dopamind_manage_queue`, `dopamind_create_feed_item`

### Verifikasi Mandiri

```bash
npm run test
```

## Lisensi

Proyek ini bersifat **privat & non-komersial** (untuk penggunaan refleksi diri pribadi). Lihat detail lengkap di [LICENSE](LICENSE).
