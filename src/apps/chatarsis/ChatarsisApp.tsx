import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive, ArrowLeft, BadgeCheck, Ban, BarChart2, BellOff, Calendar, Camera,
  Check, CheckCheck, ChevronDown, CircleDashed, Clock, Copy, Download, Eye,
  Film, Forward, Globe, Info, Loader2, Lock, MapPin, MessageSquare,
  MessageSquarePlus, Mic, Moon, MoreVertical, Palette, Paperclip, Pencil, Phone,
  Pin, Plus, Radio, Repeat2, Reply, Search, Send, Settings, Smile, Sparkles,
  Star, Sun, ThumbsDown, ThumbsUp, Trash2, User, Users, Video, X,
} from 'lucide-react';
import { api, countdownLabel, formatClock, timeAgo, uploadMediaFile } from '../../lib/api';
import { copyTextSafe, useIsMobile } from '../../lib/platform';
import type {
  AppKey, AppStateOverview, CallLogItem, ChatMessage, ChatThread, CommunityItem, Persona, Post, Story,
} from '../../lib/types';
import { Avatar, PersonaTag, StreakBadge } from '../../components/layout/Avatar';
import { StickerBubble } from '../../components/media/MediaPickers';
import { DocumentAttachmentCard, MusicAttachmentCard, RichMessageBody } from '../../components/media/RichMessageBody';
import { DopamindLogo } from '../../components/layout/DopamindLogo';
import { VoiceNoteBubble, VoiceRecorderBar, type VoiceNotePayload } from '../../components/media/VoiceRecorder';
import { StoryViewerModal } from '../../components/modals/StoryViewerModal';
import { StoryCreatorModal } from '../../components/modals/StoryCreatorModal';
import type { StreakModalPayload } from '../../components/modals/StreakCelebrationModal';
import {
  ActiveCallOverlay, AttachMediaSheet, CallsTabView, ChatarsisSettingsView,
  ClearChatSheet, CommunitiesTabView, DopamindAiSwirlIcon, MediaLightboxModal,
  ScheduleMessageSheet, UpdatesTabView, WaEmojiPanel,
} from './ChatarsisSheets';

interface ChatarsisAppProps {
  threads: ChatThread[];
  stories: Story[];
  personas: Persona[];
  allPostsIndex?: Post[];
  state: AppStateOverview;
  activeThreadId: string | null;
  onSelectThread: (id: string) => void;
  onOpenInternalPost?: (postId: string, app?: 'tiktoxin' | 'miragram', openComments?: boolean) => void;
  onRefreshFeed?: () => void;
  registerBackHandler?: (fn: (() => boolean) | null) => void;
  onRefreshChats: () => void;
  onRefreshStories: () => void;
  onOpenStreakModal?: (data: StreakModalPayload) => void;
  onOpenRepost?: (t: { type: 'post' | 'story'; id: string; app: 'tiktoxin' | 'miragram' | 'chatarsis'; preview: string }) => void;
  onOpenPersonaProfile?: (personaId: string) => void;
  onSwitchApp: (app: AppKey) => void;
  onOpenCommand: (tab?: 'mcp' | 'telemetry' | 'personas' | 'settings') => void;
  onToggleTheme: () => void;
  onNotify?: (msg: string) => void;
}

const CHAT_THEMES: { id: 'default' | 'midnight' | 'forest' | 'slate' | 'warm'; label: string; bg: string }[] = [
  { id: 'default', label: 'Klasik', bg: '' },
  { id: 'midnight', label: 'Midnight', bg: 'bg-[#0b1020]' },
  { id: 'forest', label: 'Hutan', bg: 'bg-[#0c1a14]' },
  { id: 'slate', label: 'Slate', bg: 'bg-[#161b22]' },
  { id: 'warm', label: 'Senja', bg: 'bg-[#1d1612]' },
];

const WA_REACTION_BAR = ['👍', '❤️', '😂', '😮', '😢', '🙏', '🎉'];
const AI_PROMPTS = [
  'Saya ingin menulis pesan yang rapi dan jelas',
  'Jelaskan penyebab brownout pada ESP32 secara rinci',
  'Rangkum data inflasi Indonesia terbaru',
  'Susun checklist evaluasi risiko sebelum entry saham',
  'Bandingkan metode belajar aktif dan pasif secara objektif',
];

function dateChipLabel(ts: number): string {
  const d = new Date(ts);
  const now = new Date();
  const key = (x: Date) => `${x.getFullYear()}-${x.getMonth()}-${x.getDate()}`;
  if (key(d) === key(now)) return 'Hari ini';
  const y = new Date(now);
  y.setDate(now.getDate() - 1);
  if (key(d) === key(y)) return 'Kemarin';
  return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
}

function formatPreview(lm: ChatThread['last_message']): string {
  if (!lm) return 'Mulai percakapan';
  if ((lm as any).deleted) return '⊘ Pesan ini telah dihapus';
  if (lm.media_type === 'image') return '📷 Foto';
  if (lm.media_type === 'video') return '🎥 Video';
  if (lm.media_type === 'audio') return '🎤 Pesan suara';
  if (lm.media_type === 'document') return '📄 Dokumen';
  if (lm.media_type === 'sticker') return 'Stiker';
  if (lm.media_type === 'poll') return `📊 ${lm.body}`;
  if (lm.media_type === 'event') return `📅 ${lm.body}`;
  if (lm.media_type === 'location') return `📍 ${lm.body}`;
  if (lm.media_type === 'contact') return `👤 ${lm.body}`;
  return lm.body;
}

export const ChatarsisApp: React.FC<ChatarsisAppProps> = ({
  threads,
  stories,
  personas,
  allPostsIndex,
  state,
  activeThreadId,
  onSelectThread,
  onOpenInternalPost,
  onRefreshFeed,
  registerBackHandler,
  onRefreshChats,
  onRefreshStories,
  onOpenStreakModal,
  onOpenRepost,
  onOpenPersonaProfile,
  onSwitchApp,
  onOpenCommand,
  onToggleTheme,
  onNotify,
}) => {
  const isDark = state.theme === 'dark';
  const isMobile = useIsMobile();

  const [mobileView, setMobileView] = useState<'list' | 'room'>('list');
  const [paneTab, setPaneTab] = useState<'chats' | 'updates' | 'communities' | 'calls'>('chats');
  const [filter, setFilter] = useState<'all' | 'unread' | 'favorite' | 'group' | 'starred'>('all');
  const [showArchived, setShowArchived] = useState(false);
  const [keepArchived, setKeepArchived] = useState(true);
  const [showSettings, setShowSettings] = useState(false);
  const [chatTheme, setChatTheme] = useState<'default' | 'midnight' | 'forest' | 'slate' | 'warm'>(state.chat_theme || 'default');
  const [search, setSearch] = useState('');
  const [listMenuOpen, setListMenuOpen] = useState(false);
  const [roomMenuOpen, setRoomMenuOpen] = useState(false);
  const [roomMenuMore, setRoomMenuMore] = useState(false);
  const [showAiInfoModal, setShowAiInfoModal] = useState(false);

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [scheduled, setScheduled] = useState<{ id: string; persona: Persona | null; deliver_at: number }[]>([]);
  const [userScheduled, setUserScheduled] = useState<{ id: string; body: string; media_type: string; deliver_at: number }[]>([]);
  const [starredMsgs, setStarredMsgs] = useState<any[]>([]);
  const [starredLoading, setStarredLoading] = useState(false);
  const [communities, setCommunities] = useState<CommunityItem[]>([]);
  const [activeCommunityId, setActiveCommunityId] = useState<string | null>(null);
  const [calls, setCalls] = useState<CallLogItem[]>([]);
  const [activeCall, setActiveCall] = useState<{ display_name: string; initials: string; avatar_gradient: string; call_type: 'voice' | 'video'; thread_id?: string | null; persona_id?: string | null } | null>(null);

  const [draft, setDraft] = useState('');
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [editingMsg, setEditingMsg] = useState<ChatMessage | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [forwardMsg, setForwardMsg] = useState<ChatMessage | null>(null);
  const [lightboxMsg, setLightboxMsg] = useState<ChatMessage | null>(null);
  const [clearChatOpen, setClearChatOpen] = useState(false);
  const [showInfo, setShowInfo] = useState(false);
  const [showEmoji, setShowEmoji] = useState(false);
  const [showAttach, setShowAttach] = useState(false);
  const [showSchedule, setShowSchedule] = useState(false);
  const [recording, setRecording] = useState(false);
  const [chatSearchOpen, setChatSearchOpen] = useState(false);
  const [chatSearch, setChatSearch] = useState('');
  const [showNewGroup, setShowNewGroup] = useState(false);
  const [groupTitle, setGroupTitle] = useState('');
  const [groupMembers, setGroupMembers] = useState<string[]>(['stoic', 'skeptic', 'realist']);
  const [selectedStoryId, setSelectedStoryId] = useState<string | null>(null);
  const [showStoryCreator, setShowStoryCreator] = useState(false);
  const [selectedMsgIds, setSelectedMsgIds] = useState<string[]>([]);
  const [selectedThreadIds, setSelectedThreadIds] = useState<string[]>([]);
  const [deleteThreadsConfirm, setDeleteThreadsConfirm] = useState(false);
  const [expandedMsgs, setExpandedMsgs] = useState<Record<string, boolean>>({});
  const [aiThumbs, setAiThumbs] = useState<Record<string, 'up' | 'down'>>({});
  const [showScrollBottom, setShowScrollBottom] = useState(false);

  const quickCamRef = useRef<HTMLInputElement>(null);
  const msgListRef = useRef<HTMLDivElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const lastSnappedRef = useRef<string>('');
  const clearedUnreadRef = useRef<Record<string, number>>({});
  const sendHoldTimerRef = useRef<number | null>(null);
  const holdTriggeredRef = useRef(false);

  useEffect(() => {
    if (state.chat_theme) setChatTheme(state.chat_theme);
  }, [state.chat_theme]);

  const channelThreads = useMemo(() => threads.filter((t) => t.thread_type === 'channel'), [threads]);
  const mainThreads = useMemo(() => threads.filter((t) => t.thread_type !== 'channel'), [threads]);
  const hasUnseenStories = useMemo(() => stories.some((s) => s.author_type === 'persona' && !s.seen_by_user), [stories]);
  const archivedCount = useMemo(() => mainThreads.filter((t) => Boolean(t.archived)).length, [mainThreads]);

  const selectedThread = useMemo(
    () => threads.find((t) => t.id === activeThreadId) || mainThreads[0] || null,
    [threads, mainThreads, activeThreadId]
  );

  const isAiRoom = selectedThread?.thread_type === 'ai' || selectedThread?.id === 'thread_dopamind_ai';
  const isChannelRoom = selectedThread?.thread_type === 'channel';
  const isSelfRoom = selectedThread?.thread_type === 'self' || selectedThread?.id === 'thread_self';

  const loadMessages = async (tid: string) => {
    const res = await api<{
      messages: ChatMessage[];
      scheduled: { id: string; persona: Persona | null; deliver_at: number }[];
      user_scheduled?: { id: string; body: string; media_type: string; deliver_at: number }[];
    }>(`/api/chats/${tid}/messages`);
    setMessages(res.messages || []);
    setScheduled(res.scheduled || []);
    setUserScheduled(res.user_scheduled || []);
  };

  const loadCommunities = async () => {
    try {
      const res = await api<{ communities: CommunityItem[] }>('/api/communities');
      setCommunities(res.communities || []);
    } catch {}
  };

  const loadCalls = async () => {
    try {
      const res = await api<{ calls: CallLogItem[] }>('/api/calls');
      setCalls(res.calls || []);
    } catch {}
  };

  useEffect(() => {
    if (paneTab === 'communities') loadCommunities();
    if (paneTab === 'calls') loadCalls();
  }, [paneTab, threads.length]);

  useEffect(() => {
    const tid = selectedThread?.id;
    if (!tid) return;
    if (isMobile && mobileView === 'list') return;
    setSelectedMsgIds([]);
    setRoomMenuOpen(false);
    setRoomMenuMore(false);
    const hadUnread = (selectedThread?.unread_count || 0) > 0;
    const alreadyKey = clearedUnreadRef.current[tid] || 0;
    const msgStamp = selectedThread?.last_message?.created_at || 0;
    loadMessages(tid)
      .then(() => {
        if (hadUnread && alreadyKey !== msgStamp) {
          clearedUnreadRef.current[tid] = msgStamp || Date.now();
          onRefreshChats();
        }
      })
      .catch(() => {});
  }, [selectedThread?.id, selectedThread?.last_message?.id, selectedThread?.scheduled_count, isMobile, mobileView]);

  useEffect(() => {
    const el = msgListRef.current;
    if (!el || !selectedThread?.id) return;
    if (isMobile && mobileView === 'list') return;
    const snapKey = `${selectedThread.id}:${isMobile ? mobileView : 'desktop'}`;
    const snap = () => { el.scrollTop = el.scrollHeight; };
    if (lastSnappedRef.current !== snapKey) {
      lastSnappedRef.current = snapKey;
      snap();
      requestAnimationFrame(() => requestAnimationFrame(snap));
    } else if (messages.length > 0 && !showScrollBottom) {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages.length, selectedThread?.id, isMobile, mobileView]);

  useEffect(() => {
    if (filter !== 'starred') return;
    setStarredLoading(true);
    api<{ messages: any[] }>('/api/starred-messages')
      .then((d) => setStarredMsgs(d.messages || []))
      .catch(() => {})
      .finally(() => setStarredLoading(false));
  }, [filter, messages.length]);

  useEffect(() => {
    if (!registerBackHandler) return;
    registerBackHandler(() => {
      if (lightboxMsg) { setLightboxMsg(null); return true; }
      if (clearChatOpen) { setClearChatOpen(false); return true; }
      if (activeCall) { setActiveCall(null); return true; }
      if (showAiInfoModal) { setShowAiInfoModal(false); return true; }
      if (showAttach) { setShowAttach(false); return true; }
      if (showSchedule) { setShowSchedule(false); return true; }
      if (showEmoji) { setShowEmoji(false); return true; }
      if (selectedMsgIds.length > 0) { setSelectedMsgIds([]); return true; }
      if (selectedThreadIds.length > 0) { setSelectedThreadIds([]); return true; }
      if (chatSearchOpen) { setChatSearchOpen(false); return true; }
      if (showNewGroup) { setShowNewGroup(false); return true; }
      if (forwardMsg) { setForwardMsg(null); return true; }
      if (editingMsg) { setEditingMsg(null); return true; }
      if (selectedStoryId) { setSelectedStoryId(null); return true; }
      if (showStoryCreator) { setShowStoryCreator(false); return true; }
      if (showInfo) { setShowInfo(false); return true; }
      if (showSettings) { setShowSettings(false); return true; }
      if (showArchived) { setShowArchived(false); return true; }
      if (activeCommunityId) { setActiveCommunityId(null); return true; }
      if (mobileView === 'room') { setMobileView('list'); return true; }
      if (paneTab !== 'chats') { setPaneTab('chats'); return true; }
      return false;
    });
    return () => registerBackHandler(null);
  }, [
    registerBackHandler, lightboxMsg, clearChatOpen, activeCall, showAiInfoModal, showAttach,
    showSchedule, showEmoji, selectedMsgIds.length, selectedThreadIds.length, chatSearchOpen,
    showNewGroup, forwardMsg, editingMsg, selectedStoryId, showStoryCreator, showInfo,
    showSettings, showArchived, activeCommunityId, mobileView, paneTab,
  ]);

  const filteredThreads = useMemo(() => {
    let list = [...mainThreads];
    if (showArchived) {
      list = list.filter((t) => Boolean(t.archived));
    } else {
      list = list.filter((t) => !t.archived);
      if (filter === 'unread') list = list.filter((t) => t.unread_count > 0);
      if (filter === 'favorite') list = list.filter((t) => Boolean(t.is_favorite));
      if (filter === 'group') list = list.filter((t) => t.kind === 'group');
    }
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter((t) => t.title.toLowerCase().includes(q) || (t.last_message?.body || '').toLowerCase().includes(q));
    }
    // Keep Dopamind AI near top when viewing All without search
    if (!showArchived && filter === 'all' && !search.trim()) {
      list.sort((a, b) => {
        if (a.pinned !== b.pinned) return b.pinned - a.pinned;
        if (a.id === 'thread_dopamind_ai') return -1;
        if (b.id === 'thread_dopamind_ai') return 1;
        return (b.last_message_at || 0) - (a.last_message_at || 0);
      });
    }
    return list;
  }, [mainThreads, showArchived, filter, search]);

  const visibleMessages = useMemo(() => {
    if (!chatSearch.trim()) return messages;
    const q = chatSearch.toLowerCase();
    return messages.filter((m) => m.body.toLowerCase().includes(q));
  }, [messages, chatSearch]);

  const activeThemeMeta = CHAT_THEMES.find((t) => t.id === chatTheme) || CHAT_THEMES[0];
  const wallpaperCls = chatTheme !== 'default' && isDark
    ? activeThemeMeta.bg
    : isDark
      ? 'wa-wallpaper-dark'
      : 'wa-wallpaper-light';

  async function openThread(tid: string) {
    onSelectThread(tid);
    setShowSettings(false);
    if (isMobile) setMobileView('room');
  }

  async function sendMessage(e?: React.FormEvent, opts?: { scheduleAt?: number; overrideText?: string }) {
    e?.preventDefault();
    const body = (opts?.overrideText ?? draft).trim();
    if (!selectedThread || !body) return;
    if (opts?.overrideText === undefined) setDraft('');
    setShowEmoji(false);
    setShowSchedule(false);
    const res = await api<{ scheduled?: boolean }>(`/api/chats/${selectedThread.id}/messages`, {
      method: 'POST',
      body: JSON.stringify({
        body,
        reply_to_id: replyTo?.id || null,
        schedule_at: opts?.scheduleAt || undefined,
      }),
    });
    setReplyTo(null);
    await loadMessages(selectedThread.id);
    onRefreshChats();
    if (res.scheduled) onNotify?.('Pesan dijadwalkan.');
  }

  async function sendRich(payload: { body: string; media_type: string; media_url?: string | null; is_hd?: boolean; view_once?: boolean; meta?: Record<string, any> }) {
    if (!selectedThread) return;
    await api(`/api/chats/${selectedThread.id}/messages`, {
      method: 'POST',
      body: JSON.stringify({ ...payload, reply_to_id: replyTo?.id || null }),
    });
    setReplyTo(null);
    await loadMessages(selectedThread.id);
    onRefreshChats();
  }

  async function handleQuickCamera(file: File | undefined) {
    if (!file || !selectedThread) return;
    const up = await uploadMediaFile(file);
    await sendRich({ body: draft.trim(), media_type: up.media_type, media_url: up.url });
    setDraft('');
  }

  async function sendSticker(stickerId: string) {
    if (!selectedThread) return;
    await api(`/api/chats/${selectedThread.id}/messages`, {
      method: 'POST',
      body: JSON.stringify({ body: `stk:${stickerId}`, media_type: 'sticker' }),
    });
    await loadMessages(selectedThread.id);
    onRefreshChats();
  }

  async function sendVoice(payload: VoiceNotePayload) {
    if (!selectedThread) return;
    setRecording(false);
    await api(`/api/chats/${selectedThread.id}/messages`, {
      method: 'POST',
      body: JSON.stringify({ media_type: 'audio', media_url: payload.url, transcript: payload.transcript, reply_to_id: replyTo?.id || null }),
    });
    setReplyTo(null);
    await loadMessages(selectedThread.id);
    onRefreshChats();
  }

  async function toggleReaction(msgId: string, emoji: string) {
    await api(`/api/messages/${msgId}/react`, { method: 'POST', body: JSON.stringify({ emoji }) });
    setSelectedMsgIds([]);
    if (selectedThread) await loadMessages(selectedThread.id);
  }

  async function bulkDeleteMessages(forEveryone = false) {
    if (selectedMsgIds.length === 0) return;
    await api('/api/messages/bulk-delete', {
      method: 'POST',
      body: JSON.stringify({ ids: selectedMsgIds, for_everyone: forEveryone }),
    });
    const count = selectedMsgIds.length;
    setSelectedMsgIds([]);
    if (selectedThread) await loadMessages(selectedThread.id);
    onRefreshChats();
    onNotify?.(`${count} pesan dihapus.`);
  }

  async function askDopamindAiAbout(text: string) {
    setSelectedMsgIds([]);
    onSelectThread('thread_dopamind_ai');
    if (isMobile) setMobileView('room');
    setDraft(`Jelaskan secara objektif dan rinci: "${text.slice(0, 240)}"`);
  }

  async function createGroup(e: React.FormEvent) {
    e.preventDefault();
    if (!groupTitle.trim() || groupMembers.length === 0) return;
    const res = await api<{ thread: ChatThread }>('/api/chats', {
      method: 'POST',
      body: JSON.stringify({ title: groupTitle.trim(), member_ids: groupMembers }),
    });
    setShowNewGroup(false);
    setGroupTitle('');
    onRefreshChats();
    openThread(res.thread.id);
  }

  async function exportChat() {
    if (!selectedThread) return;
    const txt = messages.map((m) => `[${new Date(m.created_at).toLocaleString('id-ID')}] ${m.sender_type === 'user' ? 'Kamu' : m.persona?.display_name || selectedThread.title}: ${m.deleted ? '[Pesan dihapus]' : m.body}`).join('\n');
    const blob = new Blob([txt], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `chatarsis-${selectedThread.title.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.txt`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify?.('Riwayat chat diekspor (.txt).');
  }

  async function toggleThreadSelect(tid: string) {
    setSelectedThreadIds((prev) => (prev.includes(tid) ? prev.filter((x) => x !== tid) : [...prev, tid]));
  }

  async function bulkThreadAction(kind: 'pin' | 'mute' | 'archive' | 'delete') {
    if (selectedThreadIds.length === 0) return;
    if (kind === 'delete') {
      setDeleteThreadsConfirm(true);
      return;
    }
    await Promise.all(selectedThreadIds.map((tid) => api(`/api/chats/${tid}/${kind}`, { method: 'POST' })));
    setSelectedThreadIds([]);
    onRefreshChats();
    onNotify?.(kind === 'archive' ? 'Obrolan diarsipkan.' : kind === 'pin' ? 'Pin diperbarui.' : 'Notifikasi diperbarui.');
  }

  async function confirmDeleteThreads() {
    await Promise.all(selectedThreadIds.map((tid) => api(`/api/chats/${tid}`, { method: 'DELETE' })));
    setDeleteThreadsConfirm(false);
    setSelectedThreadIds([]);
    onRefreshChats();
    onNotify?.('Obrolan dihapus.');
  }

  async function endActiveCall(durationSec: number) {
    if (!activeCall) return;
    await api('/api/calls', {
      method: 'POST',
      body: JSON.stringify({
        thread_id: activeCall.thread_id || null,
        persona_id: activeCall.persona_id || null,
        display_name: activeCall.display_name,
        initials: activeCall.initials,
        avatar_gradient: activeCall.avatar_gradient,
        call_type: activeCall.call_type,
        direction: 'outgoing',
        status: durationSec >= 2 ? 'answered' : 'missed',
        duration_sec: durationSec,
      }),
    }).catch(() => {});
    setActiveCall(null);
    loadCalls();
  }

  async function saveEditMessage(e: React.FormEvent) {
    e.preventDefault();
    if (!editingMsg || !editDraft.trim()) return;
    await api(`/api/messages/${editingMsg.id}`, { method: 'PATCH', body: JSON.stringify({ body: editDraft.trim() }) });
    setEditingMsg(null);
    setEditDraft('');
    if (selectedThread) await loadMessages(selectedThread.id);
    onRefreshChats();
    onNotify?.('Pesan diperbarui.');
  }

  async function pickChatTheme(next: 'default' | 'midnight' | 'forest' | 'slate' | 'warm') {
    setChatTheme(next);
    await api('/api/settings', { method: 'PATCH', body: JSON.stringify({ chat_theme: next }) }).catch(() => {});
  }

  const toggleMsgSelect = (mid: string) => {
    setSelectedMsgIds((prev) => (prev.includes(mid) ? prev.filter((x) => x !== mid) : [...prev, mid]));
  };

  const singleSelectedMsg = selectedMsgIds.length === 1 ? messages.find((m) => m.id === selectedMsgIds[0]) || null : null;
  const findMessage = (id: string | null) => (id ? messages.find((m) => m.id === id) : null);

  return (
    <div className={`flex h-full w-full min-h-0 overflow-hidden ${isDark ? 'bg-[#0b1014] text-[#f1f5f9]' : 'bg-[#f7f5f3] text-[#0a0a0a]'}`}>
      {/* Desktop Far-Left Icon Rail (64px) */}
      {!isMobile && (
        <nav className={`flex w-[64px] shrink-0 flex-col items-center justify-between border-r py-3 ${isDark ? 'border-white/[0.08] bg-[#12191e]' : 'border-zinc-200 bg-[#f7f5f3]'}`}>
          <div className="flex flex-col items-center gap-2">
            <button onClick={() => onSwitchApp('hub')} title="Kembali ke Launcher Hub" className="mb-1 flex h-10 w-10 items-center justify-center rounded-xl transition hover:bg-white/[0.06]">
              <DopamindLogo brand="dopamind" size="sm" isDark={isDark} />
            </button>
            <button onClick={() => { setPaneTab('chats'); setShowSettings(false); }} title="Chat" className={`relative flex h-10 w-10 items-center justify-center rounded-full transition ${paneTab === 'chats' && !showSettings ? (isDark ? 'bg-[#103529] text-[#d8fcd2]' : 'bg-[#d9fdd3] text-[#15803d]') : 'text-zinc-400 hover:bg-white/[0.06]'}`}>
              <MessageSquare className={`h-5 w-5 ${paneTab === 'chats' && !showSettings ? 'fill-current' : ''}`} />
              {(state.counts.unread_by_app?.chatarsis ?? state.counts.unread_chats) > 0 && (
                <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#21c063] px-1 text-[9px] font-bold text-[#0b1014]">
                  {state.counts.unread_by_app?.chatarsis ?? state.counts.unread_chats}
                </span>
              )}
            </button>
            <button onClick={() => { setPaneTab('updates'); setShowSettings(false); }} title="Pembaruan (Status & Saluran)" className={`relative flex h-10 w-10 items-center justify-center rounded-full transition ${paneTab === 'updates' && !showSettings ? (isDark ? 'bg-[#103529] text-[#d8fcd2]' : 'bg-[#d9fdd3] text-[#15803d]') : 'text-zinc-400 hover:bg-white/[0.06]'}`}>
              <CircleDashed className="h-5 w-5" />
              {hasUnseenStories && <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-[#21c063]" />}
            </button>
            <button onClick={() => { setPaneTab('communities'); setShowSettings(false); }} title="Komunitas" className={`flex h-10 w-10 items-center justify-center rounded-full transition ${paneTab === 'communities' && !showSettings ? (isDark ? 'bg-[#103529] text-[#d8fcd2]' : 'bg-[#d9fdd3] text-[#15803d]') : 'text-zinc-400 hover:bg-white/[0.06]'}`}>
              <Users className="h-5 w-5" />
            </button>
            <button onClick={() => { setPaneTab('calls'); setShowSettings(false); }} title="Panggilan" className={`flex h-10 w-10 items-center justify-center rounded-full transition ${paneTab === 'calls' && !showSettings ? (isDark ? 'bg-[#103529] text-[#d8fcd2]' : 'bg-[#d9fdd3] text-[#15803d]') : 'text-zinc-400 hover:bg-white/[0.06]'}`}>
              <Phone className="h-[18px] w-[18px]" />
            </button>
            <div className={`my-1 h-px w-6 ${isDark ? 'bg-white/10' : 'bg-zinc-300'}`} />
            <button onClick={() => openThread('thread_dopamind_ai')} title="Dopamind AI (Netral)" className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-white/[0.08]">
              <DopamindAiSwirlIcon size={24} />
            </button>
          </div>
          <div className="flex flex-col items-center gap-2">
            <button onClick={() => onSwitchApp('tiktoxin')} title="TikToxin" className="flex h-9 w-9 items-center justify-center rounded-full text-zinc-400 hover:bg-white/[0.06] hover:text-white"><Film className="h-[18px] w-[18px]" /></button>
            <button onClick={() => onSwitchApp('miragram')} title="Miragram" className="flex h-9 w-9 items-center justify-center rounded-full text-zinc-400 hover:bg-white/[0.06] hover:text-white"><Camera className="h-[18px] w-[18px]" /></button>
            <button onClick={onToggleTheme} title="Tema" className="flex h-9 w-9 items-center justify-center rounded-full text-zinc-400 hover:bg-white/[0.06] hover:text-white">{isDark ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}</button>
            <button onClick={() => setShowSettings((v) => !v)} title="Pengaturan" className={`flex h-9 w-9 items-center justify-center rounded-full transition ${showSettings ? 'bg-[#103529] text-[#21c063]' : 'text-zinc-400 hover:bg-white/[0.06] hover:text-white'}`}><Settings className="h-[18px] w-[18px]" /></button>
            <button onClick={() => setShowSettings(true)} title={state.user_profile.display_name}>
              <Avatar initials={state.user_profile.avatar_initials} gradient={state.user_profile.avatar_color} size="xs" className="!h-8 !w-8 !text-[10px]" />
            </button>
          </div>
        </nav>
      )}

      {/* Left Pane (Chats / Archived / Updates / Communities / Calls / Settings) */}
      {(!isMobile || mobileView === 'list') && (
        <aside className={`flex min-h-0 overflow-x-hidden ${isMobile ? 'w-full pt-safe pb-[calc(4.4rem+var(--dm-safe-bottom))]' : 'w-[300px] lg:w-[340px] xl:w-[380px] border-r'} shrink-0 flex-col ${isDark ? 'border-white/[0.08] bg-[#0b1014]' : 'border-zinc-200 bg-white'}`}>
          {showSettings ? (
            <ChatarsisSettingsView
              state={state}
              isDark={isDark}
              onBack={() => setShowSettings(false)}
              onToggleTheme={onToggleTheme}
              onOpenCommand={onOpenCommand}
              onSwitchApp={onSwitchApp}
              onOpenDopamindAi={() => openThread('thread_dopamind_ai')}
            />
          ) : paneTab === 'updates' ? (
            <UpdatesTabView
              stories={stories}
              channels={channelThreads}
              userProfile={state.user_profile}
              isDark={isDark}
              isMobile={isMobile}
              onCreateStory={() => setShowStoryCreator(true)}
              onOpenStory={(sid) => setSelectedStoryId(sid)}
              onOpenChannel={(tid) => openThread(tid)}
              onOpenSettings={() => setShowSettings(true)}
            />
          ) : paneTab === 'communities' ? (
            <CommunitiesTabView
              communities={communities}
              allGroups={mainThreads}
              isDark={isDark}
              activeCommunityId={activeCommunityId}
              onSelectCommunity={setActiveCommunityId}
              onOpenGroupThread={(tid) => openThread(tid)}
              onRefresh={() => { loadCommunities(); onRefreshChats(); }}
              onNotify={onNotify}
            />
          ) : paneTab === 'calls' ? (
            <CallsTabView
              calls={calls}
              personas={personas}
              isDark={isDark}
              isMobile={isMobile}
              onStartCall={(target) => setActiveCall(target)}
              onRefresh={loadCalls}
              onNotify={onNotify}
            />
          ) : (
            <>
              {/* Header: Multi-select OR Archived OR Normal WhatsApp 2026 */}
              {selectedThreadIds.length > 0 ? (
                <div className={`flex h-[60px] shrink-0 items-center justify-between px-3 border-b ${isDark ? 'border-white/[0.08] bg-[#12191e]' : 'border-zinc-200 bg-zinc-100'}`}>
                  <div className="flex items-center gap-3">
                    <button type="button" onClick={() => setSelectedThreadIds([])} className="rounded-full p-1.5 hover:bg-white/10"><ArrowLeft className="h-5 w-5" /></button>
                    <span className="text-[16px] font-bold tabular-nums">{selectedThreadIds.length}</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <button type="button" onClick={() => bulkThreadAction('pin')} className="rounded-full p-2 hover:bg-white/10" title="Pin"><Pin className="h-4 w-4" /></button>
                    <button type="button" onClick={() => bulkThreadAction('delete')} className="rounded-full p-2 hover:bg-white/10" title="Hapus"><Trash2 className="h-4 w-4" /></button>
                    <button type="button" onClick={() => bulkThreadAction('mute')} className="rounded-full p-2 hover:bg-white/10" title="Bisukan"><BellOff className="h-4 w-4" /></button>
                    <button type="button" onClick={() => bulkThreadAction('archive')} className="rounded-full p-2 hover:bg-white/10" title="Arsipkan"><Archive className="h-4 w-4" /></button>
                  </div>
                </div>
              ) : showArchived ? (
                <div className="flex flex-col border-b border-white/[0.08]">
                  <div className="flex items-center justify-between px-3 pt-4 pb-2">
                    <div className="flex items-center gap-2">
                      <button type="button" onClick={() => setShowArchived(false)} className="rounded-full p-1.5 hover:bg-white/10"><ArrowLeft className="h-5 w-5" /></button>
                      <h2 className="text-[18px] font-bold">Diarsipkan</h2>
                    </div>
                    <button type="button" onClick={() => setKeepArchived((v) => !v)} className={`rounded-full px-2.5 py-1 text-[10.5px] font-semibold ${keepArchived ? 'bg-[#103529] text-[#21c063]' : 'bg-white/10 text-zinc-400'}`}>
                      {keepArchived ? 'Tetap arsip' : 'Otomatis keluar'}
                    </button>
                  </div>
                  <p className="px-4 pb-2.5 text-[11.5px] text-zinc-400">Obrolan ini tetap diarsipkan saat ada pesan baru.</p>
                </div>
              ) : (
                <div className="flex items-center justify-between px-4 pt-4 pb-2.5">
                  <button
                    type="button"
                    onClick={() => { setFilter('all'); setShowArchived(false); onRefreshFeed?.(); }}
                    className="flex items-center gap-2 active:opacity-75"
                    title="Segarkan Chatarsis"
                  >
                    <span className="text-[22px] font-bold tracking-tight">Chatarsis</span>
                  </button>
                  <div className="relative flex items-center gap-1">
                    <button type="button" onClick={() => setShowStoryCreator(true)} className="rounded-full p-2 text-zinc-200 hover:bg-white/10" title="Kamera / Status baru">
                      <Camera className="h-[20px] w-[20px]" />
                    </button>
                    {!isMobile && (
                      <button type="button" onClick={() => setShowNewGroup(true)} className="rounded-full p-2 text-zinc-200 hover:bg-white/10" title="Grup baru">
                        <Plus className="h-[20px] w-[20px]" />
                      </button>
                    )}
                    <button type="button" onClick={() => setListMenuOpen((v) => !v)} className="rounded-full p-2 text-zinc-200 hover:bg-white/10" title="Menu">
                      <MoreVertical className="h-[20px] w-[20px]" />
                    </button>
                    {listMenuOpen && (
                      <div className={`absolute right-0 top-11 z-40 w-52 rounded-2xl border py-1.5 shadow-2xl ${isDark ? 'border-white/10 bg-[#1f272b] text-white' : 'border-zinc-200 bg-white text-zinc-900'}`}>
                        {[
                          { label: 'Grup baru', action: () => setShowNewGroup(true) },
                          { label: 'Komunitas baru', action: () => setPaneTab('communities') },
                          { label: 'Pesan berbintang', action: () => setFilter('starred') },
                          { label: 'Tandai semua dibaca', action: async () => { await api('/api/chats/read-all', { method: 'POST' }); onRefreshChats(); onNotify?.('Semua obrolan ditandai dibaca.'); } },
                          { label: 'Pengaturan', dot: true, action: () => setShowSettings(true) },
                          { label: 'Pusat Kontrol', action: () => onOpenCommand('mcp') },
                          { label: 'Kembali ke Hub', action: () => onSwitchApp('hub') },
                        ].map((it) => (
                          <button
                            key={it.label}
                            type="button"
                            onClick={() => { setListMenuOpen(false); it.action(); }}
                            className="flex w-full items-center justify-between px-4 py-2.5 text-left text-[13.5px] hover:bg-white/10"
                          >
                            <span>{it.label}</span>
                            {it.dot && <span className="h-2 w-2 rounded-full bg-[#21c063]" />}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Search Pill: Tanya Dopamind AI atau Cari */}
              {!showArchived && (
                <>
                  <div className="px-3.5 pb-2.5">
                    <div className={`flex h-[42px] items-center gap-2.5 rounded-full px-3.5 ${isDark ? 'bg-[#1f272b]' : 'bg-[#f0f2f5]'}`}>
                      <DopamindAiSwirlIcon size={18} className="shrink-0" />
                      <input
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && search.trim() && filteredThreads.length === 0) {
                            const q = search.trim();
                            setSearch('');
                            openThread('thread_dopamind_ai');
                            setDraft(q);
                          }
                        }}
                        placeholder="Tanya Dopamind AI atau Cari"
                        className="w-full bg-transparent text-[13.5px] outline-none placeholder-zinc-400"
                      />
                      {search && (
                        <button type="button" onClick={() => setSearch('')} className="text-zinc-400 hover:text-white"><X className="h-4 w-4" /></button>
                      )}
                    </div>
                  </div>

                  {/* Filter Pills */}
                  <div className="flex gap-1 overflow-x-auto px-3 pb-2.5 no-scrollbar">
                    {([
                      { id: 'all', label: 'Semua' },
                      { id: 'unread', label: 'Belum baca' },
                      { id: 'favorite', label: 'Favorit' },
                      { id: 'group', label: 'Grup' },
                      { id: 'starred', label: 'Bintang' },
                    ] as const).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setFilter(f.id)}
                        className={`shrink-0 rounded-full border px-2.5 py-1 text-[11.5px] font-medium transition ${
                          filter === f.id
                            ? isDark
                              ? 'border-[#103529] bg-[#103529] text-[#d8fcd2]'
                              : 'border-[#d9fdd3] bg-[#d9fdd3] text-[#15803d]'
                            : isDark
                              ? 'border-white/[0.1] text-zinc-300 hover:bg-white/[0.05]'
                              : 'border-zinc-200 text-zinc-600'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                    <button type="button" onClick={() => setShowNewGroup(true)} className="flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-full border border-white/[0.1] text-zinc-300 hover:bg-white/[0.06]" title="Tambah grup">
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  {/* Archived Shortcut Row */}
                  {filter === 'all' && archivedCount > 0 && (
                    <button type="button" onClick={() => setShowArchived(true)} className={`flex w-full items-center justify-between px-5 py-2 text-[14px] transition ${isDark ? 'text-zinc-200 hover:bg-white/[0.04]' : 'text-zinc-700 hover:bg-zinc-100'}`}>
                      <span className="flex items-center gap-4">
                        <Archive className="h-4 w-4 text-zinc-400" />
                        <span className="font-medium">Diarsipkan</span>
                      </span>
                      <span className="text-[11.5px] font-bold text-[#21c063]">{archivedCount}</span>
                    </button>
                  )}
                </>
              )}

              {/* Thread List / Starred List */}
              <div className="flex-1 overflow-y-auto px-2 pb-4 space-y-0.5">
                {filter === 'starred' ? (
                  starredLoading ? (
                    <div className="flex justify-center py-12"><Loader2 className="h-5 w-5 animate-spin text-[#21c063]" /></div>
                  ) : starredMsgs.length === 0 ? (
                    <p className="py-12 text-center text-xs text-zinc-500">Belum ada pesan berbintang.</p>
                  ) : (
                    starredMsgs.map((sm) => (
                      <button key={sm.id} type="button" onClick={() => { setFilter('all'); openThread(sm.thread_id); }} className={`w-full rounded-xl px-3 py-2.5 text-left space-y-1 ${isDark ? 'hover:bg-[#1f272b]' : 'hover:bg-zinc-100'}`}>
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="truncate font-bold text-[#21c063]">{sm.thread_title}</span>
                          <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                        </div>
                        <p className="line-clamp-2 text-xs text-zinc-300">{sm.body}</p>
                      </button>
                    ))
                  )
                ) : (
                  <>
                    {filteredThreads.map((t) => {
                      const active = selectedThread?.id === t.id && !isMobile;
                      const picked = selectedThreadIds.includes(t.id);
                      const isAiRow = t.thread_type === 'ai' || t.id === 'thread_dopamind_ai';
                      return (
                        <div
                          key={t.id}
                          onContextMenu={(e) => { e.preventDefault(); toggleThreadSelect(t.id); }}
                          onClick={() => (selectedThreadIds.length > 0 ? toggleThreadSelect(t.id) : openThread(t.id))}
                          className={`group flex w-full cursor-pointer items-center gap-3 rounded-2xl px-3 py-2.5 text-left transition ${
                            picked
                              ? 'bg-[#21c063]/20'
                              : active
                                ? isDark
                                  ? 'bg-[#1f272b]'
                                  : 'bg-[#f0f2f5]'
                                : isDark
                                  ? 'hover:bg-[#141c21]'
                                  : 'hover:bg-zinc-50'
                          }`}
                        >
                          <div className="relative shrink-0">
                            {isAiRow ? (
                              <span className="flex h-[48px] w-[48px] items-center justify-center rounded-full bg-[#1a2228]">
                                <DopamindAiSwirlIcon size={32} />
                              </span>
                            ) : (
                              <Avatar initials={t.initials} gradient={t.avatar_gradient} size="md" online={Boolean(t.is_online)} className="!h-[48px] !w-[48px]" />
                            )}
                            {picked && (
                              <span className="absolute -right-0.5 -bottom-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-[#21c063] text-[#0b1014] ring-2 ring-[#0b1014]">
                                <Check className="h-3 w-3 stroke-[3]" />
                              </span>
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex min-w-0 items-center gap-1.5">
                                <p className="truncate text-[15px] font-semibold">{t.title}</p>
                                {isAiRow && <BadgeCheck className="h-4 w-4 shrink-0 text-[#38bdf8]" />}
                                {!isAiRow && t.id !== 'thread_self' && (
                                  <StreakBadge
                                    count={t.streak_count}
                                    progress={t.daily_bubbles_today}
                                    compact
                                    onClick={() => onOpenStreakModal?.({
                                      threadId: t.id, app: 'chatarsis', partnerName: t.title, partnerInitials: t.initials,
                                      partnerGradient: t.avatar_gradient, streakCount: t.streak_count || 0, dailyBubbles: t.daily_bubbles_today || 0,
                                    })}
                                  />
                                )}
                              </div>
                              <span className={`shrink-0 text-[11px] ${t.unread_count > 0 ? 'font-semibold text-[#21c063]' : 'text-zinc-400'}`}>
                                {t.last_message ? formatClock(t.last_message.created_at) : ''}
                              </span>
                            </div>
                            <div className="mt-0.5 flex items-center justify-between gap-2">
                              <p className="truncate text-[13px] text-zinc-400">
                                {t.typing_persona ? (
                                  <span className="font-medium text-[#21c063]">{t.typing_persona.display_name} mengetik...</span>
                                ) : isAiRow && !t.last_message ? (
                                  'Asisten informasi netral & rinci'
                                ) : t.last_message ? (
                                  <>
                                    {t.last_message.sender_type === 'user' && (
                                      <CheckCheck className={`mr-1 inline h-3.5 w-3.5 ${t.last_message.tick_status === 'read' ? 'text-[#53bdeb]' : 'text-zinc-400'}`} />
                                    )}
                                    {t.last_message.persona && t.kind === 'group' ? `${t.last_message.persona.display_name}: ` : ''}
                                    {formatPreview(t.last_message)}
                                  </>
                                ) : (
                                  t.description || 'Mulai obrolan'
                                )}
                              </p>
                              <div className="flex shrink-0 items-center gap-1">
                                {t.is_favorite ? <Star className="h-3 w-3 fill-[#21c063] text-[#21c063]" /> : null}
                                {t.muted ? <BellOff className="h-3.5 w-3.5 text-zinc-500" /> : null}
                                {t.pinned ? <Pin className="h-3.5 w-3.5 text-zinc-500" /> : null}
                                {t.unread_count > 0 && (
                                  <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-[#21c063] px-1.5 text-[10px] font-bold text-[#0b1014]">
                                    {t.unread_count}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                    {!showArchived && filter === 'all' && (
                      <div className="flex items-center justify-center gap-1.5 pt-5 pb-3 text-[11px] text-zinc-500">
                        <Lock className="h-3 w-3" />
                        <span>Pesan pribadi Anda tersimpan lokal &amp; privat</span>
                      </div>
                    )}
                  </>
                )}
              </div>
            </>
          )}
        </aside>
      )}

      {/* Main Active Chat / Dopamind AI / Channel Room */}
      {(!isMobile || mobileView === 'room') && (
        <main className="relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden overflow-x-hidden">
          {selectedThread ? (
            <>
              {/* Header: Selection Action Bar OR Normal Room Header */}
              {selectedMsgIds.length > 0 ? (
                <header className={`flex h-[60px] shrink-0 items-center justify-between border-b px-3 ${isDark ? 'border-white/[0.08] bg-[#12191e]' : 'border-zinc-200 bg-zinc-100'}`} style={{ paddingTop: isMobile ? 'var(--dm-safe-top)' : undefined }}>
                  <div className="flex items-center gap-3">
                    <button type="button" onClick={() => setSelectedMsgIds([])} className="rounded-full p-1.5 hover:bg-white/10"><ArrowLeft className="h-5 w-5" /></button>
                    <span className="text-[16px] font-bold tabular-nums">{selectedMsgIds.length}</span>
                  </div>
                  <div className="flex items-center gap-0.5">
                    {singleSelectedMsg && (
                      <button type="button" onClick={() => { setReplyTo(singleSelectedMsg); setSelectedMsgIds([]); }} className="rounded-full p-2 hover:bg-white/10" title="Balas"><Reply className="h-4 w-4" /></button>
                    )}
                    {singleSelectedMsg && (
                      <button type="button" onClick={async () => { await api(`/api/messages/${singleSelectedMsg.id}/star`, { method: 'POST' }); setSelectedMsgIds([]); loadMessages(selectedThread.id); }} className="rounded-full p-2 hover:bg-white/10" title="Bintangi"><Star className={`h-4 w-4 ${singleSelectedMsg.starred ? 'fill-amber-400 text-amber-400' : ''}`} /></button>
                    )}
                    <button type="button" onClick={() => bulkDeleteMessages(false)} className="rounded-full p-2 hover:bg-white/10" title="Hapus untuk saya"><Trash2 className="h-4 w-4" /></button>
                    {singleSelectedMsg && singleSelectedMsg.sender_type === 'user' && (
                      <button type="button" onClick={() => bulkDeleteMessages(true)} className="rounded-full p-2 text-rose-400 hover:bg-white/10" title="Hapus untuk semua"><Ban className="h-4 w-4" /></button>
                    )}
                    {singleSelectedMsg && (
                      <button type="button" onClick={async () => { await copyTextSafe(singleSelectedMsg.body); setSelectedMsgIds([]); onNotify?.('Teks disalin.'); }} className="rounded-full p-2 hover:bg-white/10" title="Salin"><Copy className="h-4 w-4" /></button>
                    )}
                    {singleSelectedMsg && (
                      <button type="button" onClick={() => { setForwardMsg(singleSelectedMsg); setSelectedMsgIds([]); }} className="rounded-full p-2 hover:bg-white/10" title="Teruskan"><Forward className="h-4 w-4" /></button>
                    )}
                    {singleSelectedMsg && (
                      <button type="button" onClick={() => askDopamindAiAbout(singleSelectedMsg.body)} className="rounded-full p-2 text-violet-300 hover:bg-white/10" title="Tanya Dopamind AI"><Sparkles className="h-4 w-4" /></button>
                    )}
                    {singleSelectedMsg && singleSelectedMsg.sender_type === 'user' && singleSelectedMsg.media_type === 'text' && (
                      <button type="button" onClick={() => { setEditingMsg(singleSelectedMsg); setEditDraft(singleSelectedMsg.body); setSelectedMsgIds([]); }} className="rounded-full p-2 hover:bg-white/10" title="Edit"><Pencil className="h-4 w-4" /></button>
                    )}
                  </div>
                </header>
              ) : (
                <header
                  className={`flex shrink-0 items-center justify-between border-b px-3 sm:px-4 ${isDark ? 'border-white/[0.08] bg-[#0b1014]' : 'border-zinc-200 bg-white'}`}
                  style={{ paddingTop: isMobile ? 'var(--dm-safe-top)' : undefined, minHeight: isMobile ? 'calc(58px + var(--dm-safe-top))' : '64px' }}
                >
                  <div className="flex min-w-0 flex-1 items-center gap-2">
                    {isMobile && (
                      <button type="button" onClick={() => setMobileView('list')} className="rounded-full p-1.5 text-zinc-200 hover:bg-white/10" aria-label="Kembali">
                        <ArrowLeft className="h-5 w-5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => (isAiRoom ? setShowAiInfoModal(true) : setShowInfo((v) => !v))}
                      className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                    >
                      {isAiRoom ? (
                        <span className="flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-full bg-[#1a2228]">
                          <DopamindAiSwirlIcon size={26} />
                        </span>
                      ) : (
                        <Avatar initials={selectedThread.initials} gradient={selectedThread.avatar_gradient} size="sm" online={Boolean(selectedThread.is_online)} className="!h-[38px] !w-[38px]" />
                      )}
                      <div className="min-w-0 leading-tight">
                        <div className="flex items-center gap-1.5">
                          <p className="truncate text-[15px] font-semibold">{selectedThread.title}</p>
                          {(isAiRoom || isChannelRoom) && <BadgeCheck className="h-4 w-4 shrink-0 text-[#38bdf8]" />}
                          {!isAiRoom && !isChannelRoom && !isSelfRoom && (
                            <StreakBadge
                              count={selectedThread.streak_count}
                              progress={selectedThread.daily_bubbles_today}
                              compact
                              onClick={() => onOpenStreakModal?.({
                                threadId: selectedThread.id, app: 'chatarsis', partnerName: selectedThread.title,
                                partnerInitials: selectedThread.initials, partnerGradient: selectedThread.avatar_gradient,
                                streakCount: selectedThread.streak_count || 0, dailyBubbles: selectedThread.daily_bubbles_today || 0,
                              })}
                            />
                          )}
                        </div>
                        <p className={`truncate text-[11.5px] ${isDark ? 'text-zinc-400' : 'text-zinc-500'}`}>
                          {selectedThread.typing_persona ? (
                            <span className="inline-flex items-center gap-1 font-medium text-[#21c063]">
                              {selectedThread.kind === 'group' ? `${selectedThread.typing_persona.display_name} ` : ''}sedang mengetik...
                            </span>
                          ) : isAiRoom ? (
                            'Asisten informasi netral'
                          ) : isChannelRoom ? (
                            selectedThread.description.split('·')[0]?.trim() || 'Saluran publik'
                          ) : isSelfRoom ? (
                            'Kirim pesan ke diri sendiri'
                          ) : selectedThread.kind === 'group' ? (
                            `${selectedThread.member_ids.length} anggota`
                          ) : selectedThread.is_online ? (
                            <span className="text-[#21c063]">online</span>
                          ) : selectedThread.last_seen_at ? (
                            `terakhir dilihat ${formatClock(selectedThread.last_seen_at)}`
                          ) : (
                            'ketuk untuk info'
                          )}
                        </p>
                      </div>
                    </button>
                  </div>

                  <div className="relative flex items-center gap-0.5">
                    {isAiRoom ? (
                      <button type="button" onClick={() => setShowAiInfoModal(true)} className="rounded-full p-2 text-zinc-200 hover:bg-white/10" title="Tentang Dopamind AI">
                        <Info className="h-[19px] w-[19px]" />
                      </button>
                    ) : isChannelRoom ? (
                      <button type="button" onClick={async () => { await api(`/api/chats/${selectedThread.id}/mute`, { method: 'POST' }); onRefreshChats(); }} className="rounded-full p-2 text-zinc-200 hover:bg-white/10" title="Bisukan saluran">
                        <BellOff className={`h-[19px] w-[19px] ${selectedThread.muted ? 'text-[#21c063]' : ''}`} />
                      </button>
                    ) : !isSelfRoom && (
                      <>
                        <button type="button" onClick={() => setActiveCall({ display_name: selectedThread.title, initials: selectedThread.initials, avatar_gradient: selectedThread.avatar_gradient, call_type: 'video', thread_id: selectedThread.id, persona_id: selectedThread.persona_id })} className="rounded-full p-2 text-zinc-200 hover:bg-white/10" title="Panggilan video">
                          <Video className="h-[19px] w-[19px]" />
                        </button>
                        <button type="button" onClick={() => setActiveCall({ display_name: selectedThread.title, initials: selectedThread.initials, avatar_gradient: selectedThread.avatar_gradient, call_type: 'voice', thread_id: selectedThread.id, persona_id: selectedThread.persona_id })} className="rounded-full p-2 text-zinc-200 hover:bg-white/10" title="Panggilan suara">
                          <Phone className="h-[18px] w-[18px]" />
                        </button>
                      </>
                    )}
                    {!isMobile && (
                      <button type="button" onClick={() => setChatSearchOpen((v) => !v)} className="rounded-full p-2 text-zinc-200 hover:bg-white/10" title="Cari pesan">
                        <Search className="h-[18px] w-[18px]" />
                      </button>
                    )}
                    <button type="button" onClick={() => { setRoomMenuOpen((v) => !v); setRoomMenuMore(false); }} className="rounded-full p-2 text-zinc-200 hover:bg-white/10" title="Menu">
                      <MoreVertical className="h-[19px] w-[19px]" />
                    </button>
                    {roomMenuOpen && (
                      <div className={`absolute right-0 top-11 z-40 w-52 rounded-2xl border py-1.5 shadow-2xl ${isDark ? 'border-white/10 bg-[#1f272b] text-white' : 'border-zinc-200 bg-white text-zinc-900'}`}>
                        {!roomMenuMore ? (
                          <>
                            <button type="button" onClick={() => { setRoomMenuOpen(false); setShowInfo(true); }} className="w-full px-4 py-2.5 text-left text-[13.5px] hover:bg-white/10">Info {selectedThread.kind === 'group' ? 'grup' : 'kontak'}</button>
                            <button type="button" onClick={() => { setRoomMenuOpen(false); setChatSearchOpen(true); }} className="w-full px-4 py-2.5 text-left text-[13.5px] hover:bg-white/10">Cari</button>
                            <button type="button" onClick={async () => { setRoomMenuOpen(false); await api(`/api/chats/${selectedThread.id}/mute`, { method: 'POST' }); onRefreshChats(); }} className="w-full px-4 py-2.5 text-left text-[13.5px] hover:bg-white/10">{selectedThread.muted ? 'Bunyikan notifikasi' : 'Bisukan notifikasi'}</button>
                            <button type="button" onClick={async () => { setRoomMenuOpen(false); await api(`/api/chats/${selectedThread.id}/favorite`, { method: 'POST' }); onRefreshChats(); onNotify?.(selectedThread.is_favorite ? 'Dihapus dari Favorit.' : 'Ditambahkan ke Favorit.'); }} className="w-full px-4 py-2.5 text-left text-[13.5px] hover:bg-white/10">{selectedThread.is_favorite ? 'Hapus Favorit' : 'Tambah ke Favorit'}</button>
                            <button type="button" onClick={async () => { setRoomMenuOpen(false); const next = selectedThread.disappearing_sec ? 0 : 86400; await api(`/api/chats/${selectedThread.id}/disappearing`, { method: 'PATCH', body: JSON.stringify({ disappearing_sec: next }) }); onRefreshChats(); onNotify?.(next ? 'Pesan sementara: 24 jam' : 'Pesan sementara dimatikan'); }} className="w-full px-4 py-2.5 text-left text-[13.5px] hover:bg-white/10">Pesan sementara {selectedThread.disappearing_sec ? '(24j)' : ''}</button>
                            <button type="button" onClick={() => setRoomMenuMore(true)} className="flex w-full items-center justify-between px-4 py-2.5 text-left text-[13.5px] hover:bg-white/10"><span>Lainnya</span><span>▸</span></button>
                          </>
                        ) : (
                          <>
                            <button type="button" onClick={() => setRoomMenuMore(false)} className="w-full px-4 py-2 text-left text-[12px] text-zinc-400 hover:bg-white/10">← Kembali</button>
                            <button type="button" onClick={() => { setRoomMenuOpen(false); setClearChatOpen(true); }} className="w-full px-4 py-2.5 text-left text-[13.5px] hover:bg-white/10">Bersihkan chat</button>
                            <button type="button" onClick={() => { setRoomMenuOpen(false); exportChat(); }} className="w-full px-4 py-2.5 text-left text-[13.5px] hover:bg-white/10">Ekspor chat (.txt)</button>
                            <button type="button" onClick={() => { setRoomMenuOpen(false); onNotify?.('Laporan dicatat secara lokal.'); }} className="w-full px-4 py-2.5 text-left text-[13.5px] text-rose-400 hover:bg-white/10">Laporkan</button>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                </header>
              )}

              {chatSearchOpen && (
                <div className={`flex items-center gap-2 border-b px-4 py-2 ${isDark ? 'border-white/10 bg-[#12191e]' : 'bg-white'}`}>
                  <input value={chatSearch} onChange={(e) => setChatSearch(e.target.value)} placeholder="Cari pesan..." className="flex-1 rounded-full bg-[#1f272b] px-4 py-1.5 text-xs text-white outline-none" />
                  <button type="button" onClick={() => { setChatSearchOpen(false); setChatSearch(''); }} className="text-zinc-400 hover:text-white"><X className="h-4 w-4" /></button>
                </div>
              )}

              {(() => {
                const pinnedMsg = messages.find((m) => m.pinned);
                if (!pinnedMsg) return null;
                return (
                  <div className="flex items-center justify-between gap-2 border-b border-white/10 bg-[#142026] px-4 py-2 text-xs text-zinc-200">
                    <span className="flex min-w-0 items-center gap-2"><Pin className="h-3.5 w-3.5 shrink-0 text-[#21c063]" /><span className="truncate">{pinnedMsg.body}</span></span>
                    <button type="button" onClick={async () => { await api(`/api/messages/${pinnedMsg.id}/pin`, { method: 'POST' }); loadMessages(selectedThread.id); }} className="text-[10.5px] font-semibold text-zinc-400 hover:text-white">Lepas</button>
                  </div>
                );
              })()}

              {/* Messages Canvas */}
              <div
                ref={msgListRef}
                onScroll={(e) => {
                  const el = e.currentTarget;
                  setShowScrollBottom(el.scrollHeight - el.scrollTop - el.clientHeight > 160);
                }}
                className={`relative flex-1 min-h-0 overflow-y-auto scroll-safe px-3 sm:px-6 pt-4 pb-6 space-y-2 ${wallpaperCls}`}
              >
                {/* Dopamind AI Welcome Prompt Screen (when empty) */}
                {isAiRoom && visibleMessages.length === 0 ? (
                  <div className="flex min-h-full flex-col items-center justify-center py-8 text-center space-y-5">
                    <DopamindAiSwirlIcon size={64} />
                    <div>
                      <h2 className="text-[22px] font-bold">Selamat malam, {state.user_profile.display_name}</h2>
                      <p className="mt-1 text-[12.5px] text-zinc-400">Tanya informasi apa saja — jawaban netral, rinci, dan objektif.</p>
                    </div>
                    <div className="w-full max-w-md space-y-2">
                      {AI_PROMPTS.map((p) => (
                        <button
                          key={p}
                          type="button"
                          onClick={() => sendMessage(undefined, { overrideText: p })}
                          className="flex w-full items-center gap-3 rounded-2xl border border-white/[0.08] bg-[#162026]/90 px-4 py-3 text-left text-[13px] text-zinc-100 transition hover:bg-[#1f2c33]"
                        >
                          <Sparkles className="h-4 w-4 shrink-0 text-violet-400" />
                          <span>{p}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  <>
                    <div className={`mx-auto mb-3 flex w-fit items-center gap-1.5 rounded-xl px-3 py-1 text-[11px] shadow ${isDark ? 'bg-[#121c22]/90 text-zinc-400' : 'border border-zinc-200 bg-white/95 text-zinc-600'}`}>
                      <Lock className="h-3 w-3 shrink-0" />
                      {isChannelRoom ? 'Siaran publik satu arah · tersimpan lokal.' : 'Pesan tersimpan secara lokal dan privat di perangkat ini.'}
                    </div>

                    {visibleMessages.map((m, idx) => {
                      const prev = visibleMessages[idx - 1];
                      const dayLabel = dateChipLabel(m.created_at);
                      const showDateChip = !prev || dateChipLabel(prev.created_at) !== dayLabel;
                      const isUser = m.sender_type === 'user';
                      const isSys = m.sender_type === 'system' && !isChannelRoom;
                      const isSelected = selectedMsgIds.includes(m.id);
                      const quoted = findMessage(m.reply_to_id);
                      const isLong = m.body.length > 450 && !expandedMsgs[m.id];

                      if (isSys) {
                        return (
                          <React.Fragment key={m.id}>
                            {showDateChip && <div className="mx-auto my-2 w-fit rounded-xl bg-[#121c22]/90 px-3 py-1 text-[11px] font-medium text-zinc-300 shadow">{dayLabel}</div>}
                            <div className="mx-auto my-1.5 max-w-[85%] rounded-xl bg-[#121c22]/85 px-3 py-1.5 text-center text-[11.5px] text-zinc-300">{m.body}</div>
                          </React.Fragment>
                        );
                      }

                      const meta = m.meta || {};

                      return (
                        <React.Fragment key={m.id}>
                          {showDateChip && <div className={`mx-auto my-2 w-fit rounded-xl px-3 py-1 text-[11px] font-medium shadow ${isDark ? 'bg-[#121c22]/90 text-zinc-300' : 'border border-zinc-200 bg-white text-zinc-700'}`}>{dayLabel}</div>}
                          <div
                            onClick={() => (selectedMsgIds.length > 0 ? toggleMsgSelect(m.id) : undefined)}
                            onContextMenu={(e) => { e.preventDefault(); toggleMsgSelect(m.id); }}
                            className={`anim-slide-up group relative flex items-end gap-1.5 rounded-lg px-1 py-0.5 transition ${isSelected ? 'bg-[#21c063]/20' : ''} ${isUser ? 'justify-end' : 'justify-start'}`}
                          >
                            {!isUser && selectedThread.kind === 'group' && !isChannelRoom && m.persona && (
                              <button type="button" onClick={() => onOpenPersonaProfile?.(m.persona!.id)}>
                                <Avatar initials={m.persona.initials} gradient={m.persona.avatar_gradient} size="xs" />
                              </button>
                            )}

                            <div className={`relative ${isChannelRoom ? 'w-full max-w-[92%] sm:max-w-[78%]' : 'max-w-[84%] sm:max-w-[68%]'}`}>
                              {/* Floating 7-emoji + reaction bar when selected */}
                              {isSelected && singleSelectedMsg?.id === m.id && (
                                <div onClick={(e) => e.stopPropagation()} className={`anim-scale-in absolute -top-12 z-30 flex items-center gap-1 rounded-full border border-white/15 bg-[#1f272b] px-2.5 py-1.5 shadow-2xl ${isUser ? 'right-0' : 'left-0'}`}>
                                  {WA_REACTION_BAR.map((em) => (
                                    <button key={em} type="button" onClick={() => toggleReaction(m.id, em)} className="text-[19px] transition hover:scale-125 active:scale-125">{em}</button>
                                  ))}
                                  <button type="button" onClick={() => { setShowEmoji(true); setSelectedMsgIds([]); }} className="ml-0.5 flex h-6 w-6 items-center justify-center rounded-full bg-white/10 text-xs text-zinc-200">+</button>
                                </div>
                              )}

                              <div className={`rounded-2xl px-3.5 py-2 shadow-sm ${isUser ? `wa-tail-out ${isDark ? 'bg-[#134d37] text-[#fafafa]' : 'bg-[#d9fdd3] text-[#111b21]'}` : `wa-tail-in ${isDark ? 'bg-[#1f272b] text-[#fafafa]' : 'bg-white text-[#111b21]'}`}`}>
                                {!isUser && m.persona && !isAiRoom && (selectedThread.kind === 'group' || state.spoiler_tags) && (
                                  <div className="mb-1 flex items-center gap-1.5">
                                    <button type="button" onClick={() => onOpenPersonaProfile?.(m.persona!.id)} className="text-[11px] font-bold hover:underline" style={{ color: m.persona.accent_color }}>{m.persona.display_name}</button>
                                    <PersonaTag persona={m.persona} psychTag={m.psych_tag} showSpoiler={state.spoiler_tags} />
                                  </div>
                                )}

                                {/* Channel Link Preview Header */}
                                {isChannelRoom && meta.title && (
                                  <div className="mb-2 rounded-xl bg-black/25 p-2.5 border-l-4 border-[#38bdf8]">
                                    <p className="text-[12.5px] font-bold text-white">{meta.title}</p>
                                    <p className="inline-flex items-center gap-1 text-[10.5px] text-zinc-400"><Globe className="h-3 w-3" /> {meta.site}</p>
                                  </div>
                                )}

                                {quoted && (
                                  <div className="mb-1.5 rounded-xl border-l-4 border-[#21c063] bg-black/25 px-2.5 py-1.5 text-[11px] text-zinc-300">
                                    <p className="font-semibold text-[#21c063]">{quoted.sender_type === 'user' ? 'Kamu' : quoted.persona?.display_name || 'Pengirim'}</p>
                                    <p className="line-clamp-2">{quoted.body}</p>
                                  </div>
                                )}

                                {m.ref_post && (
                                  <button type="button" onClick={() => onOpenInternalPost?.(m.ref_post!.id, (m.ref_post!.app as 'tiktoxin' | 'miragram') || 'tiktoxin', false)} className="mb-1.5 w-full rounded-xl border border-white/15 bg-black/30 p-2.5 text-left text-xs hover:bg-black/45">
                                    <p className="text-[10px] font-bold uppercase tracking-wider text-cyan-400">Buka di {m.ref_post.app === 'miragram' ? 'Miragram' : 'TikToxin'} →</p>
                                    <p className="mt-0.5 line-clamp-2 font-medium">{m.ref_post.title || m.ref_post.caption}</p>
                                  </button>
                                )}

                                {m.deleted ? (
                                  <p className="flex items-center gap-1.5 text-[13px] italic opacity-65"><Ban className="h-3.5 w-3.5" /> Pesan ini telah dihapus</p>
                                ) : m.view_once ? (
                                  <button
                                    type="button"
                                    disabled={Boolean(m.view_once_opened)}
                                    onClick={async () => {
                                      await api(`/api/messages/${m.id}/open-view-once`, { method: 'POST' });
                                      setLightboxMsg(m);
                                      loadMessages(selectedThread.id);
                                    }}
                                    className="flex items-center gap-2 py-1 text-[13px] font-medium"
                                  >
                                    <span className={`flex h-6 w-6 items-center justify-center rounded-full border text-[11px] font-bold ${m.view_once_opened ? 'border-zinc-500 text-zinc-500' : 'border-[#21c063] text-[#21c063]'}`}>1</span>
                                    <span className={m.view_once_opened ? 'italic opacity-60' : ''}>{m.view_once_opened ? 'Dibuka' : 'Foto sekali lihat'}</span>
                                  </button>
                                ) : m.media_type === 'sticker' ? (
                                  <StickerBubble code={m.body} />
                                ) : m.media_type === 'audio' ? (
                                  <VoiceNoteBubble url={m.media_url} transcript={m.body} />
                                ) : m.media_type === 'poll' ? (
                                  <div className="min-w-[210px] space-y-2 py-0.5">
                                    <p className="flex items-center gap-1.5 text-[13.5px] font-bold"><BarChart2 className="h-4 w-4 text-[#21c063]" /> {meta.question || m.body}</p>
                                    <div className="space-y-1.5">
                                      {(Array.isArray(meta.options) ? meta.options : []).map((opt: any, oi: number) => {
                                        const votes: string[] = Array.isArray(opt.votes) ? opt.votes : [];
                                        const total = (meta.options || []).reduce((s: number, o: any) => s + (Array.isArray(o.votes) ? o.votes.length : 0), 0);
                                        const pct = total > 0 ? Math.round((votes.length / total) * 100) : 0;
                                        const userVoted = votes.includes('user');
                                        return (
                                          <button
                                            key={oi}
                                            type="button"
                                            onClick={async () => { await api(`/api/messages/${m.id}/vote`, { method: 'POST', body: JSON.stringify({ option_index: oi }) }); loadMessages(selectedThread.id); }}
                                            className="w-full rounded-xl bg-black/25 p-2 text-left"
                                          >
                                            <div className="flex items-center justify-between text-[12px]">
                                              <span className={userVoted ? 'font-bold text-[#21c063]' : ''}>{userVoted ? '✓ ' : ''}{opt.text}</span>
                                              <span className="tabular-nums opacity-75">{votes.length}</span>
                                            </div>
                                            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/10">
                                              <div className="h-full rounded-full bg-[#21c063] transition-all" style={{ width: `${pct}%` }} />
                                            </div>
                                          </button>
                                        );
                                      })}
                                    </div>
                                  </div>
                                ) : m.media_type === 'event' ? (
                                  <div className="flex items-start gap-2.5 py-0.5">
                                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-500/20 text-rose-400"><Calendar className="h-5 w-5" /></span>
                                    <div className="text-[12.5px]">
                                      <p className="font-bold">{meta.title || m.body}</p>
                                      {meta.when && <p className="opacity-75">{meta.when}</p>}
                                      {meta.location && <p className="opacity-65">{meta.location}</p>}
                                    </div>
                                  </div>
                                ) : m.media_type === 'location' ? (
                                  <div className="flex items-center gap-2.5 py-0.5">
                                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/20 text-[#21c063]"><MapPin className="h-5 w-5" /></span>
                                    <div className="text-[12.5px]">
                                      <p className="font-bold">{meta.label || m.body}</p>
                                      <p className="text-[10.5px] opacity-65">{meta.coords || 'Lokasi dibagikan'}</p>
                                    </div>
                                  </div>
                                ) : m.media_type === 'contact' ? (
                                  <div className="flex items-center gap-2.5 py-0.5">
                                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-sky-500/20 text-sky-400"><User className="h-5 w-5" /></span>
                                    <div className="text-[12.5px]">
                                      <p className="font-bold">{meta.name || m.body}</p>
                                      <p className="text-[10.5px] opacity-65">@{meta.handle || 'kontak'}</p>
                                    </div>
                                  </div>
                                ) : (
                                  <>
                                    {m.media_url && m.media_type === 'image' && (
                                      <button type="button" onClick={() => setLightboxMsg(m)} className="relative mb-1.5 block overflow-hidden rounded-xl bg-black/20">
                                        <img src={m.media_url} alt="" className="max-h-[300px] max-w-full w-auto object-contain" />
                                        {m.is_hd ? <span className="absolute top-2 left-2 rounded bg-black/70 px-1.5 py-0.5 text-[9.5px] font-black text-white">HD</span> : null}
                                      </button>
                                    )}
                                    {m.media_url && m.media_type === 'video' && (
                                      <button type="button" onClick={() => setLightboxMsg(m)} className="relative mb-1.5 block overflow-hidden rounded-xl bg-black">
                                        <video src={`${m.media_url}#t=0.4`} preload="metadata" className="max-h-[300px] max-w-full w-auto object-contain" />
                                        {m.is_hd ? <span className="absolute top-2 left-2 rounded bg-black/70 px-1.5 py-0.5 text-[9.5px] font-black text-white">HD</span> : null}
                                      </button>
                                    )}
                                    {m.media_url && m.media_type === 'document' && <DocumentAttachmentCard title={m.body} url={m.media_url} />}
                                    {m.media_url && m.media_type === 'music' && <MusicAttachmentCard rawJson={m.media_url} />}
                                    {m.body && (
                                      <div className="text-[13.5px] leading-relaxed whitespace-pre-line">
                                        <RichMessageBody text={isLong ? `${m.body.slice(0, 450)}...` : m.body} postsIndex={allPostsIndex} onOpenInternalPost={onOpenInternalPost} />
                                        {isLong && (
                                          <button type="button" onClick={(e) => { e.stopPropagation(); setExpandedMsgs((p) => ({ ...p, [m.id]: true })); }} className="ml-1 font-semibold text-[#21c063]">Baca selengkapnya</button>
                                        )}
                                      </div>
                                    )}
                                  </>
                                )}

                                <div className="mt-1 flex items-center justify-end gap-1 text-[10px] opacity-65">
                                  {m.edited ? <span className="italic">(diedit)</span> : null}
                                  {m.starred ? <Star className="h-2.5 w-2.5 fill-amber-400 text-amber-400" /> : null}
                                  <span>{formatClock(m.created_at)}</span>
                                  {isUser && (m.tick_status === 'sent' ? <Check className="h-3.5 w-3.5" /> : <CheckCheck className={`h-3.5 w-3.5 ${m.tick_status === 'read' ? 'text-[#53bdeb]' : ''}`} />)}
                                </div>
                              </div>

                              {/* Inline Action Bar under Dopamind AI Responses */}
                              {isAiRoom && !isUser && !m.deleted && (
                                <div className="mt-1 flex items-center gap-1 text-zinc-400">
                                  <button type="button" onClick={async () => { await copyTextSafe(m.body); onNotify?.('Jawaban disalin.'); }} className="rounded-full p-1.5 hover:bg-white/10" title="Salin"><Copy className="h-3.5 w-3.5" /></button>
                                  <button type="button" onClick={() => setForwardMsg(m)} className="rounded-full p-1.5 hover:bg-white/10" title="Teruskan"><Forward className="h-3.5 w-3.5" /></button>
                                  <button type="button" onClick={() => setAiThumbs((p) => ({ ...p, [m.id]: 'up' }))} className={`rounded-full p-1.5 hover:bg-white/10 ${aiThumbs[m.id] === 'up' ? 'text-[#21c063]' : ''}`} title="Membantu"><ThumbsUp className="h-3.5 w-3.5" /></button>
                                  <button type="button" onClick={() => setAiThumbs((p) => ({ ...p, [m.id]: 'down' }))} className={`rounded-full p-1.5 hover:bg-white/10 ${aiThumbs[m.id] === 'down' ? 'text-rose-400' : ''}`} title="Kurang membantu"><ThumbsDown className="h-3.5 w-3.5" /></button>
                                </div>
                              )}

                              {/* Reactions Chip */}
                              {m.reactions.length > 0 && (
                                <div className={`mt-0.5 flex ${isUser ? 'justify-end' : 'justify-start'}`}>
                                  <span className="rounded-full bg-[#1f272b] px-1.5 py-0.5 text-xs shadow ring-1 ring-white/10">{m.reactions.join(' ')}</span>
                                </div>
                              )}

                              {/* Desktop Hover Quick-Action Pill */}
                              {!isMobile && !isSelected && (
                                <div className={`pointer-events-none absolute -top-8 z-20 flex items-center gap-0.5 rounded-full border border-white/12 bg-[#12191e]/95 px-1.5 py-0.5 opacity-0 shadow-xl transition group-hover:pointer-events-auto group-hover:opacity-100 ${isUser ? 'right-0' : 'left-0'}`}>
                                  <button type="button" onClick={() => toggleMsgSelect(m.id)} className="rounded-full p-1 text-zinc-300 hover:text-white" title="Pilih / Reaksi"><Smile className="h-3.5 w-3.5" /></button>
                                  <button type="button" onClick={() => setReplyTo(m)} className="rounded-full p-1 text-zinc-300 hover:text-white" title="Balas"><Reply className="h-3.5 w-3.5" /></button>
                                  <button type="button" onClick={() => setForwardMsg(m)} className="rounded-full p-1 text-zinc-300 hover:text-[#21c063]" title="Teruskan"><Forward className="h-3.5 w-3.5" /></button>
                                </div>
                              )}
                            </div>

                            {/* Quick Forward icon next to media/doc bubbles */}
                            {!m.deleted && (m.media_type === 'image' || m.media_type === 'video' || m.media_type === 'document') && (
                              <button type="button" onClick={() => setForwardMsg(m)} className="mb-2 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-black/45 text-zinc-300 hover:bg-white/15" title="Teruskan">
                                <Forward className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </React.Fragment>
                      );
                    })}

                    {/* Live Typing Bubble */}
                    {selectedThread.typing_persona && (
                      <div className="anim-slide-up flex items-end gap-1.5 pt-1">
                        {selectedThread.kind === 'group' && <Avatar initials={selectedThread.typing_persona.initials} gradient={selectedThread.typing_persona.avatar_gradient} size="xs" />}
                        <div className="wa-tail-in rounded-2xl bg-[#1f272b] px-4 py-3 shadow-sm">
                          <span className="inline-flex items-center gap-1"><span className="typing-dot" /><span className="typing-dot" /><span className="typing-dot" /></span>
                        </div>
                      </div>
                    )}

                    {/* Pending Scheduled User Messages */}
                    {userScheduled.length > 0 && (
                      <div className="pt-2 space-y-1.5">
                        {userScheduled.map((us) => (
                          <div key={us.id} className="ml-auto flex max-w-[82%] items-center justify-between gap-2 rounded-2xl border border-[#21c063]/35 bg-[#103529]/60 px-3 py-2 text-[12px]">
                            <div className="min-w-0">
                              <p className="inline-flex items-center gap-1 text-[10.5px] font-bold text-[#21c063]">
                                <Clock className="h-3 w-3" /> Terjadwal {formatClock(us.deliver_at)}
                              </p>
                              <p className="truncate text-zinc-200">{us.body}</p>
                            </div>
                            <button type="button" onClick={async () => { await api(`/api/messages/${us.id}/cancel-schedule`, { method: 'POST' }); loadMessages(selectedThread.id); onNotify?.('Jadwal dibatalkan.'); }} className="shrink-0 text-[10.5px] font-bold text-rose-300 hover:underline">Batal</button>
                          </div>
                        ))}
                      </div>
                    )}

                    {state.spoiler_tags && scheduled.length > 0 && (
                      <div className="pt-2">
                        <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/25 bg-[#121c22]/90 px-3 py-1.5 text-xs text-emerald-300">
                          <Clock className="h-3.5 w-3.5 animate-pulse" />
                          {scheduled[0].persona?.display_name || 'Seseorang'} membalas dalam {countdownLabel(scheduled[0].deliver_at)}
                        </div>
                      </div>
                    )}
                    <div ref={bottomRef} />
                  </>
                )}

                {showScrollBottom && (
                  <button type="button" onClick={() => bottomRef.current?.scrollIntoView({ behavior: 'smooth' })} className="fixed right-5 bottom-[88px] z-20 flex h-9 w-9 items-center justify-center rounded-full bg-[#1f272b] text-zinc-200 shadow-xl ring-1 ring-white/10">
                    <ChevronDown className="h-5 w-5" />
                  </button>
                )}
              </div>

              {/* Reply Preview Bar */}
              {replyTo && (
                <div className="flex items-center justify-between border-t border-l-4 border-l-[#21c063] border-white/10 bg-[#12191e] px-4 py-2 text-xs">
                  <div className="min-w-0">
                    <p className="font-semibold text-[#21c063]">Membalas {replyTo.sender_type === 'user' ? 'diri sendiri' : replyTo.persona?.display_name || selectedThread.title}</p>
                    <p className="truncate text-zinc-400">{replyTo.body}</p>
                  </div>
                  <button type="button" onClick={() => setReplyTo(null)} className="text-zinc-400 hover:text-white"><X className="h-4 w-4" /></button>
                </div>
              )}

              {/* Inline Edit Bar */}
              {editingMsg && (
                <form onSubmit={saveEditMessage} className="flex items-center gap-2 border-t border-l-4 border-l-[#38bdf8] border-white/10 bg-[#12191e] px-4 py-2 text-xs">
                  <input autoFocus value={editDraft} onChange={(e) => setEditDraft(e.target.value)} className="flex-1 rounded-full bg-black/40 px-3 py-1.5 text-xs text-white outline-none" placeholder="Edit pesan..." />
                  <button type="submit" className="rounded-full bg-[#21c063] px-3 py-1 font-bold text-[#0b1014]">Simpan</button>
                  <button type="button" onClick={() => setEditingMsg(null)} className="text-zinc-400 hover:text-white"><X className="h-4 w-4" /></button>
                </form>
              )}

              {/* 4-Tab WhatsApp 2026 Emoji / GIF / Writing Help / Sticker Panel */}
              {showEmoji && !isChannelRoom && (
                <WaEmojiPanel
                  draft={draft}
                  isDark={isDark}
                  onEmoji={(em) => setDraft((d) => d + em)}
                  onSticker={sendSticker}
                  onApplyDraft={(txt) => { setDraft(txt); setShowEmoji(false); }}
                  onClose={() => setShowEmoji(false)}
                />
              )}

              {/* Channel Read-Only Footer OR Composer */}
              {isChannelRoom ? (
                <div className="shrink-0 border-t border-white/[0.08] bg-[#0b1014] px-4 py-3 pb-safe text-center text-[12px] text-zinc-400">
                  Hanya admin yang dapat mengirim pesan di saluran ini
                </div>
              ) : (
                <form onSubmit={sendMessage} className={`shrink-0 px-2.5 sm:px-4 pt-1.5 pb-safe ${wallpaperCls}`}>
                  {recording ? (
                    <VoiceRecorderBar accent="emerald" onCancel={() => setRecording(false)} onSend={sendVoice} />
                  ) : (
                    <div className="flex items-center gap-2">
                      <input ref={quickCamRef} type="file" accept="image/*,video/*" capture="environment" className="hidden" onChange={(e) => handleQuickCamera(e.target.files?.[0])} />
                      <div className={`flex min-h-[48px] flex-1 items-center gap-1 rounded-full px-2 shadow-lg ${isDark ? 'bg-[#1f272b] text-white' : 'bg-white text-zinc-900'}`}>
                        <button type="button" onClick={() => setShowEmoji((v) => !v)} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-zinc-300 hover:bg-white/10" title="Emoji, GIF, Bantuan Tulis & Stiker">
                          <Smile className="h-[22px] w-[22px]" />
                        </button>
                        <input
                          value={draft}
                          onChange={(e) => setDraft(e.target.value)}
                          placeholder={isAiRoom ? 'Tanya Dopamind AI...' : 'Pesan'}
                          className="min-w-0 flex-1 bg-transparent px-1 text-[14.5px] outline-none placeholder-zinc-400"
                        />
                        {draft.trim() && !isAiRoom && (
                          <button type="button" onClick={() => setShowSchedule(true)} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-zinc-300 hover:bg-white/10" title="Jadwalkan pesan">
                            <Clock className="h-4 w-4" />
                          </button>
                        )}
                        <button type="button" onClick={() => setShowAttach(true)} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-zinc-300 hover:bg-white/10" title="Lampirkan">
                          <Paperclip className="h-[20px] w-[20px]" />
                        </button>
                        {!draft.trim() && (
                          <button type="button" onClick={() => quickCamRef.current?.click()} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-zinc-300 hover:bg-white/10" title="Kamera">
                            <Camera className="h-[20px] w-[20px]" />
                          </button>
                        )}
                      </div>
                      {draft.trim() ? (
                        <button
                          type="submit"
                          onPointerDown={() => {
                            if (isAiRoom) return;
                            holdTriggeredRef.current = false;
                            sendHoldTimerRef.current = window.setTimeout(() => {
                              holdTriggeredRef.current = true;
                              setShowSchedule(true);
                            }, 550);
                          }}
                          onPointerUp={() => { if (sendHoldTimerRef.current) clearTimeout(sendHoldTimerRef.current); }}
                          onPointerLeave={() => { if (sendHoldTimerRef.current) clearTimeout(sendHoldTimerRef.current); }}
                          onClick={(e) => { if (holdTriggeredRef.current) { e.preventDefault(); holdTriggeredRef.current = false; } }}
                          className="flex h-[48px] w-[48px] shrink-0 items-center justify-center rounded-full bg-[#21c063] text-[#0b1014] shadow-lg transition hover:brightness-110 active:scale-95"
                          title={isAiRoom ? 'Kirim' : 'Kirim (tahan untuk jadwalkan)'}
                        >
                          <Send className="h-5 w-5" />
                        </button>
                      ) : (
                        <button type="button" onClick={() => setRecording(true)} className="flex h-[48px] w-[48px] shrink-0 items-center justify-center rounded-full bg-[#21c063] text-[#0b1014] shadow-lg transition hover:brightness-110 active:scale-95" title="Rekam pesan suara">
                          <Mic className="h-5 w-5" />
                        </button>
                      )}
                    </div>
                  )}
                </form>
              )}
            </>
          ) : null}
        </main>
      )}

      {/* Right Info Drawer */}
      {showInfo && selectedThread && (
        <aside className={`anim-slide-right ${isMobile ? 'fixed inset-0 z-50 w-full' : 'w-[300px] xl:w-[320px] shrink-0 border-l'} flex min-h-0 flex-col overflow-y-auto scroll-safe ${isDark ? 'border-white/10 bg-[#0b1014]' : 'border-zinc-200 bg-white'}`}>
          <div className="flex items-center gap-3 border-b border-white/10 px-4 py-4 pt-safe">
            <button type="button" onClick={() => setShowInfo(false)} className="text-zinc-400 hover:text-white"><X className="h-5 w-5" /></button>
            <h3 className="text-sm font-semibold">Info {selectedThread.kind === 'group' ? 'Grup' : 'Kontak'}</h3>
          </div>
          <div className="flex flex-col items-center p-6 text-center border-b border-white/10">
            <Avatar initials={selectedThread.initials} gradient={selectedThread.avatar_gradient} size="xl" />
            <p className="mt-3 text-base font-bold">{selectedThread.title}</p>
            <p className="mt-1 text-xs text-zinc-400">{selectedThread.description}</p>
            {selectedThread.kind === 'direct' && selectedThread.persona_id && !isAiRoom && onOpenPersonaProfile && (
              <button type="button" onClick={() => { setShowInfo(false); onOpenPersonaProfile(selectedThread.persona_id!); }} className="mt-2.5 rounded-full border border-[#21c063]/40 bg-[#103529] px-3.5 py-1 text-[11px] font-bold text-[#21c063]">Lihat Profil Lengkap</button>
            )}
            <div className="mt-3 flex flex-wrap justify-center gap-2">
              <button type="button" onClick={async () => { await api(`/api/chats/${selectedThread.id}/pin`, { method: 'POST' }); onRefreshChats(); }} className="inline-flex items-center gap-1 rounded-full border border-white/15 px-3 py-1.5 text-[11px] font-semibold"><Pin className="h-3 w-3" /> {selectedThread.pinned ? 'Lepas Pin' : 'Pin'}</button>
              <button type="button" onClick={async () => { await api(`/api/chats/${selectedThread.id}/mute`, { method: 'POST' }); onRefreshChats(); }} className="inline-flex items-center gap-1 rounded-full border border-white/15 px-3 py-1.5 text-[11px] font-semibold"><BellOff className="h-3 w-3" /> {selectedThread.muted ? 'Bunyikan' : 'Bisukan'}</button>
              <button type="button" onClick={async () => { await api(`/api/chats/${selectedThread.id}/archive`, { method: 'POST' }); onRefreshChats(); }} className="inline-flex items-center gap-1 rounded-full border border-white/15 px-3 py-1.5 text-[11px] font-semibold"><Archive className="h-3 w-3" /> {selectedThread.archived ? 'Batal Arsip' : 'Arsipkan'}</button>
            </div>
            <div className="mt-4 w-full space-y-2 border-t border-white/10 pt-3">
              <p className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-zinc-500"><Palette className="h-3 w-3" /> Tema Obrolan</p>
              <div className="flex flex-wrap justify-center gap-1.5">
                {CHAT_THEMES.map((th) => (
                  <button key={th.id} type="button" onClick={() => pickChatTheme(th.id)} className={`rounded-full border px-2.5 py-1 text-[10.5px] font-semibold ${chatTheme === th.id ? 'border-[#21c063] bg-[#103529] text-[#21c063]' : 'border-white/12 text-zinc-400'}`}>{th.label}</button>
                ))}
              </div>
            </div>
          </div>
          {selectedThread.persona && (
            <div className="p-4 space-y-1.5 border-b border-white/10 text-xs">
              <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-500">{state.spoiler_tags ? 'Karakter' : 'Bio'}</p>
              <p className="text-zinc-300 leading-relaxed">{state.spoiler_tags ? selectedThread.persona.voice_guide : selectedThread.persona.bio}</p>
            </div>
          )}
          <div className="p-4 space-y-1">
            <button type="button" onClick={() => { setShowInfo(false); setClearChatOpen(true); }} className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-rose-400 hover:bg-rose-500/10"><Trash2 className="h-4 w-4" /> Bersihkan chat</button>
          </div>
        </aside>
      )}

      {/* Mobile Stacked Dual FABs (Dopamind AI + Green New Chat) on Chats Tab */}
      {isMobile && mobileView === 'list' && paneTab === 'chats' && !showSettings && !showArchived && (
        <div className="fixed right-5 bottom-[calc(5.2rem+var(--dm-safe-bottom))] z-30 flex flex-col items-center gap-3">
          <button
            type="button"
            onClick={() => openThread('thread_dopamind_ai')}
            className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#1f272b] shadow-xl ring-1 ring-white/10 active:scale-95"
            aria-label="Tanya Dopamind AI"
          >
            <DopamindAiSwirlIcon size={24} />
          </button>
          <button
            type="button"
            onClick={() => setShowNewGroup(true)}
            className="flex h-13 w-13 items-center justify-center rounded-2xl bg-[#21c063] text-[#0b1014] shadow-xl active:scale-95"
            aria-label="Chat atau grup baru"
          >
            <MessageSquarePlus className="h-6 w-6" />
          </button>
        </div>
      )}

      {/* Mobile Bottom 4-Tab Bar (Chat, Pembaruan, Komunitas, Panggilan) */}
      {isMobile && mobileView === 'list' && !showSettings && (
        <nav className={`fixed bottom-0 left-0 right-0 z-40 flex items-center justify-around border-t pt-2 pb-safe ${isDark ? 'border-white/[0.08] bg-[#0b1014] text-zinc-400' : 'border-zinc-200 bg-white text-zinc-500'}`}>
          {([
            { id: 'chats', label: 'Chat', icon: MessageSquare, badge: state.counts.unread_by_app?.chatarsis ?? state.counts.unread_chats },
            { id: 'updates', label: 'Pembaruan', icon: CircleDashed, dot: hasUnseenStories },
            { id: 'communities', label: 'Komunitas', icon: Users },
            { id: 'calls', label: 'Panggilan', icon: Phone },
          ] as const).map((it) => {
            const Icon = it.icon;
            const active = paneTab === it.id;
            return (
              <button key={it.id} type="button" onClick={() => setPaneTab(it.id)} className="flex flex-col items-center gap-0.5 px-2 text-[11px] font-semibold">
                <span className={`relative flex h-7 w-14 items-center justify-center rounded-full transition ${active ? (isDark ? 'bg-[#103529] text-[#d8fcd2]' : 'bg-[#d9fdd3] text-[#15803d]') : ''}`}>
                  <Icon className={`h-5 w-5 ${active && it.id === 'chats' ? 'fill-current' : ''}`} />
                  {'badge' in it && (it.badge || 0) > 0 && (
                    <span className="absolute -top-0.5 right-2 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#21c063] px-1 text-[9px] font-bold text-[#0b1014]">{it.badge}</span>
                  )}
                  {'dot' in it && it.dot && <span className="absolute top-0.5 right-3 h-2 w-2 rounded-full bg-[#21c063]" />}
                </span>
                <span className={active ? (isDark ? 'text-white' : 'text-zinc-900') : ''}>{it.label}</span>
              </button>
            );
          })}
        </nav>
      )}

      {/* Modals & Sheets */}
      <ScheduleMessageSheet
        open={showSchedule}
        isDark={isDark}
        onClose={() => setShowSchedule(false)}
        onSchedule={(ts) => sendMessage(undefined, { scheduleAt: ts })}
      />

      <AttachMediaSheet
        open={showAttach}
        isDark={isDark}
        personas={personas}
        onClose={() => setShowAttach(false)}
        onNotify={onNotify}
        onSendRich={sendRich}
      />

      <ClearChatSheet
        open={clearChatOpen}
        isDark={isDark}
        onClose={() => setClearChatOpen(false)}
        onConfirm={async (keepStarred) => {
          if (!selectedThread) return;
          await api(`/api/chats/${selectedThread.id}/clear`, { method: 'POST', body: JSON.stringify({ keep_starred: keepStarred }) });
          setClearChatOpen(false);
          loadMessages(selectedThread.id);
          onRefreshChats();
          onNotify?.('Obrolan dibersihkan.');
        }}
      />

      <MediaLightboxModal
        message={lightboxMsg}
        senderName={lightboxMsg?.sender_type === 'user' ? 'Kamu' : lightboxMsg?.persona?.display_name || selectedThread?.title || ''}
        onClose={() => setLightboxMsg(null)}
        onForward={(m) => setForwardMsg(m)}
        onReact={toggleReaction}
      />

      <ActiveCallOverlay call={activeCall} onEnd={endActiveCall} />

      {/* Dopamind AI Info Modal */}
      {showAiInfoModal && (
        <div onClick={() => setShowAiInfoModal(false)} className="anim-fade-in fixed inset-0 z-[82] flex items-end justify-center bg-black/70 sm:items-center sm:p-4">
          <div onClick={(e) => e.stopPropagation()} className="anim-slide-up w-full max-w-sm rounded-t-3xl sm:rounded-3xl bg-[#1f272b] p-6 text-white space-y-4">
            <div className="mx-auto"><DopamindAiSwirlIcon size={52} /></div>
            <h3 className="text-center text-[18px] font-bold">Tanya Dopamind AI apa saja</h3>
            <div className="space-y-2.5 text-[12.5px] text-zinc-300">
              <p><strong>• 100% Netral &amp; Objektif:</strong> Tanpa sifat, humor, opini pribadi, atau ceramah psikologis.</p>
              <p><strong>• Rinci &amp; Berbasis Fakta:</strong> Menarik referensi publik (World Bank, OpenAlex, Wikipedia) saat dibutuhkan.</p>
              <p><strong>• Privat Lokal:</strong> Riwayat percakapan hanya tersimpan di perangkat lokal Anda.</p>
            </div>
            <button type="button" onClick={() => setShowAiInfoModal(false)} className="w-full rounded-full bg-[#2563eb] py-2.5 text-[13.5px] font-bold text-white">OK</button>
          </div>
        </div>
      )}

      {/* Bulk Delete Chats Confirmation */}
      {deleteThreadsConfirm && (
        <div onClick={() => setDeleteThreadsConfirm(false)} className="fixed inset-0 z-[82] flex items-center justify-center bg-black/75 p-4">
          <div onClick={(e) => e.stopPropagation()} className="w-full max-w-xs rounded-2xl bg-[#1f272b] p-5 text-white space-y-3">
            <h3 className="text-[15px] font-bold">Hapus {selectedThreadIds.length} obrolan?</h3>
            <p className="text-[12px] text-zinc-400">Untuk obrolan inti (Dopamind AI / Anda Sendiri / Tama), riwayat pesan saja yang dibersihkan.</p>
            <div className="flex justify-end gap-3 pt-1">
              <button type="button" onClick={() => setDeleteThreadsConfirm(false)} className="text-[12.5px] font-semibold text-zinc-300">Batal</button>
              <button type="button" onClick={confirmDeleteThreads} className="rounded-full bg-rose-500 px-4 py-1.5 text-[12.5px] font-bold text-white">Hapus</button>
            </div>
          </div>
        </div>
      )}

      {/* New Group Modal (excludes dopamind_ai) */}
      {showNewGroup && (
        <div onClick={() => setShowNewGroup(false)} className="anim-fade-in fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <form onClick={(e) => e.stopPropagation()} onSubmit={createGroup} className={`anim-scale-in w-full max-w-md rounded-2xl border p-5 space-y-4 ${isDark ? 'border-white/12 bg-[#1f272b] text-white' : 'border-zinc-200 bg-white text-zinc-900'}`}>
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold">Buat Grup Obrolan Baru</h3>
              <button type="button" onClick={() => setShowNewGroup(false)}><X className="h-4 w-4 text-zinc-400" /></button>
            </div>
            <input value={groupTitle} onChange={(e) => setGroupTitle(e.target.value)} placeholder="mis. Obrolan Riset & Diskusi" className={`w-full rounded-xl border px-3 py-2 text-xs outline-none ${isDark ? 'border-white/12 bg-[#0b1014] text-white' : 'border-zinc-300 bg-zinc-50 text-zinc-900'}`} />
            <div className="max-h-56 space-y-1 overflow-y-auto">
              {personas.filter((p) => p.id !== 'dopamind_ai').map((p) => {
                const checked = groupMembers.includes(p.id);
                return (
                  <label key={p.id} className="flex cursor-pointer items-center gap-2.5 rounded-xl p-2 text-xs hover:bg-white/5">
                    <input type="checkbox" checked={checked} onChange={() => setGroupMembers((prev) => (checked ? prev.filter((x) => x !== p.id) : [...prev, p.id]))} className="accent-[#21c063]" />
                    <span className="font-semibold">{p.display_name}</span>
                    <span className="truncate text-zinc-400">— {p.bio}</span>
                  </label>
                );
              })}
            </div>
            <button type="submit" className="w-full rounded-full bg-[#21c063] py-2.5 text-xs font-bold text-[#0b1014]">Buat Grup</button>
          </form>
        </div>
      )}

      {/* WhatsApp 2026 Story Viewer */}
      {selectedStoryId && (
        <StoryViewerModal
          variant="whatsapp"
          stories={stories}
          initialStoryId={selectedStoryId}
          userProfile={state.user_profile}
          onClose={() => setSelectedStoryId(null)}
          onSeen={async (sid) => { await api(`/api/stories/${sid}/seen`, { method: 'POST' }).catch(() => {}); onRefreshStories(); }}
          onLike={async (sid) => { await api(`/api/stories/${sid}/like`, { method: 'POST' }).catch(() => {}); onRefreshStories(); }}
          onRepost={async (sid) => {
            const st = stories.find((x) => x.id === sid);
            if (onOpenRepost) {
              setSelectedStoryId(null);
              onOpenRepost({ type: 'story', id: sid, app: 'chatarsis', preview: st?.caption || st?.text || '' });
            }
          }}
          onDelete={async (sid) => { await api(`/api/stories/${sid}`, { method: 'DELETE' }); onRefreshStories(); onNotify?.('Status dihapus.'); }}
          onReply={async (sid, body) => {
            const res = await api<{ thread_id: string }>(`/api/stories/${sid}/reply`, { method: 'POST', body: JSON.stringify({ body }) });
            setSelectedStoryId(null);
            setPaneTab('chats');
            if (res.thread_id) openThread(res.thread_id);
            onRefreshChats();
            onNotify?.('Balasan status terkirim.');
          }}
        />
      )}

      <StoryCreatorModal open={showStoryCreator} app="chatarsis" title="Buat Status WhatsApp" isDark={isDark} onClose={() => setShowStoryCreator(false)} onCreated={onRefreshStories} />

      {/* Forward / Repost Modal */}
      {forwardMsg && (
        <div onClick={() => setForwardMsg(null)} className="anim-fade-in fixed inset-0 z-[80] flex items-center justify-center bg-black/75 p-4">
          <div onClick={(e) => e.stopPropagation()} className="anim-scale-in w-full max-w-sm rounded-2xl border border-white/12 bg-[#1f272b] p-4 space-y-3 text-white shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold">Teruskan / Repost</h3>
              <button type="button" onClick={() => setForwardMsg(null)}><X className="h-4 w-4 text-zinc-400" /></button>
            </div>
            <p className="line-clamp-2 rounded-xl bg-black/35 px-3 py-2 text-xs text-zinc-300">{forwardMsg.body}</p>
            <button type="button" onClick={async () => { await api(`/api/messages/${forwardMsg.id}/forward`, { method: 'POST', body: JSON.stringify({ to_status: true }) }); setForwardMsg(null); onRefreshStories(); onNotify?.('Direpost ke Status.'); }} className="flex w-full items-center justify-center gap-2 rounded-full bg-[#21c063] py-2.5 text-xs font-bold text-[#0b1014]">
              <Repeat2 className="h-3.5 w-3.5" /> Repost ke Status Saya
            </button>
            <div className="max-h-52 space-y-1 overflow-y-auto">
              {mainThreads.filter((t) => t.id !== selectedThread?.id).map((t) => (
                <button key={t.id} type="button" onClick={async () => { await api(`/api/messages/${forwardMsg.id}/forward`, { method: 'POST', body: JSON.stringify({ target_thread_id: t.id }) }); setForwardMsg(null); onRefreshChats(); onNotify?.('Pesan diteruskan.'); }} className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs hover:bg-white/10">
                  <Avatar initials={t.initials} gradient={t.avatar_gradient} size="xs" />
                  <span className="truncate font-semibold">{t.title}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
