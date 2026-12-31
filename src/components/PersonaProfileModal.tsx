import { useEffect, useState } from 'react';
import { X, MessageCircle, UserPlus, UserCheck, Heart, Repeat2, Grid3X3, MessageSquare } from 'lucide-react';
import type { AppKey, Persona, Post, RepostItem } from '../lib/types';
import { Avatar } from './Avatar';

interface PersonaProfileData {
  persona: Persona;
  is_following: boolean;
  posts: Post[];
  recent_comments: {
    id: string;
    post_id: string;
    body: string;
    sentiment: string;
    likes_count: number;
    created_at: number;
    post_app: string;
    post_title: string;
    post_caption: string;
  }[];
  reposts: RepostItem[];
  direct_thread_ids: Record<string, string>;
  stats: {
    posts_count: number;
    comments_count: number;
    reposts_count: number;
    likes_received: number;
  };
}

interface PersonaProfileModalProps {
  personaId: string | null;
  currentApp: AppKey;
  onClose: () => void;
  onOpenChat: (app: 'chatarsis' | 'miragram' | 'tiktoxin', threadId: string) => void;
  onFollowChanged?: () => void;
}

function fmtTime(ts: number): string {
  const diff = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diff < 60) return 'baru';
  if (diff < 3600) return `${Math.floor(diff / 60)}m`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}j`;
  return `${Math.floor(diff / 86400)}h`;
}

export function PersonaProfileModal({
  personaId,
  currentApp,
  onClose,
  onOpenChat,
  onFollowChanged,
}: PersonaProfileModalProps) {
  const [data, setData] = useState<PersonaProfileData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<'posts' | 'comments'>('posts');
  const [openingChat, setOpeningChat] = useState(false);
  const [togglingFollow, setTogglingFollow] = useState(false);

  useEffect(() => {
    if (!personaId) return;
    let alive = true;
    setLoading(true);
    setError('');
    setTab('posts');
    fetch(`/api/personas/${encodeURIComponent(personaId)}/profile`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error('Profil tidak ditemukan'))))
      .then((j) => {
        if (alive) setData(j);
      })
      .catch((e) => {
        if (alive) setError(e?.message || 'Gagal memuat profil');
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [personaId]);

  useEffect(() => {
    if (!personaId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [personaId, onClose]);

  if (!personaId) return null;

  const targetApp: 'chatarsis' | 'miragram' | 'tiktoxin' =
    currentApp === 'miragram' || currentApp === 'tiktoxin' ? currentApp : 'chatarsis';

  const handleFollow = async () => {
    if (!data || togglingFollow) return;
    setTogglingFollow(true);
    try {
      const res = await fetch(`/api/personas/${encodeURIComponent(data.persona.id)}/follow`, {
        method: 'POST',
      });
      if (res.ok) {
        const j = await res.json();
        setData((prev) => (prev ? { ...prev, is_following: Boolean(j.is_following) } : prev));
        onFollowChanged?.();
      }
    } finally {
      setTogglingFollow(false);
    }
  };

  const handleMessage = async () => {
    if (!data || openingChat) return;
    setOpeningChat(true);
    try {
      const res = await fetch('/api/chats/direct', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ persona_id: data.persona.id, app: targetApp }),
      });
      if (res.ok) {
        const j = await res.json();
        onClose();
        onOpenChat(targetApp, j.thread_id);
      }
    } finally {
      setOpeningChat(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[95] flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full sm:max-w-[520px] max-h-[88vh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-[#111316] border border-white/10 shadow-2xl overflow-hidden text-white">
        <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
          <div className="text-[13px] font-semibold text-zinc-200 truncate">
            {data ? `@${data.persona.handle}` : 'Profil Anggota'}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full hover:bg-white/10 flex items-center justify-center text-zinc-300"
            aria-label="Tutup profil"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-5">
          {loading ? (
            <div className="py-12 text-center text-sm text-zinc-400">Memuat profil...</div>
          ) : error || !data ? (
            <div className="py-12 text-center text-sm text-rose-300">{error || 'Data kosong'}</div>
          ) : (
            <>
              <div className="flex items-center gap-4">
                <Avatar
                  initials={data.persona.initials}
                  gradient={data.persona.avatar_gradient}
                  size="lg"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <h3 className="text-lg font-bold truncate">{data.persona.display_name}</h3>
                  </div>
                  <p className="text-xs text-zinc-400">@{data.persona.handle}</p>
                  <p className="text-[13px] text-zinc-200 mt-1.5 leading-snug">{data.persona.bio}</p>
                </div>
              </div>

              <div className="grid grid-cols-4 gap-2 mt-4 py-3 px-2 rounded-xl bg-white/[0.04] border border-white/[0.07] text-center">
                <div>
                  <div className="text-[15px] font-bold">{data.stats.posts_count}</div>
                  <div className="text-[10px] text-zinc-400">Post</div>
                </div>
                <div>
                  <div className="text-[15px] font-bold">{data.stats.comments_count}</div>
                  <div className="text-[10px] text-zinc-400">Komentar</div>
                </div>
                <div>
                  <div className="text-[15px] font-bold">{data.stats.reposts_count}</div>
                  <div className="text-[10px] text-zinc-400">Repost</div>
                </div>
                <div>
                  <div className="text-[15px] font-bold">{data.stats.likes_received}</div>
                  <div className="text-[10px] text-zinc-400">Suka</div>
                </div>
              </div>

              <div className="flex gap-2 mt-4">
                <button
                  type="button"
                  onClick={handleFollow}
                  disabled={togglingFollow}
                  className={`flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-[13px] font-semibold transition ${
                    data.is_following
                      ? 'bg-white/10 text-zinc-100 hover:bg-white/15'
                      : 'bg-[#0095f6] text-white hover:bg-[#1877f2]'
                  }`}
                >
                  {data.is_following ? <UserCheck className="w-4 h-4" /> : <UserPlus className="w-4 h-4" />}
                  {data.is_following ? 'Mengikuti' : 'Ikuti'}
                </button>
                <button
                  type="button"
                  onClick={handleMessage}
                  disabled={openingChat}
                  className="flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-[13px] font-semibold bg-white/10 hover:bg-white/15 text-white transition"
                >
                  <MessageCircle className="w-4 h-4" />
                  {openingChat ? 'Membuka...' : 'Kirim Pesan'}
                </button>
              </div>

              <div className="flex mt-5 border-b border-white/10">
                <button
                  type="button"
                  onClick={() => setTab('posts')}
                  className={`flex-1 flex items-center justify-center gap-1.5 py-2.5 text-[12px] font-semibold border-b-2 transition ${
                    tab === 'posts' ? 'border-white text-white' : 'border-transparent text-zinc-500 hover:text-zinc-300'
                  }`}
                >
                  <Grid3X3 className="w-3.5 h-3.5" />
                  Postingan ({data.posts.length})
                </button>
                <button
                  type="button"
                  onClick={() => setTab('comments')}
                  className={`flex-1 flex items-center justify-center gap-1.5 py-2.5 text-[12px] font-semibold border-b-2 transition ${
                    tab === 'comments' ? 'border-white text-white' : 'border-transparent text-zinc-500 hover:text-zinc-300'
                  }`}
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  Komentar ({data.recent_comments.length})
                </button>
              </div>

              {tab === 'posts' ? (
                <div className="mt-3 space-y-2.5">
                  {data.posts.length === 0 ? (
                    <div className="py-8 text-center text-xs text-zinc-500">
                      Belum membuat postingan sendiri — lebih sering aktif di kolom komentar.
                    </div>
                  ) : (
                    data.posts.map((p) => (
                      <div key={p.id} className="p-3 rounded-xl bg-white/[0.03] border border-white/[0.07]">
                        <div className="flex items-center justify-between text-[11px] text-zinc-400">
                          <span className="uppercase tracking-wider">{p.app === 'tiktoxin' ? 'TikToxin' : 'Miragram'}</span>
                          <span>{fmtTime(p.created_at)}</span>
                        </div>
                        {p.title && <div className="text-[13px] font-semibold mt-1">{p.title}</div>}
                        <p className="text-[12px] text-zinc-300 mt-1 line-clamp-3 leading-relaxed">{p.caption}</p>
                        <div className="flex items-center gap-4 mt-2 text-[11px] text-zinc-400">
                          <span className="inline-flex items-center gap-1"><Heart className="w-3 h-3" /> {p.likes_count}</span>
                          <span className="inline-flex items-center gap-1"><MessageSquare className="w-3 h-3" /> {p.comments_count}</span>
                          <span className="inline-flex items-center gap-1"><Repeat2 className="w-3 h-3" /> {p.reposts_count}</span>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              ) : (
                <div className="mt-3 space-y-2.5">
                  {data.recent_comments.length === 0 ? (
                    <div className="py-8 text-center text-xs text-zinc-500">Belum ada komentar.</div>
                  ) : (
                    data.recent_comments.map((c) => (
                      <div key={c.id} className="p-3 rounded-xl bg-white/[0.03] border border-white/[0.07]">
                        <div className="flex items-center justify-between text-[11px] text-zinc-400">
                          <span className="truncate">
                            di <span className="text-zinc-300 font-medium">{c.post_title || c.post_caption.slice(0, 34)}</span>
                          </span>
                          <span className="shrink-0 ml-2">{fmtTime(c.created_at)}</span>
                        </div>
                        <p className="text-[13px] text-zinc-100 mt-1.5 leading-snug">{c.body}</p>
                        <div className="text-[11px] text-zinc-500 mt-1.5 inline-flex items-center gap-1">
                          <Heart className="w-3 h-3" /> {c.likes_count}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
