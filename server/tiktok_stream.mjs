import { Readable } from 'node:stream';

const CACHE_TTL_MS = 30 * 60_000;
const RESOLVE_MIN_GAP_MS = 1100;
const RESOLVE_TIMEOUT_MS = 10_000;
const STREAM_TIMEOUT_MS = 20_000;
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const streamCache = new Map();
const inFlight = new Map();
let nextResolveAt = 0;
let rateGate = Promise.resolve();

export function isValidTikTokId(id) {
  return /^\d{10,25}$/.test(String(id || '').trim());
}

export function isSafePublicHttpsUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  let u;
  try {
    u = new URL(rawUrl.trim());
  } catch {
    return false;
  }
  if (u.protocol !== 'https:') return false;
  const host = u.hostname.toLowerCase();
  if (!host || host === 'localhost' || host === '::1' || host === '[::1]') return false;
  if (/^(127\.|10\.|192\.168\.|169\.254\.|0\.)/.test(host)) return false;
  const m172 = host.match(/^172\.(\d+)\./);
  if (m172 && Number(m172[1]) >= 16 && Number(m172[1]) <= 31) return false;
  if (host.endsWith('.local') || host.endsWith('.internal')) return false;
  return true;
}

export function buildCanonicalTikTokUrl(videoId, rawUrl) {
  const id = String(videoId || '').trim();
  if (rawUrl && typeof rawUrl === 'string') {
    try {
      const u = new URL(rawUrl.trim());
      const host = u.hostname.replace(/^www\./i, '').replace(/^m\./i, '').toLowerCase();
      if (u.protocol === 'https:' && host === 'tiktok.com' && u.pathname.includes(id)) {
        return `https://www.tiktok.com${u.pathname}`;
      }
    } catch {}
  }
  return `https://www.tiktok.com/@tiktok/video/${id}`;
}

function waitForRateSlot() {
  const prev = rateGate;
  let release;
  rateGate = new Promise((r) => {
    release = r;
  });
  return prev.then(async () => {
    const waitMs = Math.max(0, nextResolveAt - Date.now());
    if (waitMs > 0) await new Promise((r) => setTimeout(r, waitMs));
    nextResolveAt = Date.now() + RESOLVE_MIN_GAP_MS;
    return release;
  });
}

export async function resolveTikTokStream(videoId, rawUrl, { forceRefresh = false } = {}) {
  const id = String(videoId || '').trim();
  if (!isValidTikTokId(id)) {
    throw new Error('ID video TikTok tidak valid');
  }
  const now = Date.now();
  if (!forceRefresh) {
    const cached = streamCache.get(id);
    if (cached && cached.expiresAt > now) return cached;
  }
  const inflightKey = `${id}:${forceRefresh ? 'fresh' : 'cached'}`;
  if (inFlight.has(inflightKey)) return inFlight.get(inflightKey);

  const task = (async () => {
    const release = await waitForRateSlot();
    try {
      // Check cache again in case an earlier queued request resolved it
      if (!forceRefresh) {
        const cached = streamCache.get(id);
        if (cached && cached.expiresAt > Date.now()) return cached;
      }
      const canonicalUrl = buildCanonicalTikTokUrl(id, rawUrl);
      const apiUrl = `https://www.tikwm.com/api/?url=${encodeURIComponent(canonicalUrl)}`;
      const res = await fetch(apiUrl, {
        headers: {
          'User-Agent': UA,
          Accept: 'application/json',
        },
        signal: AbortSignal.timeout(RESOLVE_TIMEOUT_MS),
      });
      if (!res.ok) {
        throw new Error(`Resolver TikTok merespons HTTP ${res.status}`);
      }
      const json = await res.json().catch(() => null);
      if (!json || json.code !== 0 || !json.data) {
        throw new Error(json?.msg || 'Video TikTok tidak dapat dimuat');
      }
      const d = json.data;
      const wmValid = Number(d.wm_size) > 0 && isSafePublicHttpsUrl(d.wmplay) ? d.wmplay : null;
      const playValid = isSafePublicHttpsUrl(d.play) ? d.play : null;
      const primaryUrl = wmValid || playValid;
      const fallbackUrl = wmValid && playValid && playValid !== wmValid ? playValid : null;
      if (!primaryUrl) {
        throw new Error('Stream MP4 TikTok tidak tersedia');
      }
      const entry = {
        primaryUrl,
        fallbackUrl,
        cover: isSafePublicHttpsUrl(d.cover) ? d.cover : null,
        duration: Number(d.duration) || 0,
        title: String(d.title || ''),
        expiresAt: Date.now() + CACHE_TTL_MS,
      };
      streamCache.set(id, entry);
      return entry;
    } finally {
      release();
      inFlight.delete(inflightKey);
    }
  })();

  inFlight.set(inflightKey, task);
  return task;
}

async function fetchUpstreamRange(url, rangeHeader, signal) {
  const headers = {
    'User-Agent': UA,
    Referer: 'https://www.tiktok.com/',
    Accept: '*/*',
  };
  if (rangeHeader) headers.Range = rangeHeader;
  const combinedSignal = signal
    ? AbortSignal.any([signal, AbortSignal.timeout(STREAM_TIMEOUT_MS)])
    : AbortSignal.timeout(STREAM_TIMEOUT_MS);
  return fetch(url, { method: 'GET', headers, redirect: 'follow', signal: combinedSignal });
}

export async function streamTikTokVideo(req, res, { videoId, rawUrl }) {
  const id = String(videoId || '').trim();
  if (!isValidTikTokId(id)) {
    return res.status(400).json({ error: 'ID video TikTok tidak valid.' });
  }

  const ac = new AbortController();
  const onClose = () => {
    if (!res.writableEnded) ac.abort();
  };
  req.on('close', onClose);

  try {
    let entry = await resolveTikTokStream(id, rawUrl);
    const rangeHeader = req.headers.range;
    const candidates = [entry.primaryUrl, entry.fallbackUrl].filter(Boolean);
    let upstream = null;

    for (const url of candidates) {
      if (ac.signal.aborted) return;
      try {
        const r = await fetchUpstreamRange(url, rangeHeader, ac.signal);
        if (r.ok || r.status === 206) {
          upstream = r;
          break;
        }
        r.body?.cancel?.().catch(() => {});
      } catch {
        // try next candidate
      }
    }

    // Retry once with a fresh resolve if cached signed CDN URL expired
    if (!upstream && !ac.signal.aborted) {
      entry = await resolveTikTokStream(id, rawUrl, { forceRefresh: true });
      const freshCandidates = [entry.primaryUrl, entry.fallbackUrl].filter(Boolean);
      for (const url of freshCandidates) {
        if (ac.signal.aborted) return;
        try {
          const r = await fetchUpstreamRange(url, rangeHeader, ac.signal);
          if (r.ok || r.status === 206) {
            upstream = r;
            break;
          }
          r.body?.cancel?.().catch(() => {});
        } catch {
          // try next candidate
        }
      }
    }

    if (ac.signal.aborted) return;
    if (!upstream || !upstream.body) {
      return res.status(502).json({ error: 'Gagal menarik stream video TikTok saat ini.' });
    }

    res.status(upstream.status);
    res.setHeader('Content-Type', upstream.headers.get('content-type') || 'video/mp4');
    res.setHeader('Accept-Ranges', upstream.headers.get('accept-ranges') || 'bytes');
    res.setHeader('Cache-Control', 'private, max-age=1800');
    const cl = upstream.headers.get('content-length');
    if (cl) res.setHeader('Content-Length', cl);
    const cr = upstream.headers.get('content-range');
    if (cr) res.setHeader('Content-Range', cr);

    const nodeStream = Readable.fromWeb(upstream.body);
    nodeStream.on('error', () => {
      if (!res.headersSent) res.status(502).end();
      else res.destroy();
    });
    nodeStream.pipe(res);
  } catch (err) {
    if (ac.signal.aborted || res.writableEnded) return;
    if (!res.headersSent) {
      res.status(502).json({ error: err?.message || 'Video TikTok tidak dapat diputar.' });
    } else {
      res.destroy();
    }
  } finally {
    req.off('close', onClose);
  }
}
