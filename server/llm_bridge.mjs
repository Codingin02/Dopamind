// Optional pluggable autonomous LLM bridge (disabled by default).
// Primary brain is Antigravity via Dopamind MCP Server (no API key needed).

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { computeStaggeredDelaySeconds, detectConversationMode } from './psych.mjs';
import { getSetting, recordTokenUsage, uid } from './db.mjs';
import { buildCanonPromptBlock } from './psychology_canon.mjs';
import { createMarkdownDocument, describeStickerIfAny, rewriteExternalSocialLinks, searchInternalPosts, VALID_STICKER_IDS } from './agent_tools.mjs';

export const OMNIROUTE_DEFAULT_BASE = 'http://127.0.0.1:20128/v1';
export const OMNIROUTE_DEFAULT_MODEL = 'antigravity/gemini-3.1-flash-lite';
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

  try {
    const personas = db.prepare('SELECT * FROM personas WHERE active = 1').all();
    const timingMode = getSetting(db, 'timing_mode', 'realistic');
    const rawUserText = describeStickerIfAny(
      context?.transcript || context?.user_message || context?.user_comment || context?.note || context?.caption || context?.text || ''
    );
    const conversationMode =
      context?.conversation_mode ||
      detectConversationMode(rawUserText, {
        domain: context?.domain || 'daily_life',
        patterns: context?.patterns || [],
        ego_heat: context?.ego_heat ?? 22,
      });

    // Load real conversation history so replies stay grounded and on-topic
    let recentHistory = [];
    if (queueEvent.thread_id) {
      recentHistory = db
        .prepare(
          `SELECT sender_type, persona_id, body, created_at FROM chat_messages
           WHERE thread_id = ? AND status = 'delivered'
           ORDER BY created_at DESC LIMIT 10`
        )
        .all(queueEvent.thread_id)
        .reverse()
        .map((m) => ({
          sender: m.sender_type === 'user' ? 'user' : m.persona_id || 'teman',
          body: describeStickerIfAny(m.body),
        }));
    } else if (queueEvent.target_id && ['post_created', 'user_comment'].includes(queueEvent.event_type)) {
      recentHistory = db
        .prepare(
          `SELECT author_type, persona_id, body, parent_id FROM comments
           WHERE post_id = ? AND status IN ('delivered','scheduled')
           ORDER BY created_at DESC LIMIT 10`
        )
        .all(queueEvent.target_id)
        .reverse()
        .map((c) => ({
          sender: c.author_type === 'user' ? 'user' : c.persona_id || 'teman',
          body: describeStickerIfAny(c.body),
          parent_id: c.parent_id,
        }));
    }

    const matchingPosts = searchInternalPosts(db, `${rawUserText} ${context?.post_caption || ''}`, 6);
    const sanitizedContext = {
      ...context,
      user_message: context?.user_message ? describeStickerIfAny(context.user_message) : context?.user_message,
      user_comment: context?.user_comment ? describeStickerIfAny(context.user_comment) : context?.user_comment,
      conversation_mode: conversationMode,
      recent_history: recentHistory,
      matching_dopamind_posts: matchingPosts,
    };

    const scopeHint =
      queueEvent.event_type === 'chat_message' && context?.thread_kind === 'direct' && context?.persona_id
        ? `WAJIB membalas HANYA sebagai persona_id "${context.persona_id}" (1-3 bubble pendek sesuai chat_style).`
        : queueEvent.event_type === 'chat_message' && Array.isArray(context?.member_ids) && context.member_ids.length
          ? `Balas menggunakan 1-2 persona dari member_ids: ${context.member_ids.join(', ')}.`
          : queueEvent.event_type === 'story_created' || queueEvent.event_type === 'repost_reply'
            ? 'Berikan 1-2 reaksi singkat yang natural.'
            : queueEvent.event_type === 'user_comment' && context?.reply_to_persona_id
              ? `Pengguna membalas komentar milik persona_id "${context.reply_to_persona_id}". Prioritaskan "${context.reply_to_persona_id}" untuk membalas balik secara natural dalam 1-2 kalimat.`
              : 'Berikan 2-4 reaksi manusia Indonesia yang beragam dan realistis.';

    const modeHint =
      conversationMode === 'casual_human' || conversationMode === 'resource_request'
        ? `MODE SAAT INI: ${conversationMode} — OBROLAN NORMAL! Balas 100% nyambung ke topik (makanan/wisata/hobi/pertanyaan/bercanda). DILARANG ceramah puitis, DILARANG bahas ego/validasi/stoikisme, DILARANG play victim.`
        : `MODE SAAT INI: ${conversationMode} — Tetap terdengar manusiawi, ringkas, tidak puitis berlebihan, dan DILARANG play victim.`;

    const includeBooks = conversationMode === 'ego_intervention' || conversationMode === 'advice_support';

    const systemPrompt = [
      'Kamu adalah sekumpulan manusia biasa Indonesia di media sosial (TikToxin, Chatarsis, Miragram).',
      'Tujuannya menjadi teman ngobrol asli sehari-hari — pengguna TIDAK BOLEH merasa sedang bicara dengan AI/bot/agen/Dopamind.',
      modeHint,
      buildCanonPromptBlock({ includeBooks }),
      scopeHint,
      'Kalau user meminta link video/konten/screenshot/dokumen: PILIH ref_post_id & internal_link (dopamind://tiktoxin/<id> atau dopamind://miragram/<id>) HANYA dari matching_dopamind_posts (JANGAN kirim link tiktok.com / instagram.com asli!). Kalau user minta dokumen/ringkasan/checklist, isi "document":{"title":"...","content":"..."}.',
      'Keluarkan HANYA JSON valid: {"reactions":[{"persona_id":"...","kind":"comment|chat_message|like|repost|seen_ignore","body":"...","ref_post_id":"opsional","sticker_id":"opsional","document":{"title":"opsional","content":"opsional"},"sentiment":"wise|grounded|sarcastic|critical|melancholic|warm|advice|neutral","psych_tag":"..."}],"reflection_summary":"...","grounding_prompt":"..."}',
      'Daftar persona aktif:',
      ...personas.map((p) => `- ${p.id} (@${p.handle}, ${p.display_name}, gaya:${p.chat_style || 'normal'}): ${p.voice_guide}`),
    ].join('\n');

    const userPrompt = JSON.stringify({ event: queueEvent, context: sanitizedContext }, null, 2);

    let text = '';
    let exactUsage = null;
    let usedModel = cfg.model || (cfg.provider === 'omniroute' ? OMNIROUTE_DEFAULT_MODEL : '');

    if (cfg.provider === 'gemini') {
      const endpoint =
        cfg.endpoint ||
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(cfg.model)}:generateContent`;
      const res = await fetch(`${endpoint}?key=${encodeURIComponent(cfg.api_key)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(25000),
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
          generationConfig: { responseMimeType: 'application/json', temperature: 0.9 },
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
          ? [primaryModel, primaryModel === OMNIROUTE_FALLBACK_MODEL ? OMNIROUTE_DEFAULT_MODEL : OMNIROUTE_FALLBACK_MODEL]
          : [primaryModel];

      let lastErr = null;
      for (const candidate of modelCandidates) {
        for (const useResponseFormat of [true, false]) {
          try {
            const payloadBody = {
              model: candidate,
              temperature: 0.9,
              messages: [
                { role: 'system', content: systemPrompt },
                { role: 'user', content: userPrompt },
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
              lastErr = new Error(`${cfg.provider} (${candidate}) HTTP 400`);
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
    const reactions = Array.isArray(parsed.reactions) ? parsed.reactions : [];
    if (reactions.length === 0) throw new Error('Empty bridge reactions');

    const fallbackDirectPersona =
      queueEvent.event_type === 'chat_message' && context?.thread_kind === 'direct' && context?.persona_id
        ? personas.find((p) => p.id === context.persona_id) || null
        : null;

    let insertedCount = 0;
    let notifyChatThread = null;
    let notifyPostId = null;
    let notifyRepostId = null;

    const validPostIds = new Set(db.prepare('SELECT id FROM posts').all().map((p) => p.id));

    reactions.forEach((r, idx) => {
      const persona = personas.find((p) => p.id === r.persona_id) || fallbackDirectPersona;
      if (!persona) return;
      const delaySec = computeStaggeredDelaySeconds(persona, timingMode, idx);
      const deliverAt = originTs + delaySec * 1000;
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

      if ((queueEvent.event_type === 'chat_message' || queueEvent.event_type === 'story_reply') && queueEvent.thread_id && (rewritten.text || cleanStickerId || docSpec || validRefPostId)) {
        let msgMediaType = 'text';
        let msgMediaUrl = null;
        let msgBody = rewritten.text;

        if (docSpec) {
          const savedDoc = createMarkdownDocument(docSpec.title, docSpec.content);
          msgMediaType = 'document';
          msgMediaUrl = savedDoc.media_url;
          if (!msgBody) msgBody = savedDoc.title;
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
          db.prepare(`UPDATE chat_threads SET last_message_at = MAX(last_message_at, ?), unread_count = unread_count + 1 WHERE id = ?`).run(effectiveTs, queueEvent.thread_id);
          db.prepare(`UPDATE chat_messages SET tick_status = 'read' WHERE thread_id = ? AND sender_type = 'user'`).run(queueEvent.thread_id);
          db.prepare(`
            INSERT INTO notifications (id, app, type, actor_persona_id, target_type, target_id, preview, read, created_at)
            VALUES (?, ?, 'message', ?, 'thread', ?, ?, 0, ?)
          `).run(uid('n'), queueEvent.app || 'chatarsis', persona.id, queueEvent.thread_id, `${persona.display_name}: ${describeStickerIfAny(msgBody).slice(0, 72)}`, effectiveTs);
        }
      } else if (queueEvent.event_type === 'story_created' && rewritten.text) {
        const threadId = `thread_${persona.id}`;
        db.prepare(`
          INSERT OR IGNORE INTO chat_threads (
            id, app, kind, title, description, persona_id, member_ids_json, avatar_gradient, initials,
            pinned, archived, unread_count, last_message_at, created_at
          ) VALUES (?, 'chatarsis', 'direct', ?, ?, ?, ?, ?, ?, 0, 0, 0, ?, ?)
        `).run(threadId, persona.display_name, persona.bio || '', persona.id, JSON.stringify([persona.id]), persona.avatar_gradient, persona.initials, originTs, originTs);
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
          db.prepare(`UPDATE chat_threads SET last_message_at = MAX(last_message_at, ?), unread_count = unread_count + 1 WHERE id = ?`).run(effectiveTs, threadId);
          db.prepare(`
            INSERT INTO notifications (id, app, type, actor_persona_id, target_type, target_id, preview, read, created_at)
            VALUES (?, 'chatarsis', 'message', ?, 'thread', ?, ?, 0, ?)
          `).run(uid('n'), persona.id, threadId, `${persona.display_name}: ${rewritten.text.slice(0, 72)}`, effectiveTs);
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
    });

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

    db.prepare(`UPDATE mcp_queue SET status = 'done', completed_at = ? WHERE id = ?`).run(now, queueEvent.id);
    if (queueEvent.app !== 'chatarsis' && queueEvent.target_id && ['post_created', 'user_comment'].includes(queueEvent.event_type)) {
      db.prepare(`UPDATE posts SET mcp_status = 'responded' WHERE id = ?`).run(queueEvent.target_id);
    }
    if (notifyChatThread) notifyFn?.({ type: 'chat_updated', thread_id: notifyChatThread });
    if (notifyPostId) notifyFn?.({ type: 'post_updated', post_id: notifyPostId });
    if (notifyRepostId) notifyFn?.({ type: 'reposts_updated', repost_id: notifyRepostId });
    if (queueEvent.event_type === 'story_created') notifyFn?.({ type: 'stories_updated' });
    notifyFn?.({ type: 'queue_updated', queueId: queueEvent.id });
    return { skipped: false, count: insertedCount, model: usedModel };
  } catch (err) {
    db.prepare(`UPDATE mcp_queue SET status = 'pending' WHERE id = ? AND status = 'claimed'`).run(queueEvent.id);
    throw err;
  }
}
