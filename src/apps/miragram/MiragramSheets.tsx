import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft, ArrowUp, Check, ChevronDown, ChevronUp, Heart, Image as ImageIcon,
  Link2, Loader2, PlusCircle, Repeat2, Search, Send, Sparkles, UserPlus, Users, X,
} from 'lucide-react';
import { api, formatCount, timeAgo } from '../../lib/api';
import type { ChatThread, Persona, Post, PostComment, UserProfile } from '../../lib/types';
import { Avatar, PersonaTag } from '../../components/layout/Avatar';
import {
  ANIMATED_STICKERS, StickerBubble, resolveAnimatedSticker, type AnimatedSticker,
} from '../../components/media/MediaPickers';
import { RichMessageBody } from '../../components/media/RichMessageBody';
import { parseCommentBody } from '../tiktoxin/TikToxinSheets';

const IG_QUICK_EMOJIS = ['❤️', '🙌', '🔥', '👏', '😢', '😍', '😮', '😂'];
const IG_REPOST_EMOJIS = ['😭', '😔', '🙏', '🥺', '🤣', '☹️', '😍', '🔥'];

// ---------- 1. Instagram 2026 Comment Sheet (vid2 f_067, sheet_06-07) ----------

interface MiragramCommentSheetProps {
  post: Post | null;
  isMobile: boolean;
  fromReels?: boolean;
  userProfile: UserProfile;
  personas: Persona[];
  allPostsIndex: Post[];
  showSpoiler: boolean;
  onClose: () => void;
  onOpenPersonaProfile?: (personaId: string) => void;
  onOpenInternalPost?: (postId: string, app?: 'tiktoxin' | 'miragram', openComments?: boolean) => void;
  onRefreshPosts: () => void;
  onToast?: (msg: string) => void;
}

export const MiragramCommentSheet: React.FC<MiragramCommentSheetProps> = ({
  post,
  isMobile,
  fromReels = false,
  userProfile,
  personas,
  allPostsIndex,
  showSpoiler,
  onClose,
  onOpenPersonaProfile,
  onOpenInternalPost,
  onRefreshPosts,
  onToast,
}) => {
  const [text, setText] = useState('');
  const [replyTo, setReplyTo] = useState<PostComment | null>(null);
  const [expandedParents, setExpandedParents] = useState<Record<string, boolean>>({});
  const [translatedIds, setTranslatedIds] = useState<Record<string, boolean>>({});
  const [gifOpen, setGifOpen] = useState(false);
  const [gifQuery, setGifQuery] = useState('');
  const [onlineGifs, setOnlineGifs] = useState<AnimatedSticker[]>([]);
  const [gifLoading, setGifLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setReplyTo(null);
    setGifOpen(false);
    setGifQuery('');
    setText('');
  }, [post?.id]);

  useEffect(() => {
    if (!gifOpen) return;
    const q = gifQuery.trim() || 'funny reaction';
    const timer = window.setTimeout(() => {
      setGifLoading(true);
      api<{ ok: boolean; stickers: AnimatedSticker[] }>(`/api/stickers/search?q=${encodeURIComponent(q)}`)
        .then((res) => {
          if (Array.isArray(res.stickers)) setOnlineGifs(res.stickers);
        })
        .catch(() => {})
        .finally(() => setGifLoading(false));
    }, 300);
    return () => window.clearTimeout(timer);
  }, [gifOpen, gifQuery]);

  const gifGrid = useMemo(() => {
    const q = gifQuery.trim().toLowerCase();
    const local = q
      ? ANIMATED_STICKERS.filter((s) => s.label.toLowerCase().includes(q) || s.category.includes(q))
      : ANIMATED_STICKERS;
    const seen = new Set(local.map((s) => s.id));
    const merged = [...onlineGifs.filter((s) => !seen.has(s.id)), ...local];
    return merged.slice(0, 18);
  }, [gifQuery, onlineGifs]);

  const rootComments = useMemo(() => {
    if (!post) return [];
    const idSet = new Set(post.comments.map((x) => x.id));
    return post.comments
      .filter((c) => !c.parent_id || !idSet.has(c.parent_id))
      .sort((a, b) => b.likes_count - a.likes_count || b.created_at - a.created_at);
  }, [post]);

  const repliesByParent = useMemo(() => {
    const map: Record<string, PostComment[]> = {};
    if (!post) return map;
    for (const c of post.comments) {
      if (c.parent_id) {
        if (!map[c.parent_id]) map[c.parent_id] = [];
        map[c.parent_id].push(c);
      }
    }
    return map;
  }, [post]);

  if (!post) return null;

  async function submitComment(e?: React.FormEvent) {
    e?.preventDefault();
    if (!post || !text.trim() || submitting) return;
    setSubmitting(true);
    try {
      const targetHandle = replyTo ? (replyTo.persona?.handle || userProfile.handle) : '';
      const raw = text.trim();
      const body =
        replyTo && replyTo.parent_id && targetHandle && !raw.startsWith('@')
          ? `@${targetHandle} ${raw}`
          : raw;
      const parentId = replyTo ? (replyTo.parent_id || replyTo.id) : null;
      await api(`/api/posts/${post.id}/comments`, {
        method: 'POST',
        body: JSON.stringify({
          body,
          parent_id: parentId,
          reply_to_comment_id: replyTo?.id || null,
        }),
      });
      if (parentId) setExpandedParents((p) => ({ ...p, [parentId]: true }));
      setText('');
      setReplyTo(null);
      onRefreshPosts();
    } finally {
      setSubmitting(false);
    }
  }

  async function sendStickerComment(stickerId: string) {
    if (!post) return;
    setGifOpen(false);
    const parentId = replyTo ? (replyTo.parent_id || replyTo.id) : null;
    await api(`/api/posts/${post.id}/comments`, {
      method: 'POST',
      body: JSON.stringify({
        body: `stk:${stickerId}`,
        parent_id: parentId,
        reply_to_comment_id: replyTo?.id || null,
      }),
    });
    if (parentId) setExpandedParents((p) => ({ ...p, [parentId]: true }));
    setReplyTo(null);
    onRefreshPosts();
  }

  async function likeComment(commentId: string) {
    await api(`/api/comments/${commentId}/like`, { method: 'POST' });
    onRefreshPosts();
  }

  async function deleteComment(commentId: string) {
    try {
      await api(`/api/comments/${commentId}`, { method: 'DELETE' });
      onToast?.('Komentar dihapus');
      onRefreshPosts();
    } catch {
      onToast?.('Gagal menghapus komentar');
    }
  }

  const renderComment = (c: PostComment, isReply = false) => {
    const isPersona = c.author_type === 'persona' && Boolean(c.persona);
    const isCreator =
      (post.author_type === 'persona' && c.persona_id && c.persona_id === post.author_persona_id) ||
      (post.author_type === 'user' && c.author_type === 'user');
    const handle = isPersona ? c.persona!.handle : userProfile.handle;
    const { text: bodyText, stickerCode } = parseCommentBody(c.body);
    const isTranslated = Boolean(translatedIds[c.id]);

    return (
      <div key={c.id} className="flex items-start gap-2.5">
        <button
          type="button"
          onClick={() => isPersona && onOpenPersonaProfile?.(c.persona!.id)}
          className="shrink-0"
        >
          <Avatar
            initials={isPersona ? c.persona!.initials : userProfile.avatar_initials}
            gradient={isPersona ? c.persona!.avatar_gradient : userProfile.avatar_color}
            size="xs"
            className={isReply ? '!h-[28px] !w-[28px] !text-[9px]' : '!h-[34px] !w-[34px] !text-[10px]'}
          />
        </button>

        <div className="min-w-0 flex-1 space-y-0.5">
          <div className="flex flex-wrap items-center gap-1.5 text-[12.5px]">
            <button
              type="button"
              onClick={() => isPersona && onOpenPersonaProfile?.(c.persona!.id)}
              className="font-bold text-white hover:underline"
            >
              {handle}
            </button>
            {isCreator && <span className="text-[11px] font-semibold text-[#a2aab4]">· Pembuat</span>}
            <span className="text-[11px] text-[#8e8e8e]">{timeAgo(c.created_at)}</span>
            <PersonaTag persona={c.persona} psychTag={c.psych_tag} showSpoiler={showSpoiler} />
          </div>

          {bodyText && (
            <div className="text-[13.5px] leading-snug text-[#f5f5f5]">
              {bodyText.split(/(@[a-zA-Z0-9._]+)/g).map((seg, i) =>
                seg.startsWith('@') ? (
                  <button
                    key={i}
                    type="button"
                    onClick={() => {
                      const found = personas.find((p) => p.handle.toLowerCase() === seg.slice(1).toLowerCase());
                      if (found) onOpenPersonaProfile?.(found.id);
                    }}
                    className="font-medium text-[#708dff] hover:underline"
                  >
                    {seg}
                  </button>
                ) : (
                  <RichMessageBody
                    key={i}
                    text={seg}
                    postsIndex={allPostsIndex}
                    onOpenInternalPost={onOpenInternalPost}
                    compact
                    className="inline"
                  />
                )
              )}
              {isTranslated && (
                <span className="mt-0.5 block text-[11px] italic text-[#8e8e8e]">
                  (Menampilkan teks asli — {post.domain_label})
                </span>
              )}
            </div>
          )}

          {stickerCode && (
            <div className="pt-1">
              <StickerBubble code={stickerCode} compact={false} />
            </div>
          )}

          <div className="flex items-center gap-4 pt-1 text-[11.5px] font-semibold text-[#8e8e8e]">
            <button
              type="button"
              onClick={() => {
                setReplyTo(c);
                inputRef.current?.focus();
              }}
              className="hover:text-white"
            >
              Balas
            </button>
            {bodyText && (
              <button
                type="button"
                onClick={() => setTranslatedIds((p) => ({ ...p, [c.id]: !p[c.id] }))}
                className="hover:text-white"
              >
                {isTranslated ? 'Lihat asli' : 'Lihat terjemahan'}
              </button>
            )}
            {c.author_type === 'user' && (
              <button
                type="button"
                onClick={() => deleteComment(c.id)}
                className="text-rose-400 hover:text-rose-300"
              >
                Hapus
              </button>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={() => likeComment(c.id)}
          className="flex shrink-0 flex-col items-center gap-0.5 pt-2 text-[#8e8e8e] hover:text-[#ff3040]"
        >
          <Heart className={`h-[15px] w-[15px] ${c.user_liked ? 'fill-[#ff3040] text-[#ff3040]' : ''}`} />
          <span className="text-[11px] tabular-nums">{c.likes_count > 0 ? formatCount(c.likes_count) : ''}</span>
        </button>
      </div>
    );
  };

  const innerSheet = (
    <div
      onClick={(e) => e.stopPropagation()}
      className={
        fromReels && isMobile
          ? 'relative flex h-[62%] w-full shrink-0 flex-col overflow-hidden rounded-t-[20px] border-t border-white/10 bg-[#1c1e21] text-white'
          : 'anim-slide-up relative flex h-[78vh] w-full flex-col overflow-hidden rounded-t-3xl border-t border-white/10 bg-[#1c1e21] text-white sm:h-[78vh] sm:max-w-[460px] sm:rounded-2xl sm:border'
      }
    >
      {/* Drag handle + centered header */}
      <div className="relative flex flex-col items-center border-b border-white/[0.08] px-4 pt-2 pb-2.5">
        <span className="mb-2 h-1 w-9 rounded-full bg-white/25" />
        <h3 className="text-[14.5px] font-bold">Komentar</h3>
        <button
          type="button"
          onClick={onClose}
          className="absolute right-3 top-3 flex h-7 w-7 items-center justify-center rounded-full text-white/75 hover:bg-white/10"
          aria-label="Tutup komentar"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Inline Cari GIPHY grid overlay (exact vid2 sheet_07) */}
      {gifOpen ? (
        <div className="flex flex-1 min-h-0 flex-col bg-[#16181b] p-3">
          <div className="mb-2.5 flex items-center gap-2">
            <div className="flex h-9 flex-1 items-center gap-2 rounded-full bg-[#25292e] px-3.5">
              <Search className="h-4 w-4 text-[#8e8e8e]" />
              <input
                autoFocus
                value={gifQuery}
                onChange={(e) => setGifQuery(e.target.value)}
                placeholder="Cari GIPHY"
                className="flex-1 bg-transparent text-[13px] text-white placeholder-[#8e8e8e] outline-none"
              />
            </div>
            <button
              type="button"
              onClick={() => setGifOpen(false)}
              className="rounded-full px-2.5 py-1 text-[12px] font-semibold text-[#708dff]"
            >
              Tutup
            </button>
          </div>
          {gifLoading ? (
            <div className="flex flex-1 items-center justify-center">
              <Loader2 className="h-6 w-6 animate-spin text-[#708dff]" />
            </div>
          ) : (
            <div className="grid flex-1 min-h-0 grid-cols-3 gap-2 overflow-y-auto scroll-safe pb-2">
              {gifGrid.map((stk) => (
                <button
                  key={stk.id}
                  type="button"
                  onClick={() => sendStickerComment(stk.id)}
                  title={stk.label}
                  className="flex aspect-square items-center justify-center overflow-hidden rounded-xl bg-[#25292e] p-1.5 transition hover:ring-2 hover:ring-[#4a5df9]"
                >
                  <img src={stk.url} alt={stk.label} className="h-full w-full object-contain" loading="lazy" />
                </button>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="flex-1 min-h-0 overflow-y-auto scroll-safe px-4 py-3 space-y-4">
          {rootComments.length === 0 ? (
            <p className="py-12 text-center text-[13px] text-[#8e8e8e]">Belum ada komentar. Mulai obrolan!</p>
          ) : (
            rootComments.map((c) => {
              const replies = repliesByParent[c.id] || [];
              const expanded = Boolean(expandedParents[c.id]);
              return (
                <div key={c.id} className="space-y-3">
                  {renderComment(c, false)}
                  {replies.length > 0 && !expanded && (
                    <button
                      type="button"
                      onClick={() => setExpandedParents((p) => ({ ...p, [c.id]: true }))}
                      className="ml-11 inline-flex items-center gap-2 text-[12px] font-semibold text-[#8e8e8e] hover:text-white"
                    >
                      <span className="h-[1px] w-6 bg-white/25" />
                      <span>Lihat {replies.length} balasan lainnya</span>
                      <ChevronDown className="h-3.5 w-3.5" />
                    </button>
                  )}
                  {replies.length > 0 && expanded && (
                    <div className="ml-11 space-y-3">
                      {replies.map((r) => renderComment(r, true))}
                      <button
                        type="button"
                        onClick={() => setExpandedParents((p) => ({ ...p, [c.id]: false }))}
                        className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-[#8e8e8e] hover:text-white"
                      >
                        <span>Sembunyikan balasan</span>
                        <ChevronUp className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Quick 8-Emoji Bar (vid2 f_067) */}
      <div className="flex shrink-0 items-center justify-around border-t border-white/[0.08] bg-[#1c1e21] px-2 py-2">
        {IG_QUICK_EMOJIS.map((em) => (
          <button
            key={em}
            type="button"
            onClick={() => {
              setText((t) => t + em);
              inputRef.current?.focus();
            }}
            className="text-[22px] transition active:scale-90 hover:scale-110"
          >
            {em}
          </button>
        ))}
      </div>

      {/* Reply banner */}
      {replyTo && (
        <div className="flex shrink-0 items-center justify-between bg-[#25292e] px-4 py-1.5 text-[12px] text-[#a2aab4]">
          <span>Membalas <strong className="text-white">{replyTo.persona?.handle || userProfile.handle}</strong></span>
          <button type="button" onClick={() => setReplyTo(null)} className="text-white/80 hover:text-white">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Sticky Composer Bar */}
      <form onSubmit={submitComment} className="flex shrink-0 items-center gap-2.5 bg-[#1c1e21] px-3 pt-2 pb-safe">
        <Avatar initials={userProfile.avatar_initials} gradient={userProfile.avatar_color} size="xs" className="!h-8 !w-8 shrink-0 !text-[10px]" />
        <div className="flex h-[40px] flex-1 items-center gap-2 rounded-full border border-white/15 bg-[#121417] px-3.5">
          <input
            ref={inputRef}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={
              replyTo
                ? `Tambahkan komentar untuk ${replyTo.persona?.handle || userProfile.handle}...`
                : 'Apa pendapat Anda tentang ini?'
            }
            className="min-w-0 flex-1 bg-transparent text-[13.5px] text-white placeholder-[#8e8e8e] outline-none"
          />
          {!text.trim() ? (
            <>
              <button
                type="button"
                onClick={() => setGifOpen((v) => !v)}
                className="text-white/75 hover:text-white"
                title="Stiker"
              >
                <ImageIcon className="h-[19px] w-[19px]" />
              </button>
              <button
                type="button"
                onClick={() => setGifOpen((v) => !v)}
                className="rounded border border-white/60 px-1 py-[1px] text-[9.5px] font-black leading-none text-white/90 hover:border-white"
                title="Cari GIPHY"
              >
                GIF
              </button>
            </>
          ) : (
            <button
              type="submit"
              disabled={submitting}
              className="flex h-7 w-9 shrink-0 items-center justify-center rounded-full bg-[#4a5df9] text-white active:scale-95"
              aria-label="Kirim komentar"
            >
              {submitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ArrowUp className="h-4 w-4 stroke-[2.8]" />}
            </button>
          )}
        </div>
      </form>
    </div>
  );

  if (fromReels && isMobile) return innerSheet;

  return (
    <div
      onClick={onClose}
      className="anim-fade-in fixed inset-0 z-[78] flex items-end justify-center bg-black/65 backdrop-blur-[1.5px] sm:items-center sm:p-4"
    >
      {innerSheet}
    </div>
  );
};

// ---------- 2. Instagram 2026 Share Sheet (vid2 f_022, sheet_02-03) ----------

interface MiragramShareSheetProps {
  post: Post | null;
  threads: ChatThread[];
  personas: Persona[];
  onClose: () => void;
  onSharedToThread: (threadId: string) => void;
  onOpenChatarsisShare: (post: Post) => void;
  onAddToStory: (post: Post) => void;
  onToast?: (msg: string) => void;
}

export const MiragramShareSheet: React.FC<MiragramShareSheetProps> = ({
  post,
  threads,
  personas,
  onClose,
  onSharedToThread,
  onOpenChatarsisShare,
  onAddToStory,
  onToast,
}) => {
  const [query, setQuery] = useState('');
  const [sentIds, setSentIds] = useState<string[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    setQuery('');
    setSentIds([]);
  }, [post?.id]);

  // ALL hooks declared unconditionally BEFORE early return!
  const contacts = useMemo(() => {
    const seen = new Set<string>();
    const list: { key: string; name: string; initials: string; gradient: string; threadId?: string; personaId?: string }[] = [];
    for (const t of threads) {
      if (t.persona_id) seen.add(t.persona_id);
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
      if (seen.has(p.id)) continue;
      list.push({
        key: p.id,
        name: p.display_name,
        initials: p.initials,
        gradient: p.avatar_gradient,
        personaId: p.id,
      });
    }
    if (!query.trim()) return list.slice(0, 15);
    const q = query.toLowerCase();
    return list.filter((c) => c.name.toLowerCase().includes(q));
  }, [threads, personas, query]);

  if (!post) return null;

  async function sendToContact(c: (typeof contacts)[number]) {
    if (!post || sentIds.includes(c.key) || busyId) return;
    setBusyId(c.key);
    try {
      let tid = c.threadId;
      if (!tid && c.personaId) {
        const res = await api<{ thread_id: string }>('/api/chats/direct', {
          method: 'POST',
          body: JSON.stringify({ persona_id: c.personaId, app: 'miragram' }),
        });
        tid = res.thread_id;
      }
      if (!tid) return;
      await api(`/api/posts/${post.id}/interact`, {
        method: 'POST',
        body: JSON.stringify({ action: 'share', thread_id: tid, note: '' }),
      });
      setSentIds((p) => [...p, c.key]);
      onSharedToThread(tid);
      onToast?.(`Terkirim ke ${c.name}`);
    } finally {
      setBusyId(null);
    }
  }

  async function sendToTamaAi() {
    if (!post) return;
    await api(`/api/posts/${post.id}/interact`, {
      method: 'POST',
      body: JSON.stringify({ action: 'share', thread_id: 'thread_antigravity', note: 'Refleksi postingan Miragram ini' }),
    }).catch(() => {});
    onToast?.('Dikirim ke Tama AI di Chatarsis');
    onClose();
  }

  return (
    <div
      onClick={onClose}
      className="anim-fade-in fixed inset-0 z-[78] flex items-end justify-center bg-black/65 backdrop-blur-[1.5px] sm:items-center sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="anim-slide-up flex w-full flex-col overflow-hidden rounded-t-3xl border-t border-white/10 bg-[#1c1e21] pb-safe text-white sm:max-w-[440px] sm:rounded-3xl sm:border"
      >
        <div className="flex flex-col items-center px-4 pt-2.5 pb-2">
          <span className="mb-2 h-1 w-9 rounded-full bg-white/25" />
          <p className="text-center text-[11px] leading-snug text-[#8e8e8e]">
            Tautan tetap tersimpan lokal di dalam ekosistem Dopamind.
          </p>
        </div>

        {/* Search + Add Group icon */}
        <div className="flex items-center gap-2 px-4 pb-3">
          <div className="flex h-[38px] flex-1 items-center gap-2 rounded-xl bg-[#2a2d32] px-3">
            <Search className="h-4 w-4 text-[#8e8e8e]" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari"
              className="flex-1 bg-transparent text-[13.5px] text-white placeholder-[#8e8e8e] outline-none"
            />
          </div>
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenChatarsisShare(post);
            }}
            className="flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-full bg-[#2a2d32] text-white hover:bg-white/15"
            title="Buat grup / kirim ke Chatarsis"
          >
            <UserPlus className="h-4 w-4" />
          </button>
        </div>

        {/* 3-Column Friend Avatar Grid (vid2 f_022) */}
        <div className="grid max-h-[260px] grid-cols-3 gap-x-2 gap-y-4 overflow-y-auto scroll-safe px-4 py-2">
          {contacts.map((c) => {
            const done = sentIds.includes(c.key);
            return (
              <button
                key={c.key}
                type="button"
                onClick={() => sendToContact(c)}
                className="flex flex-col items-center gap-1.5 text-center active:scale-95"
              >
                <div className="relative">
                  <Avatar initials={c.initials} gradient={c.gradient} size="lg" className="!h-[60px] !w-[60px] !text-sm" />
                  {done && (
                    <span className="absolute -right-0.5 -bottom-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-[#4a5df9] text-white ring-2 ring-[#1c1e21]">
                      <Check className="h-3 w-3 stroke-[3]" />
                    </span>
                  )}
                  {busyId === c.key && (
                    <span className="absolute inset-0 flex items-center justify-center rounded-full bg-black/50">
                      <Loader2 className="h-5 w-5 animate-spin text-white" />
                    </span>
                  )}
                </div>
                <span className="line-clamp-2 max-w-[92px] text-[11.5px] leading-tight text-white/90">
                  {c.name.split(' ')[0]}
                </span>
              </button>
            );
          })}
        </div>

        {/* Sticky Bottom Action Strip (f_022) */}
        <div className="mt-2 flex items-start gap-3 overflow-x-auto no-scrollbar border-t border-white/[0.08] px-4 pt-3.5 pb-2">
          {[
            {
              id: 'wa_status',
              label: 'Status WhatsApp',
              bg: 'bg-[#25d366] text-white',
              icon: Repeat2,
              action: async () => {
                await api(`/api/posts/${post.id}/repost-to-status`, { method: 'POST', body: JSON.stringify({}) }).catch(() => {});
                onToast?.('Dibagikan ke Status Chatarsis');
                onClose();
              },
            },
            {
              id: 'tama_ai',
              label: 'Tama AI',
              bg: 'bg-[#1877f2] text-white',
              icon: Sparkles,
              action: sendToTamaAi,
            },
            {
              id: 'to_story',
              label: 'Tambahkan ke cerita',
              bg: 'bg-[#2c2f36] text-white',
              icon: PlusCircle,
              action: () => {
                onClose();
                onAddToStory(post);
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
              label: 'Salin tautan',
              bg: 'bg-[#2c2f36] text-white',
              icon: Link2,
              action: () => {
                navigator.clipboard?.writeText(`dopamind://miragram/post/${post.id}`).catch(() => {});
                onToast?.('Tautan disalin');
                onClose();
              },
            },
          ].map((it) => {
            const Icon = it.icon;
            return (
              <button
                key={it.id}
                type="button"
                onClick={it.action}
                className="flex w-[66px] shrink-0 flex-col items-center gap-1.5 text-center active:scale-95"
              >
                <span className={`flex h-[52px] w-[52px] items-center justify-center rounded-full ${it.bg}`}>
                  <Icon className="h-[22px] w-[22px]" />
                </span>
                <span className="text-[11px] leading-tight text-white/85">{it.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};

// ---------- 3. Instagram 2026 Floating Repost Thought Bubble Editor (vid2 f_092) ----------

interface MiragramRepostBubbleEditorProps {
  post: Post | null;
  userProfile: UserProfile;
  onClose: () => void;
  onSaved: () => void;
  onUndo: (post: Post) => void;
  onToast?: (msg: string) => void;
}

export const MiragramRepostBubbleEditor: React.FC<MiragramRepostBubbleEditorProps> = ({
  post,
  userProfile,
  onClose,
  onSaved,
  onUndo,
  onToast,
}) => {
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setNote(post?.latest_repost?.author_type === 'user' ? post.latest_repost.note || '' : '');
  }, [post?.id]);

  if (!post) return null;

  async function saveRepost() {
    if (!post || saving) return;
    setSaving(true);
    try {
      await api('/api/reposts', {
        method: 'POST',
        body: JSON.stringify({ target_type: 'post', target_id: post.id, app: 'miragram', note: note.trim() }),
      });
      onToast?.('Repost disimpan');
      onSaved();
      onClose();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      onClick={onClose}
      className="anim-fade-in fixed inset-0 z-[82] flex flex-col items-center justify-end bg-black/72 p-4 pb-safe backdrop-blur-[2px] sm:justify-center"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="anim-scale-in flex w-full max-w-[380px] flex-col items-center gap-4 pb-4"
      >
        {/* Floating thought bubble above 72px avatar with purple repost badge */}
        <div className="relative flex flex-col items-center pt-10">
          <div className="absolute top-0 z-10 w-[230px] max-w-[calc(100vw-48px)] rounded-2xl bg-[#24262b] px-3.5 py-2 shadow-2xl ring-1 ring-white/15">
            <input
              autoFocus
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Tambahkan catatan..."
              maxLength={120}
              className="w-full bg-transparent text-center text-[13.5px] font-medium text-white placeholder-[#8e8e8e] outline-none"
            />
          </div>
          <div className="relative">
            <Avatar initials={userProfile.avatar_initials} gradient={userProfile.avatar_color} size="xl" className="!h-[76px] !w-[76px] !text-xl ring-2 ring-white/25" />
            <span className="absolute -right-0.5 -bottom-0.5 flex h-7 w-7 items-center justify-center rounded-full bg-[#7c3aed] text-white ring-2 ring-black">
              <Repeat2 className="h-4 w-4" />
            </span>
          </div>
        </div>

        <p className="text-center text-[12.5px] text-white/80">
          Anda memposting ulang postingan ini.{' '}
          <button
            type="button"
            onClick={() => {
              onUndo(post);
              onClose();
            }}
            className="font-bold text-white underline"
          >
            Hapus
          </button>
        </p>

        {/* 8-Emoji Quick Bar */}
        <div className="flex w-full items-center justify-around rounded-2xl bg-[#1c1e21]/90 px-2 py-2.5 backdrop-blur">
          {IG_REPOST_EMOJIS.map((em) => (
            <button
              key={em}
              type="button"
              onClick={() => setNote((n) => `${n}${em}`)}
              className="text-[24px] transition active:scale-90 hover:scale-110"
            >
              {em}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={saveRepost}
          disabled={saving}
          className="flex h-[44px] w-full items-center justify-center rounded-full bg-white text-[14.5px] font-bold text-black shadow-xl active:scale-95 disabled:opacity-60"
        >
          {saving ? <Loader2 className="h-5 w-5 animate-spin" /> : 'Simpan'}
        </button>
      </div>
    </div>
  );
};

// ---------- 4. Instagram 2026 Feed Repost Confirmation Modal (vid2 sheet_02) ----------

interface MiragramFeedRepostConfirmProps {
  post: Post | null;
  onClose: () => void;
  onAddNote: (post: Post) => void;
  onCancelRepost: (post: Post) => void;
}

export const MiragramFeedRepostConfirm: React.FC<MiragramFeedRepostConfirmProps> = ({
  post,
  onClose,
  onAddNote,
  onCancelRepost,
}) => {
  if (!post) return null;
  const handle = post.author_persona?.handle || 'kreator';

  return (
    <div
      onClick={onClose}
      className="anim-fade-in fixed inset-0 z-[82] flex items-center justify-center bg-black/72 p-6 backdrop-blur-[2px]"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="anim-scale-in w-full max-w-[320px] rounded-2xl border border-white/10 bg-[#212328] p-5 text-center text-white shadow-2xl space-y-3"
      >
        <h3 className="text-[17px] font-extrabold leading-snug">
          Anda memposting ulang postingan @{handle}
        </h3>
        <p className="text-[12.5px] leading-relaxed text-[#a2aab4]">
          Pengikut Anda mungkin melihat ini di kabar mereka dan konten ini akan muncul di tab khusus di profil Anda.
        </p>
        <div className="space-y-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="h-[40px] w-full rounded-xl bg-[#4a5df9] text-[13.5px] font-bold text-white hover:brightness-110"
          >
            Tutup
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              onAddNote(post);
            }}
            className="h-[38px] w-full rounded-xl bg-white/[0.1] text-[13px] font-semibold text-white hover:bg-white/[0.16]"
          >
            Tambah catatan
          </button>
          <button
            type="button"
            onClick={() => {
              onCancelRepost(post);
              onClose();
            }}
            className="w-full py-1.5 text-[12.5px] font-semibold text-[#a2aab4] hover:text-white"
          >
            Batalkan
          </button>
        </div>
      </div>
    </div>
  );
};

// ---------- 5. Instagram 2026 "Pesan baru" Modal (vid2 sheet_11) ----------

interface MiragramNewDmModalProps {
  open: boolean;
  personas: Persona[];
  onClose: () => void;
  onSelectPersona: (personaId: string) => void;
  onCreateGroup?: () => void;
}

export const MiragramNewDmModal: React.FC<MiragramNewDmModalProps> = ({
  open,
  personas,
  onClose,
  onSelectPersona,
  onCreateGroup,
}) => {
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (open) setQuery('');
  }, [open]);

  const list = useMemo(() => {
    if (!query.trim()) return personas;
    const q = query.toLowerCase();
    return personas.filter((p) => `${p.display_name} ${p.handle} ${p.archetype}`.toLowerCase().includes(q));
  }, [personas, query]);

  if (!open) return null;

  return (
    <div className="anim-fade-in fixed inset-0 z-[78] flex flex-col bg-[#0c1014] text-white pt-safe sm:items-center sm:justify-center sm:bg-black/75 sm:p-4">
      <div className="flex h-full w-full flex-col overflow-hidden bg-[#0c1014] sm:h-[640px] sm:max-w-[440px] sm:rounded-2xl sm:border sm:border-white/10">
        <div className="flex h-[52px] shrink-0 items-center gap-3 border-b border-white/[0.08] px-3">
          <button type="button" onClick={onClose} className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-white/10">
            <ArrowLeft className="h-5 w-5" />
          </button>
          <h2 className="text-[16.5px] font-bold">Pesan baru</h2>
        </div>

        <div className="flex items-center gap-2.5 border-b border-white/[0.08] px-4 py-2.5 text-[14px]">
          <span className="font-semibold text-white">Kepada:</span>
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari"
            className="flex-1 bg-transparent text-white placeholder-[#8e8e8e] outline-none"
          />
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto scroll-safe px-4 py-2 pb-safe space-y-1">
          {onCreateGroup && (
            <button
              type="button"
              onClick={() => { onClose(); onCreateGroup(); }}
              className="flex w-full items-center gap-3 rounded-xl py-2.5 text-left hover:bg-white/[0.05]"
            >
              <span className="flex h-[46px] w-[46px] shrink-0 items-center justify-center rounded-full bg-[#25292e] text-white">
                <Users className="h-5 w-5" />
              </span>
              <span className="text-[14px] font-semibold">Obrolan grup</span>
            </button>
          )}

          <p className="pt-2 pb-1 text-[13px] font-bold text-white/90">Disarankan</p>
          {list.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => {
                onClose();
                onSelectPersona(p.id);
              }}
              className="flex w-full items-center gap-3 rounded-xl py-2 text-left hover:bg-white/[0.05]"
            >
              <Avatar initials={p.initials} gradient={p.avatar_gradient} size="md" className="!h-[46px] !w-[46px] !text-xs" />
              <div className="min-w-0 leading-tight">
                <p className="truncate text-[14px] font-semibold text-white">{p.display_name}</p>
                <p className="truncate text-[12px] text-[#8e8e8e]">@{p.handle}</p>
              </div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};

// Suppress unused warning if resolveAnimatedSticker stays handy for future extensions
void resolveAnimatedSticker;
