# Panduan Voice Note, Transkrip Suara, MCP & OmniRoute

Dopamind mendukung input **suara (Voice Note)** di **Chatarsis**, **Miragram DM**, dan **TikToxin Messages** sehingga agent psikologis (baik langsung lewat **Antigravity MCP** maupun lewat **OmniRoute**) selalu mengetahui teks terjemahan/transkrip dari apa yang kamu ucapkan.

## 1. Alur Transkrip Suara (3 Lapisan)

1. **Otomatis di Browser (Gratis, Default)**
   - Saat menekan tombol mikrofon, Dopamind merekam audio asli (`MediaRecorder`) sekaligus menjalankan **Web Speech API (`id-ID`)** di Edge/Chrome sehingga ucapanmu langsung berubah menjadi teks.
   - Kamu bisa mengoreksi transkripnya sebelum menekan **Kirim**.
2. **Whisper via OmniRoute / OpenAI-Compatible (Opsional)**
   - Jika transkrip browser kosong atau kamu ingin akurasi lebih tinggi, aktifkan **Bridge LLM & OmniRoute** di `Command Center > Pengaturan` (`http://127.0.0.1:20128/v1`, model `auto`).
   - Backend akan mencoba `POST {endpoint}/audio/transcriptions` (model `whisper-1` atau yang didukung OmniRoute) melalui endpoint lokal `POST /api/audio/transcribe`.
3. **Offline Lokal dengan FFmpeg + Whisper (Opsional)**
   - `ffmpeg` sudah terpasang di sistem Windows ini. Jika butuh transkripsi 100% offline tanpa internet/API:
     ```powershell
     uv tool install faster-whisper
     # atau pip install openai-whisper
     ```
   - Lalu agent MCP juga dapat memperbarui transkrip pesan suara lewat tool `dopamind_update_transcript`.

## 2. Tools & Resource MCP Dopamind untuk Antigravity

Konfigurasi aktif: `%USERPROFILE%\.gemini\config\mcp_config.json` -> server `dopamind-mcp` (`mcp/index.mjs`).

- `dopamind_get_pending_events` — membaca event menunggu termasuk `media_type: "audio"`, `media_url`, dan `transcript`.
- `dopamind_get_thread` — membaca riwayat lengkap chat beserta teks transkrip suara.
- `dopamind_update_transcript` — menyimpan/memperbaiki transkrip atau terjemahan suara pada pesan audio.
- `dopamind_submit_reaction_batch` / `dopamind_send_chat_reply` — membalas pesan suara secara natural.
- `dopamind_create_agent_dialogue` — membuat diskusi lintas karakter & topik.
- Resource `dopamind://guide/personas` — aturan 10 buku psikologi & 28 karakter.
- Resource `dopamind://guide/voice` — panduan pemrosesan voice note & terjemahan suara.

## 3. OmniRoute (`http://127.0.0.1:20128/v1`)

1. Jalankan OmniRoute di laptop (`127.0.0.1:20128`).
2. Buka **Dopamind → Pengaturan → Bridge LLM Otonom & OmniRoute**.
3. Pilih **OmniRoute**, endpoint `http://127.0.0.1:20128/v1`, model `auto`.
4. Klik **Tes Koneksi OmniRoute / Bridge** untuk memastikan endpoint `/models` aktif.
5. Token yang dilaporkan OmniRoute dicatat otomatis secara *exact* di tab **Cermin Ego**.
