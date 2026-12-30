import React, { useMemo, useState } from 'react';
import {
  Home, Search, Compass, Clapperboard, Send, Heart, PlusSquare, User,
  MessageCircle, Bookmark, Repeat2, Trash2, ChevronLeft, ChevronRight,
  X, Eye, Cpu, Sun, Moon, Sparkles, Grid, MoreHorizontal,
} from 'lucide-react';
import { api, countdownLabel, formatCount, heatColor, heatLabel, timeAgo } from '../../lib/api';
import type { AppKey, AppStateOverview, NotificationItem, Persona, Post, Story } from '../../lib/types';
import { Avatar, PersonaTag } from '../../components/Avatar';

interface MiragramAppProps {
  posts: Post[];
  stories: Story[];
  personas: Persona[];
  notifications: NotificationItem[];
  state: AppStateOverview;
  onRefreshPosts: () => void;
  onRefreshStories: () => void;
  onOpenUpload: (app: 'tiktoxin' | 'miragram') => void;
  onSharePost: (post: Post) => void;
  onSwitchApp: (app: AppKey) => void;
  onOpenCommand: (tab?: 'mcp' | 'telemetry' | 'personas' | 'settings') => void;
  onToggleTheme: () => void;
  onReadAllNotifs: () => void;
}

type Section = 'home' | 'explore' | 'profile';

export const MiragramApp: React.FC<MiragramAppProps> = ({
  posts,
  stories,
  personas,
  notifications,
  state,
  onRefreshPosts,
  onRefreshStories,
  onOpenUpload,
  onSharePost,
  onSwitchApp,
  onOpenCommand,
  onToggleTheme,
  onReadAllNotifs,
}) => {
  const isDark = state.theme === 'dark';
  const [section, setSection] = useState<Section>('home');
  const [searchOpen, setSearchOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [detailPostId, setDetailPostId] = useState<string | null>(null);
  const [activeStory, setActiveStory] = useState<Story | null>(null);
  const [storyReply, setStoryReply] = useState('');
  const [inlineComment, setInlineComment] = useState<Record<string, string>>({});
  const [modalComment, setModalComment] = useState('');
  const [popHeartId, setPopHeartId] = useState<string | null>(null);
  const [carouselIdx, setCarouselIdx] = useState<Record<string, number>>({});
  const [profileTab, setProfileTab] = useState<'posts' | 'reposted' | 'saved'>('posts');
  const [showAddStory, setShowAddStory] = useState(false);
  const [newStoryText, setNewStoryText] = useState('');

  const detailPost = useMemo(
    () => posts.find((p) => p.id === detailPostId) || null,
    [posts, detailPostId]
  );

  const filteredPosts = useMemo(() => {
    if (!searchQuery.trim()) return posts;
    const q = searchQuery.toLowerCase();
    return posts.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        p.caption.toLowerCase().includes(q) ||
        p.domain_label.toLowerCase().includes(q) ||
        p.hashtags.some((h) => h.toLowerCase().includes(q))
    );
  }, [posts, searchQuery]);

  const igUnread = notifications.filter((n) => n.app === 'miragram' && !n.read).length;

  async function interact(post: Post, action: 'like' | 'save' | 'repost') {
    await api(`/api/posts/${post.id}/interact`, {
      method: 'POST',
      body: JSON.stringify({ action }),
    });
    if (action === 'like' && !post.user_liked) {
      setPopHeartId(post.id);
      setTimeout(() => setPopHeartId(null), 750);
    }
    onRefreshPosts();
  }

  async function submitComment(postId: string, body: string, clear: () => void) {
    if (!body.trim()) return;
    await api(`/api/posts/${postId}/comments`, {
      method: 'POST',
      body: JSON.stringify({ body: body.trim() }),
    });
    clear();
    onRefreshPosts();
  }

  async function deletePost(postId: string) {
    if (!window.confirm('Hapus unggahan Miragram ini?')) return;
    await api(`/api/posts/${postId}`, { method: 'DELETE' });
    if (detailPostId === postId) setDetailPostId(null);
    onRefreshPosts();
  }

  async function openStory(s: Story) {
    setActiveStory(s);
    setStoryReply('');
    await api(`/api/stories/${s.id}/seen`, { method: 'POST' }).catch(() => {});
    onRefreshStories();
  }

  async function sendStoryReply(e: React.FormEvent) {
    e.preventDefault();
    if (!activeStory || !storyReply.trim()) return;
    await api(`/api/stories/${activeStory.id}/reply`, {
      method: 'POST',
      body: JSON.stringify({ body: storyReply.trim() }),
    });
    setStoryReply('');
    setActiveStory(null);
    onSwitchApp('chatarsis');
  }

  async function createStory(e: React.FormEvent) {
    e.preventDefault();
    if (!newStoryText.trim()) return;
    await api('/api/stories', {
      method: 'POST',
      body: JSON.stringify({
        text: newStoryText.trim(),
        bg_gradient: 'from-fuchsia-950 via-zinc-950 to-black',
      }),
    });
    setNewStoryText('');
    setShowAddStory(false);
    onRefreshStories();
  }

  const profilePosts = posts.filter((p) =>
    profileTab === 'posts' ? p.author_type === 'user' : profileTab === 'reposted' ? p.user_reposted === 1 : p.saved === 1
  );

  const borderCls = isDark ? 'border-[#262626]' : 'border-zinc-200';
  const surfaceCls = isDark ? 'bg-black text-white' : 'bg-white text-zinc-900';

  return (
    <div className={`flex h-screen w-screen overflow-hidden ${surfaceCls}`}>
      {/* Left Instagram Desktop Navigation Rail */}
      <aside className={`flex w-[244px] shrink-0 flex-col justify-between border-r px-3 py-5 ${borderCls}`}>
        <div className="space-y-6">
          {/* Wordmark */}
          <div className="px-3">
            <h1 className="font-editorial text-[34px] italic leading-none tracking-tight">Miragram</h1>
            <p className="mt-1 text-[9px] font-semibold uppercase tracking-[0.22em] text-zinc-500">
              Cermin Ilusi & Realitas
            </p>
          </div>

          <nav className="space-y-1">
            {[
              { id: 'home', label: 'Beranda', icon: Home, onClick: () => { setSection('home'); setSearchOpen(false); setNotifOpen(false); } },
              { id: 'search', label: 'Cari', icon: Search, onClick: () => { setSearchOpen((v) => !v); setNotifOpen(false); } },
              { id: 'explore', label: 'Jelajahi', icon: Compass, onClick: () => { setSection('explore'); setSearchOpen(false); setNotifOpen(false); } },
              { id: 'reels', label: 'Reels (TikToxin)', icon: Clapperboard, onClick: () => onSwitchApp('tiktoxin') },
              { id: 'messages', label: 'Pesan (Chatarsis)', icon: Send, badge: state.counts.unread_chats, onClick: () => onSwitchApp('chatarsis') },
              {
                id: 'notif',
                label: 'Notifikasi',
                icon: Heart,
                badge: igUnread,
                onClick: () => {
                  setNotifOpen((v) => !v);
                  setSearchOpen(false);
                  if (igUnread > 0) onReadAllNotifs();
                },
              },
              { id: 'create', label: 'Buat', icon: PlusSquare, onClick: () => onOpenUpload('miragram') },
              { id: 'profile', label: 'Profil', icon: User, onClick: () => { setSection('profile'); setSearchOpen(false); setNotifOpen(false); } },
            ].map((item) => {
              const Icon = item.icon;
              const active =
                (item.id === section && !searchOpen && !notifOpen) ||
                (item.id === 'search' && searchOpen) ||
                (item.id === 'notif' && notifOpen);
              return (
                <button
                  key={item.id}
                  onClick={item.onClick}
                  className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-[15px] transition ${
                    active
                      ? isDark
                        ? 'bg-white/10 font-bold text-white'
                        : 'bg-zinc-100 font-bold text-zinc-900'
                      : isDark
                        ? 'font-medium text-zinc-300 hover:bg-white/[0.06]'
                        : 'font-medium text-zinc-700 hover:bg-zinc-100'
                  }`}
                >
                  <span className="flex items-center gap-3.5">
                    <Icon className={`h-5 w-5 ${active ? 'stroke-[2.5]' : ''}`} />
                    {item.label}
                  </span>
                  {item.badge ? (
                    <span className="rounded-full bg-[#ff3040] px-1.5 py-0.5 text-[10px] font-bold text-white">
                      {item.badge}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="space-y-1.5 px-1">
          <button
            onClick={() => onOpenCommand('mcp')}
            className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-xs font-semibold transition ${
              isDark ? 'bg-white/[0.06] text-zinc-200 hover:bg-white/[0.1]' : 'bg-zinc-100 text-zinc-800'
            }`}
          >
            <span className="flex items-center gap-2">
              <Cpu className="h-4 w-4 text-cyan-400" />
              Antrian MCP
            </span>
            <span className="rounded-full bg-cyan-400/20 px-1.5 py-0.5 text-[10px] font-bold text-cyan-300">
              {state.counts.pending_mcp}
            </span>
          </button>
          <button
            onClick={onToggleTheme}
            className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-zinc-400 transition ${
              isDark ? 'hover:bg-white/[0.05] hover:text-white' : 'hover:bg-zinc-100 hover:text-black'
            }`}
          >
            {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            Tema {isDark ? 'Terang' : 'Gelap'}
          </button>
        </div>
      </aside>

      {/* Slide-over Search Panel */}
      {searchOpen && (
        <div className={`w-[340px] shrink-0 border-r p-5 overflow-y-auto ${borderCls} ${isDark ? 'bg-[#09090b]' : 'bg-zinc-50'}`}>
          <h2 className="text-xl font-bold mb-4">Cari</h2>
          <input
            autoFocus
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari caption, #tagar, domain..."
            className={`w-full rounded-xl px-3.5 py-2.5 text-sm outline-none ${isDark ? 'bg-white/10 text-white' : 'bg-zinc-200 text-zinc-900'}`}
          />
          <div className="mt-4 space-y-2">
            {filteredPosts.map((p) => (
              <button
                key={p.id}
                onClick={() => setDetailPostId(p.id)}
                className="flex w-full items-center gap-3 rounded-xl p-2 text-left hover:bg-white/5"
              >
                <div className={`h-12 w-12 shrink-0 overflow-hidden rounded-lg bg-gradient-to-br ${p.bg_gradient}`}>
                  {p.media_urls[0] && p.media_type === 'image' && (
                    <img src={p.media_urls[0]} alt="" className="h-full w-full object-cover" />
                  )}
                </div>
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold">{p.title || p.caption}</p>
                  <p className="text-[11px] text-zinc-500">{p.domain_label} • {p.views_count} dilihat</p>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Slide-over Notifications Panel */}
      {notifOpen && (
        <div className={`w-[360px] shrink-0 border-r p-5 overflow-y-auto ${borderCls} ${isDark ? 'bg-[#09090b]' : 'bg-zinc-50'}`}>
          <h2 className="text-xl font-bold mb-4">Notifikasi</h2>
          <div className="space-y-3">
            {notifications.map((n) => (
              <div key={n.id} className="flex items-start gap-3">
                <Avatar initials={n.persona?.initials || 'DM'} gradient={n.persona?.avatar_gradient} size="sm" />
                <div className="min-w-0 text-xs">
                  <p className="leading-snug">{n.preview}</p>
                  <p className="mt-0.5 text-[10px] text-zinc-500 uppercase">{n.app} • {timeAgo(n.created_at)}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Main Content */}
      {section === 'home' && (
        <main className="flex flex-1 justify-center overflow-y-auto px-6 py-6">
          <div className="flex w-full max-w-[920px] gap-12">
            {/* Center Feed Column */}
            <div className="w-full max-w-[500px] min-w-0 flex-1 space-y-6 pb-16">
              {/* Stories Tray */}
              <div className={`flex items-center gap-4 overflow-x-auto rounded-xl border px-4 py-3.5 no-scrollbar ${borderCls}`}>
                <button
                  onClick={() => setShowAddStory(true)}
                  className="flex shrink-0 flex-col items-center gap-1.5"
                >
                  <div className="relative">
                    <Avatar
                      initials={state.user_profile.avatar_initials}
                      gradient={state.user_profile.avatar_color}
                      size="lg"
                    />
                    <span className="absolute right-0 bottom-0 flex h-5 w-5 items-center justify-center rounded-full border-2 border-black bg-sky-500 text-xs font-bold text-white">
                      +
                    </span>
                  </div>
                  <span className="w-16 truncate text-center text-[11px] text-zinc-400">Cerita kamu</span>
                </button>
                {stories.map((s) => (
                  <button
                    key={s.id}
                    onClick={() => openStory(s)}
                    className="flex shrink-0 flex-col items-center gap-1.5"
                  >
                    <Avatar
                      initials={s.persona?.initials || state.user_profile.avatar_initials}
                      gradient={s.persona?.avatar_gradient || state.user_profile.avatar_color}
                      size="lg"
                      ring={!s.seen_by_user}
                    />
                    <span className="w-16 truncate text-center text-[11px]">
                      {s.author_type === 'user' ? 'kamu' : s.persona?.display_name}
                    </span>
                  </button>
                ))}
              </div>

              {/* Feed Cards */}
              {posts.map((post) => {
                const idx = carouselIdx[post.id] || 0;
                const media = post.media_urls[idx];
                const topComments = post.comments.slice(0, 2);

                return (
                  <article key={post.id} className={`border-b pb-6 ${borderCls}`}>
                    {/* Header */}
                    <div className="mb-3 flex items-center justify-between">
                      <div className="flex items-center gap-2.5">
                        <Avatar
                          initials={
                            post.author_type === 'persona'
                              ? post.author_persona?.initials || 'AG'
                              : state.user_profile.avatar_initials
                          }
                          gradient={
                            post.author_type === 'persona'
                              ? post.author_persona?.avatar_gradient
                              : state.user_profile.avatar_color
                          }
                          size="sm"
                          ring={post.ego_heat >= 75}
                          verified={Boolean(post.author_persona?.verified)}
                        />
                        <div>
                          <div className="flex items-center gap-1.5">
                            <span className="text-[13px] font-bold">
                              {post.author_type === 'persona' ? post.author_persona?.handle : state.user_profile.handle}
                            </span>
                            <span className="text-xs text-zinc-500">• {timeAgo(post.created_at)}</span>
                          </div>
                          <p className="text-[11px] text-zinc-500">{post.domain_label}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${heatColor(post.ego_heat)}`}>
                          {heatLabel(post.ego_heat)} {post.ego_heat}
                        </span>
                        {post.author_type === 'user' && (
                          <button onClick={() => deletePost(post.id)} className="text-zinc-500 hover:text-rose-400">
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Media Frame */}
                    <div
                      onDoubleClick={() => interact(post, 'like')}
                      className={`relative overflow-hidden rounded-lg border ${borderCls} bg-zinc-950`}
                    >
                      {post.media_type === 'video' && media ? (
                        <video src={media} controls loop playsInline className="aspect-[4/5] w-full object-cover" />
                      ) : (post.media_type === 'image' || post.media_type === 'carousel') && media ? (
                        <div className="relative">
                          <img src={media} alt={post.title} className="aspect-square w-full object-cover" />
                          {post.media_urls.length > 1 && (
                            <>
                              <button
                                onClick={() =>
                                  setCarouselIdx((prev) => ({
                                    ...prev,
                                    [post.id]: Math.max(0, (prev[post.id] || 0) - 1),
                                  }))
                                }
                                className="absolute top-1/2 left-2 -translate-y-1/2 rounded-full bg-black/60 p-1 text-white"
                              >
                                <ChevronLeft className="h-4 w-4" />
                              </button>
                              <button
                                onClick={() =>
                                  setCarouselIdx((prev) => ({
                                    ...prev,
                                    [post.id]: Math.min(post.media_urls.length - 1, (prev[post.id] || 0) + 1),
                                  }))
                                }
                                className="absolute top-1/2 right-2 -translate-y-1/2 rounded-full bg-black/60 p-1 text-white"
                              >
                                <ChevronRight className="h-4 w-4" />
                              </button>
                              <div className="absolute bottom-3 left-1/2 flex -translate-x-1/2 gap-1.5">
                                {post.media_urls.map((_, i) => (
                                  <span
                                    key={i}
                                    className={`h-1.5 w-1.5 rounded-full ${i === idx ? 'bg-white' : 'bg-white/40'}`}
                                  />
                                ))}
                              </div>
                            </>
                          )}
                        </div>
                      ) : (
                        <div className={`flex aspect-square flex-col items-center justify-center bg-gradient-to-br p-10 text-center ${post.bg_gradient}`}>
                          {post.title && <h3 className="text-2xl font-bold text-white">{post.title}</h3>}
                          <p className="mt-3 text-sm leading-relaxed text-zinc-200">{post.caption}</p>
                        </div>
                      )}

                      {popHeartId === post.id && (
                        <div className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2">
                          <Heart className="h-24 w-24 animate-heart-pop fill-white text-white drop-shadow-xl" />
                        </div>
                      )}
                    </div>

                    {/* Action Bar */}
                    <div className="mt-3 flex items-center justify-between">
                      <div className="flex items-center gap-4">
                        <button onClick={() => interact(post, 'like')} className="transition hover:opacity-70">
                          <Heart className={`h-6 w-6 ${post.user_liked ? 'fill-[#ff3040] text-[#ff3040]' : ''}`} />
                        </button>
                        <button onClick={() => setDetailPostId(post.id)} className="transition hover:opacity-70">
                          <MessageCircle className="h-6 w-6" />
                        </button>
                        <button onClick={() => interact(post, 'repost')} className="transition hover:opacity-70" title="Repost">
                          <Repeat2 className={`h-6 w-6 ${post.user_reposted ? 'text-emerald-400' : ''}`} />
                        </button>
                        <button onClick={() => onSharePost(post)} className="transition hover:opacity-70" title="Kirim ke Chatarsis">
                          <Send className="h-6 w-6" />
                        </button>
                      </div>
                      <button onClick={() => interact(post, 'save')} className="transition hover:opacity-70">
                        <Bookmark className={`h-6 w-6 ${post.saved ? (isDark ? 'fill-white' : 'fill-black') : ''}`} />
                      </button>
                    </div>

                    {/* Calm Reality Stats */}
                    <div className="mt-2.5 flex items-center gap-3 text-[13px] font-semibold">
                      <span>{formatCount(post.likes_count)} suka</span>
                      <span className="inline-flex items-center gap-1 text-xs font-normal text-zinc-500">
                        <Eye className="h-3.5 w-3.5" /> {post.views_count} dilihat (sebagian besar cuma lewat)
                      </span>
                    </div>

                    {/* Caption */}
                    <p className="mt-1.5 text-[13.5px] leading-snug">
                      <strong className="mr-1.5">
                        {post.author_type === 'persona' ? post.author_persona?.handle : state.user_profile.handle}
                      </strong>
                      {post.caption}
                    </p>

                    {post.mcp_status === 'pending' && (
                      <button
                        onClick={() => onOpenCommand('mcp')}
                        className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-cyan-500/30 bg-cyan-500/10 px-2.5 py-0.5 text-[11px] font-medium text-cyan-300"
                      >
                        <Sparkles className="h-3 w-3" /> Menunggu respons MCP Antigravity
                      </button>
                    )}

                    {post.scheduled_count > 0 && post.next_delivery_at && (
                      <p className="mt-1.5 text-[11px] text-amber-300">
                        {post.scheduled_count} komentar/reaksi dijadwalkan ({countdownLabel(post.next_delivery_at)})
                      </p>
                    )}

                    {/* Comments Preview */}
                    {post.comments_count > 2 && (
                      <button
                        onClick={() => setDetailPostId(post.id)}
                        className="mt-1.5 block text-xs text-zinc-500 hover:text-zinc-300"
                      >
                        Lihat semua {post.comments_count} komentar
                      </button>
                    )}
                    <div className="mt-1 space-y-1">
                      {topComments.map((c) => (
                        <div key={c.id} className="flex flex-wrap items-center gap-1.5 text-[13px]">
                          <strong>{c.persona?.handle || state.user_profile.handle}</strong>
                          <PersonaTag persona={c.persona} psychTag={c.psych_tag} showSpoiler={state.spoiler_tags} />
                          <span className={isDark ? 'text-zinc-200' : 'text-zinc-800'}>{c.body}</span>
                        </div>
                      ))}
                    </div>

                    {/* Inline comment box */}
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        submitComment(post.id, inlineComment[post.id] || '', () =>
                          setInlineComment((prev) => ({ ...prev, [post.id]: '' }))
                        );
                      }}
                      className="mt-2 flex items-center gap-2"
                    >
                      <input
                        value={inlineComment[post.id] || ''}
                        onChange={(e) => setInlineComment((prev) => ({ ...prev, [post.id]: e.target.value }))}
                        placeholder="Tambahkan komentar..."
                        className="flex-1 bg-transparent text-xs outline-none placeholder-zinc-500"
                      />
                      {(inlineComment[post.id] || '').trim() && (
                        <button type="submit" className="text-xs font-bold text-sky-400 hover:text-sky-300">
                          Kirim
                        </button>
                      )}
                    </form>
                  </article>
                );
              })}
            </div>

            {/* Right Desktop Sidebar */}
            <aside className="hidden w-[300px] shrink-0 space-y-5 xl:block">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <Avatar
                    initials={state.user_profile.avatar_initials}
                    gradient={state.user_profile.avatar_color}
                    size="md"
                  />
                  <div>
                    <p className="text-sm font-bold">{state.user_profile.handle}</p>
                    <p className="text-xs text-zinc-500">{state.user_profile.display_name}</p>
                  </div>
                </div>
                <button onClick={() => onOpenCommand('telemetry')} className="text-xs font-semibold text-sky-400 hover:underline">
                  Cermin
                </button>
              </div>

              {/* Pulse Card */}
              <div className={`rounded-2xl border p-4 space-y-2.5 ${borderCls} ${isDark ? 'bg-white/[0.025]' : 'bg-zinc-50'}`}>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-zinc-400">Pulse Realitas Hari Ini</span>
                  <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${heatColor(state.avg_ego_heat)}`}>
                    {state.avg_ego_heat}/100
                  </span>
                </div>
                <p className="text-xs leading-relaxed text-zinc-400">
                  Tidak semua pencapaian butuh panggung. Antrian MCP: <strong className="text-cyan-300">{state.counts.pending_mcp}</strong> event.
                </p>
                <button
                  onClick={() => onOpenCommand('mcp')}
                  className="w-full rounded-lg bg-white/10 py-1.5 text-xs font-semibold hover:bg-white/15"
                >
                  Buka Command Center
                </button>
              </div>

              {/* Persona Roster */}
              <div className="space-y-3">
                <p className="text-xs font-bold text-zinc-400">Agen Cermin Realitas</p>
                {personas.slice(0, 6).map((p) => (
                  <div key={p.id} className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Avatar initials={p.initials} gradient={p.avatar_gradient} size="sm" verified={Boolean(p.verified)} />
                      <div className="min-w-0">
                        <p className="truncate text-xs font-bold">{p.handle}</p>
                        <p className="truncate text-[10px] text-zinc-500">{p.short_label}</p>
                      </div>
                    </div>
                    <button
                      onClick={() => onSwitchApp('chatarsis')}
                      className="text-[11px] font-semibold text-sky-400 hover:underline"
                    >
                      Chat
                    </button>
                  </div>
                ))}
              </div>
            </aside>
          </div>
        </main>
      )}

      {/* Explore Grid */}
      {section === 'explore' && (
        <main className="flex-1 overflow-y-auto p-6">
          <div className="mx-auto grid max-w-4xl grid-cols-3 gap-1.5">
            {posts.map((p) => (
              <button
                key={p.id}
                onClick={() => setDetailPostId(p.id)}
                className={`group relative aspect-square overflow-hidden bg-gradient-to-br ${p.bg_gradient}`}
              >
                {p.media_type === 'image' && p.media_urls[0] ? (
                  <img src={p.media_urls[0]} alt="" className="h-full w-full object-cover" />
                ) : p.media_type === 'video' && p.media_urls[0] ? (
                  <video src={p.media_urls[0]} muted className="h-full w-full object-cover" />
                ) : (
                  <div className="flex h-full items-center justify-center p-4 text-center">
                    <p className="line-clamp-4 text-xs font-semibold text-white">{p.title || p.caption}</p>
                  </div>
                )}
                <div className="absolute inset-0 flex items-center justify-center gap-5 bg-black/55 opacity-0 transition group-hover:opacity-100 text-sm font-bold text-white">
                  <span className="flex items-center gap-1"><Heart className="h-4 w-4 fill-white" /> {p.likes_count}</span>
                  <span className="flex items-center gap-1"><MessageCircle className="h-4 w-4 fill-white" /> {p.comments_count}</span>
                </div>
              </button>
            ))}
          </div>
        </main>
      )}

      {/* Profile Page */}
      {section === 'profile' && (
        <main className="flex-1 overflow-y-auto p-8">
          <div className="mx-auto max-w-4xl space-y-8">
            <div className="flex items-center gap-10">
              <Avatar initials={state.user_profile.avatar_initials} gradient={state.user_profile.avatar_color} size="xl" />
              <div className="space-y-3">
                <div className="flex items-center gap-3">
                  <h2 className="text-xl font-semibold">{state.user_profile.handle}</h2>
                  <button
                    onClick={() => onOpenCommand('settings')}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${isDark ? 'bg-white/12' : 'bg-zinc-200'}`}
                  >
                    Pengaturan
                  </button>
                </div>
                <div className="flex gap-6 text-sm">
                  <span><strong>{posts.filter((p) => p.author_type === 'user').length}</strong> kiriman</span>
                  <span><strong>{state.user_profile.followers}</strong> pengikut</span>
                  <span><strong>{state.user_profile.following}</strong> mengikuti</span>
                </div>
                <div className="text-xs leading-relaxed">
                  <p className="font-bold">{state.user_profile.display_name}</p>
                  <p className="max-w-md text-zinc-400">{state.user_profile.bio}</p>
                </div>
              </div>
            </div>

            <div className={`flex justify-center gap-10 border-t text-xs font-bold uppercase tracking-widest ${borderCls}`}>
              {[
                { id: 'posts', label: 'Postingan', icon: Grid },
                { id: 'reposted', label: 'Repost', icon: Repeat2 },
                { id: 'saved', label: 'Tersimpan', icon: Bookmark },
              ].map((t) => {
                const Icon = t.icon;
                return (
                  <button
                    key={t.id}
                    onClick={() => setProfileTab(t.id as any)}
                    className={`flex items-center gap-1.5 border-t pt-3 ${
                      profileTab === t.id ? (isDark ? 'border-white text-white' : 'border-black text-black') : 'border-transparent text-zinc-500'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" /> {t.label}
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              {profilePosts.map((p) => (
                <button
                  key={p.id}
                  onClick={() => setDetailPostId(p.id)}
                  className={`aspect-square overflow-hidden bg-gradient-to-br ${p.bg_gradient}`}
                >
                  {p.media_type === 'image' && p.media_urls[0] ? (
                    <img src={p.media_urls[0]} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <div className="flex h-full items-center justify-center p-4 text-center">
                      <p className="line-clamp-4 text-xs font-semibold text-white">{p.title || p.caption}</p>
                    </div>
                  )}
                </button>
              ))}
            </div>
          </div>
        </main>
      )}

      {/* Split Post Detail Modal (authentic Instagram Web modal) */}
      {detailPost && (
        <div
          onClick={() => setDetailPostId(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-6 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`flex h-[84vh] w-full max-w-5xl overflow-hidden rounded-xl border ${borderCls} ${isDark ? 'bg-[#0b0b0d]' : 'bg-white'}`}
          >
            <div className={`flex flex-1 items-center justify-center bg-gradient-to-br ${detailPost.bg_gradient}`}>
              {detailPost.media_type === 'image' && detailPost.media_urls[0] ? (
                <img src={detailPost.media_urls[0]} alt="" className="max-h-full max-w-full object-contain" />
              ) : detailPost.media_type === 'video' && detailPost.media_urls[0] ? (
                <video src={detailPost.media_urls[0]} controls className="max-h-full max-w-full" />
              ) : (
                <div className="p-10 text-center">
                  <h3 className="text-2xl font-bold text-white">{detailPost.title}</h3>
                  <p className="mt-3 text-sm text-zinc-200">{detailPost.caption}</p>
                </div>
              )}
            </div>

            <div className={`flex w-[390px] shrink-0 flex-col border-l ${borderCls}`}>
              <div className={`flex items-center justify-between border-b px-4 py-3 ${borderCls}`}>
                <span className="text-xs font-bold">
                  @{detailPost.author_persona?.handle || state.user_profile.handle}
                </span>
                <button onClick={() => setDetailPostId(null)}>
                  <X className="h-4 w-4 text-zinc-400" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto p-4 space-y-4">
                <p className="text-xs leading-relaxed text-zinc-300">{detailPost.caption}</p>
                {detailPost.comments.map((c) => (
                  <div key={c.id} className="flex items-start gap-2.5 text-xs">
                    <Avatar
                      initials={c.persona?.initials || state.user_profile.avatar_initials}
                      gradient={c.persona?.avatar_gradient}
                      size="xs"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <strong>{c.persona?.handle || state.user_profile.handle}</strong>
                        <PersonaTag persona={c.persona} psychTag={c.psych_tag} showSpoiler={state.spoiler_tags} />
                      </div>
                      <p className="mt-0.5 leading-relaxed text-zinc-200">{c.body}</p>
                      <span className="text-[10px] text-zinc-500">{timeAgo(c.created_at)}</span>
                    </div>
                  </div>
                ))}
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  submitComment(detailPost.id, modalComment, () => setModalComment(''));
                }}
                className={`flex items-center gap-2 border-t p-3 ${borderCls}`}
              >
                <input
                  value={modalComment}
                  onChange={(e) => setModalComment(e.target.value)}
                  placeholder="Tulis balasan jujur..."
                  className="flex-1 bg-transparent text-xs outline-none"
                />
                <button type="submit" className="text-xs font-bold text-sky-400">
                  Kirim
                </button>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Story Viewer */}
      {activeStory && (
        <div
          onClick={() => setActiveStory(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-6"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`relative flex aspect-[9/16] max-h-[85vh] w-[360px] flex-col justify-between overflow-hidden rounded-2xl border border-white/15 bg-gradient-to-br p-5 ${activeStory.bg_gradient}`}
          >
            <div>
              <div className="h-0.5 w-full overflow-hidden rounded-full bg-white/25">
                <div className="h-full w-2/3 bg-white" />
              </div>
              <div className="mt-3 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Avatar
                    initials={activeStory.persona?.initials || state.user_profile.avatar_initials}
                    gradient={activeStory.persona?.avatar_gradient}
                    size="xs"
                  />
                  <span className="text-xs font-bold text-white">
                    {activeStory.author_type === 'user' ? 'kamu' : activeStory.persona?.handle}
                  </span>
                </div>
                <button onClick={() => setActiveStory(null)} className="text-white">
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <p className="whitespace-pre-line text-center text-xl font-bold leading-snug text-white">{activeStory.text}</p>
            <form onSubmit={sendStoryReply} className="flex items-center gap-2">
              <input
                value={storyReply}
                onChange={(e) => setStoryReply(e.target.value)}
                placeholder="Balas ke Chatarsis..."
                className="flex-1 rounded-full border border-white/25 bg-black/35 px-4 py-2 text-xs text-white outline-none placeholder-zinc-300"
              />
              <button type="submit" className="rounded-full bg-white/20 p-2 text-white">
                <Send className="h-3.5 w-3.5" />
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Create Story Modal */}
      {showAddStory && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
          <form
            onSubmit={createStory}
            className="w-full max-w-sm rounded-2xl border border-white/12 bg-[#16161a] p-5 space-y-3 text-white"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold">Buat Story Refleksi</h3>
              <button type="button" onClick={() => setShowAddStory(false)}>
                <X className="h-4 w-4 text-zinc-400" />
              </button>
            </div>
            <textarea
              rows={3}
              value={newStoryText}
              onChange={(e) => setNewStoryText(e.target.value)}
              placeholder="Pikiran singkat 24 jam..."
              className="w-full resize-none rounded-xl border border-white/12 bg-black/40 p-3 text-xs outline-none"
            />
            <button type="submit" className="w-full rounded-xl bg-gradient-to-r from-fuchsia-600 to-amber-500 py-2 text-xs font-bold text-white">
              Posting Story
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
