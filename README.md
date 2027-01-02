# Dopamind

Ruang simulasi sosial pribadi berbasis **local-first** yang berfungsi sebagai **cermin realitas** — melatih kesadaran diri agar tidak terjebak dorongan dopamin instan, *overconfidence* (saham, kripto, olahraga), *humblebrag*, maupun *sadfishing*.

Seluruh postingan, komentar, *like*, repost, riwayat obrolan, rekaman suara, dan telemetri ego disimpan **100% lokal** di perangkatmu (`data/dopamind.db` & `data/uploads/`, dikecualikan dari Git). **Tidak ada interaksi yang dikirim ke akun TikTok, Instagram, atau WhatsApp asli.**

> **Bukan Produk Komersial & Tanpa Afiliasi**
> Dopamind adalah proyek refleksi diri pribadi yang independen dan **tidak berafiliasi** dengan TikTok (ByteDance) maupun Instagram/WhatsApp (Meta).

---

## Aplikasi di Dalam Ekosistem Dopamind

| Inspirasi UI | Nama | Konsep | Fungsi |
| :--- | :--- | :--- | :--- |
| TikTok | **TikToxin** | Tik + Toxin | Video pendek vertikal/adaptif (`auto`, `9:16`, `4:5`, `4:3`, `1:1`, `16:9`) + Tako kontekstual untuk detoks validasi |
| WhatsApp | **Chatarsis** | Chat + Catharsis | Obrolan reflektif 1-on-1 & 5 grup warga, *voice note* `id-ID`, serta jeda balas realistis & **Catch-Up Offline** |
| Instagram | **Miragram** | Mirage + Instagram | Feed foto/carousel/reel/story editorial tanpa filter pujian palsu |

---

## Cara Kerja Konten Asli (Read-Only)

1. **Opsi B — Embed Resmi Read-Only (Utama di Laptop & Android)**
   - Konten publik TikTok dan Instagram ditampilkan lewat **iframe embed resmi** (`tiktok.com/player/v1?embed_from=oembed`, `tiktok.com/embed/v2`, dan `instagram.com/.../embed/`) dengan atribusi kreator, watermark, dan audio asli tetap utuh.
   - Semua **like, komentar, repost, dan balasan agen** hanya berjalan lokal di SQLite milikmu — **tidak memengaruhi aplikasi atau akun pihak pertama**.
   - Dilengkapi bar kontrol tipis di atas player (**Putar Ulang** inline tanpa pindah aplikasi, toggle **`v1`/`v2`** untuk TikTok, dan pintasan buka di aplikasi asli).
   - **Tinggi embed Instagram dinamis & tanpa crop**: `EmbedPlayer` mendengarkan `postMessage` (`MEASURE`) resmi Instagram agar foto/reel tampil utuh sesuai rasio aslinya (`auto`, `9:16`, `4:5`, `4:3`, `1:1`, `16:9`).
   - *Catatan jujur batasan platform*: Pada sebagian jaringan/IP atau `localhost`, server TikTok sendiri dapat membatasi pemutaran inline dan menampilkan layar *"Watch this video on TikTok"*, sementara Instagram menampilkan overlay *"Watch again on Instagram"* setelah satu kali putar. Dopamind **tidak membypass** pembatasan keamanan platform pihak ketiga; gunakan tombol **Putar Ulang** (IG), toggle **`v1`/`v2`** (TikTok), atau **Opsi A** di laptop untuk video lokal.

2. **Opsi A — File Video/Foto Lokal (Cadangan Khusus Laptop)**
   - Simpan video/foto pilihanmu sendiri ke `data/library/{tiktoxin,miragram,chatarsis,audio}/` atau unggah langsung via **LauncherHub → Koleksi → + Upload MP4 Cadangan** (batas 3 GB/app, total 9 GB, seluruhnya dikecualikan dari Git).

---

## Struktur Folder (Laptop vs HP)

Peta lengkap ada di **[docs/STRUKTUR_FOLDER.md](docs/STRUKTUR_FOLDER.md)**. Ringkasnya:

| Bagian | Folder Utama | Peran |
| :--- | :--- | :--- |
| **Laptop (Server & UI)** | `server/` (`server.mjs`, `db/`, `ai/`, `media/`), `src/` (`apps/`, `components/{layout,media,modals}`, `lib/`), `mcp/`, `public/`, `scripts/`, `tests/` | Server lokal `:3740`, 3 aplikasi web responsif, AI/OmniRoute & MCP |
| **HP (Android)** | `android/app/` (Kotlin & res), `android/release/Dopamind-Android-v1.0.5.apk` (`archive/` untuk v1.0.0–v1.0.4) | Klien WebView native LAN yang memuat UI live dari server laptop |
| **Data Privat (non-Git)** | `data/` (`dopamind.db`, `uploads/`, `library/`, keystore), `dist/` | Penyimpanan lokal, media unggahan & hasil build |

---

## Fitur Utama (`v1.0.5`)

- **4 Logo Transparan Berbeda**: Emblem editorial terpisah tanpa background untuk **Dopamind**, **TikToxin**, **Chatarsis**, dan **Miragram**.
- **42 Karakter Manusia Indonesia Beragam**: Mulai dari *Stoic*, *Realist*, *Skeptic*, *Harsh Critic*, *Empath*, *Senior Teknik Elektro*, *Pelatih Renang*, *Malas tapi Jago*, hingga **Tama** (terhubung ke **Antigravity MCP**).
- **Catch-Up Offline Berbasis Waktu Asli**: Setiap balasan dihitung dari jam asli pesanmu dikirim dengan jeda realistis per `chat_style` (`fast_typer`, `bubble_spammer`, `long_writer`, `moody_cryptic`, `slow_replier`). Jika kamu mengirim pesan pukul `16:13`, menutup aplikasi, lalu membuka lagi pukul `17:13`, balasan langsung masuk dengan cap waktu autentik di tengah waktu offline (mis. `16:37`).
- **Dashboard Pengaturan Desktop 2-Kolom (gaya Steam Settings)**: *Akun & Profil*, *Cermin Ego* (Skor Kejernihan, Radar 5 Dimensi, tren ego, statistik kata/kalimat, histogram 24 jam), *Komunitas (42)*, *Antrian & Ritme*, *Tampilan*, *AI, MCP & Router*, *Jaringan & HP*, serta *Penyimpanan & Data*.
- **Diagnostik & Launch OmniRoute 1-Klik**: Deteksi otomatis instalasi lokal `OmniRoute.exe`, diagnosis jelas (`ECONNREFUSED` port `20128`, bukan sekadar `fetch failed`), dan fallback prioritas `MCP Antigravity → OmniRoute/Bridge → Respon Interaktif Lokal`.
- **Rekap Mingguan 3D (Three.js)** bergaya *Spotify Wrapped* dengan ekspor poster PNG.

---

## Keamanan & Privasi (Zero Tracking)

- **0 Pelacak & 0 Font Eksternal**: Tidak ada Google Fonts eksternal, analytics SDK, ad ID, atau cookie pelacakan.
- **Hardening Server Lokal**: CORS dibatasi hanya ke loopback (`localhost`/`127.0.0.1`) dan LAN privat RFC-1918; header `nosniff`, `SAMEORIGIN`, `strict-origin-when-cross-origin`, `Permissions-Policy`; guard `requireLoopback` (HTTP `403` dari LAN) untuk endpoint admin (`/api/export`, `/api/reset-seed`, `/api/internal/notify`, `/api/library/import-local`, `/api/llm-bridge/test`, `/api/llm-bridge/launch-omniroute`).
- **Hardening APK Android (`v1.0.3`, minimal permission)**: Hanya meminta `INTERNET`, `ACCESS_NETWORK_STATE`, dan `RECORD_AUDIO` (runtime, khusus host server lokal). `allowBackup="false"`, tanpa akses clipboard/lokasi/kontak/galeri langsung (upload via native `onShowFileChooser`), Safe Browsing aktif, HTTP hanya untuk IP LAN privat.

---

## Instalasi & Menjalankan

### Windows (Laptop / Server Utama)
1. Klik ganda **[Setup.bat](Setup.bat)** untuk memasang dependensi & build frontend (opsional: shortcut Desktop, konfigurasi MCP, FFmpeg).
2. Klik ganda **[Dopamind.bat](Dopamind.bat)** untuk menjalankan server (`http://127.0.0.1:3740` & LAN `http://<IP-LAN>:3740`).

### HP Android (Klien LAN — Opsi B)
Unduh paket terbaru yang sudah diberi label **Laptop (Windows)** (`Dopamind-Laptop-Windows-v1.0.5.zip`) dan **Android (HP)** (`Dopamind-Android-v1.0.5.apk`) dari **[GitHub Releases](https://github.com/Codingin02/Dopamind/releases/latest)** atau lokal di `android/release/Dopamind-Android-v1.0.5.apk`. Pastikan server Dopamind di laptop menyala di Wi-Fi yang sama, lalu masukkan `http://<IP-LAN>:3740` atau tekan **Pindai Wi-Fi / LAN Otomatis**.

### Integrasi Antigravity MCP (`~/.gemini/config/mcp_config.json`)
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

### Verifikasi Mandiri
```bash
npx tsc --noEmit && npm run build && npm test
```

---

## Lisensi & Disclaimer

Dirilis dengan **Dopamind Personal Non-Commercial Source-Available License** — terbuka untuk dilihat, dipelajari, dan dijalankan secara pribadi/non-komersial; **dilarang untuk komersial, SaaS, redistribusi berbayar, maupun mengklaim afiliasi platform pihak ketiga**. Detail lengkap ada di **[LICENSE](LICENSE)**.

Konten embed TikTok dan Instagram sepenuhnya milik kreator & platform masing-masing. Dopamind bukan pengganti konsultasi psikologi profesional maupun saran keuangan.
