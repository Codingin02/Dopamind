import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Home, Users, Compass, PlusSquare, Bell, User, Search, Heart, MessageCircle,
  Bookmark, Repeat2, Share2, Play, Pause, Volume2, VolumeX, ChevronUp, ChevronDown,
  Music2, Eye, Clock, Send, Trash2, Sparkles, MessageSquareHeart, Camera, Cpu,
} from 'lucide-react';
import { api, countdownLabel, formatCount, heatColor, heatLabel, timeAgo } from '../../lib/api';
import type { AppKey, AppStateOverview, NotificationItem, Persona, Post, PostComment } from '../../lib/types';
import { Avatar, PersonaTag } from '../../components/Avatar';

interface TikToxinAppProps {
  posts: Post[];
  state: AppStateOverview;
  personas: Persona[];
  notifications: NotificationItem[];
  onRefreshPosts: () => void;
  onOpenUpload: (app: 'tiktoxin' | 'miragram') => void;
  onSharePost: (post: Post) => void;
  onSwitchApp: (app: AppKey) => void;
  onOpenCommand: (tab?: 'mcp' | 'telemetry' | 'personas' | 'settings') => void;
  onReadAllNotifs: () => void;
}

type Section = 'foryou' | 'following' | 'explore' | 'activity' | 'profile';

export const TikToxinApp: React.FC<TikToxinAppProps> = ({
  posts,
  state,
  personas,
  notifications,
  onRefreshPosts,
  onOpenUpload,
  onSharePost,
  onSwitchApp,
  onOpenCommand,
  onReadAllNotifs,
}) => {
  const isDark = state.theme === 'dark';
  const [section, setSection] = useState<Section>('foryou');
  const [activeIndex, setActiveIndex] = useState(0);
  const [search, setSearch] = useState('');
  const [muted, setMuted] = useState(true);
  const [paused, setPaused] = useState(false);
  const [commentOpen, setCommentOpen] = useState(true);
  const [commentText, setCommentText] = useState('');
  const [replyTo, setReplyTo] = useState<PostComment | null>(null);
  const [showEgoNote, setShowEgoNote] = useState(true);
  const [captionExpanded, setCaptionExpanded] = useState(false);
  const [heartPop, setHeartPop] = useState(false);
  const [progress, setProgress] = useState(0);
  const [sessionSec, setSessionSec] = useState(0);
  const [profileTab, setProfileTab] = useState<'posts' | 'reposted' | 'saved'>('posts');
  const [domainFilter, setDomainFilter] = useState('all');
  const videoRef = useRef<HTMLVideoElement>(null);

  // Subtle dopamine awareness timer
  useEffect(() => {
    const id = window.setInterval(() => setSessionSec((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, []);

  const filteredPosts = useMemo(() => {
    let list = [...posts];
    if (section === 'following') {
      list = list.filter((p) => p.author_type === 'persona' || p.author_type === 'user');
    }
    if (domainFilter !== 'all') {
      list = list.filter((p) => p.domain === domainFilter);
    }
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter(
        (p) =>
          p.title.toLowerCase().includes(q) ||
          p.caption.toLowerCase().includes(q) ||
          p.hashtags.some((h) => h.toLowerCase().includes(q)) ||
          p.domain_label.toLowerCase().includes(q)
      );
    }
    return list;
  }, [posts, section, domainFilter, search]);

  const currentPost = filteredPosts[Math.min(activeIndex, Math.max(0, filteredPosts.length - 1))] || null;

  useEffect(() => {
    if (activeIndex >= filteredPosts.length && filteredPosts.length > 0) {
      setActiveIndex(0);
    }
  }, [filteredPosts.length, activeIndex]);

  useEffect(() => {
    setProgress(0);
    setPaused(false);
    setCaptionExpanded(false);
    if (currentPost) {
      api(`/api/posts/${currentPost.id}/interact`, {
        method: 'POST',
        body: JSON.stringify({ action: 'view' }),
      }).catch(() => {});
    }
  }, [currentPost?.id]);

  // Keyboard navigation like real TikTok desktop
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (section !== 'foryou' && section !== 'following') return;
      if (e.key === 'ArrowDown' || e.key.toLowerCase() === 'j') {
        e.preventDefault();
        setActiveIndex((i) => Math.min(filteredPosts.length - 1, i + 1));
      } else if (e.key === 'ArrowUp' || e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setActiveIndex((i) => Math.max(0, i - 1));
      } else if (e.key === ' ') {
        e.preventDefault();
        togglePlay();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [section, filteredPosts.length]);

  function togglePlay() {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) {
      v.play().catch(() => {});
      setPaused(false);
    } else {
      v.pause();
      setPaused(true);
    }
  }

  async function interact(post: Post, action: 'like' | 'save' | 'repost') {
    await api(`/api/posts/${post.id}/interact`, {
      method: 'POST',
      body: JSON.stringify({ action }),
    });
    if (action === 'like' && !post.user_liked) {
      setHeartPop(true);
      setTimeout(() => setHeartPop(false), 750);
    }
    onRefreshPosts();
  }

  async function deletePost(postId: string) {
    if (!window.confirm('Hapus unggahan ini dari TikToxin?')) return;
    await api(`/api/posts/${postId}`, { method: 'DELETE' });
    onRefreshPosts();
  }

  async function sendComment(e: React.FormEvent) {
    e.preventDefault();
    if (!currentPost || !commentText.trim()) return;
    await api(`/api/posts/${currentPost.id}/comments`, {
      method: 'POST',
      body: JSON.stringify({
        body: commentText.trim(),
        parent_id: replyTo?.id || null,
      }),
    });
    setCommentText('');
    setReplyTo(null);
    onRefreshPosts();
  }

  async function likeComment(commentId: string) {
    await api(`/api/comments/${commentId}/like`, { method: 'POST' });
    onRefreshPosts();
  }

  const rootComments = currentPost ? currentPost.comments.filter((c) => !c.parent_id) : [];
  const childComments = (parentId: string) =>
    currentPost ? currentPost.comments.filter((c) => c.parent_id === parentId) : [];

  const profilePosts = posts.filter((p) =>
    profileTab === 'posts' ? p.author_type === 'user' : profileTab === 'reposted' ? p.user_reposted === 1 : p.saved === 1
  );

  const sessionMins = Math.floor(sessionSec / 60);
  const sessionSecs = String(sessionSec % 60).padStart(2, '0');
  const ttUnread = notifications.filter((n) => n.app === 'tiktoxin' && !n.read).length;

  return (
    <div className={`flex h-screen w-screen overflow-hidden ${isDark ? 'bg-black text-white' : 'bg-white text-zinc-900'}`}>
      {/* Left TikTok Desktop Sidebar */}
      <aside
        className={`flex w-[236px] shrink-0 flex-col border-r px-3 py-4 ${
          isDark ? 'border-white/10 bg-[#0b0b0d]' : 'border-zinc-200 bg-zinc-50'
        }`}
      >
        {/* Brand */}
        <div className="mb-4 flex items-center justify-between px-2">
          <div className="flex items-center gap-2">
            <div className="relative flex h-8 w-8 items-center justify-center rounded-lg bg-black ring-1 ring-white/15">
              <span className="absolute -left-0.5 -top-0.5 text-lg font-black text-[#25f4ee] opacity-85">T</span>
              <span className="relative text-lg font-black text-[#fe2c55]">T</span>
            </div>
            <div className="leading-none">
              <p className="text-[19px] font-black tracking-tight">TikToxin</p>
              <p className="text-[9px] font-semibold uppercase tracking-[0.2em] text-zinc-500">Detoks Dopamin</p>
            </div>
          </div>
        </div>

        {/* Search */}
        <div className="relative mb-3 px-1">
          <Search className="pointer-events-none absolute top-2.5 left-4 h-3.5 w-3.5 text-zinc-500" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari topik, #tagar..."
            className={`w-full rounded-full py-2 pr-3 pl-9 text-xs outline-none transition ${
              isDark ? 'bg-white/[0.08] text-white placeholder-zinc-500 focus:bg-white/[0.13]' : 'bg-zinc-200/70 text-zinc-900'
            }`}
          />
        </div>

        {/* Main Nav */}
        <nav className="space-y-0.5">
          {[
            { id: 'foryou', label: 'Untuk Anda', icon: Home },
            { id: 'following', label: 'Mengikuti', icon: Users },
            { id: 'explore', label: 'Jelajahi', icon: Compass },
            { id: 'activity', label: 'Aktivitas', icon: Bell, badge: ttUnread },
            { id: 'profile', label: 'Profil Saya', icon: User },
          ].map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                onClick={() => {
                  setSection(item.id as Section);
                  if (item.id === 'activity' && ttUnread > 0) onReadAllNotifs();
                }}
                className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-[13.5px] font-semibold transition ${
                  active
                    ? isDark
                      ? 'bg-white/[0.08] text-[#fe2c55]'
                      : 'bg-zinc-200 text-[#fe2c55]'
                    : isDark
                      ? 'text-zinc-300 hover:bg-white/[0.05]'
                      : 'text-zinc-700 hover:bg-zinc-200/60'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon className="h-5 w-5" />
                  {item.label}
                </span>
                {item.badge ? (
                  <span className="rounded-full bg-[#fe2c55] px-1.5 py-0.5 text-[10px] font-bold text-white">
                    {item.badge}
                  </span>
                ) : null}
              </button>
            );
          })}

          <button
            onClick={() => onOpenUpload('tiktoxin')}
            className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-[#fe2c55] py-2.5 text-sm font-bold text-white shadow-lg shadow-[#fe2c55]/20 transition hover:bg-[#e11d48]"
          >
            <PlusSquare className="h-4 w-4" />
            Unggah Video / Status
          </button>
        </nav>

        {/* Scroll friction reminder */}
        <div className={`mt-4 rounded-xl border p-2.5 text-[11px] ${isDark ? 'border-white/8 bg-white/[0.03]' : 'border-zinc-200 bg-white'}`}>
          <div className="flex items-center justify-between text-zinc-400">
            <span className="flex items-center gap-1 font-medium">
              <Clock className="h-3 w-3 text-[#25f4ee]" /> Durasi sesi
            </span>
            <span className="font-mono font-semibold text-white">{sessionMins}:{sessionSecs}</span>
          </div>
          <p className="mt-1 text-[10px] leading-snug text-zinc-500">
            Sadar: dorongan upload sering memuncak pas ego lagi hangat.
          </p>
        </div>

        {/* Following Specialist Roster */}
        <div className="mt-3 min-h-0 flex-1 overflow-y-auto px-1 no-scrollbar">
          <p className="mb-1.5 px-2 text-[10px] font-bold uppercase tracking-wider text-zinc-500">Agen Penguji Realitas</p>
          <div className="space-y-0.5">
            {personas.slice(0, 6).map((p) => (
              <div
                key={p.id}
                className={`flex items-center gap-2 rounded-lg px-2 py-1 ${isDark ? 'hover:bg-white/[0.04]' : 'hover:bg-zinc-200/50'}`}
              >
                <Avatar initials={p.initials} gradient={p.avatar_gradient} size="xs" verified={Boolean(p.verified)} />
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold">{p.display_name}</p>
                  <p className="truncate text-[10px] text-zinc-500">{p.short_label}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Ecosystem Switcher Footer */}
        <div className={`mt-3 border-t pt-3 space-y-1.5 ${isDark ? 'border-white/10' : 'border-zinc-200'}`}>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              onClick={() => onSwitchApp('chatarsis')}
              className={`relative flex items-center justify-center gap-1.5 rounded-lg border py-1.5 text-[11px] font-semibold transition ${
                isDark ? 'border-emerald-500/25 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20' : 'border-emerald-600/30 bg-emerald-50 text-emerald-700'
              }`}
            >
              <MessageSquareHeart className="h-3.5 w-3.5" />
              Chatarsis
              {state.counts.unread_chats > 0 && (
                <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-emerald-500 px-1 text-[9px] font-bold text-black">
                  {state.counts.unread_chats}
                </span>
              )}
            </button>
            <button
              onClick={() => onSwitchApp('miragram')}
              className={`flex items-center justify-center gap-1.5 rounded-lg border py-1.5 text-[11px] font-semibold transition ${
                isDark ? 'border-fuchsia-500/25 bg-fuchsia-500/10 text-fuchsia-300 hover:bg-fuchsia-500/20' : 'border-fuchsia-600/30 bg-fuchsia-50 text-fuchsia-700'
              }`}
            >
              <Camera className="h-3.5 w-3.5" />
              Miragram
            </button>
          </div>
          <button
            onClick={() => onOpenCommand('mcp')}
            className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-[11px] font-medium transition ${
              isDark ? 'bg-white/[0.05] text-zinc-300 hover:bg-white/[0.1]' : 'bg-zinc-200 text-zinc-700'
            }`}
          >
            <span className="flex items-center gap-1.5">
              <Cpu className="h-3.5 w-3.5 text-[#25f4ee]" />
              MCP & Cermin Ego
            </span>
            <span className="rounded-full bg-cyan-400/20 px-1.5 py-[1px] text-[10px] font-bold text-cyan-300">
              {state.counts.pending_mcp}
            </span>
          </button>
        </div>
      </aside>

      {/* Main Content Stage */}
      {(section === 'foryou' || section === 'following') && (
        <main className="flex min-w-0 flex-1 overflow-hidden">
          {/* Center vertical video stage */}
          <div className="relative flex flex-1 items-center justify-center gap-5 overflow-hidden px-4 py-4">
            {currentPost ? (
              <>
                {/* 9:16 TikTok Player Card */}
                <div
                  onDoubleClick={() => interact(currentPost, 'like')}
                  className={`relative flex h-full shrink-0 max-h-[calc(100vh-36px)] aspect-[9/16] max-w-full flex-col justify-end overflow-hidden rounded-2xl border border-white/12 bg-gradient-to-br shadow-2xl ${currentPost.bg_gradient || 'from-zinc-900 via-neutral-950 to-black'}`}
                >
                  {/* Media Layer */}
                  {currentPost.media_type === 'video' && currentPost.media_urls[0] ? (
                    <video
                      ref={videoRef}
                      key={currentPost.media_urls[0]}
                      src={currentPost.media_urls[0]}
                      autoPlay
                      loop
                      muted={muted}
                      playsInline
                      preload="auto"
                      onClick={togglePlay}
                      onTimeUpdate={(e) => {
                        const el = e.currentTarget;
                        if (el.duration) setProgress((el.currentTime / el.duration) * 100);
                      }}
                      className="absolute inset-0 h-full w-full cursor-pointer object-cover"
                    />
                  ) : currentPost.media_type === 'image' && currentPost.media_urls[0] ? (
                    <img
                      src={currentPost.media_urls[0]}
                      alt={currentPost.title}
                      className="absolute inset-0 h-full w-full object-cover"
                    />
                  ) : (
                    <div
                      className={`absolute inset-0 flex flex-col items-center justify-center bg-gradient-to-br p-8 text-center ${
                        currentPost.bg_gradient || 'from-zinc-900 via-neutral-950 to-black'
                      }`}
                    >
                      <span className="mb-4 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.22em] text-zinc-300">
                        {currentPost.domain_label}
                      </span>
                      {currentPost.title && (
                        <h2 className="text-2xl font-extrabold leading-tight tracking-tight text-white">
                          {currentPost.title}
                        </h2>
                      )}
                      <p className="mt-4 text-sm leading-relaxed text-zinc-200/95">
                        {currentPost.caption}
                      </p>
                    </div>
                  )}

                  {/* Subtle top controls */}
                  <div className="pointer-events-none absolute inset-x-0 top-0 flex items-center justify-between bg-gradient-to-b from-black/65 to-transparent p-3.5">
                    <div className="pointer-events-auto flex items-center gap-2">
                      <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold backdrop-blur-sm ${heatColor(currentPost.ego_heat)}`}>
                        {heatLabel(currentPost.ego_heat)} · {currentPost.ego_heat}
                      </span>
                      {currentPost.mcp_status === 'pending' && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-cyan-500/20 border border-cyan-400/40 px-2 py-0.5 text-[10px] font-semibold text-cyan-200 backdrop-blur-sm">
                          <Sparkles className="h-3 w-3" /> Antrian MCP
                        </span>
                      )}
                    </div>
                    <div className="pointer-events-auto flex items-center gap-1.5">
                      {currentPost.media_type === 'video' && (
                        <button
                          onClick={() => setMuted((m) => !m)}
                          className="rounded-full bg-black/50 p-2 text-white backdrop-blur-sm hover:bg-black/75"
                          title={muted ? 'Nyalakan suara' : 'Bisukan'}
                        >
                          {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                        </button>
                      )}
                      {currentPost.author_type === 'user' && (
                        <button
                          onClick={() => deletePost(currentPost.id)}
                          className="rounded-full bg-black/50 p-2 text-zinc-300 backdrop-blur-sm hover:bg-rose-600/80 hover:text-white"
                          title="Hapus unggahan"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Pause indicator */}
                  {paused && currentPost.media_type === 'video' && (
                    <button
                      onClick={togglePlay}
                      className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-black/50 p-5 text-white backdrop-blur-sm"
                    >
                      <Play className="h-8 w-8 fill-white" />
                    </button>
                  )}

                  {/* Double-click heart burst */}
                  {heartPop && (
                    <div className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2">
                      <Heart className="h-24 w-24 animate-heart-pop fill-[#fe2c55] text-[#fe2c55]" />
                    </div>
                  )}

                  {/* Bottom gradient metadata overlay */}
                  <div className="relative z-10 bg-gradient-to-t from-black/90 via-black/55 to-transparent p-4 pt-12">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-white">
                        @{currentPost.author_type === 'persona' ? currentPost.author_persona?.handle : state.user_profile.handle}
                      </span>
                      <span className="text-[11px] text-zinc-400">· {timeAgo(currentPost.created_at)}</span>
                    </div>
                    {currentPost.title && currentPost.media_type !== 'text' && (
                      <p className="mt-1 text-sm font-semibold text-white">{currentPost.title}</p>
                    )}
                    {currentPost.media_type !== 'text' && (
                      <div className="mt-1">
                        <p className={`${captionExpanded ? '' : 'line-clamp-3'} text-[13px] leading-snug text-zinc-100/95`}>
                          {currentPost.caption}
                        </p>
                        {currentPost.caption.length > 110 && (
                          <button
                            onClick={() => setCaptionExpanded((v) => !v)}
                            className="mt-0.5 text-[11px] font-semibold text-zinc-300 hover:text-white"
                          >
                            {captionExpanded ? 'ringkas' : 'selengkapnya'}
                          </button>
                        )}
                      </div>
                    )}
                    {currentPost.hashtags.length > 0 && (
                      <p className="mt-1.5 flex flex-wrap gap-1.5 text-xs font-semibold text-[#25f4ee]">
                        {currentPost.hashtags.map((h) => (
                          <span key={h}>#{h}</span>
                        ))}
                      </p>
                    )}
                    <div className="mt-2.5 flex items-center gap-2 text-[11px] text-zinc-300">
                      <Music2 className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">{currentPost.music_title}</span>
                    </div>

                    {/* Progress bar for videos */}
                    {currentPost.media_type === 'video' && (
                      <div className="mt-2.5 h-[3px] w-full overflow-hidden rounded-full bg-white/25">
                        <div className="h-full bg-white transition-all duration-100" style={{ width: `${progress}%` }} />
                      </div>
                    )}
                  </div>
                </div>

                {/* Right-of-video TikTok Action Rail */}
                <div className="flex flex-col items-center gap-4 self-end pb-4">
                  {/* Author avatar */}
                  <div className="mb-1">
                    <Avatar
                      initials={
                        currentPost.author_type === 'persona'
                          ? currentPost.author_persona?.initials || 'AG'
                          : state.user_profile.avatar_initials
                      }
                      gradient={
                        currentPost.author_type === 'persona'
                          ? currentPost.author_persona?.avatar_gradient
                          : state.user_profile.avatar_color
                      }
                      size="md"
                      verified={Boolean(currentPost.author_persona?.verified)}
                    />
                  </div>

                  {/* Like */}
                  <button onClick={() => interact(currentPost, 'like')} className="group flex flex-col items-center gap-1">
                    <span
                      className={`flex h-12 w-12 items-center justify-center rounded-full transition ${
                        isDark ? 'bg-white/10 group-hover:bg-white/18' : 'bg-zinc-200 group-hover:bg-zinc-300'
                      }`}
                    >
                      <Heart
                        className={`h-6 w-6 transition ${
                          currentPost.user_liked ? 'scale-110 fill-[#fe2c55] text-[#fe2c55]' : ''
                        }`}
                      />
                    </span>
                    <span className="text-xs font-bold">{formatCount(currentPost.likes_count)}</span>
                  </button>

                  {/* Comments */}
                  <button onClick={() => setCommentOpen((v) => !v)} className="group flex flex-col items-center gap-1">
                    <span
                      className={`flex h-12 w-12 items-center justify-center rounded-full transition ${
                        commentOpen
                          ? 'bg-white text-black'
                          : isDark
                            ? 'bg-white/10 group-hover:bg-white/18'
                            : 'bg-zinc-200'
                      }`}
                    >
                      <MessageCircle className="h-6 w-6" />
                    </span>
                    <span className="text-xs font-bold">{formatCount(currentPost.comments_count)}</span>
                  </button>

                  {/* Bookmark / Save */}
                  <button onClick={() => interact(currentPost, 'save')} className="group flex flex-col items-center gap-1">
                    <span
                      className={`flex h-12 w-12 items-center justify-center rounded-full transition ${
                        isDark ? 'bg-white/10 group-hover:bg-white/18' : 'bg-zinc-200'
                      }`}
                    >
                      <Bookmark
                        className={`h-6 w-6 transition ${currentPost.saved ? 'fill-amber-400 text-amber-400' : ''}`}
                      />
                    </span>
                    <span className="text-xs font-bold">{currentPost.saved ? 'Disimpan' : 'Simpan'}</span>
                  </button>

                  {/* Repost */}
                  <button onClick={() => interact(currentPost, 'repost')} className="group flex flex-col items-center gap-1">
                    <span
                      className={`flex h-12 w-12 items-center justify-center rounded-full transition ${
                        isDark ? 'bg-white/10 group-hover:bg-white/18' : 'bg-zinc-200'
                      }`}
                    >
                      <Repeat2
                        className={`h-6 w-6 transition ${currentPost.user_reposted ? 'text-emerald-400' : ''}`}
                      />
                    </span>
                    <span className="text-xs font-bold">{formatCount(currentPost.reposts_count)}</span>
                  </button>

                  {/* Share to Chatarsis */}
                  <button onClick={() => onSharePost(currentPost)} className="group flex flex-col items-center gap-1">
                    <span
                      className={`flex h-12 w-12 items-center justify-center rounded-full transition ${
                        isDark ? 'bg-white/10 group-hover:bg-white/18' : 'bg-zinc-200'
                      }`}
                    >
                      <Share2 className="h-6 w-6" />
                    </span>
                    <span className="text-xs font-bold">{formatCount(currentPost.shares_count)}</span>
                  </button>

                  {/* Rotating disc */}
                  <div
                    className={`mt-2 flex h-11 w-11 items-center justify-center rounded-full border-8 border-zinc-800 bg-gradient-to-br from-[#25f4ee]/40 to-[#fe2c55]/40 ${
                      paused ? '' : 'animate-spin-slow'
                    }`}
                  >
                    <Music2 className="h-4 w-4 text-white" />
                  </div>
                </div>

                {/* Up/Down Video Switch Arrows (Laptop UX) */}
                <div className="flex flex-col gap-2 self-center">
                  <button
                    onClick={() => setActiveIndex((i) => Math.max(0, i - 1))}
                    disabled={activeIndex === 0}
                    className={`rounded-full p-2.5 transition disabled:opacity-25 ${
                      isDark ? 'bg-white/10 hover:bg-white/20' : 'bg-zinc-200 hover:bg-zinc-300'
                    }`}
                    title="Sebelumnya (↑)"
                  >
                    <ChevronUp className="h-5 w-5" />
                  </button>
                  <span className="text-center text-[10px] font-mono text-zinc-500">
                    {activeIndex + 1}/{filteredPosts.length}
                  </span>
                  <button
                    onClick={() => setActiveIndex((i) => Math.min(filteredPosts.length - 1, i + 1))}
                    disabled={activeIndex >= filteredPosts.length - 1}
                    className={`rounded-full p-2.5 transition disabled:opacity-25 ${
                      isDark ? 'bg-white/10 hover:bg-white/20' : 'bg-zinc-200 hover:bg-zinc-300'
                    }`}
                    title="Berikutnya (↓)"
                  >
                    <ChevronDown className="h-5 w-5" />
                  </button>
                </div>
              </>
            ) : (
              <div className="text-center space-y-3">
                <p className="text-lg font-bold">Belum ada konten di filter ini.</p>
                <button
                  onClick={() => onOpenUpload('tiktoxin')}
                  className="rounded-xl bg-[#fe2c55] px-4 py-2 text-sm font-semibold text-white"
                >
                  Buat Unggahan Pertama
                </button>
              </div>
            )}
          </div>

          {/* Right Split Comment Drawer (authentic TikTok Web Laptop view) */}
          {commentOpen && currentPost && (
            <aside
              className={`flex w-[372px] shrink-0 flex-col border-l ${
                isDark ? 'border-white/10 bg-[#121214]' : 'border-zinc-200 bg-zinc-50'
              }`}
            >
              {/* Drawer Header */}
              <div className={`border-b px-4 py-3.5 ${isDark ? 'border-white/10' : 'border-zinc-200'}`}>
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold">Komentar ({currentPost.comments_count})</h3>
                  <span className="inline-flex items-center gap-1 text-[11px] text-zinc-400">
                    <Eye className="h-3.5 w-3.5" />
                    Dilihat {currentPost.views_count}
                  </span>
                </div>
                <div className="mt-2 flex items-center justify-between text-[11px] text-zinc-500">
                  <span>
                    Rasio interaksi:{' '}
                    {currentPost.views_count > 0
                      ? `${Math.round(((currentPost.likes_count + currentPost.comments_count) / currentPost.views_count) * 100)}%`
                      : '0%'}
                    {' '}• sisanya cuma lewat
                  </span>
                  <button
                    onClick={() => setShowEgoNote((v) => !v)}
                    className="text-cyan-400 hover:underline"
                  >
                    {showEgoNote ? 'Tutup sinyal' : 'Cek sinyal'}
                  </button>
                </div>

                {showEgoNote && currentPost.psych_pattern_labels.length > 0 && (
                  <div className={`mt-2.5 flex flex-wrap gap-1.5 rounded-xl border p-2.5 ${isDark ? 'border-white/8 bg-black/35' : 'border-zinc-200 bg-white'}`}>
                    {currentPost.psych_pattern_labels.map((lbl) => (
                      <span
                        key={lbl}
                        className="rounded-md bg-white/[0.08] px-2 py-0.5 text-[10px] font-medium text-zinc-300"
                      >
                        {lbl}
                      </span>
                    ))}
                  </div>
                )}

                {currentPost.mcp_status === 'pending' && (
                  <button
                    onClick={() => onOpenCommand('mcp')}
                    className="mt-2.5 flex w-full items-center justify-between rounded-xl border border-cyan-500/30 bg-cyan-500/10 px-3 py-2 text-left text-[11px] text-cyan-200 hover:bg-cyan-500/15"
                  >
                    <span>Menunggu respons agen via MCP Antigravity</span>
                    <span className="font-bold underline">Antrian</span>
                  </button>
                )}

                {currentPost.scheduled_count > 0 && currentPost.next_delivery_at && (
                  <div className="mt-2 rounded-xl border border-amber-500/25 bg-amber-500/10 px-3 py-1.5 text-[11px] text-amber-200">
                    {currentPost.scheduled_count} reaksi sedang menuju feed ({countdownLabel(currentPost.next_delivery_at)})
                  </div>
                )}
              </div>

              {/* Comments Scroll */}
              <div className="flex-1 overflow-y-auto px-4 py-3 space-y-4">
                {rootComments.length === 0 ? (
                  <div className="py-12 text-center space-y-1">
                    <p className="text-sm font-semibold text-zinc-400">Hening. Belum ada yang komentar.</p>
                    <p className="text-xs text-zinc-500">
                      Di dunia nyata pun, tidak setiap unggahan langsung memicu keramaian.
                    </p>
                  </div>
                ) : (
                  rootComments.map((c) => {
                    const replies = childComments(c.id);
                    return (
                      <div key={c.id} className="space-y-2.5">
                        <CommentRow
                          comment={c}
                          showSpoiler={state.spoiler_tags}
                          userHandle={state.user_profile.handle}
                          userInitials={state.user_profile.avatar_initials}
                          onLike={() => likeComment(c.id)}
                          onReply={() => setReplyTo(c)}
                        />
                        {replies.length > 0 && (
                          <div className="ml-10 space-y-2.5 border-l border-white/10 pl-3">
                            {replies.map((r) => (
                              <CommentRow
                                key={r.id}
                                comment={r}
                                showSpoiler={state.spoiler_tags}
                                userHandle={state.user_profile.handle}
                                userInitials={state.user_profile.avatar_initials}
                                onLike={() => likeComment(r.id)}
                                onReply={() => setReplyTo(c)}
                                compact
                              />
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>

              {/* Comment Composer */}
              <form
                onSubmit={sendComment}
                className={`border-t p-3 space-y-1.5 ${isDark ? 'border-white/10 bg-[#0d0d0f]' : 'border-zinc-200 bg-white'}`}
              >
                {replyTo && (
                  <div className="flex items-center justify-between text-[11px] text-zinc-400">
                    <span>
                      Membalas <strong className="text-zinc-200">@{replyTo.persona?.handle || state.user_profile.handle}</strong>
                    </span>
                    <button type="button" onClick={() => setReplyTo(null)} className="text-rose-400 hover:underline">
                      Batal
                    </button>
                  </div>
                )}
                <div className="flex items-center gap-2">
                  <input
                    value={commentText}
                    onChange={(e) => setCommentText(e.target.value)}
                    placeholder="Tulis balasan jujur atau refleksi..."
                    className={`flex-1 rounded-full px-3.5 py-2 text-xs outline-none ${
                      isDark ? 'bg-white/[0.08] text-white placeholder-zinc-500 focus:bg-white/[0.12]' : 'bg-zinc-200 text-zinc-900'
                    }`}
                  />
                  <button
                    type="submit"
                    disabled={!commentText.trim()}
                    className="flex h-8 w-8 items-center justify-center rounded-full bg-[#fe2c55] text-white transition hover:bg-[#e11d48] disabled:opacity-35"
                  >
                    <Send className="h-3.5 w-3.5" />
                  </button>
                </div>
              </form>
            </aside>
          )}
        </main>
      )}

      {/* Explore Grid */}
      {section === 'explore' && (
        <main className="flex-1 overflow-y-auto p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xl font-bold tracking-tight">Jelajahi Cermin Realitas</h2>
            <div className="flex flex-wrap gap-1.5">
              {[
                { id: 'all', label: 'Semua' },
                { id: 'finance_crypto', label: 'Kripto' },
                { id: 'stocks_trading', label: 'Saham' },
                { id: 'sports_athletics', label: 'Olahraga' },
                { id: 'emotion_vent', label: 'Emosi' },
              ].map((d) => (
                <button
                  key={d.id}
                  onClick={() => setDomainFilter(d.id)}
                  className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                    domainFilter === d.id ? 'bg-white text-black' : 'bg-white/10 text-zinc-300 hover:bg-white/15'
                  }`}
                >
                  {d.label}
                </button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
            {filteredPosts.map((p, idx) => (
              <button
                key={p.id}
                onClick={() => {
                  setActiveIndex(idx);
                  setSection('foryou');
                }}
                className="group relative aspect-[3/4] overflow-hidden rounded-2xl border border-white/10 bg-zinc-900 text-left"
              >
                {p.media_type === 'video' && p.media_urls[0] ? (
                  <video src={p.media_urls[0]} muted className="h-full w-full object-cover transition group-hover:scale-105" />
                ) : p.media_type === 'image' && p.media_urls[0] ? (
                  <img src={p.media_urls[0]} alt="" className="h-full w-full object-cover transition group-hover:scale-105" />
                ) : (
                  <div className={`flex h-full w-full flex-col justify-center bg-gradient-to-br p-4 ${p.bg_gradient}`}>
                    <p className="text-sm font-bold text-white">{p.title}</p>
                    <p className="mt-2 line-clamp-4 text-xs text-zinc-300">{p.caption}</p>
                  </div>
                )}
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 to-transparent p-3">
                  <p className="line-clamp-1 text-xs font-semibold text-white">{p.title || p.caption}</p>
                  <div className="mt-1 flex items-center justify-between text-[11px] text-zinc-300">
                    <span>{p.domain_label}</span>
                    <span className="flex items-center gap-1">
                      <Eye className="h-3 w-3" /> {p.views_count}
                    </span>
                  </div>
                </div>
              </button>
            ))}
          </div>
        </main>
      )}

      {/* Activity */}
      {section === 'activity' && (
        <main className="flex-1 overflow-y-auto p-6">
          <div className="mx-auto max-w-2xl space-y-4">
            <h2 className="text-xl font-bold">Aktivitas & Reaksi Agen</h2>
            {notifications.length === 0 ? (
              <p className="text-sm text-zinc-500">Belum ada aktivitas baru.</p>
            ) : (
              <div className="space-y-2">
                {notifications.map((n) => (
                  <div
                    key={n.id}
                    className={`flex items-center justify-between rounded-xl border p-3.5 ${
                      isDark ? 'border-white/10 bg-white/[0.03]' : 'border-zinc-200 bg-zinc-50'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <Avatar
                        initials={n.persona?.initials || 'DM'}
                        gradient={n.persona?.avatar_gradient}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <p className="text-xs leading-relaxed text-zinc-200">{n.preview}</p>
                        <p className="text-[10px] uppercase tracking-wider text-zinc-500">
                          {n.app} • {timeAgo(n.created_at)}
                        </p>
                      </div>
                    </div>
                    {n.app === 'chatarsis' && (
                      <button
                        onClick={() => onSwitchApp('chatarsis')}
                        className="shrink-0 rounded-lg bg-emerald-500/20 px-2.5 py-1 text-[11px] font-semibold text-emerald-300"
                      >
                        Buka Chat
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </main>
      )}

      {/* Profile */}
      {section === 'profile' && (
        <main className="flex-1 overflow-y-auto p-8">
          <div className="mx-auto max-w-4xl space-y-6">
            <div className="flex items-center gap-6">
              <Avatar
                initials={state.user_profile.avatar_initials}
                gradient={state.user_profile.avatar_color}
                size="xl"
              />
              <div className="space-y-1.5">
                <h2 className="text-2xl font-black">@{state.user_profile.handle}</h2>
                <p className="text-sm text-zinc-400">{state.user_profile.display_name}</p>
                <div className="flex gap-5 pt-1 text-xs">
                  <span><strong>{state.user_profile.following}</strong> Mengikuti</span>
                  <span><strong>{state.user_profile.followers}</strong> Pengikut Nyata</span>
                  <span><strong>{posts.filter((p) => p.author_type === 'user').length}</strong> Unggahan</span>
                </div>
                <p className="max-w-lg pt-1 text-xs leading-relaxed text-zinc-400">{state.user_profile.bio}</p>
              </div>
            </div>

            <div className="flex gap-6 border-b border-white/10 text-sm font-semibold">
              {[
                { id: 'posts', label: 'Video & Status' },
                { id: 'reposted', label: 'Direpost' },
                { id: 'saved', label: 'Favorit' },
              ].map((t) => (
                <button
                  key={t.id}
                  onClick={() => setProfileTab(t.id as any)}
                  className={`border-b-2 pb-2.5 transition ${
                    profileTab === t.id ? 'border-white text-white' : 'border-transparent text-zinc-500 hover:text-zinc-300'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
              {profilePosts.map((p) => (
                <button
                  key={p.id}
                  onClick={() => {
                    const idx = posts.findIndex((x) => x.id === p.id);
                    if (idx >= 0) setActiveIndex(idx);
                    setSection('foryou');
                  }}
                  className="relative aspect-[3/4] overflow-hidden rounded-xl border border-white/10 bg-zinc-900 text-left"
                >
                  {p.media_type === 'video' && p.media_urls[0] ? (
                    <video src={p.media_urls[0]} muted className="h-full w-full object-cover" />
                  ) : p.media_type === 'image' && p.media_urls[0] ? (
                    <img src={p.media_urls[0]} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <div className={`flex h-full items-center justify-center bg-gradient-to-br p-3 text-center ${p.bg_gradient}`}>
                      <p className="line-clamp-4 text-xs font-semibold text-white">{p.title || p.caption}</p>
                    </div>
                  )}
                  <div className="absolute bottom-2 left-2 inline-flex items-center gap-1 rounded-md bg-black/60 px-1.5 py-0.5 text-[10px] text-white">
                    <Play className="h-2.5 w-2.5" /> {p.views_count}
                  </div>
                </button>
              ))}
            </div>
          </div>
        </main>
      )}
    </div>
  );
};

const CommentRow: React.FC<{
  comment: PostComment;
  showSpoiler: boolean;
  userHandle: string;
  userInitials: string;
  onLike: () => void;
  onReply: () => void;
  compact?: boolean;
}> = ({ comment, showSpoiler, userHandle, userInitials, onLike, onReply, compact }) => {
  const isPersona = comment.author_type === 'persona' && comment.persona;
  return (
    <div className="flex items-start gap-2.5">
      <Avatar
        initials={isPersona ? comment.persona!.initials : userInitials}
        gradient={isPersona ? comment.persona!.avatar_gradient : 'from-zinc-700 to-black'}
        size="xs"
        verified={Boolean(isPersona && comment.persona!.verified)}
      />
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs font-bold text-zinc-200">
            {isPersona ? comment.persona!.display_name : userHandle}
          </span>
          <PersonaTag persona={comment.persona} psychTag={comment.psych_tag} showSpoiler={showSpoiler} />
        </div>
        <p className={`${compact ? 'text-xs' : 'text-[13px]'} leading-relaxed text-zinc-200/95`}>{comment.body}</p>
        <div className="flex items-center gap-4 text-[11px] text-zinc-500">
          <span>{timeAgo(comment.created_at)}</span>
          <button onClick={onReply} className="font-semibold hover:text-zinc-300">
            Balas
          </button>
        </div>
      </div>
      <button onClick={onLike} className="flex shrink-0 flex-col items-center gap-0.5 pt-1 text-zinc-500 hover:text-rose-400">
        <Heart className={`h-3.5 w-3.5 ${comment.user_liked ? 'fill-[#fe2c55] text-[#fe2c55]' : ''}`} />
        {comment.likes_count > 0 && <span className="text-[10px]">{comment.likes_count}</span>}
      </button>
    </div>
  );
};
