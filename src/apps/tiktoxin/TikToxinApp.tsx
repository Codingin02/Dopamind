import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Home, Compass, Users, UserCheck, Send, MessageSquare, PlusSquare,
  MoreHorizontal, Search, Heart, MessageCircle, Bookmark, Share2,
  Repeat2, Play, Pause, Volume2, VolumeX, ChevronUp, ChevronDown,
  PanelLeftClose, PanelLeftOpen, X, Trash2, Eye, Cpu, Camera,
  SlidersHorizontal, Image as ImageIcon, Mic, LayoutGrid, Music,
  ArrowLeft, UserPlus, Zap, Inbox, Pencil, QrCode, Menu, Lock,
  Flame, Sparkles, BookOpen, User, RefreshCw, Smile,
} from 'lucide-react';
import { api, formatClock, formatCount, timeAgo, uploadMediaFile } from '../../lib/api';
import { useIsMobile } from '../../lib/platform';
import type { AppKey, AppStateOverview, ChatMessage, ChatThread, NotificationItem, Persona, Post, Story } from '../../lib/types';
import { Avatar, StreakBadge } from '../../components/layout/Avatar';
import { MediaPicker, StickerBubble, ANIMATED_STICKERS, resolveAnimatedSticker } from '../../components/media/MediaPickers';
import { DocumentAttachmentCard, MusicAttachmentCard, RichMessageBody } from '../../components/media/RichMessageBody';
import { DopamindLogo } from '../../components/layout/DopamindLogo';
import { VoiceNoteBubble, VoiceRecorderBar, type VoiceNotePayload } from '../../components/media/VoiceRecorder';
import { StoryViewerModal } from '../../components/modals/StoryViewerModal';
import { StoryCreatorModal } from '../../components/modals/StoryCreatorModal';
import { groupStoriesByAuthor } from '../../lib/stories';
import type { StreakModalPayload } from '../../components/modals/StreakCelebrationModal';
import { parseSocialEmbed } from '../../lib/embed';
import { EmbedPlayer } from '../../components/media/EmbedPlayer';
import {
  TikTokCommentBubbleIcon,
  TikTokCommentSheet,
  TikTokFollowListPage,
  TikTokInboxIcon,
  TikTokLiveIcon,
  TikTokPlusPill,
  TikTokShareArrowIcon,
  TikTokShareSheet,
  TikTokSoundPage,
  type FollowListTab,
} from './TikToxinSheets';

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
  onOpenStreakModal?: (data: StreakModalPayload) => void;
  onOpenUpload: (app: 'tiktoxin' | 'miragram') => void;
  onSharePost: (post: Post) => void;
  onOpenRepost?: (t: { type: 'post' | 'story'; id: string; app: 'tiktoxin' | 'miragram' | 'chatarsis'; preview: string }) => void;
  onOpenPersonaProfile?: (personaId: string) => void;
  onOpenWrapped?: () => void;
  onToast?: (msg: string) => void;
  onSwitchApp: (app: AppKey) => void;
  onOpenCommand: (tab?: 'mcp' | 'telemetry' | 'personas' | 'settings') => void;
  onOpenProfileEdit: () => void;
  onReadAllNotifs: () => void;
}

type Section = 'foryou' | 'explore' | 'following' | 'friends' | 'messages' | 'activity' | 'profile';
type FeedTab = 'minidrama' | 'komunitas' | 'teman' | 'mengikuti' | 'saran';

function fmtVideoTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '00:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

const TikToxinMark: React.FC<{ collapsed?: boolean }> = ({ collapsed }) => (
  <DopamindLogo brand="tiktoxin" size="sm" label={collapsed ? undefined : 'TikToxin'} />
);

const TakoIcon: React.FC<{ active?: boolean; className?: string }> = ({ active, className = 'h-[26px] w-[26px]' }) => (
  <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
    <path
      d="M16 4c-5.8 0-10 4.2-10 10.2v8.2c0 1.4 1.6 2.1 2.7 1.2l2.1-1.7c.7-.6 1.7-.6 2.4 0l1.6 1.3c.7.6 1.7.6 2.4 0l1.6-1.3c.7-.6 1.7-.6 2.4 0l2.1 1.7c1.1.9 2.7.2 2.7-1.2v-8.2C26 8.2 21.8 4 16 4Z"
      fill={active ? '#25F4EE' : '#FFFFFF'}
    />
    <circle cx="12.5" cy="14" r="1.8" fill="#121212" />
    <circle cx="19.5" cy="14" r="1.8" fill="#121212" />
  </svg>
);

const MOBILE_SUBCATS = [
  { id: 'all', label: 'Semua' },
  { id: 'electrical_engineering', label: 'Teknik Elektro' },
  { id: 'psych', label: 'Psikologi' },
  { id: 'sports_athletics', label: 'Olahraga' },
  { id: 'swimming', label: 'Renang' },
  { id: 'finance_crypto', label: 'Kripto' },
  { id: 'stocks_trading', label: 'Saham' },
  { id: 'career_achievement', label: 'Karier' },
  { id: 'tech_ai', label: 'Teknologi' },
  { id: 'relationship', label: 'Relasi' },
  { id: 'daily_life', label: 'Keseharian' },
];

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
  onOpenStreakModal,
  onOpenUpload,
  onSharePost,
  onOpenRepost,
  onOpenPersonaProfile,
  onOpenWrapped,
  onToast,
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
  const pendingDmFileRef = useRef(false);

  const [section, setSection] = useState<Section>('foryou');
  const [feedTab, setFeedTab] = useState<FeedTab>('saran');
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
  const [embedPaused, setEmbedPaused] = useState(false);
  const [autoScroll, setAutoScroll] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [commentOpen, setCommentOpen] = useState(false);
  const [takoOpen, setTakoOpen] = useState(false);
  const [takoInput, setTakoInput] = useState('');
  const [takoLoading, setTakoLoading] = useState(false);
  const [sourceFilter, setSourceFilter] = useState<'all' | 'embed' | 'local'>('all');
  const [takoMessages, setTakoMessages] = useState<{ role: 'user' | 'tako'; text: string; postIds?: string[] }[]>([]);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [playerMenuOpen, setPlayerMenuOpen] = useState(false);
  const [captionExpanded, setCaptionExpanded] = useState(false);
  const [showOriginalCaption, setShowOriginalCaption] = useState(false);
  const [heartBursts, setHeartBursts] = useState<{ id: number; x: number; y: number; rot: number }[]>([]);
  const [curTime, setCurTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [profileTab, setProfileTab] = useState<'posts' | 'stickers' | 'private' | 'reposted' | 'saved' | 'liked'>('posts');
  const [savedSubTab, setSavedSubTab] = useState<'postingan' | 'koleksi' | 'suara' | 'efek'>('postingan');
  const [likesModalOpen, setLikesModalOpen] = useState(false);
  const [domainFilter, setDomainFilter] = useState('all');
  const [followedIds, setFollowedIds] = useState<string[]>(() => state.followed_personas || []);
  const [showAllAccounts, setShowAllAccounts] = useState(false);
  const [hiddenPostIds, setHiddenPostIds] = useState<string[]>([]);

  // New TikTok 2026 sub-pages & overlays
  const [soundPage, setSoundPage] = useState<{ title: string; url: string | null; author: string } | null>(null);
  const [followListTab, setFollowListTab] = useState<FollowListTab | null>(null);
  const [shareSheetPost, setShareSheetPost] = useState<Post | null>(null);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [mobileSearchQuery, setMobileSearchQuery] = useState('');
  const [inboxSearchOpen, setInboxSearchOpen] = useState(false);
  const [inboxQuery, setInboxQuery] = useState('');
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [liveHubSheetOpen, setLiveHubSheetOpen] = useState(false);
  const [streakBannerDismissed, setStreakBannerDismissed] = useState(false);
  const [onlineVisible, setOnlineVisible] = useState(true);
  const [userNote, setUserNote] = useState(() => {
    try { return localStorage.getItem('dm_tt_note') || 'Kopi atau teh?'; } catch { return 'Kopi atau teh?'; }
  });
  const [editingNote, setEditingNote] = useState(false);
  const [noteDraft, setNoteDraft] = useState('');

  // DM & Story state
  const [dmThreadId, setDmThreadId] = useState<string | null>(null);
  const [dmMessages, setDmMessages] = useState<ChatMessage[]>([]);
  const [dmDraft, setDmDraft] = useState('');
  const [dmPickerOpen, setDmPickerOpen] = useState(false);
  const [dmRecording, setDmRecording] = useState(false);
  const [activeStoryId, setActiveStoryId] = useState<string | null>(null);
  const [showStoryCreator, setShowStoryCreator] = useState(false);

  const dmFileRef = useRef<HTMLInputElement>(null);
  const dmListRef = useRef<HTMLDivElement>(null);
  const lastDmSnapRef = useRef<string>('');
  const videoRef = useRef<HTMLVideoElement>(null);
  const bgAudioRef = useRef<HTMLAudioElement>(null);
  const burstIdRef = useRef(0);

  useEffect(() => {
    if (Array.isArray(state.followed_personas)) {
      setFollowedIds(state.followed_personas);
    }
  }, [state.followed_personas]);

  const followedSet = useMemo(() => new Set(followedIds), [followedIds]);

  const toggleFollowPersona = useCallback(async (personaId?: string | null) => {
    if (!personaId) return;
    setFollowedIds((prev) =>
      prev.includes(personaId) ? prev.filter((id) => id !== personaId) : [...prev, personaId]
    );
    try {
      const res = await api<{ followed_personas?: string[]; is_following?: boolean }>(
        `/api/personas/${encodeURIComponent(personaId)}/follow`,
        { method: 'POST' }
      );
      if (Array.isArray(res.followed_personas)) {
        setFollowedIds(res.followed_personas);
      }
      onToast?.(res.is_following ? 'Berhasil mengikuti' : 'Berhenti mengikuti');
    } catch {
      onToast?.('Gagal memperbarui status mengikuti');
    }
  }, [onToast]);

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
    if (pendingDmFileRef.current) {
      pendingDmFileRef.current = false;
      window.setTimeout(() => dmFileRef.current?.click(), 180);
    }
  }, [section, activeDmThread?.id, activeDmThread?.last_message?.id, isMobile, mobileDmRoom]);

  useEffect(() => {
    const el = dmListRef.current;
    if (!el || section !== 'messages' || !activeDmThread?.id) return;
    if (isMobile && !mobileDmRoom) return;
    const snapKey = `${activeDmThread.id}:${isMobile ? mobileDmRoom : 'desktop'}`;
    if (lastDmSnapRef.current !== snapKey) {
      lastDmSnapRef.current = snapKey;
      el.scrollTop = el.scrollHeight;
      requestAnimationFrame(() => requestAnimationFrame(() => { el.scrollTop = el.scrollHeight; }));
    } else if (dmMessages.length > 0) {
      el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
    }
  }, [dmMessages.length, section, activeDmThread?.id, isMobile, mobileDmRoom]);

  async function startDmWithPersona(personaId: string, openCamera = false) {
    try {
      const existing = threads.find((t) => t.kind === 'direct' && t.persona_id === personaId);
      let tid = existing?.id;
      if (!tid) {
        const res = await api<{ thread_id: string }>('/api/chats/direct', {
          method: 'POST',
          body: JSON.stringify({ persona_id: personaId, app: 'tiktoxin' }),
        });
        tid = res.thread_id;
        onRefreshChats();
      }
      setFollowListTab(null);
      setSoundPage(null);
      setMobileSearchOpen(false);
      setDmThreadId(tid);
      setSection('messages');
      if (isMobile) {
        if (openCamera) pendingDmFileRef.current = true;
        setMobileDmRoom(true);
      }
    } catch {
      onToast?.('Gagal membuka obrolan DM');
    }
  }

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

  // Decide which view is showing on mobile vs desktop
  const isMobileKomunitas = isMobile && (section === 'explore' || (['foryou', 'following', 'friends'].includes(section) && feedTab === 'komunitas'));
  const isMobileTeman = isMobile && !isMobileKomunitas && ['foryou', 'following', 'friends'].includes(section) && feedTab === 'teman';
  const isFeedStage = !isMobileKomunitas && (section === 'foryou' || section === 'following' || section === 'friends');

  const filteredPosts = useMemo(() => {
    let list = posts.filter((p) => !hiddenPostIds.includes(p.id));
    if (isMobile) {
      if (isMobileKomunitas) {
        if (domainFilter === 'psych') {
          list = list.filter((p) =>
            ['life_meaning', 'emotion_vent', 'relationship', 'family_social', 'learning_growth'].includes(p.domain) ||
            /psiko|ego|emosi|refleksi|stoik|mind/i.test(`${p.title} ${p.caption}`)
          );
        } else if (domainFilter !== 'all') {
          list = list.filter((p) => p.domain === domainFilter);
        }
      } else if (feedTab === 'mengikuti') {
        const byFollowed = list.filter((p) => p.author_persona_id && followedSet.has(p.author_persona_id));
        if (byFollowed.length > 0) list = byFollowed;
      } else if (feedTab === 'minidrama') {
        const storyLike = list.filter((p) =>
          p.media_type === 'video' || p.caption.length > 80 || /drama|cerita|refleksi|hidup|belajar/i.test(`${p.title} ${p.caption}`)
        );
        if (storyLike.length > 0) list = storyLike;
      } else if (feedTab === 'teman') {
        const friendPosts = list.filter((p) => p.author_type === 'persona' || p.author_type === 'user');
        if (friendPosts.length > 0) list = friendPosts;
      }
    } else {
      if (section === 'following' || section === 'friends') {
        list = list.filter((p) => p.author_type === 'persona' || p.author_type === 'user');
      }
      if (domainFilter !== 'all') {
        list = list.filter((p) => p.domain === domainFilter);
      }
      if (section === 'explore' && sourceFilter !== 'all') {
        list = list.filter((p) => {
          const isEm = Boolean(parseSocialEmbed(p.media_urls[0]));
          return sourceFilter === 'embed' ? isEm : !isEm;
        });
      }
    }
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter(
        (p) =>
          p.title.toLowerCase().includes(q) ||
          p.caption.toLowerCase().includes(q) ||
          p.hashtags.some((h) => h.toLowerCase().includes(q)) ||
          p.domain_label.toLowerCase().includes(q) ||
          (p.author_persona?.display_name || '').toLowerCase().includes(q)
      );
    }
    return list;
  }, [posts, hiddenPostIds, isMobile, isMobileKomunitas, feedTab, followedSet, section, domainFilter, search, sourceFilter]);

  const currentPost = filteredPosts[Math.min(activeIndex, Math.max(0, filteredPosts.length - 1))] || null;

  useEffect(() => {
    if (activeIndex >= filteredPosts.length && filteredPosts.length > 0) setActiveIndex(0);
  }, [filteredPosts.length, activeIndex]);

  useEffect(() => {
    setCurTime(0);
    setDuration(0);
    setPaused(false);
    setEmbedPaused(false);
    setCaptionExpanded(false);
    setShowOriginalCaption(false);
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

  // Play real local soundtrack attached to TikToxin post
  useEffect(() => {
    const a = bgAudioRef.current;
    if (!a) return;
    if (!isFeedStage || !currentPost?.music_url || activeStoryId || soundPage) {
      a.pause();
      return;
    }
    if (a.getAttribute('data-src') !== currentPost.music_url) {
      a.src = currentPost.music_url;
      a.setAttribute('data-src', currentPost.music_url);
    }
    a.volume = 0.35;
    a.muted = muted;
    if (paused || embedPaused) a.pause();
    else a.play().catch(() => {});
  }, [isFeedStage, currentPost?.id, currentPost?.music_url, muted, paused, embedPaused, activeStoryId, soundPage]);

  const scrollToSlide = useCallback((targetIdx: number, behavior: ScrollBehavior = 'smooth') => {
    const maxIdx = Math.max(0, filteredPosts.length - 1);
    const clamped = Math.max(0, Math.min(maxIdx, targetIdx));
    setActiveIndex(clamped);
    const el = slideRefs.current[clamped];
    if (el) {
      el.scrollIntoView({ behavior, block: 'start' });
    } else {
      pendingScrollIdxRef.current = clamped;
    }
  }, [filteredPosts.length]);

  useEffect(() => {
    if (!isFeedStage || !feedScrollRef.current) return;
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
  }, [isFeedStage, filteredPosts.length]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (!isFeedStage) return;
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
  }, [isFeedStage, filteredPosts.length, activeIndex, scrollToSlide]);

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

  function spawnHeartBurst(pos?: { x: number; y: number }) {
    const id = ++burstIdRef.current;
    const x = pos?.x ?? (typeof window !== 'undefined' ? window.innerWidth / 2 : 195);
    const y = pos?.y ?? (typeof window !== 'undefined' ? window.innerHeight * 0.44 : 360);
    const rot = Math.round(Math.random() * 32 - 16);
    setHeartBursts((prev) => [...prev.slice(-4), { id, x, y, rot }]);
    window.setTimeout(() => {
      setHeartBursts((prev) => prev.filter((h) => h.id !== id));
    }, 820);
  }

  async function interact(post: Post, action: 'like' | 'save' | 'repost', pos?: { x: number; y: number }) {
    await api(`/api/posts/${post.id}/interact`, {
      method: 'POST',
      body: JSON.stringify({ action }),
    });
    if (action === 'like' && !post.user_liked) {
      spawnHeartBurst(pos);
    }
    onRefreshPosts();
  }

  async function deletePost(postId: string) {
    if (!window.confirm('Hapus unggahan ini dari TikToxin?')) return;
    await api(`/api/posts/${postId}`, { method: 'DELETE' });
    onRefreshPosts();
  }

  async function addPostToStory(post: Post) {
    try {
      const hasMedia = post.media_urls[0] && !parseSocialEmbed(post.media_urls[0]);
      await api('/api/stories', {
        method: 'POST',
        body: JSON.stringify({
          app: 'tiktoxin',
          media_type: hasMedia ? (post.media_type === 'video' ? 'video' : 'image') : 'text',
          media_url: hasMedia ? post.media_urls[0] : null,
          text: post.title || post.caption.slice(0, 140),
          caption: (post.title || post.caption).slice(0, 160),
          music_title: post.music_title || 'Suara asli',
          music_url: post.music_url || null,
          bg_gradient: post.bg_gradient || 'from-zinc-900 via-neutral-950 to-black',
        }),
      });
      onRefreshStories();
      onToast?.('Ditambahkan ke Story TikToxin');
    } catch {
      onToast?.('Gagal menambahkan ke Story');
    }
  }

  function handleSelectTopTab(tab: FeedTab) {
    setFeedTab(tab);
    setCommentOpen(false);
    setDomainFilter('all');
    if (tab === 'komunitas') setSection('explore');
    else if (tab === 'teman') setSection('friends');
    else if (tab === 'mengikuti') setSection('following');
    else setSection('foryou');
  }

  function handleRefreshFeed() {
    setSection('foryou');
    setFeedTab('saran');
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
    setFeedTab('saran');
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

  // Layered Android back stack (topmost layer closes first!)
  useEffect(() => {
    if (!registerBackHandler) return;
    registerBackHandler(() => {
      if (likesModalOpen) { setLikesModalOpen(false); return true; }
      if (profileMenuOpen) { setProfileMenuOpen(false); return true; }
      if (liveHubSheetOpen) { setLiveHubSheetOpen(false); return true; }
      if (mobileSearchOpen) { setMobileSearchOpen(false); return true; }
      if (shareSheetPost) { setShareSheetPost(null); return true; }
      if (soundPage) { setSoundPage(null); return true; }
      if (followListTab) { setFollowListTab(null); return true; }
      if (dmPickerOpen) { setDmPickerOpen(false); return true; }
      if (playerMenuOpen) { setPlayerMenuOpen(false); return true; }
      if (moreMenuOpen) { setMoreMenuOpen(false); return true; }
      if (activeStoryId) { setActiveStoryId(null); return true; }
      if (showStoryCreator) { setShowStoryCreator(false); return true; }
      if (commentOpen) { setCommentOpen(false); return true; }
      if (takoOpen) { setTakoOpen(false); return true; }
      if (mobileDmRoom) { setMobileDmRoom(false); return true; }
      if (section !== 'foryou' || feedTab !== 'saran') {
        setSection('foryou');
        setFeedTab('saran');
        return true;
      }
      return false;
    });
    return () => registerBackHandler(null);
  }, [
    registerBackHandler, likesModalOpen, profileMenuOpen, liveHubSheetOpen, mobileSearchOpen, shareSheetPost,
    soundPage, followListTab, dmPickerOpen, playerMenuOpen, moreMenuOpen, activeStoryId,
    showStoryCreator, commentOpen, takoOpen, mobileDmRoom, section, feedTab,
  ]);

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

  const savedStickerCodes = useMemo(() => {
    try {
      const raw = localStorage.getItem('dm_saved_stickers');
      const arr: string[] = raw ? JSON.parse(raw) : [];
      if (arr.length > 0) return arr;
    } catch {}
    return ANIMATED_STICKERS.slice(0, 12).map((s) => `stk:${s.id}`);
  }, [profileTab]);

  const savedSoundTitles = useMemo(() => {
    try {
      const raw = localStorage.getItem('dm_saved_sounds');
      const arr: string[] = raw ? JSON.parse(raw) : [];
      return arr;
    } catch {
      return [];
    }
  }, [profileTab]);

  const myOwnStories = useMemo(
    () => stories.filter((s) => s.author_type === 'user'),
    [stories]
  );

  const profilePosts = posts.filter((p) =>
    profileTab === 'posts'
      ? p.author_type === 'user'
      : profileTab === 'private' || profileTab === 'stickers'
        ? false
        : profileTab === 'reposted'
          ? p.user_reposted === 1
          : profileTab === 'liked'
            ? p.user_liked === 1
            : p.saved === 1
  );

  const ttUnread = notifications.filter((n) => n.app === 'tiktoxin' && !n.read).length;
  const totalInboxBadge = (state.counts.unread_by_app?.tiktoxin ?? 0) + ttUnread;
  const pct = duration > 0 ? (curTime / duration) * 100 : 0;
  const isCollapsed = collapsed || autoCompact || section === 'messages';
  const storyGroups = useMemo(() => groupStoriesByAuthor(stories), [stories]);
  const mobileShrunk = isMobile && commentOpen && Boolean(currentPost);
  const totalLikesReceived = useMemo(
    () => posts.filter((p) => p.author_type === 'user').reduce((s, p) => s + p.likes_count, 0),
    [posts]
  );

  const filteredInboxThreads = useMemo(() => {
    if (!inboxQuery.trim()) return threads;
    const q = inboxQuery.toLowerCase();
    return threads.filter((t) =>
      t.title.toLowerCase().includes(q) || (t.last_message?.body || '').toLowerCase().includes(q)
    );
  }, [threads, inboxQuery]);

  const searchResultsPosts = useMemo(() => {
    const q = mobileSearchQuery.trim().toLowerCase();
    if (!q) return posts.slice(0, 8);
    return posts.filter((p) =>
      `${p.title} ${p.caption} ${p.domain_label} ${p.hashtags.join(' ')} ${p.author_persona?.display_name || ''}`.toLowerCase().includes(q)
    );
  }, [posts, mobileSearchQuery]);

  const searchResultsPersonas = useMemo(() => {
    const q = mobileSearchQuery.trim().toLowerCase();
    if (!q) return personas.slice(0, 5);
    return personas.filter((p) => `${p.display_name} ${p.handle} ${p.archetype}`.toLowerCase().includes(q)).slice(0, 6);
  }, [personas, mobileSearchQuery]);

  // Shared Mobile Floating Top Bar (`LIVE | Mini Drama | Komunitas | Teman | Mengikuti | Saran | 🔍`)
  const mobileTopBar = (solid = false) => (
    <header
      className={`${solid ? 'relative bg-black pt-safe border-b border-white/[0.06]' : 'absolute inset-x-0 top-0 z-30 bg-gradient-to-b from-black/75 via-black/30 to-transparent pt-safe'}`}
    >
      <div className="flex h-[48px] items-center gap-1 px-1.5">
        <button
          type="button"
          onClick={() => setLiveHubSheetOpen(true)}
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-white active:scale-90 drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]"
          title="LIVE & menu cepat Dopamind"
          aria-label="LIVE dan menu cepat"
        >
          <TikTokLiveIcon className="h-[21px] w-[21px]" />
        </button>

        <div className="flex min-w-0 flex-1 items-center justify-between gap-1.5 overflow-x-auto no-scrollbar px-0.5">
          {([
            { id: 'minidrama', label: 'Drama' },
            { id: 'komunitas', label: 'Komunitas' },
            { id: 'teman', label: 'Teman' },
            { id: 'mengikuti', label: 'Mengikuti' },
            { id: 'saran', label: 'Saran' },
          ] as const).map((t) => {
            const active = isMobileKomunitas ? t.id === 'komunitas' : feedTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => handleSelectTopTab(t.id)}
                className="relative flex shrink-0 flex-col items-center py-1 text-[13px] leading-none drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]"
              >
                <span className={active ? 'font-bold text-white' : 'font-semibold text-white/68'}>
                  {t.label}
                </span>
                <span className={`mt-1.5 h-[2.5px] w-[22px] rounded-full transition ${active ? 'bg-white' : 'bg-transparent'}`} />
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => {
            setMobileSearchQuery('');
            setMobileSearchOpen(true);
          }}
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-white active:scale-90 drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]"
          aria-label="Cari di TikToxin"
        >
          <Search className="h-[19px] w-[19px] stroke-[2.2]" />
        </button>
      </div>
    </header>
  );

  return (
    <div className="flex h-full w-full min-h-0 overflow-hidden bg-black text-white">
      {/* Left Sidebar — Desktop only */}
      {!isMobile && (
        <aside
          className={`relative flex shrink-0 flex-col bg-black transition-[width] duration-200 ${
            isCollapsed ? 'w-[72px] border-r border-white/[0.12] px-2' : 'w-[240px] px-4'
          } pt-5 pb-3`}
        >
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
                    active ? 'bg-white/[0.08] text-[#fe2c55]' : 'text-white/92 hover:bg-white/[0.06]'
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
                      <Avatar initials={p.initials} gradient={p.avatar_gradient} size="xs" verified={Boolean(p.verified)} className="!h-7 !w-7 !text-[10px]" />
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

              <div className="mt-2 px-2 text-[11px] leading-relaxed text-white/40">
                <p>Company · Program · Terms</p>
                <p>© 2026 TikToxin</p>
              </div>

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

      {/* Main Content — Vertical Snap-Scroll Feed (`Beranda` / `Teman` / `Mengikuti` / `Mini Drama`) */}
      {isFeedStage && (
        <main
          className={`relative flex min-h-0 min-w-0 flex-1 overflow-hidden ${
            isMobile
              ? `flex-col p-0 gap-0 ${mobileShrunk ? 'pb-0' : 'pb-[calc(54px+var(--dm-safe-bottom))]'}`
              : 'flex-row p-3 lg:p-4 gap-3 lg:gap-4'
          }`}
        >
          {filteredPosts.length > 0 ? (
            <div
              className={`relative flex min-h-0 min-w-0 overflow-hidden transition-[height] duration-300 ease-out ${
                mobileShrunk ? 'h-[37%] w-full shrink-0' : 'h-full flex-1'
              }`}
            >
              {/* Mobile Top Tabs (hidden when video shrinks above Comment Sheet) */}
              {isMobile && !mobileShrunk && mobileTopBar(false)}

              {/* Shrunk-mode top-right Search & tap-to-close bar (exact f_019) */}
              {mobileShrunk && (
                <div className="pointer-events-none absolute inset-x-0 top-0 z-30 flex items-center justify-between px-3 pt-safe">
                  <button
                    type="button"
                    onClick={() => setCommentOpen(false)}
                    className="pointer-events-auto mt-2 flex h-8 w-8 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur"
                    aria-label="Kembali ke layar penuh"
                  >
                    <ChevronDown className="h-5 w-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileSearchQuery('');
                      setMobileSearchOpen(true);
                    }}
                    className="pointer-events-auto mt-2 flex h-8 w-8 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur"
                    aria-label="Cari"
                  >
                    <Search className="h-4 w-4" />
                  </button>
                </div>
              )}

              {/* Teman floating top pills (`Story ▾` & `1/N` counter matching f_065) */}
              {isMobileTeman && !mobileShrunk && (
                <div
                  className="pointer-events-none absolute inset-x-0 z-25 flex items-center justify-between px-3"
                  style={{ top: 'calc(var(--dm-safe-top) + 54px)' }}
                >
                  <div className="w-10" />
                  <button
                    type="button"
                    onClick={() => {
                      if (stories[0]) setActiveStoryId(stories[0].id);
                      else setShowStoryCreator(true);
                    }}
                    className="pointer-events-auto inline-flex items-center gap-1 rounded-full border border-white/20 bg-black/50 px-3.5 py-1 text-[12px] font-bold text-white backdrop-blur"
                  >
                    <span>Story</span>
                    <ChevronDown className="h-3.5 w-3.5" />
                  </button>
                  <span className="rounded-full bg-black/50 px-2.5 py-0.5 text-[11px] font-bold tabular-nums text-white/90 backdrop-blur">
                    {activeIndex + 1}/{filteredPosts.length}
                  </span>
                </div>
              )}

              {/* Vertical snap-scroll feed */}
              <div
                ref={feedScrollRef}
                className={`h-full w-full flex-1 min-w-0 overflow-x-hidden snap-y snap-mandatory no-scrollbar scroll-safe ${
                  mobileShrunk ? 'overflow-hidden' : 'overflow-y-auto'
                } ${isMobile ? 'rounded-none' : 'rounded-2xl'}`}
                style={{ touchAction: mobileShrunk ? 'none' : 'pan-y' }}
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
                  const authorId = post.author_type === 'persona' ? post.author_persona_id : null;
                  const authorFollowed = authorId ? followedSet.has(authorId) : false;
                  const authorName =
                    post.author_type === 'persona'
                      ? post.author_persona?.display_name || post.author_persona?.handle || 'Kreator'
                      : state.user_profile.display_name;
                  const authorInitials =
                    post.author_type === 'persona'
                      ? post.author_persona?.initials || 'AG'
                      : state.user_profile.avatar_initials;
                  const authorGradient =
                    post.author_type === 'persona'
                      ? post.author_persona?.avatar_gradient
                      : state.user_profile.avatar_color;
                  const isDiscPaused = paused || embedPaused || !isActive || mobileShrunk;

                  return (
                    <section
                      key={post.id}
                      ref={(el) => { slideRefs.current[slideIdx] = el; }}
                      data-slide-idx={slideIdx}
                      onDoubleClick={(e) => interact(post, 'like', { x: e.clientX, y: e.clientY })}
                      style={{ touchAction: mobileShrunk ? 'none' : 'pan-y' }}
                      className="relative flex h-full w-full shrink-0 snap-start snap-always flex-col overflow-hidden bg-black"
                    >
                      {/* Ambient backdrop */}
                      <div className="pointer-events-none absolute inset-0 overflow-hidden">
                        {post.media_type === 'image' && post.media_urls[0] ? (
                          <img src={post.media_urls[0]} alt="" className="h-full w-full scale-110 object-cover opacity-35 blur-3xl" />
                        ) : (
                          <div className={`h-full w-full bg-gradient-to-br opacity-40 ${post.bg_gradient || 'from-stone-900 via-zinc-950 to-black'}`} />
                        )}
                        <div className="absolute inset-0 bg-black/35" />
                      </div>

                      {/* Stage — mounts active video/embed ONLY */}
                      <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden">
                        <div
                          className={`relative flex items-center justify-center overflow-hidden ${
                            mobileShrunk ? 'h-full w-full max-w-[230px]' : `${ratioCls} ${ar !== 'auto' ? 'bg-black shadow-2xl' : ''}`
                          }`}
                        >
                          {!isActive ? (
                            <div className={`flex h-full w-full flex-col items-center justify-center bg-gradient-to-br p-8 text-center ${post.bg_gradient || 'from-zinc-900 via-neutral-950 to-black'}`}>
                              <div className="flex h-14 w-14 items-center justify-center rounded-full bg-white/10 backdrop-blur">
                                <Play className="ml-1 h-7 w-7 fill-white/80 text-white/80" />
                              </div>
                              {post.title && <p className="mt-4 max-w-xs text-lg font-bold text-white/90">{post.title}</p>}
                              <p className="mt-1.5 text-xs text-white/55">@{post.author_persona?.handle || state.user_profile.handle}</p>
                            </div>
                          ) : embed ? (
                            <EmbedPlayer
                              embed={embed}
                              aspectRatio={ar}
                              mode="theater"
                              nativeMobile={isMobile}
                              cleanTheater={!isMobile}
                              hideTopControls={isMobile}
                              shrunk={mobileShrunk}
                              onPauseStateChange={setEmbedPaused}
                              onDoubleTap={(pos) => interact(post, 'like', pos)}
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
                                if (autoScroll && slideIdx < filteredPosts.length - 1) scrollToSlide(slideIdx + 1);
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

                          {isActive && paused && !embed && post.media_type === 'video' && !mobileShrunk && (
                            <button
                              onClick={togglePlay}
                              className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-black/50 p-5 text-white backdrop-blur-sm"
                            >
                              <Play className="h-9 w-9 fill-white" />
                            </button>
                          )}
                        </div>

                        {/* Bottom-Left Overlay (hidden when video is shrunk on mobile) */}
                        {!mobileShrunk && (
                          <div
                            className={
                              isEmbedPost && !isMobile
                                ? commentOpen
                                  ? 'pointer-events-none absolute left-2.5 bottom-3 z-20 max-w-[196px] opacity-90 hover:opacity-100 transition-opacity'
                                  : 'pointer-events-none absolute left-4 bottom-4 z-20 max-w-[248px] xl:max-w-[280px]'
                                : `pointer-events-none absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-black/82 via-black/38 to-transparent px-3.5 pt-20 ${isMobile ? 'pb-4' : 'pb-4 sm:px-5'}`
                            }
                          >
                            <div
                              className={
                                isEmbedPost && !isMobile
                                  ? 'pointer-events-auto space-y-1.5 rounded-2xl border border-white/12 bg-black/78 p-3 shadow-xl backdrop-blur-md'
                                  : `pointer-events-auto space-y-1.5 ${isMobile ? 'max-w-[calc(100%-68px)]' : 'max-w-[60%]'}`
                              }
                            >
                              {/* Mobile Teman badge (`Orang yang mungkin Anda kenal` — f_065) */}
                              {isMobileTeman && (
                                <span className="mb-1 inline-flex items-center rounded-md bg-white px-2 py-0.5 text-[11px] font-bold text-black shadow">
                                  {authorFollowed ? 'Teman · Baru' : 'Orang yang mungkin Anda kenal'}
                                </span>
                              )}

                              {/* TikTok 2026 "memposting ulang" pill above author (vid1 sheet_11-12) */}
                              {(post.latest_repost || post.reposts_count > 0) && onOpenRepost && (
                                <button
                                  type="button"
                                  onClick={() => onOpenRepost({ type: 'post', id: post.id, app: 'tiktoxin', preview: post.title || post.caption })}
                                  className="mb-1 inline-flex max-w-full items-center gap-1.5 rounded-full bg-black/55 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur border border-white/15 hover:bg-black/75"
                                >
                                  <Repeat2 className="h-3 w-3 shrink-0 text-[#face15]" />
                                  <span className="truncate">
                                    {post.latest_repost
                                      ? `${post.latest_repost.author_name}: ${post.latest_repost.note || 'memposting ulang'}`
                                      : `${post.reposts_count} memposting ulang`}
                                  </span>
                                </button>
                              )}

                              {/* Creator Name Row */}
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => authorId && onOpenPersonaProfile?.(authorId)}
                                  className="flex min-w-0 items-center gap-2 text-left hover:opacity-85"
                                >
                                  {!isMobile && (
                                    <Avatar initials={authorInitials} gradient={authorGradient} size="xs" className="!h-6 !w-6 !text-[9px]" />
                                  )}
                                  <span className={`${isMobile ? 'text-[15.5px] font-extrabold' : 'text-[14px] font-bold'} truncate text-white drop-shadow-[0_1px_3px_rgba(0,0,0,0.85)]`}>
                                    {authorName}
                                  </span>
                                </button>
                                {isMobileTeman && authorId && (() => {
                                  const aStory = stories.find((s) => s.author_persona_id === authorId);
                                  return aStory ? (
                                    <button
                                      type="button"
                                      onClick={() => setActiveStoryId(aStory.id)}
                                      className="rounded-full bg-[#25f4ee]/20 border border-[#25f4ee]/50 px-2 py-0.5 text-[10px] font-bold text-[#25f4ee] backdrop-blur"
                                    >
                                      + Story
                                    </button>
                                  ) : null;
                                })()}
                                {isMobileTeman && (
                                  <span className="inline-flex items-center gap-1 rounded bg-white/20 px-1.5 py-0.5 text-[10px] font-bold text-white backdrop-blur">
                                    {post.media_type === 'image' ? 'Foto' : 'Video'}
                                  </span>
                                )}
                                {isMobileTeman && (
                                  <span className="text-[11.5px] text-white/75">· {timeAgo(post.created_at)}</span>
                                )}
                                {!isMobile && post.author_type === 'persona' && (
                                  <button
                                    onClick={() => toggleFollowPersona(authorId)}
                                    className={`shrink-0 rounded-xl px-2.5 py-0.5 text-[11.5px] font-bold transition ${
                                      authorFollowed ? 'bg-white/20 text-white' : 'bg-[#fe2c55] text-white hover:bg-[#ef2950]'
                                    }`}
                                  >
                                    {authorFollowed ? 'Following' : 'Follow'}
                                  </button>
                                )}
                              </div>

                              {/* Caption with ...banyak / sedikit | Lihat asli (exact f_047) */}
                              {post.media_type !== 'text' && (
                                <div
                                  className={`text-[13.5px] leading-snug text-white drop-shadow-[0_1px_3px_rgba(0,0,0,0.85)] ${
                                    isActive && captionExpanded ? 'max-h-[46vh] overflow-y-auto rounded-xl bg-black/68 p-2.5 backdrop-blur-[2px]' : ''
                                  }`}
                                >
                                  <span className={isActive && captionExpanded ? 'whitespace-pre-wrap' : 'line-clamp-2'}>
                                    {showOriginalCaption && post.domain_label ? `[${post.domain_label}] ` : ''}
                                    {post.title ? `${post.title} ` : ''}
                                    {post.caption}{' '}
                                    {post.hashtags.map((h) => (
                                      <span key={h} className="font-bold text-white">#{h} </span>
                                    ))}
                                  </span>
                                  {isActive && (post.caption.length > 70 || captionExpanded) && (
                                    <div className="mt-1 inline-flex items-center gap-2 text-[12.5px] font-bold text-white/80">
                                      <button
                                        type="button"
                                        onClick={() => setCaptionExpanded((v) => !v)}
                                        className="hover:text-white"
                                      >
                                        {captionExpanded ? 'sedikit' : '...banyak'}
                                      </button>
                                      {captionExpanded && (
                                        <>
                                          <span className="text-white/35">|</span>
                                          <button
                                            type="button"
                                            onClick={() => setShowOriginalCaption((v) => !v)}
                                            className="hover:text-white"
                                          >
                                            {showOriginalCaption ? 'Lihat ringkas' : 'Lihat asli'}
                                          </button>
                                        </>
                                      )}
                                    </div>
                                  )}
                                </div>
                              )}

                              {/* Tappable Audio Row -> Opens TikTokSoundPage */}
                              {(post.music_title || isMobileTeman) && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setSoundPage({
                                      title: post.music_title || `Suara asli — ${authorName}`,
                                      url: post.music_url || null,
                                      author: authorName,
                                    })
                                  }
                                  className="inline-flex max-w-full items-center gap-1.5 text-[12.5px] font-medium text-white/95 drop-shadow hover:underline"
                                >
                                  <Music className="h-3.5 w-3.5 shrink-0" />
                                  <span className="truncate">
                                    {isMobileTeman ? 'Berisi: ' : ''}
                                    {post.music_title || `Suara asli — ${authorName}`}
                                  </span>
                                </button>
                              )}

                              {/* Mobile Teman dual CTA buttons (`Tidak tertarik` / `Ikuti` — f_065) */}
                              {isMobileTeman && (
                                <div className="flex w-full max-w-[calc(100vw-92px)] items-center gap-2 pt-1.5">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setHiddenPostIds((prev) => [...prev, post.id]);
                                      onToast?.('Oke, postingan serupa akan dikurangi');
                                    }}
                                    className="h-[40px] flex-1 rounded-lg bg-white/[0.18] text-[13.5px] font-bold text-white backdrop-blur active:scale-95"
                                  >
                                    Tidak tertarik
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => toggleFollowPersona(authorId)}
                                    className={`h-[40px] flex-1 rounded-lg text-[13.5px] font-bold transition active:scale-95 ${
                                      authorFollowed ? 'bg-white/[0.18] text-white' : 'bg-[#fe2c55] text-white'
                                    }`}
                                  >
                                    {authorFollowed ? 'Mengikuti' : 'Ikuti'}
                                  </button>
                                </div>
                              )}

                              {!isMobile && post.latest_repost && onOpenRepost && (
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
                                  {storyGroups.slice(0, 5).map((g) => {
                                    const first = g.stories.find((x) => !x.seen_by_user) || g.stories[0];
                                    return (
                                      <button
                                        key={g.authorKey}
                                        onClick={() => setActiveStoryId(first.id)}
                                        className={`relative rounded-full p-[1.5px] transition ${!g.hasUnseen && g.author_type === 'persona' ? 'opacity-50 ring-1 ring-zinc-500' : 'ring-2 ring-[#25f4ee]'}`}
                                        title={g.author_type === 'user' ? 'Story kamu' : g.persona?.display_name}
                                      >
                                        <Avatar initials={g.persona?.initials || state.user_profile.avatar_initials} gradient={g.persona?.avatar_gradient} size="xs" className="!h-6 !w-6 !text-[9px]" />
                                        {g.stories.length > 1 && (
                                          <span className="absolute -right-1 -bottom-1 flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-[#25f4ee] px-0.5 text-[8px] font-black text-black">
                                            {g.stories.length}
                                          </span>
                                        )}
                                      </button>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                          </div>
                        )}

                        {/* Right Floating Action Rail */}
                        {!mobileShrunk && (
                          isMobile ? (
                            <div className="absolute right-2.5 bottom-4 z-20 flex flex-col items-center gap-[15px]">
                              {/* Compact Tako above avatar */}
                              <button
                                type="button"
                                onClick={() => { setTakoOpen(true); setCommentOpen(false); }}
                                className="opacity-85 drop-shadow active:scale-90"
                                title="Tako"
                              >
                                <TakoIcon active={isActive && takoOpen} className="h-[22px] w-[22px]" />
                              </button>

                              {/* Author Avatar + pink #fe2c55 + follow badge */}
                              <div className="relative mb-1">
                                <button
                                  type="button"
                                  onClick={() => authorId && onOpenPersonaProfile?.(authorId)}
                                  className="block rounded-full ring-[1.5px] ring-white shadow-lg"
                                >
                                  <Avatar initials={authorInitials} gradient={authorGradient} size="md" className="!h-[46px] !w-[46px] !text-sm" />
                                </button>
                                {authorId && !authorFollowed && (
                                  <button
                                    type="button"
                                    onClick={() => toggleFollowPersona(authorId)}
                                    className="absolute -bottom-2 left-1/2 flex h-[20px] w-[20px] -translate-x-1/2 items-center justify-center rounded-full bg-[#fe2c55] text-white shadow-md active:scale-90"
                                    aria-label="Ikuti kreator"
                                  >
                                    <span className="text-[14px] font-bold leading-none">+</span>
                                  </button>
                                )}
                              </div>

                              {/* Heart */}
                              <button
                                type="button"
                                onClick={(e) => interact(post, 'like', { x: e.clientX, y: e.clientY })}
                                className="flex flex-col items-center gap-0.5 text-white drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)] active:scale-90"
                              >
                                <Heart className={`h-[32px] w-[32px] transition ${post.user_liked ? 'fill-[#fe2c55] text-[#fe2c55]' : 'fill-white text-white'}`} />
                                <span className="text-[12px] font-bold tabular-nums">{formatCount(post.likes_count)}</span>
                              </button>

                              {/* Comment Bubble */}
                              <button
                                type="button"
                                onClick={() => { setCommentOpen(true); setTakoOpen(false); }}
                                className="flex flex-col items-center gap-0.5 text-white drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)] active:scale-90"
                              >
                                <TikTokCommentBubbleIcon active={isActive && commentOpen} className="h-[30px] w-[30px]" />
                                <span className="text-[11.5px] font-bold tabular-nums">
                                  {post.comments_count > 0 ? formatCount(post.comments_count) : 'Pertama'}
                                </span>
                              </button>

                              {/* Bookmark */}
                              <button
                                type="button"
                                onClick={() => interact(post, 'save')}
                                className="flex flex-col items-center gap-0.5 text-white drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)] active:scale-90"
                              >
                                <Bookmark className={`h-[29px] w-[29px] transition ${post.saved ? 'fill-[#face15] text-[#face15]' : 'fill-white text-white'}`} />
                                <span className="text-[11.5px] font-bold tabular-nums">{post.saved ? '1' : '0'}</span>
                              </button>

                              {/* Share -> Opens TikTokShareSheet ("Kirim ke") */}
                              <button
                                type="button"
                                onClick={() => setShareSheetPost(post)}
                                className="flex flex-col items-center gap-0.5 text-white drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)] active:scale-90"
                              >
                                <TikTokShareArrowIcon className="h-[30px] w-[30px]" />
                                <span className="text-[11.5px] font-bold tabular-nums">
                                  {post.shares_count > 0 ? formatCount(post.shares_count) : 'Bagikan'}
                                </span>
                              </button>

                              {/* Spinning Vinyl Audio Disc -> Opens TikTokSoundPage */}
                              <button
                                type="button"
                                onClick={() =>
                                  setSoundPage({
                                    title: post.music_title || `Suara asli — ${authorName}`,
                                    url: post.music_url || null,
                                    author: authorName,
                                  })
                                }
                                className="mt-1 flex h-[42px] w-[42px] items-center justify-center rounded-full bg-gradient-to-tr from-zinc-950 via-zinc-700 to-zinc-900 p-[7px] shadow-xl ring-1 ring-white/15"
                                aria-label="Buka halaman suara"
                              >
                                <span
                                  className={`flex h-full w-full items-center justify-center rounded-full bg-gradient-to-br ${authorGradient || 'from-[#fe2c55] to-[#25f4ee]'} animate-tt-disc ${
                                    isDiscPaused ? 'animate-tt-disc-paused' : ''
                                  }`}
                                >
                                  <span className="h-2.5 w-2.5 rounded-full bg-black ring-1 ring-white/30" />
                                </span>
                              </button>
                            </div>
                          ) : (
                            <div className="absolute right-5 bottom-4 z-20 flex flex-col items-center gap-2.5">
                              <button onClick={() => { setTakoOpen((v) => !v); setCommentOpen(false); }} className="group flex flex-col items-center gap-0.5 text-white drop-shadow-md" title="Tako">
                                <TakoIcon active={isActive && takoOpen} />
                                <span className="text-[11px] font-semibold">Tako</span>
                              </button>
                              <button onClick={() => interact(post, 'like')} className="group flex flex-col items-center gap-0.5 text-white drop-shadow-md" title="Like">
                                <Heart className={`h-[26px] w-[26px] transition group-hover:scale-110 ${post.user_liked ? 'fill-[#fe2c55] text-[#fe2c55]' : 'fill-white text-white'}`} />
                                <span className="text-[12px] font-bold tabular-nums">{formatCount(post.likes_count)}</span>
                              </button>
                              <button onClick={() => { setCommentOpen((v) => !v); setTakoOpen(false); }} className="group flex flex-col items-center gap-0.5 text-white drop-shadow-md" title="Comments">
                                <MessageCircle className={`h-[26px] w-[26px] transition group-hover:scale-110 ${isActive && commentOpen ? 'fill-[#25f4ee] text-[#25f4ee]' : 'fill-white text-white'}`} />
                                <span className="text-[12px] font-bold tabular-nums">{formatCount(post.comments_count)}</span>
                              </button>
                              <button
                                onClick={() =>
                                  onOpenRepost
                                    ? onOpenRepost({ type: 'post', id: post.id, app: 'tiktoxin', preview: post.title || post.caption })
                                    : interact(post, 'repost')
                                }
                                className="group flex flex-col items-center gap-0.5 text-white drop-shadow-md"
                                title="Repost dengan kata-kata"
                              >
                                <Repeat2 className={`h-[26px] w-[26px] transition group-hover:scale-110 ${post.user_reposted ? 'text-[#25f4ee]' : 'text-white'}`} />
                                <span className="text-[12px] font-bold tabular-nums">{formatCount(post.reposts_count)}</span>
                              </button>
                              <button onClick={() => interact(post, 'save')} className="group flex flex-col items-center gap-0.5 text-white drop-shadow-md" title="Save">
                                <Bookmark className={`h-[25px] w-[25px] transition group-hover:scale-110 ${post.saved ? 'fill-[#face15] text-[#face15]' : 'fill-white text-white'}`} />
                                <span className="text-[11px] font-bold">{post.saved ? 'Saved' : 'Save'}</span>
                              </button>
                              <button onClick={() => setShareSheetPost(post)} className="group flex flex-col items-center gap-0.5 text-white drop-shadow-md" title="Kirim ke">
                                <Share2 className="h-[25px] w-[25px] transition group-hover:scale-110" />
                                <span className="text-[12px] font-bold tabular-nums">{formatCount(post.shares_count)}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setSoundPage({
                                    title: post.music_title || `Suara asli — ${authorName}`,
                                    url: post.music_url || null,
                                    author: authorName,
                                  })
                                }
                                className="mt-1 flex h-[40px] w-[40px] items-center justify-center rounded-full bg-gradient-to-tr from-zinc-950 via-zinc-700 to-zinc-900 p-[6px] shadow-xl ring-1 ring-white/15"
                                title="Buka halaman suara"
                              >
                                <span className={`flex h-full w-full items-center justify-center rounded-full bg-gradient-to-br ${authorGradient || 'from-[#fe2c55] to-[#25f4ee]'} animate-tt-disc ${isDiscPaused ? 'animate-tt-disc-paused' : ''}`}>
                                  <span className="h-2.5 w-2.5 rounded-full bg-black ring-1 ring-white/30" />
                                </span>
                              </button>
                            </div>
                          )
                        )}

                        {/* Desktop Right Chevrons */}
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

                        {/* Mobile Interactive White Scrub Bar for local non-embed video */}
                        {isMobile && !embed && !mobileShrunk && isActive && post.media_type === 'video' && (
                          <div onClick={seek} className="absolute inset-x-0 bottom-0 z-30 flex h-4 cursor-pointer items-end">
                            <div className="relative h-[2px] w-full bg-white/25">
                              <div className="relative h-full bg-white" style={{ width: `${pct}%` }}>
                                <span className="absolute right-0 top-1/2 h-[6px] w-[6px] -translate-y-1/2 translate-x-1/2 rounded-full bg-white shadow" />
                              </div>
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Desktop Scrubber bar */}
                      {!embed && !isMobile && isActive && (
                        <div className="relative shrink-0 bg-black/55 backdrop-blur-sm">
                          <div onClick={seek} className="group relative h-[3px] w-full cursor-pointer bg-white/20 hover:h-[5px] transition-all">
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
                                  <span className={`absolute top-[2px] h-[14px] w-[14px] rounded-full bg-white transition ${autoScroll ? 'left-[16px]' : 'left-[2px]'}`} />
                                </button>
                              </label>
                              <button onClick={() => setSpeed((s) => (s === 1 ? 1.5 : s === 1.5 ? 2 : 1))} className="text-[12px] font-semibold text-white/80 hover:text-white">
                                {speed.toFixed(1)}x
                              </button>
                              <button onClick={() => setMuted((m) => !m)} className="hover:text-white">
                                {muted ? <VolumeX className="h-[18px] w-[18px]" /> : <Volume2 className="h-[18px] w-[18px]" />}
                              </button>
                              <button onClick={() => setPlayerMenuOpen((v) => !v)} className="hover:text-white">
                                <MoreHorizontal className="h-[18px] w-[18px]" />
                              </button>
                              {playerMenuOpen && (
                                <div className="absolute right-0 bottom-10 z-30 w-48 rounded-2xl border border-white/12 bg-[#1f1f23] p-1.5 text-xs shadow-2xl">
                                  <button onClick={() => { interact(post, 'repost'); setPlayerMenuOpen(false); }} className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 hover:bg-white/10">
                                    <Repeat2 className={`h-3.5 w-3.5 ${post.user_reposted ? 'text-emerald-400' : ''}`} />
                                    {post.user_reposted ? 'Batal Repost' : 'Repost'}
                                  </button>
                                  <button onClick={() => { onSharePost(post); setPlayerMenuOpen(false); }} className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 hover:bg-white/10">
                                    <Share2 className="h-3.5 w-3.5 text-[#25f4ee]" /> Bagikan ke Chatarsis
                                  </button>
                                  {post.author_type === 'user' && (
                                    <button onClick={() => { deletePost(post.id); setPlayerMenuOpen(false); }} className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-rose-400 hover:bg-rose-500/15">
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
            <div className="flex flex-1 flex-col items-center justify-center bg-[#121212] text-center space-y-3 sm:rounded-2xl">
              <p className="text-base font-bold">Belum ada konten.</p>
              <button onClick={() => onOpenUpload('tiktoxin')} className="rounded-xl bg-[#fe2c55] px-4 py-2 text-xs font-bold text-white">
                Upload
              </button>
            </div>
          )}

          {/* TikTok 2026 Comment Sheet (Mobile bottom 63% / Desktop right split drawer) */}
          {commentOpen && currentPost && (
            <TikTokCommentSheet
              post={currentPost}
              isMobile={isMobile}
              userProfile={state.user_profile}
              personas={personas}
              allPostsIndex={allPostsIndex || posts}
              showSpoiler={state.spoiler_tags}
              onClose={() => setCommentOpen(false)}
              onOpenSearch={(kw) => {
                setMobileSearchQuery(kw);
                setMobileSearchOpen(true);
              }}
              onOpenUpload={() => onOpenUpload('tiktoxin')}
              onOpenPersonaProfile={onOpenPersonaProfile}
              onOpenInternalPost={onOpenInternalPost}
              onOpenCommand={onOpenCommand}
              onRefreshPosts={onRefreshPosts}
              onToast={onToast}
            />
          )}

          {/* Tako Contextual Assistant Drawer */}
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
                <button onClick={() => setTakoOpen(false)} className="flex h-[28px] w-[28px] items-center justify-center rounded-full bg-white/10 text-white/80 hover:bg-white/20">
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="flex-1 min-h-0 overflow-y-auto scroll-safe px-4 py-4 space-y-3">
                <p className="text-[12px] text-white/55">Saran cepat untuk video ini:</p>
                <div className="flex flex-wrap gap-2">
                  {['Jelaskan konteks video ini', 'Apa sudut pandang objektifnya?', 'kripto', 'teknologi', 'relasi', 'kebiasaan'].map((prompt) => (
                    <button key={prompt} onClick={() => askTako(prompt)} className="rounded-full border border-white/12 bg-white/[0.06] px-3 py-1.5 text-[12px] text-white/90 hover:bg-white/[0.12]">
                      {prompt}
                    </button>
                  ))}
                </div>
                {takoMessages.map((msg, i) => (
                  <div key={i} className={`space-y-2 ${msg.role === 'user' ? 'flex justify-end' : ''}`}>
                    <div className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-[13px] leading-snug ${msg.role === 'user' ? 'bg-[#fe2c55] text-white' : 'bg-white/[0.08] text-white/92'}`}>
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
              <form onSubmit={(e) => { e.preventDefault(); askTako(takoInput); }} className="flex items-center gap-2 border-t border-white/[0.08] px-4 py-3 pb-safe">
                <input
                  value={takoInput}
                  onChange={(e) => setTakoInput(e.target.value)}
                  placeholder="Tanya Tako atau cari topik..."
                  className="h-[40px] flex-1 rounded-full bg-white/[0.08] px-4 text-[13px] text-white placeholder-white/45 outline-none"
                />
                <button type="submit" disabled={!takoInput.trim() || takoLoading} className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-full bg-[#25f4ee] text-black disabled:bg-white/10 disabled:text-white/35">
                  <Send className="h-3.5 w-3.5" />
                </button>
              </form>
            </aside>
          )}
        </main>
      )}

      {/* Mobile `Komunitas` 2-Column Explore Grid (exact f_064) */}
      {isMobileKomunitas && (
        <main className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-black">
          {mobileTopBar(true)}
          {/* Plain-text horizontal sub-category bar */}
          <div className="flex shrink-0 items-center gap-4 overflow-x-auto no-scrollbar px-3.5 py-2.5 text-[13.5px]">
            {MOBILE_SUBCATS.map((d) => {
              const active = domainFilter === d.id;
              return (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => setDomainFilter(d.id)}
                  className={`shrink-0 transition ${active ? 'font-bold text-white' : 'font-medium text-[#8a8b91]'}`}
                >
                  {d.label}
                </button>
              );
            })}
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto scroll-safe px-2 pb-[calc(64px+var(--dm-safe-bottom))]">
            <div className="grid grid-cols-2 gap-2">
              {filteredPosts.map((p) => {
                const em = parseSocialEmbed(p.media_urls[0]);
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      const targetIdx = posts.findIndex((x) => x.id === p.id);
                      pendingScrollIdxRef.current = targetIdx >= 0 ? targetIdx : 0;
                      setActiveIndex(targetIdx >= 0 ? targetIdx : 0);
                      setDomainFilter('all');
                      setFeedTab('saran');
                      setSection('foryou');
                    }}
                    className="space-y-1.5 text-left active:scale-[0.98] transition"
                  >
                    <div className="relative aspect-[3/4] overflow-hidden rounded-[10px] bg-[#161618]">
                      {em ? (
                        <EmbedPlayer embed={em} compact />
                      ) : p.media_type === 'video' && p.media_urls[0] ? (
                        <video src={`${p.media_urls[0]}#t=0.4`} preload="metadata" muted playsInline className="h-full w-full object-cover" />
                      ) : p.media_type === 'image' && p.media_urls[0] ? (
                        <img src={p.media_urls[0]} alt="" className="h-full w-full object-cover" />
                      ) : (
                        <div className={`flex h-full w-full items-center justify-center bg-gradient-to-br p-3 text-center ${p.bg_gradient}`}>
                          <p className="line-clamp-4 text-xs font-bold text-white">{p.title || p.caption}</p>
                        </div>
                      )}
                      <span className="absolute top-2 right-2 flex h-5 w-5 items-center justify-center rounded-full bg-black/35 text-white">
                        <Play className="ml-0.5 h-3 w-3 stroke-[2.2]" />
                      </span>
                    </div>
                    <p className="line-clamp-2 px-0.5 text-[12.5px] font-medium leading-snug text-white/95">
                      {p.title || p.caption}
                    </p>
                    <div className="flex items-center justify-between gap-2 px-0.5 pb-1 text-[11.5px] text-[#8a8b91]">
                      <span className="flex min-w-0 items-center gap-1.5">
                        <Avatar
                          initials={p.author_persona?.initials || state.user_profile.avatar_initials}
                          gradient={p.author_persona?.avatar_gradient || state.user_profile.avatar_color}
                          size="xs"
                          className="!h-[18px] !w-[18px] !text-[7px]"
                        />
                        <span className="truncate">{p.author_persona?.display_name || state.user_profile.handle}</span>
                      </span>
                      <span className="inline-flex shrink-0 items-center gap-0.5 tabular-nums">
                        <Heart className="h-3 w-3" /> {formatCount(p.likes_count)}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </main>
      )}

      {/* Desktop Explore Grid */}
      {!isMobile && section === 'explore' && (
        <main className="flex-1 min-w-0 min-h-0 overflow-y-auto scroll-safe px-7 py-5 pb-10">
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
                  sourceFilter === sf.id ? 'border-[#25f4ee] bg-[#25f4ee]/15 text-[#25f4ee]' : 'border-white/12 text-white/70 hover:text-white'
                }`}
              >
                {sf.label}
              </button>
            ))}
          </div>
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

      {/* `Kotak Masuk` / Messages (exact 2026 TikTok Android f_073 + Desktop Messages) */}
      {section === 'messages' && (
        <main className={`flex min-h-0 min-w-0 flex-1 overflow-hidden bg-black ${isMobile && !mobileDmRoom ? 'pb-[calc(54px+var(--dm-safe-bottom))]' : ''}`}>
          {(!isMobile || !mobileDmRoom) && (
            <aside className={`flex min-h-0 ${isMobile ? 'w-full' : 'w-[260px] lg:w-[300px] xl:w-[319px] border-r border-white/[0.12]'} shrink-0 flex-col bg-black`}>
              {isMobile ? (
                <>
                  {/* Mobile 2026 Kotak Masuk Header (f_073) */}
                  <div className="flex h-[52px] shrink-0 items-center justify-between px-3.5 pt-safe">
                    <button
                      type="button"
                      onClick={() => setFollowListTab('disarankan')}
                      className="flex h-9 w-9 items-center justify-center rounded-full text-white hover:bg-white/10"
                      aria-label="Tambah teman"
                    >
                      <UserPlus className="h-[21px] w-[21px]" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setOnlineVisible((v) => !v)}
                      className="inline-flex items-center gap-1.5 text-[17px] font-extrabold text-white"
                    >
                      <span>Kotak Masuk</span>
                      <span className={`inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[10px] ${onlineVisible ? 'bg-emerald-500/20 text-emerald-400' : 'bg-white/10 text-white/50'}`}>
                        <span className={`h-2 w-2 rounded-full ${onlineVisible ? 'bg-emerald-400' : 'bg-zinc-500'}`} />
                        ▾
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setInboxSearchOpen((v) => !v)}
                      className="flex h-9 w-9 items-center justify-center rounded-full text-white hover:bg-white/10"
                      aria-label="Cari pesan"
                    >
                      <Search className="h-[21px] w-[21px]" />
                    </button>
                  </div>

                  {inboxSearchOpen && (
                    <div className="px-3.5 pb-2">
                      <input
                        value={inboxQuery}
                        onChange={(e) => setInboxQuery(e.target.value)}
                        placeholder="Cari obrolan..."
                        className="h-9 w-full rounded-xl bg-white/[0.08] px-3 text-[13px] text-white placeholder-white/45 outline-none"
                      />
                    </div>
                  )}

                  <div className="flex-1 min-h-0 overflow-y-auto scroll-safe">
                    {/* Dismissible Streak Banner Card */}
                    {!streakBannerDismissed && (
                      <div className="mx-3 mt-1 mb-2.5 flex items-center gap-3 rounded-xl bg-[#18181b] px-3 py-2.5">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-orange-500 to-rose-600 text-white">
                          <Flame className="h-5 w-5 fill-white" />
                        </span>
                        <div className="min-w-0 flex-1 text-[12px] leading-snug">
                          <p className="font-bold text-white">Besarkan Streak bersama!</p>
                          <p className="text-[#8a8b91]">Kirim 5 balasan hari ini untuk nyalakan api.</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setFollowListTab('disarankan')}
                          className="shrink-0 rounded-full bg-[#fe2c55] px-3 py-1 text-[11.5px] font-bold text-white active:scale-95"
                        >
                          Undang
                        </button>
                        <button
                          type="button"
                          onClick={() => setStreakBannerDismissed(true)}
                          className="shrink-0 p-1 text-white/50 hover:text-white"
                          aria-label="Tutup banner"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}

                    {/* Horizontal Story / Notes Strip (f_073) */}
                    <div className="flex items-start gap-3.5 overflow-x-auto no-scrollbar px-3.5 pt-3 pb-3">
                      {/* User Story + Inline Editable Note Bubble */}
                      <div className="flex w-[86px] shrink-0 flex-col items-center">
                        <div className="relative pt-4">
                          {editingNote ? (
                            <form
                              onSubmit={(e) => {
                                e.preventDefault();
                                const next = noteDraft.trim() || 'Kopi atau teh?';
                                setUserNote(next);
                                try { localStorage.setItem('dm_tt_note', next); } catch {}
                                setEditingNote(false);
                              }}
                              className="absolute -top-1 left-1/2 z-10 -translate-x-1/2"
                            >
                              <input
                                autoFocus
                                value={noteDraft}
                                onChange={(e) => setNoteDraft(e.target.value)}
                                onBlur={() => setEditingNote(false)}
                                className="w-[98px] rounded-full bg-[#27272a] px-2 py-0.5 text-center text-[10px] text-white ring-1 ring-[#25f4ee] outline-none"
                              />
                            </form>
                          ) : (
                            <button
                              type="button"
                              onClick={() => { setNoteDraft(userNote); setEditingNote(true); }}
                              className="absolute -top-1 left-1/2 z-10 max-w-[104px] -translate-x-1/2 whitespace-nowrap truncate rounded-full bg-[#27272a] px-2 py-0.5 text-[10px] font-medium text-white/95 shadow"
                            >
                              {userNote}
                            </button>
                          )}
                          <button type="button" onClick={() => setShowStoryCreator(true)} className="relative block">
                            <Avatar initials={state.user_profile.avatar_initials} gradient={state.user_profile.avatar_color} size="lg" className="!h-[58px] !w-[58px]" />
                            <span className="absolute -right-0.5 -bottom-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-[#25f4ee] text-black ring-2 ring-black">
                              <span className="text-[13px] font-black leading-none">+</span>
                            </span>
                          </button>
                        </div>
                        <span className="mt-1.5 text-[11px] font-medium text-white/80">Buat</span>
                      </div>

                      {/* Rekap 2026 -> Opens 3D WeeklyWrapped */}
                      <button
                        type="button"
                        onClick={() => onOpenWrapped?.()}
                        className="flex w-[64px] shrink-0 flex-col items-center pt-4"
                      >
                        <span className="flex h-[62px] w-[62px] items-center justify-center rounded-full bg-gradient-to-tr from-[#25f4ee] via-[#fe2c55] to-[#face15] p-[2.5px]">
                          <span className="flex h-full w-full items-center justify-center rounded-full bg-[#18181b] text-white ring-2 ring-black">
                            <Sparkles className="h-6 w-6 text-[#face15]" />
                          </span>
                        </span>
                        <span className="mt-1.5 truncate text-[11px] font-medium text-white/85">Rekap 2026</span>
                      </button>

                      {/* Grouped Friend Stories */}
                      {storyGroups.map((g) => {
                        const first = g.stories.find((x) => !x.seen_by_user) || g.stories[0];
                        return (
                          <button
                            key={g.authorKey}
                            type="button"
                            onClick={() => setActiveStoryId(first.id)}
                            className="flex w-[64px] shrink-0 flex-col items-center pt-4"
                          >
                            <span
                              className={`relative flex h-[62px] w-[62px] items-center justify-center rounded-full p-[2.5px] ${
                                g.hasUnseen ? 'bg-gradient-to-tr from-[#25f4ee] to-[#21c063]' : 'bg-white/20'
                              }`}
                            >
                              <Avatar
                                initials={g.persona?.initials || state.user_profile.avatar_initials}
                                gradient={g.persona?.avatar_gradient || state.user_profile.avatar_color}
                                size="lg"
                                className="!h-full !w-full ring-2 ring-black"
                              />
                              <span className="absolute right-0 bottom-0 h-3.5 w-3.5 rounded-full bg-emerald-400 ring-2 ring-black" />
                            </span>
                            <span className="mt-1.5 w-full truncate text-center text-[11px] text-white/85">
                              {g.author_type === 'user' ? 'Kamu' : (g.persona?.display_name || '').split(' ')[0]}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    {/* System Activity Rows (f_073) */}
                    <div className="px-3.5 space-y-1">
                      <button
                        type="button"
                        onClick={() => {
                          setSection('activity');
                          if (ttUnread > 0) onReadAllNotifs();
                        }}
                        className="flex h-[68px] w-full items-center gap-3 text-left"
                      >
                        <span className="flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-full bg-[#fe2c55] text-white">
                          <Zap className="h-6 w-6 fill-white" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[14.5px] font-bold text-white">Aktivitas dan pengikut baru</p>
                          <p className="truncate text-[12.5px] text-[#8a8b91]">
                            {notifications[0]?.preview || 'Lihat suka, komentar, dan balasan terbaru'}
                          </p>
                        </div>
                        {ttUnread > 0 && (
                          <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-[#fe2c55] px-1.5 text-[10px] font-bold text-white">
                            {ttUnread}
                          </span>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => onOpenCommand('mcp')}
                        className="flex h-[68px] w-full items-center gap-3 text-left"
                      >
                        <span className="flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-full bg-[#27272a] text-white">
                          <Inbox className="h-6 w-6" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[14.5px] font-bold text-white">Notifikasi sistem</p>
                          <p className="truncate text-[12.5px] text-[#8a8b91]">
                            {state.counts.pending_mcp > 0
                              ? `${state.counts.pending_mcp} antrian MCP · Mesin: ${state.ai_engine}`
                              : `Mesin aktif: ${state.ai_engine === 'omniroute' ? 'OmniRoute' : 'Antigravity'}`}
                          </p>
                        </div>
                        {state.counts.pending_mcp > 0 && <span className="h-2.5 w-2.5 rounded-full bg-[#fe2c55]" />}
                      </button>

                      {/* Pinned TikTok Tako inside Inbox */}
                      <button
                        type="button"
                        onClick={() => {
                          setSection('foryou');
                          setFeedTab('saran');
                          setTakoOpen(true);
                        }}
                        className="flex h-[68px] w-full items-center gap-3 text-left"
                      >
                        <span className="flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-full bg-gradient-to-tr from-[#25f4ee] via-[#3b82f6] to-[#fe2c55]">
                          <TakoIcon active={false} className="h-7 w-7" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[14.5px] font-bold text-white">TikTok Tako</p>
                          <p className="truncate text-[12.5px] text-[#8a8b91]">Tanya konteks video atau cari topik...</p>
                        </div>
                      </button>

                      {/* DM Thread Rows with right Camera Icon */}
                      {filteredInboxThreads.map((t) => {
                        const hasStory = storyGroups.some((g) => g.persona?.id === t.persona_id && g.hasUnseen);
                        return (
                          <div key={t.id} className="flex h-[68px] items-center gap-3">
                            <button
                              type="button"
                              onClick={() => { setDmThreadId(t.id); setMobileDmRoom(true); }}
                              className="flex min-w-0 flex-1 items-center gap-3 text-left"
                            >
                              <div className={`relative rounded-full p-[1.5px] ${hasStory ? 'bg-gradient-to-tr from-[#25f4ee] to-[#21c063]' : ''}`}>
                                <Avatar initials={t.initials} gradient={t.avatar_gradient} size="md" online={Boolean(t.is_online)} className="!h-[50px] !w-[50px] !text-sm" />
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1.5">
                                  <p className="truncate text-[14.5px] font-bold text-white">{t.title}</p>
                                  <StreakBadge
                                    count={t.streak_count}
                                    progress={t.daily_bubbles_today}
                                    compact
                                    onClick={() => onOpenStreakModal?.({
                                      threadId: t.id,
                                      app: 'tiktoxin',
                                      partnerName: t.title,
                                      partnerInitials: t.initials,
                                      partnerGradient: t.avatar_gradient,
                                      streakCount: t.streak_count || 0,
                                      dailyBubbles: t.daily_bubbles_today || 0,
                                    })}
                                  />
                                </div>
                                <p className="truncate text-[12.5px] text-[#8a8b91]">
                                  {t.typing_persona ? (
                                    <span className="text-[#25f4ee]">Sedang mengetik...</span>
                                  ) : (
                                    <>
                                      {t.last_message?.body || 'Mulai percakapan'}
                                      {t.last_message ? ` · ${formatClock(t.last_message.created_at)}` : ''}
                                    </>
                                  )}
                                </p>
                              </div>
                            </button>
                            <div className="flex shrink-0 items-center gap-1.5">
                              {t.unread_count > 0 && (
                                <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-[#fe2c55] px-1.5 text-[10px] font-bold text-white">
                                  {t.unread_count}
                                </span>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  setDmThreadId(t.id);
                                  pendingDmFileRef.current = true;
                                  setMobileDmRoom(true);
                                }}
                                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-white/75 hover:bg-white/10 hover:text-white"
                                aria-label="Kirim foto cepat"
                              >
                                <Camera className="h-[21px] w-[21px]" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <div className="mb-3 flex items-center justify-between px-5 pt-4">
                    <h2 className="text-[20px] font-bold">Messages</h2>
                  </div>
                  <div className="flex-1 min-h-0 overflow-y-auto scroll-safe space-y-1 px-2">
                    {threads.map((t) => {
                      const active = activeDmThread?.id === t.id;
                      return (
                        <button
                          key={t.id}
                          onClick={() => setDmThreadId(t.id)}
                          className={`flex h-[64px] w-full items-center gap-3 rounded-xl px-3 text-left transition ${
                            active ? 'bg-white/[0.09]' : 'hover:bg-white/[0.05]'
                          }`}
                        >
                          <Avatar initials={t.initials} gradient={t.avatar_gradient} size="md" online={Boolean(t.is_online)} className="!h-[46px] !w-[46px] !text-xs" />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-1.5">
                              <p className="truncate text-[14px] font-semibold text-white">{t.title}</p>
                              <StreakBadge
                                count={t.streak_count}
                                progress={t.daily_bubbles_today}
                                compact
                                onClick={() => onOpenStreakModal?.({
                                  threadId: t.id,
                                  app: 'tiktoxin',
                                  partnerName: t.title,
                                  partnerInitials: t.initials,
                                  partnerGradient: t.avatar_gradient,
                                  streakCount: t.streak_count || 0,
                                  dailyBubbles: t.daily_bubbles_today || 0,
                                })}
                              />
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
                </>
              )}
            </aside>
          )}

          {/* DM Chat Room */}
          {(!isMobile || mobileDmRoom) && (
            <div className="flex min-w-0 flex-1 flex-col bg-black">
              {activeDmThread ? (
                <>
                  <header className="flex h-[68px] sm:h-[80px] shrink-0 items-center justify-between border-b border-white/[0.12] px-3 sm:px-4 pt-safe">
                    <div className="flex items-center gap-2.5">
                      {isMobile && (
                        <button onClick={() => setMobileDmRoom(false)} className="rounded-full p-1.5 text-white/80 hover:bg-white/10">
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
                    <StreakBadge
                      count={activeDmThread.streak_count}
                      progress={activeDmThread.daily_bubbles_today}
                      onClick={() => onOpenStreakModal?.({
                        threadId: activeDmThread.id,
                        app: 'tiktoxin',
                        partnerName: activeDmThread.title,
                        partnerInitials: activeDmThread.initials,
                        partnerGradient: activeDmThread.avatar_gradient,
                        streakCount: activeDmThread.streak_count || 0,
                        dailyBubbles: activeDmThread.daily_bubbles_today || 0,
                      })}
                    />
                  </header>

                  <div ref={dmListRef} className="flex-1 min-h-0 overflow-y-auto scroll-safe px-4 py-5 space-y-3">
                    {dmMessages.length > 0 && (
                      <p className="py-2 text-center text-[12px] text-[#8a8b91]">{formatClock(dmMessages[0].created_at)}</p>
                    )}
                    {dmMessages.map((m) => {
                      const isUser = m.sender_type === 'user';
                      return (
                        <div key={m.id} className={`flex items-end gap-2.5 ${isUser ? 'justify-end' : 'justify-start'}`}>
                          {!isUser && (
                            <Avatar initials={m.persona?.initials || activeDmThread.initials} gradient={m.persona?.avatar_gradient || activeDmThread.avatar_gradient} size="xs" className="!h-[32px] !w-[32px] !text-[10px]" />
                          )}
                          {m.media_type === 'sticker' ? (
                            <StickerBubble code={m.body} compact />
                          ) : m.media_type === 'audio' ? (
                            <div className={`max-w-[70%] rounded-2xl px-3.5 py-2.5 ${isUser ? 'bg-[#14a2f9] text-white' : 'bg-[#1f1f23] text-white'}`}>
                              <VoiceNoteBubble url={m.media_url} transcript={m.body} compact />
                            </div>
                          ) : (
                            <div className={`max-w-[68%] sm:max-w-[58%] rounded-2xl px-3.5 py-2 text-[14px] leading-snug ${isUser ? 'bg-[#14a2f9] text-white' : 'bg-[#1f1f23] text-white'}`}>
                              {!isUser && activeDmThread.kind === 'group' && m.persona && (
                                <p className="mb-0.5 text-[11px] font-semibold text-white/60">{m.persona.display_name}</p>
                              )}
                              {m.media_url && m.media_type === 'image' && <img src={m.media_url} alt="" className="mb-1.5 max-h-[260px] max-w-full rounded-xl object-contain" />}
                              {m.media_url && m.media_type === 'video' && <video src={m.media_url} controls className="mb-1.5 max-h-[260px] max-w-full rounded-xl" />}
                              {m.media_url && m.media_type === 'document' && <DocumentAttachmentCard title={m.body} url={m.media_url} />}
                              {m.media_url && m.media_type === 'music' && <MusicAttachmentCard rawJson={m.media_url} />}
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
                              <RichMessageBody text={m.body} postsIndex={allPostsIndex || posts} onOpenInternalPost={onOpenInternalPost} compact />
                            </div>
                          )}
                          {isUser && (
                            <Avatar initials={state.user_profile.avatar_initials} gradient={state.user_profile.avatar_color} size="xs" className="!h-[32px] !w-[32px] !text-[10px]" />
                          )}
                        </div>
                      );
                    })}
                    {activeDmThread.typing_persona && (
                      <div className="anim-slide-up flex items-end gap-2.5 justify-start pt-1">
                        <Avatar initials={activeDmThread.typing_persona.initials} gradient={activeDmThread.typing_persona.avatar_gradient} size="xs" className="!h-[32px] !w-[32px] !text-[10px]" />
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

                  <div className="flex items-center gap-1.5 px-4 pb-1.5 overflow-x-auto no-scrollbar">
                    {['🔥', '😂', '😭', '❤️', '🙏', '👀'].map((em) => (
                      <button
                        key={em}
                        type="button"
                        onClick={async () => {
                          await api(`/api/chats/${activeDmThread.id}/messages`, { method: 'POST', body: JSON.stringify({ body: em }) });
                          const res = await api<{ messages: ChatMessage[] }>(`/api/chats/${activeDmThread.id}/messages`);
                          setDmMessages(res.messages);
                          onRefreshChats();
                        }}
                        className="rounded-full bg-white/[0.06] px-2.5 py-0.5 text-xs hover:bg-white/[0.14]"
                      >
                        {em}
                      </button>
                    ))}
                  </div>

                  <form onSubmit={sendTikTokDm} className="relative px-4 pt-1 pb-safe">
                    {dmRecording ? (
                      <VoiceRecorderBar accent="pink" onCancel={() => setDmRecording(false)} onSend={sendTikTokVoice} />
                    ) : (
                      <>
                        {dmPickerOpen && (
                          <div className="absolute right-4 bottom-12 z-40">
                            <MediaPicker platform="tiktoxin" onEmoji={(em) => setDmDraft((d) => d + em)} onSticker={sendTikTokSticker} />
                          </div>
                        )}
                        <div className="flex h-[42px] items-center gap-2 rounded-full bg-[#1f1f1f] px-4">
                          <input
                            value={dmDraft}
                            onChange={(e) => setDmDraft(e.target.value)}
                            placeholder="Send a message..."
                            className="flex-1 bg-transparent text-[14px] text-white placeholder-white/45 outline-none"
                          />
                          <input ref={dmFileRef} type="file" accept="image/*,video/*" className="hidden" onChange={(e) => sendTikTokDmMedia(e.target.files?.[0])} />
                          <button type="button" onClick={() => setDmRecording(true)} className="text-white/75 hover:text-[#fe2c55]" title="Rekam suara">
                            <Mic className="h-[19px] w-[19px]" />
                          </button>
                          <button type="button" onClick={() => dmFileRef.current?.click()} className="text-white/75 hover:text-white" title="Kirim foto/video">
                            <ImageIcon className="h-[20px] w-[20px]" />
                          </button>
                          <button type="button" onClick={() => setDmPickerOpen((v) => !v)} className={`hover:text-white ${dmPickerOpen ? 'text-[#fe2c55]' : 'text-white/75'}`} title="Emoji & Stiker">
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
        <main className="flex-1 min-h-0 min-w-0 overflow-y-auto scroll-safe px-4 sm:px-8 py-6 pt-safe pb-24 md:pb-10">
          <div className="mx-auto max-w-2xl space-y-3">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                {isMobile && (
                  <button type="button" onClick={() => { setSection('messages'); setMobileDmRoom(false); }} className="rounded-full p-1.5 hover:bg-white/10">
                    <ArrowLeft className="h-5 w-5" />
                  </button>
                )}
                <h2 className="text-xl font-bold">Aktivitas & Notifikasi</h2>
              </div>
              {isMobile && (
                <button type="button" onClick={() => setSection('messages')} className="rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-white">
                  Kotak Masuk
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
                <span className="ml-2 shrink-0 text-[11px] font-bold text-[#fe2c55]">{n.target_type === 'post' ? 'Lihat →' : 'Buka'}</span>
              </button>
            ))}
          </div>
        </main>
      )}

      {/* Profile — Mobile 2026 Right-Aligned Avatar (f_095, f_099) + Desktop Web */}
      {section === 'profile' && (
        isMobile ? (
          <main className="flex-1 min-h-0 min-w-0 overflow-y-auto scroll-safe bg-black pb-[calc(64px+var(--dm-safe-bottom))]">
            {/* Top Bar over subtle blurred profile banner (vid1 sheet_10) */}
            <div className="relative overflow-hidden">
              <div className={`pointer-events-none absolute inset-0 bg-gradient-to-br opacity-35 blur-2xl ${state.user_profile.avatar_color || 'from-cyan-700 via-zinc-900 to-black'}`} />
              <div className="relative z-10 flex items-center justify-between px-4 pt-safe pb-2">
              <div className="flex items-center gap-2.5 pt-2">
                <button type="button" onClick={onOpenProfileEdit} className="flex h-8 w-8 items-center justify-center rounded-full bg-white/[0.08] text-white">
                  <Pencil className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onOpenCommand('telemetry')}
                  className="flex h-7 w-7 items-center justify-center rounded-full bg-[#face15] text-[12px] font-black text-black shadow"
                  title="Skor Ego / Cermin Ego"
                >
                  P
                </button>
              </div>
              <div className="flex items-center gap-2 pt-2">
                <button type="button" onClick={() => onToast?.(`Profil dilihat ${Math.max(12, posts.length * 3)} kali`)} className="flex h-8 w-8 items-center justify-center rounded-full text-white/85 hover:bg-white/10">
                  <Eye className="h-[19px] w-[19px]" />
                </button>
                <button type="button" onClick={() => setFollowListTab('disarankan')} className="flex h-8 w-8 items-center justify-center rounded-full text-white/85 hover:bg-white/10">
                  <UserPlus className="h-[19px] w-[19px]" />
                </button>
                <button type="button" onClick={() => setProfileMenuOpen(true)} className="flex h-8 w-8 items-center justify-center rounded-full text-white/95 hover:bg-white/10">
                  <Menu className="h-[22px] w-[22px]" />
                </button>
              </div>
              </div>
            </div>

            {/* Split Header: Left name/stats, Right 82px avatar + "Ayo cerita" pill */}
            <div className="flex items-start justify-between gap-4 px-4 pt-3 pb-3">
              <div className="min-w-0 flex-1 space-y-1">
                <button type="button" onClick={onOpenProfileEdit} className="inline-flex max-w-full items-center gap-1.5 text-left">
                  <Lock className="h-3.5 w-3.5 shrink-0 text-white/80" />
                  <span className="truncate text-[21px] font-extrabold leading-tight">{state.user_profile.display_name}</span>
                  <ChevronDown className="h-4 w-4 shrink-0 text-white/75" />
                </button>
                <div className="flex items-center gap-2 text-[12.5px] text-[#8a8b91]">
                  <span>@{state.user_profile.handle}</span>
                  <QrCode className="h-3.5 w-3.5 text-white/70" />
                </div>
                <div className="flex items-center gap-4 pt-2.5 text-[14px]">
                  <button type="button" onClick={() => setFollowListTab('mengikuti')} className="text-left leading-tight">
                    <div className="font-extrabold tabular-nums">{followedIds.length}</div>
                    <div className="text-[11px] text-[#8a8b91]">Mengikuti</div>
                  </button>
                  <button type="button" onClick={() => setFollowListTab('pengikut')} className="text-left leading-tight">
                    <div className="font-extrabold tabular-nums">{Math.max(followedIds.length, 8)}</div>
                    <div className="text-[11px] text-[#8a8b91]">Pengikut</div>
                  </button>
                  <button type="button" onClick={() => setLikesModalOpen(true)} className="text-left leading-tight">
                    <div className="font-extrabold tabular-nums">{formatCount(totalLikesReceived)}</div>
                    <div className="text-[11px] text-[#8a8b91]">Suka</div>
                  </button>
                </div>
              </div>

              <button type="button" onClick={() => setShowStoryCreator(true)} className="relative shrink-0 pt-5">
                <span className="absolute top-0 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-[#27272a] px-2.5 py-0.5 text-[10.5px] font-medium text-white shadow">
                  Ayo cerita
                </span>
                <Avatar initials={state.user_profile.avatar_initials} gradient={state.user_profile.avatar_color} size="xl" className="!h-[82px] !w-[82px] !text-2xl" />
                <span className="absolute right-0 bottom-0 flex h-[22px] w-[22px] items-center justify-center rounded-full bg-[#25f4ee] text-black ring-2 ring-black">
                  <span className="text-[14px] font-black leading-none">+</span>
                </span>
              </button>
            </div>

            {/* Bio & Hobby pill + Studio / Training pills */}
            <div className="space-y-2.5 px-4 pb-3">
              <button
                type="button"
                onClick={onOpenProfileEdit}
                className="inline-flex max-w-full items-center gap-1.5 rounded-lg bg-white/[0.08] px-3 py-1.5 text-[12px] text-white/90"
              >
                <span className="truncate">
                  {state.user_profile.bio || '+ Tambahkan bio'} · ♡ {state.user_profile.hobbies || 'Hobi saya adalah...'}
                </span>
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onOpenCommand('telemetry')}
                  className="flex h-[34px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-white/[0.09] text-[12.5px] font-bold text-white"
                >
                  <Sparkles className="h-3.5 w-3.5 text-[#25f4ee]" /> TikTok Studio
                </button>
                <button
                  type="button"
                  onClick={() => onOpenCommand('settings')}
                  className="flex h-[34px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-white/[0.09] text-[12.5px] font-bold text-white"
                >
                  <BookOpen className="h-3.5 w-3.5 text-[#face15]" /> Training & Buku
                </button>
              </div>
            </div>

            {/* 6-Icon Tab Bar (exact TikTok 2026 vid1 sheet_10: Posts / Stickers / Private+Archive / Reposts / Favorites / Liked) */}
            <div className="grid grid-cols-6 border-b border-white/[0.1]">
              {([
                { id: 'posts', icon: LayoutGrid },
                { id: 'stickers', icon: Smile },
                { id: 'private', icon: Lock },
                { id: 'reposted', icon: Repeat2 },
                { id: 'saved', icon: Bookmark },
                { id: 'liked', icon: Heart },
              ] as const).map((t) => {
                const Icon = t.icon;
                const active = profileTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setProfileTab(t.id)}
                    className={`relative flex items-center justify-center py-2.5 ${active ? 'text-white' : 'text-[#8a8b91]'}`}
                  >
                    <Icon className="h-[20px] w-[20px]" />
                    {active && <span className="absolute inset-x-3 bottom-0 h-[2px] rounded-full bg-white" />}
                  </button>
                );
              })}
            </div>

            {/* Favorites sub-tabs (vid1 sheet_13: Postingan / Koleksi / Suara / Efek) */}
            {profileTab === 'saved' && (
              <div className="flex items-center gap-4 overflow-x-auto no-scrollbar px-4 py-2.5 text-[12.5px] font-bold">
                {([
                  { id: 'postingan', label: `Postingan ${profilePosts.length}` },
                  { id: 'koleksi', label: 'Koleksi 0' },
                  { id: 'suara', label: `Suara ${savedSoundTitles.length}` },
                  { id: 'efek', label: 'Efek 0' },
                ] as const).map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setSavedSubTab(st.id)}
                    className={`shrink-0 ${savedSubTab === st.id ? 'text-white' : 'text-[#8a8b91]'}`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>
            )}

            {/* Stickers tab ("Stiker teratas 2026" — vid1 sheet_10) */}
            {profileTab === 'stickers' ? (
              <div className="px-4 py-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-[14px] font-bold">Stiker teratas 2026</p>
                    <p className="text-[11.5px] text-[#8a8b91]">{savedStickerCodes.length} stiker</p>
                  </div>
                  <span className="rounded-lg bg-white/[0.1] px-3 py-1 text-[11.5px] font-bold text-white/85">Tersimpan</span>
                </div>
                <div className="grid grid-cols-4 gap-2">
                  {savedStickerCodes.map((code) => {
                    const resolved = resolveAnimatedSticker(code);
                    if (!resolved) return null;
                    return (
                      <div key={code} className="flex aspect-square items-center justify-center rounded-xl bg-white/[0.06] p-1.5">
                        <img src={resolved.url} alt={resolved.label} className="h-full w-full object-contain" loading="lazy" />
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : profileTab === 'private' ? (
              <div className="grid grid-cols-3 gap-[1.5px] pt-[1.5px]">
                <button
                  type="button"
                  onClick={() => {
                    if (myOwnStories[0]) setActiveStoryId(myOwnStories[0].id);
                    else setShowStoryCreator(true);
                  }}
                  className="flex aspect-[3/4] flex-col items-center justify-center gap-2 bg-[#141416] p-3 text-center"
                >
                  <span className="flex h-11 w-11 items-center justify-center rounded-full bg-white/10 text-white">
                    <Sparkles className="h-5 w-5 text-[#25f4ee]" />
                  </span>
                  <span className="text-[11.5px] font-bold">Arsip Story</span>
                  <span className="text-[10px] text-[#8a8b91]">{myOwnStories.length} story</span>
                </button>
                {myOwnStories.map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setActiveStoryId(st.id)}
                    className={`relative aspect-[3/4] overflow-hidden bg-gradient-to-br ${st.bg_gradient}`}
                  >
                    {st.media_type === 'image' && st.media_url ? (
                      <img src={st.media_url} alt="" className="h-full w-full object-cover" />
                    ) : st.media_type === 'video' && st.media_url ? (
                      <video src={`${st.media_url}#t=0.4`} preload="metadata" muted className="h-full w-full object-cover" />
                    ) : (
                      <p className="flex h-full items-center justify-center p-2 text-center text-[11px] font-bold text-white line-clamp-3">
                        {st.caption || st.text}
                      </p>
                    )}
                    <span className="absolute bottom-1.5 left-1.5 inline-flex items-center gap-1 text-[10.5px] font-bold text-white drop-shadow">
                      <Play className="h-2.5 w-2.5 fill-white" /> {st.views_count}
                    </span>
                  </button>
                ))}
              </div>
            ) : profileTab === 'saved' && savedSubTab === 'suara' ? (
              <div className="px-4 py-2 space-y-2">
                {savedSoundTitles.length === 0 ? (
                  <p className="py-14 text-center text-[13px] text-[#8a8b91]">Belum ada suara tersimpan. Klik piringan audio di video lalu tekan Simpan.</p>
                ) : (
                  savedSoundTitles.map((title) => (
                    <button
                      key={title}
                      type="button"
                      onClick={() => setSoundPage({ title, url: null, author: 'Favorit' })}
                      className="flex w-full items-center gap-3 rounded-xl bg-white/[0.06] p-3 text-left"
                    >
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#fe2c55]/20 text-[#fe2c55]">
                        <Music className="h-5 w-5" />
                      </span>
                      <span className="min-w-0 flex-1 truncate text-[13.5px] font-bold">{title}</span>
                    </button>
                  ))
                )}
              </div>
            ) : profileTab === 'saved' && (savedSubTab === 'koleksi' || savedSubTab === 'efek') ? (
              <div className="py-16 text-center text-[13px] text-[#8a8b91]">Belum ada {savedSubTab} tersimpan.</div>
            ) : profilePosts.length === 0 ? (
              profileTab === 'posts' ? (
                <div className="px-4 py-6 space-y-3">
                  <p className="text-[13px] font-bold text-white/85">Lengkapi profilmu</p>
                  <div className="flex gap-2.5 overflow-x-auto no-scrollbar pb-2">
                    <div className="flex w-[210px] shrink-0 flex-col justify-between rounded-2xl border border-white/10 bg-[#18181b] p-4 space-y-3">
                      <p className="text-[13px] font-bold">Bagikan rutinitas harian Anda</p>
                      <button type="button" onClick={() => onOpenUpload('tiktoxin')} className="h-[34px] rounded-lg bg-[#fe2c55] text-[12.5px] font-bold text-white">
                        Unggah
                      </button>
                    </div>
                    <div className="flex w-[210px] shrink-0 flex-col justify-between rounded-2xl border border-white/10 bg-[#18181b] p-4 space-y-3">
                      <p className="text-[13px] font-bold">Atur nama & bio lokal</p>
                      <button type="button" onClick={onOpenProfileEdit} className="h-[34px] rounded-lg bg-white/[0.12] text-[12.5px] font-bold text-white">
                        Atur profil
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="py-16 text-center text-[13px] text-[#8a8b91]">Belum ada konten di tab ini.</div>
              )
            ) : (
              <div className="grid grid-cols-3 gap-[1.5px] pt-[1.5px]">
                {profilePosts.map((p) => {
                  const em = parseSocialEmbed(p.media_urls[0]);
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        const idx = posts.findIndex((x) => x.id === p.id);
                        if (idx >= 0) { pendingScrollIdxRef.current = idx; setActiveIndex(idx); }
                        setFeedTab('saran');
                        setSection('foryou');
                      }}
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
                          <p className="line-clamp-4 text-[11px] font-bold text-white">{p.title || p.caption}</p>
                        </div>
                      )}
                      <span className="absolute bottom-1.5 left-1.5 inline-flex items-center gap-1 text-[11px] font-bold text-white drop-shadow">
                        <Play className="h-2.5 w-2.5 fill-white" /> {formatCount(p.views_count)}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </main>
        ) : (
          <main className="flex-1 min-h-0 min-w-0 overflow-y-auto scroll-safe px-10 py-9 pb-10">
            <div className="mx-auto max-w-6xl space-y-7">
              <div className="flex items-start gap-7">
                <Avatar initials={state.user_profile.avatar_initials} gradient={state.user_profile.avatar_color} size="xl" className="!h-[164px] !w-[164px] !text-5xl" />
                <div className="space-y-3 pt-2">
                  <div className="flex items-baseline gap-3">
                    <h2 className="text-[28px] font-bold leading-none">{state.user_profile.display_name}</h2>
                    <span className="text-[16px] text-white/60">{state.user_profile.handle}</span>
                  </div>
                  <div className="flex gap-5 text-[15px]">
                    <button onClick={() => setFollowListTab('mengikuti')}><strong>{followedIds.length}</strong> <span className="text-white/60">Following</span></button>
                    <button onClick={() => setFollowListTab('pengikut')}><strong>{Math.max(followedIds.length, 8)}</strong> <span className="text-white/60">Followers</span></button>
                    <button onClick={() => setLikesModalOpen(true)}><strong>{totalLikesReceived}</strong> <span className="text-white/60">Likes</span></button>
                  </div>
                  <div className="flex items-center gap-2.5 pt-1">
                    <button onClick={onOpenProfileEdit} className="anim-btn-press h-[40px] rounded-xl bg-white/[0.1] px-5 text-[14px] font-semibold hover:bg-white/[0.16]">Edit profile</button>
                    <button onClick={() => onOpenUpload('tiktoxin')} className="h-[40px] rounded-xl bg-white/[0.1] px-5 text-[14px] font-semibold hover:bg-white/[0.16]">Upload video</button>
                    <button onClick={() => onOpenCommand('settings')} className="flex h-[40px] w-[40px] items-center justify-center rounded-full bg-white/[0.1] hover:bg-white/[0.16]" title="Settings">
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
                    className={`border-b-2 pb-2.5 transition ${profileTab === t.id ? 'border-white text-white' : 'border-transparent text-white/50 hover:text-white/80'}`}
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
                        if (idx >= 0) { pendingScrollIdxRef.current = idx; setActiveIndex(idx); }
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
        )
      )}

      {/* Coordinate Double-Tap Heart Burst Overlay */}
      {heartBursts.map((b) => (
        <div
          key={b.id}
          style={{ left: b.x, top: b.y, ['--r' as any]: `${b.rot}deg` }}
          className="animate-tt-heart-burst pointer-events-none fixed z-[65]"
        >
          <Heart className="h-[92px] w-[92px] fill-[#fe2c55] text-[#fe2c55] drop-shadow-[0_4px_20px_rgba(254,44,85,0.55)]" />
        </div>
      ))}

      <audio ref={bgAudioRef} loop />

      {/* Mobile Bottom 5-Tab Navigation Bar (exact f_007, hidden in DM Room & Comment Sheet!) */}
      {isMobile && !(section === 'messages' && mobileDmRoom) && !mobileShrunk && (
        <nav className="fixed bottom-0 left-0 right-0 z-40 flex min-h-[54px] items-center justify-around border-t border-white/[0.1] bg-black pt-1 pb-safe text-[#8a8b91]">
          <button
            type="button"
            onClick={() => {
              if (section === 'foryou' && feedTab === 'saran') handleRefreshFeed();
              else { setFeedTab('saran'); setSection('foryou'); }
            }}
            className={`flex flex-col items-center gap-0.5 text-[10px] font-semibold ${isFeedStage ? 'text-white' : ''}`}
          >
            <Home className={`h-[22px] w-[22px] ${isFeedStage ? 'fill-white text-white' : ''}`} />
            <span>Beranda</span>
          </button>

          <button
            type="button"
            onClick={() => { setFeedTab('komunitas'); setSection('explore'); }}
            className={`flex flex-col items-center gap-0.5 text-[10px] font-semibold ${isMobileKomunitas ? 'text-white' : ''}`}
          >
            <Compass className="h-[22px] w-[22px]" />
            <span>Jelajah</span>
          </button>

          <button
            type="button"
            onClick={() => onOpenUpload('tiktoxin')}
            className="active:scale-95 transition"
            aria-label="Unggah video"
          >
            <TikTokPlusPill />
          </button>

          <button
            type="button"
            onClick={() => { setSection('messages'); setMobileDmRoom(false); }}
            className={`relative flex flex-col items-center gap-0.5 text-[10px] font-semibold ${section === 'messages' || section === 'activity' ? 'text-white' : ''}`}
          >
            <TikTokInboxIcon active={section === 'messages' || section === 'activity'} className="h-[22px] w-[22px]" />
            <span>Kotak Masuk</span>
            {totalInboxBadge > 0 && (
              <span className="absolute -top-0.5 right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#fe2c55] px-1 text-[9px] font-bold text-white">
                {totalInboxBadge}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setSection('profile')}
            className={`flex flex-col items-center gap-0.5 text-[10px] font-semibold ${section === 'profile' ? 'text-white' : ''}`}
          >
            <User className={`h-[22px] w-[22px] ${section === 'profile' ? 'fill-white text-white' : ''}`} />
            <span>Profil</span>
          </button>
        </nav>
      )}

      {/* TikTok Story Viewer (variant="tiktok") */}
      {activeStoryId && (
        <StoryViewerModal
          variant="tiktok"
          stories={[...stories].sort((a, b) => Number(Boolean(a.seen_by_user)) - Number(Boolean(b.seen_by_user)))}
          initialStoryId={activeStoryId}
          userProfile={state.user_profile}
          onClose={() => setActiveStoryId(null)}
          onOpenSound={(st) => {
            setActiveStoryId(null);
            setSoundPage({
              title: st.music_title || 'Suara asli',
              url: st.music_url || null,
              author: st.persona?.display_name || state.user_profile.display_name,
            });
          }}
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
            if (isMobile) setMobileDmRoom(true);
            onRefreshChats();
          }}
        />
      )}

      <StoryCreatorModal
        open={showStoryCreator}
        app="tiktoxin"
        title="Buat Story TikToxin (Foto / Video / Lagu)"
        isDark={true}
        onClose={() => setShowStoryCreator(false)}
        onCreated={onRefreshStories}
      />

      {/* TikTok "Kirim ke" 3-Row Share Sheet */}
      <TikTokShareSheet
        post={shareSheetPost}
        threads={threads}
        personas={personas}
        onClose={() => setShareSheetPost(null)}
        onSharedToThread={() => onRefreshChats()}
        onOpenRepost={(p) =>
          onOpenRepost
            ? onOpenRepost({ type: 'post', id: p.id, app: 'tiktoxin', preview: p.title || p.caption })
            : interact(p, 'repost')
        }
        onOpenChatarsisShare={(p) => onSharePost(p)}
        onNotInterested={(p) => {
          setHiddenPostIds((prev) => [...prev, p.id]);
          onToast?.('Oke, postingan serupa akan dikurangi');
        }}
        onAddToStory={(p) => addPostToStory(p)}
        onToggleSave={(p) => interact(p, 'save')}
        onSwitchApp={onSwitchApp}
        onOpenCommand={onOpenCommand}
        onToast={onToast}
      />

      {/* TikTok Sound / Audio Page */}
      {soundPage && (
        <TikTokSoundPage
          musicTitle={soundPage.title}
          musicUrl={soundPage.url}
          authorName={soundPage.author}
          posts={posts}
          userProfile={state.user_profile}
          onClose={() => setSoundPage(null)}
          onSelectPost={(p) => {
            setSoundPage(null);
            const idx = posts.findIndex((x) => x.id === p.id);
            pendingScrollIdxRef.current = idx >= 0 ? idx : 0;
            setActiveIndex(idx >= 0 ? idx : 0);
            setFeedTab('saran');
            setSection('foryou');
          }}
          onPostToStory={async (snd) => {
            await api('/api/stories', {
              method: 'POST',
              body: JSON.stringify({
                app: 'tiktoxin',
                media_type: 'text',
                text: `♪ ${snd.title}`,
                caption: `Mendengarkan ${snd.title}`,
                music_title: snd.title,
                music_url: snd.url,
                bg_gradient: 'from-rose-950 via-zinc-950 to-black',
              }),
            }).catch(() => {});
            onRefreshStories();
            onToast?.('Suara dibagikan ke Story TikToxin');
            setSoundPage(null);
          }}
          onUseSound={() => {
            setSoundPage(null);
            onOpenUpload('tiktoxin');
          }}
          onToast={onToast}
        />
      )}

      {/* TikTok Following / Followers / Friends / Suggested Page */}
      {followListTab && (
        <TikTokFollowListPage
          initialTab={followListTab}
          userProfile={state.user_profile}
          personas={personas}
          followedIds={followedIds}
          onClose={() => setFollowListTab(null)}
          onToggleFollow={toggleFollowPersona}
          onOpenPersonaProfile={(id) => onOpenPersonaProfile?.(id)}
          onStartDm={(id) => startDmWithPersona(id)}
        />
      )}

      {/* Full-screen TikTok Search Overlay */}
      {mobileSearchOpen && (
        <div className="anim-fade-in fixed inset-0 z-[74] flex flex-col bg-black text-white pt-safe">
          <div className="flex items-center gap-2 border-b border-white/[0.08] px-3 py-2.5">
            <button type="button" onClick={() => setMobileSearchOpen(false)} className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-white/10">
              <ArrowLeft className="h-5 w-5" />
            </button>
            <div className="flex h-[38px] flex-1 items-center gap-2 rounded-lg bg-white/[0.09] px-3">
              <Search className="h-4 w-4 text-[#8a8b91]" />
              <input
                autoFocus
                value={mobileSearchQuery}
                onChange={(e) => setMobileSearchQuery(e.target.value)}
                placeholder="Cari video, topik, atau kreator..."
                className="flex-1 bg-transparent text-[13.5px] text-white placeholder-[#8a8b91] outline-none"
              />
              {mobileSearchQuery && (
                <button type="button" onClick={() => setMobileSearchQuery('')} className="text-[#8a8b91]">
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => {
                setSearch(mobileSearchQuery);
                setMobileSearchOpen(false);
                setFeedTab('komunitas');
                setSection('explore');
              }}
              className="px-2 text-[13.5px] font-bold text-[#fe2c55]"
            >
              Cari
            </button>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto scroll-safe px-4 py-3 pb-safe space-y-4">
            {searchResultsPersonas.length > 0 && (
              <div className="space-y-2">
                <p className="text-[12px] font-bold text-[#8a8b91]">Akun</p>
                {searchResultsPersonas.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => { setMobileSearchOpen(false); onOpenPersonaProfile?.(p.id); }}
                    className="flex w-full items-center gap-3 rounded-xl py-1 text-left hover:bg-white/[0.05]"
                  >
                    <Avatar initials={p.initials} gradient={p.avatar_gradient} size="sm" />
                    <div className="min-w-0">
                      <p className="truncate text-[13.5px] font-bold">{p.display_name}</p>
                      <p className="truncate text-[11.5px] text-[#8a8b91]">@{p.handle} · {p.archetype}</p>
                    </div>
                  </button>
                ))}
              </div>
            )}

            <div className="space-y-2">
              <p className="text-[12px] font-bold text-[#8a8b91]">Video Terkait</p>
              <div className="grid grid-cols-2 gap-2">
                {searchResultsPosts.slice(0, 12).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      const idx = posts.findIndex((x) => x.id === p.id);
                      pendingScrollIdxRef.current = idx >= 0 ? idx : 0;
                      setActiveIndex(idx >= 0 ? idx : 0);
                      setMobileSearchOpen(false);
                      setFeedTab('saran');
                      setSection('foryou');
                    }}
                    className="overflow-hidden rounded-xl bg-[#18181b] p-2.5 text-left space-y-1"
                  >
                    <p className="line-clamp-2 text-[12.5px] font-semibold leading-snug">{p.title || p.caption}</p>
                    <p className="text-[11px] text-[#8a8b91]">{formatCount(p.likes_count)} suka</p>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* LIVE Quick Hub Sheet (Switch apps / Refresh / Debates) */}
      {liveHubSheetOpen && (
        <div onClick={() => setLiveHubSheetOpen(false)} className="anim-fade-in fixed inset-0 z-[76] flex items-end justify-center bg-black/65">
          <div onClick={(e) => e.stopPropagation()} className="anim-slide-up w-full rounded-t-3xl border-t border-white/10 bg-[#18181b] p-4 pb-safe space-y-2">
            <div className="mx-auto mb-2 h-1 w-10 rounded-full bg-white/20" />
            <p className="px-2 text-[13px] font-bold text-white/75">Menu Cepat Dopamind</p>
            <button onClick={() => { setLiveHubSheetOpen(false); handleRefreshFeed(); }} className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-[14px] font-semibold hover:bg-white/10">
              <RefreshCw className="h-5 w-5 text-[#25f4ee]" /> Segarkan Feed TikToxin
            </button>
            <button onClick={() => { setLiveHubSheetOpen(false); onOpenCommand('mcp'); }} className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-[14px] font-semibold hover:bg-white/10">
              <Cpu className="h-5 w-5 text-[#face15]" /> Antrian MCP & Status AI
            </button>
            <button onClick={() => { setLiveHubSheetOpen(false); onSwitchApp('miragram'); }} className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-[14px] font-semibold hover:bg-white/10">
              <Camera className="h-5 w-5 text-[#fe2c55]" /> Pindah ke Miragram
            </button>
            <button onClick={() => { setLiveHubSheetOpen(false); onSwitchApp('chatarsis'); }} className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-[14px] font-semibold hover:bg-white/10">
              <Send className="h-5 w-5 text-emerald-400" /> Pindah ke Chatarsis
            </button>
            <button onClick={() => { setLiveHubSheetOpen(false); onSwitchApp('hub'); }} className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-[14px] font-semibold hover:bg-white/10">
              <LayoutGrid className="h-5 w-5 text-white/80" /> Kembali ke Launcher Hub
            </button>
          </div>
        </div>
      )}

      {/* Profile Hamburger Bottom Sheet Menu */}
      {profileMenuOpen && (
        <div onClick={() => setProfileMenuOpen(false)} className="anim-fade-in fixed inset-0 z-[76] flex items-end justify-center bg-black/65">
          <div onClick={(e) => e.stopPropagation()} className="anim-slide-up w-full rounded-t-3xl border-t border-white/10 bg-[#18181b] p-4 pb-safe space-y-1.5">
            <div className="mx-auto mb-2 h-1 w-10 rounded-full bg-white/20" />
            <button onClick={() => { setProfileMenuOpen(false); onOpenCommand('telemetry'); }} className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-[14px] font-semibold hover:bg-white/10">
              <Sparkles className="h-5 w-5 text-[#25f4ee]" /> Cermin Ego & Analitik
            </button>
            <button onClick={() => { setProfileMenuOpen(false); onOpenCommand('settings'); }} className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-[14px] font-semibold hover:bg-white/10">
              <BookOpen className="h-5 w-5 text-[#face15]" /> Training & Buku Psikologi
            </button>
            <button onClick={() => { setProfileMenuOpen(false); onOpenCommand('settings'); }} className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-[14px] font-semibold hover:bg-white/10">
              <SlidersHorizontal className="h-5 w-5 text-white/80" /> Pengaturan & OmniRoute
            </button>
            <button onClick={() => { setProfileMenuOpen(false); onOpenWrapped?.(); }} className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-[14px] font-semibold hover:bg-white/10">
              <Flame className="h-5 w-5 text-orange-400" /> Rekap Mingguan 3D
            </button>
            <div className="my-1 h-px bg-white/10" />
            <button onClick={() => { setProfileMenuOpen(false); onSwitchApp('miragram'); }} className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-[14px] font-semibold hover:bg-white/10">
              <Camera className="h-5 w-5 text-[#fe2c55]" /> Buka Miragram
            </button>
            <button onClick={() => { setProfileMenuOpen(false); onSwitchApp('chatarsis'); }} className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-[14px] font-semibold hover:bg-white/10">
              <Send className="h-5 w-5 text-emerald-400" /> Buka Chatarsis
            </button>
            <button onClick={() => { setProfileMenuOpen(false); onSwitchApp('hub'); }} className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-[14px] font-semibold hover:bg-white/10">
              <LayoutGrid className="h-5 w-5 text-white/75" /> Launcher Hub Dopamind
            </button>
          </div>
        </div>
      )}
      {/* "Total suka" Modal (exact TikTok 2026 vid1 sheet_13) */}
      {likesModalOpen && (
        <div onClick={() => setLikesModalOpen(false)} className="anim-fade-in fixed inset-0 z-[82] flex items-center justify-center bg-black/70 p-6 backdrop-blur-[2px]">
          <div onClick={(e) => e.stopPropagation()} className="anim-scale-in w-full max-w-[300px] overflow-hidden rounded-2xl border border-white/10 bg-[#1f1f23] p-6 text-center shadow-2xl space-y-3">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-tr from-[#25f4ee]/25 via-[#fe2c55]/30 to-[#fe2c55]/25">
              <Heart className="h-9 w-9 fill-[#fe2c55] text-[#fe2c55]" />
            </div>
            <h3 className="text-[17px] font-extrabold text-white">Total suka</h3>
            <p className="text-[13px] leading-snug text-[#8a8b91]">
              <strong className="text-white">{state.user_profile.handle}</strong> telah menerima total{' '}
              <strong className="text-white">{totalLikesReceived}</strong> suka di semua video
            </p>
            <button
              type="button"
              onClick={() => setLikesModalOpen(false)}
              className="mt-2 h-[40px] w-full rounded-xl bg-white/[0.12] text-[14px] font-bold text-white hover:bg-white/[0.2]"
            >
              OK
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
