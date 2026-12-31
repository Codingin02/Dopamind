import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Home, Compass, Users, UserCheck, Send, MessageSquare, PlusSquare,
  MoreHorizontal, Search, Heart, MessageCircle, Bookmark, Share2,
  Repeat2, Play, Pause, Volume2, VolumeX, ChevronUp, ChevronDown,
  PanelLeftClose, PanelLeftOpen, X, Trash2, Eye, AtSign, Smile,
  Cpu, Camera, Sun, Moon, Subtitles, SlidersHorizontal, Image as ImageIcon, Mic, LayoutGrid, Music, ArrowLeft,
} from 'lucide-react';
import { api, countdownLabel, formatClock, formatCount, heatColor, heatLabel, timeAgo, uploadMediaFile } from '../../lib/api';
import { useIsMobile } from '../../lib/platform';
import type { AppKey, AppStateOverview, ChatMessage, ChatThread, NotificationItem, Persona, Post, PostComment, Story } from '../../lib/types';
import { Avatar, PersonaTag, StreakBadge } from '../../components/Avatar';
import { MediaPicker, StickerBubble } from '../../components/MediaPickers';
import { DocumentAttachmentCard, RichMessageBody } from '../../components/RichMessageBody';
import { DopamindLogo } from '../../components/DopamindLogo';
import { VoiceNoteBubble, VoiceRecorderBar, type VoiceNotePayload } from '../../components/VoiceRecorder';
import { StoryViewerModal } from '../../components/StoryViewerModal';
import { StoryCreatorModal } from '../../components/StoryCreatorModal';
import { parseSocialEmbed } from '../../lib/embed';
import { EmbedPlayer } from '../../components/EmbedPlayer';

interface TikToxinAppProps {
  posts: Post[];
  allPostsIndex?: Post[];
  stories: Story[];
  state: AppStateOverview;
  personas: Persona[];
  threads: ChatThread[];
  notifications: NotificationItem[];
  focusTarget?: { app: 'tiktoxin' | 'miragram'; postId: string; openComments?: boolean; ts: number } | null;
  onClearFocusTarget?: () => void;
  onOpenInternalPost?: (postId: string, app?: 'tiktoxin' | 'miragram', openComments?: boolean) => void;
  onRefreshFeed?: () => void;
  registerBackHandler?: (fn: (() => boolean) | null) => void;
  onRefreshPosts: () => void;
  onRefreshChats: () => void;
  onRefreshStories: () => void;
  onOpenUpload: (app: 'tiktoxin' | 'miragram') => void;
  onSharePost: (post: Post) => void;
  onOpenRepost?: (t: { type: 'post' | 'story'; id: string; app: 'tiktoxin' | 'miragram' | 'chatarsis'; preview: string }) => void;
  onOpenPersonaProfile?: (personaId: string) => void;
  onSwitchApp: (app: AppKey) => void;
  onOpenCommand: (tab?: 'mcp' | 'telemetry' | 'personas' | 'settings') => void;
  onOpenProfileEdit: () => void;
  onReadAllNotifs: () => void;
}

type Section = 'foryou' | 'explore' | 'following' | 'friends' | 'messages' | 'activity' | 'profile';

function fmtVideoTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '00:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/** Unified Dopamind brand mark across all apps */
const TikToxinMark: React.FC<{ collapsed?: boolean }> = ({ collapsed }) => (
  <DopamindLogo brand="tiktoxin" size="sm" label={collapsed ? undefined : 'TikToxin'} />
);

/** Minimalist Tako-inspired assistant glyph matching TikTok Tako placement */
const TakoIcon: React.FC<{ active?: boolean }> = ({ active }) => (
  <svg viewBox="0 0 32 32" className="h-[26px] w-[26px]" aria-hidden="true">
    <path
      d="M16 4c-5.8 0-10 4.2-10 10.2v8.2c0 1.4 1.6 2.1 2.7 1.2l2.1-1.7c.7-.6 1.7-.6 2.4 0l1.6 1.3c.7.6 1.7.6 2.4 0l1.6-1.3c.7-.6 1.7-.6 2.4 0l2.1 1.7c1.1.9 2.7.2 2.7-1.2v-8.2C26 8.2 21.8 4 16 4Z"
      fill={active ? '#25F4EE' : '#FFFFFF'}
    />
    <circle cx="12.5" cy="14" r="1.8" fill="#121212" />
    <circle cx="19.5" cy="14" r="1.8" fill="#121212" />
  </svg>
);

export const TikToxinApp: React.FC<TikToxinAppProps> = ({
  posts,
  allPostsIndex,
  stories,
  state,
  personas,
  threads,
  notifications,
  focusTarget,
  onClearFocusTarget,
  onOpenInternalPost,
  onRefreshFeed,
  registerBackHandler,
  onRefreshPosts,
  onRefreshChats,
  onRefreshStories,
  onOpenUpload,
  onSharePost,
  onOpenRepost,
  onOpenPersonaProfile,
  onSwitchApp,
  onOpenCommand,
  onOpenProfileEdit,
  onReadAllNotifs,
}) => {
  const isMobile = useIsMobile();
  const [mobileDmRoom, setMobileDmRoom] = useState(false);
  const clearedDmRef = useRef<Record<string, number>>({});
  const feedScrollRef = useRef<HTMLDivElement>(null);
  const slideRefs = useRef<(HTMLElement | null)[]>([]);
  const pendingScrollIdxRef = useRef<number | null>(null);
  const [section, setSection] = useState<Section>('foryou');
  const [collapsed, setCollapsed] = useState(false);
  const [autoCompact, setAutoCompact] = useState(() => (typeof window !== 'undefined' ? window.innerWidth < 1180 : false));

  useEffect(() => {
    const onResize = () => setAutoCompact(window.innerWidth < 1180);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  const [activeIndex, setActiveIndex] = useState(0);
  const [search, setSearch] = useState('');
  const [muted, setMuted] = useState(true);
  const [paused, setPaused] = useState(false);
  const [autoScroll, setAutoScroll] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [commentOpen, setCommentOpen] = useState(false);
  const [takoOpen, setTakoOpen] = useState(false);
  const [takoInput, setTakoInput] = useState('');
  const [takoLoading, setTakoLoading] = useState(false);
  const [sourceFilter, setSourceFilter] = useState<'all' | 'embed' | 'local'>('all');
  const [takoMessages, setTakoMessages] = useState<{ role: 'user' | 'tako'; text: string; postIds?: string[] }[]>([]);
  const [commentText, setCommentText] = useState('');
  const [replyTo, setReplyTo] = useState<PostComment | null>(null);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [playerMenuOpen, setPlayerMenuOpen] = useState(false);
  const [showEgoNote, setShowEgoNote] = useState(false);
  const [captionExpanded, setCaptionExpanded] = useState(false);
  const [heartPop, setHeartPop] = useState(false);
  const [curTime, setCurTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [profileTab, setProfileTab] = useState<'posts' | 'reposted' | 'saved' | 'liked'>('posts');
  const [commentSort, setCommentSort] = useState<'top' | 'new'>('top');
  const [domainFilter, setDomainFilter] = useState('all');
  const [followedSet, setFollowedSet] = useState<Record<string, boolean>>({});
  const [showAllAccounts, setShowAllAccounts] = useState(false);
  const [dmThreadId, setDmThreadId] = useState<string | null>(null);
  const [dmMessages, setDmMessages] = useState<ChatMessage[]>([]);
  const [dmDraft, setDmDraft] = useState('');
  const [dmPickerOpen, setDmPickerOpen] = useState(false);
  const [dmRecording, setDmRecording] = useState(false);
  const [commentPickerOpen, setCommentPickerOpen] = useState(false);
  const [activeStoryId, setActiveStoryId] = useState<string | null>(null);
  const [showStoryCreator, setShowStoryCreator] = useState(false);
  const dmFileRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const bgAudioRef = useRef<HTMLAudioElement>(null);

  const activeDmThread = useMemo(
    () => threads.find((t) => t.id === dmThreadId) || threads[0] || null,
    [threads, dmThreadId]
  );

  useEffect(() => {
    if (section !== 'messages' || !activeDmThread?.id) return;
    if (isMobile && !mobileDmRoom) return;
    const tid = activeDmThread.id;
    const hadUnread = (activeDmThread.unread_count || 0) > 0;
    const msgStamp = activeDmThread.last_message?.created_at || 0;
    api<{ messages: ChatMessage[] }>(`/api/chats/${tid}/messages`)
      .then((res) => {
        setDmMessages(res.messages);
        if (hadUnread && clearedDmRef.current[tid] !== msgStamp) {
          clearedDmRef.current[tid] = msgStamp || Date.now();
          onRefreshChats();
        }
      })
      .catch(() => {});
  }, [section, activeDmThread?.id, activeDmThread?.last_message?.id, isMobile, mobileDmRoom]);

  async function sendTikTokDm(e?: React.FormEvent) {
    e?.preventDefault();
    if (!activeDmThread || !dmDraft.trim()) return;
    const body = dmDraft.trim();
    setDmDraft('');
    await api(`/api/chats/${activeDmThread.id}/messages`, {
      method: 'POST',
      body: JSON.stringify({ body }),
    });
    const res = await api<{ messages: ChatMessage[] }>(`/api/chats/${activeDmThread.id}/messages`);
    setDmMessages(res.messages);
    onRefreshChats();
  }

  async function sendTikTokDmMedia(file?: File) {
    if (!file || !activeDmThread) return;
    const up = await uploadMediaFile(file);
    await api(`/api/chats/${activeDmThread.id}/messages`, {
      method: 'POST',
      body: JSON.stringify({ body: dmDraft.trim() || up.original_name, media_url: up.url, media_type: up.media_type }),
    });
    setDmDraft('');
    const res = await api<{ messages: ChatMessage[] }>(`/api/chats/${activeDmThread.id}/messages`);
    setDmMessages(res.messages);
    onRefreshChats();
  }

  async function sendTikTokSticker(stickerId: string) {
    if (!activeDmThread) return;
    setDmPickerOpen(false);
    await api(`/api/chats/${activeDmThread.id}/messages`, {
      method: 'POST',
      body: JSON.stringify({ body: `stk:${stickerId}`, media_type: 'sticker' }),
    });
    const res = await api<{ messages: ChatMessage[] }>(`/api/chats/${activeDmThread.id}/messages`);
    setDmMessages(res.messages);
    onRefreshChats();
  }

  async function sendTikTokVoice(payload: VoiceNotePayload) {
    if (!activeDmThread) return;
    setDmRecording(false);
    await api(`/api/chats/${activeDmThread.id}/messages`, {
      method: 'POST',
      body: JSON.stringify({
        media_type: 'audio',
        media_url: payload.url,
        transcript: payload.transcript,
      }),
    });
    const res = await api<{ messages: ChatMessage[] }>(`/api/chats/${activeDmThread.id}/messages`);
    setDmMessages(res.messages);
    onRefreshChats();
  }

  const filteredPosts = useMemo(() => {
    let list = [...posts];
    if (section === 'following' || section === 'friends') {
      list = list.filter((p) => p.author_type === 'persona' || p.author_type === 'user');
    }
    if (domainFilter !== 'all') {
      list = list.filter((p) => p.domain === domainFilter);
    }
    if (section === 'explore' && !isMobile && sourceFilter !== 'all') {
      list = list.filter((p) => {
        const isEm = Boolean(parseSocialEmbed(p.media_urls[0]));
        return sourceFilter === 'embed' ? isEm : !isEm;
      });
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
  }, [posts, section, domainFilter, search, sourceFilter, isMobile]);

  const currentPost = filteredPosts[Math.min(activeIndex, Math.max(0, filteredPosts.length - 1))] || null;

  useEffect(() => {
    if (activeIndex >= filteredPosts.length && filteredPosts.length > 0) setActiveIndex(0);
  }, [filteredPosts.length, activeIndex]);

  useEffect(() => {
    setCurTime(0);
    setDuration(0);
    setPaused(false);
    setCaptionExpanded(false);
    setPlayerMenuOpen(false);
    if (currentPost) {
      api(`/api/posts/${currentPost.id}/interact`, {
        method: 'POST',
        body: JSON.stringify({ action: 'view' }),
      }).catch(() => {});
    }
  }, [currentPost?.id]);

  useEffect(() => {
    if (videoRef.current) videoRef.current.playbackRate = speed;
  }, [speed, currentPost?.id]);

  // Play real local soundtrack attached to TikToxin post (respects pause/mute & stops when leaving feed!)
  useEffect(() => {
    const a = bgAudioRef.current;
    if (!a) return;
    const onFeed = section === 'foryou' || section === 'following' || section === 'friends';
    if (!onFeed || !currentPost?.music_url || activeStoryId) {
      a.pause();
      return;
    }
    if (a.getAttribute('data-src') !== currentPost.music_url) {
      a.src = currentPost.music_url;
      a.setAttribute('data-src', currentPost.music_url);
    }
    a.volume = 0.35;
    a.muted = muted;
    if (paused) a.pause();
    else a.play().catch(() => {});
  }, [section, currentPost?.id, currentPost?.music_url, muted, paused, activeStoryId]);

  const scrollToSlide = (targetIdx: number, behavior: ScrollBehavior = 'smooth') => {
    const maxIdx = Math.max(0, filteredPosts.length - 1);
    const clamped = Math.max(0, Math.min(maxIdx, targetIdx));
    setActiveIndex(clamped);
    const el = slideRefs.current[clamped];
    if (el) {
      el.scrollIntoView({ behavior, block: 'start' });
    } else {
      pendingScrollIdxRef.current = clamped;
    }
  };

  useEffect(() => {
    const onFeed = section === 'foryou' || section === 'following' || section === 'friends';
    if (!onFeed || !feedScrollRef.current) return;
    if (pendingScrollIdxRef.current !== null) {
      const target = pendingScrollIdxRef.current;
      pendingScrollIdxRef.current = null;
      window.requestAnimationFrame(() => {
        slideRefs.current[target]?.scrollIntoView({ behavior: 'auto', block: 'start' });
      });
    }
    const observer = new IntersectionObserver(
      (entries) => {
        let bestIdx = -1;
        let bestRatio = 0;
        for (const entry of entries) {
          if (entry.isIntersecting && entry.intersectionRatio > bestRatio) {
            const raw = Number((entry.target as HTMLElement).dataset.slideIdx);
            if (Number.isFinite(raw)) {
              bestIdx = raw;
              bestRatio = entry.intersectionRatio;
            }
          }
        }
        if (bestIdx >= 0 && bestRatio >= 0.55) {
          setActiveIndex((prev) => (prev === bestIdx ? prev : bestIdx));
        }
      },
      { root: feedScrollRef.current, threshold: [0.55, 0.75] }
    );
    slideRefs.current.forEach((el) => {
      if (el) observer.observe(el);
    });
    return () => observer.disconnect();
  }, [section, filteredPosts.length]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (section !== 'foryou' && section !== 'following' && section !== 'friends') return;
      if (e.key === 'ArrowDown' || e.key.toLowerCase() === 'j') {
        e.preventDefault();
        scrollToSlide(activeIndex + 1);
      } else if (e.key === 'ArrowUp' || e.key.toLowerCase() === 'k') {
        e.preventDefault();
        scrollToSlide(activeIndex - 1);
      } else if (e.key === ' ') {
        e.preventDefault();
        togglePlay();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [section, filteredPosts.length, activeIndex]);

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

  function seek(e: React.MouseEvent<HTMLDivElement>) {
    const v = videoRef.current;
    if (!v || !duration) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    v.currentTime = ratio * duration;
    setCurTime(v.currentTime);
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

  async function sendStickerComment(stickerId: string) {
    if (!currentPost) return;
    setCommentPickerOpen(false);
    await api(`/api/posts/${currentPost.id}/comments`, {
      method: 'POST',
      body: JSON.stringify({
        body: `stk:${stickerId}`,
        parent_id: replyTo?.id || null,
      }),
    });
    setReplyTo(null);
    onRefreshPosts();
  }

  function handleRefreshFeed() {
    setSection('foryou');
    setDomainFilter('all');
    setSearch('');
    setCommentOpen(false);
    setTakoOpen(false);
    scrollToSlide(0, 'smooth');
    onRefreshFeed?.();
  }

  useEffect(() => {
    if (!focusTarget || focusTarget.app !== 'tiktoxin') return;
    setSection('foryou');
    setDomainFilter('all');
    setSearch('');
    const targetIdx = posts.findIndex((p) => p.id === focusTarget.postId);
    if (targetIdx >= 0) {
      pendingScrollIdxRef.current = targetIdx;
      setActiveIndex(targetIdx);
      window.requestAnimationFrame(() => scrollToSlide(targetIdx, 'smooth'));
    }
    if (focusTarget.openComments) setCommentOpen(true);
    onClearFocusTarget?.();
  }, [focusTarget?.ts]);

  useEffect(() => {
    if (!registerBackHandler) return;
    registerBackHandler(() => {
      if (commentPickerOpen) { setCommentPickerOpen(false); return true; }
      if (dmPickerOpen) { setDmPickerOpen(false); return true; }
      if (playerMenuOpen) { setPlayerMenuOpen(false); return true; }
      if (moreMenuOpen) { setMoreMenuOpen(false); return true; }
      if (activeStoryId) { setActiveStoryId(null); return true; }
      if (showStoryCreator) { setShowStoryCreator(false); return true; }
      if (commentOpen) { setCommentOpen(false); return true; }
      if (takoOpen) { setTakoOpen(false); return true; }
      if (mobileDmRoom) { setMobileDmRoom(false); return true; }
      if (section !== 'foryou') { setSection('foryou'); return true; }
      return false;
    });
    return () => registerBackHandler(null);
  }, [registerBackHandler, commentPickerOpen, dmPickerOpen, playerMenuOpen, moreMenuOpen, activeStoryId, showStoryCreator, commentOpen, takoOpen, mobileDmRoom, section]);

  async function likeComment(commentId: string) {
    await api(`/api/comments/${commentId}/like`, { method: 'POST' });
    onRefreshPosts();
  }

  async function askTako(queryText: string) {
    const q = queryText.trim();
    if (!q || takoLoading) return;
    setTakoInput('');
    setTakoMessages((prev) => [...prev, { role: 'user', text: q }]);
    setTakoLoading(true);
    try {
      const res = await api<{ answer: string; matched_post_ids: string[] }>('/api/tako/ask', {
        method: 'POST',
        body: JSON.stringify({ post_id: currentPost?.id || '', question: q }),
      });
      setTakoMessages((prev) => [
        ...prev,
        { role: 'tako', text: res.answer, postIds: res.matched_post_ids || [] },
      ]);
    } catch {
      setTakoMessages((prev) => [
        ...prev,
        { role: 'tako', text: 'Gagal terhubung ke Tako saat ini. Coba ulangi sebentar lagi.' },
      ]);
    } finally {
      setTakoLoading(false);
    }
  }

  const rootComments = currentPost
    ? currentPost.comments
        .filter((c) => !c.parent_id)
        .sort((a, b) => (commentSort === 'top' ? b.likes_count - a.likes_count || b.created_at - a.created_at : b.created_at - a.created_at))
    : [];
  const childComments = (parentId: string) =>
    currentPost ? currentPost.comments.filter((c) => c.parent_id === parentId) : [];

  const profilePosts = posts.filter((p) =>
    profileTab === 'posts'
      ? p.author_type === 'user'
      : profileTab === 'reposted'
        ? p.user_reposted === 1
        : profileTab === 'liked'
          ? p.user_liked === 1
          : p.saved === 1
  );

  const ttUnread = notifications.filter((n) => n.app === 'tiktoxin' && !n.read).length;
  const pct = duration > 0 ? (curTime / duration) * 100 : 0;

  const isCollapsed = collapsed || autoCompact || section === 'messages';

  return (
    <div className="flex h-full w-full min-h-0 overflow-hidden bg-black text-white">
      {/* Left Sidebar — Desktop only (hidden on Android/mobile for native bottom 5-tab bar) */}
      {!isMobile && (
      <aside
        className={`relative flex shrink-0 flex-col bg-black transition-[width] duration-200 ${
          isCollapsed ? 'w-[72px] border-r border-white/[0.12] px-2' : 'w-[240px] px-4'
        } pt-5 pb-3`}
      >
        {/* Top Logo + Collapse button */}
        <div className={`mb-4 flex items-center ${isCollapsed ? 'justify-center' : 'justify-between px-1'}`}>
          <button onClick={handleRefreshFeed} title="Refresh feed TikToxin">
            <TikToxinMark collapsed={isCollapsed} />
          </button>
          {!isCollapsed && (
            <button
              onClick={() => setCollapsed(true)}
              className="rounded-xl p-1 text-white/55 hover:bg-white/10 hover:text-white"
              title="Ciutkan sidebar"
            >
              <PanelLeftClose className="h-[18px] w-[18px]" />
            </button>
          )}
        </div>
        {isCollapsed && section !== 'messages' && (
          <button
            onClick={() => setCollapsed(false)}
            className="mx-auto mb-3 rounded-xl p-1.5 text-white/55 hover:bg-white/10 hover:text-white"
            title="Perluas sidebar"
          >
            <PanelLeftOpen className="h-[18px] w-[18px]" />
          </button>
        )}

        {/* Search Pill (40px height, rounded-full, rgba(255,255,255,0.12)) */}
        {!isCollapsed ? (
          <div className="relative mb-3">
            <Search className="pointer-events-none absolute top-[12px] left-3.5 h-4 w-4 text-white/50" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search"
              className="h-[40px] w-full rounded-full bg-white/[0.12] pr-4 pl-10 text-[14px] text-white placeholder-white/45 outline-none focus:bg-white/[0.16]"
            />
          </div>
        ) : (
          <button
            onClick={() => setCollapsed(false)}
            className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-full bg-white/[0.12] text-white/80 hover:bg-white/[0.18]"
          >
            <Search className="h-4 w-4" />
          </button>
        )}

        {/* Nav List — Exact 40px rows / 44px stride */}
        <nav className="space-y-1">
          {[
            { id: 'foryou', label: 'For You', icon: Home, filled: true },
            { id: 'explore', label: 'Explore', icon: Compass },
            { id: 'following', label: 'Following', icon: UserCheck },
            { id: 'friends', label: 'Friends', icon: Users },
            { id: 'messages', label: 'Messages', icon: Send, filled: true, badge: state.counts.unread_by_app?.tiktoxin ?? 0 },
            {
              id: 'activity',
              label: 'Activity',
              icon: MessageSquare,
              badge: ttUnread,
              action: () => {
                setSection('activity');
                if (ttUnread > 0) onReadAllNotifs();
              },
            },
            { id: 'upload', label: 'Upload', icon: PlusSquare, action: () => onOpenUpload('tiktoxin') },
            { id: 'profile', label: 'Profile', icon: null },
          ].map((item) => {
            const active = section === item.id;
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                onClick={() => (item.action ? item.action() : setSection(item.id as Section))}
                className={`anim-btn-press flex h-[40px] w-full items-center ${isCollapsed ? 'justify-center px-0' : 'gap-3 px-2.5'} rounded-xl text-[15px] font-semibold outline-none transition ${
                  active
                    ? 'bg-white/[0.08] text-[#fe2c55]'
                    : 'text-white/92 hover:bg-white/[0.06]'
                }`}
                title={item.label}
              >
                <span className="relative flex h-6 w-6 shrink-0 items-center justify-center">
                  {Icon ? (
                    <Icon className={`h-[21px] w-[21px] ${active && item.filled ? 'fill-[#fe2c55]' : ''}`} strokeWidth={active ? 2.2 : 1.9} />
                  ) : (
                    <Avatar initials={state.user_profile.avatar_initials} gradient={state.user_profile.avatar_color} size="xs" className="!h-6 !w-6 !text-[9px]" />
                  )}
                  {item.badge ? (
                    <span className="absolute -top-1.5 -right-2 flex h-[16px] min-w-[16px] items-center justify-center rounded-full bg-[#fe2c55] px-1 text-[10px] font-bold leading-none text-white">
                      {item.badge}
                    </span>
                  ) : null}
                </span>
                {!isCollapsed && <span className="truncate">{item.label}</span>}
              </button>
            );
          })}

          {/* More popover button */}
          <div className="relative">
            <button
              onClick={() => setMoreMenuOpen((v) => !v)}
              className={`flex h-[40px] w-full items-center ${isCollapsed ? 'justify-center px-0' : 'gap-3 px-2.5'} rounded-xl text-[15px] font-semibold text-white/92 transition hover:bg-white/[0.06]`}
              title="More"
            >
              <MoreHorizontal className="h-[21px] w-[21px] shrink-0" />
              {!isCollapsed && <span>More</span>}
            </button>
            {moreMenuOpen && (
              <div className="anim-scale-in absolute bottom-11 left-0 z-40 w-[216px] rounded-2xl border border-white/12 bg-[#1f1f23] p-1.5 shadow-2xl">
                <button
                  onClick={() => { setMoreMenuOpen(false); onSwitchApp('hub'); }}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-[13px] font-medium hover:bg-white/10"
                >
                  <LayoutGrid className="h-4 w-4 text-cyan-300" /> Launcher Hub
                </button>
                <button
                  onClick={() => { setMoreMenuOpen(false); onSwitchApp('miragram'); }}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-[13px] font-medium hover:bg-white/10"
                >
                  <Camera className="h-4 w-4 text-zinc-300" /> Buka Miragram
                </button>
                <button
                  onClick={() => { setMoreMenuOpen(false); onSwitchApp('chatarsis'); }}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-[13px] font-medium hover:bg-white/10"
                >
                  <Send className="h-4 w-4 text-emerald-400" /> Buka Chatarsis
                </button>
                <button
                  onClick={() => { setMoreMenuOpen(false); onOpenCommand('mcp'); }}
                  className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-[13px] font-medium hover:bg-white/10"
                >
                  <span className="flex items-center gap-2.5"><Cpu className="h-4 w-4 text-[#25f4ee]" /> Antrian MCP</span>
                  <span className="text-[11px] font-bold text-[#25f4ee]">{state.counts.pending_mcp}</span>
                </button>
                <button
                  onClick={() => { setMoreMenuOpen(false); onOpenCommand('telemetry'); }}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-[13px] font-medium hover:bg-white/10"
                >
                  <SlidersHorizontal className="h-4 w-4 text-zinc-300" /> Cermin Ego
                </button>
              </div>
            )}
          </div>
        </nav>

        {/* Hairline + Following accounts (matches real TikTok Web) */}
        {!isCollapsed && (
          <>
            <div className="my-3 h-px bg-white/[0.12]" />
            <div className="min-h-0 flex-1 overflow-y-auto no-scrollbar">
              <p className="mb-2 px-2 text-[12px] font-semibold text-white/60">Following accounts</p>
              <div className="space-y-1">
                {(showAllAccounts ? personas : personas.slice(0, 5)).map((p) => (
                  <button
                    key={p.id}
                    onClick={() => (onOpenPersonaProfile ? onOpenPersonaProfile(p.id) : onSwitchApp('chatarsis'))}
                    className="flex w-full items-center gap-2.5 rounded-xl px-2 py-1.5 text-left transition hover:bg-white/[0.06]"
                  >
                    <Avatar
                      initials={p.initials}
                      gradient={p.avatar_gradient}
                      size="xs"
                      verified={Boolean(p.verified)}
                      className="!h-7 !w-7 !text-[10px]"
                    />
                    <div className="min-w-0 leading-tight">
                      <p className="truncate text-[13px] font-bold text-white/95">{p.display_name}</p>
                      <p className="truncate text-[11px] text-white/50">{p.handle}</p>
                    </div>
                  </button>
                ))}
              </div>
              {personas.length > 5 && (
                <button
                  onClick={() => setShowAllAccounts((v) => !v)}
                  className="mt-1 px-2 text-[12px] font-semibold text-white/55 hover:text-white"
                >
                  {showAllAccounts ? 'Show less' : `View all (${personas.length})`}
                </button>
              )}
            </div>

            {/* Muted footer links */}
            <div className="mt-2 px-2 text-[11px] leading-relaxed text-white/40">
              <p>Company · Program · Terms</p>
              <p>© 2026 TikToxin</p>
            </div>

            {/* Bottom dual pills matching TikTok Web */}
            <div className="mt-2.5 grid grid-cols-2 gap-2">
              <button
                onClick={() => onSwitchApp('miragram')}
                className="flex h-[28px] items-center justify-center gap-1.5 rounded-full border border-white/10 bg-white/[0.08] text-[11px] font-semibold text-white/90 hover:bg-white/[0.14]"
              >
                Miragram
              </button>
              <button
                onClick={() => onSwitchApp('chatarsis')}
                className="flex h-[28px] items-center justify-center gap-1.5 rounded-full border border-white/10 bg-white/[0.08] text-[11px] font-semibold text-white/90 hover:bg-white/[0.14]"
              >
                Chatarsis
              </button>
            </div>
          </>
        )}
      </aside>
      )}

      {/* Main Content — True Vertical Snap-Scroll Feed (full-bleed edge-to-edge on mobile!) */}
      {(section === 'foryou' || section === 'following' || section === 'friends') && (
        <main className={`relative flex min-h-0 min-w-0 flex-1 overflow-hidden ${isMobile ? 'p-0 pb-[calc(3.75rem+var(--dm-safe-bottom))] gap-0' : 'p-3 lg:p-4 gap-3 lg:gap-4'}`}>
          {filteredPosts.length > 0 ? (
            <div className="relative flex min-h-0 min-w-0 flex-1 overflow-hidden">
              {/* Pinned Mobile Floating Top Tabs positioned safely below status cutout */}
              {isMobile && (
                <div
                  className="pointer-events-auto absolute inset-x-0 z-30 flex items-center justify-center gap-4 px-3 text-[14.5px] font-bold drop-shadow-[0_2px_8px_rgba(0,0,0,0.85)]"
                  style={{ top: 'calc(var(--dm-safe-top) + 12px)' }}
                >
                  <button
                    type="button"
                    onClick={handleRefreshFeed}
                    title="Segarkan feed TikToxin"
                    className="absolute left-3 flex h-8 w-8 items-center justify-center rounded-full bg-black/45 backdrop-blur active:scale-95"
                  >
                    <DopamindLogo brand="tiktoxin" size="xs" />
                  </button>
                  <button
                    onClick={() => setSection('following')}
                    className={section === 'following' ? 'text-white border-b-2 border-white pb-0.5' : 'text-white/70'}
                  >
                    Following
                  </button>
                  <button
                    onClick={() => setSection('foryou')}
                    className={section === 'foryou' ? 'text-white border-b-2 border-white pb-0.5' : 'text-white/70'}
                  >
                    For You
                  </button>
                  <button
                    onClick={() => setSection('explore')}
                    className="text-white/70"
                  >
                    Explore
                  </button>
                </div>
              )}

              {/* True vertical snap-scroll container (scroll up/down freely on phone touch & desktop wheel!) */}
              <div
                ref={feedScrollRef}
                className={`h-full w-full flex-1 min-w-0 overflow-y-auto overflow-x-hidden snap-y snap-mandatory no-scrollbar scroll-safe ${isMobile ? 'rounded-none' : 'rounded-2xl'}`}
                style={{ touchAction: 'pan-y' }}
              >
                {filteredPosts.map((post, slideIdx) => {
                  const isActive = slideIdx === activeIndex;
                  const embed = parseSocialEmbed(post.media_urls[0]);
                  const isEmbedPost = Boolean(embed);
                  const ar = post.aspect_ratio || 'auto';
                  const ratioCls =
                    ar === '1:1'
                      ? 'aspect-square max-h-full max-w-full'
                      : ar === '4:5'
                        ? 'aspect-[4/5] max-h-full max-w-full'
                        : ar === '4:3'
                          ? 'aspect-[4/3] max-h-full max-w-full'
                          : ar === '9:16'
                            ? 'aspect-[9/16] h-full max-w-full'
                            : ar === '16:9'
                              ? 'aspect-video w-full max-h-full'
                              : 'h-full w-full';
                  const mediaFit = ar === 'auto' ? 'h-full w-full cursor-pointer object-contain' : 'h-full w-full cursor-pointer object-cover';

                  return (
                    <section
                      key={post.id}
                      ref={(el) => { slideRefs.current[slideIdx] = el; }}
                      data-slide-idx={slideIdx}
                      onDoubleClick={() => interact(post, 'like')}
                      style={{ touchAction: 'pan-y' }}
                      className="relative flex h-full w-full shrink-0 snap-start snap-always flex-col overflow-hidden bg-black"
                    >
                      {/* Soft blurred ambient backdrop across wings */}
                      <div className="pointer-events-none absolute inset-0 overflow-hidden">
                        {post.media_type === 'image' && post.media_urls[0] ? (
                          <img src={post.media_urls[0]} alt="" className="h-full w-full scale-110 object-cover opacity-35 blur-3xl" />
                        ) : (
                          <div className={`h-full w-full bg-gradient-to-br opacity-45 ${post.bg_gradient || 'from-stone-900 via-zinc-950 to-black'}`} />
                        )}
                        <div className="absolute inset-0 bg-black/35" />
                      </div>

                      {/* Stage — mounts active video/embed ONLY to keep scrolling smooth & avoid rate limits */}
                      <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden">
                        <div className={`relative flex items-center justify-center overflow-hidden ${ratioCls} ${ar !== 'auto' ? 'bg-black shadow-2xl' : ''}`}>
                          {!isActive ? (
                            <div className={`flex h-full w-full flex-col items-center justify-center bg-gradient-to-br p-8 text-center ${post.bg_gradient || 'from-zinc-900 via-neutral-950 to-black'}`}>
                              <div className="flex h-14 w-14 items-center justify-center rounded-full bg-white/10 backdrop-blur">
                                <Play className="ml-1 h-7 w-7 fill-white/80 text-white/80" />
                              </div>
                              {post.title && (
                                <p className="mt-4 max-w-xs text-lg font-bold text-white/90">{post.title}</p>
                              )}
                              <p className="mt-1.5 text-xs text-white/55">@{post.author_persona?.handle || state.user_profile.handle}</p>
                            </div>
                          ) : embed ? (
                            <EmbedPlayer
                              embed={embed}
                              aspectRatio={ar}
                              mode="theater"
                              nativeMobile={isMobile}
                              onDoubleTap={() => interact(post, 'like')}
                            />
                          ) : post.media_type === 'video' && post.media_urls[0] ? (
                            <video
                              ref={videoRef}
                              key={post.media_urls[0]}
                              src={post.media_urls[0]}
                              autoPlay
                              loop={!autoScroll}
                              muted={muted}
                              playsInline
                              preload="auto"
                              onClick={togglePlay}
                              onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 0)}
                              onTimeUpdate={(e) => setCurTime(e.currentTarget.currentTime || 0)}
                              onEnded={() => {
                                if (autoScroll && slideIdx < filteredPosts.length - 1) {
                                  scrollToSlide(slideIdx + 1);
                                }
                              }}
                              className={mediaFit}
                            />
                          ) : post.media_type === 'image' && post.media_urls[0] ? (
                            <img
                              src={post.media_urls[0]}
                              alt={post.title}
                              className={ar === 'auto' ? 'max-h-full max-w-full object-contain' : 'h-full w-full object-cover'}
                            />
                          ) : (
                            <div
                              className={`flex aspect-[9/16] h-full max-w-full flex-col items-center justify-center bg-gradient-to-br p-8 text-center ${
                                post.bg_gradient || 'from-zinc-900 via-neutral-950 to-black'
                              }`}
                            >
                              <span className="mb-3 text-[11px] font-semibold uppercase tracking-[0.22em] text-white/55">
                                {post.domain_label}
                              </span>
                              {post.title && (
                                <h2 className="text-2xl font-extrabold leading-tight tracking-tight text-white">
                                  {post.title}
                                </h2>
                              )}
                              <p className="mt-4 text-[15px] leading-relaxed text-white/90">{post.caption}</p>
                            </div>
                          )}

                          {isActive && paused && !embed && post.media_type === 'video' && (
                            <button
                              onClick={togglePlay}
                              className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-black/50 p-5 text-white backdrop-blur-sm"
                            >
                              <Play className="h-9 w-9 fill-white" />
                            </button>
                          )}

                          {isActive && heartPop && (
                            <div className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2">
                              <Heart className="h-24 w-24 animate-heart-pop fill-[#fe2c55] text-[#fe2c55]" />
                            </div>
                          )}
                        </div>

                        {/* Bottom-Left Creator Row & Caption */}
                        <div
                          className={
                            isEmbedPost && !isMobile
                              ? 'pointer-events-none absolute left-4 bottom-4 z-20 max-w-[248px] xl:max-w-[280px]'
                              : 'pointer-events-none absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-black/82 via-black/38 to-transparent px-3.5 pt-16 pb-3.5 sm:px-5 sm:pb-4'
                          }
                        >
                          <div
                            className={
                              isEmbedPost && !isMobile
                                ? 'pointer-events-auto space-y-1.5 rounded-2xl border border-white/12 bg-black/78 p-3 shadow-xl backdrop-blur-md'
                                : `pointer-events-auto space-y-1.5 ${isMobile ? 'max-w-[calc(100%-74px)]' : 'max-w-[60%]'}`
                            }
                          >
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => post.author_type === 'persona' && post.author_persona_id && onOpenPersonaProfile?.(post.author_persona_id)}
                                className="flex min-w-0 items-center gap-2 text-left hover:opacity-85"
                              >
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
                                  size="xs"
                                  className="!h-6 !w-6 !text-[9px]"
                                />
                                <span className="truncate text-[14px] font-bold text-white drop-shadow">
                                  {post.author_type === 'persona'
                                    ? post.author_persona?.handle
                                    : state.user_profile.handle}
                                </span>
                              </button>
                              {post.author_type === 'persona' && (
                                <button
                                  onClick={() =>
                                    setFollowedSet((prev) => ({
                                      ...prev,
                                      [post.id]: !prev[post.id],
                                    }))
                                  }
                                  className={`shrink-0 rounded-xl px-2.5 py-0.5 text-[11.5px] font-bold transition ${
                                    followedSet[post.id]
                                      ? 'bg-white/20 text-white'
                                      : 'bg-[#fe2c55] text-white hover:bg-[#ef2950]'
                                  }`}
                                >
                                  {followedSet[post.id] ? 'Following' : 'Follow'}
                                </button>
                              )}
                            </div>

                            {post.media_type !== 'text' && (
                              <div className="text-[13px] sm:text-[14px] leading-snug text-white drop-shadow">
                                <span className={isActive && captionExpanded ? '' : 'line-clamp-2'}>
                                  {post.title ? `${post.title} — ` : ''}
                                  {post.caption}{' '}
                                  {post.hashtags.map((h) => (
                                    <span key={h} className="font-semibold text-white">#{h} </span>
                                  ))}
                                </span>
                                {isActive && post.caption.length > 90 && (
                                  <button
                                    onClick={() => setCaptionExpanded((v) => !v)}
                                    className="ml-1 text-[12px] font-bold text-white/75 hover:text-white"
                                  >
                                    {captionExpanded ? 'less' : 'more'}
                                  </button>
                                )}
                              </div>
                            )}

                            {post.music_title && (
                              <button
                                onClick={() => setMuted((m) => !m)}
                                className="mt-1 inline-flex max-w-full items-center gap-1.5 rounded-full bg-black/45 px-2.5 py-1 text-[11px] font-medium text-white/90 backdrop-blur hover:bg-black/65"
                              >
                                <Music className="h-3 w-3 shrink-0 text-[#25f4ee]" />
                                <span className="truncate">{post.music_title}</span>
                              </button>
                            )}

                            {post.latest_repost && onOpenRepost && (
                              <button
                                onClick={() => onOpenRepost({ type: 'post', id: post.id, app: 'tiktoxin', preview: post.title || post.caption })}
                                className="flex max-w-full items-center gap-1.5 rounded-full bg-[#21c063]/20 border border-[#21c063]/35 px-2.5 py-1 text-[11px] text-white backdrop-blur hover:bg-[#21c063]/30"
                              >
                                <Repeat2 className="h-3 w-3 shrink-0 text-[#21c063]" />
                                <span className="truncate">
                                  <strong>{post.latest_repost.author_name}:</strong> {post.latest_repost.note || 'merepost video ini'}
                                </span>
                              </button>
                            )}

                            {!isMobile && (
                              <div className="flex items-center gap-2 pt-0.5">
                                <button
                                  onClick={() => setShowStoryCreator(true)}
                                  className="rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur hover:bg-white/25"
                                >
                                  + Story
                                </button>
                                {[...stories]
                                  .sort((a, b) => Number(Boolean(a.seen_by_user)) - Number(Boolean(b.seen_by_user)))
                                  .slice(0, 5)
                                  .map((s) => (
                                    <button
                                      key={s.id}
                                      onClick={() => setActiveStoryId(s.id)}
                                      className={`rounded-full p-[1.5px] transition ${s.seen_by_user && s.author_type === 'persona' ? 'opacity-50 ring-1 ring-zinc-500' : 'ring-2 ring-[#25f4ee]'}`}
                                      title={s.author_type === 'user' ? 'Story kamu' : s.persona?.display_name}
                                    >
                                      <Avatar initials={s.persona?.initials || state.user_profile.avatar_initials} gradient={s.persona?.avatar_gradient} size="xs" className="!h-6 !w-6 !text-[9px]" />
                                    </button>
                                  ))}
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Right Floating Action Icons — TikTok Tako + pure white icons */}
                        <div className={`absolute ${isMobile ? 'right-2.5 bottom-4' : 'right-5 bottom-4'} z-20 flex flex-col items-center gap-2.5`}>
                          <button
                            onClick={() => {
                              setTakoOpen((v) => !v);
                              setCommentOpen(false);
                            }}
                            className="group flex flex-col items-center gap-0.5 text-white drop-shadow-md"
                            title="Tako"
                          >
                            <TakoIcon active={isActive && takoOpen} />
                            <span className="text-[11px] font-semibold">Tako</span>
                          </button>

                          <button
                            onClick={() => interact(post, 'like')}
                            className="group flex flex-col items-center gap-0.5 text-white drop-shadow-md"
                            title="Like"
                          >
                            <Heart
                              className={`h-[26px] w-[26px] transition group-hover:scale-110 ${
                                post.user_liked ? 'fill-[#fe2c55] text-[#fe2c55]' : 'fill-white text-white'
                              }`}
                            />
                            <span className="text-[12px] font-bold tabular-nums">{formatCount(post.likes_count)}</span>
                          </button>

                          <button
                            onClick={() => {
                              setCommentOpen((v) => !v);
                              setTakoOpen(false);
                            }}
                            className="group flex flex-col items-center gap-0.5 text-white drop-shadow-md"
                            title="Comments"
                          >
                            <MessageCircle
                              className={`h-[26px] w-[26px] transition group-hover:scale-110 ${
                                isActive && commentOpen ? 'fill-[#25f4ee] text-[#25f4ee]' : 'fill-white text-white'
                              }`}
                            />
                            <span className="text-[12px] font-bold tabular-nums">{formatCount(post.comments_count)}</span>
                          </button>

                          <button
                            onClick={() =>
                              onOpenRepost
                                ? onOpenRepost({ type: 'post', id: post.id, app: 'tiktoxin', preview: post.title || post.caption })
                                : interact(post, 'repost')
                            }
                            className="group flex flex-col items-center gap-0.5 text-white drop-shadow-md"
                            title="Repost dengan kata-kata & lihat repostan orang"
                          >
                            <Repeat2
                              className={`h-[26px] w-[26px] transition group-hover:scale-110 ${
                                post.user_reposted ? 'text-[#25f4ee]' : 'text-white'
                              }`}
                            />
                            <span className="text-[12px] font-bold tabular-nums">{formatCount(post.reposts_count)}</span>
                          </button>

                          <button
                            onClick={() => interact(post, 'save')}
                            className="group flex flex-col items-center gap-0.5 text-white drop-shadow-md"
                            title="Save"
                          >
                            <Bookmark
                              className={`h-[25px] w-[25px] transition group-hover:scale-110 ${
                                post.saved ? 'fill-[#face15] text-[#face15]' : 'fill-white text-white'
                              }`}
                            />
                            <span className="text-[11px] font-bold">{post.saved ? 'Saved' : 'Save'}</span>
                          </button>

                          <button
                            onClick={() => onSharePost(post)}
                            className="group flex flex-col items-center gap-0.5 text-white drop-shadow-md"
                            title="Share to Chatarsis"
                          >
                            <Share2 className="h-[25px] w-[25px] transition group-hover:scale-110" />
                            <span className="text-[12px] font-bold tabular-nums">{formatCount(post.shares_count)}</span>
                          </button>
                        </div>

                        {/* Optional subtle desktop-only right chevrons (never shown on mobile!) */}
                        {!isMobile && (
                          <div className="absolute top-[22%] right-4 z-20 flex flex-col gap-3">
                            <button
                              onClick={() => scrollToSlide(slideIdx - 1)}
                              disabled={slideIdx === 0}
                              className="flex h-[40px] w-[40px] items-center justify-center rounded-full bg-white/[0.12] text-white backdrop-blur-sm transition hover:bg-white/[0.2] disabled:opacity-30"
                              title="Previous (↑)"
                            >
                              <ChevronUp className="h-5 w-5" />
                            </button>
                            <button
                              onClick={() => scrollToSlide(slideIdx + 1)}
                              disabled={slideIdx >= filteredPosts.length - 1}
                              className="flex h-[40px] w-[40px] items-center justify-center rounded-full bg-white/[0.12] text-white backdrop-blur-sm transition hover:bg-white/[0.2] disabled:opacity-30"
                              title="Next (↓)"
                            >
                              <ChevronDown className="h-5 w-5" />
                            </button>
                          </div>
                        )}
                      </div>

                      {/* Scrubber bar ONLY for local non-embed videos on desktop (zero Prev/Next buttons!) */}
                      {!embed && !isMobile && isActive && (
                        <div className="relative shrink-0 bg-black/55 backdrop-blur-sm">
                          <div
                            onClick={seek}
                            className="group relative h-[3px] w-full cursor-pointer bg-white/20 hover:h-[5px] transition-all"
                          >
                            <div className="h-full bg-[#fe2c55]" style={{ width: `${pct}%` }} />
                          </div>
                          <div className="flex h-[44px] items-center justify-between px-4 text-[13px] text-white/85">
                            <div className="flex items-center gap-3.5">
                              <button onClick={togglePlay} className="hover:text-white">
                                {paused ? <Play className="h-[18px] w-[18px] fill-white" /> : <Pause className="h-[18px] w-[18px] fill-white" />}
                              </button>
                              <span className="font-mono text-[12px] text-white/70">
                                {fmtVideoTime(curTime)} / {fmtVideoTime(duration || 5)}
                              </span>
                            </div>
                            <div className="relative flex items-center gap-4">
                              <label className="flex cursor-pointer items-center gap-2 text-[12px] text-white/75">
                                <span>Auto scroll</span>
                                <button
                                  type="button"
                                  onClick={() => setAutoScroll((v) => !v)}
                                  className={`relative h-[18px] w-[32px] rounded-full transition ${autoScroll ? 'bg-[#fe2c55]' : 'bg-white/25'}`}
                                >
                                  <span
                                    className={`absolute top-[2px] h-[14px] w-[14px] rounded-full bg-white transition ${
                                      autoScroll ? 'left-[16px]' : 'left-[2px]'
                                    }`}
                                  />
                                </button>
                              </label>
                              <button
                                onClick={() => setSpeed((s) => (s === 1 ? 1.5 : s === 1.5 ? 2 : 1))}
                                className="text-[12px] font-semibold text-white/80 hover:text-white"
                              >
                                {speed.toFixed(1)}x
                              </button>
                              <Subtitles className="h-4 w-4 text-white/50" />
                              <button onClick={() => setMuted((m) => !m)} className="hover:text-white">
                                {muted ? <VolumeX className="h-[18px] w-[18px]" /> : <Volume2 className="h-[18px] w-[18px]" />}
                              </button>
                              <button onClick={() => setPlayerMenuOpen((v) => !v)} className="hover:text-white">
                                <MoreHorizontal className="h-[18px] w-[18px]" />
                              </button>
                              {playerMenuOpen && (
                                <div className="absolute right-0 bottom-10 z-30 w-48 rounded-2xl border border-white/12 bg-[#1f1f23] p-1.5 text-xs shadow-2xl">
                                  <button
                                    onClick={() => { interact(post, 'repost'); setPlayerMenuOpen(false); }}
                                    className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 hover:bg-white/10"
                                  >
                                    <Repeat2 className={`h-3.5 w-3.5 ${post.user_reposted ? 'text-emerald-400' : ''}`} />
                                    {post.user_reposted ? 'Batal Repost' : 'Repost'}
                                  </button>
                                  <button
                                    onClick={() => { setShowEgoNote((v) => !v); setCommentOpen(true); setPlayerMenuOpen(false); }}
                                    className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 hover:bg-white/10"
                                  >
                                    <Eye className="h-3.5 w-3.5 text-[#25f4ee]" />
                                    Cek Sinyal Ego ({post.ego_heat})
                                  </button>
                                  {post.author_type === 'user' && (
                                    <button
                                      onClick={() => { deletePost(post.id); setPlayerMenuOpen(false); }}
                                      className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-rose-400 hover:bg-rose-500/15"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" /> Hapus Unggahan
                                    </button>
                                  )}
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      )}
                    </section>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center rounded-2xl bg-[#121212] text-center space-y-3">
              <p className="text-base font-bold">Belum ada konten.</p>
              <button
                onClick={() => onOpenUpload('tiktoxin')}
                className="rounded-xl bg-[#fe2c55] px-4 py-2 text-xs font-bold text-white"
              >
                Upload
              </button>
            </div>
          )}

          {/* Open Right Split Comment Drawer (Bottom Sheet on mobile!) */}
          {commentOpen && currentPost && (
            <aside className={`${isMobile ? 'fixed inset-x-0 bottom-0 top-[24%] z-50 rounded-t-3xl border-t border-white/15 bg-[#121212] anim-slide-up' : 'anim-slide-right w-[310px] xl:w-[368px] shrink-0 rounded-2xl border border-white/[0.12] bg-[#121212]'} flex min-h-0 flex-col overflow-hidden`}>
              {/* Header */}
              <div className="flex items-center justify-between px-4 py-3.5">
                <div className="flex items-baseline gap-2">
                  <h3 className="text-[15px] font-bold">Comments</h3>
                  <span className="text-[14px] font-semibold text-white/75">{currentPost.comments_count}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => setCommentSort((s) => (s === 'top' ? 'new' : 'top'))}
                    className="rounded-full bg-white/[0.08] px-2.5 py-1 text-[10.5px] font-semibold text-white/80 hover:bg-white/15"
                    title="Urutkan komentar"
                  >
                    {commentSort === 'top' ? 'Teratas' : 'Terbaru'}
                  </button>
                  <button
                    onClick={() => setCommentOpen(false)}
                    className="flex h-[28px] w-[28px] items-center justify-center rounded-full bg-white/10 text-white/80 hover:bg-white/20"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Quiet views line (spoiler / ego pills hidden unless spoiler_tags is enabled in Settings!) */}
              <div className="flex items-center justify-between border-y border-white/[0.08] px-4 py-2 text-[11px] text-[#8a8b91]">
                <span className="inline-flex items-center gap-1.5">
                  <Eye className="h-3 w-3" /> {currentPost.views_count} views
                  {state.spoiler_tags && (
                    <span className={`ml-1 rounded-full border px-1.5 py-[0.5px] text-[9px] font-semibold ${heatColor(currentPost.ego_heat)}`}>
                      {heatLabel(currentPost.ego_heat)} {currentPost.ego_heat}
                    </span>
                  )}
                </span>
                {state.spoiler_tags && (
                  <button onClick={() => setShowEgoNote((v) => !v)} className="hover:text-white">
                    {showEgoNote ? 'Tutup' : 'Sinyal'}
                  </button>
                )}
              </div>

              {state.spoiler_tags && showEgoNote && currentPost.psych_pattern_labels.length > 0 && (
                <div className="flex flex-wrap gap-1.5 border-b border-white/[0.08] px-4 py-2">
                  {currentPost.psych_pattern_labels.map((lbl) => (
                    <span key={lbl} className="rounded-xl bg-white/[0.07] px-2 py-0.5 text-[10px] text-white/75">
                      {lbl}
                    </span>
                  ))}
                </div>
              )}

              {state.spoiler_tags && currentPost.mcp_status === 'pending' && (
                <button
                  onClick={() => onOpenCommand('mcp')}
                  className="mx-4 mt-3 rounded-xl border border-white/10 bg-white/[0.05] px-3 py-2 text-left text-[11px] text-[#25f4ee] hover:bg-white/[0.08]"
                >
                  Menunggu balasan via MCP →
                </button>
              )}

              {state.spoiler_tags && currentPost.scheduled_count > 0 && currentPost.next_delivery_at && (
                <div className="mx-4 mt-2 rounded-xl bg-amber-500/10 px-3 py-1.5 text-[11px] text-amber-200">
                  {currentPost.scheduled_count} reaksi masuk {countdownLabel(currentPost.next_delivery_at)}
                </div>
              )}

              {/* Comment List */}
              <div className="flex-1 min-h-0 overflow-y-auto scroll-safe px-4 py-3 space-y-4">
                {rootComments.length === 0 ? (
                  <p className="py-16 text-center text-xs text-white/45">
                    Be the first to comment.
                  </p>
                ) : (
                  rootComments.map((c) => {
                    const replies = childComments(c.id);
                    return (
                      <div key={c.id} className="space-y-3">
                        <TikTokCommentRow
                          comment={c}
                          showSpoiler={state.spoiler_tags}
                          userHandle={state.user_profile.handle}
                          userInitials={state.user_profile.avatar_initials}
                          postsIndex={allPostsIndex || posts}
                          onOpenInternalPost={onOpenInternalPost}
                          onLike={() => likeComment(c.id)}
                          onReply={() => setReplyTo(c)}
                          onOpenPersonaProfile={onOpenPersonaProfile}
                        />
                        {replies.length > 0 && (
                          <div className="ml-10 space-y-3">
                            {replies.map((r) => (
                              <TikTokCommentRow
                                key={r.id}
                                comment={r}
                                showSpoiler={state.spoiler_tags}
                                userHandle={state.user_profile.handle}
                                userInitials={state.user_profile.avatar_initials}
                                postsIndex={allPostsIndex || posts}
                                onOpenInternalPost={onOpenInternalPost}
                                onLike={() => likeComment(r.id)}
                                onReply={() => setReplyTo(c)}
                                onOpenPersonaProfile={onOpenPersonaProfile}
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

              {/* Bottom Comment Composer — Exact avatar + dark rounded input + @/Emoji + Send circle */}
              <form onSubmit={sendComment} className="border-t border-white/[0.08] px-4 py-3 space-y-1.5">
                {replyTo && (
                  <div className="flex items-center justify-between text-[11px] text-white/55">
                    <span>Membalas @{replyTo.persona?.handle || state.user_profile.handle}</span>
                    <button type="button" onClick={() => setReplyTo(null)} className="text-[#fe2c55]">
                      Batal
                    </button>
                  </div>
                )}
                <div className="flex items-center gap-2">
                  <Avatar
                    initials={state.user_profile.avatar_initials}
                    gradient={state.user_profile.avatar_color}
                    size="xs"
                    className="!h-8 !w-8 !text-[10px]"
                  />
                  <div className="relative flex h-[42px] flex-1 items-center gap-1 rounded-full bg-white/[0.08] px-4">
                    <input
                      value={commentText}
                      onChange={(e) => setCommentText(e.target.value)}
                      placeholder="Add comment..."
                      className="flex-1 bg-transparent text-[13px] text-white placeholder-white/45 outline-none"
                    />
                    <AtSign className="h-4 w-4 text-white/55" />
                    <button
                      type="button"
                      onClick={() => setCommentPickerOpen((v) => !v)}
                      className="rounded p-0.5 text-white/65 hover:text-white"
                      title="Emoji"
                    >
                      <Smile className="h-4 w-4" />
                    </button>
                    {commentPickerOpen && (
                      <div className="absolute right-0 bottom-12 z-40">
                        <MediaPicker
                          platform="tiktoxin"
                          defaultTab="sticker"
                          onEmoji={(em) => setCommentText((t) => t + em)}
                          onSticker={sendStickerComment}
                        />
                      </div>
                    )}
                  </div>
                  <button
                    type="submit"
                    disabled={!commentText.trim()}
                    className="flex h-[32px] w-[32px] shrink-0 items-center justify-center rounded-full bg-[#fe2c55] text-white transition disabled:bg-white/10 disabled:text-white/35"
                  >
                    <Send className="h-3.5 w-3.5" />
                  </button>
                </div>
              </form>
            </aside>
          )}

          {/* TikTok Tako Contextual Assistant Drawer (Bottom Sheet on mobile!) */}
          {takoOpen && currentPost && (
            <aside className={`${isMobile ? 'fixed inset-x-0 bottom-0 top-[26%] z-50 rounded-t-3xl border-t border-white/15 bg-[#121212] anim-slide-up' : 'anim-slide-right w-[310px] xl:w-[368px] shrink-0 rounded-2xl border border-white/[0.12] bg-[#121212]'} flex min-h-0 flex-col overflow-hidden`}>
              <div className="flex items-center justify-between border-b border-white/[0.08] px-4 py-3.5">
                <div className="flex items-center gap-2">
                  <TakoIcon active />
                  <div>
                    <h3 className="text-[15px] font-bold leading-none">Tako</h3>
                    <p className="mt-0.5 text-[11px] text-[#8a8b91]">Pencarian & info kontekstual</p>
                  </div>
                </div>
                <button
                  onClick={() => setTakoOpen(false)}
                  className="flex h-[28px] w-[28px] items-center justify-center rounded-full bg-white/10 text-white/80 hover:bg-white/20"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto scroll-safe px-4 py-4 space-y-3">
                <p className="text-[12px] text-white/55">Saran cepat untuk video ini:</p>
                <div className="flex flex-wrap gap-2">
                  {['Jelaskan konteks video ini', 'Apa sudut pandang objektifnya?', 'kripto', 'teknologi', 'relasi', 'kebiasaan'].map((prompt) => (
                    <button
                      key={prompt}
                      onClick={() => askTako(prompt)}
                      className="rounded-full border border-white/12 bg-white/[0.06] px-3 py-1.5 text-[12px] text-white/90 hover:bg-white/[0.12]"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>

                {takoMessages.map((msg, i) => (
                  <div key={i} className={`space-y-2 ${msg.role === 'user' ? 'flex justify-end' : ''}`}>
                    <div
                      className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-[13px] leading-snug ${
                        msg.role === 'user' ? 'bg-[#fe2c55] text-white' : 'bg-white/[0.08] text-white/92'
                      }`}
                    >
                      {msg.text}
                    </div>
                    {msg.postIds && msg.postIds.length > 0 && (
                      <div className="grid grid-cols-2 gap-2 pt-1">
                        {msg.postIds.map((pid) => {
                          const found = posts.find((x) => x.id === pid);
                          if (!found) return null;
                          return (
                            <button
                              key={pid}
                              onClick={() => {
                                const idx = filteredPosts.findIndex((x) => x.id === pid);
                                if (idx >= 0) scrollToSlide(idx);
                              }}
                              className={`overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-br p-2.5 text-left ${found.bg_gradient}`}
                            >
                              <p className="line-clamp-2 text-[11px] font-bold text-white">{found.title || found.caption}</p>
                              <p className="mt-1 text-[10px] text-white/60">{found.views_count} views</p>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                ))}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  askTako(takoInput);
                }}
                className="flex items-center gap-2 border-t border-white/[0.08] px-4 py-3"
              >
                <input
                  value={takoInput}
                  onChange={(e) => setTakoInput(e.target.value)}
                  placeholder="Tanya Tako atau cari topik..."
                  className="h-[40px] flex-1 rounded-full bg-white/[0.08] px-4 text-[13px] text-white placeholder-white/45 outline-none"
                />
                <button
                  type="submit"
                  disabled={!takoInput.trim() || takoLoading}
                  className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-full bg-[#25f4ee] text-black disabled:bg-white/10 disabled:text-white/35"
                >
                  <Send className="h-3.5 w-3.5" />
                </button>
              </form>
            </aside>
          )}
        </main>
      )}

      {/* Explore Grid (exact 2026 TikTok Explore: source pills + category chips + portrait grid) */}
      {section === 'explore' && (
        <main className={`flex-1 min-w-0 min-h-0 overflow-y-auto scroll-safe px-4 sm:px-7 py-5 ${isMobile ? 'pb-24' : 'pb-10'}`}>
          {!isMobile && (
            <div className="mb-3 flex flex-wrap items-center gap-2">
              {([
                { id: 'all', label: 'Semua Sumber' },
                { id: 'embed', label: 'Asli TikTok (Opsi B)' },
                { id: 'local', label: 'Offline / Lokal (Opsi A)' },
              ] as const).map((sf) => (
                <button
                  key={sf.id}
                  onClick={() => setSourceFilter(sf.id)}
                  className={`rounded-full border px-3 py-1 text-[11.5px] font-bold transition ${
                    sourceFilter === sf.id
                      ? 'border-[#25f4ee] bg-[#25f4ee]/15 text-[#25f4ee]'
                      : 'border-white/12 text-white/70 hover:text-white'
                  }`}
                >
                  {sf.label}
                </button>
              ))}
            </div>
          )}
          <div className="mb-5 flex flex-wrap items-center gap-2">
            {[
              { id: 'all', label: 'All' },
              { id: 'electrical_engineering', label: 'Teknik Elektro' },
              { id: 'swimming', label: 'Renang' },
              { id: 'sports_athletics', label: 'Olahraga' },
              { id: 'finance_crypto', label: 'Kripto' },
              { id: 'stocks_trading', label: 'Saham & Trading' },
              { id: 'career_achievement', label: 'Karier & Bisnis' },
              { id: 'tech_ai', label: 'Teknologi & AI' },
              { id: 'lifestyle_spending', label: 'Gaya Hidup' },
              { id: 'health_habits', label: 'Kesehatan' },
              { id: 'learning_growth', label: 'Belajar' },
              { id: 'creative_hobby', label: 'Hobi & Kreatif' },
              { id: 'relationship', label: 'Relasi' },
              { id: 'family_social', label: 'Keluarga' },
              { id: 'emotion_vent', label: 'Emosi' },
              { id: 'life_meaning', label: 'Makna Hidup' },
              { id: 'daily_life', label: 'Keseharian' },
            ].map((d) => (
              <button
                key={d.id}
                onClick={() => setDomainFilter(d.id)}
                className={`rounded-full px-3.5 py-1.5 text-[13px] font-semibold transition ${
                  domainFilter === d.id ? 'bg-white text-black' : 'bg-white/[0.1] text-white/90 hover:bg-white/[0.16]'
                }`}
              >
                {d.label}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
            {filteredPosts.map((p, idx) => (
              <button
                key={p.id}
                onClick={() => {
                  pendingScrollIdxRef.current = idx;
                  setActiveIndex(idx);
                  setSection('foryou');
                }}
                className="group space-y-2 text-left"
              >
                <div className="relative aspect-[3/4] overflow-hidden rounded-2xl bg-[#161618]">
                  {(() => {
                    const em = parseSocialEmbed(p.media_urls[0]);
                    if (em) return <EmbedPlayer embed={em} compact />;
                    return p.media_type === 'video' && p.media_urls[0] ? (
                      <video src={`${p.media_urls[0]}#t=0.4`} preload="metadata" muted playsInline className="h-full w-full object-cover transition duration-300 group-hover:scale-105" />
                    ) : p.media_type === 'image' && p.media_urls[0] ? (
                      <img src={p.media_urls[0]} alt="" className="h-full w-full object-cover transition duration-300 group-hover:scale-105" />
                    ) : (
                      <div className={`flex h-full w-full items-center justify-center bg-gradient-to-br p-4 text-center ${p.bg_gradient}`}>
                        <p className="text-sm font-bold text-white">{p.title || p.caption}</p>
                      </div>
                    );
                  })()}
                  <span className="absolute bottom-2 left-2 inline-flex items-center gap-1 text-[12px] font-bold text-white drop-shadow">
                    <Heart className="h-3.5 w-3.5" /> {formatCount(p.likes_count)}
                  </span>
                </div>
                <div className="space-y-0.5 px-0.5">
                  <p className="line-clamp-2 text-[13px] font-medium leading-snug text-white/92">{p.title || p.caption}</p>
                  <p className="truncate text-[12px] text-[#8a8b91]">
                    {p.author_type === 'persona' ? p.author_persona?.display_name : state.user_profile.display_name}
                  </p>
                </div>
              </button>
            ))}
          </div>
        </main>
      )}

      {/* Native 2026 TikTok Messages View */}
      {section === 'messages' && (
        <main className={`flex min-h-0 min-w-0 flex-1 overflow-hidden bg-black ${isMobile && !mobileDmRoom ? 'pb-[calc(3.75rem+env(safe-area-inset-bottom))]' : ''}`}>
          {/* Thread List Column */}
          {(!isMobile || !mobileDmRoom) && (
          <aside className={`flex min-h-0 ${isMobile ? 'w-full' : 'w-[260px] lg:w-[300px] xl:w-[319px] border-r border-white/[0.12]'} shrink-0 flex-col bg-black px-2 pt-4`}>
            <div className="mb-3 flex items-center justify-between px-3">
              <h2 className="text-[20px] font-bold">Messages</h2>
              {isMobile && (
                <button
                  type="button"
                  onClick={() => { setSection('activity'); if (ttUnread > 0) onReadAllNotifs(); }}
                  className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-bold text-white"
                >
                  Notifikasi
                  {ttUnread > 0 && <span className="rounded-full bg-[#fe2c55] px-1.5 text-[9px]">{ttUnread}</span>}
                </button>
              )}
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto scroll-safe space-y-1">
              {threads.map((t) => {
                const active = activeDmThread?.id === t.id;
                return (
                  <button
                    key={t.id}
                    onClick={() => { setDmThreadId(t.id); if (isMobile) setMobileDmRoom(true); }}
                    className={`flex h-[64px] w-full items-center gap-3 rounded-xl px-3 text-left transition ${
                      active ? 'bg-white/[0.09]' : 'hover:bg-white/[0.05]'
                    }`}
                  >
                    <Avatar initials={t.initials} gradient={t.avatar_gradient} size="md" online={Boolean(t.is_online)} className="!h-[46px] !w-[46px] !text-xs" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1.5">
                        <p className="truncate text-[14px] font-semibold text-white">{t.title}</p>
                        <StreakBadge count={t.streak_count} compact />
                      </div>
                      <div className="flex items-center justify-between gap-2 text-[12px] text-[#8a8b91]">
                        <span className="truncate">{t.typing_persona ? 'typing...' : t.last_message?.body || 'No messages yet'}</span>
                        <span className="shrink-0 text-[11px]">{t.last_message ? formatClock(t.last_message.created_at) : ''}</span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </aside>
          )}

          {/* Right Full-Bleed Chat Pane */}
          {(!isMobile || mobileDmRoom) && (
          <div className="flex min-w-0 flex-1 flex-col bg-black">
            {activeDmThread ? (
              <>
                <header className="flex h-[68px] sm:h-[80px] shrink-0 items-center justify-between border-b border-white/[0.12] px-3 sm:px-4">
                  <div className="flex items-center gap-2.5">
                    {isMobile && (
                      <button
                        onClick={() => setMobileDmRoom(false)}
                        className="rounded-full p-1.5 text-white/80 hover:bg-white/10"
                      >
                        <ArrowLeft className="h-5 w-5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => activeDmThread.persona_id && onOpenPersonaProfile?.(activeDmThread.persona_id)}
                      className="flex items-center gap-3 text-left"
                    >
                    <Avatar initials={activeDmThread.initials} gradient={activeDmThread.avatar_gradient} size="md" online={Boolean(activeDmThread.is_online)} className="!h-[42px] !w-[42px] sm:!h-[48px] sm:!w-[48px]" />
                    <div className="leading-tight">
                      <p className="text-[15px] sm:text-[16px] font-bold text-white">{activeDmThread.title}</p>
                      <p className="text-[12px] sm:text-[13px] text-[#8a8b91]">
                        {activeDmThread.typing_persona ? (
                          <span className="text-[#25f4ee]">Sedang mengetik...</span>
                        ) : activeDmThread.is_online ? (
                          <span className="text-emerald-400">Online</span>
                        ) : (
                          `@${activeDmThread.persona?.handle || activeDmThread.id.replace('thread_', '')}`
                        )}
                      </p>
                    </div>
                    </button>
                  </div>
                  <StreakBadge count={activeDmThread.streak_count} />
                </header>

                <div className="flex-1 min-h-0 overflow-y-auto scroll-safe px-5 py-5 space-y-3">
                  {dmMessages.length > 0 && (
                    <p className="py-2 text-center text-[12px] text-[#8a8b91]">
                      {formatClock(dmMessages[0].created_at)}
                    </p>
                  )}
                  {dmMessages.map((m) => {
                    const isUser = m.sender_type === 'user';
                    return (
                      <div key={m.id} className={`flex items-end gap-2.5 ${isUser ? 'justify-end' : 'justify-start'}`}>
                        {!isUser && (
                          <Avatar
                            initials={m.persona?.initials || activeDmThread.initials}
                            gradient={m.persona?.avatar_gradient || activeDmThread.avatar_gradient}
                            size="xs"
                            className="!h-[32px] !w-[32px] !text-[10px]"
                          />
                        )}
                        {m.media_type === 'sticker' ? (
                          <StickerBubble code={m.body} compact />
                        ) : m.media_type === 'audio' ? (
                          <div className={`max-w-[70%] rounded-2xl px-3.5 py-2.5 ${isUser ? 'bg-[#14a2f9] text-white' : 'bg-[#1f1f23] text-white'}`}>
                            <VoiceNoteBubble url={m.media_url} transcript={m.body} compact />
                          </div>
                        ) : (
                          <div
                            className={`max-w-[58%] rounded-2xl px-3.5 py-2 text-[14px] leading-snug ${
                              isUser ? 'bg-[#14a2f9] text-white' : 'bg-[#1f1f23] text-white'
                            }`}
                          >
                            {!isUser && activeDmThread.kind === 'group' && m.persona && (
                              <p className="mb-0.5 text-[11px] font-semibold text-white/60">{m.persona.display_name}</p>
                            )}
                            {m.media_url && m.media_type === 'image' && (
                              <img src={m.media_url} alt="" className="mb-1.5 max-h-[260px] max-w-full rounded-xl object-contain" />
                            )}
                            {m.media_url && m.media_type === 'video' && (
                              <video src={m.media_url} controls className="mb-1.5 max-h-[260px] max-w-full rounded-xl" />
                            )}
                            {m.media_url && m.media_type === 'document' && (
                              <DocumentAttachmentCard title={m.body} url={m.media_url} />
                            )}
                            {m.ref_post && (
                              <button
                                type="button"
                                onClick={() => onOpenInternalPost?.(m.ref_post!.id, (m.ref_post!.app as 'tiktoxin' | 'miragram') || 'tiktoxin', false)}
                                className="mb-1.5 w-full rounded-xl border border-white/15 bg-black/30 p-2 text-left text-xs hover:bg-black/45"
                              >
                                <p className="text-[10px] font-bold uppercase text-[#25f4ee]">Buka di {m.ref_post.app === 'miragram' ? 'Miragram' : 'TikToxin'} →</p>
                                <p className="mt-0.5 line-clamp-2 font-medium">{m.ref_post.title || m.ref_post.caption}</p>
                              </button>
                            )}
                            <RichMessageBody
                              text={m.body}
                              postsIndex={allPostsIndex || posts}
                              onOpenInternalPost={onOpenInternalPost}
                              compact
                            />
                          </div>
                        )}
                        {isUser && (
                          <Avatar
                            initials={state.user_profile.avatar_initials}
                            gradient={state.user_profile.avatar_color}
                            size="xs"
                            className="!h-[32px] !w-[32px] !text-[10px]"
                          />
                        )}
                      </div>
                    );
                  })}
                  {activeDmThread.typing_persona && (
                    <div className="anim-slide-up flex items-end gap-2.5 justify-start pt-1">
                      <Avatar
                        initials={activeDmThread.typing_persona.initials}
                        gradient={activeDmThread.typing_persona.avatar_gradient}
                        size="xs"
                        className="!h-[32px] !w-[32px] !text-[10px]"
                      />
                      <div className="rounded-2xl bg-[#1f1f23] px-4 py-3 text-zinc-300">
                        <span className="inline-flex items-center gap-1">
                          <span className="typing-dot" />
                          <span className="typing-dot" />
                          <span className="typing-dot" />
                        </span>
                      </div>
                    </div>
                  )}
                </div>

                {/* Quick TikTok streak/reaction bar */}
                <div className="flex items-center gap-1.5 px-4 pb-1.5 overflow-x-auto no-scrollbar">
                  {['🔥', '😂', '😭', '❤️', '🙏', '👀'].map((em) => (
                    <button
                      key={em}
                      type="button"
                      onClick={async () => {
                        await api(`/api/chats/${activeDmThread.id}/messages`, {
                          method: 'POST',
                          body: JSON.stringify({ body: em }),
                        });
                        const res = await api<{ messages: ChatMessage[] }>(`/api/chats/${activeDmThread.id}/messages`);
                        setDmMessages(res.messages);
                        onRefreshChats();
                      }}
                      className="rounded-full bg-white/[0.06] px-2.5 py-0.5 text-xs hover:bg-white/[0.14]"
                      title={`Kirim cepat ${em}`}
                    >
                      {em}
                    </button>
                  ))}
                </div>
                {/* TikTok Messages composer bar with Voice Note (id-ID), Emoji & Animated Sticker picker */}
                <form onSubmit={sendTikTokDm} className="relative px-4 pb-3 pt-1">
                  {dmRecording ? (
                    <VoiceRecorderBar
                      accent="pink"
                      onCancel={() => setDmRecording(false)}
                      onSend={sendTikTokVoice}
                    />
                  ) : (
                    <>
                      {dmPickerOpen && (
                        <div className="absolute right-4 bottom-12 z-40">
                          <MediaPicker
                            platform="tiktoxin"
                            onEmoji={(em) => setDmDraft((d) => d + em)}
                            onSticker={sendTikTokSticker}
                          />
                        </div>
                      )}
                      <div className="flex h-[42px] items-center gap-2 rounded-full bg-[#1f1f1f] px-4">
                        <input
                          value={dmDraft}
                          onChange={(e) => setDmDraft(e.target.value)}
                          placeholder="Send a message..."
                          className="flex-1 bg-transparent text-[14px] text-white placeholder-white/45 outline-none"
                        />
                        <input
                          ref={dmFileRef}
                          type="file"
                          accept="image/*,video/*"
                          className="hidden"
                          onChange={(e) => sendTikTokDmMedia(e.target.files?.[0])}
                        />
                        <button
                          type="button"
                          onClick={() => setDmRecording(true)}
                          className="text-white/75 hover:text-[#fe2c55]"
                          title="Rekam pesan suara (transkrip otomatis id-ID)"
                        >
                          <Mic className="h-[19px] w-[19px]" />
                        </button>
                        <button
                          type="button"
                          onClick={() => dmFileRef.current?.click()}
                          className="text-white/75 hover:text-white"
                          title="Send photo or video"
                        >
                          <ImageIcon className="h-[20px] w-[20px]" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDmPickerOpen((v) => !v)}
                          className={`hover:text-white ${dmPickerOpen ? 'text-[#fe2c55]' : 'text-white/75'}`}
                          title="Emoji & Animated Stickers"
                        >
                          <Smile className="h-[20px] w-[20px]" />
                        </button>
                      </div>
                    </>
                  )}
                </form>
              </>
            ) : null}
          </div>
          )}
        </main>
      )}

      {/* Activity */}
      {section === 'activity' && (
        <main className="flex-1 min-h-0 min-w-0 overflow-y-auto scroll-safe px-4 sm:px-8 py-6 pb-24 md:pb-10">
          <div className="mx-auto max-w-2xl space-y-3">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-xl font-bold">Activity & Notifikasi</h2>
              {isMobile && (
                <button
                  type="button"
                  onClick={() => setSection('messages')}
                  className="rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-white"
                >
                  Pesan DM
                </button>
              )}
            </div>
            {notifications.map((n) => (
              <button
                key={n.id}
                type="button"
                onClick={() => {
                  if (n.target_type === 'post' && n.target_id && onOpenInternalPost) {
                    onOpenInternalPost(n.target_id, n.app === 'miragram' ? 'miragram' : 'tiktoxin', true);
                  } else if (n.app === 'chatarsis') {
                    onSwitchApp('chatarsis');
                  } else {
                    setSection('messages');
                    setMobileDmRoom(true);
                  }
                }}
                className={`flex w-full items-center justify-between rounded-2xl px-4 py-3 text-left transition hover:bg-white/[0.08] ${!n.read ? 'bg-white/[0.07] ring-1 ring-[#fe2c55]/35' : 'bg-white/[0.04]'}`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Avatar initials={n.persona?.initials || 'DM'} gradient={n.persona?.avatar_gradient} size="sm" />
                  <div className="min-w-0">
                    <p className="text-[13px] text-white/95">{n.preview}</p>
                    <p className="text-[11px] text-[#8a8b91]">{n.app} · {timeAgo(n.created_at)}</p>
                  </div>
                </div>
                <span className="ml-2 shrink-0 text-[11px] font-bold text-[#fe2c55]">
                  {n.target_type === 'post' ? 'Lihat →' : 'Buka'}
                </span>
              </button>
            ))}
          </div>
        </main>
      )}

      {/* Profile (exact 2026 TikTok Web: 172px avatar, Edit profile/Settings/Share buttons, 4 tabs: Videos/Reposts/Favorites/Liked) */}
      {section === 'profile' && (
        <main className="flex-1 min-h-0 min-w-0 overflow-y-auto scroll-safe px-4 sm:px-10 py-6 sm:py-9 pb-24 md:pb-10">
          <div className="mx-auto max-w-6xl space-y-7">
            <div className="flex items-start gap-7">
              <Avatar
                initials={state.user_profile.avatar_initials}
                gradient={state.user_profile.avatar_color}
                size="xl"
                className="!h-[164px] !w-[164px] !text-5xl"
              />
              <div className="space-y-3 pt-2">
                <div className="flex items-baseline gap-3">
                  <h2 className="text-[28px] font-bold leading-none">{state.user_profile.display_name}</h2>
                  <span className="text-[16px] text-white/60">{state.user_profile.handle}</span>
                </div>
                <div className="flex gap-5 text-[15px]">
                  <span><strong>{state.user_profile.following}</strong> <span className="text-white/60">Following</span></span>
                  <span><strong>{state.user_profile.followers}</strong> <span className="text-white/60">Followers</span></span>
                  <span><strong>{posts.filter((p) => p.author_type === 'user').reduce((s, p) => s + p.likes_count, 0)}</strong> <span className="text-white/60">Likes</span></span>
                </div>
                <div className="flex items-center gap-2.5 pt-1">
                  <button
                    onClick={onOpenProfileEdit}
                    className="anim-btn-press h-[40px] rounded-xl bg-white/[0.1] px-5 text-[14px] font-semibold hover:bg-white/[0.16]"
                  >
                    Edit profile
                  </button>
                  <button
                    onClick={() => onOpenUpload('tiktoxin')}
                    className="h-[40px] rounded-xl bg-white/[0.1] px-5 text-[14px] font-semibold hover:bg-white/[0.16]"
                  >
                    Upload video
                  </button>
                  <button
                    onClick={() => onOpenCommand('settings')}
                    className="flex h-[40px] w-[40px] items-center justify-center rounded-full bg-white/[0.1] hover:bg-white/[0.16]"
                    title="Settings"
                  >
                    <SlidersHorizontal className="h-4 w-4" />
                  </button>
                </div>
                <p className="max-w-lg text-[14px] text-white/80">{state.user_profile.bio}</p>
              </div>
            </div>

            <div className="flex gap-9 border-b border-white/[0.12] text-[15px] font-bold">
              {[
                { id: 'posts', label: `Videos (${posts.filter((p) => p.author_type === 'user').length})` },
                { id: 'reposted', label: `Reposts (${posts.filter((p) => p.user_reposted === 1).length})` },
                { id: 'saved', label: `Favorites (${posts.filter((p) => p.saved === 1).length})` },
                { id: 'liked', label: `Liked (${posts.filter((p) => p.user_liked === 1).length})` },
              ].map((t) => (
                <button
                  key={t.id}
                  onClick={() => setProfileTab(t.id as any)}
                  className={`border-b-2 pb-2.5 transition ${
                    profileTab === t.id ? 'border-white text-white' : 'border-transparent text-white/50 hover:text-white/80'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {profilePosts.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-24 text-center space-y-3">
                <div className="flex h-[72px] w-[72px] items-center justify-center rounded-full bg-white/[0.08] text-white/70">
                  <PlusSquare className="h-8 w-8" />
                </div>
                <p className="text-[18px] font-bold">Upload your first video</p>
                <p className="text-[13px] text-white/50">Your videos will appear here</p>
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-4 md:grid-cols-4 lg:grid-cols-6">
                {profilePosts.map((p) => (
                  <button
                    key={p.id}
                    onClick={() => {
                      const idx = posts.findIndex((x) => x.id === p.id);
                      if (idx >= 0) {
                        pendingScrollIdxRef.current = idx;
                        setActiveIndex(idx);
                      }
                      setSection('foryou');
                    }}
                    className="relative aspect-[3/4] overflow-hidden rounded-2xl bg-[#161618]"
                  >
                    {(() => {
                      const em = parseSocialEmbed(p.media_urls[0]);
                      if (em) return <EmbedPlayer embed={em} compact />;
                      return p.media_type === 'video' && p.media_urls[0] ? (
                        <video src={`${p.media_urls[0]}#t=0.4`} preload="metadata" muted playsInline className="h-full w-full object-cover" />
                      ) : p.media_type === 'image' && p.media_urls[0] ? (
                        <img src={p.media_urls[0]} alt="" className="h-full w-full object-cover" />
                      ) : (
                        <div className={`flex h-full items-center justify-center bg-gradient-to-br p-3 text-center ${p.bg_gradient}`}>
                          <p className="line-clamp-4 text-xs font-bold text-white">{p.title || p.caption}</p>
                        </div>
                      );
                    })()}
                    <span className="absolute bottom-2 left-2 inline-flex items-center gap-1 text-[11px] font-bold text-white drop-shadow">
                      <Play className="h-3 w-3 fill-white" /> {p.views_count}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </main>
      )}

      <audio ref={bgAudioRef} loop />

      {activeStoryId && (
        <StoryViewerModal
          stories={[...stories].sort((a, b) => Number(Boolean(a.seen_by_user)) - Number(Boolean(b.seen_by_user)))}
          initialStoryId={activeStoryId}
          userProfile={state.user_profile}
          onClose={() => setActiveStoryId(null)}
          onSeen={async (sid) => {
            await api(`/api/stories/${sid}/seen`, { method: 'POST' }).catch(() => {});
            onRefreshStories();
          }}
          onLike={async (sid) => {
            await api(`/api/stories/${sid}/like`, { method: 'POST' }).catch(() => {});
            onRefreshStories();
          }}
          onRepost={async (sid) => {
            const st = stories.find((x) => x.id === sid);
            if (onOpenRepost) {
              setActiveStoryId(null);
              onOpenRepost({ type: 'story', id: sid, app: 'tiktoxin', preview: st?.caption || st?.text || '' });
            } else {
              await api(`/api/stories/${sid}/repost`, { method: 'POST' }).catch(() => {});
              onRefreshStories();
            }
          }}
          onDelete={async (sid) => {
            await api(`/api/stories/${sid}`, { method: 'DELETE' });
            onRefreshStories();
          }}
          onReply={async (sid, body) => {
            const res = await api<{ thread_id: string }>(`/api/stories/${sid}/reply`, {
              method: 'POST',
              body: JSON.stringify({ body }),
            });
            setActiveStoryId(null);
            if (res.thread_id) setDmThreadId(res.thread_id);
            setSection('messages');
            onRefreshChats();
          }}
        />
      )}

      <StoryCreatorModal
        open={showStoryCreator}
        title="Buat Story TikToxin (Foto / Video / Lagu)"
        isDark={true}
        onClose={() => setShowStoryCreator(false)}
        onCreated={onRefreshStories}
      />

      {/* Mobile TikTok Bottom 5-Tab Bar */}
      {isMobile && !(section === 'messages' && mobileDmRoom) && (
        <nav className="fixed bottom-0 left-0 right-0 z-40 flex min-h-[56px] items-center justify-around border-t border-white/10 bg-black pt-1 pb-safe text-white/60">
          <button
            onClick={() => setSection('foryou')}
            className={`flex flex-col items-center gap-0.5 text-[10px] font-semibold ${section === 'foryou' || section === 'explore' ? 'text-white' : ''}`}
          >
            <Home className="h-5 w-5" />
            <span>Home</span>
          </button>
          <button
            onClick={() => setSection('friends')}
            className={`flex flex-col items-center gap-0.5 text-[10px] font-semibold ${section === 'friends' || section === 'following' ? 'text-white' : ''}`}
          >
            <Users className="h-5 w-5" />
            <span>Friends</span>
          </button>
          <button
            onClick={() => onOpenUpload('tiktoxin')}
            className="flex h-8 w-11 items-center justify-center rounded-lg bg-white text-black font-black shadow border-l-2 border-[#25f4ee] border-r-2 border-r-[#fe2c55]"
            aria-label="Upload"
          >
            <PlusSquare className="h-5 w-5" />
          </button>
          <button
            onClick={() => { setSection('messages'); setMobileDmRoom(false); }}
            className={`relative flex flex-col items-center gap-0.5 text-[10px] font-semibold ${section === 'messages' || section === 'activity' ? 'text-white' : ''}`}
          >
            <MessageSquare className="h-5 w-5" />
            <span>Inbox</span>
            {((state.counts.unread_by_app?.tiktoxin ?? 0) + ttUnread) > 0 && (
              <span className="absolute -top-1 right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#fe2c55] px-1 text-[9px] font-bold text-white">
                {(state.counts.unread_by_app?.tiktoxin ?? 0) + ttUnread}
              </span>
            )}
          </button>
          <button
            onClick={() => setSection('profile')}
            className={`flex flex-col items-center gap-0.5 text-[10px] font-semibold ${section === 'profile' ? 'text-white' : ''}`}
          >
            <Avatar initials={state.user_profile.avatar_initials} gradient={state.user_profile.avatar_color} size="xs" className="!h-5 !w-5 !text-[8px]" />
            <span>Profile</span>
          </button>
        </nav>
      )}
    </div>
  );
};

const TikTokCommentRow: React.FC<{
  comment: PostComment;
  showSpoiler: boolean;
  userHandle: string;
  userInitials: string;
  postsIndex?: Post[];
  onOpenInternalPost?: (postId: string, app?: 'tiktoxin' | 'miragram', openComments?: boolean) => void;
  onLike: () => void;
  onReply: () => void;
  onOpenPersonaProfile?: (personaId: string) => void;
  compact?: boolean;
}> = ({ comment, showSpoiler, userHandle, userInitials, postsIndex, onOpenInternalPost, onLike, onReply, onOpenPersonaProfile, compact }) => {
  const isPersona = comment.author_type === 'persona' && comment.persona;
  return (
    <div className="flex items-start gap-2.5">
      <button
        type="button"
        onClick={() => isPersona && onOpenPersonaProfile?.(comment.persona!.id)}
        className="shrink-0"
      >
        <Avatar
          initials={isPersona ? comment.persona!.initials : userInitials}
          gradient={isPersona ? comment.persona!.avatar_gradient : 'from-zinc-700 to-black'}
          size="xs"
          className={compact ? '!h-6 !w-6 !text-[9px]' : '!h-8 !w-8 !text-[10px]'}
        />
      </button>
      <div className="min-w-0 flex-1 space-y-0.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => isPersona && onOpenPersonaProfile?.(comment.persona!.id)}
            className={`text-[13px] font-semibold text-white/70 ${isPersona && onOpenPersonaProfile ? 'hover:underline' : ''}`}
          >
            {isPersona ? comment.persona!.display_name : userHandle}
          </button>
          <PersonaTag persona={comment.persona} psychTag={comment.psych_tag} showSpoiler={showSpoiler} />
        </div>
        <div className={`${compact ? 'text-[13px]' : 'text-[14px]'} text-[#f1f1f2]`}>
          <RichMessageBody
            text={comment.body}
            postsIndex={postsIndex}
            onOpenInternalPost={onOpenInternalPost}
            compact
          />
        </div>
        <div className="flex items-center gap-4 pt-0.5 text-[12px] text-[#8a8b91]">
          <span>{timeAgo(comment.created_at)}</span>
          <button onClick={onReply} className="font-semibold hover:text-white/80">
            Reply
          </button>
        </div>
      </div>
      <button onClick={onLike} className="flex shrink-0 flex-col items-center gap-0.5 pt-2 text-[#8a8b91] hover:text-[#fe2c55]">
        <Heart className={`h-4 w-4 ${comment.user_liked ? 'fill-[#fe2c55] text-[#fe2c55]' : ''}`} />
        <span className="text-[11px] tabular-nums">{comment.likes_count || ''}</span>
      </button>
    </div>
  );
};
