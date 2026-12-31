import React from 'react';
import { ExternalLink, Play } from 'lucide-react';
import type { SocialEmbedInfo } from '../lib/embed';

interface EmbedPlayerProps {
  embed: SocialEmbedInfo;
  className?: string;
  compact?: boolean;
}

/**
 * Official sandboxed iframe embed player for public TikTok & Instagram Reels/Posts.
 * Preserves original watermark, music, and creator attribution without ripping media.
 */
export const EmbedPlayer: React.FC<EmbedPlayerProps> = ({ embed, className = '', compact = false }) => {
  if (compact) {
    return (
      <div
        className={`flex h-full w-full flex-col items-center justify-center gap-2 p-3 text-center text-white ${
          embed.provider === 'tiktok'
            ? 'bg-gradient-to-br from-[#0f172a] via-zinc-950 to-[#2e101d]'
            : 'bg-gradient-to-br from-[#1e1b4b] via-zinc-950 to-[#4c1d45]'
        } ${className}`}
      >
        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-white/15 backdrop-blur">
          <Play className="h-5 w-5 fill-white text-white" />
        </div>
        <span className="text-[10px] font-bold uppercase tracking-wider text-white/80">
          {embed.provider === 'tiktok' ? 'TikTok Asli' : 'IG Reel Asli'}
        </span>
      </div>
    );
  }

  return (
    <div className={`relative flex h-full w-full items-center justify-center overflow-hidden bg-black ${className}`}>
      <iframe
        key={embed.embedUrl}
        src={embed.embedUrl}
        title={embed.provider === 'tiktok' ? `TikTok ${embed.id}` : `Instagram ${embed.id}`}
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture; web-share"
        allowFullScreen
        loading="lazy"
        className={`h-full border-0 bg-black ${
          embed.provider === 'tiktok' ? 'w-full max-w-[440px]' : 'w-full max-w-[470px]'
        }`}
      />
      <a
        href={embed.originalUrl}
        target="_blank"
        rel="noreferrer"
        className="absolute top-3 right-3 z-20 inline-flex items-center gap-1 rounded-full bg-black/70 px-2.5 py-1 text-[10.5px] font-semibold text-white/90 backdrop-blur transition hover:bg-black"
        title="Buka di aplikasi asli"
      >
        <ExternalLink className="h-3 w-3" /> {embed.provider === 'tiktok' ? 'TikTok' : 'Instagram'}
      </a>
    </div>
  );
};
