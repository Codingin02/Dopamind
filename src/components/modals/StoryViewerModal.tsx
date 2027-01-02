import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  X, Send, Music, Volume2, VolumeX, ChevronLeft, ChevronRight, ChevronUp, Eye, Check, Heart, Repeat2, Trash2, Play, Star, MoreHorizontal, ArrowLeft, MoreVertical,
} from 'lucide-react';
import type { Story, UserProfile } from '../../lib/types';
import { Avatar } from '../layout/Avatar';
import { timeAgo } from '../../lib/api';
import { groupStoriesByAuthor } from '../../lib/stories';

interface StoryViewerModalProps {
  stories: Story[];
  initialStoryId: string;
  userProfile: UserProfile;
  variant?: 'default' | 'tiktok' | 'whatsapp';
  onOpenSound?: (story: Story) => void;
  onClose: () => void;
  onSeen: (storyId: string) => void;
  onLike?: (storyId: string) => Promise<void> | void;
  onRepost?: (storyId: string) => Promise<void> | void;
  onDelete?: (storyId: string) => Promise<void> | void;
  onReply: (storyId: string, body: string) => Promise<void> | void;
}

/**
 * Direct native 9:16 Story/Status viewer shared across Chatarsis, Miragram, and TikToxin.
 * - Plays local / uploaded photo & video directly with object-contain framing (zero cropping, zero link embeds)
 * - Tap canvas to pause/resume video & soundtrack in sync
 * - Real looping soundtrack player with mute toggle & animated equalizer bars
 * - Swipe-up (drag / touch / wheel up) & visible bottom bar to comment/reply directly
 * - Auto-marks seen on open so unread ring disappears
 */
export const StoryViewerModal: React.FC<StoryViewerModalProps> = ({
  stories,
  initialStoryId,
  userProfile,
  variant = 'default',
  onOpenSound,
  onClose,
  onSeen,
  onLike,
  onRepost,
  onDelete,
  onReply,
}) => {
  const groups = useMemo(() => groupStoriesByAuthor(stories), [stories]);
  const initialPos = useMemo(() => {
    for (let gi = 0; gi < groups.length; gi++) {
      const si = groups[gi].stories.findIndex((s) => s.id === initialStoryId);
      if (si >= 0) return { gi, si };
    }
    return { gi: 0, si: 0 };
  }, [groups, initialStoryId]);

  const [groupIdx, setGroupIdx] = useState(initialPos.gi);
  const [storyIdx, setStoryIdx] = useState(initialPos.si);
  const [muted, setMuted] = useState(false);
  const [paused, setPaused] = useState(false);
  const [mediaFailed, setMediaFailed] = useState(false);
  const [replyOpen, setReplyOpen] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [sending, setSending] = useState(false);
  const [ownerMenuOpen, setOwnerMenuOpen] = useState(false);
  const [highlighted, setHighlighted] = useState(false);
  const [dragY, setDragY] = useState(0);
  const dragStartRef = useRef<number | null>(null);
  const dragMovedRef = useRef(false);
  const audioRef = useRef<HTMLAudioElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const seenSentRef = useRef<Set<string>>(new Set());

  const activeGroup = groups[groupIdx] || groups[0];
  const groupStories = activeGroup?.stories || [];
  const story = groupStories[Math.min(storyIdx, Math.max(0, groupStories.length - 1))] || groupStories[0];

  const canGoPrev = groupIdx > 0 || storyIdx > 0;
  const canGoNext = groupIdx < groups.length - 1 || storyIdx < groupStories.length - 1;

  function goPrev() {
    if (storyIdx > 0) {
      setStoryIdx(storyIdx - 1);
    } else if (groupIdx > 0) {
      const prevG = groups[groupIdx - 1];
      setGroupIdx(groupIdx - 1);
      setStoryIdx(Math.max(0, prevG.stories.length - 1));
    }
  }

  function goNext() {
    if (storyIdx < groupStories.length - 1) {
      setStoryIdx(storyIdx + 1);
    } else if (groupIdx < groups.length - 1) {
      setGroupIdx(groupIdx + 1);
      setStoryIdx(0);
    }
  }

  useEffect(() => {
    if (!story) return;
    if (!seenSentRef.current.has(story.id)) {
      seenSentRef.current.add(story.id);
      onSeen(story.id);
    }
    setReplyText('');
    setReplyOpen(false);
    setPaused(false);
    setMediaFailed(false);
  }, [story?.id]);

  // Play attached soundtrack cleanly when story changes
  useEffect(() => {
    const a = audioRef.current;
    if (!a) return;
    if (!story?.music_url) {
      a.pause();
      return;
    }
    a.src = story.music_url;
    a.volume = 0.45;
    a.muted = muted;
    if (!paused) {
      a.play().catch(() => {});
    }
  }, [story?.id, story?.music_url]);

  useEffect(() => {
    if (audioRef.current) audioRef.current.muted = muted;
  }, [muted]);

  useEffect(() => {
    const v = videoRef.current;
    const a = audioRef.current;
    if (paused) {
      v?.pause();
      a?.pause();
    } else {
      v?.play().catch(() => {});
      if (story?.music_url) a?.play().catch(() => {});
    }
  }, [paused, story?.music_url]);

  useEffect(() => {
    if (replyOpen) {
      window.setTimeout(() => inputRef.current?.focus(), 60);
    }
  }, [replyOpen]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT') {
        if (e.key === 'Escape') setReplyOpen(false);
        return;
      }
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') goNext();
      if (e.key === 'ArrowLeft') goPrev();
      if (e.key === 'ArrowUp') setReplyOpen(true);
      if (e.key === ' ') {
        e.preventDefault();
        setPaused((p) => !p);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [groupIdx, storyIdx, groups, groupStories.length, onClose]);

  if (!story) return null;

  const isVideo = story.media_type === 'video' && Boolean(story.media_url) && !mediaFailed;
  const isImage = story.media_type === 'image' && Boolean(story.media_url) && !mediaFailed;
  const hasMedia = isVideo || isImage;
  const captionText = (story.caption || (hasMedia ? story.text : '') || '').trim();
  const centerCardText = !hasMedia ? (story.caption || story.text || '') : '';
  const authorName = story.author_type === 'user' ? userProfile.display_name : story.persona?.display_name || 'Pengguna';
  const authorHandle = story.author_type === 'user' ? userProfile.handle : story.persona?.handle || '';

  async function submitReply(e: React.FormEvent) {
    e.preventDefault();
    if (!replyText.trim() || sending) return;
    setSending(true);
    try {
      await onReply(story.id, replyText.trim());
      setReplyText('');
      setReplyOpen(false);
    } finally {
      setSending(false);
    }
  }

  function handlePointerDown(e: React.PointerEvent) {
    if ((e.target as HTMLElement)?.closest('button,input,form,audio')) return;
    dragStartRef.current = e.clientY;
    dragMovedRef.current = false;
  }
  function handlePointerMove(e: React.PointerEvent) {
    if (dragStartRef.current === null) return;
    const dy = e.clientY - dragStartRef.current;
    if (Math.abs(dy) > 8) dragMovedRef.current = true;
    if (dy < 0) setDragY(Math.max(-90, dy));
  }
  function handlePointerUp(e: React.PointerEvent) {
    if (dragStartRef.current !== null && dragY <= -42) {
      setReplyOpen(true);
    } else if (
      dragStartRef.current !== null &&
      !dragMovedRef.current &&
      !(e.target as HTMLElement)?.closest('button,input,form,audio')
    ) {
      setPaused((p) => !p);
    }
    dragStartRef.current = null;
    dragMovedRef.current = false;
    setDragY(0);
  }

  function handleWheel(e: React.WheelEvent) {
    if (e.deltaY > 28 && !replyOpen) {
      setReplyOpen(true);
    }
  }

  const isTikTok = variant === 'tiktok';
  const isWa = variant === 'whatsapp';
  const isFullBleedMobile = isTikTok || isWa;

  return (
    <div
      onClick={onClose}
      className={`anim-fade-in fixed inset-0 z-[75] flex items-center justify-center bg-black/95 backdrop-blur-md ${isFullBleedMobile ? 'p-0 sm:p-4' : 'p-4'}`}
    >
      <audio ref={audioRef} loop />

      {/* Prev / Next arrows outside the 9:16 card */}
      {canGoPrev && (
        <button
          onClick={(e) => { e.stopPropagation(); goPrev(); }}
          className="anim-btn-press mr-4 hidden h-11 w-11 items-center justify-center rounded-full bg-white/12 text-white hover:bg-white/20 sm:flex"
          title="Status sebelumnya"
        >
          <ChevronLeft className="h-6 w-6" />
        </button>
      )}

      <div
        onClick={(e) => e.stopPropagation()}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onWheel={handleWheel}
        style={{ transform: dragY ? `translateY(${dragY * 0.25}px)` : undefined }}
        className={`anim-scale-in relative flex flex-col justify-between overflow-hidden bg-black shadow-2xl select-none transition-transform duration-150 ${
          isFullBleedMobile
            ? 'h-full w-full rounded-none border-0 pt-safe pb-safe sm:aspect-[9/16] sm:h-[88vh] sm:max-h-[820px] sm:w-[min(460px,92vw)] sm:rounded-2xl sm:border sm:border-white/15 sm:pt-0 sm:pb-0'
            : 'aspect-[9/16] h-[88vh] max-h-[820px] w-[min(460px,92vw)] rounded-2xl border border-white/15'
        }`}
      >
        {/* Direct Native Photo / Video / Text Card Layer */}
        <div className="absolute inset-0 overflow-hidden bg-black">
          {isVideo ? (
            <video
              ref={videoRef}
              key={story.media_url}
              src={story.media_url!}
              autoPlay
              loop
              muted={muted}
              playsInline
              onError={() => setMediaFailed(true)}
              className="h-full w-full bg-black object-contain"
            />
          ) : isImage ? (
            <img
              key={story.media_url}
              src={story.media_url!}
              alt={captionText || authorName}
              onError={() => setMediaFailed(true)}
              className="h-full w-full bg-black object-contain"
            />
          ) : (
            <div className={`flex h-full w-full items-center justify-center bg-gradient-to-br p-8 text-center ${story.bg_gradient}`}>
              <p className="whitespace-pre-line text-xl font-bold leading-snug text-white">{centerCardText}</p>
            </div>
          )}

          {/* Centered Pause/Play feedback indicator */}
          {paused && hasMedia && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-sm">
                <Play className="ml-1 h-8 w-8 fill-white" />
              </div>
            </div>
          )}

          {/* Top & Bottom subtle readability gradients leaving center 100% clear */}
          <div className="pointer-events-none absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-black/75 via-black/30 to-transparent" />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-48 bg-gradient-to-t from-black/88 via-black/45 to-transparent" />
        </div>

        {/* Top Chrome: Segmented Progress Bars ONLY for the active author + Author + Music Pill + Controls */}
        <div className="relative z-10 space-y-3 px-4 pt-3.5">
          <div className="flex gap-1">
            {groupStories.map((s, i) => (
              <button
                key={s.id}
                onClick={() => setStoryIdx(i)}
                className="h-[3px] flex-1 overflow-hidden rounded-full bg-white/30"
              >
                <span
                  className="block h-full rounded-full bg-white transition-all duration-300"
                  style={{ width: i <= storyIdx ? '100%' : '0%' }}
                />
              </button>
            ))}
          </div>

          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              {isWa && (
                <button
                  type="button"
                  onClick={onClose}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-white hover:bg-white/10"
                  aria-label="Kembali"
                >
                  <ArrowLeft className="h-5 w-5" />
                </button>
              )}
              <Avatar
                initials={story.author_type === 'user' ? userProfile.avatar_initials : story.persona?.initials || 'DM'}
                gradient={story.author_type === 'user' ? userProfile.avatar_color : story.persona?.avatar_gradient}
                size="sm"
                className="!h-9 !w-9"
              />
              <div className="min-w-0 leading-tight">
                <div className="flex items-center gap-1.5">
                  <p className="truncate text-[13px] font-bold text-white drop-shadow">{authorName}</p>
                  {groupStories.length > 1 && (
                    <span className="rounded-full bg-white/20 px-1.5 py-[0.5px] text-[9.5px] font-bold tabular-nums text-white">
                      {storyIdx + 1}/{groupStories.length}
                    </span>
                  )}
                  <span className="text-[11px] text-white/70">{timeAgo(story.created_at)}</span>
                  {story.close_friends ? (
                    <span className="rounded-full bg-[#21c063] px-1.5 py-[0.5px] text-[9px] font-bold text-black">
                      ★ CF
                    </span>
                  ) : null}
                </div>
                {story.music_title ? (
                  <p className="inline-flex max-w-[200px] items-center gap-1.5 truncate text-[11px] font-medium text-white/90">
                    <Music className="h-3 w-3 shrink-0 text-[#25f4ee]" />
                    <span className="truncate">{story.music_title}</span>
                    {!muted && !paused && story.music_url && (
                      <span className="inline-flex items-end gap-[2px] h-2.5">
                        <span className="w-[2px] h-2 bg-[#25f4ee] animate-pulse" />
                        <span className="w-[2px] h-2.5 bg-[#25f4ee] animate-pulse" style={{ animationDelay: '0.15s' }} />
                        <span className="w-[2px] h-1.5 bg-[#25f4ee] animate-pulse" style={{ animationDelay: '0.3s' }} />
                      </span>
                    )}
                  </p>
                ) : (
                  <p className="truncate text-[11px] text-white/70">@{authorHandle}</p>
                )}
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              {isTikTok && onOpenSound && (
                <button
                  type="button"
                  onClick={() => onOpenSound(story)}
                  className="relative flex h-8 w-8 items-center justify-center rounded-md border border-white/25 bg-gradient-to-br from-zinc-700 via-zinc-900 to-black text-white shadow-md active:scale-95"
                  title={`Buka audio: ${story.music_title || 'Suara asli'}`}
                >
                  <Music className="h-3.5 w-3.5 text-[#25f4ee]" />
                  <span className="absolute -right-1 -bottom-1 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-black text-[8px] font-bold text-white ring-1 ring-white/40">
                    ♪
                  </span>
                </button>
              )}
              {(story.music_url || isVideo) && (
                <button
                  onClick={() => setMuted((m) => !m)}
                  className="anim-btn-press flex h-8 w-8 items-center justify-center rounded-full bg-black/40 text-white backdrop-blur hover:bg-black/65"
                  title={muted ? 'Nyalakan suara' : 'Bisukan'}
                >
                  {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                </button>
              )}
              {story.author_type === 'user' && onDelete && (
                <button
                  onClick={async () => {
                    if (!window.confirm('Hapus status ini?')) return;
                    await onDelete(story.id);
                    onClose();
                  }}
                  className="anim-btn-press flex h-8 w-8 items-center justify-center rounded-full bg-black/40 text-rose-300 backdrop-blur hover:bg-rose-600 hover:text-white"
                  title="Hapus status saya"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
              <button
                onClick={onClose}
                className="anim-btn-press flex h-8 w-8 items-center justify-center rounded-full bg-black/40 text-white backdrop-blur hover:bg-black/65"
                title={isWa ? 'Menu / Tutup' : 'Tutup'}
              >
                {isWa ? <MoreVertical className="h-4 w-4" /> : <X className="h-4 w-4" />}
              </button>
            </div>
          </div>
        </div>

        {/* Bottom Caption (always positioned at bottom — NOT over center of photo/video!) + Like + Repost + Swipe-Up Reply */}
        <div className="relative z-10 px-4 pb-4 space-y-2.5">
          {story.repost_of_id && (
            <span className="inline-flex items-center gap-1 rounded-full bg-black/55 px-2.5 py-0.5 text-[10.5px] font-semibold text-[#25f4ee] backdrop-blur">
              <Repeat2 className="h-3 w-3" /> Repost
            </span>
          )}
          {captionText && (
            <p className={isWa ? 'rounded-xl bg-black/60 px-4 py-1.5 text-center text-[13px] leading-snug text-white backdrop-blur-sm' : 'rounded-xl bg-black/45 px-3.5 py-2 text-[13px] leading-snug text-white backdrop-blur-sm'}>
              {captionText}
            </p>
          )}

          {isWa ? (
            !replyOpen ? (
              <div className="flex items-center gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={() => setReplyOpen(true)}
                  className="flex h-[42px] flex-1 items-center rounded-full bg-[#1f272b]/90 px-4 text-left text-[13.5px] text-white/80 backdrop-blur"
                >
                  Balas
                </button>
                {(['😍', '😂', '😮'] as const).map((em) => (
                  <button
                    key={em}
                    type="button"
                    onClick={() => onReply(story.id, em)}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-black/40 text-[20px] transition active:scale-125"
                    title={`Reaksi ${em}`}
                  >
                    {em}
                  </button>
                ))}
                {onRepost && (
                  <button
                    type="button"
                    onClick={() => onRepost(story.id)}
                    className="flex h-[40px] w-[40px] shrink-0 items-center justify-center rounded-full bg-[#1f272b]/90 text-white backdrop-blur active:scale-90"
                    title="Bagikan / Repost status"
                  >
                    <Repeat2 className={`h-5 w-5 ${story.user_reposted ? 'text-[#21c063]' : ''}`} />
                  </button>
                )}
                {onLike && (
                  <button
                    type="button"
                    onClick={() => onLike(story.id)}
                    className="flex h-[40px] w-[40px] shrink-0 items-center justify-center rounded-full bg-[#1f272b]/90 text-white backdrop-blur active:scale-90"
                    title="Sukai status"
                  >
                    <Heart className={`h-5 w-5 ${story.user_liked ? 'fill-[#21c063] text-[#21c063]' : ''}`} />
                  </button>
                )}
              </div>
            ) : (
              <form onSubmit={submitReply} className="anim-slide-up flex items-center gap-2">
                <input
                  ref={inputRef}
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder={`Balas status ${authorName}...`}
                  className="h-[42px] flex-1 rounded-full bg-[#1f272b]/95 px-4 text-[13.5px] text-white placeholder-white/60 outline-none backdrop-blur"
                />
                <button
                  type="submit"
                  disabled={!replyText.trim() || sending}
                  className="anim-btn-press flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-full bg-[#21c063] text-black disabled:opacity-40"
                  title="Kirim balasan"
                >
                  <Send className="h-4 w-4" />
                </button>
              </form>
            )
          ) : isTikTok && story.author_type === 'user' ? (
            <div className="relative flex items-center justify-between gap-2 pt-1">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-black/55 px-3 py-1.5 text-[12.5px] font-semibold text-white backdrop-blur">
                <Eye className="h-4 w-4" />
                <span>Pemirsa ({story.views_count})</span>
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setHighlighted((v) => !v)}
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur active:scale-90"
                  title="Sorotan"
                >
                  <Star className={`h-4 w-4 ${highlighted ? 'fill-[#face15] text-[#face15]' : ''}`} />
                </button>
                <button
                  type="button"
                  onClick={() => setOwnerMenuOpen((v) => !v)}
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur active:scale-90"
                  title="Opsi story"
                >
                  <MoreHorizontal className="h-5 w-5" />
                </button>
              </div>
              {ownerMenuOpen && (
                <div className="anim-slide-up absolute right-0 bottom-12 z-30 w-44 overflow-hidden rounded-2xl border border-white/12 bg-[#1f1f23] shadow-2xl">
                  {onDelete && (
                    <button
                      type="button"
                      onClick={async () => {
                        setOwnerMenuOpen(false);
                        await onDelete(story.id);
                        onClose();
                      }}
                      className="flex w-full items-center gap-2.5 px-4 py-3 text-left text-[13px] font-semibold text-rose-400 hover:bg-rose-500/10"
                    >
                      <Trash2 className="h-4 w-4" /> Hapus
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setOwnerMenuOpen(false)}
                    className="flex w-full items-center gap-2.5 border-t border-white/10 px-4 py-2.5 text-left text-[13px] text-white/80 hover:bg-white/[0.06]"
                  >
                    Tutup
                  </button>
                </div>
              )}
            </div>
          ) : isTikTok ? (
            !replyOpen ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setReplyOpen(true)}
                  className="flex h-[42px] flex-1 items-center justify-between rounded-full border border-white/20 bg-black/55 px-4 text-left text-[13px] text-white/75 backdrop-blur"
                >
                  <span>Kirim pesan...</span>
                  <span className="flex items-center gap-2 text-[17px]">
                    <span
                      role="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onReply(story.id, '😍');
                      }}
                      className="transition active:scale-125"
                    >
                      😍
                    </span>
                    <span
                      role="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onReply(story.id, '😂');
                      }}
                      className="transition active:scale-125"
                    >
                      😂
                    </span>
                  </span>
                </button>
                {onLike && (
                  <button
                    type="button"
                    onClick={() => onLike(story.id)}
                    className="flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur active:scale-90"
                    title="Sukai story"
                  >
                    <Heart className={`h-6 w-6 ${story.user_liked ? 'fill-[#fe2c55] text-[#fe2c55]' : ''}`} />
                  </button>
                )}
                {onRepost && (
                  <button
                    type="button"
                    onClick={() => onRepost(story.id)}
                    className="flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur active:scale-90"
                    title="Bagikan / Repost"
                  >
                    <Repeat2 className={`h-6 w-6 ${story.user_reposted ? 'text-[#21c063]' : ''}`} />
                  </button>
                )}
              </div>
            ) : (
              <div className="anim-slide-up space-y-2.5">
                <div className="flex items-center justify-around rounded-2xl bg-black/70 px-2 py-2 backdrop-blur">
                  {['😍', '😂', '😮', '🤩', '❤️', '👏', '🔥', '🎉'].map((em) => (
                    <button
                      key={em}
                      type="button"
                      onClick={() => {
                        onReply(story.id, em);
                        setReplyOpen(false);
                      }}
                      className="text-[22px] transition active:scale-125 hover:scale-110"
                    >
                      {em}
                    </button>
                  ))}
                </div>
                <form onSubmit={submitReply} className="flex items-center gap-2">
                  <input
                    ref={inputRef}
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder={`Balas story ${authorName}...`}
                    className="h-[42px] flex-1 rounded-full border border-white/20 bg-zinc-900/90 px-4 text-[13.5px] text-white placeholder-white/55 outline-none backdrop-blur focus:border-[#25f4ee]"
                  />
                  <button
                    type="submit"
                    disabled={!replyText.trim() || sending}
                    className="anim-btn-press flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-full bg-[#3b82f6] text-white disabled:opacity-40"
                    title="Kirim balasan"
                  >
                    <Send className="h-4 w-4" />
                  </button>
                </form>
              </div>
            )
          ) : !replyOpen ? (
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1 text-[11px] text-white/75">
                <Eye className="h-3.5 w-3.5" /> {story.views_count}
                <Check className="ml-0.5 h-3 w-3 text-[#25f4ee]" />
              </span>
              <div className="flex items-center gap-1.5">
                {onLike && (
                  <button
                    onClick={() => onLike(story.id)}
                    className={`anim-btn-press inline-flex items-center gap-1 rounded-full border px-2.5 py-1.5 text-xs font-semibold backdrop-blur transition ${
                      story.user_liked
                        ? 'border-rose-400/50 bg-rose-500/25 text-rose-300'
                        : 'border-white/20 bg-black/45 text-white hover:bg-white/20'
                    }`}
                    title="Sukai status"
                  >
                    <Heart className={`h-3.5 w-3.5 ${story.user_liked ? 'fill-rose-400 text-rose-400' : ''}`} />
                    {(story.likes_count || 0) > 0 && <span className="tabular-nums">{story.likes_count}</span>}
                  </button>
                )}
                {onRepost && (
                  <button
                    onClick={() => onRepost(story.id)}
                    className={`anim-btn-press inline-flex items-center gap-1 rounded-full border px-2.5 py-1.5 text-xs font-semibold backdrop-blur transition ${
                      story.user_reposted
                        ? 'border-[#21c063]/60 bg-[#21c063]/25 text-[#21c063]'
                        : 'border-white/20 bg-black/45 text-white hover:bg-white/20'
                    }`}
                    title="Repost ke status saya"
                  >
                    <Repeat2 className="h-3.5 w-3.5" />
                    {(story.reposts_count || 0) > 0 && <span className="tabular-nums">{story.reposts_count}</span>}
                  </button>
                )}
                <button
                  onClick={() => setReplyOpen(true)}
                  className="anim-btn-press inline-flex items-center gap-1 rounded-full border border-white/25 bg-black/45 px-3.5 py-1.5 text-xs font-semibold text-white backdrop-blur hover:bg-white/20"
                >
                  <ChevronUp className="h-3.5 w-3.5" /> Balas
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={submitReply} className="anim-slide-up flex items-center gap-2">
              <input
                ref={inputRef}
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                placeholder={`Komentari status ${authorName}...`}
                className="flex-1 rounded-full border border-white/25 bg-black/55 px-4 py-2.5 text-xs text-white placeholder-white/60 outline-none backdrop-blur focus:border-[#21c063]"
              />
              <button
                type="submit"
                disabled={!replyText.trim() || sending}
                className="anim-btn-press flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#21c063] text-black disabled:opacity-40"
                title="Kirim komentar status"
              >
                <Send className="h-4 w-4" />
              </button>
            </form>
          )}
        </div>
      </div>

      {canGoNext && (
        <button
          onClick={(e) => { e.stopPropagation(); goNext(); }}
          className="anim-btn-press ml-4 hidden h-11 w-11 items-center justify-center rounded-full bg-white/12 text-white hover:bg-white/20 sm:flex"
          title="Status berikutnya"
        >
          <ChevronRight className="h-6 w-6" />
        </button>
      )}
    </div>
  );
};
