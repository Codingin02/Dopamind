import React, { useEffect, useRef, useState } from 'react';
import { ExternalLink, Loader2, Play, RotateCw, Volume2, VolumeX } from 'lucide-react';
import type { SocialEmbedInfo } from '../lib/embed';
import { openExternalSocialApp } from '../lib/platform';

interface EmbedPlayerProps {
  embed: SocialEmbedInfo;
  aspectRatio?: string;
  mode?: 'feed' | 'theater' | 'story';
  className?: string;
  compact?: boolean;
}

const IG_FALLBACK_HEIGHT: Record<string, number> = {
  '16:9': 480,
  '4:3': 540,
  '1:1': 610,
  '4:5': 690,
  '9:16': 760,
  auto: 680,
};

/**
 * Read-only player for public TikTok & Instagram Reels/Posts.
 * - TikTok plays directly inline via local range proxy (/api/tiktok/stream/:id)
 *   so videos never hit TikTok's "Watch this video on TikTok" iframe wall.
 * - Instagram keeps its official dynamic uncropped iframe embed.
 * Slim top bar sits ABOVE the player so it never crops or overlaps video controls.
 */
export const EmbedPlayer: React.FC<EmbedPlayerProps> = ({
  embed,
  aspectRatio = 'auto',
  mode = 'feed',
  className = '',
  compact = false,
}) => {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [reloadTick, setReloadTick] = useState(0);
  const [ttMode, setTtMode] = useState<'direct' | 'v1' | 'v2'>('direct');
  const [ttLoading, setTtLoading] = useState(true);
  const [muted, setMuted] = useState(false);
  const [autoplayMutedHint, setAutoplayMutedHint] = useState(false);
  const [igHeight, setIgHeight] = useState<number>(IG_FALLBACK_HEIGHT[aspectRatio] || 680);

  useEffect(() => {
    setIgHeight(IG_FALLBACK_HEIGHT[aspectRatio] || 680);
  }, [embed.embedUrl, aspectRatio]);

  useEffect(() => {
    if (embed.provider === 'tiktok') {
      setTtMode('direct');
      setTtLoading(true);
      setAutoplayMutedHint(false);
    }
  }, [embed.provider, embed.id]);

  // Listen to Instagram's official MEASURE postMessage to match each post's natural uncropped height
  useEffect(() => {
    if (embed.provider !== 'instagram' || mode !== 'feed') return;
    const onMessage = (event: MessageEvent) => {
      if (event.source !== iframeRef.current?.contentWindow) return;
      if (!String(event.origin || '').includes('instagram.com')) return;
      let payload: any = event.data;
      if (typeof payload === 'string') {
        try { payload = JSON.parse(payload); } catch { return; }
      }
      if (!payload || typeof payload !== 'object') return;
      if (payload.type === 'MEASURE' && payload.details?.height) {
        const nextH = Math.max(480, Math.min(860, Math.round(Number(payload.details.height))));
        if (Number.isFinite(nextH)) setIgHeight(nextH);
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [embed.provider, mode]);

  if (compact) {
    return (
      <div
        className={`flex h-full w-full flex-col items-center justify-center gap-2 p-3 text-center text-white ${
          embed.provider === 'tiktok'
            ? 'bg-gradient-to-br from-[#1f1315] via-zinc-950 to-[#2b1419]'
            : 'bg-gradient-to-br from-[#23141c] via-zinc-950 to-[#2d2113]'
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

  const isWide = aspectRatio === '16:9' || aspectRatio === '4:3';
  const referrerPolicy = embed.provider === 'tiktok' ? 'strict-origin-when-cross-origin' : 'no-referrer';
  const directStreamUrl = `/api/tiktok/stream/${embed.id}?url=${encodeURIComponent(embed.originalUrl)}${reloadTick ? `&r=${reloadTick}` : ''}`;

  const activeIframeSrc =
    embed.provider === 'tiktok' && ttMode === 'v2' && embed.embedV2Url
      ? embed.embedV2Url
      : embed.embedUrl;

  const cycleTtMode = () => {
    setTtLoading(true);
    setTtMode((prev) => (prev === 'direct' ? 'v1' : prev === 'v1' ? 'v2' : 'direct'));
  };

  const handleDirectReady = () => {
    setTtLoading(false);
    const v = videoRef.current;
    if (!v) return;
    v.play().catch((err: any) => {
      if (err?.name === 'NotAllowedError') {
        setMuted(true);
        setAutoplayMutedHint(true);
        v.muted = true;
        v.play().catch(() => {});
      }
    });
  };

  const unmuteDirect = () => {
    setMuted(false);
    setAutoplayMutedHint(false);
    const v = videoRef.current;
    if (v) {
      v.muted = false;
      v.play().catch(() => {});
    }
  };

  const topBar = (
    <div className="flex h-9 shrink-0 items-center justify-between gap-2 border-b border-white/10 bg-[#141517] px-2.5 text-[11px] text-zinc-300">
      <span className="truncate font-semibold text-zinc-300">
        {embed.provider === 'tiktok'
          ? ttMode === 'direct'
            ? 'TikTok Asli · Putar langsung'
            : `TikTok Asli · Embed ${ttMode.toUpperCase()}`
          : 'Instagram Asli · Komentar lokal'}
      </span>
      <div className="flex shrink-0 items-center gap-1.5">
        {embed.provider === 'tiktok' && (
          <button
            type="button"
            onClick={cycleTtMode}
            className="rounded-md border border-white/15 bg-white/[0.06] px-1.5 py-0.5 text-[10px] font-bold uppercase text-zinc-200 hover:bg-white/15"
            title="Ganti mode pemutar TikTok (Direct / V1 / V2)"
          >
            {ttMode === 'direct' ? 'Direct' : ttMode.toUpperCase()}
          </button>
        )}
        <button
          type="button"
          onClick={() => {
            if (embed.provider === 'tiktok' && ttMode === 'direct') {
              setTtLoading(true);
            }
            setReloadTick((n) => n + 1);
          }}
          className="inline-flex items-center gap-1 rounded-md border border-white/15 bg-white/[0.06] px-2 py-0.5 text-[10px] font-semibold text-zinc-200 hover:bg-white/15"
          title="Muat ulang / putar ulang di sini tanpa pindah aplikasi"
        >
          <RotateCw className="h-3 w-3 text-[#E58E26]" />
          <span className="hidden sm:inline">Putar Ulang</span>
        </button>
        <button
          type="button"
          onClick={() => openExternalSocialApp(embed.originalUrl)}
          className="inline-flex items-center gap-1 rounded-md border border-white/15 bg-white/[0.08] px-2 py-0.5 text-[10px] font-bold text-[#F4EDE2] hover:bg-white/20"
          title="Buka di aplikasi asli"
        >
          <ExternalLink className="h-3 w-3 text-[#E58E26]" />
          <span>{embed.provider === 'tiktok' ? 'TikTok' : 'IG'}</span>
        </button>
      </div>
    </div>
  );

  // Feed mode (Miragram home stream, Upload preview): natural dynamic uncropped height
  if (mode === 'feed' && embed.provider === 'instagram') {
    return (
      <div className={`flex w-full flex-col overflow-hidden bg-[#141517] ${className}`}>
        {topBar}
        <iframe
          ref={iframeRef}
          key={`${activeIframeSrc}-${reloadTick}`}
          src={activeIframeSrc}
          title={`Instagram ${embed.id}`}
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; fullscreen; gyroscope; picture-in-picture; web-share"
          allowFullScreen
          loading="lazy"
          scrolling="yes"
          referrerPolicy={referrerPolicy}
          style={{ height: `${igHeight}px` }}
          className="block w-full border-0 bg-white"
        />
      </div>
    );
  }

  // TikTok direct inline video player (bypasses "Watch this video on TikTok" iframe wall)
  if (embed.provider === 'tiktok' && ttMode === 'direct') {
    return (
      <div className={`flex h-full w-full min-h-0 flex-col overflow-hidden bg-black ${className}`}>
        {topBar}
        <div className="relative flex flex-1 min-h-0 w-full items-center justify-center overflow-hidden bg-black">
          <video
            ref={videoRef}
            key={directStreamUrl}
            src={directStreamUrl}
            autoPlay
            loop
            playsInline
            controls
            muted={muted}
            preload="metadata"
            onLoadStart={() => setTtLoading(true)}
            onLoadedData={handleDirectReady}
            onCanPlay={() => setTtLoading(false)}
            onError={() => {
              setTtLoading(false);
              setTtMode('v1');
            }}
            className="h-full w-full bg-black object-contain"
          />
          {ttLoading && (
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/55 text-xs text-zinc-200">
              <Loader2 className="h-6 w-6 animate-spin text-[#E58E26]" />
              <span>Memuat video TikTok asli...</span>
            </div>
          )}
          {autoplayMutedHint && muted && !ttLoading && (
            <button
              type="button"
              onClick={unmuteDirect}
              className="absolute top-3 left-3 inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-black/75 px-3 py-1.5 text-[11px] font-semibold text-white backdrop-blur hover:bg-black/90"
            >
              <VolumeX className="h-3.5 w-3.5 text-[#E58E26]" />
              <span>Aktifkan Suara</span>
            </button>
          )}
          {!muted && !ttLoading && autoplayMutedHint === false && (
            <button
              type="button"
              onClick={() => setMuted(true)}
              className="sr-only"
              aria-label="Bisukan"
            >
              <Volume2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>
    );
  }

  // Theater / Story mode (TikTok V1/V2 fallback, Miragram Detail Modal, Stories)
  return (
    <div className={`flex h-full w-full min-h-0 flex-col overflow-hidden bg-black ${className}`}>
      {topBar}
      <div className="flex flex-1 min-h-0 w-full items-center justify-center overflow-hidden bg-black">
        <iframe
          ref={iframeRef}
          key={`${activeIframeSrc}-${reloadTick}`}
          src={activeIframeSrc}
          title={embed.provider === 'tiktok' ? `TikTok ${embed.id}` : `Instagram ${embed.id}`}
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; fullscreen; gyroscope; picture-in-picture; web-share"
          allowFullScreen
          loading="lazy"
          scrolling={embed.provider === 'instagram' ? 'yes' : 'no'}
          referrerPolicy={referrerPolicy}
          className={`h-full w-full border-0 ${
            embed.provider === 'instagram'
              ? 'max-w-[500px] bg-white'
              : isWide
                ? 'w-full bg-black'
                : 'max-w-[460px] bg-black'
          }`}
        />
      </div>
    </div>
  );
};
