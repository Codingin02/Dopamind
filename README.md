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

### Menjalankan Secara Lokal

```bash
# 1. Install dependensi
npm install

# 2. Build tampilan produksi & jalankan
npm run build
npm start
# atau klik ganda Dopamind.bat di Windows
```

Buka `http://127.0.0.1:3740` (atau `Dopamind.bat` untuk membuka mode jendela desktop Edge/Chrome `--app`).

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
