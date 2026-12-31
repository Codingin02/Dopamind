import React, { useEffect, useRef, useState } from 'react';
import {
  X, Send, Music, Volume2, VolumeX, ChevronLeft, ChevronRight, ChevronUp, Eye, Check, Heart, Repeat2, Trash2,
} from 'lucide-react';
import type { Story, UserProfile } from '../lib/types';
import { Avatar } from './Avatar';
import { timeAgo } from '../lib/api';
import { parseSocialEmbed } from '../lib/embed';
import { EmbedPlayer } from './EmbedPlayer';

interface StoryViewerModalProps {
  stories: Story[];
  initialStoryId: string;
  userProfile: UserProfile;
  onClose: () => void;
  onSeen: (storyId: string) => void;
  onLike?: (storyId: string) => Promise<void> | void;
  onRepost?: (storyId: string) => Promise<void> | void;
  onDelete?: (storyId: string) => Promise<void> | void;
  onReply: (storyId: string, body: string) => Promise<void> | void;
}

/**
 * Full-bleed 9:16 Story/Status viewer shared across Chatarsis, Miragram, and TikToxin.
 * - Photo & video full-bleed with bottom caption strip (never centered over media!)
 * - Real looping soundtrack player with mute toggle & animated equalizer bars
 * - Swipe-up (drag / touch / wheel up) & visible bottom bar to comment/reply directly
 * - Auto-marks seen on open so unread ring disappears
 */
export const StoryViewerModal: React.FC<StoryViewerModalProps> = ({
  stories,
  initialStoryId,
  userProfile,
  onClose,
  onSeen,
  onLike,
  onRepost,
  onDelete,
  onReply,
}) => {
  const startIdx = Math.max(0, stories.findIndex((s) => s.id === initialStoryId));
  const [idx, setIdx] = useState(startIdx);
  const [muted, setMuted] = useState(false);
  const [replyOpen, setReplyOpen] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [sending, setSending] = useState(false);
  const [dragY, setDragY] = useState(0);
  const dragStartRef = useRef<number | null>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const seenSentRef = useRef<Set<string>>(new Set());

  const story = stories[idx] || stories[0];

  useEffect(() => {
    if (!story) return;
    if (!seenSentRef.current.has(story.id)) {
      seenSentRef.current.add(story.id);
      onSeen(story.id);
    }
    setReplyText('');
    setReplyOpen(false);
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
    a.play().catch(() => {});
  }, [story?.id, story?.music_url]);

  useEffect(() => {
    if (audioRef.current) audioRef.current.muted = muted;
  }, [muted]);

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
      if (e.key === 'ArrowRight') setIdx((i) => Math.min(stories.length - 1, i + 1));
      if (e.key === 'ArrowLeft') setIdx((i) => Math.max(0, i - 1));
      if (e.key === 'ArrowUp') setReplyOpen(true);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [stories.length, onClose]);

  if (!story) return null;

  const isVideo = story.media_type === 'video' && Boolean(story.media_url);
  const isImage = story.media_type === 'image' && Boolean(story.media_url);
  const hasMedia = isVideo || isImage;
  const captionText = (story.caption || (hasMedia ? story.text : '') || '').trim();
  const centerCardText = !hasMedia ? story.text : '';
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
  }
  function handlePointerMove(e: React.PointerEvent) {
    if (dragStartRef.current === null) return;
    const dy = e.clientY - dragStartRef.current;
    if (dy < 0) setDragY(Math.max(-90, dy));
  }
  function handlePointerUp() {
    if (dragStartRef.current !== null && dragY <= -42) {
      setReplyOpen(true);
    }
    dragStartRef.current = null;
    setDragY(0);
  }

  function handleWheel(e: React.WheelEvent) {
    if (e.deltaY > 28 && !replyOpen) {
      setReplyOpen(true);
    }
  }

  return (
    <div
      onClick={onClose}
      className="anim-fade-in fixed inset-0 z-[75] flex items-center justify-center bg-black/92 p-4 backdrop-blur-md"
    >
      <audio ref={audioRef} loop />

      {/* Prev / Next arrows outside the 9:16 card */}
      {idx > 0 && (
        <button
          onClick={(e) => { e.stopPropagation(); setIdx((i) => Math.max(0, i - 1)); }}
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
        className="anim-scale-in relative flex aspect-[9/16] h-[88vh] max-h-[820px] w-[min(460px,92vw)] flex-col justify-between overflow-hidden rounded-2xl border border-white/15 bg-black shadow-2xl select-none transition-transform duration-150"
      >
        {/* Full-bleed Photo / Video / Official Social Embed Layer */}
        <div className="absolute inset-0 overflow-hidden bg-black">
          {(() => {
            const embed = parseSocialEmbed(story.media_url);
            if (embed) return <EmbedPlayer embed={embed} mode="story" />;
            return isVideo ? (
              <video
                key={story.media_url}
                src={story.media_url!}
                autoPlay
                loop
                muted={muted}
                playsInline
                className="h-full w-full object-cover"
              />
            ) : isImage ? (
              <img
                key={story.media_url}
                src={story.media_url!}
                alt={captionText || authorName}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className={`flex h-full w-full items-center justify-center bg-gradient-to-br p-8 text-center ${story.bg_gradient}`}>
                <p className="whitespace-pre-line text-xl font-bold leading-snug text-white">{centerCardText}</p>
              </div>
            );
          })()}
          {/* Top & Bottom subtle readability gradients leaving center 100% clear */}
          <div className="pointer-events-none absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-black/75 via-black/30 to-transparent" />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-48 bg-gradient-to-t from-black/88 via-black/45 to-transparent" />
        </div>

        {/* Top Chrome: Segmented Progress Bars + Author + Music Pill + Controls */}
        <div className="relative z-10 space-y-3 px-4 pt-3.5">
          <div className="flex gap-1">
            {stories.map((s, i) => (
              <button
                key={s.id}
                onClick={() => setIdx(i)}
                className="h-[3px] flex-1 overflow-hidden rounded-full bg-white/30"
              >
                <span
                  className="block h-full rounded-full bg-white transition-all duration-300"
                  style={{ width: i <= idx ? '100%' : '0%' }}
                />
              </button>
            ))}
          </div>

          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2.5">
              <Avatar
                initials={story.author_type === 'user' ? userProfile.avatar_initials : story.persona?.initials || 'DM'}
                gradient={story.author_type === 'user' ? userProfile.avatar_color : story.persona?.avatar_gradient}
                size="sm"
                className="!h-9 !w-9"
              />
              <div className="min-w-0 leading-tight">
                <div className="flex items-center gap-1.5">
                  <p className="truncate text-[13px] font-bold text-white drop-shadow">{authorName}</p>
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
                    {!muted && story.music_url && (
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
                title="Tutup"
              >
                <X className="h-4 w-4" />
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
            <p className="rounded-xl bg-black/45 px-3.5 py-2 text-[13px] leading-snug text-white backdrop-blur-sm">
              {captionText}
            </p>
          )}

          {!replyOpen ? (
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

      {idx < stories.length - 1 && (
        <button
          onClick={(e) => { e.stopPropagation(); setIdx((i) => Math.min(stories.length - 1, i + 1)); }}
          className="anim-btn-press ml-4 hidden h-11 w-11 items-center justify-center rounded-full bg-white/12 text-white hover:bg-white/20 sm:flex"
          title="Status berikutnya"
        >
          <ChevronRight className="h-6 w-6" />
        </button>
      )}
    </div>
  );
};
