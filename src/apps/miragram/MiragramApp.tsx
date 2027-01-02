import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Home, Clapperboard, Send, Search, Heart, PlusSquare, Menu, Plus,
  MessageCircle, Bookmark, Repeat2, MoreHorizontal, MoreVertical, Trash2,
  ChevronLeft, ChevronRight, ChevronDown, ChevronUp, SquarePen, X, Eye, Smile, Grid, Cpu, Sun, Moon,
  SlidersHorizontal, Info, Phone, Video, Mic, Image as ImageIcon, Sticker, LayoutGrid, ArrowLeft,
  Camera, PlusCircle, UserPlus, BookOpen, Music,
} from 'lucide-react';
import { api, countdownLabel, formatClock, formatCount, heatColor, heatLabel, timeAgo, uploadMediaFile } from '../../lib/api';
import { useIsMobile } from '../../lib/platform';
import type { AppKey, AppStateOverview, ChatMessage, ChatThread, NotificationItem, Persona, Post, PostComment, Story } from '../../lib/types';
import { Avatar, PersonaTag, StreakBadge } from '../../components/layout/Avatar';
import { MediaPicker, StickerBubble } from '../../components/media/MediaPickers';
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
  MiragramCommentSheet,
  MiragramFeedRepostConfirm,
  MiragramNewDmModal,
  MiragramRepostBubbleEditor,
  MiragramShareSheet,
} from './MiragramSheets';

interface MiragramAppProps {
  posts: Post[];
  allPostsIndex?: Post[];
  stories: Story[];
  personas: Persona[];
  threads: ChatThread[];
  notifications: NotificationItem[];
  state: AppStateOverview;
  focusTarget?: { app: 'tiktoxin' | 'miragram'; postId: string; openComments?: boolean; ts: number } | null;
  onClearFocusTarget?: () => void;
  onOpenInternalPost?: (postId: string, app?: 'tiktoxin' | 'miragram', openComments?: boolean) => void;
  onRefreshFeed?: () => void;
  registerBackHandler?: (fn: (() => boolean) | null) => void;
  onRefreshPosts: () => void;
  onRefreshStories: () => void;
  onRefreshChats: () => void;
  onOpenStreakModal?: (data: StreakModalPayload) => void;
  onOpenUpload: (app: 'tiktoxin' | 'miragram') => void;
  onSharePost: (post: Post) => void;
  onOpenRepost?: (t: { type: 'post' | 'story'; id: string; app: 'tiktoxin' | 'miragram' | 'chatarsis'; preview: string }) => void;
  onOpenPersonaProfile?: (personaId: string) => void;
  onSwitchApp: (app: AppKey) => void;
  onOpenCommand: (tab?: 'mcp' | 'telemetry' | 'personas' | 'settings') => void;
  onOpenProfileEdit: () => void;
  onToggleTheme: () => void;
  onToast?: (msg: string) => void;
  onReadAllNotifs: () => void;
}

type Section = 'home' | 'reels' | 'explore' | 'messages' | 'profile';

const MiragramGlyph: React.FC = () => <DopamindLogo brand="miragram" size="sm" />;

export const MiragramApp: React.FC<MiragramAppProps> = ({
  posts,
  allPostsIndex,
  stories,
  personas,
  threads,
  notifications,
  state,
  focusTarget,
  onClearFocusTarget,
  onOpenInternalPost,
  onRefreshFeed,
  registerBackHandler,
  onRefreshPosts,
  onRefreshStories,
  onRefreshChats,
  onOpenStreakModal,
  onOpenUpload,
  onSharePost,
  onOpenRepost,
  onOpenPersonaProfile,
  onSwitchApp,
  onOpenCommand,
  onOpenProfileEdit,
  onToggleTheme,
  onToast,
  onReadAllNotifs,
}) => {
  const isDark = state.theme === 'dark';
  const isMobile = useIsMobile();
  const [mobileDmRoom, setMobileDmRoom] = useState(false);
  const clearedDmRef = useRef<Record<string, number>>({});
  const feedMainRef = useRef<HTMLElement>(null);
  const reelsScrollRef = useRef<HTMLDivElement>(null);
  const reelSlideRefs = useRef<(HTMLElement | null)[]>([]);
  const pendingReelIdxRef = useRef<number | null>(null);

  const [section, setSection] = useState<Section>('home');
  const [homeFilter, setHomeFilter] = useState<'all' | 'following' | 'saved'>('all');
  const [homeDropOpen, setHomeDropOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [detailPostId, setDetailPostId] = useState<string | null>(null);
  const [activeStoryId, setActiveStoryId] = useState<string | null>(null);
  const [modalComment, setModalComment] = useState('');
  const [replyTo, setReplyTo] = useState<PostComment | null>(null);
  const modalCommentInputRef = useRef<HTMLInputElement>(null);
  const [popHeartId, setPopHeartId] = useState<string | null>(null);
  const [expandedCaps, setExpandedCaps] = useState<Record<string, boolean>>({});
  const [carouselIdx, setCarouselIdx] = useState<Record<string, number>>({});
  const [followedIds, setFollowedIds] = useState<string[]>(() => state.followed_personas || []);
  const [menuPostId, setMenuPostId] = useState<string | null>(null);
  const [profileTab, setProfileTab] = useState<'posts' | 'reels' | 'reposted' | 'saved'>('posts');
  const [showDiscover, setShowDiscover] = useState(true);
  const [dismissedPeople, setDismissedPeople] = useState<string[]>([]);
  const [showAddStory, setShowAddStory] = useState(false);
  const [composerKind, setComposerKind] = useState<'story' | 'note'>('story');
  const [showAllPeople, setShowAllPeople] = useState(false);
  const [newDmOpen, setNewDmOpen] = useState(false);

  // Reels & 2026 Sheet states
  const [activeReelIdx, setActiveReelIdx] = useState(0);
  const [reelsCommentOpen, setReelsCommentOpen] = useState(false);
  const [mobileCommentPost, setMobileCommentPost] = useState<Post | null>(null);
  const [shareSheetPost, setShareSheetPost] = useState<Post | null>(null);
  const [repostEditorPost, setRepostEditorPost] = useState<Post | null>(null);
  const [repostConfirmPost, setRepostConfirmPost] = useState<Post | null>(null);
  const [inlineToast, setInlineToast] = useState<{ postId: string; text: string; actionLabel?: string; action?: () => void } | null>(null);

  // Notes editing (DM & Profile)
  const [userNote, setUserNote] = useState(() => {
    try { return localStorage.getItem('dm_ig_note') || 'Vibe hari ini...'; } catch { return 'Vibe hari ini...'; }
  });
  const [editingNote, setEditingNote] = useState(false);
  const [noteDraft, setNoteDraft] = useState('');

  // DM state
  const [dmThreadId, setDmThreadId] = useState<string | null>(null);
  const [dmSearch, setDmSearch] = useState('');
  const [dmMessages, setDmMessages] = useState<ChatMessage[]>([]);
  const [dmDraft, setDmDraft] = useState('');
  const [dmPickerOpen, setDmPickerOpen] = useState(false);
  const [dmRecording, setDmRecording] = useState(false);
  const [modalEmojiOpen, setModalEmojiOpen] = useState(false);
  const dmFileRef = useRef<HTMLInputElement>(null);
  const dmListRef = useRef<HTMLDivElement>(null);
  const lastDmSnapRef = useRef<string>('');

  useEffect(() => {
    if (Array.isArray(state.followed_personas)) setFollowedIds(state.followed_personas);
  }, [state.followed_personas]);

  const followedSet = useMemo(() => new Set(followedIds), [followedIds]);

  const toggleFollowPersona = useCallback(async (personaId?: string | null) => {
    if (!personaId) return;
    setFollowedIds((prev) => (prev.includes(personaId) ? prev.filter((id) => id !== personaId) : [...prev, personaId]));
    try {
      const res = await api<{ followed_personas?: string[]; is_following?: boolean }>(
        `/api/personas/${encodeURIComponent(personaId)}/follow`,
        { method: 'POST' }
      );
      if (Array.isArray(res.followed_personas)) setFollowedIds(res.followed_personas);
      onToast?.(res.is_following ? 'Mengikuti' : 'Berhenti mengikuti');
    } catch {
      onToast?.('Gagal memperbarui ikuti');
    }
  }, [onToast]);

  const activeDmThread = useMemo(
    () => (dmThreadId ? threads.find((t) => t.id === dmThreadId) || null : null),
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

  useEffect(() => { setReplyTo(null); }, [detailPostId]);

  // Reels intersection observer
  const reelsPosts = useMemo(() => {
    const vids = posts.filter((p) => p.media_type === 'video' || Boolean(parseSocialEmbed(p.media_urls[0])));
    const rest = posts.filter((p) => !vids.some((v) => v.id === p.id));
    return [...vids, ...rest];
  }, [posts]);

  const currentReel = reelsPosts[Math.min(activeReelIdx, Math.max(0, reelsPosts.length - 1))] || null;

  const scrollToReel = useCallback((idx: number, behavior: ScrollBehavior = 'smooth') => {
    const clamped = Math.max(0, Math.min(Math.max(0, reelsPosts.length - 1), idx));
    setActiveReelIdx(clamped);
    const el = reelSlideRefs.current[clamped];
    if (el) el.scrollIntoView({ behavior, block: 'start' });
    else pendingReelIdxRef.current = clamped;
  }, [reelsPosts.length]);

  useEffect(() => {
    if (section !== 'reels' || !reelsScrollRef.current) return;
    if (pendingReelIdxRef.current !== null) {
      const target = pendingReelIdxRef.current;
      pendingReelIdxRef.current = null;
      window.requestAnimationFrame(() => reelSlideRefs.current[target]?.scrollIntoView({ behavior: 'auto', block: 'start' }));
    }
    const observer = new IntersectionObserver(
      (entries) => {
        let bestIdx = -1;
        let bestRatio = 0;
        for (const entry of entries) {
          if (entry.isIntersecting && entry.intersectionRatio > bestRatio) {
            const raw = Number((entry.target as HTMLElement).dataset.reelIdx);
            if (Number.isFinite(raw)) { bestIdx = raw; bestRatio = entry.intersectionRatio; }
          }
        }
        if (bestIdx >= 0 && bestRatio >= 0.55) setActiveReelIdx((p) => (p === bestIdx ? p : bestIdx));
      },
      { root: reelsScrollRef.current, threshold: [0.55, 0.75] }
    );
    reelSlideRefs.current.forEach((el) => { if (el) observer.observe(el); });
    return () => observer.disconnect();
  }, [section, reelsPosts.length]);

  // Keep mobileCommentPost synced with fresh post data when comments update
  const liveMobileCommentPost = useMemo(() => {
    if (!mobileCommentPost) return null;
    return posts.find((p) => p.id === mobileCommentPost.id) || mobileCommentPost;
  }, [posts, mobileCommentPost]);

  const homePosts = useMemo(() => {
    if (homeFilter === 'following') {
      const f = posts.filter((p) => p.author_persona_id && followedSet.has(p.author_persona_id));
      return f.length > 0 ? f : posts;
    }
    if (homeFilter === 'saved') return posts.filter((p) => p.saved === 1);
    return posts;
  }, [posts, homeFilter, followedSet]);

  const explorePosts = useMemo(() => {
    const base = allPostsIndex && allPostsIndex.length > posts.length ? allPostsIndex : posts;
    if (!searchQuery.trim()) return base;
    const q = searchQuery.toLowerCase();
    return base.filter((p) =>
      `${p.title} ${p.caption} ${p.domain_label} ${p.hashtags.join(' ')} ${p.author_persona?.handle || ''}`.toLowerCase().includes(q)
    );
  }, [allPostsIndex, posts, searchQuery]);

  const detailPost = useMemo(() => {
    if (!detailPostId) return null;
    return posts.find((p) => p.id === detailPostId) || allPostsIndex?.find((p) => p.id === detailPostId) || null;
  }, [posts, allPostsIndex, detailPostId]);

  const storyGroups = useMemo(() => groupStoriesByAuthor(stories), [stories]);
  const igUnread = notifications.filter((n) => n.app === 'miragram' && !n.read).length;
  const igDmUnread = state.counts.unread_by_app?.miragram ?? 0;

  const profilePosts = useMemo(() => {
    if (profileTab === 'posts') return posts.filter((p) => p.author_type === 'user');
    if (profileTab === 'reels') return reelsPosts.filter((p) => p.author_type === 'user' || p.user_liked === 1);
    if (profileTab === 'reposted') return posts.filter((p) => p.user_reposted === 1);
    return posts.filter((p) => p.saved === 1);
  }, [posts, reelsPosts, profileTab]);

  const discoverPeople = useMemo(
    () => personas.filter((p) => !dismissedPeople.includes(p.id)).slice(0, 10),
    [personas, dismissedPeople]
  );

  const showInlinePostToast = (postId: string, text: string, actionLabel?: string, action?: () => void) => {
    setInlineToast({ postId, text, actionLabel, action });
    window.setTimeout(() => setInlineToast((cur) => (cur?.postId === postId && cur.text === text ? null : cur)), 2800);
  };

  async function sendDmSticker(stickerId: string) {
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

  async function sendDmVoice(payload: VoiceNotePayload) {
    if (!activeDmThread) return;
    setDmRecording(false);
    await api(`/api/chats/${activeDmThread.id}/messages`, {
      method: 'POST',
      body: JSON.stringify({ media_type: 'audio', media_url: payload.url, transcript: payload.transcript }),
    });
    const res = await api<{ messages: ChatMessage[] }>(`/api/chats/${activeDmThread.id}/messages`);
    setDmMessages(res.messages);
    onRefreshChats();
  }

  async function sendDmMedia(file?: File) {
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

  async function sendDm(e: React.FormEvent) {
    e.preventDefault();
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

  async function startDmWithPersona(personaId: string) {
    const res = await api<{ thread_id: string }>('/api/chats/direct', {
      method: 'POST',
      body: JSON.stringify({ persona_id: personaId, app: 'miragram' }),
    });
    onRefreshChats();
    setDmThreadId(res.thread_id || `ig_thread_${personaId}`);
    setSection('messages');
    if (isMobile) setMobileDmRoom(true);
  }

  async function addPostToStory(post: Post) {
    try {
      const hasMedia = post.media_urls[0] && !parseSocialEmbed(post.media_urls[0]);
      await api('/api/stories', {
        method: 'POST',
        body: JSON.stringify({
          app: 'miragram',
          media_type: hasMedia ? (post.media_type === 'video' ? 'video' : 'image') : 'text',
          media_url: hasMedia ? post.media_urls[0] : null,
          text: post.title || post.caption.slice(0, 140),
          caption: (post.title || post.caption).slice(0, 160),
          music_title: post.music_title || '',
          music_url: post.music_url || null,
          bg_gradient: post.bg_gradient || 'from-slate-800 via-zinc-900 to-[#0c1014]',
        }),
      });
      onRefreshStories();
      onToast?.('Ditambahkan ke Cerita Anda');
    } catch {
      onToast?.('Gagal menambahkan ke cerita');
    }
  }

  async function interact(post: Post, action: 'like' | 'save' | 'repost') {
    await api(`/api/posts/${post.id}/interact`, {
      method: 'POST',
      body: JSON.stringify({ action }),
    });
    if (action === 'like' && !post.user_liked) {
      setPopHeartId(post.id);
      setTimeout(() => setPopHeartId(null), 750);
    }
    if (action === 'save') {
      showInlinePostToast(
        post.id,
        !post.saved ? 'Disimpan di Semua Postingan' : 'Dihapus dari Tersimpan',
        !post.saved ? 'Lihat' : undefined,
        () => { setProfileTab('saved'); setSection('profile'); }
      );
    }
    onRefreshPosts();
  }

  async function handleRepostTap(post: Post, isReels = false) {
    const already = Boolean(post.user_reposted);
    if (already) {
      setRepostEditorPost(post);
      return;
    }
    await interact(post, 'repost');
    if (isReels) {
      setRepostEditorPost(post);
    } else {
      showInlinePostToast(post.id, 'Diposting ulang', 'Urungkan', () => interact(post, 'repost'));
      setRepostConfirmPost(post);
    }
  }

  function startReplyToComment(comment: PostComment, postId?: string) {
    if (postId && !isMobile && detailPostId !== postId) setDetailPostId(postId);
    if (isMobile && postId) {
      const found = posts.find((p) => p.id === postId);
      if (found) setMobileCommentPost(found);
      return;
    }
    setReplyTo(comment);
    window.setTimeout(() => modalCommentInputRef.current?.focus(), 80);
  }

  async function likeComment(commentId: string) {
    await api(`/api/comments/${commentId}/like`, { method: 'POST' });
    onRefreshPosts();
  }

  async function sendStickerComment(stickerId: string) {
    if (!detailPost) return;
    setModalEmojiOpen(false);
    await api(`/api/posts/${detailPost.id}/comments`, {
      method: 'POST',
      body: JSON.stringify({
        body: `stk:${stickerId}`,
        parent_id: replyTo ? (replyTo.parent_id || replyTo.id) : null,
        reply_to_comment_id: replyTo?.id || null,
      }),
    });
    setReplyTo(null);
    onRefreshPosts();
  }

  function handleRefreshFeed() {
    setSection('home');
    setHomeFilter('all');
    setNotifOpen(false);
    setDetailPostId(null);
    feedMainRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
    onRefreshFeed?.();
  }

  useEffect(() => {
    if (!focusTarget || focusTarget.app !== 'miragram') return;
    setSection('home');
    setNotifOpen(false);
    if (isMobile) {
      const found = posts.find((p) => p.id === focusTarget.postId);
      if (found && focusTarget.openComments) setMobileCommentPost(found);
      else setDetailPostId(focusTarget.postId);
    } else {
      setDetailPostId(focusTarget.postId);
    }
    onClearFocusTarget?.();
  }, [focusTarget?.ts]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (detailPostId) setDetailPostId(null);
      else if (activeStoryId) setActiveStoryId(null);
      else if (showAllPeople) setShowAllPeople(false);
      else if (showAddStory) setShowAddStory(false);
      else if (shareSheetPost) setShareSheetPost(null);
      else if (repostEditorPost) setRepostEditorPost(null);
      else if (repostConfirmPost) setRepostConfirmPost(null);
      else if (newDmOpen) setNewDmOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [detailPostId, activeStoryId, showAllPeople, showAddStory, shareSheetPost, repostEditorPost, repostConfirmPost, newDmOpen]);

  // Layered Android back stack
  useEffect(() => {
    if (!registerBackHandler) return;
    registerBackHandler(() => {
      if (profileMenuOpen) { setProfileMenuOpen(false); return true; }
      if (homeDropOpen) { setHomeDropOpen(false); return true; }
      if (newDmOpen) { setNewDmOpen(false); return true; }
      if (repostEditorPost) { setRepostEditorPost(null); return true; }
      if (repostConfirmPost) { setRepostConfirmPost(null); return true; }
      if (shareSheetPost) { setShareSheetPost(null); return true; }
      if (mobileCommentPost) { setMobileCommentPost(null); return true; }
      if (reelsCommentOpen) { setReelsCommentOpen(false); return true; }
      if (modalEmojiOpen) { setModalEmojiOpen(false); return true; }
      if (dmPickerOpen) { setDmPickerOpen(false); return true; }
      if (moreOpen) { setMoreOpen(false); return true; }
      if (activeStoryId) { setActiveStoryId(null); return true; }
      if (showAddStory) { setShowAddStory(false); return true; }
      if (showAllPeople) { setShowAllPeople(false); return true; }
      if (detailPostId) { setDetailPostId(null); return true; }
      if (notifOpen) { setNotifOpen(false); return true; }
      if (mobileDmRoom) { setMobileDmRoom(false); return true; }
      if (section !== 'home') { setSection('home'); return true; }
      return false;
    });
    return () => registerBackHandler(null);
  }, [
    registerBackHandler, profileMenuOpen, homeDropOpen, newDmOpen, repostEditorPost,
    repostConfirmPost, shareSheetPost, mobileCommentPost, reelsCommentOpen, modalEmojiOpen,
    dmPickerOpen, moreOpen, activeStoryId, showAddStory, showAllPeople, detailPostId,
    notifOpen, mobileDmRoom, section,
  ]);

  async function submitModalComment(e: React.FormEvent) {
    e.preventDefault();
    if (!detailPost || !modalComment.trim()) return;
    const rawBody = modalComment.trim();
    const targetHandle = replyTo ? (replyTo.persona?.handle || state.user_profile.handle) : '';
    const finalBody =
      replyTo && replyTo.parent_id && targetHandle && !rawBody.startsWith('@')
        ? `@${targetHandle} ${rawBody}`
        : rawBody;
    await api(`/api/posts/${detailPost.id}/comments`, {
      method: 'POST',
      body: JSON.stringify({
        body: finalBody,
        parent_id: replyTo ? (replyTo.parent_id || replyTo.id) : null,
        reply_to_comment_id: replyTo?.id || null,
      }),
    });
    setModalComment('');
    setReplyTo(null);
    onRefreshPosts();
  }

  async function deletePost(postId: string) {
    if (!window.confirm('Hapus unggahan Miragram ini?')) return;
    await api(`/api/posts/${postId}`, { method: 'DELETE' });
    setMenuPostId(null);
    if (detailPostId === postId) setDetailPostId(null);
    onRefreshPosts();
  }

  const saveUserNote = (val: string) => {
    const next = val.trim() || 'Vibe hari ini...';
    setUserNote(next);
    try { localStorage.setItem('dm_ig_note', next); } catch {}
    setEditingNote(false);
  };

  const bgStyle: React.CSSProperties = {
    backgroundColor: 'var(--ig-primary-background)',
    color: 'var(--ig-primary-text)',
  };
  const reelsShrunk = isMobile && section === 'reels' && reelsCommentOpen && Boolean(currentReel);

  return (
    <div className="relative flex h-full w-full min-h-0 overflow-hidden" style={bgStyle}>
      {/* Desktop 72px Narrow Icon-Only Left Nav Rail */}
      {!isMobile && (
        <aside className="relative z-20 flex w-[72px] shrink-0 flex-col items-center justify-between py-6 border-r" style={{ borderColor: 'var(--ig-separator)' }}>
          <button
            onClick={handleRefreshFeed}
            className="flex h-[48px] w-[48px] items-center justify-center rounded-xl transition hover:bg-white/[0.08]"
            title="Segarkan feed Miragram"
          >
            <MiragramGlyph />
          </button>

          <nav className="flex flex-col items-center gap-1">
            {[
              { id: 'home', label: 'Home', icon: Home, active: section === 'home' && !notifOpen, onClick: () => { setSection('home'); setNotifOpen(false); } },
              { id: 'reels', label: 'Reels', icon: Clapperboard, active: section === 'reels' && !notifOpen, onClick: () => { setSection('reels'); setNotifOpen(false); } },
              { id: 'messages', label: 'Messages', icon: Send, badge: igDmUnread, active: section === 'messages', onClick: () => { setSection('messages'); setNotifOpen(false); } },
              { id: 'explore', label: 'Explore', icon: Search, active: section === 'explore' && !notifOpen, onClick: () => { setSection('explore'); setNotifOpen(false); } },
              {
                id: 'notif',
                label: 'Notifikasi',
                icon: Heart,
                dot: igUnread > 0,
                active: notifOpen,
                onClick: () => { setNotifOpen((v) => !v); if (igUnread > 0) onReadAllNotifs(); },
              },
              { id: 'profile', label: 'Profile', icon: null, active: section === 'profile' && !notifOpen, onClick: () => { setSection('profile'); setNotifOpen(false); } },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  onClick={item.onClick}
                  title={item.label}
                  className={`relative flex h-[48px] w-[48px] items-center justify-center rounded-xl transition ${
                    item.active ? 'bg-white/[0.08]' : 'hover:bg-white/[0.06]'
                  }`}
                >
                  {Icon ? (
                    <Icon className={`h-[24px] w-[24px] ${item.active && (item.id === 'home' || item.id === 'messages') ? 'fill-current' : ''}`} strokeWidth={item.active ? 2.4 : 1.9} />
                  ) : (
                    <div className={`rounded-full p-[1.5px] ${item.active ? 'ring-2 ring-white' : ''}`}>
                      <Avatar initials={state.user_profile.avatar_initials} gradient={state.user_profile.avatar_color} size="xs" className="!h-[24px] !w-[24px] !text-[9px]" />
                    </div>
                  )}
                  {item.dot && <span className="absolute top-[11px] right-[10px] h-[8px] w-[8px] rounded-full" style={{ backgroundColor: 'var(--ig-badge)' }} />}
                  {item.badge ? (
                    <span className="absolute top-[8px] right-[6px] flex h-[16px] min-w-[16px] items-center justify-center rounded-full px-1 text-[9px] font-bold text-white" style={{ backgroundColor: 'var(--ig-badge)' }}>
                      {item.badge}
                    </span>
                  ) : null}
                </button>
              );
            })}

            <button
              onClick={() => onOpenUpload('miragram')}
              title="Buat postingan"
              className="mt-6 flex h-[48px] w-[48px] items-center justify-center rounded-xl transition hover:bg-white/[0.08]"
            >
              <PlusSquare className="h-[24px] w-[24px]" strokeWidth={1.9} />
            </button>
          </nav>

          <div className="relative">
            <button onClick={() => setMoreOpen((v) => !v)} title="More" className="flex h-[48px] w-[48px] items-center justify-center rounded-xl transition hover:bg-white/[0.08]">
              <Menu className="h-[24px] w-[24px]" strokeWidth={2} />
            </button>
            {moreOpen && (
              <div className="anim-scale-in absolute bottom-14 left-0 z-40 w-[230px] rounded-2xl p-2 shadow-2xl border" style={{ backgroundColor: 'var(--ig-elevated-background)', borderColor: 'var(--ig-separator)' }}>
                <div className="px-3 py-2">
                  <p className="font-editorial text-2xl italic leading-none">Miragram</p>
                  <p className="mt-0.5 text-[10px]" style={{ color: 'var(--ig-secondary-text)' }}>Cermin realitas · Dopamind</p>
                </div>
                <div className="my-1 h-px" style={{ backgroundColor: 'var(--ig-separator)' }} />
                <button onClick={() => { setMoreOpen(false); onOpenCommand('mcp'); }} className="flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-[13px] font-medium hover:bg-white/[0.06]">
                  <span className="flex items-center gap-2.5"><Cpu className="h-4 w-4" /> Antrian MCP</span>
                  <span className="text-xs font-bold" style={{ color: 'var(--ig-link)' }}>{state.counts.pending_mcp}</span>
                </button>
                <button onClick={() => { setMoreOpen(false); onOpenCommand('telemetry'); }} className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-[13px] font-medium hover:bg-white/[0.06]">
                  <SlidersHorizontal className="h-4 w-4" /> Cermin Ego
                </button>
                <button onClick={() => { setMoreOpen(false); onToggleTheme(); }} className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-[13px] font-medium hover:bg-white/[0.06]">
                  {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />} Ganti tema
                </button>
                <div className="my-1 h-px" style={{ backgroundColor: 'var(--ig-separator)' }} />
                <button onClick={() => { setMoreOpen(false); onSwitchApp('hub'); }} className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-[13px] font-medium hover:bg-white/[0.06]">
                  <LayoutGrid className="h-4 w-4" /> Launcher Hub
                </button>
                <button onClick={() => { setMoreOpen(false); onSwitchApp('tiktoxin'); }} className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-[13px] font-medium hover:bg-white/[0.06]">
                  <Clapperboard className="h-4 w-4" /> Buka TikToxin
                </button>
                <button onClick={() => { setMoreOpen(false); onSwitchApp('chatarsis'); }} className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-[13px] font-medium hover:bg-white/[0.06]">
                  <Send className="h-4 w-4" /> Buka Chatarsis (WA)
                </button>
              </div>
            )}
          </div>
        </aside>
      )}

      {/* Notifikasi View (exact vid2 f_030: Unggulan + Lebih Lama + blue Ikuti buttons) */}
      {notifOpen && (
        <div
          className={`${isMobile ? 'fixed inset-0 z-50 w-full pt-safe pb-safe' : 'anim-slide-left z-30 min-h-0 w-[340px] shrink-0 border-r'} flex flex-col overflow-hidden`}
          style={{ backgroundColor: 'var(--ig-primary-background)', borderColor: 'var(--ig-separator)' }}
        >
          <div className="flex h-[52px] shrink-0 items-center gap-3 px-4 border-b" style={{ borderColor: 'var(--ig-separator)' }}>
            {isMobile && (
              <button onClick={() => setNotifOpen(false)} className="rounded-full p-1 hover:bg-white/10" aria-label="Kembali">
                <ArrowLeft className="h-5 w-5" />
              </button>
            )}
            <h2 className="text-[19px] font-bold">Notifikasi</h2>
            {!isMobile && (
              <button onClick={() => setNotifOpen(false)} className="ml-auto rounded-full p-1 opacity-75 hover:bg-white/10">
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
          <div className="flex-1 min-h-0 overflow-y-auto scroll-safe px-4 py-3 space-y-4">
            <div className="space-y-2.5">
              <p className="text-[13.5px] font-bold">Unggulan</p>
              {notifications.slice(0, 6).map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => {
                    setNotifOpen(false);
                    if (n.target_type === 'post' && n.target_id && onOpenInternalPost) {
                      onOpenInternalPost(n.target_id, n.app === 'tiktoxin' ? 'tiktoxin' : 'miragram', true);
                    } else if (n.app === 'chatarsis') {
                      onSwitchApp('chatarsis');
                    } else {
                      setSection('messages');
                      if (isMobile) setMobileDmRoom(true);
                    }
                  }}
                  className={`flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left transition hover:bg-white/[0.06] ${!n.read ? 'bg-white/[0.05]' : ''}`}
                >
                  <Avatar initials={n.persona?.initials || 'DM'} gradient={n.persona?.avatar_gradient} size="sm" className="!h-[42px] !w-[42px]" />
                  <div className="min-w-0 flex-1 text-[13px] leading-snug">
                    <p>{n.preview}</p>
                    <p className="mt-0.5 text-[11px]" style={{ color: 'var(--ig-tertiary-text)' }}>
                      {n.app} · {timeAgo(n.created_at)}
                    </p>
                  </div>
                </button>
              ))}

              {/* Suggested personas with blue #4a5df9 Ikuti buttons (f_030) */}
              {personas.slice(0, 4).map((p) => {
                const isF = followedSet.has(p.id);
                return (
                  <div key={p.id} className="flex items-center justify-between gap-3 py-1">
                    <button type="button" onClick={() => onOpenPersonaProfile?.(p.id)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                      <Avatar initials={p.initials} gradient={p.avatar_gradient} size="sm" className="!h-[42px] !w-[42px]" />
                      <div className="min-w-0 text-[12.5px] leading-snug">
                        <p className="truncate"><strong className="font-bold">{p.handle}</strong> ada di Miragram.</p>
                        <p className="truncate text-[11px]" style={{ color: 'var(--ig-secondary-text)' }}>Orang yang mungkin Anda kenal</p>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleFollowPersona(p.id)}
                      className={`h-[32px] shrink-0 rounded-lg px-4 text-[12.5px] font-bold transition ${
                        isF ? 'bg-[#25292e] text-white' : 'bg-[#4a5df9] text-white hover:brightness-110'
                      }`}
                    >
                      {isF ? 'Mengikuti' : 'Ikuti'}
                    </button>
                  </div>
                );
              })}
            </div>

            {notifications.length > 6 && (
              <div className="space-y-2 border-t pt-3" style={{ borderColor: 'var(--ig-separator)' }}>
                <p className="text-[13.5px] font-bold">Lebih Lama</p>
                {notifications.slice(6).map((n) => (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => {
                      setNotifOpen(false);
                      if (n.target_type === 'post' && n.target_id && onOpenInternalPost) {
                        onOpenInternalPost(n.target_id, n.app === 'tiktoxin' ? 'tiktoxin' : 'miragram', true);
                      }
                    }}
                    className="flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left hover:bg-white/[0.06]"
                  >
                    <Avatar initials={n.persona?.initials || 'DM'} gradient={n.persona?.avatar_gradient} size="sm" className="!h-[38px] !w-[38px]" />
                    <div className="min-w-0 flex-1 text-[12.5px]">
                      <p className="truncate">{n.preview}</p>
                      <p className="text-[11px]" style={{ color: 'var(--ig-tertiary-text)' }}>{timeAgo(n.created_at)}</p>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ---------- HOME FEED (f_001, sheet_01-03) ---------- */}
      {section === 'home' && (
        <main ref={feedMainRef} className={`flex flex-1 min-h-0 min-w-0 flex-col md:flex-row justify-start md:justify-center overflow-y-auto overflow-x-hidden scroll-safe ${isMobile ? 'px-0 pb-[calc(54px+var(--dm-safe-bottom))]' : 'px-6 py-6'}`}>
          {isMobile && (
            <header
              className="sticky top-0 z-20 flex w-full shrink-0 items-center justify-between px-4 backdrop-blur border-b"
              style={{
                paddingTop: 'var(--dm-safe-top)',
                minHeight: 'calc(50px + var(--dm-safe-top))',
                backgroundColor: isDark ? 'rgba(12,16,20,0.95)' : 'rgba(255,255,255,0.95)',
                borderColor: 'var(--ig-separator)',
              }}
            >
              <button type="button" onClick={() => onOpenUpload('miragram')} aria-label="Buat postingan">
                <Plus className="h-[25px] w-[25px] stroke-[2]" />
              </button>

              <div className="relative">
                <button
                  type="button"
                  onClick={() => setHomeDropOpen((v) => !v)}
                  className="inline-flex items-center gap-1 font-editorial text-[26px] italic tracking-tight active:opacity-75"
                >
                  <span>Miragram</span>
                  <ChevronDown className="h-4 w-4 opacity-75" />
                </button>
                {homeDropOpen && (
                  <div
                    className="anim-scale-in absolute left-1/2 top-10 z-40 w-[196px] -translate-x-1/2 overflow-hidden rounded-2xl border p-1.5 shadow-2xl"
                    style={{ backgroundColor: 'var(--ig-elevated-background)', borderColor: 'var(--ig-separator)' }}
                  >
                    {([
                      { id: 'all', label: 'Beranda' },
                      { id: 'following', label: 'Mengikuti' },
                      { id: 'saved', label: 'Favorit' },
                    ] as const).map((opt) => (
                      <button
                        key={opt.id}
                        onClick={() => { setHomeFilter(opt.id); setHomeDropOpen(false); }}
                        className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-[13px] font-semibold hover:bg-white/[0.08] ${homeFilter === opt.id ? 'text-[#708dff]' : ''}`}
                      >
                        <span>{opt.label}</span>
                        {homeFilter === opt.id && <span className="h-1.5 w-1.5 rounded-full bg-[#708dff]" />}
                      </button>
                    ))}
                    <div className="my-1 h-px" style={{ backgroundColor: 'var(--ig-separator)' }} />
                    <button onClick={() => { setHomeDropOpen(false); onSwitchApp('tiktoxin'); }} className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-[12.5px] hover:bg-white/[0.08]">
                      <Clapperboard className="h-3.5 w-3.5 text-[#fe2c55]" /> TikToxin
                    </button>
                    <button onClick={() => { setHomeDropOpen(false); onSwitchApp('chatarsis'); }} className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-[12.5px] hover:bg-white/[0.08]">
                      <Send className="h-3.5 w-3.5 text-emerald-400" /> Chatarsis
                    </button>
                    <button onClick={() => { setHomeDropOpen(false); onSwitchApp('hub'); }} className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-[12.5px] hover:bg-white/[0.08]">
                      <LayoutGrid className="h-3.5 w-3.5" /> Launcher Hub
                    </button>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => { setNotifOpen(true); if (igUnread > 0) onReadAllNotifs(); }}
                className="relative"
                aria-label="Notifikasi"
              >
                <Heart className="h-[23px] w-[23px]" />
                {igUnread > 0 && <span className="absolute -top-0.5 -right-0.5 h-2 w-2 rounded-full" style={{ backgroundColor: 'var(--ig-badge)' }} />}
              </button>
            </header>
          )}

          <div className={`flex w-full min-w-0 max-w-[1000px] justify-center gap-8 xl:gap-[90px] ${isMobile ? 'pt-2 px-0' : ''}`}>
            <div className={`${isMobile ? 'w-full min-w-0 pb-16' : 'w-full max-w-[470px] shrink-0 pb-16'} space-y-5`}>
              {/* Stories Strip (f_001: 68px circles, "Cerita Anda" w/ white + badge) */}
              <div className={`flex items-center gap-3.5 overflow-x-auto pb-2 no-scrollbar ${isMobile ? 'px-3' : ''}`}>
                <button onClick={() => setShowAddStory(true)} className="flex shrink-0 flex-col items-center gap-1">
                  <div className="relative">
                    <Avatar initials={state.user_profile.avatar_initials} gradient={state.user_profile.avatar_color} size="lg" className="!h-[66px] !w-[66px] !text-lg" />
                    <span className="absolute right-0 bottom-0 flex h-[22px] w-[22px] items-center justify-center rounded-full border-2 bg-white text-[14px] font-bold text-black" style={{ borderColor: 'var(--ig-primary-background)' }}>
                      +
                    </span>
                  </div>
                  <span className="w-[70px] truncate text-center text-[11px]" style={{ color: 'var(--ig-secondary-text)' }}>
                    Cerita Anda
                  </span>
                </button>
                {storyGroups.map((g) => {
                  const first = g.stories.find((x) => !x.seen_by_user) || g.stories[0];
                  const isSeen = !g.hasUnseen && g.author_type === 'persona';
                  const isCF = g.hasCloseFriends;
                  return (
                    <button
                      key={g.authorKey}
                      onClick={() => setActiveStoryId(first.id)}
                      className={`anim-btn-press flex shrink-0 flex-col items-center gap-1 transition ${isSeen ? 'opacity-55 hover:opacity-90' : ''}`}
                    >
                      <div className={`relative ${isSeen ? 'rounded-full p-[2px] ring-2 ring-zinc-500/60' : isCF ? 'rounded-full p-[2px] ring-2 ring-[#21c063]' : ''}`}>
                        <Avatar
                          initials={g.persona?.initials || state.user_profile.avatar_initials}
                          gradient={g.persona?.avatar_gradient || state.user_profile.avatar_color}
                          size="lg"
                          ring={!isSeen && g.hasUnseen && !isCF}
                          className="!h-[64px] !w-[64px]"
                        />
                        {g.stories.length > 1 && (
                          <span className="absolute -right-0.5 -bottom-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#4a5df9] px-1 text-[9px] font-black text-white ring-2 ring-[#0c1014]">
                            {g.stories.length}
                          </span>
                        )}
                      </div>
                      <span className="w-[70px] truncate text-center text-[11px]" style={{ color: isSeen ? 'var(--ig-secondary-text)' : 'var(--ig-primary-text)' }}>
                        {g.author_type === 'user' ? 'kamu' : g.persona?.handle || g.persona?.display_name}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Feed Posts */}
              {homePosts.map((post) => {
                const idx = carouselIdx[post.id] || 0;
                const media = post.media_urls[idx];
                const authorId = post.author_type === 'persona' ? post.author_persona_id : null;
                const authorHandle = post.author_type === 'persona' ? post.author_persona?.handle : state.user_profile.handle;
                const authorFollowed = authorId ? followedSet.has(authorId) : false;
                const expanded = expandedCaps[post.id];
                const toastForPost = inlineToast?.postId === post.id ? inlineToast : null;

                return (
                  <article key={post.id} className="border-b pb-4" style={{ borderColor: 'var(--ig-separator)' }}>
                    <div className={`mb-2.5 flex items-center justify-between ${isMobile ? 'px-3' : 'px-1'}`}>
                      <button
                        type="button"
                        onClick={() => authorId && onOpenPersonaProfile?.(authorId)}
                        className="flex items-center gap-2.5 min-w-0 text-left hover:opacity-85"
                      >
                        <Avatar
                          initials={post.author_type === 'persona' ? post.author_persona?.initials || 'AG' : state.user_profile.avatar_initials}
                          gradient={post.author_type === 'persona' ? post.author_persona?.avatar_gradient : state.user_profile.avatar_color}
                          size="sm"
                          ring={post.ego_heat >= 75}
                          className="!h-[34px] !w-[34px] !text-[11px]"
                        />
                        <div className="min-w-0 leading-tight">
                          <div className="flex items-center gap-1.5">
                            <span className="text-[13.5px] font-bold">{authorHandle}</span>
                            <span className="text-[12px]" style={{ color: 'var(--ig-secondary-text)' }}>• {timeAgo(post.created_at)}</span>
                          </div>
                          <p className="truncate text-[11.5px]" style={{ color: 'var(--ig-secondary-text)' }}>
                            {post.music_title ? `♪ ${post.music_title}` : post.domain_label}
                          </p>
                        </div>
                      </button>

                      <div className="relative flex items-center gap-2">
                        {authorId ? (
                          <button
                            onClick={() => toggleFollowPersona(authorId)}
                            className="h-[30px] rounded-lg px-3 text-[12.5px] font-bold transition hover:opacity-90"
                            style={{ backgroundColor: 'var(--ig-secondary-background)', color: 'var(--ig-primary-text)' }}
                          >
                            {authorFollowed ? 'Mengikuti' : 'Ikuti'}
                          </button>
                        ) : state.spoiler_tags ? (
                          <button
                            onClick={() => onOpenCommand('telemetry')}
                            className="h-[30px] rounded-lg px-3 text-[12px] font-bold"
                            style={{ backgroundColor: 'var(--ig-secondary-background)', color: post.ego_heat >= 75 ? '#ff7b89' : 'var(--ig-primary-text)' }}
                          >
                            {heatLabel(post.ego_heat)}
                          </button>
                        ) : null}
                        <button onClick={() => setMenuPostId(menuPostId === post.id ? null : post.id)} className="p-1 opacity-85 hover:opacity-100">
                          <MoreVertical className="h-5 w-5" />
                        </button>
                        {menuPostId === post.id && (
                          <div className="absolute top-9 right-0 z-20 w-44 rounded-2xl border p-1.5 text-xs shadow-xl" style={{ backgroundColor: 'var(--ig-elevated-background)', borderColor: 'var(--ig-separator)' }}>
                            <button onClick={() => { if (isMobile) setMobileCommentPost(post); else setDetailPostId(post.id); setMenuPostId(null); }} className="flex w-full items-center gap-2 rounded-xl px-3 py-2 hover:bg-white/[0.06]">
                              <Eye className="h-3.5 w-3.5" /> Detail & Komentar
                            </button>
                            <button onClick={() => { handleRepostTap(post, false); setMenuPostId(null); }} className="flex w-full items-center gap-2 rounded-xl px-3 py-2 hover:bg-white/[0.06]">
                              <Repeat2 className="h-3.5 w-3.5" /> {post.user_reposted ? 'Edit Repost' : 'Repost'}
                            </button>
                            {post.author_type === 'user' && (
                              <button onClick={() => deletePost(post.id)} className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-rose-400 hover:bg-rose-500/10">
                                <Trash2 className="h-3.5 w-3.5" /> Hapus
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Media Frame + inline save/repost toast */}
                    <div className="relative">
                      {(() => {
                        const embed = parseSocialEmbed(media);
                        if (embed) {
                          return (
                            <div
                              onDoubleClick={() => interact(post, 'like')}
                              className={`relative w-full overflow-hidden bg-[#141517] ${isMobile ? 'border-y' : 'rounded-2xl border'}`}
                              style={{ borderColor: 'var(--ig-separator)' }}
                            >
                              <EmbedPlayer embed={embed} aspectRatio={post.aspect_ratio} mode="feed" />
                              {popHeartId === post.id && (
                                <div className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2">
                                  <Heart className="h-24 w-24 animate-heart-pop fill-white text-white drop-shadow-2xl" />
                                </div>
                              )}
                            </div>
                          );
                        }
                        return (
                          <div
                            onDoubleClick={() => interact(post, 'like')}
                            className={`relative flex items-center justify-center overflow-hidden bg-black ${isMobile ? 'border-y' : 'rounded-2xl border'} ${
                              post.aspect_ratio === '1:1' ? 'aspect-square' : post.aspect_ratio === '4:5' ? 'aspect-[4/5]' : post.aspect_ratio === '4:3' ? 'aspect-[4/3]' : post.aspect_ratio === '9:16' ? 'aspect-[9/16] max-h-[640px] mx-auto' : post.aspect_ratio === '16:9' ? 'aspect-video' : ''
                            }`}
                            style={{ borderColor: 'var(--ig-separator)' }}
                          >
                            {post.media_type === 'video' && media ? (
                              <video src={media} controls loop playsInline className={!post.aspect_ratio || post.aspect_ratio === 'auto' ? 'max-h-[680px] w-full h-auto object-contain bg-black' : 'h-full w-full object-cover'} />
                            ) : (post.media_type === 'image' || post.media_type === 'carousel') && media ? (
                              <div className="relative flex w-full items-center justify-center">
                                <img src={media} alt={post.title} className={!post.aspect_ratio || post.aspect_ratio === 'auto' ? 'max-h-[680px] w-full h-auto object-contain bg-black' : 'h-full w-full object-cover'} />
                                {post.media_urls.length > 1 && (
                                  <>
                                    <span className="absolute top-3 right-3 rounded-full bg-black/65 px-2 py-0.5 text-[11px] font-bold text-white">
                                      {idx + 1}/{post.media_urls.length}
                                    </span>
                                    <button onClick={() => setCarouselIdx((p) => ({ ...p, [post.id]: Math.max(0, (p[post.id] || 0) - 1) }))} className="absolute top-1/2 left-2 -translate-y-1/2 rounded-full bg-black/60 p-1 text-white">
                                      <ChevronLeft className="h-4 w-4" />
                                    </button>
                                    <button onClick={() => setCarouselIdx((p) => ({ ...p, [post.id]: Math.min(post.media_urls.length - 1, (p[post.id] || 0) + 1) }))} className="absolute top-1/2 right-2 -translate-y-1/2 rounded-full bg-black/60 p-1 text-white">
                                      <ChevronRight className="h-4 w-4" />
                                    </button>
                                  </>
                                )}
                              </div>
                            ) : (
                              <div className={`flex aspect-square w-full flex-col items-center justify-center bg-gradient-to-br p-10 text-center ${post.bg_gradient}`}>
                                {post.title && <h3 className="text-2xl font-bold text-white">{post.title}</h3>}
                                <p className="mt-3 text-sm leading-relaxed text-zinc-200">{post.caption}</p>
                              </div>
                            )}
                            {popHeartId === post.id && (
                              <div className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2">
                                <Heart className="h-24 w-24 animate-heart-pop fill-white text-white drop-shadow-2xl" />
                              </div>
                            )}
                          </div>
                        );
                      })()}

                      {toastForPost && (
                        <div className="anim-slide-up absolute inset-x-3 bottom-3 z-20 flex items-center justify-between rounded-xl bg-[#212328]/95 px-3.5 py-2 text-[12px] text-white shadow-xl backdrop-blur">
                          <span className="font-semibold">{toastForPost.text}</span>
                          {toastForPost.actionLabel && (
                            <button type="button" onClick={toastForPost.action} className="font-bold text-[#708dff]">
                              {toastForPost.actionLabel}
                            </button>
                          )}
                        </div>
                      )}
                    </div>

                    {/* 2026 Action Row with inline counts */}
                    <div className={`mt-2.5 flex items-center justify-between ${isMobile ? 'px-3' : 'px-0.5'}`}>
                      <div className="flex items-center gap-4">
                        <button onClick={() => interact(post, 'like')} className="inline-flex items-center gap-1.5 transition hover:opacity-75">
                          <Heart className={`h-[24px] w-[24px] ${post.user_liked ? 'fill-[#ff3040] text-[#ff3040]' : ''}`} strokeWidth={1.8} />
                          {post.likes_count > 0 && <span className="text-[13.5px] font-semibold tabular-nums">{formatCount(post.likes_count)}</span>}
                        </button>
                        <button
                          onClick={() => (isMobile ? setMobileCommentPost(post) : setDetailPostId(post.id))}
                          className="inline-flex items-center gap-1.5 transition hover:opacity-75"
                          title="Komentar"
                        >
                          <MessageCircle className="h-[24px] w-[24px]" strokeWidth={1.8} />
                          {post.comments_count > 0 && <span className="text-[13.5px] font-semibold tabular-nums">{formatCount(post.comments_count)}</span>}
                        </button>
                        <button
                          onClick={() => handleRepostTap(post, false)}
                          className="inline-flex items-center gap-1.5 transition hover:opacity-75"
                          title="Posting ulang"
                        >
                          <Repeat2 className={`h-[24px] w-[24px] ${post.user_reposted ? 'text-[#21c063]' : ''}`} strokeWidth={1.9} />
                          {post.reposts_count > 0 && <span className={`text-[13.5px] font-semibold tabular-nums ${post.user_reposted ? 'text-[#21c063]' : ''}`}>{formatCount(post.reposts_count)}</span>}
                        </button>
                        <button onClick={() => setShareSheetPost(post)} className="inline-flex items-center gap-1.5 transition hover:opacity-75" title="Bagikan">
                          <Send className="h-[22px] w-[22px]" strokeWidth={1.8} />
                          {post.shares_count > 0 && <span className="text-[13.5px] font-semibold tabular-nums">{formatCount(post.shares_count)}</span>}
                        </button>
                      </div>
                      <button onClick={() => interact(post, 'save')} className="transition hover:opacity-75">
                        <Bookmark className={`h-[23px] w-[23px] ${post.saved ? 'fill-current' : ''}`} strokeWidth={1.8} />
                      </button>
                    </div>

                    {/* Caption */}
                    <div className={`mt-2 text-[13.5px] leading-snug ${isMobile ? 'px-3' : 'px-0.5'}`}>
                      <strong className="mr-1.5 font-bold">{authorHandle}</strong>
                      <span className={expanded ? '' : 'line-clamp-2'}>{post.caption}</span>
                      {post.caption.length > 90 && (
                        <button onClick={() => setExpandedCaps((prev) => ({ ...prev, [post.id]: !prev[post.id] }))} className="ml-1 text-[12.5px]" style={{ color: 'var(--ig-secondary-text)' }}>
                          {expanded ? 'ringkas' : 'selengkapnya'}
                        </button>
                      )}
                    </div>

                    {post.latest_repost && (
                      <button
                        onClick={() => onOpenRepost ? onOpenRepost({ type: 'post', id: post.id, app: 'miragram', preview: post.title || post.caption }) : setRepostEditorPost(post)}
                        className={`mt-1.5 inline-flex max-w-[calc(100%-24px)] items-center gap-1.5 rounded-full border border-[#7c3aed]/40 bg-[#7c3aed]/12 px-2.5 py-0.5 text-[11.5px] hover:bg-[#7c3aed]/20 ${isMobile ? 'mx-3' : ''}`}
                      >
                        <Repeat2 className="h-3 w-3 shrink-0 text-[#a78bfa]" />
                        <span className="truncate">
                          <strong>{post.latest_repost.author_name}:</strong> {post.latest_repost.note || 'memposting ulang'}
                        </span>
                      </button>
                    )}

                    <div className={`mt-1 flex flex-wrap items-center gap-3 text-[12px] ${isMobile ? 'px-3' : 'px-0.5'}`} style={{ color: 'var(--ig-secondary-text)' }}>
                      <span>{formatCount(post.views_count)} tayangan</span>
                      {post.comments_count > 0 && (
                        <button onClick={() => (isMobile ? setMobileCommentPost(post) : setDetailPostId(post.id))} className="hover:underline">
                          Lihat semua {post.comments_count} komentar
                        </button>
                      )}
                      {state.spoiler_tags && post.scheduled_count > 0 && post.next_delivery_at && (
                        <span className="text-amber-300">{post.scheduled_count} reaksi · {countdownLabel(post.next_delivery_at)}</span>
                      )}
                    </div>

                    {post.comments.filter((c) => !c.parent_id).length > 0 && (
                      <div className={`mt-1.5 space-y-1 ${isMobile ? 'px-3' : 'px-0.5'}`}>
                        {post.comments.filter((c) => !c.parent_id).slice(0, 2).map((c) => (
                          <div key={c.id} className="flex items-start justify-between gap-2 text-[13px] leading-snug">
                            <div className="min-w-0 flex-1">
                              <button type="button" onClick={() => c.persona_id && onOpenPersonaProfile?.(c.persona_id)} className="mr-1.5 font-semibold hover:underline">
                                {c.persona?.handle || state.user_profile.handle}
                              </button>
                              <RichMessageBody text={c.body} postsIndex={allPostsIndex || posts} onOpenInternalPost={onOpenInternalPost} compact className="inline-block align-top" />
                            </div>
                            <button type="button" onClick={() => startReplyToComment(c, post.id)} className="shrink-0 text-[11.5px] font-semibold opacity-70 hover:opacity-100" style={{ color: 'var(--ig-secondary-text)' }}>
                              Balas
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>

            {/* Desktop Right Sidebar */}
            <aside className="hidden w-[300px] shrink-0 pt-3 xl:block">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <Avatar initials={state.user_profile.avatar_initials} gradient={state.user_profile.avatar_color} size="md" className="!h-[44px] !w-[44px]" />
                  <div className="leading-tight">
                    <p className="text-[14px] font-semibold">{state.user_profile.handle}</p>
                    <p className="text-[13px]" style={{ color: 'var(--ig-secondary-text)' }}>{state.user_profile.display_name}</p>
                  </div>
                </div>
                <button onClick={() => onOpenCommand('telemetry')} className="text-[12px] font-semibold hover:opacity-80" style={{ color: 'var(--ig-link)' }}>
                  Cermin
                </button>
              </div>
              <div className="mt-6 mb-3 flex items-center justify-between text-[13px]">
                <span className="font-semibold" style={{ color: 'var(--ig-secondary-text)' }}>Disarankan untuk Anda</span>
                <button onClick={() => setShowAllPeople(true)} className="text-[12px] font-semibold hover:opacity-75">Lihat semua ({personas.length})</button>
              </div>
              <div className="space-y-3">
                {personas.slice(0, 5).map((p, idx) => (
                  <div key={p.id} className="flex items-center justify-between gap-2">
                    <button type="button" onClick={() => onOpenPersonaProfile?.(p.id)} className="flex items-center gap-3 min-w-0 text-left hover:opacity-85">
                      <Avatar initials={p.initials} gradient={p.avatar_gradient} size="sm" className="!h-[36px] !w-[36px] !text-[11px]" />
                      <div className="min-w-0 leading-tight">
                        <p className="truncate text-[13px] font-semibold">{p.handle}</p>
                        <p className="truncate text-[11px]" style={{ color: 'var(--ig-secondary-text)' }}>{idx % 2 === 0 ? 'Disarankan' : 'Mengikuti Anda'}</p>
                      </div>
                    </button>
                    <button onClick={() => toggleFollowPersona(p.id)} className="text-[12px] font-semibold" style={{ color: followedSet.has(p.id) ? 'var(--ig-secondary-text)' : 'var(--ig-link)' }}>
                      {followedSet.has(p.id) ? 'Mengikuti' : 'Ikuti'}
                    </button>
                  </div>
                ))}
              </div>
              <div className="mt-7 space-y-2 text-[11px] leading-relaxed" style={{ color: 'var(--ig-tertiary-text)' }}>
                <p>Tentang · Bantuan · Privasi · Ketentuan · Bahasa</p>
                <p>© 2026 MIRAGRAM</p>
              </div>
            </aside>
          </div>
        </main>
      )}

      {/* ---------- NATIVE REELS FEED (vid2 f_056, f_067, f_090, f_092) ---------- */}
      {section === 'reels' && (
        <main className={`relative flex min-h-0 min-w-0 flex-1 overflow-hidden bg-black text-white ${isMobile ? `flex-col ${reelsShrunk ? 'pb-0' : 'pb-[calc(52px+var(--dm-safe-bottom))]'}` : 'items-center justify-center p-4 gap-5'}`}>
          <div className={`relative flex min-h-0 overflow-hidden transition-[height] duration-300 ease-out ${isMobile ? (reelsShrunk ? 'h-[38%] w-full shrink-0' : 'h-full w-full') : 'h-full w-full max-w-[460px] rounded-2xl border border-white/10 shadow-2xl'}`}>
            {/* Floating Reels Top Bar */}
            {!reelsShrunk && (
              <div className="pointer-events-none absolute inset-x-0 top-0 z-30 flex items-center justify-between px-4 pt-safe">
                <button type="button" onClick={() => setSection('home')} className="pointer-events-auto mt-2 inline-flex items-center gap-1 text-[21px] font-extrabold text-white drop-shadow">
                  <span>Reels</span>
                  <ChevronDown className="h-4 w-4" />
                </button>
                <div className="pointer-events-auto mt-2 flex -space-x-2">
                  {storyGroups.slice(0, 3).map((g) => {
                    const first = g.stories[0];
                    return (
                      <button key={g.authorKey} onClick={() => setActiveStoryId(first.id)} className="rounded-full ring-2 ring-black">
                        <Avatar initials={g.persona?.initials || state.user_profile.avatar_initials} gradient={g.persona?.avatar_gradient || state.user_profile.avatar_color} size="xs" className="!h-7 !w-7 !text-[9px]" />
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div
              ref={reelsScrollRef}
              className={`h-full w-full snap-y snap-mandatory no-scrollbar scroll-safe ${reelsShrunk ? 'overflow-hidden' : 'overflow-y-auto'}`}
              style={{ touchAction: reelsShrunk ? 'none' : 'pan-y' }}
            >
              {reelsPosts.map((post, rIdx) => {
                const isActive = rIdx === activeReelIdx;
                const em = parseSocialEmbed(post.media_urls[0]);
                const authorId = post.author_type === 'persona' ? post.author_persona_id : null;
                const authorHandle = post.author_type === 'persona' ? post.author_persona?.handle : state.user_profile.handle;
                const authorFollowed = authorId ? followedSet.has(authorId) : false;

                return (
                  <section
                    key={post.id}
                    ref={(el) => { reelSlideRefs.current[rIdx] = el; }}
                    data-reel-idx={rIdx}
                    onDoubleClick={() => interact(post, 'like')}
                    className="relative flex h-full w-full shrink-0 snap-start snap-always items-center justify-center overflow-hidden bg-black"
                  >
                    <div className={`relative flex items-center justify-center overflow-hidden ${reelsShrunk ? 'h-[90%] w-[196px] rounded-2xl bg-black shadow-2xl' : 'h-full w-full'}`}>
                      {!isActive ? (
                        <div className={`flex h-full w-full items-center justify-center bg-gradient-to-br p-6 text-center ${post.bg_gradient}`}>
                          <p className="text-lg font-bold text-white/90">{post.title || post.caption}</p>
                        </div>
                      ) : em ? (
                        <EmbedPlayer embed={em} aspectRatio={post.aspect_ratio} mode="theater" nativeMobile={isMobile} cleanTheater={!isMobile} hideTopControls={isMobile} shrunk={reelsShrunk} onDoubleTap={() => interact(post, 'like')} />
                      ) : post.media_type === 'video' && post.media_urls[0] ? (
                        <video src={post.media_urls[0]} autoPlay loop muted playsInline className="h-full w-full object-contain bg-black" />
                      ) : post.media_type === 'image' && post.media_urls[0] ? (
                        <img src={post.media_urls[0]} alt="" className="h-full w-full object-contain bg-black" />
                      ) : (
                        <div className={`flex h-full w-full flex-col items-center justify-center bg-gradient-to-br p-8 text-center ${post.bg_gradient}`}>
                          <h3 className="text-2xl font-bold">{post.title}</h3>
                          <p className="mt-3 text-sm text-white/90">{post.caption}</p>
                        </div>
                      )}
                    </div>

                    {/* Reels Right Action Rail (f_056) */}
                    {!reelsShrunk && (
                      <div className="absolute right-2.5 bottom-5 z-20 flex flex-col items-center gap-4 drop-shadow-[0_1px_5px_rgba(0,0,0,0.9)]">
                        <button type="button" onClick={() => interact(post, 'like')} className="flex flex-col items-center gap-0.5 active:scale-90">
                          <Heart className={`h-[28px] w-[28px] ${post.user_liked ? 'fill-[#ff3040] text-[#ff3040]' : 'text-white'}`} strokeWidth={1.9} />
                          <span className="text-[11.5px] font-bold tabular-nums">{formatCount(post.likes_count)}</span>
                        </button>
                        <button type="button" onClick={() => setReelsCommentOpen(true)} className="flex flex-col items-center gap-0.5 active:scale-90">
                          <MessageCircle className="h-[28px] w-[28px] text-white" strokeWidth={1.9} />
                          <span className="text-[11.5px] font-bold tabular-nums">{formatCount(post.comments_count)}</span>
                        </button>
                        <button type="button" onClick={() => handleRepostTap(post, true)} className="flex flex-col items-center gap-0.5 active:scale-90">
                          <Repeat2 className={`h-[28px] w-[28px] ${post.user_reposted ? 'text-[#a78bfa]' : 'text-white'}`} strokeWidth={2} />
                          <span className="text-[11.5px] font-bold tabular-nums">{formatCount(post.reposts_count)}</span>
                        </button>
                        <button type="button" onClick={() => setShareSheetPost(post)} className="flex flex-col items-center gap-0.5 active:scale-90">
                          <Send className="h-[25px] w-[25px] text-white" strokeWidth={1.9} />
                          <span className="text-[11.5px] font-bold tabular-nums">{formatCount(post.shares_count)}</span>
                        </button>
                        <button type="button" onClick={() => interact(post, 'save')} className="flex flex-col items-center gap-0.5 active:scale-90">
                          <Bookmark className={`h-[26px] w-[26px] ${post.saved ? 'fill-white text-white' : 'text-white'}`} strokeWidth={1.9} />
                        </button>
                        <button type="button" onClick={() => setRepostEditorPost(post)} className="h-8 w-8 overflow-hidden rounded-lg border border-white/60 bg-gradient-to-br from-zinc-700 to-black flex items-center justify-center">
                          <Music className="h-4 w-4 text-white" />
                        </button>
                      </div>
                    )}

                    {/* Reels Bottom-Left Info + Floating Repost Thought Bubble (f_092) */}
                    {!reelsShrunk && (
                      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-black/85 via-black/35 to-transparent px-3.5 pt-16 pb-4">
                        <div className="pointer-events-auto max-w-[calc(100%-64px)] space-y-1.5">
                          {(post.latest_repost || post.user_reposted === 1) && (
                            <button
                              type="button"
                              onClick={() => setRepostEditorPost(post)}
                              className="mb-1 flex max-w-full items-center gap-2 overflow-hidden rounded-2xl bg-black/55 px-2.5 py-1.5 backdrop-blur border border-white/15"
                            >
                              <span className="relative">
                                <Avatar initials={state.user_profile.avatar_initials} gradient={state.user_profile.avatar_color} size="xs" className="!h-7 !w-7 !text-[9px]" />
                                <span className="absolute -right-1 -bottom-1 flex h-4 w-4 items-center justify-center rounded-full bg-[#7c3aed] text-white">
                                  <Repeat2 className="h-2.5 w-2.5" />
                                </span>
                              </span>
                              <span className="truncate text-[12px] font-semibold text-white">
                                {post.latest_repost?.note || 'Tambahkan catatan...'}
                              </span>
                            </button>
                          )}
                          <div className="flex items-center gap-2">
                            <button type="button" onClick={() => authorId && onOpenPersonaProfile?.(authorId)} className="flex items-center gap-2 min-w-0">
                              <Avatar initials={post.author_persona?.initials || state.user_profile.avatar_initials} gradient={post.author_persona?.avatar_gradient || state.user_profile.avatar_color} size="xs" className="!h-[32px] !w-[32px] !text-[10px]" />
                              <span className="truncate text-[14px] font-bold">{authorHandle}</span>
                            </button>
                            {authorId && (
                              <button
                                type="button"
                                onClick={() => toggleFollowPersona(authorId)}
                                className={`rounded-lg border px-2.5 py-0.5 text-[11.5px] font-bold ${authorFollowed ? 'border-white/25 bg-white/15' : 'border-white/70 bg-transparent'}`}
                              >
                                {authorFollowed ? 'Mengikuti' : 'Ikuti'}
                              </button>
                            )}
                          </div>
                          <p className="line-clamp-2 text-[13px] leading-snug text-white/95">{post.caption}</p>
                        </div>
                      </div>
                    )}
                  </section>
                );
              })}
            </div>

            {reelsShrunk && (
              <button
                type="button"
                onClick={() => setReelsCommentOpen(false)}
                className="absolute right-3 top-3 z-30 flex h-8 w-8 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur"
                aria-label="Perbesar Reel"
              >
                <ChevronDown className="h-5 w-5" />
              </button>
            )}
          </div>

          {/* Desktop Reels Up/Down Chevrons & Side Comment Sheet */}
          {!isMobile && (
            <div className="flex flex-col gap-3">
              <button onClick={() => scrollToReel(activeReelIdx - 1)} disabled={activeReelIdx === 0} className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-30">
                <ChevronUp className="h-5 w-5" />
              </button>
              <button onClick={() => scrollToReel(activeReelIdx + 1)} disabled={activeReelIdx >= reelsPosts.length - 1} className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-30">
                <ChevronDown className="h-5 w-5" />
              </button>
            </div>
          )}

          {reelsCommentOpen && currentReel && (
            <MiragramCommentSheet
              post={currentReel}
              isMobile={isMobile}
              fromReels
              userProfile={state.user_profile}
              personas={personas}
              allPostsIndex={allPostsIndex || posts}
              showSpoiler={state.spoiler_tags}
              onClose={() => setReelsCommentOpen(false)}
              onOpenPersonaProfile={onOpenPersonaProfile}
              onOpenInternalPost={onOpenInternalPost}
              onRefreshPosts={onRefreshPosts}
              onToast={onToast}
            />
          )}
        </main>
      )}

      {/* ---------- EXPLORE 3-COLUMN MOSAIC (vid2 f_102) ---------- */}
      {section === 'explore' && (
        <main className={`flex flex-1 min-h-0 min-w-0 flex-col overflow-hidden ${isMobile ? 'pb-[calc(52px+var(--dm-safe-bottom))]' : ''}`}>
          <div className={`flex shrink-0 items-center gap-2.5 px-3 py-2.5 ${isMobile ? 'pt-safe' : 'max-w-[960px] mx-auto w-full pt-5'}`}>
            <div className="flex h-[38px] flex-1 items-center gap-2 rounded-xl px-3" style={{ backgroundColor: 'var(--ig-secondary-background)' }}>
              <Search className="h-4 w-4 opacity-55" />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari"
                className="flex-1 bg-transparent text-[14px] outline-none placeholder-[#8e8e8e]"
              />
            </div>
            <button
              type="button"
              onClick={() => { setProfileTab('saved'); setSection('profile'); }}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full hover:bg-white/10"
              title="Tersimpan"
            >
              <Bookmark className="h-5 w-5" />
            </button>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto scroll-safe">
            <div className={`grid grid-cols-3 ${isMobile ? 'gap-[2px]' : 'max-w-[960px] mx-auto gap-1.5 px-3 pb-10'}`}>
              {explorePosts.map((p) => {
                const em = parseSocialEmbed(p.media_urls[0]);
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      if (isMobile) {
                        const rIdx = reelsPosts.findIndex((x) => x.id === p.id);
                        if (rIdx >= 0) { pendingReelIdxRef.current = rIdx; setActiveReelIdx(rIdx); setSection('reels'); }
                        else setDetailPostId(p.id);
                      } else {
                        setDetailPostId(p.id);
                      }
                    }}
                    className={`relative aspect-[4/5] overflow-hidden bg-gradient-to-br ${p.bg_gradient}`}
                  >
                    {em ? (
                      <EmbedPlayer embed={em} compact />
                    ) : p.media_type === 'image' && p.media_urls[0] ? (
                      <img src={p.media_urls[0]} alt="" className="h-full w-full object-cover" />
                    ) : p.media_type === 'video' && p.media_urls[0] ? (
                      <video src={`${p.media_urls[0]}#t=0.4`} preload="metadata" muted playsInline className="h-full w-full object-cover" />
                    ) : (
                      <div className="flex h-full items-center justify-center p-2.5 text-center">
                        <p className="line-clamp-4 text-[11px] font-bold text-white">{p.title || p.caption}</p>
                      </div>
                    )}
                    <span className="absolute bottom-1.5 left-1.5 inline-flex items-center gap-1 rounded bg-black/45 px-1.5 py-0.5 text-[10.5px] font-bold text-white backdrop-blur-sm">
                      <Eye className="h-3 w-3" /> {formatCount(p.views_count)}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </main>
      )}

      {/* ---------- DIRECT MESSAGES 2026 (vid2 f_101, f_106) ---------- */}
      {section === 'messages' && (
        <main className={`flex min-h-0 min-w-0 flex-1 overflow-hidden ${isMobile && !mobileDmRoom ? 'pb-[calc(52px+var(--dm-safe-bottom))]' : ''}`}>
          {(!isMobile || !mobileDmRoom) && (
            <aside className={`flex min-h-0 ${isMobile ? 'w-full pt-safe' : 'w-[280px] lg:w-[330px] xl:w-[380px] border-r'} shrink-0 flex-col`} style={{ backgroundColor: 'var(--ig-primary-background)', borderColor: 'var(--ig-separator)' }}>
              <div className={`flex items-center justify-between px-4 ${isMobile ? 'pt-2.5' : 'pt-7'} pb-3`}>
                <button className="flex items-center gap-1 text-[20px] font-extrabold">
                  <span>{state.user_profile.handle}</span>
                  <ChevronDown className="h-4 w-4 opacity-70" />
                </button>
                <button
                  onClick={() => setNewDmOpen(true)}
                  className="flex h-[38px] w-[38px] items-center justify-center rounded-full hover:bg-white/[0.08]"
                  title="Pesan baru"
                >
                  <SquarePen className="h-5 w-5" />
                </button>
              </div>

              <div className="px-4 pb-3">
                <div className="flex h-[38px] items-center gap-2.5 rounded-xl px-3.5" style={{ backgroundColor: 'var(--ig-secondary-background)' }}>
                  <Search className="h-4 w-4 opacity-50" />
                  <input value={dmSearch} onChange={(e) => setDmSearch(e.target.value)} placeholder="Cari" className="w-full bg-transparent text-[14px] outline-none placeholder-[#8e8e8e]" />
                </div>
              </div>

              {/* Notes Strip (f_101) */}
              <div className="flex gap-3.5 overflow-x-auto px-4 pb-3 no-scrollbar">
                <div className="flex w-[76px] shrink-0 flex-col items-center gap-1">
                  <div className="relative pt-6">
                    {editingNote ? (
                      <form onSubmit={(e) => { e.preventDefault(); saveUserNote(noteDraft); }} className="absolute top-0 left-1/2 z-10 -translate-x-1/2">
                        <input autoFocus value={noteDraft} onChange={(e) => setNoteDraft(e.target.value)} onBlur={() => setEditingNote(false)} className="w-[88px] rounded-xl bg-[#25292e] px-2 py-1 text-center text-[10px] text-white ring-1 ring-[#4a5df9] outline-none" />
                      </form>
                    ) : (
                      <button
                        type="button"
                        onClick={() => { setNoteDraft(userNote); setEditingNote(true); }}
                        className="absolute top-0 left-1/2 z-10 max-w-[82px] -translate-x-1/2 truncate rounded-xl px-2 py-1 text-[9.5px] font-medium shadow"
                        style={{ backgroundColor: 'var(--ig-secondary-background)', color: 'var(--ig-secondary-text)' }}
                      >
                        {userNote}
                      </button>
                    )}
                    <button type="button" onClick={() => { setComposerKind('note'); setShowAddStory(true); }}>
                      <Avatar initials={state.user_profile.avatar_initials} gradient={state.user_profile.avatar_color} size="lg" className="!h-[62px] !w-[62px]" />
                    </button>
                  </div>
                  <span className="text-[11px]" style={{ color: 'var(--ig-secondary-text)' }}>Catatan Anda</span>
                </div>

                {storyGroups.filter((g) => g.author_type === 'persona').slice(0, 6).map((g) => {
                  const s = g.stories[g.stories.length - 1];
                  return (
                    <button key={g.authorKey} onClick={() => setActiveStoryId(s.id)} className="flex w-[72px] shrink-0 flex-col items-center gap-1">
                      <div className="relative pt-6">
                        <span className="absolute top-0 left-1/2 max-w-[80px] -translate-x-1/2 truncate rounded-xl px-2 py-1 text-[9.5px] shadow" style={{ backgroundColor: 'var(--ig-secondary-background)', color: 'var(--ig-primary-text)' }}>
                          {s.music_title ? '♪ ' : ''}{(s.caption || s.text || '...').slice(0, 14)}
                        </span>
                        <Avatar initials={g.persona?.initials || 'DM'} gradient={g.persona?.avatar_gradient} size="lg" className="!h-[62px] !w-[62px]" />
                        <span className="absolute right-0.5 bottom-0.5 h-3.5 w-3.5 rounded-full bg-emerald-400 ring-2 ring-[#0c1014]" />
                      </div>
                      <span className="w-full truncate text-center text-[11px]" style={{ color: 'var(--ig-secondary-text)' }}>
                        {(g.persona?.display_name || '').split(' ')[0]}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center justify-between px-4 pb-2 text-[14.5px]">
                <span className="font-bold">Pesan</span>
                <button type="button" onClick={() => setNewDmOpen(true)} className="text-[13px] font-semibold" style={{ color: 'var(--ig-link)' }}>
                  Permintaan
                </button>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto scroll-safe px-2 pb-4">
                {threads
                  .filter((t) => !dmSearch.trim() || t.title.toLowerCase().includes(dmSearch.toLowerCase()))
                  .map((t) => {
                    const active = activeDmThread?.id === t.id;
                    const hasStory = storyGroups.some((g) => g.persona?.id === t.persona_id && g.hasUnseen);
                    return (
                      <button
                        key={t.id}
                        onClick={() => { setDmThreadId(t.id); if (isMobile) setMobileDmRoom(true); }}
                        className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition ${active ? 'bg-white/[0.08]' : 'hover:bg-white/[0.04]'}`}
                      >
                        <Avatar initials={t.initials} gradient={t.avatar_gradient} size="md" ring={hasStory} online={Boolean(t.is_online)} className="!h-[54px] !w-[54px]" />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-1.5">
                            <p className="truncate text-[14px] font-semibold">{t.title}</p>
                            <StreakBadge
                              count={t.streak_count}
                              progress={t.daily_bubbles_today}
                              compact
                              onClick={() => onOpenStreakModal?.({
                                threadId: t.id,
                                app: 'miragram',
                                partnerName: t.title,
                                partnerInitials: t.initials,
                                partnerGradient: t.avatar_gradient,
                                streakCount: t.streak_count || 0,
                                dailyBubbles: t.daily_bubbles_today || 0,
                              })}
                            />
                          </div>
                          <p className="truncate text-[12.5px]" style={{ color: 'var(--ig-secondary-text)' }}>
                            {t.typing_persona ? 'Mengetik...' : t.last_message?.body || 'Mulai obrolan'}
                          </p>
                        </div>
                        {t.unread_count > 0 && <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: '#4a5df9' }} />}
                      </button>
                    );
                  })}
              </div>
            </aside>
          )}

          {/* DM Chat Room (vid2 f_106: purple-blue Camera & Send pill) */}
          {(!isMobile || mobileDmRoom) && (
            <div className="flex min-w-0 flex-1 flex-col" style={{ backgroundColor: 'var(--ig-primary-background)' }}>
              {activeDmThread ? (
                <>
                  <header className="flex shrink-0 items-center justify-between border-b px-3 sm:px-5" style={{ paddingTop: isMobile ? 'var(--dm-safe-top)' : undefined, minHeight: isMobile ? 'calc(58px + var(--dm-safe-top))' : '72px', borderColor: 'var(--ig-separator)' }}>
                    <div className="flex items-center gap-2.5">
                      {isMobile && (
                        <button onClick={() => setMobileDmRoom(false)} className="rounded-full p-1.5 opacity-85 hover:bg-white/10">
                          <ArrowLeft className="h-5 w-5" />
                        </button>
                      )}
                      <button type="button" onClick={() => activeDmThread.persona_id && onOpenPersonaProfile?.(activeDmThread.persona_id)} className="flex items-center gap-2.5 text-left">
                        <Avatar initials={activeDmThread.initials} gradient={activeDmThread.avatar_gradient} size="sm" online={Boolean(activeDmThread.is_online)} className="!h-[38px] !w-[38px]" />
                        <div className="leading-tight">
                          <p className="inline-flex items-center gap-1 text-[14.5px] font-bold">
                            <span>{activeDmThread.title}</span>
                            <ChevronRight className="h-3.5 w-3.5 opacity-60" />
                          </p>
                          <p className="text-[11.5px]" style={{ color: 'var(--ig-secondary-text)' }}>
                            {activeDmThread.typing_persona ? 'Sedang mengetik...' : activeDmThread.is_online ? 'Aktif sekarang' : activeDmThread.persona?.handle || 'Offline'}
                          </p>
                        </div>
                      </button>
                    </div>
                    <div className="flex items-center gap-4">
                      <button onClick={() => setDmRecording(true)} className="opacity-85 hover:opacity-100" title="Pesan suara">
                        <Phone className="h-[21px] w-[21px]" strokeWidth={1.8} />
                      </button>
                      <button onClick={() => dmFileRef.current?.click()} className="opacity-85 hover:opacity-100" title="Kirim foto/video">
                        <Video className="h-[23px] w-[23px]" strokeWidth={1.8} />
                      </button>
                      {!isMobile && (
                        <button onClick={() => onSwitchApp('chatarsis')} className="opacity-85 hover:opacity-100" title="Buka di Chatarsis">
                          <Info className="h-[21px] w-[21px]" strokeWidth={1.8} />
                        </button>
                      )}
                    </div>
                  </header>

                  <div ref={dmListRef} className="flex-1 min-h-0 overflow-y-auto scroll-safe px-4 py-5 space-y-2.5">
                    <div className="flex flex-col items-center gap-2 pt-3 pb-7 text-center">
                      <Avatar initials={activeDmThread.initials} gradient={activeDmThread.avatar_gradient} size="xl" className="!h-[88px] !w-[88px] !text-2xl" />
                      <p className="mt-1 text-[17px] font-bold">{activeDmThread.title}</p>
                      <p className="text-[12.5px]" style={{ color: 'var(--ig-secondary-text)' }}>
                        @{activeDmThread.persona?.handle || 'grup'} · Miragram
                      </p>
                      <button
                        onClick={() => activeDmThread.persona_id && onOpenPersonaProfile?.(activeDmThread.persona_id)}
                        className="mt-1.5 h-[32px] rounded-xl px-4 text-[13px] font-semibold"
                        style={{ backgroundColor: 'var(--ig-secondary-background)' }}
                      >
                        Lihat profil
                      </button>
                    </div>

                    {dmMessages.length > 0 && (
                      <p className="py-1 text-center text-[11px]" style={{ color: 'var(--ig-secondary-text)' }}>{formatClock(dmMessages[0].created_at)}</p>
                    )}

                    {dmMessages.map((m) => {
                      const isUser = m.sender_type === 'user';
                      return (
                        <div key={m.id} className={`flex items-end gap-2 ${isUser ? 'justify-end' : 'justify-start'}`}>
                          {!isUser && m.persona && <Avatar initials={m.persona.initials} gradient={m.persona.avatar_gradient} size="xs" className="!h-7 !w-7 !text-[9px]" />}
                          {m.media_type === 'sticker' ? (
                            <StickerBubble code={m.body} compact />
                          ) : m.media_type === 'audio' ? (
                            <div className="max-w-[70%] rounded-2xl px-3.5 py-2.5" style={{ backgroundColor: isUser ? '#5b51f5' : 'var(--ig-secondary-background)', color: isUser ? '#ffffff' : 'var(--ig-primary-text)' }}>
                              <VoiceNoteBubble url={m.media_url} transcript={m.body} compact />
                            </div>
                          ) : (
                            <div className="max-w-[72%] space-y-0.5">
                              <div className="rounded-2xl px-3.5 py-2 text-[14px] leading-snug" style={{ backgroundColor: isUser ? '#5b51f5' : 'var(--ig-secondary-background)', color: isUser ? '#ffffff' : 'var(--ig-primary-text)' }}>
                                {m.media_url && m.media_type === 'image' && <img src={m.media_url} alt="" className="mb-1.5 max-h-[260px] max-w-full rounded-xl object-contain" />}
                                {m.media_url && m.media_type === 'video' && <video src={m.media_url} controls className="mb-1.5 max-h-[260px] max-w-full rounded-xl" />}
                                {m.media_url && m.media_type === 'document' && <DocumentAttachmentCard title={m.body} url={m.media_url} />}
                                {m.media_url && m.media_type === 'music' && <MusicAttachmentCard rawJson={m.media_url} />}
                                {m.ref_post && (
                                  <button type="button" onClick={() => onOpenInternalPost?.(m.ref_post!.id, (m.ref_post!.app as 'tiktoxin' | 'miragram') || 'miragram', false)} className="mb-1.5 w-full rounded-xl border border-white/15 bg-black/30 p-2 text-left text-xs">
                                    <p className="text-[10px] font-bold uppercase text-[#708dff]">Buka di {m.ref_post.app === 'tiktoxin' ? 'TikToxin' : 'Miragram'} →</p>
                                    <p className="mt-0.5 line-clamp-2 font-medium">{m.ref_post.title || m.ref_post.caption}</p>
                                  </button>
                                )}
                                <RichMessageBody text={m.body} postsIndex={allPostsIndex || posts} onOpenInternalPost={onOpenInternalPost} compact />
                              </div>
                              {m.reactions && m.reactions.length > 0 && <span className="inline-block rounded-full bg-white/10 px-1.5 py-0.5 text-[10px]">{m.reactions.join(' ')}</span>}
                            </div>
                          )}
                        </div>
                      );
                    })}

                    {activeDmThread.typing_persona && (
                      <div className="anim-slide-up flex items-end gap-2 justify-start pt-1">
                        <Avatar initials={activeDmThread.typing_persona.initials} gradient={activeDmThread.typing_persona.avatar_gradient} size="xs" className="!h-7 !w-7 !text-[9px]" />
                        <div className="rounded-2xl px-4 py-3" style={{ backgroundColor: 'var(--ig-secondary-background)' }}>
                          <span className="inline-flex items-center gap-1"><span className="typing-dot" /><span className="typing-dot" /><span className="typing-dot" /></span>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Instagram 2026 DM Composer (f_106: purple #5b51f5 Camera/Search left & Send pill right!) */}
                  <form onSubmit={sendDm} className="relative px-3 pt-1.5 pb-safe">
                    {dmRecording ? (
                      <VoiceRecorderBar accent="indigo" onCancel={() => setDmRecording(false)} onSend={sendDmVoice} />
                    ) : (
                      <>
                        {dmPickerOpen && (
                          <div className="absolute bottom-16 left-3 z-40">
                            <MediaPicker platform="miragram" defaultTab="sticker" onEmoji={(em) => setDmDraft((d) => d + em)} onSticker={sendDmSticker} />
                          </div>
                        )}
                        <div className="flex h-[46px] items-center gap-2 rounded-full px-1.5" style={{ backgroundColor: 'var(--ig-secondary-background)' }}>
                          <input ref={dmFileRef} type="file" accept="image/*,video/*" className="hidden" onChange={(e) => sendDmMedia(e.target.files?.[0])} />
                          <button
                            type="button"
                            onClick={() => (dmDraft.trim() ? setDmPickerOpen((v) => !v) : dmFileRef.current?.click())}
                            className="flex h-[36px] w-[36px] shrink-0 items-center justify-center rounded-full bg-[#5b51f5] text-white"
                            title={dmDraft.trim() ? 'Cari stiker' : 'Kamera / foto'}
                          >
                            {dmDraft.trim() ? <Search className="h-[18px] w-[18px]" /> : <Camera className="h-[18px] w-[18px]" />}
                          </button>
                          <input
                            value={dmDraft}
                            onChange={(e) => setDmDraft(e.target.value)}
                            placeholder="Kirim pesan..."
                            className="min-w-0 flex-1 bg-transparent px-1 text-[14.5px] outline-none placeholder-[#8e8e8e]"
                          />
                          {dmDraft.trim() ? (
                            <button type="submit" className="flex h-[36px] shrink-0 items-center justify-center rounded-full bg-[#5b51f5] px-4 text-white active:scale-95" aria-label="Kirim">
                              <Send className="h-[17px] w-[17px]" />
                            </button>
                          ) : (
                            <div className="flex items-center gap-2.5 pr-2 opacity-85">
                              <button type="button" onClick={() => setDmRecording(true)} title="Pesan suara"><Mic className="h-[20px] w-[20px]" /></button>
                              <button type="button" onClick={() => dmFileRef.current?.click()} title="Galeri"><ImageIcon className="h-[20px] w-[20px]" /></button>
                              <button type="button" onClick={() => setDmPickerOpen((v) => !v)} title="Stiker & GIPHY"><Sticker className="h-[20px] w-[20px]" /></button>
                              <button type="button" onClick={() => setDmPickerOpen((v) => !v)} title="Lainnya"><PlusCircle className="h-[20px] w-[20px]" /></button>
                            </div>
                          )}
                        </div>
                      </>
                    )}
                  </form>
                </>
              ) : (
                <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
                  <div className="flex h-[92px] w-[92px] items-center justify-center rounded-full border-2 border-white/80">
                    <Send className="h-10 w-10" strokeWidth={1.6} />
                  </div>
                  <h2 className="text-[20px] font-semibold">Pesan Anda</h2>
                  <p className="text-[13.5px]" style={{ color: 'var(--ig-secondary-text)' }}>Kirim pesan pribadi ke anggota komunitas.</p>
                  <button onClick={() => setNewDmOpen(true)} className="mt-1 h-[36px] rounded-xl bg-[#4a5df9] px-5 text-[13.5px] font-bold text-white">
                    Kirim pesan
                  </button>
                </div>
              )}
            </div>
          )}
        </main>
      )}

      {/* ---------- PROFILE 2026 (vid2 f_125, sheet_11-12) ---------- */}
      {section === 'profile' && (
        <main className={`flex-1 min-h-0 min-w-0 overflow-y-auto overflow-x-hidden scroll-safe ${isMobile ? 'pb-[calc(58px+var(--dm-safe-bottom))]' : 'px-8 py-9 pb-12'}`}>
          {isMobile ? (
            <div className="space-y-4">
              {/* Mobile Top Bar */}
              <div className="flex h-[50px] items-center justify-between px-4 pt-safe">
                <button type="button" onClick={onOpenProfileEdit} className="inline-flex items-center gap-1 text-[20px] font-extrabold">
                  <span>{state.user_profile.handle}</span>
                  <ChevronDown className="h-4 w-4 opacity-75" />
                </button>
                <div className="flex items-center gap-4">
                  <button type="button" onClick={() => onOpenUpload('miragram')} aria-label="Buat"><Plus className="h-[24px] w-[24px]" /></button>
                  <button type="button" onClick={() => setProfileMenuOpen(true)} aria-label="Menu"><Menu className="h-[24px] w-[24px]" /></button>
                </div>
              </div>

              {/* Split Avatar + Stats (f_125) */}
              <div className="flex items-center gap-5 px-4">
                <div className="relative shrink-0 pt-5">
                  {editingNote ? (
                    <form onSubmit={(e) => { e.preventDefault(); saveUserNote(noteDraft); }} className="absolute top-0 left-1/2 z-10 -translate-x-1/2">
                      <input autoFocus value={noteDraft} onChange={(e) => setNoteDraft(e.target.value)} onBlur={() => setEditingNote(false)} className="w-[92px] rounded-xl bg-[#25292e] px-2 py-1 text-center text-[10px] text-white ring-1 ring-[#4a5df9] outline-none" />
                    </form>
                  ) : (
                    <button type="button" onClick={() => { setNoteDraft(userNote); setEditingNote(true); }} className="absolute top-0 left-1/2 z-10 max-w-[92px] -translate-x-1/2 whitespace-nowrap truncate rounded-xl bg-[#25292e] px-2.5 py-1 text-[10.5px] font-medium text-white/85 shadow">
                      {userNote}
                    </button>
                  )}
                  <button type="button" onClick={() => setShowAddStory(true)} className="relative block">
                    <Avatar initials={state.user_profile.avatar_initials} gradient={state.user_profile.avatar_color} size="xl" className="!h-[78px] !w-[78px] !text-2xl" />
                    <span className="absolute right-0 bottom-0 flex h-[22px] w-[22px] items-center justify-center rounded-full border-2 border-[#0c1014] bg-white text-[14px] font-bold text-black">+</span>
                  </button>
                </div>
                <div className="min-w-0 flex-1 space-y-2">
                  <p className="truncate text-[14.5px] font-bold">{state.user_profile.display_name}</p>
                  <div className="flex items-center gap-5 text-[13px]">
                    <div><div className="text-[16px] font-extrabold leading-tight">{posts.filter((p) => p.author_type === 'user').length}</div><div className="text-[#a2aab4]">postingan</div></div>
                    <div><div className="text-[16px] font-extrabold leading-tight">{Math.max(followedIds.length, 8)}</div><div className="text-[#a2aab4]">pengikut</div></div>
                    <div><div className="text-[16px] font-extrabold leading-tight">{followedIds.length}</div><div className="text-[#a2aab4]">mengikuti</div></div>
                  </div>
                </div>
              </div>

              {state.user_profile.bio && (
                <p className="px-4 text-[13px] leading-snug text-white/90">{state.user_profile.bio}</p>
              )}

              {/* Action Buttons Row */}
              <div className="flex items-center gap-2 px-4">
                <button onClick={onOpenProfileEdit} className="h-[34px] flex-1 rounded-lg text-[13px] font-bold" style={{ backgroundColor: 'var(--ig-secondary-background)' }}>
                  Edit profil
                </button>
                <button onClick={() => { navigator.clipboard?.writeText(`@${state.user_profile.handle}`).catch(() => {}); onToast?.('Handle profil disalin'); }} className="h-[34px] flex-1 rounded-lg text-[13px] font-bold" style={{ backgroundColor: 'var(--ig-secondary-background)' }}>
                  Bagikan profil
                </button>
                <button onClick={() => setShowDiscover((v) => !v)} className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-lg" style={{ backgroundColor: 'var(--ig-secondary-background)' }} aria-label="Temukan orang">
                  <UserPlus className="h-4 w-4" />
                </button>
              </div>

              {/* Temukan orang horizontal cards (f_125) */}
              {showDiscover && discoverPeople.length > 0 && (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between px-4 text-[13px]">
                    <span className="font-bold">Temukan orang</span>
                    <button onClick={() => setShowAllPeople(true)} className="font-semibold" style={{ color: 'var(--ig-link)' }}>Lihat semua</button>
                  </div>
                  <div className="flex gap-2 overflow-x-auto px-4 pb-1 no-scrollbar">
                    {discoverPeople.map((p) => {
                      const isF = followedSet.has(p.id);
                      return (
                        <div key={p.id} className="relative flex w-[152px] shrink-0 flex-col items-center gap-2 rounded-xl border border-white/10 bg-[#14181d] p-3 text-center">
                          <button type="button" onClick={() => setDismissedPeople((prev) => [...prev, p.id])} className="absolute right-2 top-2 text-white/50 hover:text-white">
                            <X className="h-3.5 w-3.5" />
                          </button>
                          <button type="button" onClick={() => onOpenPersonaProfile?.(p.id)} className="flex flex-col items-center gap-1.5">
                            <Avatar initials={p.initials} gradient={p.avatar_gradient} size="lg" className="!h-[68px] !w-[68px]" />
                            <p className="w-[126px] truncate text-[12.5px] font-bold">{p.handle}</p>
                            <p className="text-[10.5px] text-[#8e8e8e]">{p.archetype.slice(0, 18)}</p>
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleFollowPersona(p.id)}
                            className={`h-[30px] w-full rounded-lg text-[12px] font-bold ${isF ? 'bg-[#25292e] text-white' : 'bg-[#4a5df9] text-white'}`}
                          >
                            {isF ? 'Mengikuti' : 'Ikuti'}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* 4-Icon Tabs */}
              <div className="grid grid-cols-4 border-b" style={{ borderColor: 'var(--ig-separator)' }}>
                {([
                  { id: 'posts', icon: Grid },
                  { id: 'reels', icon: Clapperboard },
                  { id: 'reposted', icon: Repeat2 },
                  { id: 'saved', icon: Bookmark },
                ] as const).map((t) => {
                  const Icon = t.icon;
                  const active = profileTab === t.id;
                  return (
                    <button key={t.id} type="button" onClick={() => setProfileTab(t.id)} className={`relative flex items-center justify-center py-2.5 ${active ? 'text-white' : 'text-[#737373]'}`}>
                      <Icon className="h-[22px] w-[22px]" />
                      {active && <span className="absolute inset-x-4 bottom-0 h-[2px] bg-white" />}
                    </button>
                  );
                })}
              </div>

              {profilePosts.length === 0 ? (
                <div className="py-16 text-center px-6 space-y-1.5">
                  <p className="text-[14.5px] font-bold">
                    {profileTab === 'reposted' ? 'Tidak ada postingan ulang' : profileTab === 'saved' ? 'Belum ada tersimpan' : 'Belum ada postingan'}
                  </p>
                  <p className="text-[12px] text-[#8e8e8e]">
                    {profileTab === 'reposted' ? 'Postingan yang kamu repost akan muncul di sini.' : 'Konten pilihanmu akan tampil di tab ini.'}
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-3 gap-[2px]">
                  {profilePosts.map((p) => {
                    const em = parseSocialEmbed(p.media_urls[0]);
                    return (
                      <button
                        key={p.id}
                        onClick={() => {
                          if (profileTab === 'reposted' || profileTab === 'reels') {
                            const rIdx = reelsPosts.findIndex((x) => x.id === p.id);
                            if (rIdx >= 0) { pendingReelIdxRef.current = rIdx; setActiveReelIdx(rIdx); setSection('reels'); return; }
                          }
                          setDetailPostId(p.id);
                        }}
                        className={`relative aspect-[3/4] overflow-hidden bg-gradient-to-br ${p.bg_gradient}`}
                      >
                        {em ? <EmbedPlayer embed={em} compact /> : p.media_type === 'image' && p.media_urls[0] ? <img src={p.media_urls[0]} alt="" className="h-full w-full object-cover" /> : p.media_type === 'video' && p.media_urls[0] ? <video src={`${p.media_urls[0]}#t=0.4`} preload="metadata" muted className="h-full w-full object-cover" /> : <div className="flex h-full items-center justify-center p-2 text-center"><p className="line-clamp-3 text-[11px] font-bold text-white">{p.title || p.caption}</p></div>}
                        {profileTab === 'reposted' && p.latest_repost?.note && (
                          <span className="absolute bottom-1.5 left-1.5 max-w-[90%] truncate rounded-full bg-black/75 px-2 py-0.5 text-[9.5px] font-bold text-white">
                            ↻ {p.latest_repost.note}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            <div className="mx-auto max-w-[935px] space-y-10">
              <div className="mx-auto max-w-[680px] space-y-6">
                <div className="flex items-center gap-10">
                  <div className="relative shrink-0 pt-3">
                    <button onClick={() => { setNoteDraft(userNote); setEditingNote(true); }} className="absolute top-0 left-3 z-10 rounded-full px-3 py-1 text-[11px] shadow-md" style={{ backgroundColor: 'var(--ig-secondary-background)', color: 'var(--ig-secondary-text)' }}>
                      {userNote}
                    </button>
                    <Avatar initials={state.user_profile.avatar_initials} gradient={state.user_profile.avatar_color} size="xl" className="!h-[150px] !w-[150px] !text-4xl" />
                  </div>
                  <div className="space-y-3">
                    <div className="flex items-center gap-3">
                      <h2 className="text-[22px] font-bold">{state.user_profile.handle}</h2>
                      <button onClick={() => onOpenCommand('settings')} className="rounded-full p-1.5 opacity-85 hover:bg-white/[0.08]"><SlidersHorizontal className="h-5 w-5" /></button>
                    </div>
                    <div className="flex gap-6 text-[14px]">
                      <span><strong>{posts.filter((p) => p.author_type === 'user').length}</strong> posts</span>
                      <span><strong>{Math.max(followedIds.length, 8)}</strong> followers</span>
                      <span><strong>{followedIds.length}</strong> following</span>
                    </div>
                    <p className="max-w-md text-[13.5px]" style={{ color: 'var(--ig-secondary-text)' }}>{state.user_profile.bio}</p>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <button onClick={onOpenProfileEdit} className="h-[42px] rounded-xl text-[14px] font-semibold" style={{ backgroundColor: 'var(--ig-secondary-background)' }}>Edit profil</button>
                  <button onClick={() => setProfileTab('saved')} className="h-[42px] rounded-xl text-[14px] font-semibold" style={{ backgroundColor: 'var(--ig-secondary-background)' }}>Lihat tersimpan</button>
                </div>
              </div>
              <div className="flex justify-center gap-12 border-b" style={{ borderColor: 'var(--ig-separator)' }}>
                {([
                  { id: 'posts', icon: Grid },
                  { id: 'reels', icon: Clapperboard },
                  { id: 'reposted', icon: Repeat2 },
                  { id: 'saved', icon: Bookmark },
                ] as const).map((t) => {
                  const Icon = t.icon;
                  const active = profileTab === t.id;
                  return (
                    <button key={t.id} onClick={() => setProfileTab(t.id)} className="-mb-px flex h-[44px] w-[64px] items-center justify-center border-b-2 transition" style={{ borderColor: active ? 'var(--ig-primary-text)' : 'transparent', color: active ? 'var(--ig-primary-text)' : 'var(--ig-tertiary-text)' }}>
                      <Icon className="h-[22px] w-[22px]" />
                    </button>
                  );
                })}
              </div>
              {profilePosts.length === 0 ? (
                <div className="py-20 text-center text-sm" style={{ color: 'var(--ig-secondary-text)' }}>Belum ada unggahan di tab ini.</div>
              ) : (
                <div className="grid grid-cols-3 gap-3">
                  {profilePosts.map((p) => (
                    <button key={p.id} onClick={() => setDetailPostId(p.id)} className={`aspect-square overflow-hidden rounded-2xl bg-gradient-to-br ${p.bg_gradient}`}>
                      {(() => {
                        const em = parseSocialEmbed(p.media_urls[0]);
                        if (em) return <EmbedPlayer embed={em} compact />;
                        return p.media_type === 'image' && p.media_urls[0] ? <img src={p.media_urls[0]} alt="" className="h-full w-full object-cover" /> : p.media_type === 'video' && p.media_urls[0] ? <video src={`${p.media_urls[0]}#t=0.4`} preload="metadata" muted className="h-full w-full object-cover" /> : <div className="flex h-full items-center justify-center p-4 text-center"><p className="line-clamp-4 text-xs font-semibold text-white">{p.title || p.caption}</p></div>;
                      })()}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </main>
      )}

      {/* Floating Bottom-Right Messages Pill (Desktop only) */}
      {!isMobile && section !== 'messages' && section !== 'reels' && (
        <button
          onClick={() => { setSection('messages'); setNotifOpen(false); }}
          className="fixed right-7 bottom-7 z-30 flex h-[52px] w-[236px] items-center justify-between rounded-full px-5 shadow-2xl border transition hover:brightness-110"
          style={{ backgroundColor: 'var(--ig-secondary-background)', borderColor: 'var(--ig-separator)' }}
        >
          <span className="flex items-center gap-2.5 text-[15px] font-semibold">
            <span className="relative">
              <Send className="h-5 w-5" strokeWidth={1.9} />
              {igDmUnread > 0 && <span className="absolute -top-2 -right-2 flex h-[16px] min-w-[16px] items-center justify-center rounded-full px-1 text-[9px] font-bold text-white" style={{ backgroundColor: 'var(--ig-badge)' }}>{igDmUnread}</span>}
            </span>
            Pesan
          </span>
          <span className="flex -space-x-2">
            {personas.slice(0, 3).map((p) => (
              <Avatar key={p.id} initials={p.initials} gradient={p.avatar_gradient} size="xs" className="!h-6 !w-6 !text-[8px] ring-2 ring-[#25292e]" />
            ))}
          </span>
        </button>
      )}

      {/* Desktop Split Post Detail Modal */}
      {detailPost && (
        <div onClick={() => setDetailPostId(null)} className="anim-fade-in fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-10 backdrop-blur-[2px]" style={{ backgroundColor: 'var(--ig-overlay)' }}>
          <button onClick={() => setDetailPostId(null)} className="fixed top-4 right-5 z-10 text-white/90 hover:text-white"><X className="h-7 w-7" /></button>
          <div onClick={(e) => e.stopPropagation()} className="anim-scale-in flex h-[88vh] w-full max-w-[1160px] flex-col sm:flex-row overflow-hidden rounded-2xl border shadow-2xl" style={{ borderColor: 'var(--ig-separator)' }}>
            <div className="flex flex-1 items-center justify-center bg-black">
              {(() => {
                const em = parseSocialEmbed(detailPost.media_urls[0]);
                if (em) return <div className="h-full w-full"><EmbedPlayer embed={em} aspectRatio={detailPost.aspect_ratio} mode="theater" cleanTheater /></div>;
                return detailPost.media_type === 'image' && detailPost.media_urls[0] ? <img src={detailPost.media_urls[0]} alt="" className="max-h-full max-w-full object-contain" /> : detailPost.media_type === 'video' && detailPost.media_urls[0] ? <video src={detailPost.media_urls[0]} controls autoPlay className="max-h-full max-w-full" /> : <div className={`flex h-full w-full flex-col items-center justify-center bg-gradient-to-br p-10 text-center ${detailPost.bg_gradient}`}><h3 className="text-2xl font-bold text-white">{detailPost.title}</h3><p className="mt-3 max-w-md text-sm text-zinc-200">{detailPost.caption}</p></div>;
              })()}
            </div>
            <div className="relative z-20 flex w-full sm:w-[420px] shrink-0 flex-col border-t sm:border-t-0 sm:border-l" style={{ backgroundColor: 'var(--ig-elevated-background)', borderColor: 'var(--ig-separator)' }}>
              <div className="flex items-center justify-between border-b px-4 py-3" style={{ borderColor: 'var(--ig-separator)' }}>
                <button type="button" onClick={() => detailPost.author_type === 'persona' && detailPost.author_persona_id && onOpenPersonaProfile?.(detailPost.author_persona_id)} className="flex items-center gap-2.5 text-left">
                  <Avatar initials={detailPost.author_persona?.initials || state.user_profile.avatar_initials} gradient={detailPost.author_persona?.avatar_gradient || state.user_profile.avatar_color} size="xs" className="!h-[32px] !w-[32px]" />
                  <span className="text-[14px] font-semibold">{detailPost.author_persona?.handle || state.user_profile.handle}</span>
                  {state.spoiler_tags && <span className={`rounded-full border px-1.5 py-[1px] text-[9px] font-bold ${heatColor(detailPost.ego_heat)}`}>{detailPost.ego_heat}</span>}
                </button>
                <button onClick={() => handleRepostTap(detailPost, false)} className="inline-flex items-center gap-1 rounded-full px-2 py-1 hover:bg-white/[0.08]" title="Repost">
                  <Repeat2 className={`h-4 w-4 ${detailPost.user_reposted ? 'text-[#21c063]' : ''}`} />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
                <div className="flex items-start gap-3 text-[13.5px]">
                  <Avatar initials={detailPost.author_persona?.initials || state.user_profile.avatar_initials} gradient={detailPost.author_persona?.avatar_gradient || state.user_profile.avatar_color} size="xs" className="!h-[32px] !w-[32px]" />
                  <div>
                    <strong className="mr-1.5">{detailPost.author_persona?.handle || state.user_profile.handle}</strong>
                    <span>{detailPost.caption}</span>
                    <p className="mt-1 text-[11px]" style={{ color: 'var(--ig-tertiary-text)' }}>{timeAgo(detailPost.created_at)}</p>
                  </div>
                </div>
                {detailPost.comments.filter((c) => !c.parent_id).map((c) => (
                  <div key={c.id} className="space-y-2.5">
                    <div className="flex items-start gap-3 text-[13.5px]">
                      <Avatar initials={c.persona?.initials || state.user_profile.avatar_initials} gradient={c.persona?.avatar_gradient} size="xs" className="!h-[32px] !w-[32px]" />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="font-bold">{c.persona?.handle || state.user_profile.handle}</span>
                          <PersonaTag persona={c.persona} psychTag={c.psych_tag} showSpoiler={state.spoiler_tags} />
                        </div>
                        <RichMessageBody text={c.body} postsIndex={allPostsIndex || posts} onOpenInternalPost={onOpenInternalPost} compact />
                        <div className="mt-1 flex items-center gap-3 text-[11px]" style={{ color: 'var(--ig-tertiary-text)' }}>
                          <span>{timeAgo(c.created_at)}</span>
                          <button type="button" onClick={() => startReplyToComment(c)} className="font-semibold hover:opacity-100">Balas</button>
                        </div>
                      </div>
                      <button type="button" onClick={() => likeComment(c.id)} className="mt-1 p-1"><Heart className={`h-3.5 w-3.5 ${c.user_liked ? 'fill-[#ff3040] text-[#ff3040]' : ''}`} /></button>
                    </div>
                  </div>
                ))}
              </div>
              <div className="border-t px-4 pt-3 pb-2" style={{ borderColor: 'var(--ig-separator)' }}>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-4">
                    <button onClick={() => interact(detailPost, 'like')}><Heart className={`h-[24px] w-[24px] ${detailPost.user_liked ? 'fill-[#ff3040] text-[#ff3040]' : ''}`} /></button>
                    <MessageCircle className="h-[24px] w-[24px]" />
                    <button onClick={() => handleRepostTap(detailPost, false)}><Repeat2 className={`h-[24px] w-[24px] ${detailPost.user_reposted ? 'text-[#21c063]' : ''}`} /></button>
                    <button onClick={() => setShareSheetPost(detailPost)}><Send className="h-[22px] w-[22px]" /></button>
                  </div>
                  <button onClick={() => interact(detailPost, 'save')}><Bookmark className={`h-[23px] w-[23px] ${detailPost.saved ? 'fill-current' : ''}`} /></button>
                </div>
                <p className="mt-2 text-[14px] font-semibold">{formatCount(detailPost.likes_count)} suka</p>
              </div>
              {replyTo && (
                <div className="flex items-center justify-between border-t px-4 py-1.5 text-[11.5px]" style={{ borderColor: 'var(--ig-separator)', color: 'var(--ig-secondary-text)' }}>
                  <span>Membalas <strong>@{replyTo.persona?.handle || state.user_profile.handle}</strong></span>
                  <button onClick={() => setReplyTo(null)} style={{ color: 'var(--ig-link)' }}>Batal</button>
                </div>
              )}
              <form onSubmit={submitModalComment} className="relative flex items-center gap-3 border-t px-4 py-3" style={{ borderColor: 'var(--ig-separator)' }}>
                {modalEmojiOpen && (
                  <div className="absolute bottom-14 left-3 z-50">
                    <MediaPicker platform="miragram" defaultTab="sticker" onEmoji={(em) => setModalComment((c) => c + em)} onSticker={sendStickerComment} />
                  </div>
                )}
                <button type="button" onClick={() => setModalEmojiOpen((v) => !v)} className="opacity-80 hover:opacity-100"><Smile className="h-5 w-5" /></button>
                <input ref={modalCommentInputRef} value={modalComment} onChange={(e) => setModalComment(e.target.value)} placeholder="Apa pendapat Anda tentang ini?" className="flex-1 bg-transparent text-[13.5px] outline-none placeholder-[#8e8e8e]" />
                <button type="submit" disabled={!modalComment.trim()} className="text-[14px] font-semibold disabled:opacity-35" style={{ color: 'var(--ig-link)' }}>Kirim</button>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Mobile Feed Comment Bottom Sheet */}
      {liveMobileCommentPost && (
        <MiragramCommentSheet
          post={liveMobileCommentPost}
          isMobile={isMobile}
          userProfile={state.user_profile}
          personas={personas}
          allPostsIndex={allPostsIndex || posts}
          showSpoiler={state.spoiler_tags}
          onClose={() => setMobileCommentPost(null)}
          onOpenPersonaProfile={onOpenPersonaProfile}
          onOpenInternalPost={onOpenInternalPost}
          onRefreshPosts={onRefreshPosts}
          onToast={onToast}
        />
      )}

      {/* Mobile & Desktop Share Sheet (f_022) */}
      <MiragramShareSheet
        post={shareSheetPost}
        threads={threads}
        personas={personas}
        onClose={() => setShareSheetPost(null)}
        onSharedToThread={() => onRefreshChats()}
        onOpenChatarsisShare={(p) => onSharePost(p)}
        onAddToStory={(p) => addPostToStory(p)}
        onToast={onToast}
      />

      {/* Instagram Floating Repost Thought Bubble Editor (f_092) */}
      <MiragramRepostBubbleEditor
        post={repostEditorPost}
        userProfile={state.user_profile}
        onClose={() => setRepostEditorPost(null)}
        onSaved={() => onRefreshPosts()}
        onUndo={(p) => interact(p, 'repost')}
        onToast={onToast}
      />

      {/* Instagram Feed Repost Confirm Modal (sheet_02) */}
      <MiragramFeedRepostConfirm
        post={repostConfirmPost}
        onClose={() => setRepostConfirmPost(null)}
        onAddNote={(p) => setRepostEditorPost(p)}
        onCancelRepost={(p) => interact(p, 'repost')}
      />

      {/* Instagram "Pesan baru" Modal (sheet_11) */}
      <MiragramNewDmModal
        open={newDmOpen}
        personas={personas}
        onClose={() => setNewDmOpen(false)}
        onSelectPersona={(pid) => startDmWithPersona(pid)}
        onCreateGroup={() => onSwitchApp('chatarsis')}
      />

      {/* Story Viewer & Creator */}
      {activeStoryId && (
        <StoryViewerModal
          stories={[...stories].sort((a, b) => Number(Boolean(a.seen_by_user)) - Number(Boolean(b.seen_by_user)))}
          initialStoryId={activeStoryId}
          userProfile={state.user_profile}
          onClose={() => setActiveStoryId(null)}
          onSeen={async (sid) => { await api(`/api/stories/${sid}/seen`, { method: 'POST' }).catch(() => {}); onRefreshStories(); }}
          onLike={async (sid) => { await api(`/api/stories/${sid}/like`, { method: 'POST' }).catch(() => {}); onRefreshStories(); }}
          onRepost={async (sid) => {
            const st = stories.find((x) => x.id === sid);
            if (onOpenRepost) { setActiveStoryId(null); onOpenRepost({ type: 'story', id: sid, app: 'miragram', preview: st?.caption || st?.text || '' }); }
            else { await api(`/api/stories/${sid}/repost`, { method: 'POST' }).catch(() => {}); onRefreshStories(); }
          }}
          onDelete={async (sid) => { await api(`/api/stories/${sid}`, { method: 'DELETE' }); onRefreshStories(); }}
          onReply={async (sid, body) => {
            const res = await api<{ thread_id: string }>(`/api/stories/${sid}/reply`, { method: 'POST', body: JSON.stringify({ body }) });
            setActiveStoryId(null);
            if (res.thread_id) setDmThreadId(res.thread_id);
            setSection('messages');
            if (isMobile) setMobileDmRoom(true);
            onRefreshChats();
          }}
        />
      )}

      {showAllPeople && (
        <div onClick={() => setShowAllPeople(false)} className="fixed inset-0 z-[78] flex items-center justify-center p-4 backdrop-blur-[2px]" style={{ backgroundColor: 'var(--ig-overlay)' }}>
          <div onClick={(e) => e.stopPropagation()} className="flex max-h-[80vh] w-full max-w-md flex-col overflow-hidden rounded-2xl border shadow-2xl" style={{ backgroundColor: 'var(--ig-elevated-background)', borderColor: 'var(--ig-separator)' }}>
            <div className="flex items-center justify-between border-b px-5 py-3.5" style={{ borderColor: 'var(--ig-separator)' }}>
              <h3 className="text-[15px] font-bold">Disarankan ({personas.length})</h3>
              <button onClick={() => setShowAllPeople(false)}><X className="h-4 w-4 opacity-75" /></button>
            </div>
            <div className="flex-1 overflow-y-auto p-3 space-y-2">
              {personas.map((p) => (
                <div key={p.id} className="flex items-center justify-between gap-3 rounded-xl px-2.5 py-2 hover:bg-white/[0.05]">
                  <button type="button" onClick={() => { setShowAllPeople(false); onOpenPersonaProfile?.(p.id); }} className="flex items-center gap-3 min-w-0 text-left">
                    <Avatar initials={p.initials} gradient={p.avatar_gradient} size="sm" className="!h-[40px] !w-[40px]" />
                    <div className="min-w-0 leading-tight">
                      <p className="truncate text-[13.5px] font-semibold">{p.display_name}</p>
                      <p className="truncate text-[11.5px]" style={{ color: 'var(--ig-secondary-text)' }}>@{p.handle}</p>
                    </div>
                  </button>
                  <button onClick={() => { setShowAllPeople(false); startDmWithPersona(p.id); }} className="shrink-0 text-[12px] font-semibold" style={{ color: 'var(--ig-link)' }}>
                    Pesan
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Mobile Profile Hamburger Bottom Menu */}
      {profileMenuOpen && (
        <div onClick={() => setProfileMenuOpen(false)} className="anim-fade-in fixed inset-0 z-[78] flex items-end justify-center bg-black/65">
          <div onClick={(e) => e.stopPropagation()} className="anim-slide-up w-full rounded-t-3xl border-t border-white/10 bg-[#1c1e21] p-4 pb-safe space-y-1.5 text-white">
            <div className="mx-auto mb-2 h-1 w-10 rounded-full bg-white/20" />
            <button onClick={() => { setProfileMenuOpen(false); onOpenCommand('telemetry'); }} className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-[14px] font-semibold hover:bg-white/10">
              <Eye className="h-5 w-5 text-[#708dff]" /> Cermin Ego & Analitik
            </button>
            <button onClick={() => { setProfileMenuOpen(false); onOpenCommand('settings'); }} className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-[14px] font-semibold hover:bg-white/10">
              <BookOpen className="h-5 w-5 text-[#face15]" /> Training & Buku
            </button>
            <button onClick={() => { setProfileMenuOpen(false); onToggleTheme(); }} className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-[14px] font-semibold hover:bg-white/10">
              {isDark ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />} Ganti tema
            </button>
            <button onClick={() => { setProfileMenuOpen(false); setProfileTab('saved'); }} className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-[14px] font-semibold hover:bg-white/10">
              <Bookmark className="h-5 w-5" /> Tersimpan
            </button>
            <div className="my-1 h-px bg-white/10" />
            <button onClick={() => { setProfileMenuOpen(false); onSwitchApp('tiktoxin'); }} className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-[14px] font-semibold hover:bg-white/10">
              <Clapperboard className="h-5 w-5 text-[#fe2c55]" /> Buka TikToxin
            </button>
            <button onClick={() => { setProfileMenuOpen(false); onSwitchApp('chatarsis'); }} className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-[14px] font-semibold hover:bg-white/10">
              <Send className="h-5 w-5 text-emerald-400" /> Buka Chatarsis
            </button>
            <button onClick={() => { setProfileMenuOpen(false); onSwitchApp('hub'); }} className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-[14px] font-semibold hover:bg-white/10">
              <LayoutGrid className="h-5 w-5" /> Launcher Hub
            </button>
          </div>
        </div>
      )}

      <StoryCreatorModal
        open={showAddStory}
        app="miragram"
        title={composerKind === 'note' ? 'Buat Note / Story Baru' : 'Buat Story Miragram (Foto / Video / Lagu)'}
        isDark={isDark}
        onClose={() => { setShowAddStory(false); setComposerKind('story'); }}
        onCreated={onRefreshStories}
      />

      {/* Exact Instagram 2026 Mobile Bottom 5-Tab Bar (f_001: Home | Reels | DM | Explore | Profile) */}
      {isMobile && !(section === 'messages' && mobileDmRoom) && !reelsShrunk && (
        <nav
          className="fixed bottom-0 left-0 right-0 z-40 flex min-h-[52px] items-center justify-around border-t pt-1 pb-safe"
          style={{ backgroundColor: 'var(--ig-primary-background)', borderColor: 'var(--ig-separator)' }}
        >
          <button onClick={() => (section === 'home' ? handleRefreshFeed() : setSection('home'))} aria-label="Home">
            <Home className={`h-[24px] w-[24px] ${section === 'home' ? 'fill-current' : ''}`} />
          </button>
          <button onClick={() => setSection('reels')} aria-label="Reels">
            <Clapperboard className={`h-[24px] w-[24px] ${section === 'reels' ? 'text-white' : 'opacity-80'}`} strokeWidth={section === 'reels' ? 2.4 : 1.9} />
          </button>
          <button onClick={() => { setSection('messages'); setMobileDmRoom(false); }} className="relative" aria-label="Messages">
            <Send className={`h-[23px] w-[23px] ${section === 'messages' ? 'fill-current' : ''}`} />
            {igDmUnread > 0 && (
              <span className="absolute -top-1.5 -right-2 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[9px] font-bold text-white" style={{ backgroundColor: 'var(--ig-badge)' }}>
                {igDmUnread}
              </span>
            )}
          </button>
          <button onClick={() => setSection('explore')} aria-label="Explore">
            <Search className="h-[24px] w-[24px]" strokeWidth={section === 'explore' ? 2.6 : 1.9} />
          </button>
          <button onClick={() => setSection('profile')} aria-label="Profile">
            <div className={`rounded-full p-[1.5px] ${section === 'profile' ? 'ring-2 ring-white' : ''}`}>
              <Avatar initials={state.user_profile.avatar_initials} gradient={state.user_profile.avatar_color} size="xs" className="!h-[24px] !w-[24px] !text-[9px]" />
            </div>
          </button>
        </nav>
      )}
    </div>
  );
};
