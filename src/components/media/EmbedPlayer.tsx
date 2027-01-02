import React, { useEffect, useRef, useState } from 'react';
import { ExternalLink, Loader2, Play, RotateCw, Volume2, VolumeX } from 'lucide-react';
import type { SocialEmbedInfo } from '../../lib/embed';
import { openExternalSocialApp } from '../../lib/platform';

interface EmbedPlayerProps {
  embed: SocialEmbedInfo;
  aspectRatio?: string;
  mode?: 'feed' | 'theater' | 'story';
  className?: string;
  compact?: boolean;
  nativeMobile?: boolean;
  hideTopControls?: boolean;
  shrunk?: boolean;
  cleanTheater?: boolean;
  onDoubleTap?: (pos?: { x: number; y: number }) => void;
  onPauseStateChange?: (paused: boolean) => void;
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
 * - When nativeMobile=true, TikTok renders full-bleed with tap-to-pause, crisp
 *   floating controls, and zero bulky browser bar so vertical snap-scroll feels native.
 * - Instagram keeps its official dynamic uncropped iframe embed.
 */
export const EmbedPlayer: React.FC<EmbedPlayerProps> = ({
  embed,
  aspectRatio = 'auto',
  mode = 'feed',
  className = '',
  compact = false,
  nativeMobile = false,
  hideTopControls = false,
  shrunk = false,
  cleanTheater = false,
  onDoubleTap,
  onPauseStateChange,
}) => {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const lastTapRef = useRef<number>(0);
  const [reloadTick, setReloadTick] = useState(0);
  const [ttMode, setTtMode] = useState<'direct' | 'v1' | 'v2'>('direct');
  const [ttLoading, setTtLoading] = useState(true);
  const [ttPaused, setTtPaused] = useState(false);
  const [ttProgress, setTtProgress] = useState(0);
  const [directAttempt, setDirectAttempt] = useState(0);
  const [ttErrorDetail, setTtErrorDetail] = useState<string>('');
  const [muted, setMuted] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem('dm_tt_unmuted') !== '1';
    } catch {
      return true;
    }
  });
  const [autoplayMutedHint, setAutoplayMutedHint] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem('dm_tt_unmuted') !== '1';
    } catch {
      return true;
    }
  });
  const [audioFallbackUsed, setAudioFallbackUsed] = useState(false);
  const [igHeight, setIgHeight] = useState<number>(IG_FALLBACK_HEIGHT[aspectRatio] || 680);

  const bindVideoRef = (el: HTMLVideoElement | null) => {
    (videoRef as React.MutableRefObject<HTMLVideoElement | null>).current = el;
    if (el) {
      el.defaultMuted = muted;
      el.muted = muted;
    }
  };

  useEffect(() => {
    setIgHeight(IG_FALLBACK_HEIGHT[aspectRatio] || 680);
  }, [embed.embedUrl, aspectRatio]);

  useEffect(() => {
    if (embed.provider === 'tiktok') {
      setTtMode('direct');
      setTtLoading(true);
      setTtPaused(false);
      setTtProgress(0);
      setDirectAttempt(0);
      setTtErrorDetail('');
      setAudioFallbackUsed(false);
      setAutoplayMutedHint(muted);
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
  const needsRefresh = reloadTick > 0 || (directAttempt > 0 && !audioFallbackUsed);
  const directStreamUrl = `/api/tiktok/stream/${embed.id}?url=${encodeURIComponent(embed.originalUrl)}${needsRefresh ? `&refresh=1&r=${reloadTick}-${directAttempt}` : directAttempt > 0 ? `&m=1&r=${directAttempt}` : ''}`;

  const activeIframeSrc =
    embed.provider === 'tiktok' && ttMode === 'v2' && embed.embedV2Url
      ? embed.embedV2Url
      : embed.embedUrl;

  const cycleTtMode = () => {
    setTtLoading(true);
    setTtPaused(false);
    setTtMode((prev) => (prev === 'direct' ? 'v1' : prev === 'v1' ? 'v2' : 'direct'));
  };

  const handleDirectError = (e: React.SyntheticEvent<HTMLVideoElement>) => {
    const v = e.currentTarget;
    const err = v.error;
    const code = err?.code ?? 0;
    const msg = err?.message || '';
    // Ignore benign browser-initiated Range abort (MEDIA_ERR_ABORTED = 1)
    if (code === 1) return;
    const detail = `code=${code}${msg ? ':' + msg : ''},rs=${v.readyState},ns=${v.networkState}`;
    setTtErrorDetail(detail);
    console.warn('[TikToxin Direct error]', embed.id, detail);
    const isAudioErr = code === 3 && /audio/i.test(msg);
    if (isAudioErr && !audioFallbackUsed) {
      try { sessionStorage.removeItem('dm_tt_unmuted'); } catch {}
      setMuted(true);
      setAutoplayMutedHint(true);
      setAudioFallbackUsed(true);
      setTtLoading(true);
      setDirectAttempt((a) => a + 1);
      return;
    }
    if (directAttempt < 1) {
      setTtLoading(true);
      setDirectAttempt((a) => a + 1);
      return;
    }
    setTtLoading(false);
    setTtMode('v1');
  };

  const handleDirectReady = () => {
    setTtLoading(false);
    const v = videoRef.current;
    if (!v) return;
    v.play()
      .then(() => setTtPaused(false))
      .catch((err: any) => {
        if (err?.name === 'NotAllowedError') {
          setMuted(true);
          setAutoplayMutedHint(true);
          v.muted = true;
          v.play().then(() => setTtPaused(false)).catch(() => setTtPaused(true));
        }
      });
  };

  const toggleMute = () => {
    setMuted((prev) => {
      const next = !prev;
      try { sessionStorage.setItem('dm_tt_unmuted', next ? '0' : '1'); } catch {}
      if (!next) setAutoplayMutedHint(false);
      const v = videoRef.current;
      if (v) {
        v.defaultMuted = next;
        v.muted = next;
        if (!next && v.paused) v.play().then(() => setTtPaused(false)).catch(() => {});
      }
      return next;
    });
  };

  useEffect(() => {
    onPauseStateChange?.(ttPaused);
  }, [ttPaused, onPauseStateChange]);

  const handleMobileTap = (e: React.MouseEvent<HTMLVideoElement>) => {
    const now = Date.now();
    if (now - lastTapRef.current < 260) {
      lastTapRef.current = 0;
      onDoubleTap?.({ x: e.clientX, y: e.clientY });
      return;
    }
    lastTapRef.current = now;
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) {
      v.play().then(() => setTtPaused(false)).catch(() => {});
    } else {
      v.pause();
      setTtPaused(true);
    }
  };

  const handleMobileSeek = (e: React.MouseEvent<HTMLDivElement>) => {
    e.stopPropagation();
    const v = videoRef.current;
    if (!v || !Number.isFinite(v.duration) || v.duration <= 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    v.currentTime = ratio * v.duration;
    setTtProgress(ratio * 100);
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
    if (nativeMobile) {
      return (
        <div
          data-video-error={ttErrorDetail || undefined}
          className={`relative flex h-full w-full min-h-0 flex-col overflow-hidden bg-black ${className}`}
          style={{ touchAction: 'pan-y' }}
        >
          <video
            ref={bindVideoRef}
            key={directStreamUrl}
            src={directStreamUrl}
            autoPlay
            loop
            playsInline
            muted={muted}
            preload="auto"
            onClick={handleMobileTap}
            onLoadStart={() => setTtLoading(true)}
            onLoadedData={handleDirectReady}
            onCanPlay={() => setTtLoading(false)}
            onTimeUpdate={(e) => {
              const v = e.currentTarget;
              if (v.duration > 0) setTtProgress((v.currentTime / v.duration) * 100);
            }}
            onError={handleDirectError}
            style={{ touchAction: 'pan-y' }}
            className="h-full w-full bg-black object-contain"
          />

          {ttLoading && (
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/55 text-xs text-zinc-200">
              <Loader2 className="h-7 w-7 animate-spin text-[#E58E26]" />
              <span>Memuat video...</span>
            </div>
          )}

          {ttPaused && !ttLoading && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-sm">
                <Play className="ml-1 h-8 w-8 fill-white" />
              </div>
            </div>
          )}

          {/* Compact floating glass pills positioned safely below status cutout */}
          {!hideTopControls && !shrunk && (
            <div
              className="absolute right-3 z-30 flex items-center gap-1.5"
              style={{ top: 'calc(var(--dm-safe-top) + 10px)' }}
            >
              <button
                type="button"
                onClick={toggleMute}
                aria-label={muted ? 'Nyalakan suara' : 'Bisukan'}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-md active:scale-95"
              >
                {muted ? <VolumeX className="h-4 w-4 text-[#E58E26]" /> : <Volume2 className="h-4 w-4" />}
              </button>
              <button
                type="button"
                onClick={() => {
                  setTtLoading(true);
                  setReloadTick((n) => n + 1);
                }}
                aria-label="Muat ulang video"
                className="flex h-8 w-8 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-md active:scale-95"
              >
                <RotateCw className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {!shrunk && autoplayMutedHint && muted && !ttLoading && (
            <button
              type="button"
              onClick={toggleMute}
              className="absolute left-3 z-30 inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-black/70 px-3 py-1.5 text-[11px] font-semibold text-white backdrop-blur"
              style={{ top: 'calc(var(--dm-safe-top) + 52px)' }}
            >
              <VolumeX className="h-3.5 w-3.5 text-[#E58E26]" />
              <span>Aktifkan Suara</span>
            </button>
          )}

          {/* Interactive TikTok 2026 white progress scrub bar with thumb dot */}
          {!shrunk && (
            <div
              onClick={handleMobileSeek}
              className="absolute inset-x-0 bottom-0 z-30 flex h-4 cursor-pointer items-end"
              title="Geser/ketuk posisi video"
            >
              <div className="relative h-[2px] w-full bg-white/25">
                <div className="relative h-full bg-white" style={{ width: `${Math.min(100, ttProgress)}%` }}>
                  <span className="absolute right-0 top-1/2 h-[6px] w-[6px] -translate-y-1/2 translate-x-1/2 rounded-full bg-white shadow" />
                </div>
              </div>
            </div>
          )}
        </div>
      );
    }

    return (
      <div data-video-error={ttErrorDetail || undefined} className={`relative flex h-full w-full min-h-0 flex-col overflow-hidden bg-black ${className}`}>
        {!cleanTheater && topBar}
        <div className="relative flex flex-1 min-h-0 w-full items-center justify-center overflow-hidden bg-black">
          <video
            ref={bindVideoRef}
            key={directStreamUrl}
            src={directStreamUrl}
            autoPlay
            loop
            playsInline
            controls={!cleanTheater}
            muted={muted}
            preload="auto"
            onClick={cleanTheater ? handleMobileTap : undefined}
            onLoadStart={() => setTtLoading(true)}
            onLoadedData={handleDirectReady}
            onCanPlay={() => setTtLoading(false)}
            onTimeUpdate={(e) => {
              const v = e.currentTarget;
              if (v.duration > 0) setTtProgress((v.currentTime / v.duration) * 100);
            }}
            onError={handleDirectError}
            className="h-full w-full cursor-pointer bg-black object-contain"
          />
          {ttLoading && (
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/55 text-xs text-zinc-200">
              <Loader2 className="h-6 w-6 animate-spin text-[#E58E26]" />
              <span>Memuat video TikTok asli...</span>
            </div>
          )}
          {cleanTheater && ttPaused && !ttLoading && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-sm">
                <Play className="ml-1 h-8 w-8 fill-white" />
              </div>
            </div>
          )}
          {cleanTheater && (
            <div className="absolute top-3 right-3 z-30 flex items-center gap-1.5 opacity-55 transition hover:opacity-100">
              <button
                type="button"
                onClick={toggleMute}
                className="flex h-7 w-7 items-center justify-center rounded-full bg-black/60 text-white backdrop-blur hover:bg-black/85"
                title={muted ? 'Nyalakan suara' : 'Bisukan'}
              >
                {muted ? <VolumeX className="h-3.5 w-3.5 text-[#E58E26]" /> : <Volume2 className="h-3.5 w-3.5" />}
              </button>
              <button
                type="button"
                onClick={cycleTtMode}
                className="rounded-full bg-black/60 px-2 py-1 text-[10px] font-bold uppercase text-zinc-200 backdrop-blur hover:bg-black/85"
                title="Ganti mode pemutar"
              >
                {ttMode}
              </button>
              <button
                type="button"
                onClick={() => {
                  setTtLoading(true);
                  setReloadTick((n) => n + 1);
                }}
                className="flex h-7 w-7 items-center justify-center rounded-full bg-black/60 text-white backdrop-blur hover:bg-black/85"
                title="Putar ulang"
              >
                <RotateCw className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => openExternalSocialApp(embed.originalUrl)}
                className="flex h-7 w-7 items-center justify-center rounded-full bg-black/60 text-white backdrop-blur hover:bg-black/85"
                title="Buka di aplikasi asli"
              >
                <ExternalLink className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
          {autoplayMutedHint && muted && !ttLoading && (
            <button
              type="button"
              onClick={toggleMute}
              className="absolute top-3 left-3 inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-black/75 px-3 py-1.5 text-[11px] font-semibold text-white backdrop-blur hover:bg-black/90"
            >
              <VolumeX className="h-3.5 w-3.5 text-[#E58E26]" />
              <span>Aktifkan Suara</span>
            </button>
          )}
          {cleanTheater && (
            <div
              onClick={handleMobileSeek}
              className="absolute inset-x-0 bottom-0 z-30 flex h-4 cursor-pointer items-end"
              title="Geser/ketuk posisi video"
            >
              <div className="relative h-[2px] w-full bg-white/25">
                <div className="relative h-full bg-white" style={{ width: `${Math.min(100, ttProgress)}%` }}>
                  <span className="absolute right-0 top-1/2 h-[6px] w-[6px] -translate-y-1/2 translate-x-1/2 rounded-full bg-white shadow" />
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  // Theater / Story mode (TikTok V1/V2 fallback, Miragram Detail Modal, Reels, Stories)
  return (
    <div
      data-video-error={ttErrorDetail || undefined}
      style={nativeMobile && !hideTopControls ? { paddingTop: 'calc(var(--dm-safe-top) + 42px)' } : undefined}
      className={`flex h-full w-full min-h-0 flex-col overflow-hidden bg-black ${className}`}
    >
      {!cleanTheater && !hideTopControls && topBar}
      <div className="flex flex-1 min-h-0 w-full items-center justify-center overflow-hidden bg-black">
        <iframe
          ref={iframeRef}
          key={`${activeIframeSrc}-${reloadTick}`}
          src={activeIframeSrc}
          title={embed.provider === 'tiktok' ? `TikTok ${embed.id}` : `Instagram ${embed.id}`}
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; fullscreen; gyroscope; picture-in-picture; web-share"
          allowFullScreen
          loading="lazy"
          scrolling={embed.provider === 'instagram' && !shrunk ? 'yes' : 'no'}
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
