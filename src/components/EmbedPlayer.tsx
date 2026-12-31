import React from 'react';
import { ExternalLink, Play } from 'lucide-react';
import type { SocialEmbedInfo } from '../lib/embed';
import { openExternalSocialApp } from '../lib/platform';

interface EmbedPlayerProps {
  embed: SocialEmbedInfo;
  className?: string;
  compact?: boolean;
}

/**
 * Official sandboxed iframe embed player for public TikTok & Instagram Reels/Posts.
 * Preserves original watermark, music, and creator attribution without ripping media.
 * On Android, "Buka di TikTok" / "Buka di Instagram" launches the native app directly.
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
        <span className="text-[10px] font-bold uppercase tracking-wider text-white/85">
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
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; fullscreen; gyroscope; picture-in-picture; web-share"
        allowFullScreen
        loading="lazy"
        scrolling="no"
        referrerPolicy="no-referrer"
        className={`h-full w-full border-0 bg-black ${
          embed.provider === 'tiktok' ? 'max-w-[460px]' : 'max-w-[480px]'
        }`}
      />
      <button
        type="button"
        onClick={() => openExternalSocialApp(embed.originalUrl)}
        className="absolute top-3 right-3 z-20 inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-black/80 px-3 py-1.5 text-[11px] font-bold text-white shadow-lg backdrop-blur transition hover:bg-black active:scale-95"
        title="Buka langsung di aplikasi asli"
      >
        <ExternalLink className="h-3.5 w-3.5 text-[#25f4ee]" />
        {embed.provider === 'tiktok' ? 'Buka di TikTok' : 'Buka di Instagram'}
      </button>
    </div>
  );
};
