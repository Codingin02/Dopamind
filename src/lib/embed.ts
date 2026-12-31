export interface SocialEmbedInfo {
  provider: 'tiktok' | 'instagram';
  id: string;
  embedUrl: string;
  embedV2Url?: string;
  originalUrl: string;
}

/**
 * Parses official public TikTok or Instagram post/reel URLs into official embed iframe URLs.
 * Keeps creator attribution, watermark, and original audio intact without downloading third-party media.
 */
export function parseSocialEmbed(rawUrl?: string | null): SocialEmbedInfo | null {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!/^https?:\/\//i.test(trimmed)) return null;
  let u: URL;
  try {
    u = new URL(trimmed);
  } catch {
    return null;
  }
  const host = u.hostname.replace(/^www\./i, '').replace(/^m\./i, '').toLowerCase();

  if (host === 'tiktok.com') {
    const m =
      u.pathname.match(/\/video\/(\d+)/) ||
      u.pathname.match(/\/player\/v1\/(\d+)/) ||
      u.pathname.match(/\/embed\/v2\/(\d+)/);
    if (m?.[1]) {
      const id = m[1];
      return {
        provider: 'tiktok',
        id,
        embedUrl: `https://www.tiktok.com/player/v1/${id}?embed_from=oembed&music_info=1&description=1&rel=0`,
        embedV2Url: `https://www.tiktok.com/embed/v2/${id}`,
        originalUrl: trimmed,
      };
    }
  }

  if (host === 'instagram.com') {
    const m = u.pathname.match(/^\/(reel|reels|p|tv)\/([A-Za-z0-9_-]+)/);
    if (m?.[2]) {
      const kind = m[1] === 'p' ? 'p' : 'reel';
      const code = m[2];
      return {
        provider: 'instagram',
        id: code,
        embedUrl: `https://www.instagram.com/${kind}/${code}/embed/`,
        originalUrl: `https://www.instagram.com/${kind}/${code}/`,
      };
    }
  }

  return null;
}

export function isSocialEmbedUrl(rawUrl?: string | null): boolean {
  return parseSocialEmbed(rawUrl) !== null;
}
