import fs from 'node:fs';
import path from 'node:path';
import { UPLOADS_DIR, uid } from '../db/db.mjs';

export const STICKER_LABELS = {
  // Official TikTok channel animated WebP stickers
  tt_thanks: 'Makasih (TikTok)',
  tt_cool: 'Keren Abis (TikTok)',
  tt_vibe: 'Nyanyi Vibe (TikTok)',
  tt_gg: 'GG Gaming (TikTok)',
  tt_seen: 'As Seen On TikTok',
  tt_dance: 'Joget TikTok',
  tt_ty: 'Thank You (TikTok)',
  tt_slay: 'Slay (TikTok)',
  // Funny reaction animated WebP stickers
  fn_laugh: 'Ngakak',
  fn_notfunny: 'Gak Lucu',
  fn_facepalm: 'Tepok Jidat',
  fn_wow: 'Wow Kaget',
  fn_seriously: 'Seriusan?!',
  fn_happy: 'Joget Seneng',
  fn_noway: 'Masa Sih?!',
  // Cat meme animated WebP stickers
  cat_shock: 'Kucing Kaget',
  cat_syok: 'Kucing Syok',
  cat_happy: 'Kucing Happy',
  cat_vibe: 'Kucing Vibing',
  cat_run: 'Kucing Kabur',
  cat_chill: 'Kucing Santuy',
};

export const VALID_STICKER_IDS = new Set(Object.keys(STICKER_LABELS));

export function describeStickerIfAny(text = '') {
  const s = String(text || '').trim();
  const m = s.match(/^stk:([a-z0-9_-]+)$/i);
  if (!m) return s;
  const label = STICKER_LABELS[m[1]] || m[1];
  return `[Mengirim stiker animasi: ${label}]`;
}

function safeJsonArr(raw) {
  try {
    const v = JSON.parse(raw || '[]');
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

const STOP_WORDS = new Set([
  'yang', 'dan', 'atau', 'tapi', 'kalau', 'kalo', 'buat', 'bisa', 'udah', 'sudah',
  'lagi', 'banget', 'sama', 'dari', 'pada', 'saya', 'aku', 'gue', 'gua', 'kamu',
  'ini', 'itu', 'aja', 'kok', 'sih', 'gak', 'nggak', 'tidak', 'jadi', 'mau', 'apa',
  'kenapa', 'gimana', 'cuma', 'padahal', 'dong', 'nih', 'tuh', 'kan', 'yah', 'bro',
  'tolong', 'cari', 'cariin', 'link', 'video', 'konten', 'kasih', 'liat', 'lihat',
  'minta', 'dokumen', 'file', 'screenshot', 'yang', 'ada', 'nya',
]);

export function searchInternalPosts(db, queryText = '', limit = 6) {
  const tokens = String(queryText || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w));

  const rows = db
    .prepare(
      `SELECT id, app, title, caption, hashtags_json, domain, media_urls_json, views_count, likes_count, created_at
       FROM posts ORDER BY created_at DESC LIMIT 80`
    )
    .all();

  const scored = rows.map((p) => {
    const tags = safeJsonArr(p.hashtags_json).join(' ');
    const hay = `${p.title || ''} ${p.caption || ''} ${tags} ${p.domain || ''}`.toLowerCase();
    let score = 0;
    for (const tok of tokens) {
      if (hay.includes(tok)) score += (p.title || '').toLowerCase().includes(tok) ? 3 : 2;
    }
    if (p.media_urls_json && /tiktok\.com|instagram\.com/i.test(p.media_urls_json)) score += 0.25;
    return { p, score };
  });

  const matched = scored
    .filter((x) => x.score >= 2)
    .sort((a, b) => b.score - a.score || b.p.likes_count - a.p.likes_count)
    .slice(0, limit)
    .map((x) => x.p);

  const finalList = matched.length > 0 ? matched : rows.slice(0, Math.min(3, limit));
  return finalList.map((p) => ({
    id: p.id,
    app: p.app,
    title: p.title || p.caption.slice(0, 60),
    caption: String(p.caption || '').slice(0, 140),
    domain: p.domain,
    internal_link: `dopamind://${p.app}/${p.id}`,
  }));
}

export function rewriteExternalSocialLinks(db, text, fallbackPosts = []) {
  let out = String(text || '');
  let matchedPostId = null;
  const urlRe = /https?:\/\/(?:www\.|m\.)?(?:tiktok\.com|instagram\.com)\/[^\s)>\]]+/gi;
  const foundUrls = out.match(urlRe);
  if (!foundUrls || foundUrls.length === 0) return { text: out, matchedPostId };

  const allPosts = db.prepare('SELECT id, app, media_urls_json FROM posts').all();
  for (const rawUrl of foundUrls) {
    const idMatch = rawUrl.match(/\/(?:video|reel|p)\/([A-Za-z0-9_-]{6,})/);
    const extId = idMatch?.[1] || '';
    const found = extId
      ? allPosts.find((p) => String(p.media_urls_json || '').includes(extId))
      : null;
    if (found) {
      out = out.replace(rawUrl, `dopamind://${found.app}/${found.id}`);
      if (!matchedPostId) matchedPostId = found.id;
    } else if (fallbackPosts[0]) {
      out = out.replace(rawUrl, fallbackPosts[0].internal_link);
      if (!matchedPostId) matchedPostId = fallbackPosts[0].id;
    }
  }
  return { text: out, matchedPostId };
}

export function createMarkdownDocument(title, content) {
  const cleanTitle = String(title || 'Catatan Dopamind').trim().slice(0, 80);
  const slug = cleanTitle
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40) || 'catatan';
  const filename = `${slug}_${uid('doc')}.md`;
  const fullPath = path.join(UPLOADS_DIR, filename);
  const body = `# ${cleanTitle}\n\n${String(content || '').trim()}\n`;
  fs.writeFileSync(fullPath, body, 'utf8');
  return {
    title: cleanTitle,
    filename,
    media_url: `/media/${filename}`,
    media_type: 'document',
  };
}

/**
 * Cross-app memory snapshot for a persona so Chatarsis, Miragram, and TikToxin
 * feel like ONE continuous friend who remembers previous chats & comments across apps,
 * while keeping actual DM threads & stories strictly separate per app.
 */
export function getCrossAppMemory(db, personaId, currentThreadId = null) {
  if (!personaId) return { cross_app_chats: [], recent_post_comments: [] };
  const threadIds = [
    { app: 'chatarsis', id: `thread_${personaId}` },
    { app: 'miragram', id: `ig_thread_${personaId}` },
    { app: 'tiktoxin', id: `tt_thread_${personaId}` },
  ].filter((t) => t.id !== currentThreadId);

  const cross_app_chats = [];
  for (const t of threadIds) {
    const msgs = db
      .prepare(
        `SELECT sender_type, body, created_at FROM chat_messages
         WHERE thread_id = ? AND status = 'delivered' AND sender_type IN ('user', 'persona')
         ORDER BY created_at DESC LIMIT 3`
      )
      .all(t.id)
      .reverse();
    for (const m of msgs) {
      cross_app_chats.push({
        app: t.app,
        sender: m.sender_type === 'user' ? 'user' : personaId,
        body: describeStickerIfAny(m.body).slice(0, 140),
        created_at: m.created_at,
      });
    }
  }
  cross_app_chats.sort((a, b) => a.created_at - b.created_at);

  const recent_post_comments = db
    .prepare(
      `SELECT p.app, p.title, c.body, c.created_at
       FROM comments c JOIN posts p ON p.id = c.post_id
       WHERE c.persona_id = ? AND c.status = 'delivered'
       ORDER BY c.created_at DESC LIMIT 3`
    )
    .all(personaId)
    .map((r) => ({
      app: r.app,
      post_title: String(r.title || '').slice(0, 60),
      body: describeStickerIfAny(r.body).slice(0, 120),
    }));

  return {
    cross_app_chats: cross_app_chats.slice(-6),
    recent_post_comments,
  };
}
