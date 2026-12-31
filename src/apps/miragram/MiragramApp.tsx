import React, { useMemo, useState } from 'react';
import {
  Home, Clapperboard, Send, Search, Heart, PlusSquare, Menu,
  MessageCircle, Bookmark, Repeat2, MoreHorizontal, Trash2,
  ChevronLeft, ChevronRight, ChevronDown, SquarePen, X, Eye, Smile, Grid, Cpu, Sun, Moon,
  SlidersHorizontal, Info, Phone, Video, Mic, Image as ImageIcon, Sticker, LayoutGrid, ArrowLeft,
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
  onOpenUpload: (app: 'tiktoxin' | 'miragram') => void;
  onSharePost: (post: Post) => void;
  onOpenRepost?: (t: { type: 'post' | 'story'; id: string; app: 'tiktoxin' | 'miragram' | 'chatarsis'; preview: string }) => void;
  onOpenPersonaProfile?: (personaId: string) => void;
  onSwitchApp: (app: AppKey) => void;
  onOpenCommand: (tab?: 'mcp' | 'telemetry' | 'personas' | 'settings') => void;
  onOpenProfileEdit: () => void;
  onToggleTheme: () => void;
  onReadAllNotifs: () => void;
}

type Section = 'home' | 'messages' | 'profile';

/** Unified Dopamind brand mark across all apps */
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
  onOpenUpload,
  onSharePost,
  onOpenRepost,
  onOpenPersonaProfile,
  onSwitchApp,
  onOpenCommand,
  onOpenProfileEdit,
  onToggleTheme,
  onReadAllNotifs,
}) => {
  const isDark = state.theme === 'dark';
  const isMobile = useIsMobile();
  const [mobileDmRoom, setMobileDmRoom] = useState(false);
  const clearedDmRef = React.useRef<Record<string, number>>({});
  const feedMainRef = React.useRef<HTMLElement>(null);
  const [section, setSection] = useState<Section>('home');
  const [searchOpen, setSearchOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [detailPostId, setDetailPostId] = useState<string | null>(null);
  const [activeStoryId, setActiveStoryId] = useState<string | null>(null);
  const [modalComment, setModalComment] = useState('');
  const [replyTo, setReplyTo] = useState<PostComment | null>(null);
  const modalCommentInputRef = React.useRef<HTMLInputElement>(null);
  const [popHeartId, setPopHeartId] = useState<string | null>(null);
  const [expandedCaps, setExpandedCaps] = useState<Record<string, boolean>>({});
  const [carouselIdx, setCarouselIdx] = useState<Record<string, number>>({});
  const [followedSet, setFollowedSet] = useState<Record<string, boolean>>({});
  const [menuPostId, setMenuPostId] = useState<string | null>(null);
  const [profileTab, setProfileTab] = useState<'posts' | 'reposted' | 'saved'>('posts');
  const [showAddStory, setShowAddStory] = useState(false);
  const [composerKind, setComposerKind] = useState<'story' | 'note'>('story');
  const [showAllPeople, setShowAllPeople] = useState(false);
  const [newStoryText, setNewStoryText] = useState('');
  const [dmThreadId, setDmThreadId] = useState<string | null>(null);
  const [dmSearch, setDmSearch] = useState('');
  const [dmMessages, setDmMessages] = useState<ChatMessage[]>([]);
  const [dmDraft, setDmDraft] = useState('');
  const [dmPickerOpen, setDmPickerOpen] = useState(false);
  const [dmRecording, setDmRecording] = useState(false);
  const [modalEmojiOpen, setModalEmojiOpen] = useState(false);
  const dmFileRef = React.useRef<HTMLInputElement>(null);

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

  const activeDmThread = useMemo(
    () => (dmThreadId ? threads.find((t) => t.id === dmThreadId) || null : null),
    [threads, dmThreadId]
  );

  React.useEffect(() => {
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

  React.useEffect(() => {
    setReplyTo(null);
  }, [detailPostId]);

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (detailPostId) setDetailPostId(null);
      else if (activeStoryId) setActiveStoryId(null);
      else if (showAllPeople) setShowAllPeople(false);
      else if (showAddStory) setShowAddStory(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [detailPostId, activeStoryId, showAllPeople, showAddStory]);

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

  function startReplyToComment(comment: PostComment, postId?: string) {
    if (postId && detailPostId !== postId) {
      setDetailPostId(postId);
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
    setSearchOpen(false);
    setNotifOpen(false);
    setDetailPostId(null);
    feedMainRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
    onRefreshFeed?.();
  }

  React.useEffect(() => {
    if (!focusTarget || focusTarget.app !== 'miragram') return;
    setSection('home');
    setSearchOpen(false);
    setNotifOpen(false);
    setDetailPostId(focusTarget.postId);
    onClearFocusTarget?.();
  }, [focusTarget?.ts]);

  React.useEffect(() => {
    if (!registerBackHandler) return;
    registerBackHandler(() => {
      if (modalEmojiOpen) { setModalEmojiOpen(false); return true; }
      if (dmPickerOpen) { setDmPickerOpen(false); return true; }
      if (moreOpen) { setMoreOpen(false); return true; }
      if (activeStoryId) { setActiveStoryId(null); return true; }
      if (showAddStory) { setShowAddStory(false); return true; }
      if (showAllPeople) { setShowAllPeople(false); return true; }
      if (detailPostId) { setDetailPostId(null); return true; }
      if (searchOpen) { setSearchOpen(false); return true; }
      if (notifOpen) { setNotifOpen(false); return true; }
      if (mobileDmRoom) { setMobileDmRoom(false); return true; }
      if (section !== 'home') { setSection('home'); return true; }
      return false;
    });
    return () => registerBackHandler(null);
  }, [registerBackHandler, modalEmojiOpen, dmPickerOpen, moreOpen, activeStoryId, showAddStory, showAllPeople, detailPostId, searchOpen, notifOpen, mobileDmRoom, section]);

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

  function openStory(s: Story) {
    setActiveStoryId(s.id);
  }

  async function createStory(e: React.FormEvent) {
    e.preventDefault();
    if (!newStoryText.trim()) return;
    await api('/api/stories', {
      method: 'POST',
      body: JSON.stringify({
        text: newStoryText.trim(),
        bg_gradient: 'from-slate-800 via-zinc-900 to-[#0c1014]',
      }),
    });
    setNewStoryText('');
    setShowAddStory(false);
    onRefreshStories();
  }

  const profilePosts = posts.filter((p) =>
    profileTab === 'posts' ? p.author_type === 'user' : profileTab === 'reposted' ? p.user_reposted === 1 : p.saved === 1
  );

  // Exact CSS variable theme tokens from live 2026 Instagram (__fb-dark-mode)
  const bgStyle: React.CSSProperties = {
    backgroundColor: 'var(--ig-primary-background)',
    color: 'var(--ig-primary-text)',
  };

  return (
    <div className="relative flex h-full w-full min-h-0 overflow-hidden" style={bgStyle}>
      {/* Exact 72px Narrow Icon-Only Left Nav Rail (Desktop only) */}
      {!isMobile && (
      <aside className="relative z-20 flex w-[72px] shrink-0 flex-col items-center justify-between py-6">
        {/* Miragram Logo -> Refresh feed */}
        <button
          onClick={handleRefreshFeed}
          className="flex h-[48px] w-[48px] items-center justify-center rounded-xl transition hover:bg-white/[0.08]"
          title="Segarkan feed Miragram"
        >
          <MiragramGlyph />
        </button>

        {/* Vertically Centered Core Icon Stack (52px stride matching real 2026 IG!) */}
        <nav className="flex flex-col items-center gap-1">
          {[
            {
              id: 'home',
              label: 'Home',
              icon: Home,
              filled: section === 'home' && !searchOpen && !notifOpen,
              active: section === 'home' && !searchOpen && !notifOpen,
              onClick: () => { setSection('home'); setSearchOpen(false); setNotifOpen(false); },
            },
            {
              id: 'reels',
              label: 'Reels (TikToxin)',
              icon: Clapperboard,
              onClick: () => onSwitchApp('tiktoxin'),
            },
            {
              id: 'messages',
              label: 'Messages',
              icon: Send,
              filled: section === 'messages',
              active: section === 'messages',
              badge: state.counts.unread_by_app?.miragram ?? 0,
              onClick: () => { setSection('messages'); setSearchOpen(false); setNotifOpen(false); },
            },
            {
              id: 'search',
              label: 'Search',
              icon: Search,
              active: searchOpen,
              onClick: () => { setSearchOpen((v) => !v); setNotifOpen(false); },
            },
            {
              id: 'notif',
              label: 'Notifications',
              icon: Heart,
              dot: igUnread > 0,
              active: notifOpen,
              onClick: () => {
                setNotifOpen((v) => !v);
                setSearchOpen(false);
                if (igUnread > 0) onReadAllNotifs();
              },
            },
            {
              id: 'profile',
              label: 'Profile',
              icon: null,
              active: section === 'profile' && !searchOpen && !notifOpen,
              onClick: () => { setSection('profile'); setSearchOpen(false); setNotifOpen(false); },
            },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                onClick={item.onClick}
                title={item.label}
                className={`relative flex h-[48px] w-[48px] items-center justify-center rounded-xl transition ${
                  item.active && item.id === 'messages' ? 'bg-[#25292e]' : 'hover:bg-white/[0.08]'
                }`}
              >
                {Icon ? (
                  <Icon
                    className={`h-[24px] w-[24px] ${item.filled ? 'fill-current' : ''}`}
                    strokeWidth={item.active ? 2.4 : 1.9}
                  />
                ) : (
                  <div className={`rounded-full p-[1.5px] ${item.active ? 'ring-2 ring-white' : ''}`}>
                    <Avatar
                      initials={state.user_profile.avatar_initials}
                      gradient={state.user_profile.avatar_color}
                      size="xs"
                      className="!h-[24px] !w-[24px] !text-[9px]"
                    />
                  </div>
                )}
                {item.dot && (
                  <span
                    className="absolute top-[11px] right-[10px] h-[8px] w-[8px] rounded-full"
                    style={{ backgroundColor: 'var(--ig-badge)' }}
                  />
                )}
                {item.badge ? (
                  <span
                    className="absolute top-[8px] right-[6px] flex h-[16px] min-w-[16px] items-center justify-center rounded-full px-1 text-[9px] font-bold text-white"
                    style={{ backgroundColor: 'var(--ig-badge)' }}
                  >
                    {item.badge}
                  </span>
                ) : null}
              </button>
            );
          })}

          {/* Slightly separated Post (+) button matching real 2026 IG */}
          <button
            onClick={() => onOpenUpload('miragram')}
            title="Create post"
            className="mt-8 flex h-[48px] w-[48px] items-center justify-center rounded-xl transition hover:bg-white/[0.08]"
          >
            <PlusSquare className="h-[24px] w-[24px]" strokeWidth={1.9} />
          </button>
        </nav>

        {/* Bottom Hamburger More Menu */}
        <div className="relative">
          <button
            onClick={() => setMoreOpen((v) => !v)}
            title="More"
            className="flex h-[48px] w-[48px] items-center justify-center rounded-xl transition hover:bg-white/[0.08]"
          >
            <Menu className="h-[24px] w-[24px]" strokeWidth={2} />
          </button>
          {moreOpen && (
            <div
              className="anim-scale-in absolute bottom-14 left-0 z-40 w-[230px] rounded-2xl p-2 shadow-2xl border"
              style={{
                backgroundColor: 'var(--ig-elevated-background)',
                borderColor: 'var(--ig-separator)',
              }}
            >
              <div className="px-3 py-2">
                <p className="font-editorial text-2xl italic leading-none">Miragram</p>
                <p className="mt-0.5 text-[10px]" style={{ color: 'var(--ig-secondary-text)' }}>
                  Cermin realitas · Dopamind
                </p>
              </div>
              <div className="my-1 h-px" style={{ backgroundColor: 'var(--ig-separator)' }} />
              <button
                onClick={() => { setMoreOpen(false); onOpenCommand('mcp'); }}
                className="flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-[13px] font-medium hover:bg-white/[0.06]"
              >
                <span className="flex items-center gap-2.5"><Cpu className="h-4 w-4" /> Antrian MCP</span>
                <span className="text-xs font-bold" style={{ color: 'var(--ig-link)' }}>{state.counts.pending_mcp}</span>
              </button>
              <button
                onClick={() => { setMoreOpen(false); onOpenCommand('telemetry'); }}
                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-[13px] font-medium hover:bg-white/[0.06]"
              >
                <SlidersHorizontal className="h-4 w-4" /> Cermin Ego
              </button>
              <button
                onClick={() => { setMoreOpen(false); onToggleTheme(); }}
                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-[13px] font-medium hover:bg-white/[0.06]"
              >
                {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
                Switch appearance
              </button>
              <div className="my-1 h-px" style={{ backgroundColor: 'var(--ig-separator)' }} />
              <button
                onClick={() => { setMoreOpen(false); onSwitchApp('hub'); }}
                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-[13px] font-medium hover:bg-white/[0.06]"
              >
                <LayoutGrid className="h-4 w-4" /> Launcher Hub
              </button>
              <button
                onClick={() => { setMoreOpen(false); onSwitchApp('tiktoxin'); }}
                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-[13px] font-medium hover:bg-white/[0.06]"
              >
                <Clapperboard className="h-4 w-4" /> Switch to TikToxin
              </button>
              <button
                onClick={() => { setMoreOpen(false); onSwitchApp('chatarsis'); }}
                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-[13px] font-medium hover:bg-white/[0.06]"
              >
                <Send className="h-4 w-4" /> Open Chatarsis (WA)
              </button>
            </div>
          )}
        </div>
      </aside>
      )}

      {/* Slide-over Search Drawer (Full-screen overlay on mobile) */}
      {searchOpen && (
        <div
          className={`${isMobile ? 'fixed inset-0 z-30 w-full pt-safe' : 'anim-slide-left z-10 min-h-0 w-[300px] sm:w-[340px] shrink-0 border-r'} p-5 overflow-y-auto overflow-x-hidden scroll-safe`}
          style={{
            backgroundColor: 'var(--ig-primary-background)',
            borderColor: 'var(--ig-separator)',
          }}
        >
          <div className="mb-5 flex items-center justify-between">
            <h2 className="text-[22px] font-bold">Search</h2>
            {isMobile && (
              <button onClick={() => setSearchOpen(false)} className="rounded-full p-1.5 opacity-80 hover:bg-white/10" aria-label="Tutup">
                <X className="h-5 w-5" />
              </button>
            )}
          </div>
          <input
            autoFocus
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search"
            className="w-full rounded-full px-4 py-2.5 text-sm outline-none"
            style={{ backgroundColor: 'var(--ig-secondary-background)', color: 'var(--ig-primary-text)' }}
          />
          <div className="mt-5 space-y-2">
            {filteredPosts.map((p) => (
              <button
                key={p.id}
                onClick={() => setDetailPostId(p.id)}
                className="flex w-full items-center gap-3 rounded-xl p-2 text-left hover:bg-white/[0.06]"
              >
                <div className={`h-11 w-11 shrink-0 overflow-hidden rounded-xl bg-gradient-to-br ${p.bg_gradient}`}>
                  {p.media_urls[0] && p.media_type === 'image' && (
                    <img src={p.media_urls[0]} alt="" className="h-full w-full object-cover" />
                  )}
                </div>
                <div className="min-w-0">
                  <p className="truncate text-[13px] font-semibold">{p.title || p.caption}</p>
                  <p className="text-[11px]" style={{ color: 'var(--ig-secondary-text)' }}>
                    {p.domain_label} · {p.views_count} views
                  </p>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Slide-over Notifications Drawer (Full-screen overlay on mobile) */}
      {notifOpen && (
        <div
          className={`${isMobile ? 'fixed inset-0 z-30 w-full pt-safe' : 'anim-slide-left z-10 min-h-0 w-[300px] sm:w-[360px] shrink-0 border-r'} p-5 overflow-y-auto overflow-x-hidden scroll-safe`}
          style={{
            backgroundColor: 'var(--ig-primary-background)',
            borderColor: 'var(--ig-separator)',
          }}
        >
          <div className="mb-5 flex items-center justify-between">
            <h2 className="text-[22px] font-bold">Notifications</h2>
            {isMobile && (
              <button onClick={() => setNotifOpen(false)} className="rounded-full p-1.5 opacity-80 hover:bg-white/10" aria-label="Tutup">
                <X className="h-5 w-5" />
              </button>
            )}
          </div>
          <div className="space-y-2">
            {notifications.map((n) => (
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
                    setMobileDmRoom(true);
                  }
                }}
                className={`flex w-full items-start gap-3 rounded-xl px-2.5 py-2 text-left transition hover:bg-white/[0.08] ${!n.read ? 'bg-white/[0.05]' : ''}`}
              >
                <Avatar initials={n.persona?.initials || 'DM'} gradient={n.persona?.avatar_gradient} size="sm" />
                <div className="min-w-0 flex-1 text-[13px]">
                  <p className="leading-snug">{n.preview}</p>
                  <p className="mt-0.5 text-[11px]" style={{ color: 'var(--ig-tertiary-text)' }}>
                    {n.app} · {timeAgo(n.created_at)}{n.target_type === 'post' ? ' · Lihat →' : ''}
                  </p>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Home Feed — Exact 2026 Instagram Layout (edge-to-edge native mobile + safe top) */}
      {section === 'home' && (
        <main ref={feedMainRef} className={`flex flex-1 min-h-0 min-w-0 flex-col md:flex-row justify-center overflow-y-auto overflow-x-hidden scroll-safe ${isMobile ? 'px-0 pb-[calc(4.25rem+var(--dm-safe-bottom))]' : 'px-4 sm:px-6 py-6'}`}>
          {isMobile && (
            <header
              className="sticky top-0 z-20 flex w-full shrink-0 items-center justify-between border-b px-4 backdrop-blur"
              style={{
                paddingTop: 'var(--dm-safe-top)',
                minHeight: 'calc(52px + var(--dm-safe-top))',
                backgroundColor: isDark ? 'rgba(12,16,20,0.95)' : 'rgba(255,255,255,0.95)',
                borderColor: 'var(--ig-separator)',
              }}
            >
              <button onClick={handleRefreshFeed} title="Segarkan feed Miragram" className="font-editorial text-2xl italic tracking-tight active:opacity-70">
                Miragram
              </button>
              <div className="flex items-center gap-4">
                <button
                  onClick={() => { setNotifOpen((v) => !v); setSearchOpen(false); if (igUnread > 0) onReadAllNotifs(); }}
                  className="relative"
                >
                  <Heart className="h-[22px] w-[22px]" />
                  {igUnread > 0 && <span className="absolute -top-0.5 -right-0.5 h-2 w-2 rounded-full" style={{ backgroundColor: 'var(--ig-badge)' }} />}
                </button>
                <button
                  onClick={() => { setSection('messages'); setMobileDmRoom(false); }}
                  className="relative"
                >
                  <Send className="h-[21px] w-[21px]" />
                  {(state.counts.unread_by_app?.miragram ?? 0) > 0 && (
                    <span className="absolute -top-1.5 -right-2 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[9px] font-bold text-white" style={{ backgroundColor: 'var(--ig-badge)' }}>
                      {state.counts.unread_by_app?.miragram}
                    </span>
                  )}
                </button>
              </div>
            </header>
          )}
          <div className={`flex w-full min-w-0 max-w-[1000px] justify-center gap-8 xl:gap-[96px] ${isMobile ? 'pt-2.5 px-0' : ''}`}>
            {/* Fluid Center Column (edge-to-edge on mobile, max 470px on desktop) */}
            <div className={`${isMobile ? 'w-full min-w-0 max-w-none px-0 pb-24' : 'w-full max-w-[470px] shrink-0 pb-16'} space-y-5`}>
              {/* Compact Stories Strip (clean, borderless on #0C1014) */}
              {stories.length > 0 && (
                <div className={`flex items-center gap-3.5 overflow-x-auto pb-2 no-scrollbar ${isMobile ? 'px-3' : ''}`}>
                  <button
                    onClick={() => setShowAddStory(true)}
                    className="flex shrink-0 flex-col items-center gap-1"
                  >
                    <div className="relative">
                      <Avatar
                        initials={state.user_profile.avatar_initials}
                        gradient={state.user_profile.avatar_color}
                        size="lg"
                        className="!h-[56px] !w-[56px]"
                      />
                      <span
                        className="absolute right-0 bottom-0 flex h-[18px] w-[18px] items-center justify-center rounded-full border-2 text-[11px] font-bold text-white"
                        style={{ borderColor: 'var(--ig-primary-background)', backgroundColor: 'var(--ig-primary-button)' }}
                      >
                        +
                      </span>
                    </div>
                    <span className="w-16 truncate text-center text-[11px]" style={{ color: 'var(--ig-secondary-text)' }}>
                      Your story
                    </span>
                  </button>
                  {[...stories]
                    .sort((a, b) => Number(Boolean(a.seen_by_user)) - Number(Boolean(b.seen_by_user)))
                    .map((s) => {
                      const isSeen = Boolean(s.seen_by_user) && s.author_type === 'persona';
                      const isCF = Boolean(s.close_friends);
                      return (
                        <button
                          key={s.id}
                          onClick={() => openStory(s)}
                          className={`anim-btn-press flex shrink-0 flex-col items-center gap-1 transition ${isSeen ? 'opacity-55 hover:opacity-90' : ''}`}
                          title={isCF ? 'Close Friends' : isSeen ? 'Sudah dilihat' : 'Belum dilihat'}
                        >
                          <div className={isSeen ? 'rounded-full p-[2px] ring-2 ring-zinc-500/60' : isCF ? 'rounded-full p-[2px] ring-2 ring-[#21c063]' : ''}>
                            <Avatar
                              initials={s.persona?.initials || state.user_profile.avatar_initials}
                              gradient={s.persona?.avatar_gradient || state.user_profile.avatar_color}
                              size="lg"
                              ring={!isSeen && !s.seen_by_user && !isCF}
                              className="!h-[56px] !w-[56px]"
                            />
                          </div>
                          <span className="w-16 truncate text-center text-[11px]" style={{ color: isSeen ? 'var(--ig-secondary-text)' : 'var(--ig-primary-text)' }}>
                            {s.author_type === 'user' ? 'kamu' : s.persona?.display_name}
                          </span>
                        </button>
                      );
                    })}
                </div>
              )}

              {/* Feed Posts (seamless #0C1014, 468px bordered media, 2026 inline counts!) */}
              {posts.map((post) => {
                const idx = carouselIdx[post.id] || 0;
                const media = post.media_urls[idx];
                const authorHandle = post.author_type === 'persona' ? post.author_persona?.handle : state.user_profile.handle;
                const expanded = expandedCaps[post.id];

                return (
                  <article
                    key={post.id}
                    className="border-b pb-5"
                    style={{ borderColor: 'var(--ig-separator)' }}
                  >
                    {/* Header: 32px avatar, bold username • 4d, Follow pill (#25292E), ••• */}
                    <div className={`mb-2.5 flex items-center justify-between ${isMobile ? 'px-3' : 'px-1'}`}>
                      <button
                        type="button"
                        onClick={() => post.author_type === 'persona' && post.author_persona_id && onOpenPersonaProfile?.(post.author_persona_id)}
                        className="flex items-center gap-3 min-w-0 text-left hover:opacity-85"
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
                          size="sm"
                          ring={post.ego_heat >= 75}
                          className="!h-[32px] !w-[32px] !text-[11px]"
                        />
                        <div className="min-w-0 leading-tight">
                          <div className="flex items-center gap-1.5">
                            <span className="text-[14px] font-semibold">{authorHandle}</span>
                            <span className="text-[13px]" style={{ color: 'var(--ig-secondary-text)' }}>
                              • {timeAgo(post.created_at)}
                            </span>
                          </div>
                          <p className="text-[12px]" style={{ color: 'var(--ig-secondary-text)' }}>
                            {post.domain_label}
                          </p>
                        </div>
                      </button>

                      <div className="relative flex items-center gap-2.5">
                        {post.author_type === 'persona' ? (
                          <button
                            onClick={() =>
                              setFollowedSet((prev) => ({ ...prev, [post.id]: !prev[post.id] }))
                            }
                            className="h-[32px] rounded-xl px-3.5 text-[13px] font-semibold transition hover:opacity-90"
                            style={{
                              backgroundColor: 'var(--ig-secondary-background)',
                              color: 'var(--ig-primary-text)',
                            }}
                          >
                            {followedSet[post.id] ? 'Following' : 'Follow'}
                          </button>
                        ) : state.spoiler_tags ? (
                          <button
                            onClick={() => onOpenCommand('telemetry')}
                            className="h-[32px] rounded-xl px-3.5 text-[13px] font-semibold transition hover:opacity-90"
                            style={{
                              backgroundColor: 'var(--ig-secondary-background)',
                              color: post.ego_heat >= 75 ? '#ff7b89' : 'var(--ig-primary-text)',
                            }}
                          >
                            {heatLabel(post.ego_heat)}
                          </button>
                        ) : null}
                        <button
                          onClick={() => setMenuPostId(menuPostId === post.id ? null : post.id)}
                          className="p-1 opacity-85 hover:opacity-100"
                        >
                          <MoreHorizontal className="h-5 w-5" />
                        </button>
                        {menuPostId === post.id && (
                          <div
                            className="absolute top-9 right-0 z-20 w-44 rounded-2xl border p-1.5 text-xs shadow-xl"
                            style={{ backgroundColor: 'var(--ig-elevated-background)', borderColor: 'var(--ig-separator)' }}
                          >
                            <button
                              onClick={() => { setDetailPostId(post.id); setMenuPostId(null); }}
                              className="flex w-full items-center gap-2 rounded-xl px-3 py-2 hover:bg-white/[0.06]"
                            >
                              <Eye className="h-3.5 w-3.5" /> Detail & Komentar
                            </button>
                            <button
                              onClick={() => { interact(post, 'repost'); setMenuPostId(null); }}
                              className="flex w-full items-center gap-2 rounded-xl px-3 py-2 hover:bg-white/[0.06]"
                            >
                              <Repeat2 className="h-3.5 w-3.5" /> {post.user_reposted ? 'Batal Repost' : 'Repost'}
                            </button>
                            {post.author_type === 'user' && (
                              <button
                                onClick={() => deletePost(post.id)}
                                className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-rose-400 hover:bg-rose-500/10"
                              >
                                <Trash2 className="h-3.5 w-3.5" /> Hapus
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Media Frame: Full-width uncropped official embeds; natural adaptive framing (auto / 1:1 / 4:5 / 4:3 / 9:16 / 16:9) for local media */}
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
                            post.aspect_ratio === '1:1'
                              ? 'aspect-square'
                              : post.aspect_ratio === '4:5'
                                ? 'aspect-[4/5]'
                                : post.aspect_ratio === '4:3'
                                  ? 'aspect-[4/3]'
                                  : post.aspect_ratio === '9:16'
                                    ? 'aspect-[9/16] max-h-[640px] mx-auto'
                                    : post.aspect_ratio === '16:9'
                                      ? 'aspect-video'
                                      : ''
                          }`}
                          style={{ borderColor: 'var(--ig-separator)' }}
                        >
                          {post.media_type === 'video' && media ? (
                            <video
                              src={media}
                              controls
                              loop
                              playsInline
                              className={
                                !post.aspect_ratio || post.aspect_ratio === 'auto'
                                  ? 'max-h-[680px] w-full h-auto object-contain bg-black'
                                  : 'h-full w-full object-cover'
                              }
                            />
                          ) : (post.media_type === 'image' || post.media_type === 'carousel') && media ? (
                            <div className="relative flex w-full items-center justify-center">
                              <img
                                src={media}
                                alt={post.title}
                                className={
                                  !post.aspect_ratio || post.aspect_ratio === 'auto'
                                    ? 'max-h-[680px] w-full h-auto object-contain bg-black'
                                    : 'h-full w-full object-cover'
                                }
                              />
                              {post.media_urls.length > 1 && (
                                <>
                                  <button
                                    onClick={() => setCarouselIdx((p) => ({ ...p, [post.id]: Math.max(0, (p[post.id] || 0) - 1) }))}
                                    className="absolute top-1/2 left-2 -translate-y-1/2 rounded-full bg-black/60 p-1 text-white"
                                  >
                                    <ChevronLeft className="h-4 w-4" />
                                  </button>
                                  <button
                                    onClick={() => setCarouselIdx((p) => ({ ...p, [post.id]: Math.min(post.media_urls.length - 1, (p[post.id] || 0) + 1) }))}
                                    className="absolute top-1/2 right-2 -translate-y-1/2 rounded-full bg-black/60 p-1 text-white"
                                  >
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

                    {/* Exact 2026 Action Row with INLINE counts next to icons */}
                    <div className={`mt-2.5 flex items-center justify-between ${isMobile ? 'px-3' : 'px-0.5'}`}>
                      <div className="flex items-center gap-4">
                        <button onClick={() => interact(post, 'like')} className="inline-flex items-center gap-1.5 transition hover:opacity-75">
                          <Heart className={`h-[24px] w-[24px] ${post.user_liked ? 'fill-[#ff3040] text-[#ff3040]' : ''}`} strokeWidth={1.8} />
                          {post.likes_count > 0 && <span className="text-[13.5px] font-semibold tabular-nums">{formatCount(post.likes_count)}</span>}
                        </button>
                        <button onClick={() => setDetailPostId(post.id)} className="inline-flex items-center gap-1.5 transition hover:opacity-75" title="Comment">
                          <MessageCircle className="h-[24px] w-[24px]" strokeWidth={1.8} />
                          {post.comments_count > 0 && <span className="text-[13.5px] font-semibold tabular-nums">{formatCount(post.comments_count)}</span>}
                        </button>
                        <button
                          onClick={() =>
                            onOpenRepost
                              ? onOpenRepost({ type: 'post', id: post.id, app: 'miragram', preview: post.title || post.caption })
                              : interact(post, 'repost')
                          }
                          className="inline-flex items-center gap-1.5 transition hover:opacity-75"
                          title="Repost dengan kata-kata & lihat repostan orang"
                        >
                          <Repeat2 className={`h-[24px] w-[24px] ${post.user_reposted ? 'text-[#21c063]' : ''}`} strokeWidth={1.9} />
                          {post.reposts_count > 0 && <span className={`text-[13.5px] font-semibold tabular-nums ${post.user_reposted ? 'text-[#21c063]' : ''}`}>{formatCount(post.reposts_count)}</span>}
                        </button>
                        <button onClick={() => onSharePost(post)} className="inline-flex items-center gap-1.5 transition hover:opacity-75" title="Share to Chatarsis">
                          <Send className="h-[22px] w-[22px]" strokeWidth={1.8} />
                          {post.shares_count > 0 && <span className="text-[13.5px] font-semibold tabular-nums">{formatCount(post.shares_count)}</span>}
                        </button>
                      </div>
                      <button onClick={() => interact(post, 'save')} className="transition hover:opacity-75">
                        <Bookmark className={`h-[23px] w-[23px] ${post.saved ? 'fill-current' : ''}`} strokeWidth={1.8} />
                      </button>
                    </div>

                    {/* Caption (clean IG rhythm, no inline comment box clutter) */}
                    <div className={`mt-2 text-[14px] leading-snug ${isMobile ? 'px-3' : 'px-0.5'}`}>
                      <strong className="mr-1.5 font-semibold">{authorHandle}</strong>
                      <span className={expanded ? '' : 'line-clamp-2'}>{post.caption}</span>
                      {post.caption.length > 95 && (
                        <button
                          onClick={() => setExpandedCaps((prev) => ({ ...prev, [post.id]: !prev[post.id] }))}
                          className="ml-1 text-[13px]"
                          style={{ color: 'var(--ig-secondary-text)' }}
                        >
                          {expanded ? 'less' : 'more'}
                        </button>
                      )}
                    </div>

                    {post.latest_repost && onOpenRepost && (
                      <button
                        onClick={() => onOpenRepost({ type: 'post', id: post.id, app: 'miragram', preview: post.title || post.caption })}
                        className={`mt-1.5 inline-flex max-w-[calc(100%-24px)] items-center gap-1.5 rounded-full border border-[#21c063]/35 bg-[#21c063]/10 px-2.5 py-0.5 text-[11.5px] hover:bg-[#21c063]/20 ${isMobile ? 'mx-3' : ''}`}
                      >
                        <Repeat2 className="h-3 w-3 shrink-0 text-[#21c063]" />
                        <span className="truncate">
                          <strong>{post.latest_repost.author_name}:</strong> {post.latest_repost.note || 'merepost ini'}
                        </span>
                      </button>
                    )}

                    <div className={`mt-1 flex flex-wrap items-center gap-3 text-[12px] ${isMobile ? 'px-3' : 'px-0.5'}`} style={{ color: 'var(--ig-secondary-text)' }}>
                      <span>{post.views_count} views</span>
                      {post.comments_count > 0 && (
                        <button onClick={() => setDetailPostId(post.id)} className="hover:underline">
                          {post.comments_count === 1 ? 'View 1 comment' : `View all ${post.comments_count} comments`}
                        </button>
                      )}
                      {state.spoiler_tags && post.mcp_status === 'pending' && (
                        <button onClick={() => onOpenCommand('mcp')} style={{ color: 'var(--ig-link)' }}>
                          Antrian MCP
                        </button>
                      )}
                      {state.spoiler_tags && post.scheduled_count > 0 && post.next_delivery_at && (
                        <span className="text-amber-300">
                          {post.scheduled_count} reaksi · {countdownLabel(post.next_delivery_at)}
                        </span>
                      )}
                    </div>

                    {post.comments.filter((c) => !c.parent_id).length > 0 && (
                      <div className={`mt-1.5 space-y-1 ${isMobile ? 'px-3' : 'px-0.5'}`}>
                        {post.comments
                          .filter((c) => !c.parent_id)
                          .slice(0, 2)
                          .map((c) => (
                            <div key={c.id} className="flex items-start justify-between gap-2 text-[13px] leading-snug">
                              <div className="min-w-0 flex-1">
                                <button
                                  type="button"
                                  onClick={() => c.persona_id && onOpenPersonaProfile?.(c.persona_id)}
                                  className="mr-1.5 font-semibold hover:underline"
                                >
                                  {c.persona?.handle || state.user_profile.handle}
                                </button>
                                <RichMessageBody
                                  text={c.body}
                                  postsIndex={allPostsIndex || posts}
                                  onOpenInternalPost={onOpenInternalPost}
                                  compact
                                  className="inline-block align-top"
                                />
                              </div>
                              <button
                                type="button"
                                onClick={() => startReplyToComment(c, post.id)}
                                className="shrink-0 text-[11.5px] font-semibold opacity-70 transition hover:opacity-100"
                                style={{ color: 'var(--ig-secondary-text)' }}
                              >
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

            {/* Right Sidebar (exact 300px profile + Switch #708DFF + Suggested + muted footer) */}
            <aside className="hidden w-[300px] shrink-0 pt-3 xl:block">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <Avatar
                    initials={state.user_profile.avatar_initials}
                    gradient={state.user_profile.avatar_color}
                    size="md"
                    className="!h-[44px] !w-[44px]"
                  />
                  <div className="leading-tight">
                    <p className="text-[14px] font-semibold">{state.user_profile.handle}</p>
                    <p className="text-[13px]" style={{ color: 'var(--ig-secondary-text)' }}>
                      {state.user_profile.display_name}
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => onOpenCommand('telemetry')}
                  className="text-[12px] font-semibold transition hover:opacity-80"
                  style={{ color: 'var(--ig-link)' }}
                >
                  Cermin
                </button>
              </div>

              <div className="mt-6 mb-3 flex items-center justify-between text-[13px]">
                <span className="font-semibold" style={{ color: 'var(--ig-secondary-text)' }}>
                  Suggested for you
                </span>
                <button onClick={() => setShowAllPeople(true)} className="text-[12px] font-semibold hover:opacity-75">
                  See all ({personas.length})
                </button>
              </div>

              <div className="space-y-3">
                {personas.slice(0, 5).map((p, idx) => (
                  <div key={p.id} className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onOpenPersonaProfile?.(p.id)}
                      className="flex items-center gap-3 min-w-0 text-left hover:opacity-85"
                    >
                      <Avatar
                        initials={p.initials}
                        gradient={p.avatar_gradient}
                        size="sm"
                        className="!h-[36px] !w-[36px] !text-[11px]"
                      />
                      <div className="min-w-0 leading-tight">
                        <p className="truncate text-[13px] font-semibold">{p.handle}</p>
                        <p className="truncate text-[11px]" style={{ color: 'var(--ig-secondary-text)' }}>
                          {state.spoiler_tags ? p.short_label : idx % 2 === 0 ? 'Suggested for you' : 'Follows you'}
                        </p>
                      </div>
                    </button>
                    <button
                      onClick={() => onOpenPersonaProfile?.(p.id)}
                      className="text-[12px] font-semibold transition hover:opacity-80"
                      style={{ color: 'var(--ig-link)' }}
                    >
                      Lihat
                    </button>
                  </div>
                ))}
              </div>

              <div className="mt-7 space-y-2 text-[11px] leading-relaxed" style={{ color: 'var(--ig-tertiary-text)' }}>
                <p>About · Help · Press · API · Privacy · Terms · Locations · Language</p>
                <p>© 2026 MIRAGRAM</p>
              </div>
            </aside>
          </div>
        </main>
      )}

      {/* Native 2026 Instagram Direct Messages View */}
      {section === 'messages' && (
        <main className={`flex min-h-0 min-w-0 flex-1 overflow-hidden overflow-x-hidden ${isMobile && !mobileDmRoom ? 'pb-[calc(3.75rem+var(--dm-safe-bottom))]' : ''}`}>
          {(!isMobile || !mobileDmRoom) && (
          <aside
            className={`flex min-h-0 ${isMobile ? 'w-full pt-safe' : 'w-[280px] lg:w-[330px] xl:w-[380px] border-r'} shrink-0 flex-col`}
            style={{ backgroundColor: 'var(--ig-primary-background)', borderColor: 'var(--ig-separator)' }}
          >
            <div className={`flex items-center justify-between px-5 ${isMobile ? 'pt-3' : 'pt-7'} pb-3`}>
              <button className="flex items-center gap-1 text-[20px] font-bold">
                <span>{state.user_profile.handle}</span>
                <ChevronDown className="h-4 w-4 opacity-70" />
              </button>
              <button
                onClick={() => setDmThreadId(threads[0]?.id || null)}
                className="flex h-[40px] w-[40px] items-center justify-center rounded-full hover:bg-white/[0.08]"
                title="New message"
              >
                <SquarePen className="h-5 w-5" />
              </button>
            </div>

            <div className="px-4 pb-4">
              <div
                className="flex h-[40px] items-center gap-2.5 rounded-full px-4"
                style={{ backgroundColor: 'var(--ig-secondary-background)' }}
              >
                <Search className="h-4 w-4 opacity-50" />
                <input
                  value={dmSearch}
                  onChange={(e) => setDmSearch(e.target.value)}
                  placeholder="Search"
                  className="w-full bg-transparent text-[14px] outline-none placeholder-[#8e8e8e]"
                />
              </div>
            </div>

            {/* Notes strip populated with active persona stories */}
            <div className="flex gap-4 overflow-x-auto px-6 pb-4 no-scrollbar">
              <button
                onClick={() => { setComposerKind('note'); setShowAddStory(true); }}
                className="flex shrink-0 flex-col items-center gap-1.5"
              >
                <div className="relative pt-4">
                  <span
                    className="absolute top-0 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[10px] shadow"
                    style={{ backgroundColor: 'var(--ig-secondary-background)', color: 'var(--ig-secondary-text)' }}
                  >
                    Tulis note...
                  </span>
                  <Avatar
                    initials={state.user_profile.avatar_initials}
                    gradient={state.user_profile.avatar_color}
                    size="lg"
                    className="!h-[64px] !w-[64px]"
                  />
                </div>
                <span className="text-[11px]" style={{ color: 'var(--ig-secondary-text)' }}>Your note</span>
              </button>
              {stories.filter((s) => s.author_type === 'persona').slice(0, 6).map((s) => (
                <button
                  key={s.id}
                  onClick={() => openStory(s)}
                  className="flex shrink-0 flex-col items-center gap-1.5"
                >
                  <div className="relative pt-4">
                    <span
                      className="absolute top-0 left-1/2 max-w-[90px] -translate-x-1/2 truncate rounded-full px-2 py-0.5 text-[9.5px] shadow"
                      style={{ backgroundColor: 'var(--ig-secondary-background)', color: 'var(--ig-primary-text)' }}
                    >
                      {s.music_title ? '♪ ' : ''}{(s.caption || s.text || '...').slice(0, 16)}
                    </span>
                    <Avatar
                      initials={s.persona?.initials || 'DM'}
                      gradient={s.persona?.avatar_gradient}
                      size="lg"
                      className="!h-[64px] !w-[64px]"
                    />
                  </div>
                  <span className="w-16 truncate text-center text-[11px]" style={{ color: 'var(--ig-secondary-text)' }}>
                    {s.persona?.display_name}
                  </span>
                </button>
              ))}
            </div>

            <div className="flex items-center justify-between px-6 pb-2 text-[15px]">
              <span className="font-bold">Messages</span>
              <span className="text-[13px] font-semibold" style={{ color: 'var(--ig-secondary-text)' }}>Requests</span>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto scroll-safe px-2 pb-4">
              {threads
                .filter((t) => !dmSearch.trim() || t.title.toLowerCase().includes(dmSearch.toLowerCase()))
                .map((t) => {
                  const active = activeDmThread?.id === t.id;
                  return (
                    <button
                      key={t.id}
                      onClick={() => { setDmThreadId(t.id); if (isMobile) setMobileDmRoom(true); }}
                      className={`flex w-full items-center gap-3 rounded-xl px-4 py-2.5 text-left transition ${
                        active ? 'bg-white/[0.08]' : 'hover:bg-white/[0.04]'
                      }`}
                    >
                      <Avatar
                        initials={t.initials}
                        gradient={t.avatar_gradient}
                        size="md"
                        online={Boolean(t.is_online)}
                        className="!h-[52px] !w-[52px]"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1.5">
                          <p className="truncate text-[14px] font-medium">{t.title}</p>
                          <StreakBadge count={t.streak_count} compact />
                        </div>
                        <p className="truncate text-[12.5px]" style={{ color: 'var(--ig-secondary-text)' }}>
                          {t.typing_persona
                            ? 'Typing...'
                            : t.last_message?.body || 'Start a conversation'}
                        </p>
                      </div>
                      {t.unread_count > 0 && (
                        <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: '#4a5df9' }} />
                      )}
                    </button>
                  );
                })}
            </div>
          </aside>
          )}

          {/* Right DM Chat Pane */}
          {(!isMobile || mobileDmRoom) && (
          <div className="flex min-w-0 flex-1 flex-col" style={{ backgroundColor: 'var(--ig-primary-background)' }}>
            {activeDmThread ? (
              <>
                <header
                  className="flex shrink-0 items-center justify-between border-b px-3 sm:px-5"
                  style={{
                    paddingTop: isMobile ? 'var(--dm-safe-top)' : undefined,
                    minHeight: isMobile ? 'calc(60px + var(--dm-safe-top))' : '77px',
                    borderColor: 'var(--ig-separator)',
                  }}
                >
                  <div className="flex items-center gap-2.5">
                    {isMobile && (
                      <button
                        onClick={() => setMobileDmRoom(false)}
                        className="rounded-full p-1.5 opacity-85 hover:bg-white/10"
                      >
                        <ArrowLeft className="h-5 w-5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => activeDmThread.persona_id && onOpenPersonaProfile?.(activeDmThread.persona_id)}
                      className="flex items-center gap-3 text-left"
                    >
                    <Avatar initials={activeDmThread.initials} gradient={activeDmThread.avatar_gradient} size="sm" online={Boolean(activeDmThread.is_online)} className="!h-[40px] !w-[40px] sm:!h-[44px] sm:!w-[44px]" />
                    <div className="leading-tight">
                      <div className="flex items-center gap-2">
                        <p className="text-[15px] font-semibold">{activeDmThread.title}</p>
                        <StreakBadge count={activeDmThread.streak_count} compact />
                      </div>
                      <p className="text-[12px]" style={{ color: 'var(--ig-secondary-text)' }}>
                        {activeDmThread.typing_persona
                          ? 'Sedang mengetik...'
                          : activeDmThread.is_online
                            ? 'Active now'
                            : activeDmThread.last_seen_at
                              ? `Active ${timeAgo(activeDmThread.last_seen_at)} ago`
                              : activeDmThread.persona?.handle || 'Offline'}
                      </p>
                    </div>
                    </button>
                  </div>
                  <div className="flex items-center gap-4">
                    <button onClick={() => setDmRecording(true)} className="opacity-85 hover:opacity-100" title="Kirim Voice Note (id-ID)">
                      <Phone className="h-[22px] w-[22px]" strokeWidth={1.8} />
                    </button>
                    <button onClick={() => dmFileRef.current?.click()} className="opacity-85 hover:opacity-100" title="Kirim video / foto">
                      <Video className="h-[24px] w-[24px]" strokeWidth={1.8} />
                    </button>
                    <button onClick={() => onSwitchApp('chatarsis')} className="opacity-85 hover:opacity-100" title="Buka di Chatarsis">
                      <Info className="h-[22px] w-[22px]" strokeWidth={1.8} />
                    </button>
                  </div>
                </header>

                <div className="flex-1 min-h-0 overflow-y-auto scroll-safe px-5 py-5 space-y-2.5">
                  {/* Centered Profile Intro Card matching step_84_shot_1.png */}
                  <div className="flex flex-col items-center gap-2 pt-4 pb-8 text-center">
                    <Avatar initials={activeDmThread.initials} gradient={activeDmThread.avatar_gradient} size="xl" className="!h-[96px] !w-[96px] !text-2xl" />
                    <p className="mt-1 text-[18px] font-bold">{activeDmThread.title}</p>
                    <p className="text-[13px]" style={{ color: 'var(--ig-secondary-text)' }}>
                      {activeDmThread.persona?.handle || 'grup'} · Miragram
                    </p>
                    <button
                      onClick={() => onSwitchApp('chatarsis')}
                      className="mt-2 h-[32px] rounded-xl px-4 text-[13px] font-semibold transition hover:brightness-110"
                      style={{ backgroundColor: 'var(--ig-secondary-background)' }}
                    >
                      Buka di Chatarsis
                    </button>
                  </div>

                  {dmMessages.length > 0 && (
                    <p className="py-1 text-center text-[11px]" style={{ color: 'var(--ig-secondary-text)' }}>
                      {formatClock(dmMessages[0].created_at)}
                    </p>
                  )}

                  {dmMessages.map((m) => {
                    const isUser = m.sender_type === 'user';
                    return (
                      <div key={m.id} className={`flex items-end gap-2 ${isUser ? 'justify-end' : 'justify-start'}`}>
                        {!isUser && m.persona && (
                          <Avatar initials={m.persona.initials} gradient={m.persona.avatar_gradient} size="xs" className="!h-7 !w-7 !text-[9px]" />
                        )}
                        {m.media_type === 'sticker' ? (
                          <StickerBubble code={m.body} compact />
                        ) : m.media_type === 'audio' ? (
                          <div
                            className="max-w-[70%] rounded-2xl px-3.5 py-2.5"
                            style={{
                              backgroundColor: isUser ? '#4a5df9' : 'var(--ig-secondary-background)',
                              color: isUser ? '#ffffff' : 'var(--ig-primary-text)',
                            }}
                          >
                            <VoiceNoteBubble url={m.media_url} transcript={m.body} compact />
                          </div>
                        ) : (
                      <div className="group flex items-end gap-1.5">
                        {isUser && (
                          <button
                            onClick={async () => {
                              await api(`/api/messages/${m.id}/react`, { method: 'POST', body: JSON.stringify({ emoji: '❤️' }) });
                              const res = await api<{ messages: ChatMessage[] }>(`/api/chats/${activeDmThread.id}/messages`);
                              setDmMessages(res.messages);
                            }}
                            className="opacity-0 group-hover:opacity-100 rounded-full p-1 text-xs hover:bg-white/10 transition"
                            title="Sukai pesan"
                          >
                            ❤️
                          </button>
                        )}
                        <div className="space-y-0.5">
                          <div
                            className="max-w-full rounded-2xl px-3.5 py-2 text-[14px] leading-snug"
                            style={{
                              backgroundColor: isUser ? '#4a5df9' : 'var(--ig-secondary-background)',
                              color: isUser ? '#ffffff' : 'var(--ig-primary-text)',
                            }}
                          >
                            {!isUser && activeDmThread.kind === 'group' && m.persona && (
                              <p className="mb-0.5 text-[11px] font-semibold opacity-70">{m.persona.display_name}</p>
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
                                onClick={() => onOpenInternalPost?.(m.ref_post!.id, (m.ref_post!.app as 'tiktoxin' | 'miragram') || 'miragram', false)}
                                className="mb-1.5 w-full rounded-xl border border-white/15 bg-black/30 p-2 text-left text-xs hover:bg-black/45"
                              >
                                <p className="text-[10px] font-bold uppercase text-[#708dff]">Buka di {m.ref_post.app === 'tiktoxin' ? 'TikToxin' : 'Miragram'} →</p>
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
                          {m.reactions && m.reactions.length > 0 && (
                            <span className="inline-block rounded-full bg-white/10 px-1.5 py-0.5 text-[10px]">
                              {m.reactions.join(' ')}
                            </span>
                          )}
                        </div>
                        {!isUser && (
                          <button
                            onClick={async () => {
                              await api(`/api/messages/${m.id}/react`, { method: 'POST', body: JSON.stringify({ emoji: '❤️' }) });
                              const res = await api<{ messages: ChatMessage[] }>(`/api/chats/${activeDmThread.id}/messages`);
                              setDmMessages(res.messages);
                            }}
                            className="opacity-0 group-hover:opacity-100 rounded-full p-1 text-xs hover:bg-white/10 transition"
                            title="Sukai pesan"
                          >
                            ❤️
                          </button>
                        )}
                      </div>
                        )}
                      </div>
                    );
                  })}

                  {activeDmThread.typing_persona && (
                    <div className="anim-slide-up flex items-end gap-2 justify-start pt-1">
                      <Avatar
                        initials={activeDmThread.typing_persona.initials}
                        gradient={activeDmThread.typing_persona.avatar_gradient}
                        size="xs"
                        className="!h-7 !w-7 !text-[9px]"
                      />
                      <div
                        className="rounded-2xl px-4 py-3"
                        style={{ backgroundColor: 'var(--ig-secondary-background)', color: 'var(--ig-secondary-text)' }}
                      >
                        <span className="inline-flex items-center gap-1">
                          <span className="typing-dot" />
                          <span className="typing-dot" />
                          <span className="typing-dot" />
                        </span>
                      </div>
                    </div>
                  )}
                </div>

                {/* Quick IG DM streak & reaction bar */}
                <div className="flex items-center gap-1.5 px-7 pb-1 overflow-x-auto no-scrollbar">
                  {['❤️', '😂', '😮', '😢', '👏', '🔥'].map((em) => (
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
                    >
                      {em}
                    </button>
                  ))}
                </div>
                {/* Instagram DM composer pill with Voice Note (id-ID), Emoji & Animated Sticker picker */}
                <form onSubmit={sendDm} className="relative px-7 pb-4 pt-2">
                  {dmRecording ? (
                    <VoiceRecorderBar
                      accent="indigo"
                      onCancel={() => setDmRecording(false)}
                      onSend={sendDmVoice}
                    />
                  ) : (
                    <>
                      {dmPickerOpen && (
                        <div className="absolute bottom-16 left-7 z-40">
                          <MediaPicker
                            platform="miragram"
                            onEmoji={(em) => setDmDraft((d) => d + em)}
                            onSticker={sendDmSticker}
                          />
                        </div>
                      )}
                      <div
                        className="flex h-[44px] items-center gap-3 rounded-full border px-4"
                        style={{ borderColor: 'var(--ig-stroke)' }}
                      >
                        <button type="button" onClick={() => setDmPickerOpen((v) => !v)} className={`hover:opacity-100 ${dmPickerOpen ? 'text-[#708dff]' : 'opacity-85'}`} title="Emoji & Stiker">
                          <Smile className="h-[22px] w-[22px]" strokeWidth={1.8} />
                        </button>
                        <input
                          value={dmDraft}
                          onChange={(e) => setDmDraft(e.target.value)}
                          placeholder="Message..."
                          className="flex-1 bg-transparent text-[15px] outline-none placeholder-[#8e8e8e]"
                        />
                        <input
                          ref={dmFileRef}
                          type="file"
                          accept="image/*,video/*"
                          className="hidden"
                          onChange={(e) => sendDmMedia(e.target.files?.[0])}
                        />
                        {dmDraft.trim() ? (
                          <button type="submit" className="text-[14px] font-semibold" style={{ color: 'var(--ig-link)' }}>
                            Send
                          </button>
                        ) : (
                          <div className="flex items-center gap-4 opacity-85">
                            <button type="button" onClick={() => setDmRecording(true)} className="hover:opacity-100 hover:text-[#708dff]" title="Rekam pesan suara (transkrip otomatis id-ID)">
                              <Mic className="h-[21px] w-[21px]" strokeWidth={1.8} />
                            </button>
                            <button type="button" onClick={() => dmFileRef.current?.click()} className="hover:opacity-100" title="Add photo or video">
                              <ImageIcon className="h-[21px] w-[21px]" strokeWidth={1.8} />
                            </button>
                            <button type="button" onClick={() => setDmPickerOpen((v) => !v)} className="hover:opacity-100" title="Animated Stickers">
                              <Sticker className="h-[21px] w-[21px]" strokeWidth={1.8} />
                            </button>
                          </div>
                        )}
                      </div>
                    </>
                  )}
                </form>
              </>
            ) : (
              /* Exact Empty Inbox View from step_62_shot_1.png */
              <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
                <div className="flex h-[96px] w-[96px] items-center justify-center rounded-full border-2 border-white/85">
                  <Send className="h-11 w-11" strokeWidth={1.6} />
                </div>
                <h2 className="text-[20px] font-normal">Your messages</h2>
                <p className="text-[14px]" style={{ color: 'var(--ig-secondary-text)' }}>
                  Send a message to start a chat.
                </p>
                <button
                  onClick={() => setDmThreadId(threads[0]?.id || null)}
                  className="mt-1 h-[32px] rounded-xl px-4 text-[14px] font-semibold text-white transition hover:brightness-110"
                  style={{ backgroundColor: '#4a5df9' }}
                >
                  Send message
                </button>
              </div>
            )}
          </div>
          )}
        </main>
      )}

      {/* Profile Page — Exact 2026 Instagram Web (680px header, 150px avatar + Note pill, full-width Edit/Archive buttons, icon-only tabs!) */}
      {section === 'profile' && (
        <main className={`flex-1 min-h-0 min-w-0 overflow-y-auto overflow-x-hidden scroll-safe ${isMobile ? 'pt-safe px-4 py-4 pb-[calc(5.25rem+var(--dm-safe-bottom))]' : 'px-4 sm:px-8 py-6 sm:py-9 pb-24 md:pb-12'}`}>
          <div className="mx-auto max-w-[935px] space-y-10">
            <div className="mx-auto max-w-[680px] space-y-6">
              <div className="flex items-center gap-10">
                <div className="relative shrink-0 pt-3">
                  <button
                    onClick={() => { setComposerKind('note'); setShowAddStory(true); }}
                    className="anim-btn-press absolute top-0 left-3 z-10 rounded-full px-3 py-1 text-[11px] shadow-md"
                    style={{ backgroundColor: 'var(--ig-secondary-background)', color: 'var(--ig-secondary-text)' }}
                  >
                    Note...
                  </button>
                  <Avatar
                    initials={state.user_profile.avatar_initials}
                    gradient={state.user_profile.avatar_color}
                    size="xl"
                    className="!h-[150px] !w-[150px] !text-4xl"
                  />
                </div>
                <div className="space-y-3">
                  <div className="flex items-center gap-3">
                    <h2 className="text-[22px] font-bold">{state.user_profile.handle}</h2>
                    <button
                      onClick={() => onOpenCommand('settings')}
                      className="rounded-full p-1.5 opacity-85 hover:bg-white/[0.08]"
                      title="Settings"
                    >
                      <SlidersHorizontal className="h-5 w-5" />
                    </button>
                  </div>
                  <div className="flex gap-6 text-[14px]">
                    <span><strong>{posts.filter((p) => p.author_type === 'user').length}</strong> posts</span>
                    <span><strong>{state.user_profile.followers}</strong> followers</span>
                    <span><strong>{state.user_profile.following}</strong> following</span>
                  </div>
                  <p className="max-w-md text-[13.5px] leading-snug" style={{ color: 'var(--ig-secondary-text)' }}>
                    {state.user_profile.bio}
                  </p>
                </div>
              </div>

              {/* Full-width dual rounded buttons matching real 2026 IG Profile */}
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  onClick={onOpenProfileEdit}
                  className="anim-btn-press h-[44px] rounded-xl text-[14px] font-semibold transition hover:brightness-110"
                  style={{ backgroundColor: 'var(--ig-secondary-background)' }}
                >
                  Edit profile
                </button>
                <button
                  onClick={() => setProfileTab('saved')}
                  className="h-[44px] rounded-xl text-[14px] font-semibold transition hover:brightness-110"
                  style={{ backgroundColor: 'var(--ig-secondary-background)' }}
                >
                  View archive
                </button>
              </div>

              {/* Circular New highlight */}
              <button
                onClick={() => setShowAddStory(true)}
                className="flex flex-col items-center gap-1.5 w-fit"
              >
                <span
                  className="flex h-[74px] w-[74px] items-center justify-center rounded-full border text-3xl font-light"
                  style={{ borderColor: 'var(--ig-separator)', backgroundColor: 'rgba(255,255,255,0.03)', color: 'var(--ig-secondary-text)' }}
                >
                  +
                </span>
                <span className="text-[12px] font-semibold">New</span>
              </button>
            </div>

            <div className="flex justify-center gap-14 border-b" style={{ borderColor: 'var(--ig-separator)' }}>
              {[
                { id: 'posts', label: 'Posts', icon: Grid },
                { id: 'saved', label: 'Saved', icon: Bookmark },
                { id: 'reposted', label: 'Reposts', icon: Repeat2 },
              ].map((t) => {
                const Icon = t.icon;
                const active = profileTab === t.id;
                return (
                  <button
                    key={t.id}
                    onClick={() => setProfileTab(t.id as any)}
                    title={t.label}
                    className="-mb-px flex h-[44px] w-[64px] items-center justify-center border-b-2 transition"
                    style={{
                      borderColor: active ? 'var(--ig-primary-text)' : 'transparent',
                      color: active ? 'var(--ig-primary-text)' : 'var(--ig-tertiary-text)',
                    }}
                  >
                    <Icon className="h-[22px] w-[22px]" strokeWidth={active ? 2.2 : 1.7} />
                  </button>
                );
              })}
            </div>

            {profilePosts.length === 0 ? (
              <div className="anim-fade-in flex flex-col items-center justify-center rounded-2xl border border-dashed py-20 text-center space-y-2" style={{ borderColor: 'var(--ig-separator)' }}>
                <Bookmark className="h-8 w-8 opacity-45" />
                <p className="text-sm font-bold">
                  {profileTab === 'saved' ? 'Belum ada unggahan tersimpan' : profileTab === 'reposted' ? 'Belum ada repost' : 'Belum ada unggahan'}
                </p>
                <p className="text-xs" style={{ color: 'var(--ig-secondary-text)' }}>
                  {profileTab === 'saved' ? 'Tekan ikon bookmark di postingan untuk menyimpannya di sini.' : 'Mulai bagikan catatan atau foto pertamamu.'}
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-3">
                {profilePosts.map((p) => (
                  <button
                    key={p.id}
                    onClick={() => setDetailPostId(p.id)}
                    className={`anim-card-lift aspect-square overflow-hidden rounded-2xl bg-gradient-to-br ${p.bg_gradient}`}
                  >
                    {(() => {
                      const em = parseSocialEmbed(p.media_urls[0]);
                      if (em) return <EmbedPlayer embed={em} compact />;
                      return p.media_type === 'image' && p.media_urls[0] ? (
                        <img src={p.media_urls[0]} alt="" className="h-full w-full object-cover" />
                      ) : p.media_type === 'video' && p.media_urls[0] ? (
                        <video src={`${p.media_urls[0]}#t=0.4`} preload="metadata" muted playsInline className="h-full w-full object-cover" />
                      ) : (
                        <div className="flex h-full items-center justify-center p-4 text-center">
                          <p className="line-clamp-4 text-xs font-semibold text-white">{p.title || p.caption}</p>
                        </div>
                      );
                    })()}
                  </button>
                ))}
              </div>
            )}
          </div>
        </main>
      )}

      {/* Floating Bottom-Right Messages Pill — Desktop only, hidden inside Messages view */}
      {!isMobile && section !== 'messages' && (
        <button
          onClick={() => {
            setSection('messages');
            setSearchOpen(false);
            setNotifOpen(false);
          }}
          className="fixed right-7 bottom-7 z-30 flex h-[52px] w-[244px] items-center justify-between rounded-full px-5 shadow-2xl border transition hover:brightness-110"
          style={{
            backgroundColor: 'var(--ig-secondary-background)',
            borderColor: 'var(--ig-separator)',
          }}
        >
          <span className="flex items-center gap-2.5 text-[15px] font-semibold">
            <span className="relative">
              <Send className="h-5 w-5" strokeWidth={1.9} />
              {(state.counts.unread_by_app?.miragram ?? 0) > 0 && (
                <span
                  className="absolute -top-2 -right-2 flex h-[16px] min-w-[16px] items-center justify-center rounded-full px-1 text-[9px] font-bold text-white"
                  style={{ backgroundColor: 'var(--ig-badge)' }}
                >
                  {state.counts.unread_by_app?.miragram}
                </span>
              )}
            </span>
            Messages
          </span>
          <span className="flex -space-x-2">
            {personas.slice(0, 3).map((p) => (
              <Avatar
                key={p.id}
                initials={p.initials}
                gradient={p.avatar_gradient}
                size="xs"
                className="!h-6 !w-6 !text-[8px] ring-2 ring-[#25292e]"
              />
            ))}
          </span>
        </button>
      )}

      {/* Split Post Detail Modal — Stacked on mobile, side-by-side on desktop */}
      {detailPost && (
        <div
          onClick={() => setDetailPostId(null)}
          className={`anim-fade-in fixed inset-0 z-50 flex items-center justify-center ${isMobile ? 'p-2' : 'p-10'} backdrop-blur-[2px]`}
          style={{ backgroundColor: 'var(--ig-overlay)' }}
        >
          <button
            onClick={() => setDetailPostId(null)}
            className="fixed top-4 right-5 z-10 text-white/90 hover:text-white"
          >
            <X className="h-7 w-7" />
          </button>

          <div
            onClick={(e) => e.stopPropagation()}
            className={`anim-scale-in flex ${isMobile ? 'h-[92vh] flex-col' : 'h-[88vh] flex-row'} w-full max-w-[1160px] overflow-hidden rounded-2xl border shadow-2xl`}
            style={{ borderColor: 'var(--ig-separator)' }}
          >
            {/* Left/Top Media Pane */}
            <div className={`flex ${isMobile ? 'max-h-[42vh] shrink-0' : 'flex-1'} items-center justify-center bg-black`}>
              {(() => {
                const em = parseSocialEmbed(detailPost.media_urls[0]);
                if (em) return <div className="h-full w-full"><EmbedPlayer embed={em} aspectRatio={detailPost.aspect_ratio} mode="theater" /></div>;
                return detailPost.media_type === 'image' && detailPost.media_urls[0] ? (
                  <img src={detailPost.media_urls[0]} alt="" className="max-h-full max-w-full object-contain" />
                ) : detailPost.media_type === 'video' && detailPost.media_urls[0] ? (
                  <video src={detailPost.media_urls[0]} controls autoPlay className="max-h-full max-w-full" />
                ) : (
                  <div className={`flex h-full w-full flex-col items-center justify-center bg-gradient-to-br p-10 text-center ${detailPost.bg_gradient}`}>
                    <h3 className="text-2xl font-bold text-white">{detailPost.title}</h3>
                    <p className="mt-3 max-w-md text-sm text-zinc-200">{detailPost.caption}</p>
                  </div>
                );
              })()}
            </div>

            {/* Right/Bottom Elevated Detail & Comment Pane (#212328) */}
            <div
              className={`relative z-20 flex ${isMobile ? 'w-full flex-1 min-h-0 border-t' : 'w-[420px] shrink-0 border-l'} flex-col`}
              style={{
                backgroundColor: 'var(--ig-elevated-background)',
                borderColor: 'var(--ig-separator)',
              }}
            >
              {/* Header */}
              <div className="flex items-center justify-between border-b px-4 py-3" style={{ borderColor: 'var(--ig-separator)' }}>
                <button
                  type="button"
                  onClick={() => detailPost.author_type === 'persona' && detailPost.author_persona_id && onOpenPersonaProfile?.(detailPost.author_persona_id)}
                  className="flex items-center gap-2.5 text-left"
                >
                  <Avatar
                    initials={detailPost.author_persona?.initials || state.user_profile.avatar_initials}
                    gradient={detailPost.author_persona?.avatar_gradient || state.user_profile.avatar_color}
                    size="xs"
                    className="!h-[32px] !w-[32px]"
                  />
                  <span className="text-[14px] font-semibold">
                    {detailPost.author_persona?.handle || state.user_profile.handle}
                  </span>
                  {state.spoiler_tags && (
                    <span className={`rounded-full border px-1.5 py-[1px] text-[9px] font-bold ${heatColor(detailPost.ego_heat)}`}>
                      {detailPost.ego_heat}
                    </span>
                  )}
                </button>
                <button
                  onClick={() => interact(detailPost, 'repost')}
                  className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-[11px] font-semibold hover:bg-white/[0.08]"
                  title="Repost"
                >
                  <Repeat2 className={`h-4 w-4 ${detailPost.user_reposted ? 'text-[#21c063]' : ''}`} />
                </button>
              </div>

              {/* Scrollable Comments */}
              <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
                <div className="flex items-start gap-3 text-[13.5px]">
                  <Avatar
                    initials={detailPost.author_persona?.initials || state.user_profile.avatar_initials}
                    gradient={detailPost.author_persona?.avatar_gradient || state.user_profile.avatar_color}
                    size="xs"
                    className="!h-[32px] !w-[32px]"
                  />
                  <div>
                    <strong className="mr-1.5">{detailPost.author_persona?.handle || state.user_profile.handle}</strong>
                    <span>{detailPost.caption}</span>
                    <p className="mt-1 text-[11px]" style={{ color: 'var(--ig-tertiary-text)' }}>
                      {timeAgo(detailPost.created_at)}
                    </p>
                  </div>
                </div>

                {(() => {
                  const idSet = new Set(detailPost.comments.map((x) => x.id));
                  const rootComments = detailPost.comments.filter((c) => !c.parent_id || !idSet.has(c.parent_id));
                  const repliesByParent: Record<string, PostComment[]> = {};
                  for (const c of detailPost.comments) {
                    if (c.parent_id && idSet.has(c.parent_id)) {
                      if (!repliesByParent[c.parent_id]) repliesByParent[c.parent_id] = [];
                      repliesByParent[c.parent_id].push(c);
                    }
                  }
                  const renderCommentRow = (c: PostComment, isReply = false) => (
                    <div key={c.id} className="flex items-start gap-3 text-[13.5px]">
                      <button type="button" onClick={() => c.persona_id && onOpenPersonaProfile?.(c.persona_id)}>
                        <Avatar
                          initials={c.persona?.initials || state.user_profile.avatar_initials}
                          gradient={c.persona?.avatar_gradient}
                          size="xs"
                          className={isReply ? '!h-[26px] !w-[26px]' : '!h-[32px] !w-[32px]'}
                        />
                      </button>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => c.persona_id && onOpenPersonaProfile?.(c.persona_id)}
                            className="font-bold hover:underline"
                          >
                            {c.persona?.handle || state.user_profile.handle}
                          </button>
                          <PersonaTag persona={c.persona} psychTag={c.psych_tag} showSpoiler={state.spoiler_tags} />
                        </div>
                        <div className="mt-0.5">
                          <RichMessageBody
                            text={c.body}
                            postsIndex={allPostsIndex || posts}
                            onOpenInternalPost={onOpenInternalPost}
                            compact
                          />
                        </div>
                        <div className="mt-1 flex items-center gap-3 text-[11px]" style={{ color: 'var(--ig-tertiary-text)' }}>
                          <span>{timeAgo(c.created_at)}</span>
                          {c.likes_count > 0 && <span>{formatCount(c.likes_count)} suka</span>}
                          <button
                            type="button"
                            onClick={() => startReplyToComment(c)}
                            className="font-semibold hover:opacity-100"
                            style={{ color: 'var(--ig-secondary-text)' }}
                          >
                            Balas
                          </button>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => likeComment(c.id)}
                        className="mt-1 shrink-0 p-1 opacity-75 transition hover:opacity-100"
                        title="Sukai komentar"
                      >
                        <Heart className={`h-3.5 w-3.5 ${c.user_liked ? 'fill-[#ff3040] text-[#ff3040]' : ''}`} />
                      </button>
                    </div>
                  );
                  return rootComments.map((c) => {
                    const replies = repliesByParent[c.id] || [];
                    return (
                      <div key={c.id} className="space-y-2.5">
                        {renderCommentRow(c, false)}
                        {replies.length > 0 && (
                          <div className="ml-10 space-y-2.5 border-l border-white/10 pl-3">
                            {replies.map((r) => renderCommentRow(r, true))}
                          </div>
                        )}
                      </div>
                    );
                  });
                })()}
              </div>

              {/* Bottom Actions + Likes + Add a comment */}
              <div className="border-t px-4 pt-3 pb-2" style={{ borderColor: 'var(--ig-separator)' }}>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-4">
                    <button onClick={() => interact(detailPost, 'like')}>
                      <Heart className={`h-[24px] w-[24px] ${detailPost.user_liked ? 'fill-[#ff3040] text-[#ff3040]' : ''}`} strokeWidth={1.8} />
                    </button>
                    <MessageCircle className="h-[24px] w-[24px]" strokeWidth={1.8} />
                    <button
                      onClick={() =>
                        onOpenRepost
                          ? onOpenRepost({ type: 'post', id: detailPost.id, app: 'miragram', preview: detailPost.title || detailPost.caption })
                          : interact(detailPost, 'repost')
                      }
                      title="Repost dengan kata-kata & balas repost"
                    >
                      <Repeat2 className={`h-[24px] w-[24px] ${detailPost.user_reposted ? 'text-[#21c063]' : ''}`} strokeWidth={1.9} />
                    </button>
                    <button onClick={() => onSharePost(detailPost)} title="Share / Repost ke Status WA">
                      <Send className="h-[22px] w-[22px]" strokeWidth={1.8} />
                    </button>
                  </div>
                  <button onClick={() => interact(detailPost, 'save')}>
                    <Bookmark className={`h-[23px] w-[23px] ${detailPost.saved ? 'fill-current' : ''}`} strokeWidth={1.8} />
                  </button>
                </div>
                <p className="mt-2 text-[14px] font-semibold">{formatCount(detailPost.likes_count)} likes</p>
                <p className="text-[11px]" style={{ color: 'var(--ig-tertiary-text)' }}>
                  {detailPost.views_count} views · {timeAgo(detailPost.created_at)}
                </p>
              </div>

              {replyTo && (
                <div
                  className="flex items-center justify-between border-t px-4 py-1.5 text-[11.5px]"
                  style={{ borderColor: 'var(--ig-separator)', color: 'var(--ig-secondary-text)' }}
                >
                  <span className="truncate">
                    Membalas <strong className="font-semibold">@{replyTo.persona?.handle || state.user_profile.handle}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => setReplyTo(null)}
                    className="ml-2 inline-flex items-center gap-0.5 font-semibold hover:opacity-80"
                    style={{ color: 'var(--ig-link)' }}
                  >
                    <X className="h-3.5 w-3.5" /> Batal
                  </button>
                </div>
              )}

              <form
                onSubmit={submitModalComment}
                className="relative flex items-center gap-3 border-t px-4 py-3"
                style={{ borderColor: 'var(--ig-separator)' }}
              >
                {modalEmojiOpen && (
                  <div className="absolute bottom-14 left-3 z-50">
                    <MediaPicker
                      platform="miragram"
                      defaultTab="sticker"
                      onEmoji={(em) => setModalComment((c) => c + em)}
                      onSticker={sendStickerComment}
                    />
                  </div>
                )}
                <button type="button" onClick={() => setModalEmojiOpen((v) => !v)} className="opacity-80 hover:opacity-100">
                  <Smile className="h-5 w-5" />
                </button>
                <input
                  ref={modalCommentInputRef}
                  value={modalComment}
                  onChange={(e) => setModalComment(e.target.value)}
                  placeholder={replyTo ? `Balas @${replyTo.persona?.handle || state.user_profile.handle}...` : 'Add a comment...'}
                  className="flex-1 bg-transparent text-[13.5px] outline-none placeholder-[#8e8e8e]"
                />
                <button
                  type="submit"
                  disabled={!modalComment.trim()}
                  className="text-[14px] font-semibold disabled:opacity-35"
                  style={{ color: 'var(--ig-link)' }}
                >
                  Post
                </button>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Unified Photo / Video / Music Story Viewer with Swipe-Up Commenting */}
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
              onOpenRepost({ type: 'story', id: sid, app: 'miragram', preview: st?.caption || st?.text || '' });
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

      {/* See All People Modal (all 25 varied human accounts) */}
      {showAllPeople && (
        <div
          onClick={() => setShowAllPeople(false)}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 backdrop-blur-[2px]"
          style={{ backgroundColor: 'var(--ig-overlay)' }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[80vh] w-full max-w-md flex-col overflow-hidden rounded-2xl border shadow-2xl"
            style={{ backgroundColor: 'var(--ig-elevated-background)', borderColor: 'var(--ig-separator)' }}
          >
            <div className="flex items-center justify-between border-b px-5 py-3.5" style={{ borderColor: 'var(--ig-separator)' }}>
              <h3 className="text-[15px] font-bold">Suggested ({personas.length})</h3>
              <button onClick={() => setShowAllPeople(false)}><X className="h-4 w-4 opacity-75" /></button>
            </div>
            <div className="flex-1 overflow-y-auto p-3 space-y-2">
              {personas.map((p) => (
                <div key={p.id} className="flex items-center justify-between gap-3 rounded-xl px-2.5 py-2 hover:bg-white/[0.05]">
                  <button
                    type="button"
                    onClick={() => { setShowAllPeople(false); onOpenPersonaProfile?.(p.id); }}
                    className="flex items-center gap-3 min-w-0 text-left hover:opacity-85"
                  >
                    <Avatar initials={p.initials} gradient={p.avatar_gradient} size="sm" className="!h-[40px] !w-[40px]" />
                    <div className="min-w-0 leading-tight">
                      <p className="truncate text-[13.5px] font-semibold">{p.display_name}</p>
                      <p className="truncate text-[11.5px]" style={{ color: 'var(--ig-secondary-text)' }}>@{p.handle} · {p.bio}</p>
                    </div>
                  </button>
                  <button
                    onClick={async () => {
                      setShowAllPeople(false);
                      const res = await api<{ thread_id: string }>('/api/chats/direct', {
                        method: 'POST',
                        body: JSON.stringify({ persona_id: p.id, app: 'miragram' }),
                      });
                      onRefreshChats();
                      setDmThreadId(res.thread_id || `ig_thread_${p.id}`);
                      setSection('messages');
                      if (isMobile) setMobileDmRoom(true);
                    }}
                    className="shrink-0 text-[12px] font-semibold"
                    style={{ color: 'var(--ig-link)' }}
                  >
                    Message
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      <StoryCreatorModal
        open={showAddStory}
        title={composerKind === 'note' ? 'Buat Note / Story Baru' : 'Buat Story Miragram (Foto / Video / Lagu)'}
        isDark={isDark}
        onClose={() => { setShowAddStory(false); setComposerKind('story'); }}
        onCreated={onRefreshStories}
      />

      {/* Mobile Instagram Bottom 5-Tab Bar */}
      {isMobile && !(section === 'messages' && mobileDmRoom) && (
        <nav
          className="fixed bottom-0 left-0 right-0 z-40 flex min-h-[54px] items-center justify-around border-t pt-1 pb-safe"
          style={{ backgroundColor: 'var(--ig-primary-background)', borderColor: 'var(--ig-separator)' }}
        >
          <button onClick={() => { setSection('home'); setSearchOpen(false); setNotifOpen(false); }} aria-label="Home">
            <Home className={`h-[24px] w-[24px] ${section === 'home' && !searchOpen ? 'fill-current' : ''}`} />
          </button>
          <button onClick={() => { setSearchOpen((v) => !v); setNotifOpen(false); }} aria-label="Search">
            <Search className="h-[24px] w-[24px]" strokeWidth={searchOpen ? 2.6 : 1.9} />
          </button>
          <button onClick={() => onOpenUpload('miragram')} aria-label="Create">
            <PlusSquare className="h-[24px] w-[24px]" />
          </button>
          <button onClick={() => onSwitchApp('tiktoxin')} aria-label="Reels">
            <Clapperboard className="h-[24px] w-[24px]" />
          </button>
          <button onClick={() => { setSection('profile'); setSearchOpen(false); setNotifOpen(false); }} aria-label="Profile">
            <div className={`rounded-full p-[1.5px] ${section === 'profile' ? 'ring-2 ring-white' : ''}`}>
              <Avatar initials={state.user_profile.avatar_initials} gradient={state.user_profile.avatar_color} size="xs" className="!h-[24px] !w-[24px] !text-[9px]" />
            </div>
          </button>
        </nav>
      )}
    </div>
  );
};
