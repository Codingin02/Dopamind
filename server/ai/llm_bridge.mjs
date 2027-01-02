// Optional pluggable autonomous LLM bridge (disabled by default).
// Primary brain is Antigravity via Dopamind MCP Server (no API key needed).

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { computeStaggeredDelaySeconds, detectConversationMode } from './psych.mjs';
import { getSetting, recordTokenUsage, UPLOADS_DIR, uid } from '../db/db.mjs';
import { buildTrainingPromptBlock } from './agent_training.mjs';
import { createMarkdownDocument, describeStickerIfAny, getCrossAppMemory, rewriteExternalSocialLinks, searchInternalPosts, VALID_STICKER_IDS } from './agent_tools.mjs';
import { detectResearchIntent, gatherLiveResearch, searchMusicNoLogin } from './research_tools.mjs';
import { evaluateAndBumpStreak } from '../db/streak_utils.mjs';

function wantsInternalVideo(text = '') {
  return /\b(video|konten|reel|tiktok|tiktoxin|miragram|postingan|tontonan|link\s+video|cariin\s+video|cari\s+video)\b/i.test(String(text || ''));
}

function formatShortTime(ts) {
  try {
    return new Date(Number(ts) || Date.now()).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', hour12: false });
  } catch {
    return '--:--';
  }
}

function isShortFollowUp(text = '') {
  const s = String(text || '').trim();
  return s.length < 75 && /\b(ini|itu|tersebut|di atas|tadi|maksud|mksd|angka|bukti|riset|dokumen|sumber|bukan)\b/i.test(s);
}

function loadSafeLocalImageBase64(mediaUrl = '') {
  const s = String(mediaUrl || '').trim();
  if (!s.startsWith('/media/')) return null;
  const clean = path.basename(s);
  const full = path.join(UPLOADS_DIR, clean);
  if (!full.startsWith(UPLOADS_DIR) || !fs.existsSync(full)) return null;
  const ext = path.extname(clean).toLowerCase();
  const mimeMap = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.gif': 'image/gif' };
  const mime = mimeMap[ext];
  if (!mime) return null;
  try {
    const stat = fs.statSync(full);
    if (stat.size <= 0 || stat.size > 3 * 1024 * 1024) return null;
    return { mime, data: fs.readFileSync(full).toString('base64') };
  } catch {
    return null;
  }
}

function isSafeExternalImageUrl(rawUrl = '') {
  try {
    const u = new URL(String(rawUrl || '').trim());
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return false;
    const h = u.hostname.toLowerCase();
    if (h === 'localhost' || h === '127.0.0.1' || h === '::1') return false;
    return /\.(jpg|jpeg|png|webp|gif)(\?|$)/i.test(u.pathname + u.search) || /images\.unsplash\.com|images\.pexels\.com|upload\.wikimedia\.org|i\.pinimg\.com/i.test(h);
  } catch {
    return false;
  }
}

export const OMNIROUTE_DEFAULT_BASE = 'http://127.0.0.1:20128/v1';
export const OMNIROUTE_DEFAULT_MODEL = 'antigravity/gemini-3-flash';
export const OMNIROUTE_MODEL_CHAIN = [
  'antigravity/gemini-3-flash',
  'antigravity/gemini-2.5-flash',
  'antigravity/gemini-3.1-flash-lite',
  'kilocode/openrouter/free',
];
export const OMNIROUTE_FALLBACK_MODEL = 'kilocode/openrouter/free';

let _omniServerEnvCache = { mtimeMs: -1, key: '' };

function readLocalOmniRouteServerEnvKey() {
  const envPath = path.join(
    process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming'),
    'OmniRoute',
    'server.env'
  );
  try {
    if (!fs.existsSync(envPath)) return '';
    const stat = fs.statSync(envPath);
    if (stat.mtimeMs === _omniServerEnvCache.mtimeMs) return _omniServerEnvCache.key;
    const raw = fs.readFileSync(envPath, 'utf8');
    let found = '';
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const m = trimmed.match(/^(OMNIROUTE_API_KEY|ROUTER_API_KEY)\s*=\s*(.*)$/);
      if (!m) continue;
      const val = m[2].trim().replace(/^["']|["']$/g, '').trim();
      if (m[1] === 'OMNIROUTE_API_KEY' && val) {
        found = val;
        break;
      }
      if (!found && val) found = val;
    }
    _omniServerEnvCache = { mtimeMs: stat.mtimeMs, key: found };
    return found;
  } catch {
    return '';
  }
}

export function hasLocalOmniRouteAuth() {
  return Boolean(
    (process.env.OMNIROUTE_API_KEY || process.env.ROUTER_API_KEY || '').trim() ||
    readLocalOmniRouteServerEnvKey()
  );
}

function resolveBridgeApiKey(cfg) {
  const explicit = typeof cfg?.api_key === 'string' ? cfg.api_key.trim() : '';
  if (explicit && explicit !== '••••••••') {
    return { key: explicit, fromEnv: false };
  }
  if ((cfg?.provider || 'omniroute') === 'omniroute') {
    const envVal = (process.env.OMNIROUTE_API_KEY || process.env.ROUTER_API_KEY || '').trim();
    if (envVal) return { key: envVal, fromEnv: true };
    const fileVal = readLocalOmniRouteServerEnvKey();
    return { key: fileVal, fromEnv: Boolean(fileVal) };
  }
  return { key: '', fromEnv: false };
}

export function extractJsonObject(rawText) {
  let s = String(rawText || '').trim();
  const fence = s.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) s = fence[1].trim();
  try {
    return JSON.parse(s);
  } catch {
    const start = s.indexOf('{');
    const end = s.lastIndexOf('}');
    if (start >= 0 && end > start) {
      return JSON.parse(s.slice(start, end + 1));
    }
    throw new Error('Response is not valid JSON');
  }
}

const OMNIROUTE_ALLOWED_EXES = [
  'D:\\Tools\\OmniRoute\\OmniRoute.exe',
  process.env.LOCALAPPDATA ? path.join(process.env.LOCALAPPDATA, 'Programs', 'OmniRoute', 'OmniRoute.exe') : '',
  process.env.ProgramFiles ? path.join(process.env.ProgramFiles, 'OmniRoute', 'OmniRoute.exe') : '',
].filter(Boolean);

/** Read-only local OmniRoute installation & non-secret config detection (never reads API keys). */
export function detectLocalOmniRoute() {
  const installed_path = OMNIROUTE_ALLOWED_EXES.find((p) => {
    try { return fs.existsSync(p); } catch { return false; }
  }) || null;

  let configured_base_url = null;
  let configured_model = null;
  const tomlPath = path.join(os.homedir(), '.codex', 'omniroute.config.toml');
  try {
    if (fs.existsSync(tomlPath)) {
      const lines = fs.readFileSync(tomlPath, 'utf8').split(/\r?\n/);
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) continue;
        const baseMatch = /^base_url\s*=\s*["']([^"']+)["']/.exec(trimmed);
        if (baseMatch) configured_base_url = baseMatch[1].trim();
        const modelMatch = /^model\s*=\s*["']([^"']+)["']/.exec(trimmed);
        if (modelMatch) configured_model = modelMatch[1].trim();
      }
    }
  } catch {
    // ignore read errors on optional user config
  }

  return {
    installed_path,
    configured_base_url,
    configured_model,
    env_auth_ready: hasLocalOmniRouteAuth(),
  };
}

function getPortLabel(endpoint) {
  try {
    const u = new URL(endpoint);
    return u.port || (u.protocol === 'https:' ? '443' : '80');
  } catch {
    return '20128';
  }
}

export function formatFetchError(err, endpoint) {
  const code = err?.cause?.code || err?.code || (err?.name === 'TimeoutError' || err?.name === 'AbortError' ? 'ETIMEDOUT' : '');
  const port = getPortLabel(endpoint);
  if (code === 'ECONNREFUSED') {
    return {
      code,
      message: `Port ${port} menolak koneksi (ECONNREFUSED) — aplikasi OmniRoute belum berjalan. Klik 'Nyalakan OmniRoute' atau buka OmniRoute.exe terlebih dahulu.`,
    };
  }
  if (code === 'ETIMEDOUT') {
    return {
      code,
      message: `Timeout menghubungkan ke ${endpoint} — pastikan OmniRoute sudah selesai booting.`,
    };
  }
  if (code === 'ENOTFOUND') {
    return {
      code,
      message: `Alamat host di ${endpoint} tidak ditemukan (ENOTFOUND). Periksa format URL (mis. http://127.0.0.1:20128/v1).`,
    };
  }
  if (code === 'ECONNRESET') {
    return {
      code,
      message: `Koneksi ke ${endpoint} terputus mendadak (ECONNRESET). Coba tes ulang beberapa detik lagi.`,
    };
  }
  return {
    code: code || 'FETCH_ERROR',
    message: err?.cause?.message || err?.message || 'Koneksi gagal',
  };
}

export function getActiveAiEngine(db) {
  const raw = getSetting(db, 'ai_engine', null);
  if (raw === 'antigravity' || raw === 'omniroute') return raw;
  return 'omniroute';
}

export function isBridgeEnabled(db) {
  if (getActiveAiEngine(db) === 'antigravity') return false;
  const cfg = getSetting(db, 'llm_bridge', null);
  if (!cfg || !cfg.enabled) return false;
  if (cfg.provider === 'ollama') return Boolean(cfg.endpoint && cfg.model);
  if (cfg.provider === 'omniroute') return Boolean(cfg.model || true);
  return Boolean(cfg.api_key && cfg.model);
}

function swapLoopbackHost(baseUrl) {
  try {
    const u = new URL(baseUrl);
    if (u.hostname === '127.0.0.1') {
      u.hostname = 'localhost';
      return u.toString().replace(/\/$/, '');
    }
    if (u.hostname === 'localhost') {
      u.hostname = '127.0.0.1';
      return u.toString().replace(/\/$/, '');
    }
  } catch {}
  return null;
}

export async function testBridgeConnection(cfg) {
  const provider = cfg?.provider || 'omniroute';
  const timeoutMs = Math.max(800, Math.min(10000, Number(cfg?.timeout_ms) || 4000));
  const detected = detectLocalOmniRoute();
  const start = Date.now();
  const configuredBase = (
    cfg?.endpoint ||
    (provider === 'omniroute'
      ? detected.configured_base_url || OMNIROUTE_DEFAULT_BASE
      : provider === 'ollama'
        ? 'http://127.0.0.1:11434'
        : 'https://api.openai.com/v1')
  ).replace(/\/$/, '').replace(/\/chat\/completions$/, '');

  try {
    if (provider === 'omniroute' || provider === 'openai') {
      const { key: resolvedKey, fromEnv } = resolveBridgeApiKey(cfg);
      const headers = {};
      if (resolvedKey) {
        headers.Authorization = `Bearer ${resolvedKey}`;
      }
      const candidates = [configuredBase];
      const altHost = swapLoopbackHost(configuredBase);
      if (altHost) candidates.push(altHost);

      let lastErr = null;
      let lastRes = null;
      let usedBase = configuredBase;

      for (const base of candidates) {
        usedBase = base;
        try {
          let res = await fetch(`${base}/models`, { headers, signal: AbortSignal.timeout(timeoutMs) });
          if (res.status === 404) {
            let origin = base;
            try { origin = new URL(base).origin; } catch {}
            for (const fallbackPath of ['/v1/models', '/api/tags', '/health']) {
              const fbRes = await fetch(`${origin}${fallbackPath}`, { headers, signal: AbortSignal.timeout(timeoutMs) }).catch(() => null);
              if (fbRes && (fbRes.ok || fbRes.status === 401 || fbRes.status === 403)) {
                res = fbRes;
                usedBase = fallbackPath === '/v1/models' ? `${origin}/v1` : base;
                break;
              }
            }
          }
          lastRes = res;
          if (res.ok || res.status === 401 || res.status === 403) break;
        } catch (err) {
          lastErr = err;
        }
      }

      const latency_ms = Date.now() - start;
      if (lastRes) {
        if (lastRes.status === 401 || lastRes.status === 403) {
          return {
            ok: false,
            provider,
            endpoint: usedBase,
            status: lastRes.status,
            latency_ms,
            using_env_auth: fromEnv,
            error_code: `HTTP_${lastRes.status}`,
            error: `Server aktif di ${usedBase}, namun membutuhkan API Key (HTTP ${lastRes.status}). Isi kolom API Key di bawah lalu tes ulang.`,
            omniroute_detected: detected,
          };
        }
        if (!lastRes.ok) {
          return {
            ok: false,
            provider,
            endpoint: usedBase,
            status: lastRes.status,
            latency_ms,
            using_env_auth: fromEnv,
            error_code: `HTTP_${lastRes.status}`,
            error: `Endpoint merespons HTTP ${lastRes.status}. Pastikan path router memakai akhiran /v1.`,
            omniroute_detected: detected,
          };
        }
        const data = await lastRes.json().catch(() => ({}));
        const models = Array.isArray(data?.data)
          ? data.data.slice(0, 16).map((m) => m.id || m.name).filter(Boolean)
          : Array.isArray(data?.models)
            ? data.models.slice(0, 16).map((m) => m.name || m.id).filter(Boolean)
            : [];

        const result = {
          ok: true,
          provider,
          endpoint: usedBase,
          status: lastRes.status,
          latency_ms,
          using_env_auth: fromEnv,
          models,
          omniroute_detected: detected,
        };

        if (cfg?.test_completion) {
          const targetModel =
            provider === 'omniroute'
              ? (!cfg?.model || cfg.model === 'auto' ? OMNIROUTE_DEFAULT_MODEL : cfg.model)
              : (cfg?.model || 'gpt-4o-mini');
          const modelCandidates =
            provider === 'omniroute'
              ? [targetModel, targetModel === OMNIROUTE_FALLBACK_MODEL ? OMNIROUTE_DEFAULT_MODEL : OMNIROUTE_FALLBACK_MODEL]
              : [targetModel];
          let completionOk = false;
          let completionModel = '';
          let completionLatency = 0;
          let completionError = '';
          const compHeaders = { 'Content-Type': 'application/json', ...headers };
          for (const candidate of modelCandidates) {
            const ct0 = Date.now();
            try {
              const compRes = await fetch(`${usedBase}/chat/completions`, {
                method: 'POST',
                headers: compHeaders,
                signal: AbortSignal.timeout(15000),
                body: JSON.stringify({
                  model: candidate,
                  temperature: 0.2,
                  max_tokens: 24,
                  messages: [
                    { role: 'system', content: 'Balas HANYA JSON: {"ok":true}' },
                    { role: 'user', content: 'ping' },
                  ],
                }),
              });
              completionLatency = Date.now() - ct0;
              if (compRes.ok) {
                const compData = await compRes.json().catch(() => ({}));
                const content = compData?.choices?.[0]?.message?.content || '';
                if (content) {
                  completionOk = true;
                  completionModel = compData?.model || candidate;
                  break;
                }
                completionError = `Model ${candidate} mengembalikan respons kosong.`;
              } else {
                completionError = `Model ${candidate} merespons HTTP ${compRes.status}.`;
              }
            } catch (err) {
              completionLatency = Date.now() - ct0;
              completionError = `Model ${candidate}: ${formatFetchError(err, usedBase).message}`;
            }
          }
          result.completion_ok = completionOk;
          result.completion_model = completionModel || undefined;
          result.completion_latency_ms = completionLatency;
          if (!completionOk) {
            result.ok = false;
            result.completion_error = completionError;
            result.error_code = 'COMPLETION_FAILED';
            result.error = `Router aktif, namun uji completion gagal (${completionError})`;
          }
        }
        return result;
      }
      const diag = formatFetchError(lastErr, configuredBase);
      return {
        ok: false,
        provider,
        endpoint: configuredBase,
        latency_ms,
        using_env_auth: fromEnv,
        error_code: diag.code,
        error: diag.message,
        omniroute_detected: detected,
      };
    }

    if (provider === 'ollama') {
      const candidates = [configuredBase];
      const altHost = swapLoopbackHost(configuredBase);
      if (altHost) candidates.push(altHost);
      let lastErr = null;
      for (const base of candidates) {
        try {
          const res = await fetch(`${base}/api/tags`, { signal: AbortSignal.timeout(timeoutMs) });
          const latency_ms = Date.now() - start;
          const data = await res.json().catch(() => ({}));
          const models = Array.isArray(data?.models) ? data.models.slice(0, 16).map((m) => m.name) : [];
          return {
            ok: res.ok,
            provider,
            endpoint: base,
            status: res.status,
            latency_ms,
            models,
            error: res.ok ? undefined : `Ollama merespons HTTP ${res.status}`,
            error_code: res.ok ? undefined : `HTTP_${res.status}`,
            omniroute_detected: detected,
          };
        } catch (err) {
          lastErr = err;
        }
      }
      const diag = formatFetchError(lastErr, configuredBase);
      return {
        ok: false,
        provider,
        endpoint: configuredBase,
        latency_ms: Date.now() - start,
        error_code: diag.code,
        error: diag.message,
        omniroute_detected: detected,
      };
    }

    return {
      ok: Boolean(cfg?.api_key && cfg?.model),
      provider,
      endpoint: cfg?.endpoint || 'Gemini API',
      latency_ms: Date.now() - start,
      error: cfg?.api_key ? undefined : 'API key Gemini belum diisi.',
      error_code: cfg?.api_key ? undefined : 'MISSING_KEY',
      omniroute_detected: detected,
    };
  } catch (err) {
    const diag = formatFetchError(err, configuredBase);
    return {
      ok: false,
      provider,
      endpoint: configuredBase,
      latency_ms: Date.now() - start,
      error_code: diag.code,
      error: diag.message,
      omniroute_detected: detected,
    };
  }
}

export async function launchLocalOmniRoute() {
  const detected = detectLocalOmniRoute();
  const targetEndpoint = detected.configured_base_url || OMNIROUTE_DEFAULT_BASE;
  const initialProbe = await testBridgeConnection({ provider: 'omniroute', endpoint: targetEndpoint, timeout_ms: 1500 });
  if (initialProbe.ok || initialProbe.status === 401 || initialProbe.status === 403) {
    return {
      ok: true,
      launched: false,
      already_running: true,
      test_result: initialProbe,
      installed_path: detected.installed_path,
      configured_base_url: targetEndpoint,
      configured_model: detected.configured_model,
    };
  }
  if (!detected.installed_path) {
    return {
      ok: false,
      launched: false,
      already_running: false,
      installed_path: null,
      error: 'OmniRoute.exe tidak ditemukan di lokasi standar (D:\\Tools\\OmniRoute\\OmniRoute.exe). Buka OmniRoute secara manual lalu klik Tes Koneksi.',
      test_result: initialProbe,
    };
  }

  try {
    const child = spawn(detected.installed_path, [], {
      detached: true,
      stdio: 'ignore',
      windowsHide: false,
    });
    child.unref();
  } catch (err) {
    return {
      ok: false,
      launched: false,
      already_running: false,
      installed_path: detected.installed_path,
      error: `Gagal menjalankan OmniRoute.exe: ${err?.message || 'error'}`,
      test_result: initialProbe,
    };
  }

  let latest = initialProbe;
  for (let i = 0; i < 10; i++) {
    await new Promise((r) => setTimeout(r, 1000));
    latest = await testBridgeConnection({ provider: 'omniroute', endpoint: targetEndpoint, timeout_ms: 1500 });
    if (latest.ok || latest.status === 401 || latest.status === 403) {
      return {
        ok: true,
        launched: true,
        already_running: false,
        test_result: latest,
        installed_path: detected.installed_path,
        configured_base_url: targetEndpoint,
        configured_model: detected.configured_model,
      };
    }
  }

  return {
    ok: false,
    launched: true,
    already_running: false,
    installed_path: detected.installed_path,
    configured_base_url: targetEndpoint,
    configured_model: detected.configured_model,
    error: 'OmniRoute.exe sudah dijalankan, namun port belum siap dalam 10 detik. Tunggu jendela OmniRoute selesai terbuka lalu klik Tes Koneksi.',
    test_result: latest,
  };
}

export async function transcribeViaBridge(db, filePath, filename = 'voice.webm') {
  const cfg = getSetting(db, 'llm_bridge', null);
  if (!cfg || !cfg.enabled || !['omniroute', 'openai'].includes(cfg.provider)) {
    return { transcript: '', reason: 'omniroute_disabled' };
  }
  try {
    const defaultBase = cfg.provider === 'omniroute' ? OMNIROUTE_DEFAULT_BASE : 'https://api.openai.com/v1';
    const base = (cfg.endpoint || defaultBase).replace(/\/$/, '').replace(/\/chat\/completions$/, '');
    const buf = fs.readFileSync(filePath);
    const ext = path.extname(filename).toLowerCase();
    const mime = ext === '.ogg' ? 'audio/ogg' : ext === '.m4a' ? 'audio/mp4' : ext === '.wav' ? 'audio/wav' : ext === '.mp3' ? 'audio/mpeg' : 'audio/webm';
    const fd = new FormData();
    fd.append('file', new Blob([buf], { type: mime }), filename);
    fd.append('model', cfg.stt_model || 'whisper-1');
    fd.append('language', 'id');

    const headers = {};
    const { key: resolvedKey } = resolveBridgeApiKey(cfg);
    if (resolvedKey) headers.Authorization = `Bearer ${resolvedKey}`;
    const res = await fetch(`${base}/audio/transcriptions`, {
      method: 'POST',
      headers,
      body: fd,
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) return { transcript: '', reason: `http_${res.status}` };
    const data = await res.json().catch(() => ({}));
    const transcript = String(data?.text || '').trim();
    if (transcript) {
      recordTokenUsage(db, {
        source: cfg.provider,
        tool_name: 'audio_transcriptions',
        model_label: cfg.stt_model || 'whisper-1',
        input_tokens: Math.ceil(buf.length / 400),
        output_tokens: Math.ceil(transcript.length / 4),
        is_estimated: 1,
      });
    }
    return { transcript, reason: transcript ? 'ok' : 'empty' };
  } catch (err) {
    return { transcript: '', reason: formatFetchError(err, cfg.endpoint || OMNIROUTE_DEFAULT_BASE).message };
  }
}

export async function runOptionalBridge(db, queueEvent, context, notifyFn) {
  const cfg = getSetting(db, 'llm_bridge', null);
  if (!isBridgeEnabled(db)) return { skipped: true, reason: 'bridge_disabled' };

  const claimed = db.prepare(`UPDATE mcp_queue SET status = 'claimed' WHERE id = ? AND status = 'pending'`).run(queueEvent.id);
  if (claimed.changes !== 1) return { skipped: true, reason: 'already_claimed' };

  const claimedIds = [queueEvent.id];
  const coalescedTexts = [];

  try {
    // Coalesce any other pending chat_message rows for the exact same thread into ONE coherent LLM turn
    if (queueEvent.event_type === 'chat_message' && queueEvent.thread_id) {
      const siblingPending = db
        .prepare(
          `SELECT id, payload_json, created_at FROM mcp_queue
           WHERE thread_id = ? AND event_type = 'chat_message' AND status = 'pending'
           ORDER BY created_at ASC`
        )
        .all(queueEvent.thread_id);
      for (const sib of siblingPending) {
        const sc = db.prepare(`UPDATE mcp_queue SET status = 'claimed' WHERE id = ? AND status = 'pending'`).run(sib.id);
        if (sc.changes === 1) {
          claimedIds.push(sib.id);
          try {
            const sp = JSON.parse(sib.payload_json || '{}');
            const stxt = String(sp.transcript || sp.user_message || '').trim();
            if (stxt) coalescedTexts.push(describeStickerIfAny(stxt));
          } catch {}
        }
      }
    }

    const allPersonas = db.prepare('SELECT * FROM personas WHERE active = 1').all();
    const pMap = Object.fromEntries(allPersonas.map((p) => [p.id, p]));
    const socialPersonas = allPersonas.filter((p) => p.id !== 'dopamind_ai');
    const timingMode = getSetting(db, 'timing_mode', 'realistic');
    const primaryUserText = describeStickerIfAny(
      context?.transcript || context?.user_message || context?.user_comment || context?.note || context?.caption || context?.text || ''
    );
    const rawUserText = coalescedTexts.length > 0
      ? [primaryUserText, ...coalescedTexts].filter(Boolean).join('\n')
      : primaryUserText;

    const conversationMode =
      context?.conversation_mode ||
      detectConversationMode(rawUserText, {
        domain: context?.domain || 'daily_life',
        patterns: context?.patterns || [],
        ego_heat: context?.ego_heat ?? 22,
      });

    // Strict persona scoping — NEVER dump all 42 personas into one prompt!
    const isDirectChat =
      (queueEvent.event_type === 'chat_message' && context?.thread_kind === 'direct' && Boolean(context?.persona_id)) ||
      (queueEvent.event_type === 'story_reply' && Boolean(context?.persona_id));
    const fallbackDirectPersona = isDirectChat
      ? pMap[context.persona_id] || allPersonas.find((p) => p.id === context.persona_id) || null
      : null;
    const isDopamindAi =
      fallbackDirectPersona?.id === 'dopamind_ai' || queueEvent.thread_id === 'thread_dopamind_ai';

    let scopedPersonas = [];
    if (isDopamindAi && pMap.dopamind_ai) {
      scopedPersonas = [pMap.dopamind_ai];
    } else if (fallbackDirectPersona) {
      scopedPersonas = [fallbackDirectPersona];
    } else if (queueEvent.event_type === 'chat_message' && Array.isArray(context?.member_ids) && context.member_ids.length) {
      scopedPersonas = context.member_ids.filter((id) => id !== 'dopamind_ai').map((id) => pMap[id]).filter(Boolean).slice(0, 8);
    } else {
      const picks = new Set();
      if (context?.reply_to_persona_id && context.reply_to_persona_id !== 'dopamind_ai' && pMap[context.reply_to_persona_id]) picks.add(context.reply_to_persona_id);
      if (Array.isArray(context?.recommended_personas)) {
        for (const id of context.recommended_personas) if (id !== 'dopamind_ai' && pMap[id]) picks.add(id);
      }
      for (const id of ['stoic', 'realist', 'skeptic', 'advisor', 'chill_comedian', 'empath']) {
        if (picks.size >= 8) break;
        if (pMap[id]) picks.add(id);
      }
      for (const p of socialPersonas) {
        if (picks.size >= 8) break;
        picks.add(p.id);
      }
      scopedPersonas = [...picks].map((id) => pMap[id]).filter(Boolean).slice(0, 8);
    }
    if (scopedPersonas.length === 0) scopedPersonas = socialPersonas.slice(0, 6);

    // Load real conversation transcript (including scheduled replies so the model never contradicts itself!)
    let transcriptLines = [];
    let recentThreadMessages = [];
    if (queueEvent.thread_id) {
      recentThreadMessages = db
        .prepare(
          `SELECT sender_type, persona_id, body, status, created_at FROM chat_messages
           WHERE thread_id = ? AND status IN ('delivered', 'scheduled')
           ORDER BY created_at DESC LIMIT 14`
        )
        .all(queueEvent.thread_id)
        .reverse();
      transcriptLines = recentThreadMessages.map((m) => {
        const cleanBody = describeStickerIfAny(m.body);
        const time = formatShortTime(m.created_at);
        if (m.sender_type === 'user') return `[${time}] User: ${cleanBody}`;
        const pName = pMap[m.persona_id]?.display_name || m.persona_id || 'Teman';
        if (fallbackDirectPersona && m.persona_id === fallbackDirectPersona.id) {
          return `[${time}] Kamu (${pName}): ${cleanBody}`;
        }
        return `[${time}] ${pName}: ${cleanBody}`;
      });
    } else if (queueEvent.target_id && ['post_created', 'user_comment'].includes(queueEvent.event_type)) {
      const comments = db
        .prepare(
          `SELECT author_type, persona_id, body, created_at FROM comments
           WHERE post_id = ? AND status IN ('delivered','scheduled')
           ORDER BY created_at DESC LIMIT 12`
        )
        .all(queueEvent.target_id)
        .reverse();
      transcriptLines = comments.map((c) => {
        const time = formatShortTime(c.created_at);
        const who = c.author_type === 'user' ? 'User' : (pMap[c.persona_id]?.display_name || c.persona_id || 'Warga');
        return `[${time}] ${who}: ${describeStickerIfAny(c.body)}`;
      });
    }

    // Gate matching_dopamind_posts strictly — NEVER inject unrelated "meja kerja" posts!
    const includeInternalPosts = wantsInternalVideo(rawUserText);
    const matchingPosts = includeInternalPosts
      ? searchInternalPosts(db, `${rawUserText} ${context?.post_caption || ''}`, 5)
      : [];

    // Smart research query combining recent thread context for short follow-ups
    const baseIntent = detectResearchIntent(rawUserText);
    let researchQuery = rawUserText;
    if (isShortFollowUp(rawUserText) && recentThreadMessages.length > 0) {
      const prevContext = recentThreadMessages
        .slice(-3)
        .map((m) => describeStickerIfAny(m.body))
        .join(' ');
      researchQuery = `${rawUserText} ${prevContext}`.slice(0, 260);
    }
    const shouldFetchResearch =
      (isDopamindAi && rawUserText.trim().length > 8 && !/^(hi|halo|hai|hello|p|tes|test)$/i.test(rawUserText.trim())) ||
      baseIntent.wantsResearch ||
      baseIntent.wantsMusic ||
      /\b(riset|bukti|dokumen|angka|data|sumber|jurnal|inflasi|lagu|musik|spotify)\b/i.test(rawUserText);

    const research = shouldFetchResearch
      ? await gatherLiveResearch(researchQuery).catch(() => ({
          query: researchQuery,
          intent: baseIntent,
          journals: [],
          macro_data: [],
          news_and_web: [],
          music_tracks: [],
        }))
      : { query: '', intent: baseIntent, journals: [], macro_data: [], news_and_web: [], music_tracks: [] };

    const hasResearch =
      (research.journals?.length || 0) > 0 ||
      (research.macro_data?.length || 0) > 0 ||
      (research.news_and_web?.length || 0) > 0 ||
      (research.music_tracks?.length || 0) > 0;

    const crossAppPersonaId =
      fallbackDirectPersona?.id ||
      context?.persona_id ||
      context?.reply_to_persona_id ||
      (Array.isArray(context?.member_ids) ? context.member_ids[0] : null);
    const crossAppMemory = crossAppPersonaId
      ? getCrossAppMemory(db, crossAppPersonaId, queueEvent.thread_id || null)
      : { cross_app_chats: [], recent_post_comments: [] };

    const attachedImgUrl = context?.media_type === 'image' ? context?.media_url : null;
    const visionImage = attachedImgUrl ? loadSafeLocalImageBase64(attachedImgUrl) : null;
    const customRules = getSetting(db, 'custom_agent_rules', []);

    const includePsychologyBooks =
      conversationMode === 'ego_intervention' || conversationMode === 'advice_support';

    const roleLines = [];
    if (queueEvent.event_type === 'story_reply' && fallbackDirectPersona) {
      const ownerIsUser = context?.story_owner_type === 'user';
      roleLines.push(
        `Ini balasan story di ${context?.app || 'chatarsis'}. KAMU adalah ${fallbackDirectPersona.display_name} (@${fallbackDirectPersona.handle}).`,
        ownerIsUser
          ? `Story "${context?.story_text || ''}" dibuat oleh User. Balas komentar/reaksi kamu sebagai teman.`
          : `Story "${context?.story_text || ''}" dibuat oleh KAMU (${fallbackDirectPersona.display_name}) sendiri. User baru saja membalas story milikmu — jangan jawab seolah user yang mempostingnya!`,
        'HANYA kamu yang boleh membalas (maks 1–2 bubble).'
      );
    } else if (fallbackDirectPersona) {
      roleLines.push(
        `Ini adalah chat pribadi 1-on-1 di ${context?.app || queueEvent.app || 'chatarsis'}. KAMU adalah ${fallbackDirectPersona.display_name} (@${fallbackDirectPersona.handle}).`,
        `HANYA kamu yang boleh membalas (maks ${fallbackDirectPersona.chat_style === 'bubble_spammer' ? '2–3 bubble pendek' : '1–2 bubble'}). Dilarang menulis atas nama orang lain.`
      );
    } else if (queueEvent.event_type === 'chat_message' && Array.isArray(context?.member_ids) && context.member_ids.length) {
      roleLines.push(
        `Ini grup "${context?.thread_title || 'Grup'}" di ${context?.app || 'chatarsis'}.`,
        `Pilih 1–2 anggota paling relevan HANYA dari daftar berikut: ${scopedPersonas.map((p) => p.id).join(', ')}.`
      );
    } else if (queueEvent.event_type === 'user_comment' && context?.reply_to_persona_id) {
      roleLines.push(
        `User membalas komentar milik "${context.reply_to_persona_id}" di postingan "${context?.post_caption || ''}".`,
        `Prioritaskan "${context.reply_to_persona_id}" untuk membalas balik secara natural (1–2 kalimat).`
      );
    } else {
      roleLines.push('Berikan 2–3 reaksi manusia Indonesia yang beragam, realistis, dan nyambung ke topik.');
    }

    const modeHint =
      conversationMode === 'casual_human' || conversationMode === 'resource_request'
        ? `MODE: ${conversationMode} — Obrolan biasa/praktis! Jawab langsung & nyambung. DILARANG ceramah puitis, DILARANG bahas ego/stoikisme/dopamin, DILARANG menuduh user defensif.`
        : `MODE: ${conversationMode} — Tetap manusiawi, ringkas, tidak puitis berlebihan, dan akui salah bila user mengoreksi.`;

    const systemPrompt = isDopamindAi
      ? [
          'Kamu adalah Dopamind AI — asisten informasi murni 100% netral.',
          'Aturan ketat:',
          '- Tidak memiliki sifat, kepribadian, opini pribadi, humor, sindiran, atau gaya santai/slang.',
          '- Tidak pernah memberi ceramah psikologis atau membahas ego/dopamin kecuali ditanyakan secara faktual.',
          '- Jawab pertanyaan pengguna secara rinci, terstruktur (poin/langkah jelas), objektif, akurat sesuai fakta, dan langsung pada inti pembahasan.',
          '- Jika tersedia data referensi live (World Bank, OpenAlex, Wikipedia, berita), utamakan angka, tahun, dan URL nyata tersebut; jangan mengarang fakta.',
          'Format output HANYA JSON valid: {"reactions":[{"persona_id":"dopamind_ai","kind":"chat_message","body":"...","document":{"title":"opsional","content":"opsional"},"sentiment":"neutral","psych_tag":""}],"reflection_summary":"","grounding_prompt":""}',
        ].join('\n')
      : [
          'Kamu berperan sebagai manusia Indonesia asli di media sosial lokal (Chatarsis, Miragram, TikToxin). User tidak boleh merasa sedang bicara dengan AI/bot/agen.',
          modeHint,
          buildTrainingPromptBlock({ conversationMode, includePsychologyBooks, customRules }),
          '=== KONTEKS & PERAN ===',
          ...roleLines,
          'Format output HANYA JSON valid: {"reactions":[{"persona_id":"...","kind":"chat_message|comment|like|repost|seen_ignore","body":"...","ref_post_id":"opsional","sticker_id":"opsional","music_query":"opsional","image_url":"opsional","document":{"title":"opsional","content":"opsional"},"sentiment":"wise|grounded|sarcastic|critical|melancholic|warm|advice|neutral","psych_tag":"..."}],"reflection_summary":"...","grounding_prompt":"..."}',
          'Profil persona yang aktif di ruang ini:',
          ...scopedPersonas.map((p) => `- ${p.id} (@${p.handle}, ${p.display_name}, gaya:${p.chat_style || 'normal'}): ${p.voice_guide}`),
        ].join('\n');

    const promptSections = [
      `EVENT: ${queueEvent.event_type} | APP: ${queueEvent.app || context?.app || 'chatarsis'}`,
      `=== TRANSKRIP TERAKHIR ===`,
      transcriptLines.length ? transcriptLines.join('\n') : '(belum ada pesan sebelumnya)',
      `=== PESAN BARU DARI USER ===`,
      rawUserText || '(lampiran media)',
    ];
    if (visionImage) promptSections.push('Catatan: User melampirkan foto/screenshot. Baca isi visualnya secara jujur.');
    if (crossAppMemory.cross_app_chats.length || crossAppMemory.recent_post_comments.length) {
      promptSections.push('=== MEMORI LINTAS-APP ===', JSON.stringify(crossAppMemory));
    }
    if (includeInternalPosts && matchingPosts.length > 0) {
      promptSections.push('=== VIDEO INTERNAL RELEVAN (pakai dopamind://) ===', JSON.stringify(matchingPosts));
    }
    if (hasResearch) {
      promptSections.push('=== DATA & REFERENSI LIVE (pakai angka/DOI/URL nyata ini saja) ===', JSON.stringify(research));
    }
    const userPrompt = promptSections.join('\n\n');

    let text = '';
    let exactUsage = null;
    let usedModel = cfg.model || (cfg.provider === 'omniroute' ? OMNIROUTE_DEFAULT_MODEL : '');

    if (cfg.provider === 'gemini') {
      const endpoint =
        cfg.endpoint ||
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(cfg.model)}:generateContent`;
      const geminiParts = visionImage
        ? [
            { text: userPrompt },
            { inlineData: { mimeType: visionImage.mime, data: visionImage.data } },
          ]
        : [{ text: userPrompt }];
      const res = await fetch(`${endpoint}?key=${encodeURIComponent(cfg.api_key)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(25000),
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: [{ role: 'user', parts: geminiParts }],
          generationConfig: { responseMimeType: 'application/json', temperature: 0.65 },
        }),
      });
      if (!res.ok) throw new Error(`Gemini HTTP ${res.status}`);
      const data = await res.json();
      text = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
      if (data?.usageMetadata) {
        exactUsage = {
          input: data.usageMetadata.promptTokenCount || 0,
          output: data.usageMetadata.candidatesTokenCount || 0,
        };
      }
    } else if (cfg.provider === 'ollama') {
      const base = cfg.endpoint.replace(/\/$/, '');
      const res = await fetch(`${base}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(25000),
        body: JSON.stringify({
          model: cfg.model,
          stream: false,
          format: 'json',
          options: { temperature: 0.65 },
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt },
          ],
        }),
      });
      if (!res.ok) throw new Error(`Ollama HTTP ${res.status}`);
      const data = await res.json();
      text = data?.message?.content || '';
      if (data?.prompt_eval_count || data?.eval_count) {
        exactUsage = { input: data.prompt_eval_count || 0, output: data.eval_count || 0 };
      }
    } else {
      const defaultBase = cfg.provider === 'omniroute' ? OMNIROUTE_DEFAULT_BASE : 'https://api.openai.com/v1';
      const base = (cfg.endpoint || defaultBase).replace(/\/$/, '');
      const endpoint = base.endsWith('/chat/completions') ? base : `${base}/chat/completions`;
      const headers = { 'Content-Type': 'application/json' };
      const { key: resolvedKey } = resolveBridgeApiKey(cfg);
      if (resolvedKey) headers.Authorization = `Bearer ${resolvedKey}`;

      const primaryModel =
        cfg.provider === 'omniroute'
          ? (!cfg.model || cfg.model === 'auto' ? OMNIROUTE_DEFAULT_MODEL : cfg.model)
          : (cfg.model || 'gpt-4o-mini');
      const modelCandidates =
        cfg.provider === 'omniroute'
          ? [primaryModel, ...OMNIROUTE_MODEL_CHAIN.filter((m) => m !== primaryModel)]
          : [primaryModel];

      let lastErr = null;
      for (const candidate of modelCandidates) {
        const visionAttempts = visionImage ? [true, false] : [false];
        for (const useVision of visionAttempts) {
          for (const useResponseFormat of [true, false]) {
            try {
              const userContent = useVision && visionImage
                ? [
                    { type: 'text', text: userPrompt },
                    { type: 'image_url', image_url: { url: `data:${visionImage.mime};base64,${visionImage.data}` } },
                  ]
                : userPrompt;
              const payloadBody = {
                model: candidate,
                temperature: 0.65,
                messages: [
                  { role: 'system', content: systemPrompt },
                  { role: 'user', content: userContent },
                ],
              };
              if (useResponseFormat) payloadBody.response_format = { type: 'json_object' };
              const res = await fetch(endpoint, {
                method: 'POST',
                headers,
                signal: AbortSignal.timeout(25000),
                body: JSON.stringify(payloadBody),
              });
              if (res.status === 400 && useResponseFormat) {
                const errTxt = await res.text().catch(() => '');
                if (/response_format|json_object/i.test(errTxt) || !errTxt) continue;
                if (useVision && /image|vision|multimodal|content/i.test(errTxt)) break;
                lastErr = new Error(`${cfg.provider} (${candidate}) HTTP 400`);
                break;
              }
              if (res.status === 400 && useVision) {
                break;
              }
              if (!res.ok) {
                lastErr = new Error(`${cfg.provider} (${candidate}) HTTP ${res.status}`);
                break;
              }
              const data = await res.json();
              const content = data?.choices?.[0]?.message?.content || '';
              if (!content) {
                lastErr = new Error(`${cfg.provider} (${candidate}) empty response`);
                break;
              }
              text = content;
              usedModel = data?.model || candidate;
              if (data?.usage) {
                exactUsage = {
                  input: data.usage.prompt_tokens || 0,
                  output: data.usage.completion_tokens || 0,
                };
              }
              lastErr = null;
              break;
            } catch (err) {
              lastErr = err;
              break;
            }
          }
          if (text) break;
        }
        if (text) break;
      }
      if (!text) throw lastErr || new Error(`${cfg.provider} completion failed`);
    }

    recordTokenUsage(db, {
      source: cfg.provider || 'openai',
      tool_name: queueEvent.event_type || 'bridge_reply',
      model_label: usedModel || cfg.provider,
      input_tokens: exactUsage ? exactUsage.input : Math.ceil((systemPrompt.length + userPrompt.length) / 4),
      output_tokens: exactUsage ? exactUsage.output : Math.ceil(text.length / 4),
      is_estimated: exactUsage ? 0 : 1,
    });

    const parsed = extractJsonObject(text);
    const now = Date.now();
    const originTs = Number(queueEvent.created_at) || now;
    const rawReactions = Array.isArray(parsed.reactions) ? parsed.reactions : [];
    if (rawReactions.length === 0) throw new Error('Empty bridge reactions');

    // Enforce single-identity limit in direct DMs & story replies, and member allowlist in groups
    const allowedGroupIds =
      queueEvent.event_type === 'chat_message' && Array.isArray(context?.member_ids) && context.member_ids.length
        ? new Set(context.member_ids)
        : null;
    const maxDirectBubbles = isDopamindAi ? 1 : fallbackDirectPersona?.chat_style === 'bubble_spammer' ? 3 : 2;
    const reactions = fallbackDirectPersona || isDopamindAi
      ? rawReactions.slice(0, maxDirectBubbles)
      : rawReactions.slice(0, 4);

    let insertedCount = 0;
    let notifyChatThread = null;
    let notifyPostId = null;
    let notifyRepostId = null;

    const validPostIds = new Set(db.prepare('SELECT id FROM posts').all().map((p) => p.id));

    // Monotonic delivery order guard per thread so replies never arrive out of chronological sequence
    let maxScheduledDeliverAt = 0;
    if (queueEvent.thread_id) {
      const mx = db
        .prepare(`SELECT COALESCE(MAX(deliver_at), 0) as ms FROM chat_messages WHERE thread_id = ? AND status = 'scheduled'`)
        .get(queueEvent.thread_id);
      maxScheduledDeliverAt = Number(mx?.ms || 0);
    }

    for (let idx = 0; idx < reactions.length; idx++) {
      const r = reactions[idx];
      let persona;
      if (fallbackDirectPersona) {
        // Hard-lock 1-on-1 DM identity regardless of what persona_id the LLM returned
        persona = fallbackDirectPersona;
      } else if (allowedGroupIds) {
        persona = allowedGroupIds.has(r.persona_id)
          ? pMap[r.persona_id]
          : pMap[context.member_ids[0]] || scopedPersonas[0];
      } else {
        persona = pMap[r.persona_id] || scopedPersonas[0];
      }
      if (!persona) continue;
      const delaySec = isDopamindAi ? 0 : computeStaggeredDelaySeconds(persona, timingMode, idx);
      let deliverAt = isDopamindAi ? now : originTs + delaySec * 1000;
      if (!isDopamindAi && queueEvent.thread_id && maxScheduledDeliverAt > 0 && deliverAt <= maxScheduledDeliverAt) {
        deliverAt = maxScheduledDeliverAt + 2000;
      }
      if (queueEvent.thread_id) maxScheduledDeliverAt = Math.max(maxScheduledDeliverAt, deliverAt);
      const isDueNow = deliverAt <= now;
      const effectiveTs = Math.min(now, deliverAt);

      const rawBodyStr = typeof r.body === 'string' ? r.body.trim() : '';
      const rewritten = rewriteExternalSocialLinks(db, rawBodyStr, matchingPosts);
      const cleanStickerId = typeof r.sticker_id === 'string' && VALID_STICKER_IDS.has(r.sticker_id.trim()) ? r.sticker_id.trim() : '';
      const validRefPostId =
        r.ref_post_id && validPostIds.has(r.ref_post_id)
          ? r.ref_post_id
          : rewritten.matchedPostId && validPostIds.has(rewritten.matchedPostId)
            ? rewritten.matchedPostId
            : null;
      const docSpec =
        r.document && typeof r.document === 'object' && r.document.title && r.document.content
          ? r.document
          : null;

      let resolvedMusicTrack = null;
      if (r.music && typeof r.music === 'object' && r.music.title) {
        resolvedMusicTrack = r.music;
      } else if (typeof r.music_query === 'string' && r.music_query.trim()) {
        const tracks = await searchMusicNoLogin(r.music_query.trim(), 1).catch(() => []);
        resolvedMusicTrack = tracks[0] || null;
      } else if (idx === 0 && research.intent?.wantsMusic && research.music_tracks?.length) {
        resolvedMusicTrack = research.music_tracks[0];
      }

      const validImageUrl =
        typeof r.image_url === 'string' && (r.image_url.startsWith('/media/') || r.image_url.startsWith('/seed/') || isSafeExternalImageUrl(r.image_url))
          ? r.image_url.trim()
          : null;

      if ((queueEvent.event_type === 'chat_message' || queueEvent.event_type === 'story_reply') && queueEvent.thread_id && (rewritten.text || cleanStickerId || docSpec || validRefPostId || resolvedMusicTrack || validImageUrl)) {
        let msgMediaType = 'text';
        let msgMediaUrl = null;
        let msgBody = rewritten.text;

        if (docSpec) {
          const savedDoc = createMarkdownDocument(docSpec.title, docSpec.content);
          msgMediaType = 'document';
          msgMediaUrl = savedDoc.media_url;
          if (!msgBody) msgBody = savedDoc.title;
        } else if (resolvedMusicTrack) {
          msgMediaType = 'music';
          msgMediaUrl = JSON.stringify(resolvedMusicTrack);
          if (!msgBody) msgBody = `Coba dengerin: ${resolvedMusicTrack.title} — ${resolvedMusicTrack.artist}`;
        } else if (validImageUrl) {
          msgMediaType = 'image';
          msgMediaUrl = validImageUrl;
          if (!msgBody) msgBody = 'Nih fotonya:';
        } else if (cleanStickerId && !msgBody) {
          msgMediaType = 'sticker';
          msgBody = `stk:${cleanStickerId}`;
        } else if (cleanStickerId && msgBody) {
          msgBody = `${msgBody}\n[stk:${cleanStickerId}]`;
        }
        if (!msgBody && validRefPostId) {
          const pInfo = matchingPosts.find((m) => m.id === validRefPostId);
          msgBody = pInfo ? `Cek di sini: ${pInfo.internal_link}` : 'Cek postingan ini:';
        }

        db.prepare(`
          INSERT INTO chat_messages (
            id, thread_id, sender_type, persona_id, body, media_type, media_url, ref_post_id, psych_tag,
            tick_status, status, deliver_at, delivered_at, created_at
          ) VALUES (?, ?, 'persona', ?, ?, ?, ?, ?, ?, 'read', ?, ?, ?, ?)
        `).run(
          uid('msg'),
          queueEvent.thread_id,
          persona.id,
          msgBody,
          msgMediaType,
          msgMediaUrl,
          validRefPostId,
          r.psych_tag || persona.short_label,
          isDueNow ? 'delivered' : 'scheduled',
          deliverAt,
          isDueNow ? effectiveTs : null,
          effectiveTs
        );
        insertedCount++;
        if (isDueNow) {
          notifyChatThread = queueEvent.thread_id;
          db.prepare(`UPDATE chat_threads SET unread_count = unread_count + 1 WHERE id = ?`).run(queueEvent.thread_id);
          if (!isDopamindAi) evaluateAndBumpStreak(db, queueEvent.thread_id, effectiveTs, notifyFn);
          db.prepare(`UPDATE chat_messages SET tick_status = 'read' WHERE thread_id = ? AND sender_type = 'user'`).run(queueEvent.thread_id);
          db.prepare(`
            INSERT INTO notifications (id, app, type, actor_persona_id, target_type, target_id, preview, read, created_at)
            VALUES (?, ?, 'message', ?, 'thread', ?, ?, 0, ?)
          `).run(uid('n'), queueEvent.app || 'chatarsis', persona.id, queueEvent.thread_id, `${persona.display_name}: ${describeStickerIfAny(msgBody).slice(0, 72)}`, effectiveTs);
        }
      } else if (queueEvent.event_type === 'story_created' && rewritten.text) {
        const storyApp = ['tiktoxin', 'miragram', 'chatarsis'].includes(context?.app) ? context.app : 'miragram';
        const prefix = storyApp === 'tiktoxin' ? 'tt_thread_' : storyApp === 'miragram' ? 'ig_thread_' : 'thread_';
        const threadId = `${prefix}${persona.id}`;
        db.prepare(`
          INSERT OR IGNORE INTO chat_threads (
            id, app, kind, title, description, persona_id, member_ids_json, avatar_gradient, initials,
            pinned, archived, unread_count, last_message_at, created_at
          ) VALUES (?, ?, 'direct', ?, ?, ?, ?, ?, ?, 0, 0, 0, ?, ?)
        `).run(threadId, storyApp, persona.display_name, persona.bio || '', persona.id, JSON.stringify([persona.id]), persona.avatar_gradient, persona.initials, originTs, originTs);
        db.prepare(`
          INSERT INTO chat_messages (
            id, thread_id, sender_type, persona_id, body, media_type,
            reactions_json, psych_tag, tick_status, status, deliver_at, delivered_at, created_at
          ) VALUES (?, ?, 'persona', ?, ?, 'text', '[]', ?, 'read', ?, ?, ?, ?)
        `).run(
          uid('msg'),
          threadId,
          persona.id,
          rewritten.text,
          r.psych_tag || persona.short_label,
          isDueNow ? 'delivered' : 'scheduled',
          deliverAt,
          isDueNow ? effectiveTs : null,
          effectiveTs
        );
        insertedCount++;
        if (isDueNow) {
          notifyChatThread = threadId;
          db.prepare(`UPDATE chat_threads SET unread_count = unread_count + 1 WHERE id = ?`).run(threadId);
          evaluateAndBumpStreak(db, threadId, effectiveTs, notifyFn);
          db.prepare(`
            INSERT INTO notifications (id, app, type, actor_persona_id, target_type, target_id, preview, read, created_at)
            VALUES (?, ?, 'message', ?, 'thread', ?, ?, 0, ?)
          `).run(uid('n'), storyApp, persona.id, threadId, `${persona.display_name}: ${rewritten.text.slice(0, 72)}`, effectiveTs);
        }
      } else if ((queueEvent.event_type === 'repost_created' || queueEvent.event_type === 'repost_reply') && rewritten.text && (context?.repost_id || queueEvent.target_id)) {
        const rpId = context?.repost_id || queueEvent.target_id;
        db.prepare(`
          INSERT INTO repost_replies (id, repost_id, author_type, author_persona_id, body, created_at)
          VALUES (?, ?, 'persona', ?, ?, ?)
        `).run(uid('rpr'), rpId, persona.id, rewritten.text, effectiveTs);
        insertedCount++;
        notifyRepostId = rpId;
      } else if ((r.kind === 'comment' || r.kind === 'reply') && (rewritten.text || cleanStickerId) && queueEvent.target_id) {
        const parentId = queueEvent.event_type === 'user_comment' ? (context?.parent_id || context?.comment_id || null) : null;
        const finalComment = cleanStickerId
          ? (rewritten.text ? `${rewritten.text}\n[stk:${cleanStickerId}]` : `stk:${cleanStickerId}`)
          : rewritten.text;
        db.prepare(`
          INSERT INTO comments (
            id, post_id, parent_id, author_type, persona_id, body, sentiment, psych_tag,
            likes_count, user_liked, status, deliver_at, delivered_at, created_at
          ) VALUES (?, ?, ?, 'persona', ?, ?, ?, ?, 0, 0, ?, ?, ?, ?)
        `).run(
          uid('c'),
          queueEvent.target_id,
          parentId,
          persona.id,
          finalComment,
          r.sentiment || 'neutral',
          r.psych_tag || '',
          isDueNow ? 'delivered' : 'scheduled',
          deliverAt,
          isDueNow ? effectiveTs : null,
          effectiveTs
        );
        insertedCount++;
        if (isDueNow) {
          notifyPostId = queueEvent.target_id;
          const previewLabel = queueEvent.event_type === 'user_comment'
            ? `${persona.display_name} membalas komentarmu: ${describeStickerIfAny(finalComment).slice(0, 72)}`
            : `${persona.display_name}: ${describeStickerIfAny(finalComment).slice(0, 72)}`;
          db.prepare(`
            INSERT INTO notifications (id, app, type, actor_persona_id, target_type, target_id, preview, read, created_at)
            VALUES (?, ?, 'comment', ?, 'post', ?, ?, 0, ?)
          `).run(uid('n'), queueEvent.app || 'tiktoxin', persona.id, queueEvent.target_id, previewLabel, effectiveTs);
        }
      } else if (['like', 'repost', 'share', 'save', 'seen_ignore'].includes(r.kind)) {
        db.prepare(`
          INSERT INTO reactions (id, target_type, target_id, persona_id, kind, note, status, deliver_at, delivered_at, created_at)
          VALUES (?, 'post', ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          uid('rx'),
          queueEvent.target_id,
          persona.id,
          r.kind,
          r.psych_tag || '',
          isDueNow ? 'delivered' : 'scheduled',
          deliverAt,
          isDueNow ? effectiveTs : null,
          effectiveTs
        );
        insertedCount++;
      }
    }

    if (insertedCount === 0) throw new Error('No valid persona reactions produced');

    if (parsed.reflection_summary || parsed.grounding_prompt) {
      db.prepare(`
        INSERT INTO telemetry (
          id, source_app, target_type, target_id, domain, patterns_json, ego_heat,
          reflection_summary, grounding_prompt, created_by, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'llm_bridge', ?)
      `).run(
        uid('tel'),
        queueEvent.app,
        queueEvent.app === 'chatarsis' ? 'thread' : 'post',
        queueEvent.target_id,
        context?.domain || 'daily_life',
        JSON.stringify(context?.patterns || []),
        context?.ego_heat ?? 40,
        parsed.reflection_summary || '',
        parsed.grounding_prompt || '',
        now
      );
    }

    for (const cid of claimedIds) {
      db.prepare(`UPDATE mcp_queue SET status = 'done', completed_at = ? WHERE id = ?`).run(now, cid);
    }
    if (queueEvent.app !== 'chatarsis' && queueEvent.target_id && ['post_created', 'user_comment'].includes(queueEvent.event_type)) {
      db.prepare(`UPDATE posts SET mcp_status = 'responded' WHERE id = ?`).run(queueEvent.target_id);
    }
    if (notifyChatThread) notifyFn?.({ type: 'chat_updated', thread_id: notifyChatThread });
    if (notifyPostId) notifyFn?.({ type: 'post_updated', post_id: notifyPostId });
    if (notifyRepostId) notifyFn?.({ type: 'reposts_updated', repost_id: notifyRepostId });
    if (queueEvent.event_type === 'story_created') notifyFn?.({ type: 'stories_updated' });
    notifyFn?.({ type: 'queue_updated', queueId: queueEvent.id });
    return { skipped: false, count: insertedCount, model: usedModel, coalesced: claimedIds.length };
  } catch (err) {
    for (const cid of claimedIds) {
      db.prepare(`UPDATE mcp_queue SET status = 'pending' WHERE id = ? AND status = 'claimed'`).run(cid);
    }
    throw err;
  }
}

export async function generateNeutralWritingHelp(db, rawDraft = '') {
  const draft = String(rawDraft || '').trim();
  if (!draft) {
    return {
      source: 'default',
      suggestions: [
        { label: 'Lebih Jelas', text: 'Halo, saya ingin mengonfirmasi detail dan langkah selanjutnya terkait topik ini. Mohon informasinya jika sudah tersedia.' },
        { label: 'Lebih Ringkas', text: 'Halo, mohon pembaruan singkat mengenai status hal ini.' },
        { label: 'Lebih Formal', text: 'Selamat pagi/siang, saya ingin menanyakan perkembangan terbaru mengenai hal tersebut. Terima kasih.' },
      ],
    };
  }
  const clean = draft.replace(/\s+/g, ' ').trim();
  const cap = clean.charAt(0).toUpperCase() + clean.slice(1).replace(/([^.!?])$/, '$1.');
  const fallback = [
    { label: 'Lebih Jelas', text: cap },
    { label: 'Lebih Ringkas', text: cap.split(/[,.!?]/)[0].trim().replace(/([^.!?])$/, '$1.') },
    { label: 'Lebih Formal', text: `Mohon izin menyampaikan: ${clean.charAt(0).toLowerCase() + clean.slice(1).replace(/([^.!?])$/, '$1.')} Terima kasih.` },
  ];
  if (!isBridgeEnabled(db)) return { source: 'local', suggestions: fallback };
  const cfg = getSetting(db, 'llm_bridge', {});
  try {
    const defaultBase = cfg.provider === 'omniroute' ? OMNIROUTE_DEFAULT_BASE : 'https://api.openai.com/v1';
    const base = (cfg.endpoint || defaultBase).replace(/\/$/, '');
    const endpoint = base.endsWith('/chat/completions') ? base : `${base}/chat/completions`;
    const headers = { 'Content-Type': 'application/json' };
    const { key: resolvedKey } = resolveBridgeApiKey(cfg);
    if (resolvedKey) headers.Authorization = `Bearer ${resolvedKey}`;
    const model = cfg.provider === 'omniroute' && (!cfg.model || cfg.model === 'auto') ? OMNIROUTE_DEFAULT_MODEL : (cfg.model || OMNIROUTE_DEFAULT_MODEL);
    const res = await fetch(endpoint, {
      method: 'POST',
      headers,
      signal: AbortSignal.timeout(6000),
      body: JSON.stringify({
        model,
        temperature: 0.3,
        messages: [
          {
            role: 'system',
            content: 'Kamu asisten penyuntingan netral. Tulis ulang draf pesan Bahasa Indonesia pengguna dalam 3 opsi objektif: "Lebih Jelas", "Lebih Ringkas", "Lebih Formal". Output HANYA JSON: {"suggestions":[{"label":"Lebih Jelas","text":"..."},{"label":"Lebih Ringkas","text":"..."},{"label":"Lebih Formal","text":"..."}]}',
          },
          { role: 'user', content: clean },
        ],
      }),
    });
    if (!res.ok) return { source: 'local', suggestions: fallback };
    const data = await res.json();
    const parsed = extractJsonObject(data?.choices?.[0]?.message?.content || '');
    const suggestions = Array.isArray(parsed?.suggestions)
      ? parsed.suggestions.filter((s) => s && s.label && s.text).slice(0, 3)
      : [];
    if (suggestions.length > 0) return { source: 'llm', suggestions };
  } catch {
    // fall through to deterministic neutral options
  }
  return { source: 'local', suggestions: fallback };
}
