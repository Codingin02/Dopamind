import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft, ArrowUp, AtSign, Bookmark, Camera, Check, ChevronDown, ChevronUp,
  Copy, Eye, EyeOff, ExternalLink, Heart, HeartOff, Image as ImageIcon, Link2,
  Loader2, MoreHorizontal, Pause, Play, PlusCircle, Repeat2, Search, Send,
  SlidersHorizontal, Smile, ThumbsDown, Trash2, UserPlus, Video, X,
} from 'lucide-react';
import { api, countdownLabel, formatCount, heatColor, heatLabel, timeAgo } from '../../lib/api';
import { MUSIC_LIBRARY, findMusicTrack } from '../../lib/music';
import { parseSocialEmbed } from '../../lib/embed';
import { openExternalSocialApp } from '../../lib/platform';
import type { AppKey, ChatThread, Persona, Post, PostComment, UserProfile } from '../../lib/types';
import { Avatar, PersonaTag } from '../../components/layout/Avatar';
import {
  ANIMATED_STICKERS, MediaPicker, StickerBubble, resolveAnimatedSticker,
  type AnimatedSticker,
} from '../../components/media/MediaPickers';
import { RichMessageBody } from '../../components/media/RichMessageBody';
import { EmbedPlayer } from '../../components/media/EmbedPlayer';

// ---------- Authentic TikTok 2026 SVG Icons ----------

export const TikTokLiveIcon: React.FC<{ className?: string }> = ({ className = 'h-[23px] w-[23px]' }) => (
  <svg viewBox="0 0 28 28" className={className} fill="none" aria-hidden="true">
    <path d="M10.2 4.5 14 8l3.8-3.5" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
    <rect x="3" y="8" width="22" height="15.5" rx="4.2" stroke="currentColor" strokeWidth="2.1" />
    <text x="14" y="18.6" textAnchor="middle" fill="currentColor" fontSize="7.4" fontWeight="900" fontFamily="system-ui, sans-serif" letterSpacing="-0.2">
      LIVE
    </text>
  </svg>
);

export const TikTokCommentBubbleIcon: React.FC<{ className?: string; active?: boolean }> = ({
  className = 'h-[30px] w-[30px]',
  active,
}) => (
  <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
    <path
      d="M16 4C8.9 4 3.5 8.9 3.5 15c0 3 1.4 5.7 3.7 7.7-.1 1.8-.9 3.7-2 5 2.4-.2 4.7-1.1 6.3-2.3 1.4.4 2.9.6 4.5.6 7.1 0 12.5-4.9 12.5-11S23.1 4 16 4Z"
      fill={active ? '#25f4ee' : '#ffffff'}
    />
    <circle cx="11" cy="15" r="1.9" fill="#121212" />
    <circle cx="16" cy="15" r="1.9" fill="#121212" />
    <circle cx="21" cy="15" r="1.9" fill="#121212" />
  </svg>
);

export const TikTokShareArrowIcon: React.FC<{ className?: string }> = ({ className = 'h-[30px] w-[30px]' }) => (
  <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
    <path
      d="M18.6 6.8c0-1 1.2-1.5 1.9-.8l8.8 8.4c.5.5.5 1.3 0 1.8l-8.8 8.4c-.7.7-1.9.2-1.9-.8v-4.2C11.4 19.6 6.6 22 4 26c.5-7.4 5-13.6 14.6-14.6V6.8Z"
      fill="#ffffff"
    />
  </svg>
);

export const TikTokPlusPill: React.FC<{ className?: string }> = ({ className = '' }) => (
  <span
    className={`relative inline-flex h-[28px] w-[44px] items-center justify-center rounded-[8px] bg-white text-black ${className}`}
    style={{ boxShadow: '-3px 0 0 #25f4ee, 3px 0 0 #fe2c55' }}
  >
    <svg viewBox="0 0 24 24" className="h-[19px] w-[19px]" fill="none" aria-hidden="true">
      <path d="M12 5v14M5 12h14" stroke="#000000" strokeWidth="2.8" strokeLinecap="round" />
    </svg>
  </span>
);

export const TikTokInboxIcon: React.FC<{ className?: string; active?: boolean }> = ({
  className = 'h-[23px] w-[23px]',
  active,
}) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
    <path
      d="M4.5 5.5A2.5 2.5 0 0 1 7 3h10a2.5 2.5 0 0 1 2.5 2.5v9A2.5 2.5 0 0 1 17 17h-5.2L7.5 20.8c-.6.5-1.5.1-1.5-.7V17a2.5 2.5 0 0 1-1.5-2.5v-9Z"
      fill={active ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinejoin="round"
    />
    <path
      d="M8.5 10h7"
      stroke={active ? '#000000' : 'currentColor'}
      strokeWidth="2"
      strokeLinecap="round"
    />
  </svg>
);

// ---------- Comment body parser (supports pure text, pure sticker, or text + sticker) ----------

export function parseCommentBody(raw: string): { text: string; stickerCode: string | null } {
  const s = String(raw || '').trim();
  if (!s) return { text: '', stickerCode: null };
  // Pure sticker code (supports stk:id and stk:giphy:id)
  if (/^stk:[a-z0-9:_-]+$/i.test(s) && resolveAnimatedSticker(s)) {
    return { text: '', stickerCode: s };
  }
  // Inline [stk:...] token
  const bracketMatch = s.match(/\[stk:([a-z0-9:_-]+)\]/i);
  if (bracketMatch && resolveAnimatedSticker(bracketMatch[1])) {
    const cleaned = s.replace(bracketMatch[0], '').trim();
    return { text: cleaned, stickerCode: `stk:${bracketMatch[1]}` };
  }
  // Last line `stk:...`
  const lines = s.split('\n');
  const last = lines[lines.length - 1]?.trim() || '';
  if (lines.length > 1 && /^stk:[a-z0-9:_-]+$/i.test(last) && resolveAnimatedSticker(last)) {
    return { text: lines.slice(0, -1).join('\n').trim(), stickerCode: last };
  }
  return { text: s, stickerCode: null };
}

const STICKER_SYNONYMS: Record<string, string[]> = {
  hai: ['tt_thanks', 'fn_happy', 'cat_happy'],
  halo: ['tt_thanks', 'fn_happy', 'cat_happy'],
  hi: ['tt_thanks', 'fn_happy', 'cat_happy'],
  wkwk: ['fn_laugh', 'cat_happy', 'fn_happy'],
  haha: ['fn_laugh', 'cat_happy'],
  ngakak: ['fn_laugh', 'fn_happy'],
  lucu: ['fn_laugh', 'fn_notfunny'],
  makasih: ['tt_thanks', 'tt_ty'],
  thanks: ['tt_thanks', 'tt_ty'],
  ty: ['tt_ty', 'tt_thanks'],
  keren: ['tt_cool', 'tt_slay', 'tt_gg'],
  mantap: ['tt_cool', 'tt_gg', 'tt_slay'],
  slay: ['tt_slay', 'tt_cool'],
  kaget: ['cat_shock', 'cat_syok', 'fn_wow', 'fn_noway'],
  wow: ['fn_wow', 'cat_shock'],
  syok: ['cat_syok', 'cat_shock', 'fn_noway'],
  serius: ['fn_seriously', 'fn_noway'],
  kucing: ['cat_shock', 'cat_happy', 'cat_vibe', 'cat_chill', 'cat_run', 'cat_syok'],
  santuy: ['cat_chill', 'cat_vibe'],
  kabur: ['cat_run'],
  joget: ['tt_dance', 'fn_happy', 'tt_vibe'],
  musik: ['tt_vibe', 'cat_vibe'],
  lagu: ['tt_vibe', 'cat_vibe'],
  facepalm: ['fn_facepalm'],
  duh: ['fn_facepalm', 'cat_syok'],
  gg: ['tt_gg', 'tt_cool'],
};

function matchLocalStickers(text: string): AnimatedSticker[] {
  const words = text.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return ANIMATED_STICKERS.slice(0, 10);
  const picked = new Set<string>();
  const out: AnimatedSticker[] = [];
  const push = (s: AnimatedSticker | undefined) => {
    if (s && !picked.has(s.id)) {
      picked.add(s.id);
      out.push(s);
    }
  };
  for (const w of words) {
    for (const [kw, ids] of Object.entries(STICKER_SYNONYMS)) {
      if (kw.includes(w) || w.includes(kw)) {
        ids.forEach((id) => push(ANIMATED_STICKERS.find((x) => x.id === id)));
      }
    }
    ANIMATED_STICKERS.forEach((s) => {
      if (s.label.toLowerCase().includes(w) || s.category.includes(w)) push(s);
    });
  }
  // Fill remaining slots with popular TikTok reactions so strip always looks alive
  ANIMATED_STICKERS.forEach((s) => {
    if (out.length < 10) push(s);
  });
  return out;
}

// ---------- Comment Sheet (Mobile bottom 63% / Desktop right split drawer) ----------

interface TikTokCommentSheetProps {
  post: Post;
  isMobile: boolean;
  userProfile: UserProfile;
  personas: Persona[];
  allPostsIndex: Post[];
  showSpoiler: boolean;
  onClose: () => void;
  onOpenSearch: (keyword: string) => void;
  onOpenUpload: () => void;
  onOpenPersonaProfile?: (personaId: string) => void;
  onOpenInternalPost?: (postId: string, app?: 'tiktoxin' | 'miragram', openComments?: boolean) => void;
  onOpenCommand: (tab?: 'mcp' | 'telemetry' | 'personas' | 'settings') => void;
  onRefreshPosts: () => void;
  onToast?: (msg: string) => void;
}

export const TikTokCommentSheet: React.FC<TikTokCommentSheetProps> = ({
  post,
  isMobile,
  userProfile,
  personas,
  allPostsIndex,
  showSpoiler,
  onClose,
  onOpenSearch,
  onOpenUpload,
  onOpenPersonaProfile,
  onOpenInternalPost,
  onOpenCommand,
  onRefreshPosts,
  onToast,
}) => {
  const [commentText, setCommentText] = useState('');
  const [replyTo, setReplyTo] = useState<PostComment | null>(null);
  const [commentSort, setCommentSort] = useState<'top' | 'new'>('top');
  const [showEgoNote, setShowEgoNote] = useState(false);
  const [commentPickerOpen, setCommentPickerOpen] = useState(false);
  const [mentionOpen, setMentionOpen] = useState(false);
  const [stickerStripForce, setStickerStripForce] = useState(false);
  const [pendingSticker, setPendingSticker] = useState<AnimatedSticker | null>(null);
  const [onlineSuggestions, setOnlineSuggestions] = useState<AnimatedSticker[]>([]);
  const [expandedParents, setExpandedParents] = useState<Record<string, boolean>>({});
  const [dislikedIds, setDislikedIds] = useState<Record<string, boolean>>({});
  const [hiddenIds, setHiddenIds] = useState<Record<string, boolean>>({});
  const [menuComment, setMenuComment] = useState<PostComment | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [toastLocal, setToastLocal] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const notify = (msg: string) => {
    setToastLocal(msg);
    window.setTimeout(() => setToastLocal((cur) => (cur === msg ? null : cur)), 1800);
    onToast?.(msg);
  };

  useEffect(() => {
    setReplyTo(null);
    setPendingSticker(null);
    setCommentPickerOpen(false);
    setMentionOpen(false);
    setMenuComment(null);
  }, [post.id]);

  // Debounced live sticker search when user types in comment box
  useEffect(() => {
    const q = commentText.trim();
    if (q.length < 2) {
      setOnlineSuggestions([]);
      return;
    }
    const timer = window.setTimeout(() => {
      api<{ ok: boolean; stickers: AnimatedSticker[] }>(`/api/stickers/search?q=${encodeURIComponent(q)}`)
        .then((res) => {
          if (Array.isArray(res.stickers)) setOnlineSuggestions(res.stickers.slice(0, 8));
        })
        .catch(() => {});
    }, 350);
    return () => window.clearTimeout(timer);
  }, [commentText]);

  const suggestedStickers = useMemo(() => {
    const local = matchLocalStickers(commentText);
    const seen = new Set(local.map((s) => s.id));
    const merged = [...local];
    for (const s of onlineSuggestions) {
      if (!seen.has(s.id)) {
        seen.add(s.id);
        merged.unshift(s);
      }
    }
    return merged.slice(0, 14);
  }, [commentText, onlineSuggestions]);

  const visibleComments = useMemo(
    () => post.comments.filter((c) => !hiddenIds[c.id]),
    [post.comments, hiddenIds]
  );

  const rootComments = useMemo(
    () =>
      visibleComments
        .filter((c) => !c.parent_id)
        .sort((a, b) =>
          commentSort === 'top'
            ? b.likes_count - a.likes_count || b.created_at - a.created_at
            : b.created_at - a.created_at
        ),
    [visibleComments, commentSort]
  );

  const childComments = (parentId: string) =>
    visibleComments
      .filter((c) => c.parent_id === parentId)
      .sort((a, b) => a.created_at - b.created_at);

  const searchKeyword = useMemo(() => {
    if (post.hashtags?.[0]) return post.hashtags[0];
    if (post.title) return post.title.split(/\s+/).slice(0, 3).join(' ');
    return post.domain_label || 'topik ini';
  }, [post.hashtags, post.title, post.domain_label]);

  const canSend = Boolean(commentText.trim() || pendingSticker);
  const showStickerStrip = commentText.trim().length > 0 || stickerStripForce;

  async function submitComment(e?: React.FormEvent) {
    e?.preventDefault();
    if (!canSend || submitting) return;
    setSubmitting(true);
    try {
      const txt = commentText.trim();
      const body =
        txt && pendingSticker
          ? `${txt}\nstk:${pendingSticker.id}`
          : pendingSticker
            ? `stk:${pendingSticker.id}`
            : txt;
      const parentId = replyTo?.parent_id || replyTo?.id || null;
      await api(`/api/posts/${post.id}/comments`, {
        method: 'POST',
        body: JSON.stringify({
          body,
          parent_id: parentId,
          reply_to_comment_id: replyTo?.id || null,
        }),
      });
      if (parentId) {
        setExpandedParents((prev) => ({ ...prev, [parentId]: true }));
      }
      setCommentText('');
      setPendingSticker(null);
      setReplyTo(null);
      setStickerStripForce(false);
      setCommentPickerOpen(false);
      onRefreshPosts();
    } finally {
      setSubmitting(false);
    }
  }

  async function likeComment(commentId: string) {
    await api(`/api/comments/${commentId}/like`, { method: 'POST' });
    onRefreshPosts();
  }

  async function deleteComment(c: PostComment) {
    setMenuComment(null);
    try {
      await api(`/api/comments/${c.id}`, { method: 'DELETE' });
      notify('Dihapus');
      onRefreshPosts();
    } catch {
      notify('Gagal menghapus komentar');
    }
  }

  async function repostComment(c: PostComment) {
    setMenuComment(null);
    try {
      await api(`/api/comments/${c.id}/repost`, { method: 'POST' });
      notify('Komentar diposting ulang');
      onRefreshPosts();
    } catch {
      notify('Gagal memposting ulang');
    }
  }

  function saveStickerLocally(stickerCode: string) {
    try {
      const raw = localStorage.getItem('dm_saved_stickers');
      const arr: string[] = raw ? JSON.parse(raw) : [];
      if (!arr.includes(stickerCode)) {
        arr.unshift(stickerCode);
        localStorage.setItem('dm_saved_stickers', JSON.stringify(arr.slice(0, 60)));
      }
    } catch {}
    setMenuComment(null);
    notify('Stiker disimpan');
  }

  const menuParsed = menuComment ? parseCommentBody(menuComment.body) : null;

  return (
    <aside
      className={
        isMobile
          ? 'relative flex h-[63%] w-full shrink-0 flex-col overflow-hidden rounded-t-[18px] border-t border-white/[0.08] bg-[#121212] text-white'
          : 'anim-slide-right relative flex w-[310px] xl:w-[368px] shrink-0 min-h-0 flex-col overflow-hidden rounded-2xl border border-white/[0.12] bg-[#121212] text-white'
      }
    >
      {/* Top clickable Cari bar (TikTok 2026 f_019) */}
      <div className="flex items-center justify-between gap-2 px-4 pt-2.5 pb-1">
        <button
          type="button"
          onClick={() => onOpenSearch(searchKeyword)}
          className="flex min-w-0 items-center gap-1.5 text-left text-[12.5px] text-white/60 hover:text-white"
        >
          <span className="shrink-0">Cari:</span>
          <span className="inline-flex min-w-0 items-center gap-1 truncate font-semibold text-[#708dff]">
            <span className="truncate">{searchKeyword}</span>
            <Search className="h-3 w-3 shrink-0" />
          </span>
        </button>
        <button
          type="button"
          onClick={onClose}
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/[0.08] text-white/80 hover:bg-white/20"
          aria-label="Tutup komentar"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Centered count + sort toggle */}
      <div className="relative flex items-center justify-center border-b border-white/[0.07] px-4 pb-2.5">
        <button
          type="button"
          onClick={() => setCommentSort((s) => (s === 'top' ? 'new' : 'top'))}
          className="inline-flex items-center gap-1.5 text-[13.5px] font-bold text-white"
          title="Urutkan komentar"
        >
          <span>{post.comments_count} komentar</span>
          <SlidersHorizontal className="h-3.5 w-3.5 text-white/65" />
        </button>
        <span className="absolute right-4 text-[10.5px] text-white/45">
          {commentSort === 'top' ? 'Teratas' : 'Terbaru'}
        </span>
      </div>

      {/* Optional subtle spoiler/ego bar when Spoiler Tags enabled in Settings */}
      {showSpoiler && (
        <div className="flex items-center justify-between border-b border-white/[0.07] px-4 py-1.5 text-[11px] text-[#8a8b91]">
          <span className="inline-flex items-center gap-1.5">
            <Eye className="h-3 w-3" /> {formatCount(post.views_count)} views
            <span className={`ml-1 rounded-full border px-1.5 py-[0.5px] text-[9px] font-semibold ${heatColor(post.ego_heat)}`}>
              {heatLabel(post.ego_heat)} {post.ego_heat}
            </span>
          </span>
          <button type="button" onClick={() => setShowEgoNote((v) => !v)} className="hover:text-white">
            {showEgoNote ? 'Tutup' : 'Sinyal'}
          </button>
        </div>
      )}

      {showSpoiler && showEgoNote && post.psych_pattern_labels.length > 0 && (
        <div className="flex flex-wrap gap-1.5 border-b border-white/[0.07] px-4 py-2">
          {post.psych_pattern_labels.map((lbl) => (
            <span key={lbl} className="rounded-xl bg-white/[0.07] px-2 py-0.5 text-[10px] text-white/75">
              {lbl}
            </span>
          ))}
        </div>
      )}

      {showSpoiler && post.mcp_status === 'pending' && (
        <button
          type="button"
          onClick={() => onOpenCommand('mcp')}
          className="mx-4 mt-2.5 rounded-xl border border-white/10 bg-white/[0.05] px-3 py-1.5 text-left text-[11px] text-[#25f4ee] hover:bg-white/[0.08]"
        >
          Menunggu balasan via MCP →
        </button>
      )}

      {showSpoiler && post.scheduled_count > 0 && post.next_delivery_at && (
        <div className="mx-4 mt-2 rounded-xl bg-amber-500/10 px-3 py-1.5 text-[11px] text-amber-200">
          {post.scheduled_count} reaksi masuk {countdownLabel(post.next_delivery_at)}
        </div>
      )}

      {/* Comment list */}
      <div className="flex-1 min-h-0 overflow-y-auto scroll-safe px-4 py-3 space-y-3.5">
        {rootComments.length === 0 ? (
          <p className="py-12 text-center text-[13px] text-white/45">
            Jadilah yang pertama berkomentar.
          </p>
        ) : (
          rootComments.map((c) => {
            const replies = childComments(c.id);
            const isExpanded = Boolean(expandedParents[c.id]);
            return (
              <div key={c.id} className="space-y-2.5">
                <TikTok26CommentRow
                  comment={c}
                  post={post}
                  showSpoiler={showSpoiler}
                  userHandle={userProfile.handle}
                  userInitials={userProfile.avatar_initials}
                  userGradient={userProfile.avatar_color}
                  postsIndex={allPostsIndex}
                  disliked={Boolean(dislikedIds[c.id])}
                  onOpenInternalPost={onOpenInternalPost}
                  onLike={() => likeComment(c.id)}
                  onDislike={() => setDislikedIds((prev) => ({ ...prev, [c.id]: !prev[c.id] }))}
                  onReply={() => {
                    setReplyTo(c);
                    inputRef.current?.focus();
                  }}
                  onOpenMenu={() => setMenuComment(c)}
                  onOpenPersonaProfile={onOpenPersonaProfile}
                />

                {replies.length > 0 && !isExpanded && (
                  <button
                    type="button"
                    onClick={() => setExpandedParents((prev) => ({ ...prev, [c.id]: true }))}
                    className="ml-11 inline-flex items-center gap-1.5 text-[12px] font-semibold text-[#8a8b91] hover:text-white"
                  >
                    <span className="h-[1px] w-5 bg-white/25" />
                    <span>Lihat {replies.length} balasan</span>
                    <ChevronDown className="h-3.5 w-3.5" />
                  </button>
                )}

                {replies.length > 0 && isExpanded && (
                  <div className="ml-11 space-y-2.5">
                    {replies.map((r) => (
                      <TikTok26CommentRow
                        key={r.id}
                        comment={r}
                        post={post}
                        showSpoiler={showSpoiler}
                        userHandle={userProfile.handle}
                        userInitials={userProfile.avatar_initials}
                        userGradient={userProfile.avatar_color}
                        postsIndex={allPostsIndex}
                        disliked={Boolean(dislikedIds[r.id])}
                        onOpenInternalPost={onOpenInternalPost}
                        onLike={() => likeComment(r.id)}
                        onDislike={() => setDislikedIds((prev) => ({ ...prev, [r.id]: !prev[r.id] }))}
                        onReply={() => {
                          setReplyTo(r);
                          inputRef.current?.focus();
                        }}
                        onOpenMenu={() => setMenuComment(r)}
                        onOpenPersonaProfile={onOpenPersonaProfile}
                        compact
                      />
                    ))}
                    <button
                      type="button"
                      onClick={() => setExpandedParents((prev) => ({ ...prev, [c.id]: false }))}
                      className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-[#8a8b91] hover:text-white"
                    >
                      <span>Sembunyikan</span>
                      <ChevronUp className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Live Keyword Sticker Suggestion Strip (sheet_02 - sheet_03) */}
      {showStickerStrip && (
        <div className="flex h-[68px] shrink-0 items-center gap-2 overflow-x-auto no-scrollbar border-t border-white/[0.08] bg-[#18181b] px-3 py-1.5">
          {suggestedStickers.map((stk) => {
            const active = pendingSticker?.id === stk.id;
            return (
              <button
                key={stk.id}
                type="button"
                onClick={() => setPendingSticker(active ? null : stk)}
                title={stk.label}
                className={`relative h-[54px] w-[54px] shrink-0 rounded-xl p-1 transition ${
                  active ? 'bg-[#fe2c55]/25 ring-2 ring-[#fe2c55]' : 'bg-white/[0.06] hover:bg-white/[0.12]'
                }`}
              >
                <img src={stk.url} alt={stk.label} className="h-full w-full object-contain" loading="lazy" />
              </button>
            );
          })}
        </div>
      )}

      {/* Quick Emoji Row */}
      {!showStickerStrip && (
        <div className="flex shrink-0 items-center justify-around border-t border-white/[0.07] bg-[#121212] px-2 py-1.5">
          {['😂', '😭', '😍', '🔥', '💀', '🙏', '👏', '❤️'].map((em) => (
            <button
              key={em}
              type="button"
              onClick={() => {
                setCommentText((prev) => prev + em);
                inputRef.current?.focus();
              }}
              className="rounded-lg px-1.5 py-0.5 text-[20px] transition active:scale-90 hover:bg-white/10"
            >
              {em}
            </button>
          ))}
        </div>
      )}

      {/* @Mention chip strip */}
      {mentionOpen && (
        <div className="flex shrink-0 items-center gap-1.5 overflow-x-auto no-scrollbar border-t border-white/[0.07] bg-[#18181b] px-3 py-2">
          {personas.slice(0, 12).map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => {
                setCommentText((t) => `${t}${t && !t.endsWith(' ') ? ' ' : ''}@${p.handle} `);
                setMentionOpen(false);
                inputRef.current?.focus();
              }}
              className="shrink-0 rounded-full bg-white/10 px-2.5 py-1 text-[11.5px] font-semibold text-white hover:bg-white/20"
            >
              @{p.handle}
            </button>
          ))}
        </div>
      )}

      {/* Sticky Composer Bar */}
      <form onSubmit={submitComment} className="relative shrink-0 bg-[#121212] px-3 pt-2 pb-safe">
        {replyTo && (
          <div className="mb-1.5 flex items-center justify-between px-1 text-[11px] text-white/60">
            <span>Membalas @{replyTo.persona?.handle || userProfile.handle}</span>
            <button type="button" onClick={() => setReplyTo(null)} className="font-semibold text-[#fe2c55]">
              Batal
            </button>
          </div>
        )}

        {/* Attached pending sticker preview card (exact sheet_03!) */}
        {pendingSticker && (
          <div className="mb-2 ml-10 inline-flex items-start gap-1">
            <div className="relative h-[60px] w-[60px] rounded-xl border border-white/15 bg-white/[0.08] p-1">
              <img src={pendingSticker.url} alt={pendingSticker.label} className="h-full w-full object-contain" />
              <button
                type="button"
                onClick={() => setPendingSticker(null)}
                className="absolute -top-1.5 -right-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-zinc-800 text-white ring-1 ring-white/20"
                aria-label="Hapus stiker"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          </div>
        )}

        <div className="flex items-center gap-2">
          <Avatar
            initials={userProfile.avatar_initials}
            gradient={userProfile.avatar_color}
            size="xs"
            className="!h-8 !w-8 shrink-0 !text-[10px]"
          />
          <div className="relative flex min-h-[40px] flex-1 items-center gap-1.5 rounded-full bg-white/[0.09] px-3.5">
            <input
              ref={inputRef}
              value={commentText}
              onChange={(e) => setCommentText(e.target.value)}
              placeholder="Tambahkan komentar..."
              className="min-w-0 flex-1 bg-transparent text-[13.5px] text-white placeholder-white/45 outline-none"
            />
            <button
              type="button"
              onClick={() => setStickerStripForce((v) => !v)}
              className={`rounded p-0.5 transition ${stickerStripForce ? 'text-[#25f4ee]' : 'text-white/60 hover:text-white'}`}
              title="Saran stiker cepat"
            >
              <ImageIcon className="h-[18px] w-[18px]" />
            </button>
            <button
              type="button"
              onClick={() => setMentionOpen((v) => !v)}
              className={`rounded p-0.5 transition ${mentionOpen ? 'text-[#25f4ee]' : 'text-white/60 hover:text-white'}`}
              title="Sebut orang (@)"
            >
              <AtSign className="h-[18px] w-[18px]" />
            </button>
            <button
              type="button"
              onClick={() => setCommentPickerOpen((v) => !v)}
              className={`rounded p-0.5 transition ${commentPickerOpen ? 'text-[#fe2c55]' : 'text-white/60 hover:text-white'}`}
              title="Emoji & Stiker"
            >
              <Smile className="h-[18px] w-[18px]" />
            </button>

            {commentPickerOpen && (
              <div className="absolute right-0 bottom-12 z-40">
                <MediaPicker
                  platform="tiktoxin"
                  defaultTab="sticker"
                  onEmoji={(em) => setCommentText((t) => t + em)}
                  onSticker={(stickerId) => {
                    const resolved = resolveAnimatedSticker(stickerId);
                    if (resolved) setPendingSticker(resolved);
                    setCommentPickerOpen(false);
                  }}
                />
              </div>
            )}
          </div>

          {canSend && (
            <button
              type="submit"
              disabled={submitting}
              className="flex h-[34px] w-[38px] shrink-0 items-center justify-center rounded-full bg-[#fe2c55] text-white transition active:scale-95 disabled:opacity-50"
              aria-label="Kirim komentar"
            >
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowUp className="h-[18px] w-[18px] stroke-[2.8]" />}
            </button>
          )}
        </div>
      </form>

      {/* Centered dark toast (e.g. "Dihapus") */}
      {toastLocal && (
        <div className="pointer-events-none fixed left-1/2 top-1/2 z-[90] -translate-x-1/2 -translate-y-1/2 rounded-xl bg-black/88 px-5 py-2.5 text-[13px] font-semibold text-white shadow-2xl backdrop-blur">
          {toastLocal}
        </div>
      )}

      {/* Long-press / ... Context Action Menu (exact f_036 3 stacked cards) */}
      {menuComment && (
        <div
          onClick={() => setMenuComment(null)}
          className="anim-fade-in fixed inset-0 z-[85] flex items-center justify-center bg-black/68 p-6 backdrop-blur-[2px]"
        >
          <div onClick={(e) => e.stopPropagation()} className="anim-scale-in w-full max-w-[300px] space-y-2.5">
            {/* Card 1: Repost comment */}
            <div className="overflow-hidden rounded-2xl bg-[#1f1f23] shadow-2xl">
              <button
                type="button"
                onClick={() => repostComment(menuComment)}
                className="flex w-full items-center gap-3 px-4 py-3.5 text-left text-[14px] font-semibold text-white hover:bg-white/[0.06]"
              >
                <Repeat2 className="h-[19px] w-[19px] text-white/90" />
                <span>Posting ulang komentar ini</span>
              </button>
            </div>

            {/* Card 2: Delete (own comment only) */}
            {menuComment.author_type === 'user' && (
              <div className="overflow-hidden rounded-2xl bg-[#1f1f23] shadow-2xl">
                <button
                  type="button"
                  onClick={() => deleteComment(menuComment)}
                  className="flex w-full items-center gap-3 px-4 py-3.5 text-left text-[14px] font-semibold text-rose-400 hover:bg-rose-500/10"
                >
                  <Trash2 className="h-[19px] w-[19px]" />
                  <span>Hapus</span>
                </button>
              </div>
            )}

            {/* Card 3: Grouped utility actions */}
            <div className="divide-y divide-white/[0.08] overflow-hidden rounded-2xl bg-[#1f1f23] shadow-2xl">
              <button
                type="button"
                onClick={() => {
                  const textToCopy = menuParsed?.text || menuComment.body;
                  navigator.clipboard?.writeText(textToCopy).catch(() => {});
                  setMenuComment(null);
                  notify('Tersalin');
                }}
                className="flex w-full items-center gap-3 px-4 py-3.5 text-left text-[14px] font-medium text-white hover:bg-white/[0.06]"
              >
                <Copy className="h-[18px] w-[18px] text-white/85" />
                <span>Salin</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuComment(null);
                  onOpenUpload();
                }}
                className="flex w-full items-center gap-3 px-4 py-3.5 text-left text-[14px] font-medium text-white hover:bg-white/[0.06]"
              >
                <Video className="h-[18px] w-[18px] text-white/85" />
                <span>Balas dengan video</span>
              </button>
              {menuParsed?.stickerCode && (
                <button
                  type="button"
                  onClick={() => saveStickerLocally(menuParsed.stickerCode!)}
                  className="flex w-full items-center gap-3 px-4 py-3.5 text-left text-[14px] font-medium text-white hover:bg-white/[0.06]"
                >
                  <Bookmark className="h-[18px] w-[18px] text-white/85" />
                  <span>Simpan stiker</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setHiddenIds((prev) => ({ ...prev, [menuComment.id]: true }));
                  setMenuComment(null);
                  notify('Komentar disembunyikan');
                }}
                className="flex w-full items-center gap-3 px-4 py-3.5 text-left text-[14px] font-medium text-white/85 hover:bg-white/[0.06]"
              >
                <EyeOff className="h-[18px] w-[18px] text-white/75" />
                <span>Sembunyikan</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </aside>
  );
};

const TikTok26CommentRow: React.FC<{
  comment: PostComment;
  post: Post;
  showSpoiler: boolean;
  userHandle: string;
  userInitials: string;
  userGradient: string;
  postsIndex: Post[];
  disliked: boolean;
  onOpenInternalPost?: (postId: string, app?: 'tiktoxin' | 'miragram', openComments?: boolean) => void;
  onLike: () => void;
  onDislike: () => void;
  onReply: () => void;
  onOpenMenu: () => void;
  onOpenPersonaProfile?: (personaId: string) => void;
  compact?: boolean;
}> = ({
  comment, post, showSpoiler, userHandle, userInitials, userGradient, postsIndex,
  disliked, onOpenInternalPost, onLike, onDislike, onReply, onOpenMenu, onOpenPersonaProfile, compact,
}) => {
  const pressTimerRef = useRef<number | null>(null);
  const isPersona = comment.author_type === 'persona' && comment.persona;
  const isCreator =
    (post.author_type === 'persona' && comment.persona_id && comment.persona_id === post.author_persona_id) ||
    (post.author_type === 'user' && comment.author_type === 'user');
  const { text, stickerCode } = parseCommentBody(comment.body);

  const startPress = () => {
    pressTimerRef.current = window.setTimeout(() => {
      onOpenMenu();
    }, 420);
  };
  const cancelPress = () => {
    if (pressTimerRef.current !== null) {
      window.clearTimeout(pressTimerRef.current);
      pressTimerRef.current = null;
    }
  };

  return (
    <div
      onPointerDown={startPress}
      onPointerUp={cancelPress}
      onPointerCancel={cancelPress}
      onPointerLeave={cancelPress}
      onContextMenu={(e) => {
        e.preventDefault();
        onOpenMenu();
      }}
      className="group flex items-start gap-2.5 select-none"
    >
      <button
        type="button"
        onClick={() => isPersona && onOpenPersonaProfile?.(comment.persona!.id)}
        className="shrink-0"
      >
        <Avatar
          initials={isPersona ? comment.persona!.initials : userInitials}
          gradient={isPersona ? comment.persona!.avatar_gradient : userGradient}
          size="xs"
          className={compact ? '!h-6 !w-6 !text-[9px]' : '!h-[34px] !w-[34px] !text-[11px]'}
        />
      </button>

      <div className="min-w-0 flex-1 space-y-0.5">
        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            onClick={() => isPersona && onOpenPersonaProfile?.(comment.persona!.id)}
            className={`text-[12.5px] font-semibold text-[#8a8b91] ${isPersona && onOpenPersonaProfile ? 'hover:underline' : ''}`}
          >
            {isPersona ? comment.persona!.display_name : userHandle}
          </button>
          {isCreator && (
            <span className="text-[11px] font-bold text-[#25f4ee]">· Pencipta</span>
          )}
          <PersonaTag persona={comment.persona} psychTag={comment.psych_tag} showSpoiler={showSpoiler} />
        </div>

        {text && (
          <div className={`${compact ? 'text-[13px]' : 'text-[13.5px]'} leading-snug text-[#f1f1f2]`}>
            <RichMessageBody text={text} postsIndex={postsIndex} onOpenInternalPost={onOpenInternalPost} compact />
          </div>
        )}

        {stickerCode && (
          <div className="pt-1">
            <StickerBubble code={stickerCode} compact={false} />
          </div>
        )}

        <div className="flex items-center gap-4 pt-1 text-[11.5px] text-[#8a8b91]">
          <span>{timeAgo(comment.created_at)}</span>
          <button type="button" onClick={onReply} className="font-semibold hover:text-white">
            Balas
          </button>
          <button
            type="button"
            onClick={onOpenMenu}
            className="opacity-60 hover:opacity-100 hover:text-white"
            aria-label="Opsi komentar"
            title="Opsi komentar"
          >
            <MoreHorizontal className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Right side: Heart + count + Dislike (f_034) */}
      <div className="flex shrink-0 items-start gap-2.5 pt-2 text-[#8a8b91]">
        <button type="button" onClick={onLike} className="flex flex-col items-center gap-0.5 hover:text-[#fe2c55]">
          <Heart className={`h-[16px] w-[16px] ${comment.user_liked ? 'fill-[#fe2c55] text-[#fe2c55]' : ''}`} />
          <span className="text-[11px] tabular-nums leading-none">{comment.likes_count || ''}</span>
        </button>
        <button
          type="button"
          onClick={onDislike}
          className={`pt-[1px] hover:text-white ${disliked ? 'text-white' : 'text-[#8a8b91]'}`}
          aria-label="Tidak suka komentar"
        >
          <ThumbsDown className={`h-[14px] w-[14px] ${disliked ? 'fill-white/80' : ''}`} />
        </button>
      </div>
    </div>
  );
};

// ---------- Share Sheet "Kirim ke" (exact f_121 / f_123 3-row dark sheet) ----------

interface TikTokShareSheetProps {
  post: Post | null;
  threads: ChatThread[];
  personas: Persona[];
  onClose: () => void;
  onSharedToThread: (threadId: string) => void;
  onOpenRepost: (post: Post) => void;
  onOpenChatarsisShare: (post: Post) => void;
  onNotInterested: (post: Post) => void;
  onAddToStory: (post: Post) => void;
  onToggleSave: (post: Post) => void;
  onSwitchApp: (app: AppKey) => void;
  onOpenCommand: (tab?: 'mcp' | 'telemetry' | 'personas' | 'settings') => void;
  onToast?: (msg: string) => void;
}

export const TikTokShareSheet: React.FC<TikTokShareSheetProps> = ({
  post,
  threads,
  personas,
  onClose,
  onSharedToThread,
  onOpenRepost,
  onOpenChatarsisShare,
  onNotInterested,
  onAddToStory,
  onToggleSave,
  onSwitchApp,
  onOpenCommand,
  onToast,
}) => {
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [sentIds, setSentIds] = useState<string[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    setSentIds([]);
    setQuery('');
    setSearchOpen(false);
  }, [post?.id]);

  const contacts = useMemo(() => {
    const seenPersona = new Set<string>();
    const list: { key: string; name: string; initials: string; gradient: string; threadId?: string; personaId?: string }[] = [];
    for (const t of threads) {
      if (t.persona_id) seenPersona.add(t.persona_id);
      list.push({
        key: t.id,
        name: t.title,
        initials: t.initials,
        gradient: t.avatar_gradient,
        threadId: t.id,
        personaId: t.persona_id || undefined,
      });
    }
    for (const p of personas) {
      if (seenPersona.has(p.id)) continue;
      list.push({
        key: p.id,
        name: p.display_name,
        initials: p.initials,
        gradient: p.avatar_gradient,
        personaId: p.id,
      });
    }
    if (!query.trim()) return list.slice(0, 14);
    const q = query.toLowerCase();
    return list.filter((c) => c.name.toLowerCase().includes(q));
  }, [threads, personas, query]);

  if (!post) return null;

  const embed = parseSocialEmbed(post.media_urls[0]);

  async function sendToContact(c: (typeof contacts)[number]) {
    if (!post || sentIds.includes(c.key) || busyId) return;
    setBusyId(c.key);
    try {
      let tid = c.threadId;
      if (!tid && c.personaId) {
        const res = await api<{ thread_id: string }>('/api/chats/direct', {
          method: 'POST',
          body: JSON.stringify({ persona_id: c.personaId, app: 'tiktoxin' }),
        });
        tid = res.thread_id;
      }
      if (!tid) return;
      await api(`/api/posts/${post.id}/interact`, {
        method: 'POST',
        body: JSON.stringify({ action: 'share', thread_id: tid, note: '' }),
      });
      setSentIds((prev) => [...prev, c.key]);
      onSharedToThread(tid);
      onToast?.(`Terkirim ke ${c.name}`);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div
      onClick={onClose}
      className="anim-fade-in fixed inset-0 z-[78] flex items-end justify-center bg-black/65 backdrop-blur-[1.5px] sm:items-center sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="anim-slide-up w-full overflow-hidden rounded-t-3xl border-t border-white/10 bg-[#18181b] pb-safe text-white sm:max-w-[440px] sm:rounded-3xl sm:border"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 pt-3.5 pb-2">
          <button
            type="button"
            onClick={() => setSearchOpen((v) => !v)}
            className="flex h-8 w-8 items-center justify-center rounded-full text-white/80 hover:bg-white/10"
            aria-label="Cari teman"
          >
            <Search className="h-[19px] w-[19px]" />
          </button>
          <h3 className="text-[15px] font-bold">Kirim ke</h3>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-full text-white/80 hover:bg-white/10"
            aria-label="Tutup"
          >
            <X className="h-[20px] w-[20px]" />
          </button>
        </div>

        {searchOpen && (
          <div className="px-4 pb-2">
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari nama teman..."
              className="h-9 w-full rounded-xl bg-white/[0.08] px-3 text-[13px] text-white placeholder-white/45 outline-none"
            />
          </div>
        )}

        {/* Row 1: Friend DM Avatars */}
        <div className="flex items-start gap-3 overflow-x-auto no-scrollbar px-4 py-3">
          {contacts.map((c) => {
            const done = sentIds.includes(c.key);
            return (
              <button
                key={c.key}
                type="button"
                onClick={() => sendToContact(c)}
                className="flex w-[62px] shrink-0 flex-col items-center gap-1.5 text-center"
              >
                <div className="relative">
                  <Avatar initials={c.initials} gradient={c.gradient} size="md" className="!h-[52px] !w-[52px] !text-sm" />
                  {done && (
                    <span className="absolute -right-0.5 -bottom-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-[#21c063] text-black ring-2 ring-[#18181b]">
                      <Check className="h-3 w-3 stroke-[3]" />
                    </span>
                  )}
                  {busyId === c.key && (
                    <span className="absolute inset-0 flex items-center justify-center rounded-full bg-black/50">
                      <Loader2 className="h-4 w-4 animate-spin text-white" />
                    </span>
                  )}
                </div>
                <span className="line-clamp-2 text-[11px] leading-tight text-white/85">{c.name.split(' ')[0]}</span>
              </button>
            );
          })}
        </div>

        <div className="mx-4 h-px bg-white/[0.08]" />

        {/* Row 2: Colored Circular Platform Actions */}
        <div className="flex items-start gap-4 overflow-x-auto no-scrollbar px-4 py-3.5">
          {[
            {
              id: 'repost',
              label: 'Posting ulang',
              bg: 'bg-[#face15] text-black',
              icon: Repeat2,
              action: () => {
                onClose();
                onOpenRepost(post);
              },
            },
            {
              id: 'chatarsis',
              label: 'Chatarsis',
              bg: 'bg-[#25d366] text-white',
              icon: Send,
              action: () => {
                onClose();
                onOpenChatarsisShare(post);
              },
            },
            {
              id: 'copy',
              label: 'Salin Tautan',
              bg: 'bg-[#3b82f6] text-white',
              icon: Link2,
              action: () => {
                navigator.clipboard?.writeText(`dopamind://tiktoxin/post/${post.id}`).catch(() => {});
                onToast?.('Tautan disalin');
                onClose();
              },
            },
            {
              id: 'status',
              label: 'Status',
              bg: 'bg-[#21c063] text-white',
              icon: Repeat2,
              action: async () => {
                await api(`/api/posts/${post.id}/repost-to-status`, { method: 'POST', body: JSON.stringify({}) }).catch(() => {});
                onToast?.('Dibagikan ke Status Chatarsis');
                onClose();
              },
            },
            {
              id: 'miragram',
              label: 'Miragram',
              bg: 'bg-[#fe2c55] text-white',
              icon: Camera,
              action: () => {
                onClose();
                onSwitchApp('miragram');
              },
            },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={item.action}
                className="flex w-[62px] shrink-0 flex-col items-center gap-1.5 text-center active:scale-95"
              >
                <span className={`flex h-[50px] w-[50px] items-center justify-center rounded-full ${item.bg}`}>
                  <Icon className="h-[22px] w-[22px]" />
                </span>
                <span className="text-[11px] leading-tight text-white/85">{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* Row 3: Dark Utility Circles */}
        <div className="flex items-start gap-4 overflow-x-auto no-scrollbar px-4 pb-4 pt-1">
          {[
            {
              id: 'not_interested',
              label: 'Tidak tertarik',
              icon: HeartOff,
              active: false,
              action: () => {
                onClose();
                onNotInterested(post);
              },
            },
            {
              id: 'to_story',
              label: 'Ke Story',
              icon: PlusCircle,
              active: false,
              action: () => {
                onClose();
                onAddToStory(post);
              },
            },
            {
              id: 'save',
              label: post.saved ? 'Tersimpan' : 'Simpan',
              icon: Bookmark,
              active: Boolean(post.saved),
              action: () => {
                onToggleSave(post);
                onClose();
              },
            },
            {
              id: 'ego',
              label: 'Cermin Ego',
              icon: Eye,
              active: false,
              action: () => {
                onClose();
                onOpenCommand('telemetry');
              },
            },
            ...(embed
              ? [
                  {
                    id: 'source',
                    label: 'Sumber',
                    icon: ExternalLink,
                    active: false,
                    action: () => {
                      openExternalSocialApp(embed.originalUrl);
                      onClose();
                    },
                  },
                ]
              : []),
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={item.action}
                className="flex w-[62px] shrink-0 flex-col items-center gap-1.5 text-center active:scale-95"
              >
                <span className="flex h-[50px] w-[50px] items-center justify-center rounded-full bg-[#27272a] text-white">
                  <Icon className={`h-[21px] w-[21px] ${item.active ? 'fill-[#face15] text-[#face15]' : ''}`} />
                </span>
                <span className="text-[11px] leading-tight text-white/80">{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};

// ---------- Sound / Audio Page (exact f_087 / f_132) ----------

interface TikTokSoundPageProps {
  musicTitle: string;
  musicUrl: string | null;
  authorName: string;
  posts: Post[];
  userProfile: UserProfile;
  onClose: () => void;
  onSelectPost: (post: Post) => void;
  onPostToStory: (sound: { title: string; url: string | null }) => void;
  onUseSound: (sound: { title: string; url: string | null }) => void;
  onToast?: (msg: string) => void;
}

export const TikTokSoundPage: React.FC<TikTokSoundPageProps> = ({
  musicTitle,
  musicUrl,
  authorName,
  posts,
  userProfile,
  onClose,
  onSelectPost,
  onPostToStory,
  onUseSound,
  onToast,
}) => {
  const audioRef = useRef<HTMLAudioElement>(null);
  const resolvedUrl = musicUrl || findMusicTrack(musicUrl, musicTitle)?.url || MUSIC_LIBRARY[0].url;
  const [playing, setPlaying] = useState(false);
  const [saved, setSaved] = useState(() => {
    try {
      const raw = localStorage.getItem('dm_saved_sounds');
      const arr: string[] = raw ? JSON.parse(raw) : [];
      return arr.includes(musicTitle);
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const a = audioRef.current;
    if (!a) return;
    a.volume = 0.5;
    a.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
    return () => {
      a.pause();
    };
  }, [resolvedUrl]);

  const togglePlay = () => {
    const a = audioRef.current;
    if (!a) return;
    if (a.paused) {
      a.play().then(() => setPlaying(true)).catch(() => {});
    } else {
      a.pause();
      setPlaying(false);
    }
  };

  const toggleSave = () => {
    const next = !saved;
    setSaved(next);
    try {
      const raw = localStorage.getItem('dm_saved_sounds');
      const arr: string[] = raw ? JSON.parse(raw) : [];
      const updated = next ? [musicTitle, ...arr.filter((x) => x !== musicTitle)] : arr.filter((x) => x !== musicTitle);
      localStorage.setItem('dm_saved_sounds', JSON.stringify(updated.slice(0, 80)));
    } catch {}
    onToast?.(next ? 'Suara disimpan ke Favorit' : 'Dihapus dari Favorit');
  };

  const orderedPosts = useMemo(() => {
    const key = musicTitle.toLowerCase().trim();
    const matching = posts.filter((p) => (p.music_title || '').toLowerCase().includes(key));
    const rest = posts.filter((p) => !matching.some((m) => m.id === p.id));
    return [...matching, ...rest].slice(0, 30);
  }, [posts, musicTitle]);

  return (
    <div className="anim-fade-in fixed inset-0 z-[72] flex flex-col bg-black text-white pt-safe">
      <audio ref={audioRef} src={resolvedUrl} loop preload="auto" />

      {/* Top bar */}
      <div className="flex h-[48px] shrink-0 items-center justify-between px-3">
        <button
          type="button"
          onClick={onClose}
          className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-white/10"
          aria-label="Kembali"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              navigator.clipboard?.writeText(musicTitle).catch(() => {});
              onToast?.('Judul audio disalin');
            }}
            className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-white/10"
            aria-label="Bagikan suara"
          >
            <TikTokShareArrowIcon className="h-5 w-5" />
          </button>
        </div>
      </div>

      {/* Scrollable hero + 3-column grid */}
      <div className="flex-1 min-h-0 overflow-y-auto scroll-safe pb-24">
        <div className="flex flex-col items-center px-6 pt-3 pb-6 text-center">
          <button
            type="button"
            onClick={togglePlay}
            className="relative flex h-[92px] w-[92px] items-center justify-center rounded-full bg-gradient-to-br from-zinc-700 via-zinc-900 to-black ring-2 ring-white/20 shadow-2xl"
            aria-label={playing ? 'Jeda suara' : 'Putar suara'}
          >
            <div className={`absolute inset-1.5 rounded-full border border-white/15 bg-gradient-to-tr from-[#fe2c55]/35 via-zinc-900 to-[#25f4ee]/35 animate-tt-disc ${!playing ? 'animate-tt-disc-paused' : ''}`} />
            <span className="relative z-10 flex h-10 w-10 items-center justify-center rounded-full bg-black/55 backdrop-blur-sm">
              {playing ? <Pause className="h-5 w-5 fill-white" /> : <Play className="ml-0.5 h-5 w-5 fill-white" />}
            </span>
          </button>

          <h2 className="mt-3.5 line-clamp-2 max-w-[300px] text-[18px] font-extrabold leading-snug">
            {musicTitle || 'Suara asli'}
          </h2>
          <p className="mt-1 text-[12.5px] text-[#8a8b91]">
            {authorName} · {orderedPosts.length} postingan
          </p>

          <button
            type="button"
            onClick={toggleSave}
            className={`mt-4 flex h-[38px] w-full max-w-[260px] items-center justify-center gap-2 rounded-lg text-[13.5px] font-bold transition active:scale-95 ${
              saved ? 'bg-[#face15]/20 text-[#face15] ring-1 ring-[#face15]/40' : 'bg-white/[0.11] text-white hover:bg-white/[0.18]'
            }`}
          >
            <Bookmark className={`h-4 w-4 ${saved ? 'fill-[#face15]' : ''}`} />
            <span>{saved ? 'Tersimpan' : 'Simpan'}</span>
          </button>
        </div>

        {/* Tight 3-column video grid */}
        <div className="grid grid-cols-3 gap-[2px]">
          {orderedPosts.map((p) => {
            const em = parseSocialEmbed(p.media_urls[0]);
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => onSelectPost(p)}
                className="relative aspect-[3/4] overflow-hidden bg-[#141416]"
              >
                {em ? (
                  <EmbedPlayer embed={em} compact />
                ) : p.media_type === 'video' && p.media_urls[0] ? (
                  <video src={`${p.media_urls[0]}#t=0.4`} preload="metadata" muted playsInline className="h-full w-full object-cover" />
                ) : p.media_type === 'image' && p.media_urls[0] ? (
                  <img src={p.media_urls[0]} alt="" className="h-full w-full object-cover" />
                ) : (
                  <div className={`flex h-full items-center justify-center bg-gradient-to-br p-2 text-center ${p.bg_gradient}`}>
                    <p className="line-clamp-3 text-[11px] font-bold text-white">{p.title || p.caption}</p>
                  </div>
                )}
                <span className="absolute bottom-1.5 left-1.5 inline-flex items-center gap-1 text-[11px] font-bold text-white drop-shadow">
                  <Play className="h-2.5 w-2.5 fill-white" /> {formatCount(p.views_count)}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Sticky Bottom Dual CTA */}
      <div className="fixed inset-x-0 bottom-0 flex items-center gap-2.5 bg-gradient-to-t from-black via-black/95 to-transparent px-4 pt-5 pb-safe">
        <button
          type="button"
          onClick={() => onPostToStory({ title: musicTitle, url: resolvedUrl })}
          className="flex h-[44px] flex-1 items-center justify-center gap-2 rounded-full bg-white text-[13.5px] font-bold text-black active:scale-95"
        >
          <Avatar initials={userProfile.avatar_initials} gradient={userProfile.avatar_color} size="xs" className="!h-6 !w-6 !text-[9px]" />
          <span>Posting ke Story</span>
        </button>
        <button
          type="button"
          onClick={() => onUseSound({ title: musicTitle, url: resolvedUrl })}
          className="flex h-[44px] flex-1 items-center justify-center gap-2 rounded-full bg-[#fe2c55] text-[13.5px] font-bold text-white active:scale-95"
        >
          <Camera className="h-[17px] w-[17px]" />
          <span>Gunakan suara</span>
        </button>
      </div>
    </div>
  );
};

// ---------- Following / Followers / Friends / Suggested Page (exact f_103) ----------

export type FollowListTab = 'mengikuti' | 'pengikut' | 'teman' | 'disarankan';

interface TikTokFollowListPageProps {
  initialTab: FollowListTab;
  userProfile: UserProfile;
  personas: Persona[];
  followedIds: string[];
  onClose: () => void;
  onToggleFollow: (personaId: string) => void;
  onOpenPersonaProfile?: (personaId: string) => void;
  onStartDm: (personaId: string) => void;
}

export const TikTokFollowListPage: React.FC<TikTokFollowListPageProps> = ({
  initialTab,
  userProfile,
  personas,
  followedIds,
  onClose,
  onToggleFollow,
  onOpenPersonaProfile,
  onStartDm,
}) => {
  const [tab, setTab] = useState<FollowListTab>(initialTab);
  const [query, setQuery] = useState('');
  const followedSet = useMemo(() => new Set(followedIds), [followedIds]);

  const mengikutiList = useMemo(() => personas.filter((p) => followedSet.has(p.id)), [personas, followedSet]);
  const pengikutList = useMemo(() => personas.slice(0, Math.min(personas.length, Math.max(followedListCount(followedIds), 8))), [personas, followedIds]);
  const temanList = useMemo(() => {
    const pengikutSet = new Set(pengikutList.map((p) => p.id));
    return mengikutiList.filter((p) => pengikutSet.has(p.id));
  }, [mengikutiList, pengikutList]);
  const disarankanList = useMemo(() => personas.filter((p) => !followedSet.has(p.id)), [personas, followedSet]);

  const rawList =
    tab === 'mengikuti'
      ? mengikutiList
      : tab === 'pengikut'
        ? pengikutList
        : tab === 'teman'
          ? temanList
          : disarankanList;

  const list = useMemo(() => {
    if (!query.trim()) return rawList;
    const q = query.toLowerCase();
    return rawList.filter((p) => p.display_name.toLowerCase().includes(q) || p.handle.toLowerCase().includes(q));
  }, [rawList, query]);

  return (
    <div className="anim-fade-in fixed inset-0 z-[72] flex flex-col bg-black text-white pt-safe">
      {/* Header */}
      <div className="flex h-[48px] shrink-0 items-center justify-between px-3">
        <button
          type="button"
          onClick={onClose}
          className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-white/10"
          aria-label="Kembali"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <h2 className="text-[16px] font-bold">{userProfile.handle}</h2>
        <button
          type="button"
          onClick={() => setTab('disarankan')}
          className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-white/10"
          aria-label="Cari teman baru"
        >
          <UserPlus className="h-5 w-5" />
        </button>
      </div>

      {/* 4 Tabs */}
      <div className="grid shrink-0 grid-cols-4 border-b border-white/10 text-[12.5px] font-semibold">
        {([
          { id: 'mengikuti', label: `Mengikuti ${mengikutiList.length}` },
          { id: 'pengikut', label: `Pengikut ${pengikutList.length}` },
          { id: 'teman', label: `Teman ${temanList.length}` },
          { id: 'disarankan', label: 'Disarankan' },
        ] as const).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`relative truncate py-3 text-center transition ${
              tab === t.id ? 'text-white font-bold' : 'text-[#8a8b91]'
            }`}
          >
            {t.label}
            {tab === t.id && (
              <span className="absolute inset-x-3 bottom-0 h-[2px] rounded-full bg-white" />
            )}
          </button>
        ))}
      </div>

      {/* Search bar */}
      <div className="px-4 pt-3 pb-1">
        <div className="flex h-[38px] items-center gap-2 rounded-lg bg-white/[0.08] px-3">
          <Search className="h-4 w-4 text-[#8a8b91]" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari"
            className="flex-1 bg-transparent text-[13.5px] text-white placeholder-[#8a8b91] outline-none"
          />
        </div>
        <div className="mt-2.5 flex items-center justify-between text-[12px] text-[#8a8b91]">
          <span>Diurutkan secara Default ▾</span>
          <span className="font-semibold text-white/75">Kelola</span>
        </div>
      </div>

      {/* Rows */}
      <div className="flex-1 min-h-0 overflow-y-auto scroll-safe px-4 py-2 pb-safe space-y-1">
        {list.length === 0 ? (
          <p className="py-16 text-center text-[13px] text-[#8a8b91]">Belum ada akun di daftar ini.</p>
        ) : (
          list.map((p) => {
            const isFollowing = followedSet.has(p.id);
            return (
              <div key={p.id} className="flex items-center justify-between gap-3 py-2">
                <button
                  type="button"
                  onClick={() => onOpenPersonaProfile?.(p.id)}
                  className="flex min-w-0 flex-1 items-center gap-3 text-left"
                >
                  <Avatar initials={p.initials} gradient={p.avatar_gradient} size="md" className="!h-[50px] !w-[50px] !text-sm" />
                  <div className="min-w-0">
                    <p className="truncate text-[14px] font-bold text-white">{p.display_name}</p>
                    <p className="truncate text-[12px] text-[#8a8b91]">@{p.handle}</p>
                  </div>
                </button>
                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onToggleFollow(p.id)}
                    className={`h-[32px] min-w-[84px] rounded-lg px-3.5 text-[12.5px] font-bold transition active:scale-95 ${
                      isFollowing
                        ? 'bg-white/[0.12] text-white hover:bg-white/[0.18]'
                        : 'bg-[#fe2c55] text-white hover:bg-[#ef2950]'
                    }`}
                  >
                    {tab === 'teman' && isFollowing ? 'Teman' : isFollowing ? 'Mengikuti' : 'Ikuti'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onStartDm(p.id)}
                    className="flex h-8 w-8 items-center justify-center rounded-full text-[#8a8b91] hover:bg-white/10 hover:text-white"
                    title="Kirim pesan"
                  >
                    <MoreHorizontal className="h-4 w-4" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};

function followedListCount(ids: string[]): number {
  return ids.length;
}
