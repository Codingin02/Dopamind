import React, { useEffect, useState } from 'react';
import { X, Repeat2, Heart, Send, Loader2, Trash2 } from 'lucide-react';
import { api, timeAgo } from '../lib/api';
import type { RepostItem, UserProfile } from '../lib/types';
import { Avatar } from './Avatar';

interface RepostModalProps {
  open: boolean;
  targetType: 'post' | 'story';
  targetId: string | null;
  targetPreview?: string;
  app: 'tiktoxin' | 'miragram' | 'chatarsis';
  userProfile: UserProfile;
  isDark?: boolean;
  onClose: () => void;
  onChanged?: () => void;
  onOpenPersonaProfile?: (personaId: string) => void;
}

/**
 * Quote Repost composer + thread of everyone's reposts on a post or story.
 * Users can write words when reposting AND reply/like any persona's repost.
 */
export const RepostModal: React.FC<RepostModalProps> = ({
  open,
  targetType,
  targetId,
  targetPreview = '',
  app,
  userProfile,
  isDark = true,
  onClose,
  onChanged,
  onOpenPersonaProfile,
}) => {
  const [note, setNote] = useState('');
  const [items, setItems] = useState<RepostItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});

  async function load() {
    if (!targetId) return;
    setLoading(true);
    try {
      const res = await api<{ reposts: RepostItem[] }>(
        `/api/reposts?target_type=${targetType}&target_id=${encodeURIComponent(targetId)}`
      );
      setItems(res.reposts || []);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!open || !targetId) return;
    setNote('');
    setReplyDrafts({});
    load().catch(() => {});
  }, [open, targetId, targetType]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open || !targetId) return null;

  async function submitRepost(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api('/api/reposts', {
        method: 'POST',
        body: JSON.stringify({ target_type: targetType, target_id: targetId, app, note: note.trim() }),
      });
      setNote('');
      await load();
      onChanged?.();
    } finally {
      setSubmitting(false);
    }
  }

  async function submitReply(repostId: string, e: React.FormEvent) {
    e.preventDefault();
    const body = (replyDrafts[repostId] || '').trim();
    if (!body) return;
    setReplyDrafts((p) => ({ ...p, [repostId]: '' }));
    await api(`/api/reposts/${repostId}/reply`, {
      method: 'POST',
      body: JSON.stringify({ body }),
    });
    await load();
    onChanged?.();
  }

  async function toggleLike(repostId: string) {
    await api(`/api/reposts/${repostId}/like`, { method: 'POST' });
    await load();
  }

  async function deleteRepost(repostId: string) {
    await api(`/api/reposts/${repostId}`, { method: 'DELETE' });
    await load();
    onChanged?.();
  }

  return (
    <div
      onClick={onClose}
      className="anim-fade-in fixed inset-0 z-[80] flex items-center justify-center bg-black/78 p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`anim-scale-in flex max-h-[88vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border shadow-2xl ${
          isDark ? 'border-white/12 bg-[#16181c] text-white' : 'border-zinc-200 bg-white text-zinc-900'
        }`}
      >
        <div className={`flex items-center justify-between border-b px-5 py-3.5 ${isDark ? 'border-white/10' : 'border-zinc-200'}`}>
          <span className="inline-flex items-center gap-2 text-sm font-bold">
            <Repeat2 className="h-4 w-4 text-[#21c063]" /> Repost dengan Kata-kata
          </span>
          <button onClick={onClose} className="rounded-full p-1 text-zinc-400 hover:bg-white/10">
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={submitRepost} className={`border-b p-4 space-y-2.5 ${isDark ? 'border-white/10' : 'border-zinc-200'}`}>
          {targetPreview && (
            <p className={`line-clamp-2 rounded-xl border px-3 py-2 text-[11px] ${isDark ? 'border-white/10 bg-black/40 text-zinc-400' : 'border-zinc-200 bg-zinc-50 text-zinc-600'}`}>
              {targetPreview}
            </p>
          )}
          <textarea
            rows={2}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Tambahkan kata-kata repost kamu (opsional — mis. 'nah ini relate banget')..."
            className={`w-full resize-none rounded-xl border px-3.5 py-2 text-xs outline-none focus:border-[#21c063] ${
              isDark ? 'border-white/12 bg-black/45 text-white' : 'border-zinc-300 bg-zinc-50 text-zinc-900'
            }`}
          />
          <div className="flex items-center justify-between">
            <span className="text-[10.5px] text-zinc-500">
              Di {app === 'tiktoxin' ? 'TikToxin' : app === 'miragram' ? 'Miragram' : 'Chatarsis'} · Bisa dibalas warga
            </span>
            <button
              type="submit"
              disabled={submitting}
              className="anim-btn-press inline-flex items-center gap-1.5 rounded-xl bg-[#21c063] px-4 py-1.5 text-xs font-bold text-black disabled:opacity-50"
            >
              {submitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Repeat2 className="h-3.5 w-3.5" />}
              Repost
            </button>
          </div>
        </form>

        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-500">
            Repostan Orang & Kamu ({items.length})
          </p>

          {loading ? (
            <div className="flex justify-center py-8"><Loader2 className="h-5 w-5 animate-spin text-zinc-500" /></div>
          ) : items.length === 0 ? (
            <p className="py-8 text-center text-xs text-zinc-500">Belum ada catatan repost. Jadilah yang pertama menambahkan kata-kata.</p>
          ) : (
            items.map((rp) => {
              const name = rp.author_type === 'user' ? userProfile.display_name : rp.persona?.display_name || 'Seseorang';
              const handle = rp.author_type === 'user' ? userProfile.handle : rp.persona?.handle || '';
              return (
                <div
                  key={rp.id}
                  className={`rounded-2xl border p-3.5 space-y-2.5 ${isDark ? 'border-white/10 bg-[#1e2126]' : 'border-zinc-200 bg-zinc-50'}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => rp.author_persona_id && onOpenPersonaProfile?.(rp.author_persona_id)}
                      className={`flex items-center gap-2.5 min-w-0 text-left ${rp.author_persona_id && onOpenPersonaProfile ? 'hover:opacity-85' : ''}`}
                    >
                      <Avatar
                        initials={rp.author_type === 'user' ? userProfile.avatar_initials : rp.persona?.initials || 'DM'}
                        gradient={rp.author_type === 'user' ? userProfile.avatar_color : rp.persona?.avatar_gradient}
                        size="xs"
                      />
                      <div className="min-w-0 leading-tight">
                        <p className="truncate text-xs font-bold">{name} <span className="font-normal text-zinc-500">@{handle}</span></p>
                        <p className="text-[10px] text-zinc-500">{timeAgo(rp.created_at)} · {rp.app}</p>
                      </div>
                    </button>
                    <div className="flex items-center gap-1">
                      {rp.author_type === 'user' && (
                        <button
                          onClick={() => deleteRepost(rp.id)}
                          className="rounded-full p-1 text-zinc-500 hover:bg-rose-500/15 hover:text-rose-400"
                          title="Hapus repost"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                      <button
                        onClick={() => toggleLike(rp.id)}
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-1 text-[11px] font-semibold ${
                          rp.user_liked ? 'text-rose-400' : 'text-zinc-400 hover:text-white'
                        }`}
                      >
                        <Heart className={`h-3.5 w-3.5 ${rp.user_liked ? 'fill-rose-400 text-rose-400' : ''}`} />
                        {rp.likes_count || ''}
                      </button>
                    </div>
                  </div>

                  <p className="text-xs leading-relaxed">
                    {rp.note || <span className="italic text-zinc-500">(repost tanpa catatan)</span>}
                  </p>

                  {rp.replies.length > 0 && (
                    <div className={`ml-3 space-y-1.5 border-l-2 pl-3 ${isDark ? 'border-white/12' : 'border-zinc-300'}`}>
                      {rp.replies.map((rr) => (
                        <div key={rr.id} className="text-[11.5px] leading-snug">
                          <span className="font-bold mr-1.5" style={{ color: rr.persona?.accent_color || '#21c063' }}>
                            {rr.author_type === 'user' ? 'Kamu' : rr.persona?.display_name}:
                          </span>
                          <span>{rr.body}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  <form onSubmit={(e) => submitReply(rp.id, e)} className="flex items-center gap-1.5 pt-1">
                    <input
                      value={replyDrafts[rp.id] || ''}
                      onChange={(e) => setReplyDrafts((p) => ({ ...p, [rp.id]: e.target.value }))}
                      placeholder={`Balas repost ${name}...`}
                      className={`flex-1 rounded-full border px-3 py-1.5 text-[11px] outline-none ${
                        isDark ? 'border-white/12 bg-black/40 text-white' : 'border-zinc-300 bg-white text-zinc-900'
                      }`}
                    />
                    <button
                      type="submit"
                      disabled={!(replyDrafts[rp.id] || '').trim()}
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#21c063] text-black disabled:opacity-35"
                    >
                      <Send className="h-3 w-3" />
                    </button>
                  </form>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
