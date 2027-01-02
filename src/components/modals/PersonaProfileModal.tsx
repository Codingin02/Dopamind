import { useEffect, useState } from 'react';
import { X, ArrowLeft, Bell, Share2, MessageCircle, UserPlus, UserCheck, Heart, Repeat2, Grid3X3, MessageSquare, Play } from 'lucide-react';
import type { AppKey, Persona, Post, RepostItem } from '../../lib/types';
import { formatCount } from '../../lib/api';
import { parseSocialEmbed } from '../../lib/embed';
import { EmbedPlayer } from '../media/EmbedPlayer';
import { Avatar } from '../layout/Avatar';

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
  const [tab, setTab] = useState<'posts' | 'reposts' | 'comments'>('posts');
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

  if (targetApp === 'tiktoxin') {
    return (
      <div
        className="fixed inset-0 z-[95] flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm p-0 sm:p-4"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <div className="relative w-full h-full sm:h-auto sm:max-w-[440px] sm:max-h-[90vh] flex flex-col sm:rounded-2xl bg-black border-0 sm:border sm:border-white/10 shadow-2xl overflow-hidden text-white">
          {/* Floating top action pills (kept above scrolling banner so avatar never clips) */}
          <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-center justify-between px-3 pt-safe">
            <button
              type="button"
              onClick={onClose}
              className="pointer-events-auto mt-2 flex h-9 w-9 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur hover:bg-black/70"
              aria-label="Kembali"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
            <div className="pointer-events-auto mt-2 flex items-center gap-2">
              <button
                type="button"
                onClick={handleFollow}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur hover:bg-black/70"
                aria-label="Notifikasi"
              >
                <Bell className="h-[18px] w-[18px]" />
              </button>
              <button
                type="button"
                onClick={() => data && navigator.clipboard?.writeText(`@${data.persona.handle}`).catch(() => {})}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur hover:bg-black/70"
                aria-label="Bagikan profil"
              >
                <Share2 className="h-[18px] w-[18px]" />
              </button>
            </div>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto scroll-safe pb-safe">
            <div className="relative h-24 w-full overflow-hidden bg-gradient-to-br from-zinc-800 via-zinc-900 to-black">
              {data && (
                <div className={`absolute inset-0 bg-gradient-to-br opacity-55 blur-xl ${data.persona.avatar_gradient}`} />
              )}
            </div>
            {loading ? (
              <div className="py-16 text-center text-sm text-zinc-400">Memuat profil...</div>
            ) : error || !data ? (
              <div className="py-16 text-center text-sm text-rose-300">{error || 'Data kosong'}</div>
            ) : (
              <>
                <div className="flex items-start justify-between gap-4 px-4 pt-2 pb-3">
                  <div className="min-w-0 flex-1 space-y-1">
                    <h3 className="truncate text-[22px] font-extrabold leading-tight">{data.persona.display_name}</h3>
                    <p className="text-[13px] text-[#8a8b91]">@{data.persona.handle}</p>
                    <div className="flex items-center gap-4 pt-2 text-[13.5px]">
                      <div className="leading-tight">
                        <div className="font-extrabold tabular-nums">{data.stats.posts_count + 12}</div>
                        <div className="text-[11px] text-[#8a8b91]">Mengikuti</div>
                      </div>
                      <div className="leading-tight">
                        <div className="font-extrabold tabular-nums">{data.stats.comments_count * 7 + 45}</div>
                        <div className="text-[11px] text-[#8a8b91]">Pengikut</div>
                      </div>
                      <div className="leading-tight">
                        <div className="font-extrabold tabular-nums">{formatCount(data.stats.likes_received)}</div>
                        <div className="text-[11px] text-[#8a8b91]">Suka</div>
                      </div>
                    </div>
                  </div>
                  <div className="-mt-8 shrink-0">
                    <Avatar
                      initials={data.persona.initials}
                      gradient={data.persona.avatar_gradient}
                      size="xl"
                      className="!h-[82px] !w-[82px] !text-2xl ring-[3px] ring-black"
                    />
                  </div>
                </div>

                <div className="flex items-center gap-2 px-4 pb-3">
                  <button
                    type="button"
                    onClick={handleMessage}
                    disabled={openingChat}
                    className="flex h-[40px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-white/[0.12] text-[13.5px] font-bold text-white transition hover:bg-white/[0.18]"
                  >
                    <span>{openingChat ? 'Membuka...' : 'Kirim 👋'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleFollow}
                    disabled={togglingFollow}
                    className={`flex h-[40px] flex-1 items-center justify-center gap-1.5 rounded-lg text-[13.5px] font-bold transition ${
                      data.is_following
                        ? 'bg-white/[0.12] text-white hover:bg-white/[0.18]'
                        : 'bg-[#fe2c55] text-white hover:bg-[#ef2950]'
                    }`}
                  >
                    {data.is_following ? 'Teman ▾' : 'Ikuti'}
                  </button>
                  <button
                    type="button"
                    onClick={handleFollow}
                    className="flex h-[40px] w-[40px] shrink-0 items-center justify-center rounded-lg bg-white/[0.12] text-white hover:bg-white/[0.18]"
                    aria-label="Saran akun"
                  >
                    <UserPlus className="h-4 w-4" />
                  </button>
                </div>

                <p className="px-4 pb-3 text-[13px] leading-snug text-white/90">{data.persona.bio}</p>

                <div className="grid grid-cols-3 border-b border-white/10">
                  {[
                    { id: 'posts', icon: Grid3X3 },
                    { id: 'reposts', icon: Repeat2 },
                    { id: 'comments', icon: MessageSquare },
                  ].map((t) => {
                    const Icon = t.icon;
                    const active = tab === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setTab(t.id as any)}
                        className={`relative flex items-center justify-center py-2.5 ${active ? 'text-white' : 'text-[#8a8b91]'}`}
                      >
                        <Icon className="h-[20px] w-[20px]" />
                        {active && <span className="absolute inset-x-8 bottom-0 h-[2px] rounded-full bg-white" />}
                      </button>
                    );
                  })}
                </div>

                {tab === 'posts' ? (
                  data.posts.length === 0 ? (
                    <div className="py-12 text-center text-xs text-[#8a8b91]">Belum ada postingan video.</div>
                  ) : (
                    <div className="grid grid-cols-3 gap-[1.5px] pt-[1.5px]">
                      {data.posts.map((p) => {
                        const em = parseSocialEmbed(p.media_urls[0]);
                        return (
                          <div key={p.id} className="relative aspect-[3/4] overflow-hidden bg-[#141416]">
                            {em ? (
                              <EmbedPlayer embed={em} compact />
                            ) : p.media_type === 'video' && p.media_urls[0] ? (
                              <video src={`${p.media_urls[0]}#t=0.4`} preload="metadata" muted playsInline className="h-full w-full object-cover" />
                            ) : p.media_type === 'image' && p.media_urls[0] ? (
                              <img src={p.media_urls[0]} alt="" className="h-full w-full object-cover" />
                            ) : (
                              <div className={`flex h-full items-center justify-center bg-gradient-to-br p-2 text-center ${p.bg_gradient}`}>
                                <p className="line-clamp-3 text-[11px] font-bold">{p.title || p.caption}</p>
                              </div>
                            )}
                            <span className="absolute bottom-1.5 left-1.5 inline-flex items-center gap-1 text-[11px] font-bold text-white drop-shadow">
                              <Play className="h-2.5 w-2.5 fill-white" /> {formatCount(p.views_count)}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )
                ) : tab === 'reposts' ? (
                  <div className="p-4 space-y-2.5">
                    {data.reposts.length === 0 ? (
                      <div className="py-10 text-center text-xs text-[#8a8b91]">Belum ada postingan ulang.</div>
                    ) : (
                      data.reposts.map((rp) => (
                        <div key={rp.id} className="rounded-xl border border-white/10 bg-white/[0.04] p-3 text-[12.5px]">
                          <div className="flex items-center justify-between text-[11px] text-[#8a8b91]">
                            <span className="inline-flex items-center gap-1"><Repeat2 className="h-3 w-3 text-[#25f4ee]" /> Repost</span>
                            <span>{fmtTime(rp.created_at)}</span>
                          </div>
                          <p className="mt-1 text-white/90">{rp.note || 'Merepost konten'}</p>
                        </div>
                      ))
                    )}
                  </div>
                ) : (
                  <div className="p-4 space-y-2.5">
                    {data.recent_comments.length === 0 ? (
                      <div className="py-10 text-center text-xs text-[#8a8b91]">Belum ada komentar.</div>
                    ) : (
                      data.recent_comments.map((c) => (
                        <div key={c.id} className="rounded-xl border border-white/10 bg-white/[0.04] p-3">
                          <div className="flex items-center justify-between text-[11px] text-[#8a8b91]">
                            <span className="truncate">di {c.post_title || c.post_caption.slice(0, 32)}</span>
                            <span className="ml-2 shrink-0">{fmtTime(c.created_at)}</span>
                          </div>
                          <p className="mt-1 text-[13px] text-white/95">{c.body}</p>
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
