import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  MessageSquare, CircleDashed, Users, Search, Paperclip, Smile, Send, Check, CheckCheck,
  Pin, MoreVertical, Info, X, Plus, Reply, Film, Camera, Cpu, Sun, Moon, Sparkles, Clock,
} from 'lucide-react';
import { api, countdownLabel, formatClock, timeAgo, uploadMediaFile } from '../../lib/api';
import type { AppKey, AppStateOverview, ChatMessage, ChatThread, Persona, Story } from '../../lib/types';
import { Avatar, PersonaTag } from '../../components/Avatar';

interface ChatarsisAppProps {
  threads: ChatThread[];
  stories: Story[];
  personas: Persona[];
  state: AppStateOverview;
  activeThreadId: string | null;
  onSelectThread: (id: string) => void;
  onRefreshChats: () => void;
  onRefreshStories: () => void;
  onSwitchApp: (app: AppKey) => void;
  onOpenCommand: (tab?: 'mcp' | 'telemetry' | 'personas' | 'settings') => void;
  onToggleTheme: () => void;
}

const QUICK_EMOJIS = ['😅', '🙏', '🔥', '💀', '🪞', '😔', '❤️', '👍', '🤝', '😮‍💨', '📉', '📈'];
const REACTION_PICKS = ['🙏', '🪞', '❤️', '😂', '👍'];

export const ChatarsisApp: React.FC<ChatarsisAppProps> = ({
  threads,
  stories,
  personas,
  state,
  activeThreadId,
  onSelectThread,
  onRefreshChats,
  onRefreshStories,
  onSwitchApp,
  onOpenCommand,
  onToggleTheme,
}) => {
  const isDark = state.theme === 'dark';
  const [paneTab, setPaneTab] = useState<'chats' | 'status'>('chats');
  const [filter, setFilter] = useState<'all' | 'unread' | 'group' | 'direct'>('all');
  const [search, setSearch] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [scheduled, setScheduled] = useState<{ id: string; persona: Persona | null; deliver_at: number }[]>([]);
  const [pendingMcp, setPendingMcp] = useState(0);
  const [draft, setDraft] = useState('');
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [showInfo, setShowInfo] = useState(false);
  const [showEmoji, setShowEmoji] = useState(false);
  const [chatSearchOpen, setChatSearchOpen] = useState(false);
  const [chatSearch, setChatSearch] = useState('');
  const [showNewGroup, setShowNewGroup] = useState(false);
  const [groupTitle, setGroupTitle] = useState('');
  const [groupMembers, setGroupMembers] = useState<string[]>(['stoic', 'skeptic', 'realist']);
  const [statusDraft, setStatusDraft] = useState('');
  const [selectedStory, setSelectedStory] = useState<Story | null>(null);
  const [reactMsgId, setReactMsgId] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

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
    if (selectedThread?.id) {
      loadMessages(selectedThread.id).catch(() => {});
    }
  }, [selectedThread?.id, threads]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, selectedThread?.id]);

  const filteredThreads = useMemo(() => {
    let list = [...threads];
    if (filter === 'unread') list = list.filter((t) => t.unread_count > 0);
    if (filter === 'group') list = list.filter((t) => t.kind === 'group');
    if (filter === 'direct') list = list.filter((t) => t.kind === 'direct');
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

  async function postStatus(e: React.FormEvent) {
    e.preventDefault();
    if (!statusDraft.trim()) return;
    await api('/api/stories', {
      method: 'POST',
      body: JSON.stringify({ text: statusDraft.trim(), bg_gradient: 'from-emerald-950 via-teal-950 to-black' }),
    });
    setStatusDraft('');
    onRefreshStories();
  }

  const findMessage = (id: string | null) => (id ? messages.find((m) => m.id === id) : null);

  return (
    <div className={`flex h-screen w-screen overflow-hidden ${isDark ? 'bg-[#111b21] text-[#e9edef]' : 'bg-[#f0f2f5] text-[#111b21]'}`}>
      {/* WhatsApp Web Left Mini Icon Rail */}
      <nav
        className={`flex w-[60px] shrink-0 flex-col items-center justify-between border-r py-3 ${
          isDark ? 'border-white/10 bg-[#202c33]' : 'border-zinc-200 bg-[#f0f2f5]'
        }`}
      >
        <div className="flex flex-col items-center gap-2">
          <button
            onClick={() => setPaneTab('chats')}
            title="Obrolan"
            className={`relative flex h-10 w-10 items-center justify-center rounded-full transition ${
              paneTab === 'chats' ? (isDark ? 'bg-white/12 text-[#00a884]' : 'bg-emerald-100 text-emerald-700') : 'text-zinc-400 hover:bg-white/5'
            }`}
          >
            <MessageSquare className="h-5 w-5" />
            {state.counts.unread_chats > 0 && (
              <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#00a884] px-1 text-[9px] font-bold text-[#111b21]">
                {state.counts.unread_chats}
              </span>
            )}
          </button>
          <button
            onClick={() => setPaneTab('status')}
            title="Status"
            className={`flex h-10 w-10 items-center justify-center rounded-full transition ${
              paneTab === 'status' ? (isDark ? 'bg-white/12 text-[#00a884]' : 'bg-emerald-100 text-emerald-700') : 'text-zinc-400 hover:bg-white/5'
            }`}
          >
            <CircleDashed className="h-5 w-5" />
          </button>
          <button
            onClick={() => setShowNewGroup(true)}
            title="Buat Grup Refleksi"
            className="flex h-10 w-10 items-center justify-center rounded-full text-zinc-400 hover:bg-white/5 hover:text-white"
          >
            <Users className="h-5 w-5" />
          </button>
          <button
            onClick={() => onOpenCommand('mcp')}
            title="MCP & Cermin Ego"
            className="relative flex h-10 w-10 items-center justify-center rounded-full text-cyan-400 hover:bg-white/5"
          >
            <Cpu className="h-5 w-5" />
            {state.counts.pending_mcp > 0 && (
              <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-cyan-400 px-1 text-[9px] font-bold text-black">
                {state.counts.pending_mcp}
              </span>
            )}
          </button>
        </div>

        <div className="flex flex-col items-center gap-2">
          <button
            onClick={() => onSwitchApp('tiktoxin')}
            title="Buka TikToxin"
            className="flex h-9 w-9 items-center justify-center rounded-xl bg-rose-500/15 text-[#fe2c55] hover:bg-rose-500/25"
          >
            <Film className="h-4 w-4" />
          </button>
          <button
            onClick={() => onSwitchApp('miragram')}
            title="Buka Miragram"
            className="flex h-9 w-9 items-center justify-center rounded-xl bg-fuchsia-500/15 text-fuchsia-400 hover:bg-fuchsia-500/25"
          >
            <Camera className="h-4 w-4" />
          </button>
          <button
            onClick={onToggleTheme}
            title="Ganti tema"
            className="flex h-9 w-9 items-center justify-center rounded-full text-zinc-400 hover:bg-white/5"
          >
            {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
          <Avatar initials={state.user_profile.avatar_initials} gradient={state.user_profile.avatar_color} size="xs" />
        </div>
      </nav>

      {/* Chat List / Status Pane */}
      <aside
        className={`flex w-[356px] shrink-0 flex-col border-r ${
          isDark ? 'border-white/10 bg-[#111b21]' : 'border-zinc-200 bg-white'
        }`}
      >
        {paneTab === 'chats' ? (
          <>
            {/* Header */}
            <div className="flex items-center justify-between px-4 pt-3.5 pb-2">
              <div>
                <h1 className="text-[20px] font-bold tracking-tight text-[#00a884]">Chatarsis</h1>
                <p className="text-[10px] text-zinc-500">Ruang obrolan reflektif & katarsis</p>
              </div>
              <div className="flex items-center gap-1">
                <button
                  onClick={() => setShowNewGroup(true)}
                  className="rounded-full p-2 text-zinc-400 hover:bg-white/10 hover:text-white"
                  title="Grup Baru"
                >
                  <Plus className="h-5 w-5" />
                </button>
                <button
                  onClick={() => onOpenCommand('personas')}
                  className="rounded-full p-2 text-zinc-400 hover:bg-white/10 hover:text-white"
                  title="Daftar Spesialis"
                >
                  <MoreVertical className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Search */}
            <div className="px-3 pb-2">
              <div className={`flex items-center gap-2 rounded-lg px-3 py-1.5 ${isDark ? 'bg-[#202c33]' : 'bg-[#f0f2f5]'}`}>
                <Search className="h-4 w-4 text-zinc-400" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cari obrolan atau pikiran..."
                  className="w-full bg-transparent text-xs outline-none placeholder-zinc-500"
                />
              </div>
            </div>

            {/* Filter Chips */}
            <div className="flex gap-1.5 overflow-x-auto px-3 pb-2.5 no-scrollbar">
              {[
                { id: 'all', label: 'Semua' },
                { id: 'unread', label: 'Belum dibaca' },
                { id: 'group', label: 'Grup' },
                { id: 'direct', label: 'Spesialis' },
              ].map((f) => (
                <button
                  key={f.id}
                  onClick={() => setFilter(f.id as any)}
                  className={`shrink-0 rounded-full px-3 py-1 text-xs font-medium transition ${
                    filter === f.id
                      ? 'bg-[#00a884]/20 text-[#00a884]'
                      : isDark
                        ? 'bg-[#202c33] text-zinc-400 hover:text-white'
                        : 'bg-[#f0f2f5] text-zinc-600'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            {/* Thread List */}
            <div className="flex-1 overflow-y-auto">
              {filteredThreads.map((t) => {
                const active = selectedThread?.id === t.id;
                return (
                  <button
                    key={t.id}
                    onClick={() => onSelectThread(t.id)}
                    className={`flex w-full items-center gap-3 border-b px-3.5 py-3 text-left transition ${
                      isDark ? 'border-white/[0.04]' : 'border-zinc-100'
                    } ${
                      active
                        ? isDark
                          ? 'bg-[#2a3942]'
                          : 'bg-[#f0f2f5]'
                        : isDark
                          ? 'hover:bg-[#202c33]/70'
                          : 'hover:bg-zinc-50'
                    }`}
                  >
                    <Avatar
                      initials={t.initials}
                      gradient={t.avatar_gradient}
                      size="md"
                      verified={Boolean(t.persona?.verified)}
                      online={t.persona_id === 'antigravity'}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate text-[14px] font-semibold">{t.title}</p>
                        <span className={`shrink-0 text-[11px] ${t.unread_count > 0 ? 'text-[#00a884] font-semibold' : 'text-zinc-500'}`}>
                          {t.last_message ? formatClock(t.last_message.created_at) : ''}
                        </span>
                      </div>
                      <div className="mt-0.5 flex items-center justify-between gap-2">
                        <p className="truncate text-xs text-zinc-400">
                          {t.typing_persona ? (
                            <span className="font-medium text-[#00a884]">
                              {t.typing_persona.display_name} sedang mengetik...
                            </span>
                          ) : t.last_message ? (
                            <>
                              {t.last_message.sender_type === 'user' && (
                                <CheckCheck className={`mr-1 inline h-3.5 w-3.5 ${t.last_message.tick_status === 'read' ? 'text-sky-400' : 'text-zinc-500'}`} />
                              )}
                              {t.last_message.persona && t.kind === 'group' ? `${t.last_message.persona.display_name}: ` : ''}
                              {t.last_message.body}
                            </>
                          ) : (
                            'Belum ada pesan'
                          )}
                        </p>
                        <div className="flex shrink-0 items-center gap-1">
                          {t.pinned ? <Pin className="h-3 w-3 text-zinc-500" /> : null}
                          {t.unread_count > 0 && (
                            <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-[#00a884] px-1 text-[10px] font-bold text-[#111b21]">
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
        ) : (
          <div className="flex flex-1 flex-col overflow-hidden">
            <div className="px-4 pt-4 pb-3">
              <h2 className="text-lg font-bold">Status Refleksi</h2>
              <p className="text-[11px] text-zinc-500">Catatan singkat yang menguap dalam 24 jam</p>
            </div>
            <form onSubmit={postStatus} className="px-4 pb-4 space-y-2 border-b border-white/10">
              <textarea
                rows={2}
                value={statusDraft}
                onChange={(e) => setStatusDraft(e.target.value)}
                placeholder="Tulis status jujur hari ini..."
                className={`w-full resize-none rounded-xl border p-2.5 text-xs outline-none ${
                  isDark ? 'border-white/10 bg-[#202c33] text-white' : 'border-zinc-200 bg-zinc-50'
                }`}
              />
              <button
                type="submit"
                className="w-full rounded-lg bg-[#00a884] py-1.5 text-xs font-bold text-[#111b21] hover:bg-[#06cf9c]"
              >
                Bagikan Status
              </button>
            </form>
            <div className="flex-1 overflow-y-auto p-3 space-y-1">
              {stories.map((s) => (
                <button
                  key={s.id}
                  onClick={() => setSelectedStory(s)}
                  className={`flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left ${isDark ? 'hover:bg-[#202c33]' : 'hover:bg-zinc-100'}`}
                >
                  <Avatar
                    initials={s.persona?.initials || state.user_profile.avatar_initials}
                    gradient={s.persona?.avatar_gradient || state.user_profile.avatar_color}
                    size="sm"
                    ring={!s.seen_by_user}
                  />
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold">
                      {s.author_type === 'user' ? 'Status Saya' : s.persona?.display_name}
                    </p>
                    <p className="truncate text-[11px] text-zinc-500">{timeAgo(s.created_at)} • {s.views_count} dilihat</p>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}
      </aside>

      {/* Main Active Chat Window */}
      <main className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {selectedThread ? (
          <>
            {/* Chat Header */}
            <header
              className={`flex h-[60px] shrink-0 items-center justify-between border-b px-4 ${
                isDark ? 'border-white/10 bg-[#202c33]' : 'border-zinc-200 bg-[#f0f2f5]'
              }`}
            >
              <button onClick={() => setShowInfo((v) => !v)} className="flex min-w-0 items-center gap-3 text-left">
                <Avatar
                  initials={selectedThread.initials}
                  gradient={selectedThread.avatar_gradient}
                  size="sm"
                  verified={Boolean(selectedThread.persona?.verified)}
                  online={selectedThread.persona_id === 'antigravity'}
                />
                <div className="min-w-0">
                  <p className="truncate text-[15px] font-semibold">{selectedThread.title}</p>
                  <p className="truncate text-[11px] text-zinc-400">
                    {selectedThread.typing_persona ? (
                      <span className="font-medium text-[#00a884]">
                        {selectedThread.kind === 'group' ? `${selectedThread.typing_persona.display_name} ` : ''}sedang mengetik...
                      </span>
                    ) : selectedThread.kind === 'group' ? (
                      selectedThread.member_ids
                        .map((id) => personas.find((p) => p.id === id)?.display_name || id)
                        .join(', ')
                    ) : (
                      'online'
                    )}
                  </p>
                </div>
              </button>
              <div className="flex items-center gap-1">
                {state.spoiler_tags && pendingMcp > 0 && (
                  <button
                    onClick={() => onOpenCommand('mcp')}
                    className="mr-1 inline-flex items-center gap-1 rounded-full bg-cyan-500/15 px-2.5 py-1 text-[11px] font-semibold text-cyan-300"
                  >
                    <Sparkles className="h-3 w-3" /> {pendingMcp} antri MCP
                  </button>
                )}
                <button
                  onClick={() => setChatSearchOpen((v) => !v)}
                  className="rounded-full p-2 text-zinc-400 hover:bg-white/10 hover:text-white"
                >
                  <Search className="h-4 w-4" />
                </button>
                <button
                  onClick={() => setShowInfo((v) => !v)}
                  className="rounded-full p-2 text-zinc-400 hover:bg-white/10 hover:text-white"
                >
                  <Info className="h-4 w-4" />
                </button>
              </div>
            </header>

            {chatSearchOpen && (
              <div className={`border-b px-4 py-2 ${isDark ? 'border-white/10 bg-[#182229]' : 'bg-white'}`}>
                <input
                  value={chatSearch}
                  onChange={(e) => setChatSearch(e.target.value)}
                  placeholder="Cari pesan di obrolan ini..."
                  className="w-full rounded-lg bg-black/20 px-3 py-1.5 text-xs outline-none"
                />
              </div>
            )}

            {/* Chat Wallpaper Messages */}
            <div className={`flex-1 overflow-y-auto px-6 py-5 space-y-2.5 ${isDark ? 'wa-wallpaper-dark' : 'wa-wallpaper-light'}`}>
              <div className="mx-auto mb-4 w-fit rounded-lg bg-[#182229]/90 px-3 py-1 text-[11px] text-amber-200/85 shadow">
                Pesan tersimpan secara lokal dan privat di perangkat ini.
              </div>

              {visibleMessages.map((m) => {
                const isUser = m.sender_type === 'user';
                const quoted = findMessage(m.reply_to_id);
                return (
                  <div
                    key={m.id}
                    className={`group flex items-end gap-1.5 ${isUser ? 'justify-end' : 'justify-start'}`}
                  >
                    {!isUser && selectedThread.kind === 'group' && m.persona && (
                      <Avatar initials={m.persona.initials} gradient={m.persona.avatar_gradient} size="xs" />
                    )}

                    <div className="relative max-w-[68%]">
                      <div
                        className={`rounded-xl px-3 py-2 shadow-sm ${
                          isUser
                            ? isDark
                              ? 'rounded-br-sm bg-[#005c4b] text-[#e9edef]'
                              : 'rounded-br-sm bg-[#d9fdd3] text-[#111b21]'
                            : isDark
                              ? 'rounded-bl-sm bg-[#202c33] text-[#e9edef]'
                              : 'rounded-bl-sm bg-white text-[#111b21]'
                        }`}
                      >
                        {!isUser && m.persona && (selectedThread.kind === 'group' || state.spoiler_tags) && (
                          <div className="mb-1 flex items-center gap-1.5">
                            <span className="text-[11px] font-bold" style={{ color: m.persona.accent_color }}>
                              {m.persona.display_name}
                            </span>
                            <PersonaTag persona={m.persona} psychTag={m.psych_tag} showSpoiler={state.spoiler_tags} />
                          </div>
                        )}

                        {quoted && (
                          <div className="mb-1.5 rounded-lg border-l-4 border-[#00a884] bg-black/25 px-2.5 py-1.5 text-[11px] text-zinc-300">
                            <p className="font-semibold text-[#00a884]">
                              {quoted.sender_type === 'user' ? 'Kamu' : quoted.persona?.display_name || 'Agen'}
                            </p>
                            <p className="line-clamp-2">{quoted.body}</p>
                          </div>
                        )}

                        {m.ref_post && (
                          <div className="mb-1.5 rounded-lg border border-white/10 bg-black/30 p-2.5 text-xs">
                            <p className="text-[10px] font-bold uppercase tracking-wider text-cyan-400">
                              Postingan dari {m.ref_post.app}
                            </p>
                            <p className="mt-0.5 line-clamp-2 font-medium">{m.ref_post.title || m.ref_post.caption}</p>
                          </div>
                        )}

                        {m.media_url && m.media_type === 'image' && (
                          <img src={m.media_url} alt="" className="mb-1.5 max-h-[320px] max-w-full w-auto rounded-lg object-contain bg-black/20" />
                        )}
                        {m.media_url && m.media_type === 'video' && (
                          <video src={m.media_url} controls className="mb-1.5 max-h-[320px] max-w-full w-auto rounded-lg bg-black" />
                        )}

                        <p className="whitespace-pre-wrap text-[13.5px] leading-relaxed">{m.body}</p>

                        <div className="mt-1 flex items-center justify-end gap-1 text-[10px] opacity-65">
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
                          <span className="rounded-full bg-[#202c33] px-1.5 py-0.5 text-xs shadow ring-1 ring-white/10">
                            {m.reactions.join(' ')}
                          </span>
                        </div>
                      )}

                      {/* Hover actions */}
                      <div
                        className={`pointer-events-none absolute top-1 flex gap-1 opacity-0 transition group-hover:pointer-events-auto group-hover:opacity-100 ${
                          isUser ? '-left-16' : '-right-16'
                        }`}
                      >
                        <button
                          onClick={() => setReplyTo(m)}
                          className="rounded-full bg-black/60 p-1.5 text-zinc-300 hover:text-white"
                          title="Balas"
                        >
                          <Reply className="h-3 w-3" />
                        </button>
                        <button
                          onClick={() => setReactMsgId(reactMsgId === m.id ? null : m.id)}
                          className="rounded-full bg-black/60 p-1.5 text-zinc-300 hover:text-white"
                          title="Reaksi"
                        >
                          <Smile className="h-3 w-3" />
                        </button>
                      </div>

                      {reactMsgId === m.id && (
                        <div
                          className={`absolute -top-9 z-20 flex gap-1 rounded-full border border-white/15 bg-[#233138] px-2 py-1 shadow-xl ${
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
              <div className={`flex items-center justify-between border-t border-l-4 border-l-[#00a884] px-4 py-2 text-xs ${isDark ? 'border-white/10 bg-[#1c272e]' : 'bg-zinc-100'}`}>
                <div className="min-w-0">
                  <p className="font-semibold text-[#00a884]">
                    Membalas {replyTo.sender_type === 'user' ? 'diri sendiri' : replyTo.persona?.display_name}
                  </p>
                  <p className="truncate text-zinc-400">{replyTo.body}</p>
                </div>
                <button onClick={() => setReplyTo(null)} className="text-zinc-400 hover:text-white">
                  <X className="h-4 w-4" />
                </button>
              </div>
            )}

            {/* Emoji popover */}
            {showEmoji && (
              <div className={`flex flex-wrap gap-2 border-t px-4 py-2.5 ${isDark ? 'border-white/10 bg-[#202c33]' : 'bg-white'}`}>
                {QUICK_EMOJIS.map((em) => (
                  <button
                    key={em}
                    type="button"
                    onClick={() => setDraft((d) => d + em)}
                    className="text-xl transition hover:scale-125"
                  >
                    {em}
                  </button>
                ))}
              </div>
            )}

            {/* Composer */}
            <form
              onSubmit={sendMessage}
              className={`flex items-center gap-2 border-t px-4 py-2.5 ${
                isDark ? 'border-white/10 bg-[#202c33]' : 'border-zinc-200 bg-[#f0f2f5]'
              }`}
            >
              <button
                type="button"
                onClick={() => setShowEmoji((v) => !v)}
                className="rounded-full p-2 text-zinc-400 hover:text-white"
              >
                <Smile className="h-5 w-5" />
              </button>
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
                className="rounded-full p-2 text-zinc-400 hover:text-white"
                title="Lampirkan foto/video"
              >
                <Paperclip className="h-5 w-5" />
              </button>
              <input
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder="Luapkan isi pikiran jujurmu di sini..."
                className={`flex-1 rounded-xl px-4 py-2.5 text-sm outline-none ${
                  isDark ? 'bg-[#2a3942] text-[#e9edef] placeholder-zinc-400' : 'bg-white text-zinc-900'
                }`}
              />
              <button
                type="submit"
                disabled={!draft.trim()}
                className="flex h-10 w-10 items-center justify-center rounded-full bg-[#00a884] text-[#111b21] transition hover:bg-[#06cf9c] disabled:opacity-40"
              >
                <Send className="h-4 w-4" />
              </button>
            </form>
          </>
        ) : null}
      </main>

      {/* Right Contact / Group Info Drawer */}
      {showInfo && selectedThread && (
        <aside className={`flex w-[320px] shrink-0 flex-col border-l overflow-y-auto ${isDark ? 'border-white/10 bg-[#111b21]' : 'border-zinc-200 bg-white'}`}>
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
          </div>
          {selectedThread.persona && (
            <div className="p-4 space-y-2 border-b border-white/10 text-xs">
              <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-500">Karakter Psikologis</p>
              <p className="text-zinc-300 leading-relaxed">{selectedThread.persona.voice_guide}</p>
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
                  <div key={id} className="flex items-center gap-2.5 py-1">
                    <Avatar initials={p.initials} gradient={p.avatar_gradient} size="xs" />
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold">{p.display_name}</p>
                      <p className="truncate text-[10px] text-zinc-500">{p.archetype}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </aside>
      )}

      {/* New Group Modal */}
      {showNewGroup && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <form
            onSubmit={createGroup}
            className="w-full max-w-md rounded-2xl border border-white/12 bg-[#202c33] p-5 space-y-4 text-white"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold">Buat Grup Refleksi Baru</h3>
              <button type="button" onClick={() => setShowNewGroup(false)}>
                <X className="h-4 w-4 text-zinc-400" />
              </button>
            </div>
            <input
              value={groupTitle}
              onChange={(e) => setGroupTitle(e.target.value)}
              placeholder="mis. Evaluasi Trading Malam / Kontrol Ego Olahraga"
              className="w-full rounded-xl border border-white/12 bg-[#111b21] px-3 py-2 text-xs outline-none"
            />
            <div className="space-y-1.5 max-h-56 overflow-y-auto">
              {personas.map((p) => {
                const checked = groupMembers.includes(p.id);
                return (
                  <label key={p.id} className="flex cursor-pointer items-center gap-2.5 rounded-lg p-2 hover:bg-white/5 text-xs">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setGroupMembers((prev) =>
                          checked ? prev.filter((x) => x !== p.id) : [...prev, p.id]
                        )
                      }
                      className="accent-[#00a884]"
                    />
                    <span className="font-semibold">{p.display_name}</span>
                    <span className="text-zinc-400">({p.short_label})</span>
                  </label>
                );
              })}
            </div>
            <button
              type="submit"
              className="w-full rounded-xl bg-[#00a884] py-2 text-xs font-bold text-[#111b21]"
            >
              Buat Grup
            </button>
          </form>
        </div>
      )}

      {/* Story Viewer Modal */}
      {selectedStory && (
        <div
          onClick={() => setSelectedStory(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-6"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`relative flex aspect-[9/16] max-h-[82vh] flex-col items-center justify-center rounded-2xl border border-white/15 bg-gradient-to-br p-8 text-center shadow-2xl ${selectedStory.bg_gradient}`}
          >
            <button
              onClick={() => setSelectedStory(null)}
              className="absolute top-3 right-3 rounded-full bg-black/40 p-1.5 text-white"
            >
              <X className="h-4 w-4" />
            </button>
            <p className="mb-4 text-xs font-bold text-emerald-300">
              {selectedStory.author_type === 'user' ? 'Status Saya' : selectedStory.persona?.display_name}
            </p>
            <p className="whitespace-pre-line text-xl font-bold leading-snug text-white">{selectedStory.text}</p>
            <p className="mt-6 text-[11px] text-zinc-400">{selectedStory.views_count} dilihat</p>
          </div>
        </div>
      )}
    </div>
  );
};
