# Struktur Folder Dopamind (Laptop vs HP)

Dokumen ini memisahkan dengan jelas bagian yang berjalan di **Laptop (Windows)**, bagian **HP (Android)**, dan **data lokal** yang dikecualikan dari Git.

---

## 1. Bagian Laptop (Windows — Server Utama, Web UI & MCP)

Semua tampilan web, database SQLite, proxy video, AI/OmniRoute bridge, dan integrasi Antigravity MCP berjalan dari laptop **secara manual on-demand** (tidak otomatis saat login Windows; tutup jendela `Dopamind.bat` atau jalankan `Stop-Dopamind.bat` untuk mematikannya).

```text
Dopamind/
├── Setup.bat                    # Instalasi cepat klik 2x (node_modules, build, shortcut, MCP)
├── Dopamind.bat                 # Launcher manual foreground (tutup jendela = server ikut mati)
├── Stop-Dopamind.bat            # Penghenti cepat server port 3740 bila masih aktif
├── package.json                 # Skrip npm (dev, build, start, mcp, test)
├── index.html                   # Entry HTML SPA (bebas pelacak & font eksternal)
├── tsconfig.json                # Konfigurasi TypeScript
├── vite.config.ts               # Konfigurasi Vite + proxy /api & /media -> :3740
│
├── server/                      # Backend Express + SQLite + AI + Proxy
│   ├── server.mjs               # Entrypoint utama HTTP/SSE (:3740) — tetap di root server/
│   ├── db/                      # Database & seed data
│   │   ├── db.mjs               # Schema SQLite, migrasi (seed_version = 20), PROJECT_ROOT
│   │   ├── personas.mjs         # 43 persona (42 warga + dopamind_ai netral)
│   │   ├── real_embeds.mjs      # Seed URL publik TikTok & Instagram read-only
│   │   └── streak_utils.mjs     # Aturan streak harian (5 gelembung/hari, reset 00:00)
│   ├── ai/                      # Otak AI, aturan psikologi, riset & tool agen
│   │   ├── llm_bridge.mjs       # OmniRoute / LLM bridge + mode netral Dopamind AI
│   │   ├── interactive_ai.mjs   # Fallback lokal cerdas saat OmniRoute mati
│   │   ├── psych.mjs            # Deteksi domain, ego_heat, & evaluasi statistik
│   │   ├── psychology_canon.mjs # Rujukan buku psikologi & aturan anti-bot
│   │   ├── agent_training.mjs   # Prompt training & contoh respons natural
│   │   ├── agent_tools.mjs      # Memori lintas-app, link internal dopamind://, dokumen .md
│   │   └── research_tools.mjs   # Riset live OpenAlex, World Bank, Google News, Wikipedia, musik
│   └── media/
│       └── tiktok_stream.mjs    # Proxy streaming MP4 TikTok Range-aware (lokal & LAN)
│
├── src/                         # Frontend React 19 + TypeScript + Tailwind v4
│   ├── main.tsx                 # Entry React DOM
│   ├── App.tsx                  # Router hub, banner OmniRoute, back stack, Rekap 3D pill
│   ├── index.css                # Token warna TikTok/IG/WA 2026 & animasi GPU
│   ├── apps/                    # 3 aplikasi utama (mobile + desktop responsif)
│   │   ├── tiktoxin/            # TikToxinApp.tsx, TikToxinSheets.tsx
│   │   ├── miragram/            # MiragramApp.tsx, MiragramSheets.tsx
│   │   └── chatarsis/           # ChatarsisApp.tsx, ChatarsisSheets.tsx (+ Dopamind AI)
│   ├── components/              # Komponen bersama (dikelompokkan per fungsi)
│   │   ├── layout/              # Avatar, CommandCenter, DopamindLogo, LauncherHub
│   │   ├── media/               # EmbedPlayer, MediaPickers, RichMessageBody, VoiceRecorder
│   │   └── modals/              # Onboarding, PersonaProfile, Repost, Share, Story*, Streak, Upload, WeeklyWrapped
│   └── lib/                     # Helper klien (api, embed, music, platform, stories, types)
│
├── mcp/
│   └── index.mjs                # Server MCP Antigravity (dipanggil dari mcp_config.json)
├── public/                      # Aset statis (ikon .ico/.png/.svg, logos/, seed/)
├── scripts/                     # Utilitas dev & pembuat aset seed
├── tests/
│   └── self_check.mjs           # Uji otomatis psikologi, DB, streak, MCP, keamanan & UI
└── docs/                        # Dokumentasi teknis (aturan psikologi, voice bridge, peta folder)
```

---

## 2. Bagian HP (Android — Aplikasi Native Klien LAN)

Aplikasi Android adalah **shell WebView native ringan** yang memuat tampilan terbaru langsung dari server laptop melalui Wi-Fi/LAN yang sama (`http://<IP-LAN>:3740/?platform=android`).

> **Catatan praktis**: Setiap perubahan UI di `src/` atau logika backend di `server/` **otomatis muncul di HP** begitu kamu build & restart server laptop — kamu **tidak perlu rebuild APK**, kecuali jika mengubah kode Kotlin, ikon launcher, atau `AndroidManifest.xml`.

```text
Dopamind/android/
├── app/
│   ├── build.gradle.kts                          # Konfigurasi APK & signing (baca ../data/keystore.properties)
│   └── src/main/
│       ├── AndroidManifest.xml                   # Permission minimal (INTERNET, NETWORK_STATE, RECORD_AUDIO)
│       ├── java/com/dopamind/app/MainActivity.kt # WebView native, safe-area insets, file chooser, back stack
│       └── res/                                  # Ikon launcher, splash, tema & network_security_config.xml
├── release/
│   ├── Dopamind-Android-v1.0.5.apk               # APK rilis aktif terbaru (siap pasang di HP)
│   └── archive/                                  # Arsip versi lama (v1.0.0 – v1.0.4)
├── build.gradle.kts, settings.gradle.kts, gradlew*
└── .github/workflows/build-android-apk.yml       # CI build debug APK otomatis (di root repo)
```

---

## 3. Data Lokal & Hasil Build (Di-ignore Git)

File berikut **tidak pernah di-commit/push** ke GitHub agar privasi dan ukuran repo tetap aman:

| Folder / File | Isi & Fungsi |
| :--- | :--- |
| `data/dopamind.db*` | Seluruh postingan, komentar, obrolan, status, komunitas, log panggilan, dan telemetri lokal |
| `data/uploads/` | Foto/video/audio/dokumen `.md` yang kamu unggah atau dibuat agen |
| `data/library/` | Koleksi video/audio lokal cadangan (Opsi A, terbagi per app) |
| `data/dopamind-release.jks` & `data/keystore.properties` | Kunci penandatanganan APK Android (rahasia lokal) |
| `dist/` | Hasil build produksi `vite build` yang dilayani oleh `server/server.mjs` |
| `node_modules/` | Dependensi npm |
