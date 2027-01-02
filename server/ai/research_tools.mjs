// Zero-login live research & music lookup engine for Dopamind agents.
// Sources verified live: OpenAlex, CrossRef, World Bank, Google News ID RSS, Wikipedia ID, Apple iTunes Search.

const RESEARCH_TIMEOUT_MS = 4500;
const _cache = new Map();
const CACHE_TTL_MS = 15 * 60_000;

function getCached(key) {
  const hit = _cache.get(key);
  if (!hit) return null;
  if (Date.now() - hit.ts > CACHE_TTL_MS) {
    _cache.delete(key);
    return null;
  }
  return hit.val;
}

function setCached(key, val) {
  if (_cache.size > 120) {
    const oldest = _cache.keys().next().value;
    if (oldest) _cache.delete(oldest);
  }
  _cache.set(key, { ts: Date.now(), val });
  return val;
}

const STOP_WORDS = new Set([
  'yang', 'dan', 'atau', 'tapi', 'kalau', 'kalo', 'buat', 'bisa', 'udah', 'sudah',
  'lagi', 'banget', 'sama', 'dari', 'pada', 'saya', 'aku', 'gue', 'gua', 'kamu',
  'ini', 'itu', 'aja', 'kok', 'sih', 'gak', 'nggak', 'tidak', 'jadi', 'mau', 'apa',
  'kenapa', 'gimana', 'cuma', 'padahal', 'dong', 'nih', 'tuh', 'kan', 'yah', 'bro',
  'tolong', 'cari', 'cariin', 'link', 'bukti', 'dokumen', 'file', 'info', 'berita',
  'kasih', 'minta', 'liat', 'lihat', 'soal', 'tentang', 'data', 'cek', 'dong', 'ya',
  'jurnal', 'artikel', 'web', 'website', 'referensi', 'sumber', 'tolongin', 'rekomen',
  'rekomendasi', 'musik', 'lagu', 'spotify',
]);

export function cleanResearchQuery(raw = '') {
  const cleaned = String(raw || '')
    .toLowerCase()
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !STOP_WORDS.has(w))
    .slice(0, 7)
    .join(' ')
    .trim();
  return cleaned || String(raw || '').trim().slice(0, 60);
}

function reconstructAbstract(invIndex) {
  if (!invIndex || typeof invIndex !== 'object') return '';
  const words = [];
  for (const [word, positions] of Object.entries(invIndex)) {
    if (!Array.isArray(positions)) continue;
    for (const pos of positions) {
      if (Number.isInteger(pos) && pos >= 0 && pos < 120) words[pos] = word;
    }
  }
  return words.filter(Boolean).join(' ').slice(0, 260);
}

function decodeXmlEntities(str = '') {
  return String(str || '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .trim();
}

export function detectResearchIntent(text = '') {
  const s = String(text || '').toLowerCase();
  const wantsResearch =
    /\b(jurnal|paper|riset|penelitian|bukti|data|statistik|referensi|sumber|artikel|berita|website|inflasi|pdb|gdp|suku bunga|ihsg|studi|dokumen|laporan|fact\s*check|cek\s+fakta|kenaikan|penurunan|tren|fakta|ekonomi|makro)\b/i.test(s);
  const wantsMusic =
    /\b(lagu|musik|song|track|playlist|spotify|dengerin|dengar|rekomen(?:dasi)?\s+(?:lagu|musik)|saran\s+(?:lagu|musik)|ost|soundtrack)\b/i.test(s);
  return { wantsResearch, wantsMusic };
}

export async function searchAcademicJournals(query, limit = 3) {
  const q = cleanResearchQuery(query);
  if (!q) return [];
  const ck = `oa:${q}:${limit}`;
  const cached = getCached(ck);
  if (cached) return cached;

  try {
    const url = `https://api.openalex.org/works?search=${encodeURIComponent(q)}&per-page=${limit}&sort=cited_by_count:desc`;
    const res = await fetch(url, {
      headers: { 'User-Agent': 'DopamindLocal/1.0 (personal-study-app)' },
      signal: AbortSignal.timeout(RESEARCH_TIMEOUT_MS),
    });
    if (res.ok) {
      const data = await res.json();
      const items = (data?.results || []).slice(0, limit).map((w) => {
        const authors = (w.authorships || []).slice(0, 3).map((a) => a?.author?.display_name).filter(Boolean).join(', ');
        const doi = w.doi || (w.id ? w.id : '');
        const landing = w.primary_location?.landing_page_url || doi || '';
        return {
          title: String(w.title || 'Tanpa judul').trim(),
          authors: authors || 'Penulis tidak tercatat',
          year: w.publication_year || null,
          venue: w.primary_location?.source?.display_name || 'OpenAlex',
          cited_by: Number(w.cited_by_count || 0),
          doi: w.doi || null,
          url: landing,
          snippet: reconstructAbstract(w.abstract_inverted_index),
          source: 'OpenAlex',
        };
      });
      if (items.length > 0) return setCached(ck, items);
    }
  } catch {
    // fallback to CrossRef below
  }

  try {
    const url = `https://api.crossref.org/works?query=${encodeURIComponent(q)}&rows=${limit}&select=title,DOI,issued,author,container-title,is-referenced-by-count`;
    const res = await fetch(url, {
      headers: { 'User-Agent': 'DopamindLocal/1.0 (personal-study-app)' },
      signal: AbortSignal.timeout(RESEARCH_TIMEOUT_MS),
    });
    if (!res.ok) return [];
    const data = await res.json();
    const items = (data?.message?.items || []).slice(0, limit).map((w) => {
      const authors = (w.author || []).slice(0, 3).map((a) => [a.given, a.family].filter(Boolean).join(' ')).filter(Boolean).join(', ');
      const year = w.issued?.['date-parts']?.[0]?.[0] || null;
      const doiUrl = w.DOI ? `https://doi.org/${w.DOI}` : '';
      return {
        title: Array.isArray(w.title) ? w.title[0] || 'Tanpa judul' : String(w.title || 'Tanpa judul'),
        authors: authors || 'Penulis tidak tercatat',
        year,
        venue: Array.isArray(w['container-title']) ? w['container-title'][0] || 'CrossRef' : 'CrossRef',
        cited_by: Number(w['is-referenced-by-count'] || 0),
        doi: w.DOI ? `https://doi.org/${w.DOI}` : null,
        url: doiUrl,
        snippet: '',
        source: 'CrossRef',
      };
    });
    return setCached(ck, items);
  } catch {
    return [];
  }
}

async function fetchWorldBankSeries(indicator, label, unit) {
  const url = `https://api.worldbank.org/v2/country/IDN/indicator/${indicator}?format=json&per_page=10`;
  const res = await fetch(url, { signal: AbortSignal.timeout(RESEARCH_TIMEOUT_MS) });
  if (!res.ok) return null;
  const data = await res.json();
  const rows = Array.isArray(data?.[1]) ? data[1] : [];
  const points = rows
    .filter((r) => r && r.value !== null && r.value !== undefined)
    .slice(0, 6)
    .map((r) => ({ year: String(r.date), value: Number(Number(r.value).toFixed(2)) }))
    .sort((a, b) => Number(a.year) - Number(b.year));
  if (points.length === 0) return null;
  return {
    indicator,
    label,
    unit,
    country: 'Indonesia (IDN)',
    last_updated: data?.[0]?.lastupdated || null,
    url: `https://data.worldbank.org/indicator/${indicator}?locations=ID`,
    points,
  };
}

export async function fetchWorldBankMacro(query = '') {
  const s = String(query || '').toLowerCase();
  const wantsInflation = /\b(inflasi|inflation|cpi|harga|biaya hidup|sembako|daya beli|kenaikan harga|suku bunga|ekonomi|makro)\b/i.test(s);
  const wantsGdp = /\b(pdb|gdp|pertumbuhan ekonomi|ekonomi|resesi|makro)\b/i.test(s);
  if (!wantsInflation && !wantsGdp) return [];

  const ck = `wb:${wantsInflation ? 1 : 0}:${wantsGdp ? 1 : 0}`;
  const cached = getCached(ck);
  if (cached) return cached;

  const jobs = [];
  if (wantsInflation) jobs.push(fetchWorldBankSeries('FP.CPI.TOTL.ZG', 'Inflasi Konsumen Tahunan (CPI)', '%'));
  if (wantsGdp) jobs.push(fetchWorldBankSeries('NY.GDP.MKTP.KD.ZG', 'Pertumbuhan PDB Riil (GDP)', '%'));
  const settled = await Promise.allSettled(jobs);
  const out = settled
    .filter((r) => r.status === 'fulfilled' && r.value)
    .map((r) => r.value);
  return setCached(ck, out);
}

export async function searchNewsAndWeb(query, limit = 4) {
  const q = cleanResearchQuery(query);
  if (!q) return [];
  const ck = `news:${q}:${limit}`;
  const cached = getCached(ck);
  if (cached) return cached;

  const newsJob = (async () => {
    try {
      const url = `https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=id&gl=ID&ceid=ID:id`;
      const res = await fetch(url, { signal: AbortSignal.timeout(RESEARCH_TIMEOUT_MS) });
      if (!res.ok) return [];
      const xml = await res.text();
      const blocks = xml.match(/<item>[\s\S]*?<\/item>/g) || [];
      return blocks.slice(0, Math.max(1, limit)).map((b) => {
        const title = decodeXmlEntities((b.match(/<title>([\s\S]*?)<\/title>/) || [])[1] || '');
        const link = decodeXmlEntities((b.match(/<link>([\s\S]*?)<\/link>/) || [])[1] || '');
        const pubDate = decodeXmlEntities((b.match(/<pubDate>([\s\S]*?)<\/pubDate>/) || [])[1] || '');
        const src = decodeXmlEntities((b.match(/<source[^>]*>([\s\S]*?)<\/source>/) || [])[1] || 'Google News');
        return { title, url: link, publisher: src, published_at: pubDate, source: 'Google News ID' };
      }).filter((x) => x.title && x.url);
    } catch {
      return [];
    }
  })();

  const wikiJob = (async () => {
    try {
      const url = `https://id.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(q)}&srlimit=2&format=json&utf8=1`;
      const res = await fetch(url, {
        headers: { 'User-Agent': 'DopamindLocal/1.0 (personal-study-app)' },
        signal: AbortSignal.timeout(RESEARCH_TIMEOUT_MS),
      });
      if (!res.ok) return [];
      const data = await res.json();
      return (data?.query?.search || []).slice(0, 2).map((w) => ({
        title: String(w.title || '').trim(),
        url: `https://id.wikipedia.org/wiki/${encodeURIComponent(String(w.title || '').replace(/\s+/g, '_'))}`,
        publisher: 'Wikipedia ID',
        snippet: String(w.snippet || '').replace(/<[^>]+>/g, '').trim(),
        source: 'Wikipedia ID',
      })).filter((x) => x.title);
    } catch {
      return [];
    }
  })();

  const [nRes, wRes] = await Promise.allSettled([newsJob, wikiJob]);
  const news = nRes.status === 'fulfilled' ? nRes.value : [];
  const wiki = wRes.status === 'fulfilled' ? wRes.value : [];
  const combined = [...news.slice(0, limit), ...wiki].slice(0, limit + 2);
  return setCached(ck, combined);
}

export async function searchMusicNoLogin(query, limit = 4) {
  const q = cleanResearchQuery(query);
  if (!q) return [];
  const ck = `music:${q}:${limit}`;
  const cached = getCached(ck);
  if (cached) return cached;

  try {
    const url = `https://itunes.apple.com/search?term=${encodeURIComponent(q)}&media=music&entity=song&limit=${Math.min(10, limit)}&country=ID`;
    const res = await fetch(url, { signal: AbortSignal.timeout(RESEARCH_TIMEOUT_MS) });
    if (!res.ok) return [];
    const data = await res.json();
    const tracks = (data?.results || [])
      .filter((t) => t && t.trackName && t.artistName)
      .slice(0, limit)
      .map((t) => {
        const spotifyQuery = `${t.trackName} ${t.artistName}`.trim();
        return {
          title: String(t.trackName),
          artist: String(t.artistName),
          album: String(t.collectionName || ''),
          artwork: String(t.artworkUrl100 || '').replace('100x100bb', '300x300bb'),
          preview_url: String(t.previewUrl || ''),
          itunes_url: String(t.trackViewUrl || ''),
          spotify_url: `https://open.spotify.com/search/${encodeURIComponent(spotifyQuery)}`,
          duration_ms: Number(t.trackTimeMillis || 0),
        };
      });
    return setCached(ck, tracks);
  } catch {
    return [];
  }
}

export async function gatherLiveResearch(query = '') {
  const q = String(query || '').trim();
  const intent = detectResearchIntent(q);
  if (!q) {
    return { query: q, intent, journals: [], macro_data: [], news_and_web: [], music_tracks: [] };
  }

  const [jRes, mRes, wRes, sRes] = await Promise.allSettled([
    searchAcademicJournals(q, 3),
    fetchWorldBankMacro(q),
    searchNewsAndWeb(q, 4),
    intent.wantsMusic ? searchMusicNoLogin(q, 4) : Promise.resolve([]),
  ]);

  return {
    query: cleanResearchQuery(q),
    intent,
    journals: jRes.status === 'fulfilled' ? jRes.value : [],
    macro_data: mRes.status === 'fulfilled' ? mRes.value : [],
    news_and_web: wRes.status === 'fulfilled' ? wRes.value : [],
    music_tracks: sRes.status === 'fulfilled' ? sRes.value : [],
  };
}
