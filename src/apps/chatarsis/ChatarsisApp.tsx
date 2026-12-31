import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  MessageSquare, CircleDashed, Users, Search, Smile, Send, Check, CheckCheck,
  Pin, MoreVertical, X, Plus, Reply, Film, Camera, Settings, Sun, Moon,
  Clock, Radio, Video, Phone, Mic, Archive, Lock, ChevronDown, Repeat2, Forward, Star, BellOff,
  ArrowLeft, Pencil, Trash2, Copy, Palette, Loader2,
} from 'lucide-react';
import { api, countdownLabel, formatClock, timeAgo, uploadMediaFile } from '../../lib/api';
import { copyTextSafe, useIsMobile } from '../../lib/platform';
import type { AppKey, AppStateOverview, ChatMessage, ChatThread, Persona, Post, Story } from '../../lib/types';
import { Avatar, PersonaTag, StreakBadge } from '../../components/Avatar';
import { MediaPicker, StickerBubble } from '../../components/MediaPickers';
import { DocumentAttachmentCard, RichMessageBody } from '../../components/RichMessageBody';
import { DopamindLogo } from '../../components/DopamindLogo';
import { VoiceNoteBubble, VoiceRecorderBar, type VoiceNotePayload } from '../../components/VoiceRecorder';
import { StoryViewerModal } from '../../components/StoryViewerModal';
import { StoryCreatorModal } from '../../components/StoryCreatorModal';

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

const QUICK_EMOJIS = ['😅', '🙏', '🔥', '💀', '🪞', '😔', '❤️', '👍', '🤝', '😮‍💨', '📉', '📈'];
const REACTION_PICKS = ['🙏', '🪞', '❤️', '😂', '👍'];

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
  const [chatTheme, setChatTheme] = useState<'default' | 'midnight' | 'forest' | 'slate' | 'warm'>(state.chat_theme || 'default');
  const [paneTab, setPaneTab] = useState<'chats' | 'status' | 'calls' | 'channels'>('chats');
  const [filter, setFilter] = useState<'all' | 'unread' | 'starred' | 'group' | 'direct' | 'archived'>('all');
  const [starredMsgs, setStarredMsgs] = useState<any[]>([]);
  const [starredLoading, setStarredLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [scheduled, setScheduled] = useState<{ id: string; persona: Persona | null; deliver_at: number }[]>([]);
  const [pendingMcp, setPendingMcp] = useState(0);
  const [draft, setDraft] = useState('');
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [editingMsg, setEditingMsg] = useState<ChatMessage | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [forwardMsg, setForwardMsg] = useState<ChatMessage | null>(null);
  const [voiceNotes, setVoiceNotes] = useState<any[]>([]);
  const [showInfo, setShowInfo] = useState(false);
  const [showEmoji, setShowEmoji] = useState(false);
  const [recording, setRecording] = useState(false);
  const [chatSearchOpen, setChatSearchOpen] = useState(false);
  const [chatSearch, setChatSearch] = useState('');
  const [showNewGroup, setShowNewGroup] = useState(false);
  const [groupTitle, setGroupTitle] = useState('');
  const [groupMembers, setGroupMembers] = useState<string[]>(['stoic', 'skeptic', 'realist']);
  const [selectedStoryId, setSelectedStoryId] = useState<string | null>(null);
  const [showStoryCreator, setShowStoryCreator] = useState(false);
  const [showSeenStories, setShowSeenStories] = useState(false);
  const [reactMsgId, setReactMsgId] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const clearedUnreadRef = useRef<Record<string, number>>({});

  useEffect(() => {
    if (state.chat_theme) setChatTheme(state.chat_theme);
  }, [state.chat_theme]);

  const selectedThread = useMemo(
    () => threads.find((t) => t.id === activeThreadId) || threads[0] || null,
    [threads, activeThreadId]
  );

  const loadMessages = async (tid: string) => {
    const res = await api<{
      messages: ChatMessage[];
      scheduled: { id: string; persona: Persona | null; deliver_at: number }[];
      pending_mcp: number;
    }>(`/api/chats/${tid}/messages`);
    setMessages(res.messages);
    setScheduled(res.scheduled);
    setPendingMcp(res.pending_mcp);
  };

  useEffect(() => {
    const tid = selectedThread?.id;
    if (!tid) return;
    if (isMobile && mobileView === 'list') return;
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
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, selectedThread?.id]);

  useEffect(() => {
    if (paneTab !== 'calls') return;
    api<{ voice_notes: any[] }>('/api/voice-notes').then((d) => setVoiceNotes(d.voice_notes || [])).catch(() => {});
  }, [paneTab, threads]);

  useEffect(() => {
    if (filter !== 'starred') return;
    setStarredLoading(true);
    api<{ messages: any[] }>('/api/starred-messages')
      .then((d) => setStarredMsgs(d.messages || []))
      .catch(() => {})
      .finally(() => setStarredLoading(false));
  }, [filter, messages.length]);

  const filteredThreads = useMemo(() => {
    let list = [...threads];
    if (filter === 'archived') {
      list = list.filter((t) => Boolean(t.archived));
    } else {
      list = list.filter((t) => !t.archived);
      if (filter === 'unread') list = list.filter((t) => t.unread_count > 0);
      if (filter === 'group') list = list.filter((t) => t.kind === 'group');
      if (filter === 'direct') list = list.filter((t) => t.kind === 'direct');
    }
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter(
        (t) =>
          t.title.toLowerCase().includes(q) ||
          (t.last_message?.body || '').toLowerCase().includes(q)
      );
    }
    return list;
  }, [threads, filter, search]);

  const archivedCount = useMemo(() => threads.filter((t) => Boolean(t.archived)).length, [threads]);

  const visibleMessages = useMemo(() => {
    if (!chatSearch.trim()) return messages;
    const q = chatSearch.toLowerCase();
    return messages.filter((m) => m.body.toLowerCase().includes(q));
  }, [messages, chatSearch]);

  async function sendMessage(e?: React.FormEvent) {
    e?.preventDefault();
    if (!selectedThread || !draft.trim()) return;
    const body = draft.trim();
    setDraft('');
    setShowEmoji(false);
    await api(`/api/chats/${selectedThread.id}/messages`, {
      method: 'POST',
      body: JSON.stringify({
        body,
        reply_to_id: replyTo?.id || null,
      }),
    });
    setReplyTo(null);
    await loadMessages(selectedThread.id);
    onRefreshChats();
  }

  async function sendMedia(file: File | undefined) {
    if (!file || !selectedThread) return;
    const up = await uploadMediaFile(file);
    await api(`/api/chats/${selectedThread.id}/messages`, {
      method: 'POST',
      body: JSON.stringify({
        body: draft.trim() || up.original_name,
        media_url: up.url,
        media_type: up.media_type,
      }),
    });
    setDraft('');
    await loadMessages(selectedThread.id);
    onRefreshChats();
  }

  async function sendSticker(stickerId: string) {
    if (!selectedThread) return;
    setShowEmoji(false);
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
      body: JSON.stringify({
        media_type: 'audio',
        media_url: payload.url,
        transcript: payload.transcript,
        reply_to_id: replyTo?.id || null,
      }),
    });
    setReplyTo(null);
    await loadMessages(selectedThread.id);
    onRefreshChats();
  }

  async function toggleReaction(msgId: string, emoji: string) {
    await api(`/api/messages/${msgId}/react`, {
      method: 'POST',
      body: JSON.stringify({ emoji }),
    });
    setReactMsgId(null);
    if (selectedThread) await loadMessages(selectedThread.id);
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
    onSelectThread(res.thread.id);
  }

  async function toggleArchive(threadId: string) {
    const res = await api<{ archived: boolean }>(`/api/chats/${threadId}/archive`, { method: 'POST' });
    onRefreshChats();
    onNotify?.(res.archived ? 'Obrolan dipindahkan ke Arsip.' : 'Obrolan dikeluarkan dari Arsip.');
  }

  async function forwardMessage(msgId: string, opts: { target_thread_id?: string; to_status?: boolean }) {
    await api(`/api/messages/${msgId}/forward`, {
      method: 'POST',
      body: JSON.stringify(opts),
    });
    setForwardMsg(null);
    if (opts.to_status) {
      onRefreshStories();
      onNotify?.('Berhasil direpost ke Status WhatsApp.');
    } else {
      onRefreshChats();
      onNotify?.('Pesan diteruskan.');
    }
  }

  const findMessage = (id: string | null) => (id ? messages.find((m) => m.id === id) : null);
  const activeThemeMeta = CHAT_THEMES.find((t) => t.id === chatTheme) || CHAT_THEMES[0];
  const wallpaperCls = chatTheme !== 'default' && isDark
    ? activeThemeMeta.bg
    : isDark
      ? 'wa-wallpaper-dark'
      : 'wa-wallpaper-light';

  async function saveEditMessage(e: React.FormEvent) {
    e.preventDefault();
    if (!editingMsg || !editDraft.trim()) return;
    await api(`/api/messages/${editingMsg.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ body: editDraft.trim() }),
    });
    setEditingMsg(null);
    setEditDraft('');
    if (selectedThread) await loadMessages(selectedThread.id);
    onRefreshChats();
    onNotify?.('Pesan diperbarui.');
  }

  async function deleteMessage(msgId: string) {
    if (!window.confirm('Hapus pesan ini?')) return;
    await api(`/api/messages/${msgId}`, { method: 'DELETE' });
    if (selectedThread) await loadMessages(selectedThread.id);
    onRefreshChats();
    onNotify?.('Pesan dihapus.');
  }

  useEffect(() => {
    if (!registerBackHandler) return;
    registerBackHandler(() => {
      if (showEmoji) { setShowEmoji(false); return true; }
      if (chatSearchOpen) { setChatSearchOpen(false); return true; }
      if (showNewGroup) { setShowNewGroup(false); return true; }
      if (forwardMsg) { setForwardMsg(null); return true; }
      if (editingMsg) { setEditingMsg(null); return true; }
      if (selectedStoryId) { setSelectedStoryId(null); return true; }
      if (showStoryCreator) { setShowStoryCreator(false); return true; }
      if (showInfo) { setShowInfo(false); return true; }
      if (mobileView === 'room') { setMobileView('list'); return true; }
      if (paneTab !== 'chats') { setPaneTab('chats'); return true; }
      return false;
    });
    return () => registerBackHandler(null);
  }, [registerBackHandler, showEmoji, chatSearchOpen, showNewGroup, forwardMsg, editingMsg, selectedStoryId, showStoryCreator, showInfo, mobileView, paneTab]);

  async function pickChatTheme(next: 'default' | 'midnight' | 'forest' | 'slate' | 'warm') {
    setChatTheme(next);
    await api('/api/settings', { method: 'PATCH', body: JSON.stringify({ chat_theme: next }) }).catch(() => {});
  }

  return (
    <div className={`flex h-full w-full min-h-0 overflow-hidden ${isDark ? 'bg-[#161717] text-[#fafafa]' : 'bg-[#f7f5f3] text-[#0a0a0a]'}`}>
      {/* 2026 WhatsApp Web Far-Left Icon Rail (Desktop only) */}
      {!isMobile && (
      <nav
        className={`flex w-[64px] shrink-0 flex-col items-center justify-between border-r py-3 ${
          isDark ? 'border-white/[0.08] bg-[#1d1f1f]' : 'border-zinc-200 bg-[#f7f5f3]'
        }`}
      >
        <div className="flex flex-col items-center gap-2">
          <button
            onClick={() => onSwitchApp('hub')}
            title="Kembali ke Launcher Hub"
            className="mb-1 flex h-10 w-10 items-center justify-center rounded-xl transition hover:bg-white/[0.06]"
          >
            <DopamindLogo brand="dopamind" size="sm" isDark={isDark} />
          </button>
          <button
            onClick={() => setPaneTab('chats')}
            title="Chats"
            className={`relative flex h-10 w-10 items-center justify-center rounded-full transition ${
              paneTab === 'chats' ? (isDark ? 'bg-[#2e2f2f] text-white' : 'bg-[#e7e5e2] text-zinc-900') : 'text-zinc-400 hover:bg-white/[0.06]'
            }`}
          >
            <MessageSquare className={`h-5 w-5 ${paneTab === 'chats' ? 'fill-current' : ''}`} />
            {(state.counts.unread_by_app?.chatarsis ?? state.counts.unread_chats) > 0 && (
              <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#21c063] px-1 text-[9px] font-bold text-black">
                {state.counts.unread_by_app?.chatarsis ?? state.counts.unread_chats}
              </span>
            )}
          </button>
          <button
            onClick={() => setPaneTab('calls')}
            title="Calls & Log Suara"
            className={`flex h-10 w-10 items-center justify-center rounded-full transition ${
              paneTab === 'calls' ? (isDark ? 'bg-[#2e2f2f] text-white' : 'bg-[#e7e5e2] text-zinc-900') : 'text-zinc-400 hover:bg-white/[0.06] hover:text-white'
            }`}
          >
            <Phone className="h-[18px] w-[18px]" />
          </button>
          <button
            onClick={() => setPaneTab('status')}
            title="Status"
            className={`flex h-10 w-10 items-center justify-center rounded-full transition ${
              paneTab === 'status' ? (isDark ? 'bg-[#2e2f2f] text-white' : 'bg-[#e7e5e2] text-zinc-900') : 'text-zinc-400 hover:bg-white/[0.06]'
            }`}
          >
            <CircleDashed className="h-5 w-5" />
          </button>
          <button
            onClick={() => setPaneTab('channels')}
            title="Saluran Topik"
            className={`flex h-10 w-10 items-center justify-center rounded-full transition ${
              paneTab === 'channels' ? (isDark ? 'bg-[#2e2f2f] text-white' : 'bg-[#e7e5e2] text-zinc-900') : 'text-zinc-400 hover:bg-white/[0.06] hover:text-white'
            }`}
          >
            <Radio className="h-5 w-5" />
          </button>
          <button
            onClick={() => setShowNewGroup(true)}
            title="Communities / New group"
            className="flex h-10 w-10 items-center justify-center rounded-full text-zinc-400 hover:bg-white/[0.06] hover:text-white"
          >
            <Users className="h-5 w-5" />
          </button>

          <div className={`my-1 h-px w-6 ${isDark ? 'bg-white/10' : 'bg-zinc-300'}`} />

          {/* Meta AI-style ring shortcut directly to Tama */}
          <button
            onClick={() => onSelectThread('thread_antigravity')}
            title="Tama"
            className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-white/[0.06]"
          >
            <span className="h-6 w-6 rounded-full bg-gradient-to-tr from-[#2563eb] via-[#a855f7] to-[#22d3ee] p-[3px]">
              <span className={`block h-full w-full rounded-full ${isDark ? 'bg-[#1d1f1f]' : 'bg-[#f7f5f3]'}`} />
            </span>
          </button>
        </div>

        <div className="flex flex-col items-center gap-2">
          <button
            onClick={() => onSwitchApp('tiktoxin')}
            title="TikToxin"
            className="flex h-9 w-9 items-center justify-center rounded-full text-zinc-400 hover:bg-white/[0.06] hover:text-white"
          >
            <Film className="h-[18px] w-[18px]" />
          </button>
          <button
            onClick={() => onSwitchApp('miragram')}
            title="Miragram"
            className="flex h-9 w-9 items-center justify-center rounded-full text-zinc-400 hover:bg-white/[0.06] hover:text-white"
          >
            <Camera className="h-[18px] w-[18px]" />
          </button>
          <button
            onClick={onToggleTheme}
            title="Theme"
            className="flex h-9 w-9 items-center justify-center rounded-full text-zinc-400 hover:bg-white/[0.06] hover:text-white"
          >
            {isDark ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}
          </button>
          <button
            onClick={() => onOpenCommand('settings')}
            title="Settings"
            className="flex h-9 w-9 items-center justify-center rounded-full text-zinc-400 hover:bg-white/[0.06] hover:text-white"
          >
            <Settings className="h-[18px] w-[18px]" />
          </button>
          <Avatar initials={state.user_profile.avatar_initials} gradient={state.user_profile.avatar_color} size="xs" className="!h-8 !w-8 !text-[10px]" />
        </div>
      </nav>
      )}

      {/* 2026 WhatsApp Web Chat List Pane (fluid desktop width / Mobile full-width when mobileView === 'list') */}
      {(!isMobile || mobileView === 'list') && (
      <aside
        className={`flex min-h-0 overflow-x-hidden ${isMobile ? 'w-full pt-safe pb-[calc(4.5rem+var(--dm-safe-bottom))]' : 'w-[280px] lg:w-[330px] xl:w-[370px] border-r'} shrink-0 flex-col ${
          isDark ? 'border-white/[0.08] bg-[#161717]' : 'border-zinc-200 bg-white'
        }`}
      >
        {paneTab === 'chats' ? (
          <>
            {/* Header — 2026 WA Web style (title left, 3-dots + solid white circular + button right!) */}
            <div className="flex items-center justify-between px-5 pt-4 pb-3">
              <button
                type="button"
                onClick={() => {
                  setPaneTab('chats');
                  setMobileView('list');
                  onRefreshFeed?.();
                }}
                title="Segarkan obrolan Chatarsis"
                className="active:opacity-70"
              >
                <DopamindLogo brand="chatarsis" size="sm" label="Chatarsis" isDark={isDark} />
              </button>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => onOpenCommand('mcp')}
                  className="rounded-full p-2 text-zinc-300 hover:bg-white/[0.08]"
                  title="Menu"
                >
                  <MoreVertical className="h-[18px] w-[18px]" />
                </button>
                <button
                  onClick={() => setShowNewGroup(true)}
                  className={`flex h-8 w-8 items-center justify-center rounded-full transition ${
                    isDark ? 'bg-white text-black hover:bg-zinc-200' : 'bg-[#21c063] text-white'
                  }`}
                  title="New chat / group"
                >
                  <Plus className="h-4 w-4 stroke-[2.5]" />
                </button>
              </div>
            </div>

            {/* Rounded-full Search Pill (#242626 dark) */}
            <div className="px-4 pb-2.5">
              <div className={`flex h-[40px] items-center gap-2.5 rounded-full px-4 ${isDark ? 'bg-[#242626]' : 'bg-[#f0f2f5]'}`}>
                <Search className="h-4 w-4 text-zinc-400" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search or start a new chat"
                  className="w-full bg-transparent text-[13.5px] outline-none placeholder-zinc-400"
                />
              </div>
            </div>

            {/* Filter Pills: All / Unread / Starred / Favorites / Groups */}
            <div className="flex gap-1.5 overflow-x-auto px-4 pb-3 no-scrollbar">
              {[
                { id: 'all', label: 'All' },
                { id: 'unread', label: 'Unread' },
                { id: 'starred', label: 'Starred' },
                { id: 'direct', label: 'Favorites' },
                { id: 'group', label: 'Groups' },
              ].map((f) => (
                <button
                  key={f.id}
                  onClick={() => setFilter(f.id as any)}
                  className={`shrink-0 rounded-full border px-3 py-1 text-[12.5px] font-medium transition ${
                    filter === f.id
                      ? isDark
                        ? 'border-[#103529] bg-[#103529] text-[#21c063]'
                        : 'border-[#d9fdd3] bg-[#d9fdd3] text-[#15803d]'
                      : isDark
                        ? 'border-white/[0.1] bg-transparent text-zinc-300 hover:bg-white/[0.05]'
                        : 'border-zinc-200 text-zinc-600'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            {/* Clickable Archived row (real archived filter!) */}
            <button
              onClick={() => setFilter((f) => (f === 'archived' ? 'all' : 'archived'))}
              className={`flex w-full items-center justify-between px-6 py-2 text-[14px] transition ${
                filter === 'archived' ? 'text-[#21c063]' : isDark ? 'text-zinc-300 hover:bg-white/[0.04]' : 'text-zinc-700 hover:bg-zinc-100'
              }`}
            >
              <span className="flex items-center gap-4">
                <Archive className="h-4 w-4 text-zinc-400" />
                <span className="font-medium">{filter === 'archived' ? 'Kembali ke Chats' : 'Archived'}</span>
              </span>
              {archivedCount > 0 && (
                <span className="text-[11px] font-bold text-[#21c063]">{archivedCount}</span>
              )}
            </button>

            {/* Thread List or Starred Messages list */}
            <div className="flex-1 overflow-y-auto px-2 pb-3 space-y-0.5">
              {filter === 'starred' ? (
                starredLoading ? (
                  <div className="flex justify-center py-12"><Loader2 className="h-5 w-5 animate-spin text-[#21c063]" /></div>
                ) : starredMsgs.length === 0 ? (
                  <p className="py-12 text-center text-xs text-zinc-500">Belum ada pesan berbintang. Klik ikon ★ pada pesan untuk menyimpannya.</p>
                ) : (
                  starredMsgs.map((sm) => (
                    <button
                      key={sm.id}
                      onClick={() => { onSelectThread(sm.thread_id); setFilter('all'); if (isMobile) setMobileView('room'); }}
                      className={`w-full rounded-xl px-3 py-2.5 text-left space-y-1 transition ${isDark ? 'hover:bg-[#202222]' : 'hover:bg-zinc-100'}`}
                    >
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-bold text-[#21c063] truncate">{sm.thread_title}</span>
                        <Star className="h-3 w-3 shrink-0 fill-amber-400 text-amber-400" />
                      </div>
                      <p className="line-clamp-2 text-xs text-zinc-300">{sm.body}</p>
                    </button>
                  ))
                )
              ) : filteredThreads.map((t) => {
                const active = selectedThread?.id === t.id;
                return (
                  <button
                    key={t.id}
                    onClick={() => { onSelectThread(t.id); if (isMobile) setMobileView('room'); }}
                    className={`flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left transition ${
                      active
                        ? isDark
                          ? 'bg-[#2e2f2f]'
                          : 'bg-[#f0f2f5]'
                        : isDark
                          ? 'hover:bg-[#202222]'
                          : 'hover:bg-zinc-50'
                    }`}
                  >
                    <Avatar
                      initials={t.initials}
                      gradient={t.avatar_gradient}
                      size="md"
                      online={Boolean(t.is_online)}
                      className="!h-[48px] !w-[48px]"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-1.5">
                          <p className="truncate text-[15px] font-semibold">{t.title}</p>
                          <StreakBadge count={t.streak_count} compact />
                        </div>
                        <span className={`shrink-0 text-[11px] ${t.unread_count > 0 ? 'font-semibold text-[#21c063]' : 'text-zinc-400'}`}>
                          {t.last_message ? formatClock(t.last_message.created_at) : ''}
                        </span>
                      </div>
                      <div className="mt-0.5 flex items-center justify-between gap-2">
                        <p className="truncate text-[13px] text-zinc-400">
                          {t.typing_persona ? (
                            <span className="inline-flex items-center gap-1 font-medium text-[#21c063]">
                              {t.typing_persona.display_name} mengetik...
                            </span>
                          ) : t.last_message ? (
                            <>
                              {t.last_message.sender_type === 'user' && (
                                <CheckCheck className={`mr-1 inline h-3.5 w-3.5 ${t.last_message.tick_status === 'read' ? 'text-[#53bdeb]' : 'text-zinc-400'}`} />
                              )}
                              {t.last_message.persona && t.kind === 'group' ? `${t.last_message.persona.display_name}: ` : ''}
                              {t.last_message.body}
                            </>
                          ) : (
                            'Start a conversation'
                          )}
                        </p>
                        <div className="flex shrink-0 items-center gap-1">
                          {t.muted ? <BellOff className="h-3.5 w-3.5 text-zinc-500" /> : null}
                          {t.pinned ? <Pin className="h-3.5 w-3.5 text-zinc-500" /> : null}
                          {t.unread_count > 0 && (
                            <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-[#21c063] px-1 text-[10px] font-bold text-black">
                              {t.unread_count}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </>
        ) : paneTab === 'calls' ? (
          <div className="flex flex-1 flex-col overflow-hidden">
            <div className="px-5 pt-4 pb-3 border-b border-white/[0.08]">
              <h2 className="text-lg font-bold">Calls & Log Suara</h2>
              <p className="text-[11px] text-zinc-500">Semua Voice Note (id-ID) yang tercatat lintas ruang chat.</p>
            </div>
            <div className="flex-1 overflow-y-auto px-3 py-3 space-y-2">
              {voiceNotes.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-16 text-center px-4 space-y-3">
                  <Mic className="h-8 w-8 text-zinc-500" />
                  <p className="text-xs text-zinc-400">Belum ada rekaman suara. Klik ikon mikrofon di obrolan untuk mulai merekam.</p>
                  <button
                    onClick={() => { setPaneTab('chats'); setRecording(true); }}
                    className="rounded-xl bg-[#21c063] px-4 py-2 text-xs font-bold text-black"
                  >
                    Rekam Voice Note
                  </button>
                </div>
              ) : (
                voiceNotes.map((vn) => (
                  <div
                    key={vn.id}
                    className={`rounded-2xl border p-3 space-y-2 ${isDark ? 'border-white/10 bg-[#202222]' : 'border-zinc-200 bg-zinc-50'}`}
                  >
                    <button
                      onClick={() => { onSelectThread(vn.thread_id); setPaneTab('chats'); }}
                      className="flex w-full items-center gap-2.5 text-left"
                    >
                      <Avatar initials={vn.thread_initials} gradient={vn.thread_gradient} size="xs" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-bold">{vn.thread_title}</p>
                        <p className="text-[10px] text-zinc-400">{timeAgo(vn.created_at)} · {formatClock(vn.created_at)}</p>
                      </div>
                    </button>
                    <VoiceNoteBubble url={vn.media_url} transcript={vn.body} compact />
                  </div>
                ))
              )}
            </div>
          </div>
        ) : paneTab === 'channels' ? (
          <div className="flex flex-1 flex-col overflow-hidden">
            <div className="px-5 pt-4 pb-3 border-b border-white/[0.08]">
              <h2 className="text-lg font-bold">Saluran Topik</h2>
              <p className="text-[11px] text-zinc-500">Masuk cepat ke ruang diskusi & video sesuai bidang.</p>
            </div>
            <div className="flex-1 overflow-y-auto px-3 py-3 space-y-2">
              {[
                { title: 'Teknik Elektro & Lab', desc: 'PCB, mikrokontroler, kontrol, osiloskop & skripsi', action: () => { onSelectThread('thread_tech_hustle'); setPaneTab('chats'); }, badge: 'Grup' },
                { title: 'Renang & Olahraga', desc: 'Pace, gaya bebas, gym, recovery & konsistensi', action: () => { onSelectThread('thread_sport_club'); setPaneTab('chats'); }, badge: 'Grup' },
                { title: 'Psikologi & Batas Diri', desc: 'Overthinking, dopamin, ego & quarter-life', action: () => { onSelectThread('thread_life_circle'); setPaneTab('chats'); }, badge: 'Grup' },
                { title: 'Meja Pasar & Risiko', desc: 'Saham, kripto, jurnal risiko & disiplin', action: () => { onSelectThread('thread_risk_desk'); setPaneTab('chats'); }, badge: 'Grup' },
                { title: 'Video Teknik Elektro & Renang', desc: 'Tonton video HD & musik di TikToxin', action: () => onSwitchApp('tiktoxin'), badge: 'Video' },
                { title: 'Feed Refleksi Miragram', desc: 'Foto, Reels, dan repost komunitas', action: () => onSwitchApp('miragram'), badge: 'Feed' },
              ].map((ch) => (
                <button
                  key={ch.title}
                  onClick={ch.action}
                  className={`flex w-full items-center justify-between rounded-2xl border p-3.5 text-left transition ${isDark ? 'border-white/10 bg-[#202222] hover:bg-[#2a2d2d]' : 'border-zinc-200 bg-zinc-50 hover:bg-zinc-100'}`}
                >
                  <div className="min-w-0 pr-2">
                    <p className="truncate text-xs font-bold">{ch.title}</p>
                    <p className="mt-0.5 line-clamp-2 text-[11px] text-zinc-400">{ch.desc}</p>
                  </div>
                  <span className="shrink-0 rounded-full bg-[#21c063]/15 px-2.5 py-0.5 text-[10px] font-bold text-[#21c063]">
                    {ch.badge}
                  </span>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="flex flex-1 flex-col overflow-hidden">
            <div className="flex items-center justify-between px-4 pt-4 pb-3">
              <div>
                <h2 className="text-lg font-bold">Status</h2>
                <p className="text-[11px] text-zinc-500">Foto, video & lagu (hilang dari Terbaru setelah dibaca)</p>
              </div>
              <button
                onClick={() => setShowStoryCreator(true)}
                className="anim-btn-press flex h-9 w-9 items-center justify-center rounded-full bg-[#21c063] text-black hover:brightness-110"
                title="Buat status foto/video/lagu"
              >
                <Plus className="h-4 w-4 stroke-[2.5]" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-3 pb-4 space-y-4">
              {/* My Status shortcut */}
              <div className="space-y-1.5">
                <button
                  onClick={() => setShowStoryCreator(true)}
                  className={`flex w-full items-center gap-3 rounded-xl px-2.5 py-2.5 text-left transition ${isDark ? 'hover:bg-[#242626]' : 'hover:bg-zinc-100'}`}
                >
                  <div className="relative">
                    <Avatar initials={state.user_profile.avatar_initials} gradient={state.user_profile.avatar_color} size="sm" className="!h-11 !w-11" />
                    <span className="absolute -right-0.5 -bottom-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-[#21c063] text-[10px] font-bold text-black ring-2 ring-[#161717]">+</span>
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold">Status saya</p>
                    <p className="text-[11px] text-zinc-400">Tambah foto, video, caption & lagu</p>
                  </div>
                </button>
                {stories.filter((s) => s.author_type === 'user').map((s) => (
                  <button
                    key={s.id}
                    onClick={() => setSelectedStoryId(s.id)}
                    className={`flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left transition ${isDark ? 'hover:bg-[#242626]' : 'hover:bg-zinc-100'}`}
                  >
                    <div className="h-10 w-10 shrink-0 overflow-hidden rounded-full ring-2 ring-[#21c063]/60 bg-black">
                      {s.media_type === 'video' && s.media_url ? (
                        <video src={`${s.media_url}#t=0.4`} preload="metadata" muted className="h-full w-full object-cover" />
                      ) : s.media_type === 'image' && s.media_url ? (
                        <img src={s.media_url} alt="" className="h-full w-full object-cover" />
                      ) : (
                        <Avatar initials={state.user_profile.avatar_initials} gradient={s.bg_gradient} size="sm" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold">Statusku · {s.media_type === 'video' ? 'Video' : s.media_type === 'image' ? 'Foto' : 'Teks'}</p>
                      <p className="truncate text-[11px] text-zinc-400">
                        {s.caption || s.text}
                        {(s.likes_count || 0) > 0 ? ` · ❤ ${s.likes_count}` : ''}
                        {(s.reposts_count || 0) > 0 ? ` · ↻ ${s.reposts_count}` : ''}
                      </p>
                    </div>
                  </button>
                ))}
              </div>

              {/* Unread ("Terbaru") */}
              {(() => {
                const unread = stories.filter((s) => s.author_type === 'persona' && !s.seen_by_user);
                const viewed = stories.filter((s) => s.author_type === 'persona' && s.seen_by_user);
                return (
                  <>
                    <div className="space-y-1">
                      <p className="px-2 text-[11px] font-bold uppercase tracking-wider text-[#21c063]">
                        Terbaru ({unread.length})
                      </p>
                      {unread.length === 0 ? (
                        <p className="px-2 py-3 text-xs text-zinc-500">Semua status terbaru sudah kamu lihat.</p>
                      ) : unread.map((s) => (
                        <button
                          key={s.id}
                          onClick={() => setSelectedStoryId(s.id)}
                          className={`flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left transition ${isDark ? 'hover:bg-[#242626]' : 'hover:bg-zinc-100'}`}
                        >
                          <div className="h-11 w-11 shrink-0 overflow-hidden rounded-full p-[2px] ring-2 ring-[#21c063] bg-black">
                            {s.media_type === 'video' && s.media_url ? (
                              <video src={`${s.media_url}#t=0.4`} preload="metadata" muted className="h-full w-full rounded-full object-cover" />
                            ) : s.media_type === 'image' && s.media_url ? (
                              <img src={s.media_url} alt="" className="h-full w-full rounded-full object-cover" />
                            ) : (
                              <Avatar initials={s.persona?.initials || 'DM'} gradient={s.persona?.avatar_gradient} size="sm" className="!h-full !w-full" />
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-bold">{s.persona?.display_name}</p>
                            <p className="truncate text-[11px] text-zinc-400">
                              {s.media_type === 'video' ? 'Video' : s.media_type === 'image' ? 'Foto' : 'Teks'} · {timeAgo(s.created_at)}{s.music_title ? ' · ♪' : ''}
                            </p>
                          </div>
                        </button>
                      ))}
                    </div>

                    {viewed.length > 0 && (
                      <div className="space-y-1 pt-2 border-t border-white/10">
                        <button
                          onClick={() => setShowSeenStories((v) => !v)}
                          className="flex w-full items-center justify-between px-2 py-1 text-[11px] font-bold uppercase tracking-wider text-zinc-500 hover:text-zinc-300"
                        >
                          <span>Sudah dilihat ({viewed.length})</span>
                          <ChevronDown className={`h-3.5 w-3.5 transition-transform ${showSeenStories ? 'rotate-180' : ''}`} />
                        </button>
                        {showSeenStories && viewed.map((s) => (
                          <button
                            key={s.id}
                            onClick={() => setSelectedStoryId(s.id)}
                            className={`flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left opacity-65 transition hover:opacity-100 ${isDark ? 'hover:bg-[#242626]' : 'hover:bg-zinc-100'}`}
                          >
                            <div className="h-10 w-10 shrink-0 overflow-hidden rounded-full ring-2 ring-zinc-500/60 bg-black">
                              {s.media_type === 'video' && s.media_url ? (
                                <video src={`${s.media_url}#t=0.4`} preload="metadata" muted className="h-full w-full object-cover" />
                              ) : s.media_type === 'image' && s.media_url ? (
                                <img src={s.media_url} alt="" className="h-full w-full object-cover" />
                              ) : (
                                <Avatar initials={s.persona?.initials || 'DM'} gradient={s.persona?.avatar_gradient} size="sm" className="!h-full !w-full" />
                              )}
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-xs font-semibold">{s.persona?.display_name}</p>
                              <p className="truncate text-[11px] text-zinc-500">Sudah dibaca · {timeAgo(s.created_at)}</p>
                            </div>
                          </button>
                        ))}
                      </div>
                    )}
                  </>
                );
              })()}
            </div>
          </div>
        )}
      </aside>
      )}

      {/* Main Active Chat Window */}
      {(!isMobile || mobileView === 'room') && (
      <main className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden overflow-x-hidden">
        {selectedThread ? (
          <>
            {/* Chat Header (64px, #161717 dark, Video/Phone/Search/Info like 2026 WA Web) */}
            <header
              className={`flex shrink-0 items-center justify-between border-b px-3 sm:px-5 ${
                isDark ? 'border-white/[0.08] bg-[#161717]' : 'border-zinc-200 bg-white'
              }`}
              style={{
                paddingTop: isMobile ? 'var(--dm-safe-top)' : undefined,
                minHeight: isMobile ? 'calc(60px + var(--dm-safe-top))' : '64px',
              }}
            >
              <div className="flex min-w-0 flex-1 items-center gap-2">
                {isMobile && (
                  <button
                    onClick={() => setMobileView('list')}
                    className="rounded-full p-1.5 text-zinc-300 hover:bg-white/10"
                    aria-label="Kembali ke daftar chat"
                  >
                    <ArrowLeft className="h-5 w-5" />
                  </button>
                )}
                <button
                  onClick={() => {
                    if (selectedThread.kind === 'direct' && selectedThread.persona_id && onOpenPersonaProfile && !showInfo) {
                      setShowInfo(true);
                    } else {
                      setShowInfo((v) => !v);
                    }
                  }}
                  className="flex min-w-0 flex-1 items-center gap-3 text-left"
                >
                <Avatar
                  initials={selectedThread.initials}
                  gradient={selectedThread.avatar_gradient}
                  size="sm"
                  online={Boolean(selectedThread.is_online)}
                  className="!h-[40px] !w-[40px]"
                />
                <div className="min-w-0 leading-tight">
                  <div className="flex items-center gap-2">
                    <p className="truncate text-[15.5px] font-semibold">{selectedThread.title}</p>
                    <StreakBadge count={selectedThread.streak_count} compact />
                  </div>
                  <p className={`truncate text-[12px] ${isDark ? 'text-zinc-400' : 'text-zinc-500'}`}>
                    {selectedThread.typing_persona ? (
                      <span className="inline-flex items-center gap-1.5 font-medium text-[#21c063]">
                        {selectedThread.kind === 'group' ? `${selectedThread.typing_persona.display_name} ` : ''}sedang mengetik
                        <span className="inline-flex items-center gap-0.5 pt-0.5">
                          <span className="typing-dot !h-[4px] !w-[4px]" />
                          <span className="typing-dot !h-[4px] !w-[4px]" />
                          <span className="typing-dot !h-[4px] !w-[4px]" />
                        </span>
                      </span>
                    ) : selectedThread.kind === 'group' ? (
                      selectedThread.member_ids
                        .map((id) => personas.find((p) => p.id === id)?.display_name || id)
                        .join(', ')
                    ) : selectedThread.is_online ? (
                      <span className="text-[#21c063]">online</span>
                    ) : selectedThread.last_seen_at ? (
                      `terakhir dilihat ${formatClock(selectedThread.last_seen_at)}`
                    ) : (
                      'offline'
                    )}
                  </p>
                </div>
              </button>
              </div>
              <div className="flex items-center gap-1">
                <button
                  onClick={() => setRecording(true)}
                  className="inline-flex h-9 items-center gap-1 rounded-full px-3 text-zinc-300 hover:bg-white/[0.08]"
                  title="Mulai pesan suara (Voice Note id-ID)"
                >
                  <Video className="h-[18px] w-[18px]" />
                  <ChevronDown className="h-3.5 w-3.5 opacity-70" />
                </button>
                <button
                  onClick={() => setChatSearchOpen((v) => !v)}
                  className="rounded-full p-2 text-zinc-300 hover:bg-white/[0.08]"
                  title="Search"
                >
                  <Search className="h-[18px] w-[18px]" />
                </button>
                <button
                  onClick={() => setShowInfo((v) => !v)}
                  className="rounded-full p-2 text-zinc-300 hover:bg-white/[0.08]"
                  title="Menu / Info"
                >
                  <MoreVertical className="h-[18px] w-[18px]" />
                </button>
              </div>
            </header>

            {chatSearchOpen && (
              <div className={`flex items-center gap-2 border-b px-4 py-2 ${isDark ? 'border-white/10 bg-[#1d1f1f]' : 'bg-white'}`}>
                <input
                  value={chatSearch}
                  onChange={(e) => setChatSearch(e.target.value)}
                  placeholder="Cari pesan di obrolan ini..."
                  className="flex-1 rounded-full bg-[#242626] px-4 py-1.5 text-xs outline-none"
                />
                {chatSearch.trim() && (
                  <span className="shrink-0 text-[11px] font-semibold text-[#21c063]">
                    {visibleMessages.length} hasil
                  </span>
                )}
                {chatSearch && (
                  <button onClick={() => setChatSearch('')} className="text-zinc-400 hover:text-white">
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            )}

            {/* Pinned Message Banner (WhatsApp 2026!) */}
            {(() => {
              const pinnedMsg = messages.find((m) => m.pinned);
              if (!pinnedMsg) return null;
              return (
                <div className={`flex items-center justify-between gap-3 border-b px-5 py-2 text-xs ${isDark ? 'border-white/10 bg-[#1b2220] text-zinc-200' : 'border-zinc-200 bg-emerald-50 text-zinc-800'}`}>
                  <div className="flex min-w-0 items-center gap-2">
                    <Pin className="h-3.5 w-3.5 shrink-0 text-[#21c063]" />
                    <span className="truncate"><strong>Disematkan:</strong> {pinnedMsg.body}</span>
                  </div>
                  <button
                    onClick={async () => {
                      await api(`/api/messages/${pinnedMsg.id}/pin`, { method: 'POST' });
                      if (selectedThread) await loadMessages(selectedThread.id);
                    }}
                    className="shrink-0 text-[10px] font-semibold text-zinc-400 hover:text-white"
                  >
                    Lepas
                  </button>
                </div>
              );
            })()}

            {/* Chat Wallpaper Messages */}
            <div className={`flex-1 min-h-0 overflow-y-auto scroll-safe px-4 sm:px-6 pt-5 pb-6 space-y-2.5 ${wallpaperCls}`}>
              <div className={`mx-auto mb-1 w-fit rounded-xl px-3 py-1 text-[11px] font-medium shadow ${isDark ? 'bg-[#1d1f1f]/90 text-zinc-300' : 'border border-zinc-200 bg-white/95 text-zinc-700'}`}>
                Today
              </div>
              <div className={`mx-auto mb-4 flex w-fit items-center gap-1.5 rounded-xl px-3 py-1 text-[11px] shadow ${isDark ? 'bg-[#1d1f1f]/90 text-zinc-400' : 'border border-zinc-200 bg-white/95 text-zinc-600'}`}>
                <Lock className="h-3 w-3 shrink-0" />
                Pesan tersimpan secara lokal dan privat di perangkat ini.
              </div>

              {visibleMessages.map((m) => {
                const isUser = m.sender_type === 'user';
                const quoted = findMessage(m.reply_to_id);
                return (
                  <div
                    key={m.id}
                    className={`anim-slide-up group flex items-end gap-1.5 ${isUser ? 'justify-end' : 'justify-start'}`}
                  >
                    {!isUser && selectedThread.kind === 'group' && m.persona && (
                      <button type="button" onClick={() => onOpenPersonaProfile?.(m.persona!.id)}>
                        <Avatar initials={m.persona.initials} gradient={m.persona.avatar_gradient} size="xs" />
                      </button>
                    )}

                    <div className="relative max-w-[82%] sm:max-w-[68%]">
                      <div
                        className={`rounded-2xl px-3.5 py-2 shadow-sm ${
                          isUser
                            ? isDark
                              ? 'bg-[#144d37] text-[#fafafa]'
                              : 'bg-[#d9fdd3] text-[#111b21]'
                            : isDark
                              ? 'bg-[#242626] text-[#fafafa]'
                              : 'bg-white text-[#111b21]'
                        }`}
                      >
                        {!isUser && m.persona && (selectedThread.kind === 'group' || state.spoiler_tags) && (
                          <div className="mb-1 flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => onOpenPersonaProfile?.(m.persona!.id)}
                              className="text-[11px] font-bold hover:underline"
                              style={{ color: m.persona.accent_color }}
                            >
                              {m.persona.display_name}
                            </button>
                            <PersonaTag persona={m.persona} psychTag={m.psych_tag} showSpoiler={state.spoiler_tags} />
                          </div>
                        )}

                        {quoted && (
                          <div className="mb-1.5 rounded-xl border-l-4 border-[#21c063] bg-black/25 px-2.5 py-1.5 text-[11px] text-zinc-300">
                            <p className="font-semibold text-[#21c063]">
                              {quoted.sender_type === 'user' ? 'Kamu' : quoted.persona?.display_name || 'Agen'}
                            </p>
                            <p className="line-clamp-2">{quoted.body}</p>
                          </div>
                        )}

                        {m.ref_post && (
                          <button
                            type="button"
                            onClick={() => onOpenInternalPost?.(m.ref_post!.id, (m.ref_post!.app as 'tiktoxin' | 'miragram') || 'tiktoxin', false)}
                            className="mb-1.5 w-full rounded-xl border border-white/15 bg-black/30 p-2.5 text-left text-xs transition hover:bg-black/45"
                          >
                            <p className="text-[10px] font-bold uppercase tracking-wider text-cyan-400">
                              Buka di {m.ref_post.app === 'miragram' ? 'Miragram' : 'TikToxin'} →
                            </p>
                            <p className="mt-0.5 line-clamp-2 font-medium">{m.ref_post.title || m.ref_post.caption}</p>
                          </button>
                        )}

                        {m.media_type === 'sticker' ? (
                          <div className="space-y-1">
                            {!isUser && m.persona && selectedThread.kind === 'group' && (
                              <span className="block text-[11px] font-bold" style={{ color: m.persona.accent_color }}>
                                {m.persona.display_name}
                              </span>
                            )}
                            <StickerBubble code={m.body} />
                          </div>
                        ) : m.media_type === 'audio' ? (
                          <VoiceNoteBubble url={m.media_url} transcript={m.body} />
                        ) : (
                          <>
                            {m.media_url && m.media_type === 'image' && (
                              <img src={m.media_url} alt="" className="mb-1.5 max-h-[320px] max-w-full w-auto rounded-xl object-contain bg-black/20" />
                            )}
                            {m.media_url && m.media_type === 'video' && (
                              <video src={m.media_url} controls className="mb-1.5 max-h-[320px] max-w-full w-auto rounded-xl bg-black" />
                            )}
                            {m.media_url && m.media_type === 'document' && (
                              <DocumentAttachmentCard title={m.body} url={m.media_url} />
                            )}

                            <div className="text-[13.5px] leading-relaxed">
                              <RichMessageBody
                                text={m.body}
                                postsIndex={allPostsIndex}
                                onOpenInternalPost={onOpenInternalPost}
                              />
                            </div>
                          </>
                        )}

                        <div className="mt-1 flex items-center justify-end gap-1 text-[10px] opacity-65">
                          {m.edited ? <span className="italic mr-0.5">(diedit)</span> : null}
                          <span>{formatClock(m.created_at)}</span>
                          {isUser &&
                            (m.tick_status === 'sent' ? (
                              <Check className="h-3.5 w-3.5" />
                            ) : (
                              <CheckCheck className={`h-3.5 w-3.5 ${m.tick_status === 'read' ? 'text-[#53bdeb]' : ''}`} />
                            ))}
                        </div>
                      </div>

                      {/* Reactions chip */}
                      {m.reactions.length > 0 && (
                        <div className={`mt-0.5 flex gap-0.5 ${isUser ? 'justify-end' : 'justify-start'}`}>
                          <span className="rounded-full bg-[#242626] px-1.5 py-0.5 text-xs shadow ring-1 ring-white/10">
                            {m.reactions.join(' ')}
                          </span>
                        </div>
                      )}

                      {/* Hover actions: floating cleanly above bubble so it never clips off screen edges */}
                      <div
                        className={`pointer-events-none absolute -top-9 z-20 flex max-w-[calc(100vw-2.5rem)] items-center gap-0.5 rounded-full border border-white/12 bg-[#161717]/95 px-1.5 py-0.5 opacity-0 shadow-xl backdrop-blur transition group-hover:pointer-events-auto group-hover:opacity-100 ${
                          isUser ? 'right-0' : 'left-0'
                        }`}
                      >
                        <button
                          onClick={() => setReplyTo(m)}
                          className="rounded-full bg-black/70 p-1.5 text-zinc-300 hover:text-white"
                          title="Balas"
                        >
                          <Reply className="h-3 w-3" />
                        </button>
                        <button
                          onClick={() => setReactMsgId(reactMsgId === m.id ? null : m.id)}
                          className="rounded-full bg-black/70 p-1.5 text-zinc-300 hover:text-white"
                          title="Reaksi"
                        >
                          <Smile className="h-3 w-3" />
                        </button>
                        <button
                          onClick={async () => {
                            await copyTextSafe(m.body);
                            onNotify?.('Teks disalin.');
                          }}
                          className="rounded-full bg-black/70 p-1.5 text-zinc-300 hover:text-white"
                          title="Salin"
                        >
                          <Copy className="h-3 w-3" />
                        </button>
                        {isUser && m.media_type === 'text' && (
                          <button
                            onClick={() => { setEditingMsg(m); setEditDraft(m.body); }}
                            className="rounded-full bg-black/70 p-1.5 text-zinc-300 hover:text-[#25f4ee]"
                            title="Edit pesan"
                          >
                            <Pencil className="h-3 w-3" />
                          </button>
                        )}
                        {isUser && (
                          <button
                            onClick={() => deleteMessage(m.id)}
                            className="rounded-full bg-black/70 p-1.5 text-zinc-300 hover:text-rose-400"
                            title="Hapus pesan"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        )}
                        <button
                          onClick={async () => {
                            await api(`/api/messages/${m.id}/star`, { method: 'POST' });
                            if (selectedThread) await loadMessages(selectedThread.id);
                          }}
                          className={`rounded-full bg-black/70 p-1.5 hover:text-amber-300 ${m.starred ? 'text-amber-400' : 'text-zinc-300'}`}
                          title={m.starred ? 'Hapus bintang' : 'Bintangi pesan'}
                        >
                          <Star className={`h-3 w-3 ${m.starred ? 'fill-amber-400' : ''}`} />
                        </button>
                        <button
                          onClick={async () => {
                            await api(`/api/messages/${m.id}/pin`, { method: 'POST' });
                            if (selectedThread) await loadMessages(selectedThread.id);
                          }}
                          className={`rounded-full bg-black/70 p-1.5 hover:text-[#21c063] ${m.pinned ? 'text-[#21c063]' : 'text-zinc-300'}`}
                          title={m.pinned ? 'Lepas sematan' : 'Sematkan pesan'}
                        >
                          <Pin className="h-3 w-3" />
                        </button>
                        <button
                          onClick={() => setForwardMsg(m)}
                          className="rounded-full bg-black/70 p-1.5 text-zinc-300 hover:text-[#21c063]"
                          title="Teruskan / Repost ke Status"
                        >
                          <Forward className="h-3 w-3" />
                        </button>
                      </div>

                      {reactMsgId === m.id && (
                        <div
                          className={`absolute -top-9 z-20 flex gap-1 rounded-full border border-white/15 bg-[#242626] px-2 py-1 shadow-xl ${
                            isUser ? 'right-0' : 'left-0'
                          }`}
                        >
                          {REACTION_PICKS.map((em) => (
                            <button
                              key={em}
                              onClick={() => toggleReaction(m.id, em)}
                              className="text-sm transition hover:scale-125"
                            >
                              {em}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}

              {/* Live animated typing indicator bubble (real WhatsApp style!) */}
              {selectedThread.typing_persona && (
                <div className="anim-slide-up flex items-end gap-1.5 justify-start pt-1">
                  {selectedThread.kind === 'group' && (
                    <Avatar
                      initials={selectedThread.typing_persona.initials}
                      gradient={selectedThread.typing_persona.avatar_gradient}
                      size="xs"
                    />
                  )}
                  <div
                    className={`rounded-2xl px-4 py-3 shadow-sm ${
                      isDark ? 'bg-[#242626] text-zinc-300' : 'bg-white text-zinc-600'
                    }`}
                  >
                    {selectedThread.kind === 'group' && (
                      <p className="mb-1 text-[10.5px] font-bold" style={{ color: selectedThread.typing_persona.accent_color }}>
                        {selectedThread.typing_persona.display_name}
                      </p>
                    )}
                    <span className="inline-flex items-center gap-1">
                      <span className="typing-dot" />
                      <span className="typing-dot" />
                      <span className="typing-dot" />
                    </span>
                  </div>
                </div>
              )}

              {/* Scheduled countdown only visible when spoiler_tags (developer/debug view) is enabled */}
              {state.spoiler_tags && scheduled.length > 0 && (
                <div className="flex items-center gap-2 pt-2">
                  <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/25 bg-[#202c33]/90 px-3 py-1.5 text-xs text-emerald-300">
                    <Clock className="h-3.5 w-3.5 animate-pulse" />
                    {scheduled[0].persona?.display_name || 'Seseorang'} akan membalas dalam {countdownLabel(scheduled[0].deliver_at)}
                    {scheduled.length > 1 ? ` (+${scheduled.length - 1} pesan)` : ''}
                  </div>
                </div>
              )}

              <div ref={bottomRef} />
            </div>

            {/* Reply bar */}
            {replyTo && (
              <div className={`flex items-center justify-between border-t border-l-4 border-l-[#21c063] px-4 py-2 text-xs ${isDark ? 'border-white/10 bg-[#1d1f1f]' : 'bg-zinc-100'}`}>
                <div className="min-w-0">
                  <p className="font-semibold text-[#21c063]">
                    Membalas {replyTo.sender_type === 'user' ? 'diri sendiri' : replyTo.persona?.display_name}
                  </p>
                  <p className="truncate text-zinc-400">{replyTo.body}</p>
                </div>
                <button onClick={() => setReplyTo(null)} className="text-zinc-400 hover:text-white">
                  <X className="h-4 w-4" />
                </button>
              </div>
            )}

            {/* WhatsApp Web 2026 Emoji + Animated Sticker popover */}
            {showEmoji && (
              <div className="relative px-4">
                <div className="absolute bottom-1 left-4 z-40">
                  <MediaPicker
                    platform="chatarsis"
                    onEmoji={(em) => setDraft((d) => d + em)}
                    onSticker={sendSticker}
                  />
                </div>
              </div>
            )}

            {/* Inline edit bar for own message */}
            {editingMsg && (
              <form onSubmit={saveEditMessage} className={`flex items-center gap-2 border-t border-l-4 border-l-[#25f4ee] px-4 py-2 text-xs ${isDark ? 'border-white/10 bg-[#1d1f1f]' : 'bg-zinc-100'}`}>
                <input
                  autoFocus
                  value={editDraft}
                  onChange={(e) => setEditDraft(e.target.value)}
                  className="flex-1 rounded-full bg-black/40 px-3 py-1.5 text-xs outline-none text-white"
                  placeholder="Edit pesan..."
                />
                <button type="submit" className="rounded-full bg-[#25f4ee] px-3 py-1 font-bold text-black">Simpan</button>
                <button type="button" onClick={() => setEditingMsg(null)} className="text-zinc-400 hover:text-white"><X className="h-4 w-4" /></button>
              </form>
            )}

            {/* 2026 Floating Pill Composer with real Voice Note recording + id-ID live transcript */}
            <form
              onSubmit={sendMessage}
              className={`shrink-0 px-3 sm:px-4 pt-2 pb-safe ${wallpaperCls}`}
            >
              {recording ? (
                <VoiceRecorderBar
                  accent="emerald"
                  onCancel={() => setRecording(false)}
                  onSend={sendVoice}
                />
              ) : (
                <div
                  className={`flex h-[52px] items-center gap-2 rounded-full px-2.5 shadow-lg ${
                    isDark ? 'bg-[#242626] text-white' : 'bg-white text-zinc-900'
                  }`}
                >
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/*,video/*,audio/*"
                    className="hidden"
                    onChange={(e) => sendMedia(e.target.files?.[0])}
                  />
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    className="flex h-9 w-9 items-center justify-center rounded-full text-zinc-300 hover:bg-white/[0.08]"
                    title="Attach photo or video"
                  >
                    <Plus className="h-5 w-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowEmoji((v) => !v)}
                    className="flex h-9 w-9 items-center justify-center rounded-full text-zinc-300 hover:bg-white/[0.08]"
                    title="Emoji"
                  >
                    <Smile className="h-5 w-5" />
                  </button>
                  <input
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    placeholder="Type a message"
                    className="flex-1 bg-transparent px-1 text-[14.5px] outline-none placeholder-zinc-400"
                  />
                  {draft.trim() ? (
                    <button
                      type="submit"
                      className="flex h-10 w-10 items-center justify-center rounded-full bg-[#21c063] text-black transition hover:brightness-110"
                      title="Send"
                    >
                      <Send className="h-4 w-4" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setRecording(true)}
                      className="flex h-10 w-10 items-center justify-center rounded-full text-zinc-300 hover:bg-[#21c063]/20 hover:text-[#21c063]"
                      title="Rekam pesan suara (transkrip otomatis id-ID)"
                    >
                      <Mic className="h-5 w-5" />
                    </button>
                  )}
                </div>
              )}
            </form>
          </>
        ) : null}
      </main>
      )}

      {/* Right Contact / Group Info Drawer */}
      {showInfo && selectedThread && (
        <aside className={`anim-slide-right ${isMobile ? 'fixed inset-0 z-50 w-full' : 'fixed inset-y-0 right-0 z-40 w-[300px] xl:static xl:z-auto xl:w-[320px] shrink-0 border-l shadow-2xl xl:shadow-none'} flex min-h-0 flex-col overflow-y-auto scroll-safe ${isDark ? 'border-white/10 bg-[#161717]' : 'border-zinc-200 bg-white'}`}>
          <div className="flex items-center gap-3 border-b border-white/10 px-4 py-4">
            <button onClick={() => setShowInfo(false)} className="text-zinc-400 hover:text-white">
              <X className="h-5 w-5" />
            </button>
            <h3 className="text-sm font-semibold">Info {selectedThread.kind === 'group' ? 'Grup' : 'Kontak'}</h3>
          </div>
          <div className="flex flex-col items-center p-6 text-center border-b border-white/10">
            <Avatar initials={selectedThread.initials} gradient={selectedThread.avatar_gradient} size="xl" />
            <p className="mt-3 text-base font-bold">{selectedThread.title}</p>
            <p className="mt-1 text-xs text-zinc-400">{selectedThread.description}</p>
            {selectedThread.kind === 'direct' && selectedThread.persona_id && onOpenPersonaProfile && (
              <button
                onClick={() => { setShowInfo(false); onOpenPersonaProfile(selectedThread.persona_id!); }}
                className="mt-2.5 rounded-full bg-[#21c063]/20 border border-[#21c063]/40 px-3.5 py-1 text-[11px] font-bold text-[#21c063] hover:bg-[#21c063]/30"
              >
                Lihat Profil Lengkap
              </button>
            )}
            <div className="mt-3 flex flex-wrap justify-center gap-2">
              <button
                onClick={async () => {
                  await api(`/api/chats/${selectedThread.id}/pin`, { method: 'POST' });
                  onRefreshChats();
                }}
                className="inline-flex items-center gap-1 rounded-full border border-white/15 px-3 py-1.5 text-[11px] font-semibold hover:bg-white/[0.08]"
              >
                <Pin className="h-3 w-3" />
                {selectedThread.pinned ? 'Lepas Pin' : 'Pin'}
              </button>
              <button
                onClick={async () => {
                  await api(`/api/chats/${selectedThread.id}/mute`, { method: 'POST' });
                  onRefreshChats();
                }}
                className="inline-flex items-center gap-1 rounded-full border border-white/15 px-3 py-1.5 text-[11px] font-semibold hover:bg-white/[0.08]"
              >
                <BellOff className="h-3 w-3" />
                {selectedThread.muted ? 'Bunyikan' : 'Bisukan'}
              </button>
              <button
                onClick={() => toggleArchive(selectedThread.id)}
                className="inline-flex items-center gap-1 rounded-full border border-white/15 px-3 py-1.5 text-[11px] font-semibold hover:bg-white/[0.08]"
              >
                <Archive className="h-3 w-3" />
                {selectedThread.archived ? 'Batal Arsip' : 'Arsipkan'}
              </button>
            </div>
            {/* Chat Themes */}
            <div className="mt-4 w-full space-y-2 border-t border-white/10 pt-3">
              <p className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                <Palette className="h-3 w-3" /> Tema Ruang Obrolan
              </p>
              <div className="flex flex-wrap justify-center gap-1.5">
                {CHAT_THEMES.map((th) => (
                  <button
                    key={th.id}
                    onClick={() => pickChatTheme(th.id)}
                    className={`rounded-full border px-2.5 py-1 text-[10.5px] font-semibold ${
                      chatTheme === th.id
                        ? 'border-[#21c063] bg-[#21c063]/20 text-[#21c063]'
                        : 'border-white/12 text-zinc-400 hover:text-white'
                    }`}
                  >
                    {th.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
          {(() => {
            const mediaItems = messages.filter((m) => m.media_url && (m.media_type === 'image' || m.media_type === 'video'));
            if (mediaItems.length === 0) return null;
            return (
              <div className="p-4 space-y-2 border-b border-white/10">
                <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                  Media Bersama ({mediaItems.length})
                </p>
                <div className="grid grid-cols-3 gap-1.5">
                  {mediaItems.slice(0, 9).map((m) => (
                    <div key={m.id} className="aspect-square overflow-hidden rounded-lg bg-black">
                      {m.media_type === 'video' ? (
                        <video src={`${m.media_url}#t=0.4`} preload="metadata" muted className="h-full w-full object-cover" />
                      ) : (
                        <img src={m.media_url!} alt="" className="h-full w-full object-cover" />
                      )}
                    </div>
                  ))}
                </div>
              </div>
            );
          })()}
          {selectedThread.persona && (
            <div className="p-4 space-y-2 border-b border-white/10 text-xs">
              <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                {state.spoiler_tags ? 'Karakter Psikologis' : 'Bio'}
              </p>
              <p className="text-zinc-300 leading-relaxed">
                {state.spoiler_tags ? selectedThread.persona.voice_guide : selectedThread.persona.bio}
              </p>
            </div>
          )}
          {selectedThread.kind === 'group' && (
            <div className="p-4 space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                Anggota ({selectedThread.member_ids.length})
              </p>
              {selectedThread.member_ids.map((id) => {
                const p = personas.find((x) => x.id === id);
                if (!p) return null;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => { if (onOpenPersonaProfile) { setShowInfo(false); onOpenPersonaProfile(p.id); } }}
                    className="flex w-full items-center gap-2.5 rounded-xl px-1.5 py-1 text-left hover:bg-white/[0.06]"
                  >
                    <Avatar initials={p.initials} gradient={p.avatar_gradient} size="xs" />
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold">{p.display_name}</p>
                      <p className="truncate text-[10px] text-zinc-500">{state.spoiler_tags ? p.archetype : p.bio}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </aside>
      )}

      {/* New Group Modal */}
      {showNewGroup && (
        <div
          onClick={() => setShowNewGroup(false)}
          className="anim-fade-in fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={createGroup}
            className={`anim-scale-in w-full max-w-md rounded-2xl border p-5 space-y-4 ${isDark ? 'border-white/12 bg-[#1d1f1f] text-white' : 'border-zinc-200 bg-white text-zinc-900'}`}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold">Buat Grup Obrolan Baru</h3>
              <button type="button" onClick={() => setShowNewGroup(false)}>
                <X className="h-4 w-4 text-zinc-400" />
              </button>
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-zinc-400">Nama grup</label>
              <input
                value={groupTitle}
                onChange={(e) => setGroupTitle(e.target.value)}
                placeholder="mis. Obrolan Kerja, Relasi & Tidur"
                className={`w-full rounded-xl border px-3 py-2 text-xs outline-none ${isDark ? 'border-white/12 bg-[#161717] text-white' : 'border-zinc-300 bg-zinc-50 text-zinc-900'}`}
              />
            </div>
            <div className="space-y-1.5 max-h-56 overflow-y-auto">
              {personas.map((p) => {
                const checked = groupMembers.includes(p.id);
                return (
                  <label key={p.id} className={`flex cursor-pointer items-center gap-2.5 rounded-xl p-2 text-xs ${isDark ? 'hover:bg-white/5' : 'hover:bg-zinc-100'}`}>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setGroupMembers((prev) =>
                          checked ? prev.filter((x) => x !== p.id) : [...prev, p.id]
                        )
                      }
                      className="accent-[#21c063]"
                    />
                    <span className="font-semibold">{p.display_name}</span>
                    <span className="truncate text-zinc-400">
                      {state.spoiler_tags ? `(${p.short_label})` : `— ${p.bio}`}
                    </span>
                  </label>
                );
              })}
            </div>
            <button
              type="submit"
              className="anim-btn-press w-full rounded-xl bg-[#21c063] py-2 text-xs font-bold text-black hover:brightness-110"
            >
              Buat Grup
            </button>
          </form>
        </div>
      )}

      {/* Unified Photo / Video / Music Story Viewer with Like, Repost & Swipe-Up Reply */}
      {selectedStoryId && (
        <StoryViewerModal
          stories={stories}
          initialStoryId={selectedStoryId}
          userProfile={state.user_profile}
          onClose={() => setSelectedStoryId(null)}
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
              setSelectedStoryId(null);
              onOpenRepost({ type: 'story', id: sid, app: 'chatarsis', preview: st?.caption || st?.text || '' });
            } else {
              const res = await api<{ reposted: boolean }>(`/api/stories/${sid}/repost`, { method: 'POST' }).catch(() => ({ reposted: false }));
              onRefreshStories();
              onNotify?.(res.reposted ? 'Direpost ke Status saya.' : 'Repost status dibatalkan.');
            }
          }}
          onDelete={async (sid) => {
            await api(`/api/stories/${sid}`, { method: 'DELETE' });
            onRefreshStories();
            onNotify?.('Status dihapus.');
          }}
          onReply={async (sid, body) => {
            const res = await api<{ thread_id: string }>(`/api/stories/${sid}/reply`, {
              method: 'POST',
              body: JSON.stringify({ body }),
            });
            setSelectedStoryId(null);
            setPaneTab('chats');
            if (res.thread_id) onSelectThread(res.thread_id);
            onRefreshChats();
            onNotify?.('Komentar status terkirim.');
          }}
        />
      )}

      <StoryCreatorModal
        open={showStoryCreator}
        title="Buat Status WhatsApp (Foto / Video / Lagu)"
        isDark={isDark}
        onClose={() => setShowStoryCreator(false)}
        onCreated={onRefreshStories}
      />

      {/* Forward / Repost Message Modal */}
      {forwardMsg && (
        <div
          onClick={() => setForwardMsg(null)}
          className="anim-fade-in fixed inset-0 z-[75] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`anim-scale-in w-full max-w-sm overflow-hidden rounded-2xl border p-4 space-y-3 shadow-2xl ${
              isDark ? 'border-white/12 bg-[#1d1f1f] text-white' : 'border-zinc-200 bg-white text-zinc-900'
            }`}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold">Teruskan / Repost Pesan</h3>
              <button onClick={() => setForwardMsg(null)}><X className="h-4 w-4 text-zinc-400" /></button>
            </div>
            <p className={`line-clamp-2 rounded-xl px-3 py-2 text-xs ${isDark ? 'bg-black/40 text-zinc-300' : 'bg-zinc-100 text-zinc-700'}`}>
              {forwardMsg.body}
            </p>
            <button
              onClick={() => forwardMessage(forwardMsg.id, { to_status: true })}
              className="anim-btn-press flex w-full items-center justify-center gap-2 rounded-xl bg-[#21c063] py-2.5 text-xs font-bold text-black hover:brightness-110"
            >
              <Repeat2 className="h-3.5 w-3.5" /> Repost ke Status WhatsApp Saya
            </button>
            <div className="max-h-52 space-y-1 overflow-y-auto pt-1">
              {threads.filter((t) => t.id !== selectedThread?.id).map((t) => (
                <button
                  key={t.id}
                  onClick={() => forwardMessage(forwardMsg.id, { target_thread_id: t.id })}
                  className={`flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs ${
                    isDark ? 'hover:bg-white/[0.06]' : 'hover:bg-zinc-100'
                  }`}
                >
                  <Avatar initials={t.initials} gradient={t.avatar_gradient} size="xs" />
                  <span className="truncate font-semibold">{t.title}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Mobile WhatsApp FAB + Bottom 4-Tab Bar */}
      {isMobile && mobileView === 'list' && (
        <>
          <button
            onClick={() => setShowNewGroup(true)}
            className="fixed right-5 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-30 flex h-13 w-13 items-center justify-center rounded-2xl bg-[#21c063] text-black shadow-xl active:scale-95"
            aria-label="Chat atau grup baru"
          >
            <Plus className="h-6 w-6 stroke-[2.5]" />
          </button>
          <nav className={`fixed bottom-0 left-0 right-0 z-40 flex items-center justify-around border-t pt-2 pb-safe ${isDark ? 'border-white/10 bg-[#161717] text-zinc-400' : 'border-zinc-200 bg-white text-zinc-500'}`}>
            {[
              { id: 'chats', label: 'Chats', icon: MessageSquare },
              { id: 'status', label: 'Updates', icon: CircleDashed },
              { id: 'channels', label: 'Channels', icon: Radio },
              { id: 'calls', label: 'Calls', icon: Phone },
            ].map((it) => {
              const Icon = it.icon;
              const active = paneTab === it.id;
              return (
                <button
                  key={it.id}
                  onClick={() => setPaneTab(it.id as any)}
                  className={`flex flex-col items-center gap-0.5 px-3 py-0.5 text-[10.5px] font-semibold ${active ? 'text-[#21c063]' : ''}`}
                >
                  <Icon className="h-5 w-5" />
                  <span>{it.label}</span>
                </button>
              );
            })}
          </nav>
        </>
      )}
    </div>
  );
};
