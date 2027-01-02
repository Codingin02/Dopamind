import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft, BadgeCheck, BarChart2, Bell, Calendar, Camera, Check, ChevronRight,
  Download, FileText, Forward, Globe, Heart, HelpCircle, Image as ImageIcon,
  KeyRound, List, Loader2, Lock, MapPin, Megaphone, MessageSquare, MoreVertical,
  Palette, Pencil, Phone, PhoneCall, PhoneIncoming, PhoneMissed, PhoneOff,
  PhoneOutgoing, Plus, QrCode, Radio, Search, Send, Settings, Smile, Sparkles,
  Trash2, User, Users, Video, Volume2, VolumeX, X, BarChart3, Film, Delete,
} from 'lucide-react';
import { api, formatClock, timeAgo, uploadMediaFile } from '../../lib/api';
import { groupStoriesByAuthor } from '../../lib/stories';
import type {
  AppKey, AppStateOverview, CallLogItem, ChatMessage, ChatThread, CommunityItem, Persona, Story,
} from '../../lib/types';
import { Avatar } from '../../components/layout/Avatar';
import { ANIMATED_STICKERS, type AnimatedSticker } from '../../components/media/MediaPickers';

/** Authentic multi-segment purple-magenta-cyan swirl ring for Dopamind AI */
export const DopamindAiSwirlIcon: React.FC<{ size?: number; className?: string }> = ({ size = 24, className = '' }) => (
  <svg width={size} height={size} viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
    <defs>
      <linearGradient id="dmAiSwirlA" x1="2" y1="4" x2="34" y2="32" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#38bdf8" />
        <stop offset="38%" stopColor="#7c3aed" />
        <stop offset="72%" stopColor="#d946ef" />
        <stop offset="100%" stopColor="#6366f1" />
      </linearGradient>
    </defs>
    <circle cx="18" cy="18" r="13.5" stroke="url(#dmAiSwirlA)" strokeWidth="4.2" strokeLinecap="round" strokeDasharray="16 5 11 4 14 5 12 4" />
    <circle cx="18" cy="18" r="6.5" stroke="url(#dmAiSwirlA)" strokeWidth="2.4" strokeOpacity="0.65" strokeDasharray="9 5" />
  </svg>
);

/* ── 1) Schedule Message Sheet ───────────────────────────────────────── */
export const ScheduleMessageSheet: React.FC<{
  open: boolean;
  isDark: boolean;
  onClose: () => void;
  onSchedule: (timestampMs: number) => void;
}> = ({ open, isDark, onClose, onSchedule }) => {
  const [dayOffset, setDayOffset] = useState(0);
  const [hour, setHour] = useState(() => (new Date().getHours() + 1) % 24);
  const [minute, setMinute] = useState(0);

  if (!open) return null;

  const targetDate = new Date();
  targetDate.setDate(targetDate.getDate() + dayOffset);
  targetDate.setHours(hour, minute, 0, 0);
  if (targetDate.getTime() < Date.now() + 30_000) {
    targetDate.setDate(targetDate.getDate() + 1);
  }

  const days = [0, 1, 2, 3].map((d) => {
    const dt = new Date();
    dt.setDate(dt.getDate() + d);
    return {
      offset: d,
      label: d === 0 ? 'Hari ini' : d === 1 ? 'Besok' : dt.toLocaleDateString('id-ID', { weekday: 'short', day: 'numeric', month: 'short' }),
    };
  });
  const btnLabel = `Kirim ${targetDate.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' })} pukul ${String(targetDate.getHours()).padStart(2, '0')}.${String(targetDate.getMinutes()).padStart(2, '0')}`;

  return (
    <div onClick={onClose} className="anim-fade-in fixed inset-0 z-[80] flex items-end justify-center bg-black/65 sm:items-center sm:p-4">
      <div
        onClick={(e) => e.stopPropagation()}
        className={`anim-slide-up w-full max-w-md rounded-t-3xl sm:rounded-3xl p-5 space-y-5 shadow-2xl ${
          isDark ? 'bg-[#1f272b] text-white' : 'bg-white text-zinc-900'
        }`}
      >
        <div className="mx-auto h-1 w-10 rounded-full bg-white/20 sm:hidden" />
        <div className="flex items-center justify-between">
          <h3 className="text-[16px] font-bold">Jadwalkan pesan</h3>
          <button type="button" onClick={onClose} className="rounded-full p-1 text-zinc-400 hover:bg-white/10">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="grid grid-cols-3 gap-3 text-center">
          <div className="space-y-1.5">
            <p className="text-[10.5px] font-semibold uppercase tracking-wider text-zinc-400">Tanggal</p>
            <div className="max-h-36 overflow-y-auto rounded-2xl bg-black/25 p-1 space-y-1 no-scrollbar">
              {days.map((d) => (
                <button
                  key={d.offset}
                  type="button"
                  onClick={() => setDayOffset(d.offset)}
                  className={`w-full rounded-xl px-2 py-2 text-[12px] font-semibold transition ${
                    dayOffset === d.offset ? 'bg-[#21c063]/20 text-[#21c063]' : 'text-zinc-400 hover:bg-white/5'
                  }`}
                >
                  {d.label}
                </button>
              ))}
            </div>
          </div>
          <div className="space-y-1.5">
            <p className="text-[10.5px] font-semibold uppercase tracking-wider text-zinc-400">Jam</p>
            <div className="max-h-36 overflow-y-auto rounded-2xl bg-black/25 p-1 space-y-1 no-scrollbar">
              {Array.from({ length: 24 }, (_, h) => (
                <button
                  key={h}
                  type="button"
                  onClick={() => setHour(h)}
                  className={`w-full rounded-xl py-1.5 text-[13px] font-semibold tabular-nums transition ${
                    hour === h ? 'bg-[#21c063]/20 text-[#21c063]' : 'text-zinc-400 hover:bg-white/5'
                  }`}
                >
                  {String(h).padStart(2, '0')}
                </button>
              ))}
            </div>
          </div>
          <div className="space-y-1.5">
            <p className="text-[10.5px] font-semibold uppercase tracking-wider text-zinc-400">Menit</p>
            <div className="max-h-36 overflow-y-auto rounded-2xl bg-black/25 p-1 space-y-1 no-scrollbar">
              {[0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55].map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMinute(m)}
                  className={`w-full rounded-xl py-1.5 text-[13px] font-semibold tabular-nums transition ${
                    minute === m ? 'bg-[#21c063]/20 text-[#21c063]' : 'text-zinc-400 hover:bg-white/5'
                  }`}
                >
                  {String(m).padStart(2, '0')}
                </button>
              ))}
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => onSchedule(targetDate.getTime())}
          className="w-full rounded-full bg-[#21c063] py-3 text-[13.5px] font-bold text-[#0b1014] transition hover:brightness-110 active:scale-[0.99]"
        >
          {btnLabel}
        </button>
      </div>
    </div>
  );
};

/* ── 2) Attachment Bottom Sheet (Gallery/HD/ViewOnce, Camera, Location, Contact, Doc, Poll, Event) ── */
export const AttachMediaSheet: React.FC<{
  open: boolean;
  isDark: boolean;
  personas: Persona[];
  onClose: () => void;
  onNotify?: (msg: string) => void;
  onSendRich: (payload: {
    body: string;
    media_type: string;
    media_url?: string | null;
    is_hd?: boolean;
    view_once?: boolean;
    meta?: Record<string, any>;
  }) => Promise<void>;
}> = ({ open, isDark, personas, onClose, onNotify, onSendRich }) => {
  const [sub, setSub] = useState<'grid' | 'gallery' | 'poll' | 'event' | 'location' | 'contact'>('grid');
  const [files, setFiles] = useState<{ file: File; url: string; selectedOrder: number }[]>([]);
  const [isHd, setIsHd] = useState(false);
  const [viewOnce, setViewOnce] = useState(false);
  const [caption, setCaption] = useState('');
  const [sending, setSending] = useState(false);
  const [pollQ, setPollQ] = useState('');
  const [pollOpts, setPollOpts] = useState(['', '']);
  const [evTitle, setEvTitle] = useState('');
  const [evWhen, setEvWhen] = useState('Besok, 19:00');
  const [evLoc, setEvLoc] = useState('');
  const [locLabel, setLocLabel] = useState('Surabaya, Jawa Timur');
  const fileInputRef = useRef<HTMLInputElement>(null);
  const docInputRef = useRef<HTMLInputElement>(null);
  const camInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) {
      setSub('grid');
      setCaption('');
      setPollQ('');
      setPollOpts(['', '']);
      setEvTitle('');
      setEvLoc('');
      setIsHd(false);
      setViewOnce(false);
    }
  }, [open]);

  if (!open) return null;

  const tiles = [
    { id: 'gallery', label: 'Galeri', color: 'bg-[#3b82f6]', icon: ImageIcon, action: () => fileInputRef.current?.click() },
    { id: 'camera', label: 'Kamera', color: 'bg-[#ec4899]', icon: Camera, action: () => camInputRef.current?.click() },
    { id: 'location', label: 'Lokasi', color: 'bg-[#22c55e]', icon: MapPin, action: () => setSub('location') },
    { id: 'contact', label: 'Kontak', color: 'bg-[#0ea5e9]', icon: User, action: () => setSub('contact') },
    { id: 'doc', label: 'Dokumen', color: 'bg-[#6366f1]', icon: FileText, action: () => docInputRef.current?.click() },
    { id: 'poll', label: 'Polling', color: 'bg-[#eab308]', icon: BarChart2, action: () => setSub('poll') },
    { id: 'event', label: 'Acara', color: 'bg-[#f43f5e]', icon: Calendar, badge: 'Baru', action: () => setSub('event') },
  ];

  async function handlePickedFiles(list: FileList | null, openGallery = false) {
    if (!list || list.length === 0) return;
    if (!openGallery && list.length === 1) {
      setSending(true);
      try {
        const up = await uploadMediaFile(list[0]);
        await onSendRich({ body: caption.trim() || up.original_name, media_type: up.media_type, media_url: up.url, is_hd: isHd, view_once: viewOnce });
        onClose();
      } finally {
        setSending(false);
      }
      return;
    }
    const items = Array.from(list).slice(0, 6).map((f, i) => ({
      file: f,
      url: URL.createObjectURL(f),
      selectedOrder: i + 1,
    }));
    setFiles(items);
    setSub('gallery');
  }

  async function sendGallerySelection() {
    const picked = files.filter((f) => f.selectedOrder > 0).sort((a, b) => a.selectedOrder - b.selectedOrder);
    if (picked.length === 0 || sending) return;
    setSending(true);
    try {
      for (let i = 0; i < picked.length; i++) {
        const up = await uploadMediaFile(picked[i].file);
        await onSendRich({
          body: i === picked.length - 1 ? caption.trim() : '',
          media_type: up.media_type,
          media_url: up.url,
          is_hd: isHd,
          view_once: viewOnce,
        });
      }
      files.forEach((f) => URL.revokeObjectURL(f.url));
      setFiles([]);
      onClose();
    } finally {
      setSending(false);
    }
  }

  const toggleFileOrder = (idx: number) => {
    setFiles((prev) => {
      const target = prev[idx];
      if (!target) return prev;
      if (target.selectedOrder > 0) {
        const removed = target.selectedOrder;
        return prev.map((f, i) => (i === idx ? { ...f, selectedOrder: 0 } : f.selectedOrder > removed ? { ...f, selectedOrder: f.selectedOrder - 1 } : f));
      }
      const maxOrder = Math.max(0, ...prev.map((f) => f.selectedOrder));
      return prev.map((f, i) => (i === idx ? { ...f, selectedOrder: maxOrder + 1 } : f));
    });
  };

  return (
    <div onClick={onClose} className="anim-fade-in fixed inset-0 z-[78] flex items-end justify-center bg-black/55 sm:items-center sm:p-4">
      <input ref={fileInputRef} type="file" multiple accept="image/*,video/*" className="hidden" onChange={(e) => handlePickedFiles(e.target.files, true)} />
      <input ref={camInputRef} type="file" accept="image/*,video/*" capture="environment" className="hidden" onChange={(e) => handlePickedFiles(e.target.files, false)} />
      <input ref={docInputRef} type="file" accept=".pdf,.doc,.docx,.txt,.md,.csv,.xlsx,.zip,.apk" className="hidden" onChange={(e) => handlePickedFiles(e.target.files, false)} />

      <div
        onClick={(e) => e.stopPropagation()}
        className={`anim-slide-up w-full max-w-md overflow-hidden rounded-t-3xl sm:rounded-3xl p-4 shadow-2xl ${
          isDark ? 'bg-[#1f272b] text-white' : 'bg-white text-zinc-900'
        }`}
      >
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-white/20 sm:hidden" />

        {sub === 'grid' && (
          <div className="grid grid-cols-4 gap-y-5 gap-x-2 py-2">
            {tiles.map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={t.action}
                  className="flex flex-col items-center gap-2 transition active:scale-95"
                >
                  <span className={`relative flex h-13 w-13 items-center justify-center rounded-2xl text-white shadow-md ${t.color}`}>
                    <Icon className="h-6 w-6" />
                    {t.badge && (
                      <span className="absolute -top-1.5 -right-2 rounded-full bg-[#21c063] px-1.5 py-[1px] text-[9px] font-bold text-[#0b1014]">
                        {t.badge}
                      </span>
                    )}
                  </span>
                  <span className="text-[11.5px] font-medium opacity-85">{t.label}</span>
                </button>
              );
            })}
          </div>
        )}

        {sub === 'gallery' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <button type="button" onClick={() => setSub('grid')} className="inline-flex items-center gap-1.5 text-sm font-bold">
                <ArrowLeft className="h-4 w-4" /> Terbaru ({files.filter((f) => f.selectedOrder > 0).length})
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsHd((v) => {
                    const next = !v;
                    onNotify?.(next ? 'Item disetel ke kualitas HD' : 'Item disetel ke kualitas standar');
                    return next;
                  });
                }}
                className={`rounded-md border px-2 py-0.5 text-[11px] font-black transition ${
                  isHd ? 'border-[#21c063] bg-[#21c063] text-[#0b1014]' : 'border-white/30 text-white/80'
                }`}
              >
                HD
              </button>
            </div>
            <div className="grid grid-cols-3 gap-1.5 max-h-60 overflow-y-auto">
              {files.map((f, i) => (
                <button key={i} type="button" onClick={() => toggleFileOrder(i)} className="relative aspect-square overflow-hidden rounded-xl bg-black">
                  {f.file.type.startsWith('video/') ? (
                    <video src={f.url} muted className="h-full w-full object-cover" />
                  ) : (
                    <img src={f.url} alt="" className="h-full w-full object-cover" />
                  )}
                  <span
                    className={`absolute top-1.5 right-1.5 flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-black ring-2 ring-white ${
                      f.selectedOrder > 0 ? 'bg-[#21c063] text-[#0b1014]' : 'bg-black/45 text-transparent'
                    }`}
                  >
                    {f.selectedOrder || ''}
                  </span>
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2">
              <div className="flex flex-1 items-center gap-2 rounded-full bg-black/35 px-3.5 py-2">
                <input
                  value={caption}
                  onChange={(e) => setCaption(e.target.value)}
                  placeholder="Tambah keterangan..."
                  className="flex-1 bg-transparent text-[13px] outline-none placeholder-white/50"
                />
                <button
                  type="button"
                  onClick={() => setViewOnce((v) => !v)}
                  title="Sekali lihat"
                  className={`flex h-6 w-6 items-center justify-center rounded-full border text-[11px] font-bold ${
                    viewOnce ? 'border-[#21c063] bg-[#21c063] text-[#0b1014]' : 'border-dashed border-white/50 text-white/75'
                  }`}
                >
                  1
                </button>
              </div>
              <button
                type="button"
                disabled={sending || files.every((f) => f.selectedOrder === 0)}
                onClick={sendGallerySelection}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#21c063] text-[#0b1014] disabled:opacity-40"
              >
                {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              </button>
            </div>
          </div>
        )}

        {sub === 'poll' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <button type="button" onClick={() => setSub('grid')} className="inline-flex items-center gap-1.5 text-sm font-bold">
                <ArrowLeft className="h-4 w-4" /> Buat Polling
              </button>
            </div>
            <input
              value={pollQ}
              onChange={(e) => setPollQ(e.target.value)}
              placeholder="Ajukan pertanyaan..."
              className="w-full rounded-xl bg-black/30 px-3.5 py-2.5 text-[13px] outline-none placeholder-zinc-400"
            />
            <div className="space-y-2">
              {pollOpts.map((opt, idx) => (
                <input
                  key={idx}
                  value={opt}
                  onChange={(e) => setPollOpts((prev) => prev.map((o, i) => (i === idx ? e.target.value : o)))}
                  placeholder={`Opsi ${idx + 1}`}
                  className="w-full rounded-xl bg-black/30 px-3.5 py-2 text-[13px] outline-none placeholder-zinc-400"
                />
              ))}
              {pollOpts.length < 4 && (
                <button type="button" onClick={() => setPollOpts((p) => [...p, ''])} className="text-xs font-semibold text-[#21c063]">
                  + Tambah opsi
                </button>
              )}
            </div>
            <button
              type="button"
              disabled={!pollQ.trim() || pollOpts.filter((o) => o.trim()).length < 2}
              onClick={async () => {
                const options = pollOpts.filter((o) => o.trim()).map((text) => ({ text: text.trim(), votes: [] as string[] }));
                await onSendRich({ body: pollQ.trim(), media_type: 'poll', meta: { question: pollQ.trim(), options } });
                onClose();
              }}
              className="w-full rounded-full bg-[#21c063] py-2.5 text-xs font-bold text-[#0b1014] disabled:opacity-40"
            >
              Kirim Polling
            </button>
          </div>
        )}

        {sub === 'event' && (
          <div className="space-y-3">
            <button type="button" onClick={() => setSub('grid')} className="inline-flex items-center gap-1.5 text-sm font-bold">
              <ArrowLeft className="h-4 w-4" /> Buat Acara
            </button>
            <input value={evTitle} onChange={(e) => setEvTitle(e.target.value)} placeholder="Nama acara" className="w-full rounded-xl bg-black/30 px-3.5 py-2.5 text-[13px] outline-none placeholder-zinc-400" />
            <input value={evWhen} onChange={(e) => setEvWhen(e.target.value)} placeholder="Waktu (mis. Sabtu, 19:00)" className="w-full rounded-xl bg-black/30 px-3.5 py-2 text-[13px] outline-none placeholder-zinc-400" />
            <input value={evLoc} onChange={(e) => setEvLoc(e.target.value)} placeholder="Lokasi / tautan (opsional)" className="w-full rounded-xl bg-black/30 px-3.5 py-2 text-[13px] outline-none placeholder-zinc-400" />
            <button
              type="button"
              disabled={!evTitle.trim()}
              onClick={async () => {
                await onSendRich({ body: evTitle.trim(), media_type: 'event', meta: { title: evTitle.trim(), when: evWhen.trim(), location: evLoc.trim() } });
                onClose();
              }}
              className="w-full rounded-full bg-[#21c063] py-2.5 text-xs font-bold text-[#0b1014] disabled:opacity-40"
            >
              Kirim Acara
            </button>
          </div>
        )}

        {sub === 'location' && (
          <div className="space-y-3">
            <button type="button" onClick={() => setSub('grid')} className="inline-flex items-center gap-1.5 text-sm font-bold">
              <ArrowLeft className="h-4 w-4" /> Kirim Lokasi
            </button>
            <input value={locLabel} onChange={(e) => setLocLabel(e.target.value)} placeholder="Nama tempat / kota" className="w-full rounded-xl bg-black/30 px-3.5 py-2.5 text-[13px] outline-none" />
            <button
              type="button"
              disabled={!locLabel.trim()}
              onClick={async () => {
                await onSendRich({ body: `Lokasi: ${locLabel.trim()}`, media_type: 'location', meta: { label: locLabel.trim(), coords: '-7.2575, 112.7521' } });
                onClose();
              }}
              className="w-full rounded-full bg-[#21c063] py-2.5 text-xs font-bold text-[#0b1014] disabled:opacity-40"
            >
              Bagikan Pin Lokasi
            </button>
          </div>
        )}

        {sub === 'contact' && (
          <div className="space-y-2.5">
            <button type="button" onClick={() => setSub('grid')} className="inline-flex items-center gap-1.5 text-sm font-bold">
              <ArrowLeft className="h-4 w-4" /> Bagikan Kontak
            </button>
            <div className="max-h-60 space-y-1 overflow-y-auto">
              {personas.filter((p) => p.id !== 'dopamind_ai').slice(0, 20).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={async () => {
                    await onSendRich({
                      body: `Kontak: ${p.display_name} (@${p.handle})`,
                      media_type: 'contact',
                      meta: { persona_id: p.id, name: p.display_name, handle: p.handle, bio: p.bio },
                    });
                    onClose();
                  }}
                  className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left hover:bg-white/5"
                >
                  <Avatar initials={p.initials} gradient={p.avatar_gradient} size="xs" />
                  <div className="min-w-0">
                    <p className="truncate text-[13px] font-semibold">{p.display_name}</p>
                    <p className="truncate text-[11px] text-zinc-400">@{p.handle}</p>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

/* ── 3) WhatsApp 2026 4-Tab Emoji / GIF / Writing Help / Sticker Panel ── */
const WA_EMOJI_GRID = ['😀', '😃', '😄', '😁', '😅', '😂', '🤣', '😊', '😇', '🙂', '🙃', '😉', '😍', '🥰', '😘', '😋', '😛', '😜', '🤪', '🤨', '🧐', '🤓', '😎', '🤩', '🥳', '😏', '😒', '😞', '😔', '😟', '😕', '🙁', '😣', '😖', '😫', '😩', '🥺', '😢', '😭', '😤', '😠', '🤬', '🤯', '😳', '🥵', '🥶', '😱', '😨', '😰', '🙏', '👍', '👎', '❤️', '🔥', '💀', '👀', '✨', '🎉', '🤝', '💯'];

export const WaEmojiPanel: React.FC<{
  draft: string;
  isDark: boolean;
  onEmoji: (em: string) => void;
  onSticker: (id: string) => void;
  onApplyDraft: (text: string) => void;
  onClose: () => void;
}> = ({ draft, isDark, onEmoji, onSticker, onApplyDraft, onClose }) => {
  const [tab, setTab] = useState<'emoji' | 'gif' | 'write' | 'sticker'>('emoji');
  const [gifQ, setGifQ] = useState('');
  const [gifs, setGifs] = useState<AnimatedSticker[]>([]);
  const [gifLoading, setGifLoading] = useState(false);
  const [writeLoading, setWriteLoading] = useState(false);
  const [suggestions, setSuggestions] = useState<{ label: string; text: string }[]>([]);

  useEffect(() => {
    if (tab !== 'gif') return;
    let alive = true;
    const t = window.setTimeout(async () => {
      setGifLoading(true);
      try {
        const res = await api<{ stickers: AnimatedSticker[] }>(`/api/stickers/search?q=${encodeURIComponent(gifQ.trim() || 'funny reaction')}`);
        if (alive) setGifs(Array.isArray(res.stickers) ? res.stickers : []);
      } catch {
        if (alive) setGifs([]);
      } finally {
        if (alive) setGifLoading(false);
      }
    }, 280);
    return () => { alive = false; window.clearTimeout(t); };
  }, [tab, gifQ]);

  async function runWritingHelp() {
    setWriteLoading(true);
    try {
      const res = await api<{ suggestions: { label: string; text: string }[] }>('/api/dopamind-ai/writing-help', {
        method: 'POST',
        body: JSON.stringify({ draft }),
      });
      setSuggestions(res.suggestions || []);
    } finally {
      setWriteLoading(false);
    }
  }

  return (
    <div className={`anim-slide-up w-full shrink-0 border-t ${isDark ? 'border-white/10 bg-[#12191e] text-white' : 'border-zinc-200 bg-[#f0f2f5] text-zinc-900'}`}>
      <div className="flex items-center justify-between px-3 py-2 border-b border-white/[0.06]">
        <div className="mx-auto flex items-center gap-1 rounded-full bg-white/[0.06] p-0.5">
          {([
            { id: 'emoji', label: 'Emoji', icon: Smile },
            { id: 'gif', label: 'GIF', icon: Search },
            { id: 'write', label: 'Bantuan Tulis', icon: Sparkles },
            { id: 'sticker', label: 'Stiker', icon: Heart },
          ] as const).map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-semibold transition ${
                  tab === t.id ? 'bg-[#2a343b] text-white' : 'text-zinc-400 hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{t.label}</span>
              </button>
            );
          })}
        </div>
        <button type="button" onClick={onClose} className="rounded-full p-1 text-zinc-400 hover:bg-white/10">
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="h-[220px] overflow-y-auto p-3">
        {tab === 'emoji' && (
          <div className="grid grid-cols-8 sm:grid-cols-10 gap-1">
            {WA_EMOJI_GRID.map((em) => (
              <button key={em} type="button" onClick={() => onEmoji(em)} className="flex h-9 items-center justify-center rounded-lg text-[22px] transition hover:bg-white/10 active:scale-125">
                {em}
              </button>
            ))}
          </div>
        )}

        {tab === 'gif' && (
          <div className="space-y-2.5">
            <input
              value={gifQ}
              onChange={(e) => setGifQ(e.target.value)}
              placeholder="Cari GIF animasi..."
              className="w-full rounded-full bg-white/[0.08] px-3.5 py-1.5 text-[12px] outline-none placeholder-zinc-400"
            />
            {gifLoading ? (
              <div className="flex justify-center py-10"><Loader2 className="h-5 w-5 animate-spin text-[#21c063]" /></div>
            ) : (
              <div className="grid grid-cols-3 gap-1.5">
                {gifs.slice(0, 12).map((g) => (
                  <button key={g.id} type="button" onClick={() => onSticker(g.id)} className="aspect-square overflow-hidden rounded-xl bg-black/40 p-1 hover:bg-white/10">
                    <img src={g.url} alt={g.label} loading="lazy" className="h-full w-full object-contain" />
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {tab === 'write' && (
          <div className="flex flex-col items-center justify-center text-center space-y-3 py-2">
            {suggestions.length === 0 ? (
              <>
                <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#21c063]/15 text-[#21c063]">
                  <Sparkles className="h-5 w-5" />
                </span>
                <div>
                  <p className="text-[13.5px] font-bold">Bantuan menulis dengan Dopamind AI</p>
                  <p className="mt-0.5 max-w-xs text-[11.5px] text-zinc-400">
                    Rapikan kalimat draf agar lebih jelas, ringkas, atau formal secara netral.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={writeLoading}
                  onClick={runWritingHelp}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#21c063] px-5 py-2 text-[12px] font-bold text-[#0b1014] disabled:opacity-50"
                >
                  {writeLoading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Coba Sekarang
                </button>
              </>
            ) : (
              <div className="w-full space-y-2 text-left">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#21c063]">Saran netral</span>
                  <button type="button" onClick={runWritingHelp} className="text-[11px] text-zinc-400 hover:text-white">Muat ulang</button>
                </div>
                {suggestions.map((s) => (
                  <button
                    key={s.label}
                    type="button"
                    onClick={() => onApplyDraft(s.text)}
                    className="w-full rounded-xl border border-white/10 bg-white/[0.05] p-2.5 text-left transition hover:border-[#21c063]/50 hover:bg-[#21c063]/10"
                  >
                    <p className="text-[10.5px] font-bold text-[#21c063]">{s.label}</p>
                    <p className="mt-0.5 text-[12px] text-zinc-200">{s.text}</p>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {tab === 'sticker' && (
          <div className="grid grid-cols-4 sm:grid-cols-6 gap-2">
            {ANIMATED_STICKERS.map((s) => (
              <button key={s.id} type="button" onClick={() => onSticker(s.id)} title={s.label} className="flex aspect-square items-center justify-center rounded-xl p-1 transition hover:bg-white/10 active:scale-95">
                <img src={s.url} alt={s.label} loading="lazy" className="h-14 w-14 object-contain" />
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

/* ── 4) Fullscreen Media Lightbox Modal ───────────────────────────────── */
export const MediaLightboxModal: React.FC<{
  message: ChatMessage | null;
  senderName: string;
  onClose: () => void;
  onForward: (m: ChatMessage) => void;
  onReact: (msgId: string, emoji: string) => void;
}> = ({ message, senderName, onClose, onForward, onReact }) => {
  if (!message || !message.media_url) return null;
  return (
    <div onClick={onClose} className="anim-fade-in fixed inset-0 z-[85] flex flex-col justify-between bg-black/95 text-white">
      <div onClick={(e) => e.stopPropagation()} className="flex items-center justify-between px-4 py-3 pt-safe bg-gradient-to-b from-black/80 to-transparent">
        <div className="flex items-center gap-3 min-w-0">
          <button type="button" onClick={onClose} className="rounded-full p-1.5 hover:bg-white/10"><ArrowLeft className="h-5 w-5" /></button>
          <div className="min-w-0 leading-tight">
            <p className="truncate text-[14px] font-semibold">{senderName}</p>
            <p className="text-[11px] text-white/65">{formatClock(message.created_at)}</p>
          </div>
        </div>
        <div className="flex items-center gap-1">
          <a href={message.media_url} download className="rounded-full p-2 hover:bg-white/10" title="Unduh"><Download className="h-5 w-5" /></a>
          <button type="button" onClick={() => { onForward(message); onClose(); }} className="rounded-full p-2 hover:bg-white/10" title="Teruskan"><Forward className="h-5 w-5" /></button>
        </div>
      </div>

      <div onClick={(e) => e.stopPropagation()} className="flex flex-1 min-h-0 items-center justify-center p-2">
        {message.media_type === 'video' ? (
          <video src={message.media_url} controls autoPlay className="max-h-full max-w-full rounded-lg bg-black" />
        ) : (
          <img src={message.media_url} alt="" className="max-h-full max-w-full object-contain" />
        )}
      </div>

      <div onClick={(e) => e.stopPropagation()} className="px-4 pb-safe pt-3 bg-gradient-to-t from-black/85 to-transparent space-y-2.5">
        {message.body && <p className="text-center text-[13.5px] text-white/95">{message.body}</p>}
        <div className="flex items-center justify-center gap-3">
          {['❤️', '🙏', '😂', '😮'].map((em) => (
            <button key={em} type="button" onClick={() => onReact(message.id, em)} className="rounded-full bg-white/10 px-3 py-1.5 text-[18px] hover:bg-white/20 active:scale-125">
              {em}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};

/* ── 5) Clear Chat Bottom Sheet ───────────────────────────────────────── */
export const ClearChatSheet: React.FC<{
  open: boolean;
  isDark: boolean;
  onClose: () => void;
  onConfirm: (keepStarred: boolean) => void;
}> = ({ open, isDark, onClose, onConfirm }) => {
  const [clearStarred, setClearStarred] = useState(false);
  if (!open) return null;
  return (
    <div onClick={onClose} className="anim-fade-in fixed inset-0 z-[80] flex items-end justify-center bg-black/65 sm:items-center sm:p-4">
      <div
        onClick={(e) => e.stopPropagation()}
        className={`anim-slide-up w-full max-w-sm rounded-t-3xl sm:rounded-3xl p-5 space-y-4 shadow-2xl ${
          isDark ? 'bg-[#1f272b] text-white' : 'bg-white text-zinc-900'
        }`}
      >
        <div className="flex items-center justify-between">
          <h3 className="text-[16px] font-bold">Bersihkan chat</h3>
          <button type="button" onClick={onClose}><X className="h-5 w-5 text-zinc-400" /></button>
        </div>
        <p className="text-[12.5px] text-zinc-400">Semua pesan di obrolan ini akan dihapus dari perangkat lokal Anda.</p>
        <label className="flex cursor-pointer items-center gap-2.5 text-[13px]">
          <input type="checkbox" checked={clearStarred} onChange={(e) => setClearStarred(e.target.checked)} className="h-4 w-4 accent-[#21c063]" />
          <span>Hapus juga pesan berbintang</span>
        </label>
        <button
          type="button"
          onClick={() => onConfirm(!clearStarred)}
          className="w-full rounded-full border border-rose-500/40 bg-rose-500/15 py-2.5 text-[13px] font-bold text-rose-400 hover:bg-rose-500/25"
        >
          Bersihkan chat
        </button>
      </div>
    </div>
  );
};

/* ── 6) Updates Tab View (Portrait Status Cards + Channels) ────────────── */
export const UpdatesTabView: React.FC<{
  stories: Story[];
  channels: ChatThread[];
  userProfile: AppStateOverview['user_profile'];
  isDark: boolean;
  isMobile: boolean;
  onCreateStory: () => void;
  onOpenStory: (storyId: string) => void;
  onOpenChannel: (threadId: string) => void;
  onOpenSettings: () => void;
}> = ({ stories, channels, userProfile, isDark, isMobile, onCreateStory, onOpenStory, onOpenChannel, onOpenSettings }) => {
  const [searchOpen, setSearchOpen] = useState(false);
  const [q, setQ] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);

  const authorGroups = useMemo(() => groupStoriesByAuthor(stories).filter((g) => g.author_type === 'persona'), [stories]);
  const myStories = useMemo(() => stories.filter((s) => s.author_type === 'user'), [stories]);
  const filteredChannels = useMemo(() => {
    if (!q.trim()) return channels;
    const ql = q.toLowerCase();
    return channels.filter((c) => c.title.toLowerCase().includes(ql) || (c.last_message?.body || '').toLowerCase().includes(ql));
  }, [channels, q]);

  return (
    <div className="relative flex flex-1 min-h-0 flex-col overflow-hidden">
      <div className="flex items-center justify-between px-4 pt-4 pb-3">
        <h2 className="text-[21px] font-bold tracking-tight">Pembaruan</h2>
        <div className="relative flex items-center gap-1">
          <button type="button" onClick={() => setSearchOpen((v) => !v)} className="rounded-full p-2 text-zinc-300 hover:bg-white/10" title="Cari">
            <Search className="h-[19px] w-[19px]" />
          </button>
          <button type="button" onClick={() => setMenuOpen((v) => !v)} className="rounded-full p-2 text-zinc-300 hover:bg-white/10" title="Opsi">
            <MoreVertical className="h-[19px] w-[19px]" />
          </button>
          {menuOpen && (
            <div className={`absolute right-0 top-10 z-30 w-44 rounded-2xl border py-1.5 shadow-2xl ${isDark ? 'border-white/10 bg-[#1f272b] text-white' : 'border-zinc-200 bg-white text-zinc-900'}`}>
              <button type="button" onClick={() => { setMenuOpen(false); onCreateStory(); }} className="w-full px-4 py-2 text-left text-[13px] hover:bg-white/10">Buat status</button>
              <button type="button" onClick={() => { setMenuOpen(false); onOpenSettings(); }} className="w-full px-4 py-2 text-left text-[13px] hover:bg-white/10">Pengaturan</button>
            </div>
          )}
        </div>
      </div>

      {searchOpen && (
        <div className="px-4 pb-2.5">
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari saluran..." className={`w-full rounded-full px-4 py-2 text-[13px] outline-none ${isDark ? 'bg-[#1f272b] text-white placeholder-zinc-400' : 'bg-[#f0f2f5] text-zinc-900'}`} />
        </div>
      )}

      <div className="flex-1 overflow-y-auto pb-24 space-y-5">
        <div className="space-y-2.5">
          <p className="px-4 text-[15px] font-bold">Status</p>
          <div className="flex gap-2.5 overflow-x-auto px-4 no-scrollbar">
            {/* Add status tall portrait card */}
            <button
              type="button"
              onClick={() => (myStories[0] ? onOpenStory(myStories[0].id) : onCreateStory())}
              className={`relative h-[150px] w-[92px] shrink-0 overflow-hidden rounded-2xl border text-left transition active:scale-95 ${
                isDark ? 'border-white/10 bg-[#1f272b]' : 'border-zinc-200 bg-zinc-100'
              }`}
            >
              {myStories[0]?.media_type === 'image' && myStories[0]?.media_url ? (
                <img src={myStories[0].media_url} alt="" className="h-full w-full object-cover opacity-80" />
              ) : (
                <div className="flex h-full w-full items-center justify-center bg-gradient-to-b from-[#253036] to-[#172025]">
                  <Avatar initials={userProfile.avatar_initials} gradient={userProfile.avatar_color} size="sm" className="!h-12 !w-12" />
                </div>
              )}
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); onCreateStory(); }}
                className="absolute left-2.5 top-2.5 flex h-7 w-7 items-center justify-center rounded-full bg-[#21c063] text-[#0b1014] shadow ring-2 ring-[#1f272b]"
                title="Tambah status"
              >
                <Plus className="h-4 w-4 stroke-[3]" />
              </button>
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 to-transparent p-2">
                <p className="text-[11px] font-bold leading-tight text-white">Tambah status</p>
              </div>
            </button>

            {/* Author status tall portrait cards */}
            {authorGroups.map((g) => {
              const latest = g.stories[g.stories.length - 1];
              return (
                <button
                  key={g.authorKey}
                  type="button"
                  onClick={() => onOpenStory((g.stories.find((x) => !x.seen_by_user) || g.stories[0]).id)}
                  className="relative h-[150px] w-[92px] shrink-0 overflow-hidden rounded-2xl bg-[#182229] text-left transition active:scale-95"
                >
                  {latest.media_type === 'video' && latest.media_url ? (
                    <video src={`${latest.media_url}#t=0.4`} preload="metadata" muted className="h-full w-full object-cover" />
                  ) : latest.media_type === 'image' && latest.media_url ? (
                    <img src={latest.media_url} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <div className={`flex h-full w-full items-center justify-center bg-gradient-to-br p-2 text-center ${latest.bg_gradient}`}>
                      <p className="line-clamp-3 text-[10px] font-bold text-white/95">{latest.caption || latest.text}</p>
                    </div>
                  )}
                  <div className={`absolute left-2 top-2 rounded-full p-[2px] ${g.hasUnseen ? 'bg-[#21c063]' : 'bg-zinc-500/80'}`}>
                    <Avatar initials={g.persona?.initials || 'DM'} gradient={g.persona?.avatar_gradient} size="xs" className="!h-8 !w-8 !text-[10px]" />
                  </div>
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/35 to-transparent p-2">
                    <p className="line-clamp-2 text-[11px] font-semibold leading-tight text-white">
                      {g.persona?.display_name}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Saluran (Channels) */}
        <div className="space-y-1.5 px-2">
          <div className="flex items-center justify-between px-2.5">
            <p className="text-[15px] font-bold">Saluran</p>
            <span className="text-[11px] font-semibold text-[#21c063]">Terverifikasi</span>
          </div>
          {filteredChannels.map((ch) => (
            <button
              key={ch.id}
              type="button"
              onClick={() => onOpenChannel(ch.id)}
              className={`flex w-full items-center gap-3 rounded-2xl px-2.5 py-2.5 text-left transition ${isDark ? 'hover:bg-white/[0.05]' : 'hover:bg-zinc-100'}`}
            >
              <Avatar initials={ch.initials} gradient={ch.avatar_gradient} size="md" className="!h-12 !w-12" />
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <p className="inline-flex min-w-0 items-center gap-1 truncate text-[14.5px] font-semibold">
                    <span className="truncate">{ch.title}</span>
                    <BadgeCheck className="h-4 w-4 shrink-0 text-[#38bdf8]" />
                  </p>
                  <span className={`shrink-0 text-[11px] ${ch.unread_count > 0 ? 'font-semibold text-[#21c063]' : 'text-zinc-400'}`}>
                    {ch.last_message ? formatClock(ch.last_message.created_at) : ''}
                  </span>
                </div>
                <div className="mt-0.5 flex items-center justify-between gap-2">
                  <p className="truncate text-[12.5px] text-zinc-400">{ch.last_message?.body || ch.description}</p>
                  {ch.unread_count > 0 && (
                    <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-[#21c063] px-1.5 text-[10px] font-bold text-[#0b1014]">
                      {ch.unread_count}
                    </span>
                  )}
                </div>
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Stacked Mobile Pencil + Green Camera FABs */}
      {isMobile && (
        <div className="fixed right-5 bottom-[calc(5.2rem+var(--dm-safe-bottom))] z-30 flex flex-col items-center gap-3">
          <button
            type="button"
            onClick={onCreateStory}
            className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#2a343b] text-white shadow-lg active:scale-95"
            title="Buat status teks"
          >
            <Pencil className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onCreateStory}
            className="flex h-13 w-13 items-center justify-center rounded-2xl bg-[#21c063] text-[#0b1014] shadow-xl active:scale-95"
            title="Buat status foto/video"
          >
            <Camera className="h-6 w-6" />
          </button>
        </div>
      )}
    </div>
  );
};

/* ── 7) Communities Tab & Full Management Flow ────────────────────────── */
export const CommunitiesTabView: React.FC<{
  communities: CommunityItem[];
  allGroups: ChatThread[];
  isDark: boolean;
  activeCommunityId: string | null;
  onSelectCommunity: (id: string | null) => void;
  onOpenGroupThread: (threadId: string) => void;
  onRefresh: () => void;
  onNotify?: (msg: string) => void;
}> = ({ communities, allGroups, isDark, activeCommunityId, onSelectCommunity, onOpenGroupThread, onRefresh, onNotify }) => {
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [desc, setDesc] = useState('Halo semua! Komunitas ini dipakai untuk berdiskusi berdasarkan topik dan menerima pengumuman penting.');
  const [subView, setSubView] = useState<'home' | 'manage' | 'settings' | 'info'>('home');
  const [newGroupName, setNewGroupName] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const [permModal, setPermModal] = useState<'add' | 'groups' | null>(null);
  const [deactivateConfirm, setDeactivateConfirm] = useState(false);

  const active = useMemo(() => communities.find((c) => c.id === activeCommunityId) || null, [communities, activeCommunityId]);

  useEffect(() => {
    setSubView('home');
    setMenuOpen(false);
    setDeactivateConfirm(false);
  }, [activeCommunityId]);

  async function handleCreateCommunity(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    const res = await api<{ id: string }>('/api/communities', {
      method: 'POST',
      body: JSON.stringify({ name: name.trim(), description: desc.trim() }),
    });
    setCreating(false);
    setName('');
    onRefresh();
    onSelectCommunity(res.id);
    onNotify?.('Komunitas berhasil dibuat.');
  }

  async function handleAddNewGroup(e: React.FormEvent) {
    e.preventDefault();
    if (!active || !newGroupName.trim()) return;
    await api(`/api/communities/${active.id}/groups`, {
      method: 'POST',
      body: JSON.stringify({ title: newGroupName.trim() }),
    });
    setNewGroupName('');
    onRefresh();
    onNotify?.('Grup baru ditambahkan ke komunitas.');
  }

  async function handleRemoveGroup(threadId: string, title: string) {
    if (!active || !window.confirm(`Nonaktifkan "${title}" dari komunitas ini?`)) return;
    await api(`/api/communities/${active.id}/groups/${threadId}`, { method: 'DELETE' });
    onRefresh();
    onNotify?.(`Grup "${title}" dinonaktifkan.`);
  }

  async function handleDeactivate() {
    if (!active) return;
    await api(`/api/communities/${active.id}/deactivate`, { method: 'POST' });
    setDeactivateConfirm(false);
    onSelectCommunity(null);
    onRefresh();
    onNotify?.(`Komunitas "${active.name}" dinonaktifkan.`);
  }

  if (creating) {
    return (
      <form onSubmit={handleCreateCommunity} className="flex flex-1 min-h-0 flex-col p-4 space-y-5">
        <div className="flex items-center gap-3">
          <button type="button" onClick={() => setCreating(false)} className="rounded-full p-1.5 hover:bg-white/10"><ArrowLeft className="h-5 w-5" /></button>
          <h2 className="text-[18px] font-bold">Komunitas baru</h2>
        </div>
        <div className="mx-auto flex h-24 w-24 items-center justify-center rounded-3xl bg-[#1f272b] text-zinc-400">
          <Users className="h-12 w-12" />
        </div>
        <div className="space-y-3">
          <div>
            <input
              value={name}
              maxLength={100}
              onChange={(e) => setName(e.target.value)}
              placeholder="Nama komunitas"
              className="w-full rounded-xl border border-[#21c063]/60 bg-transparent px-3.5 py-2.5 text-[14px] outline-none"
            />
            <p className="mt-1 text-right text-[10px] text-zinc-500">{name.length}/100</p>
          </div>
          <div>
            <textarea
              value={desc}
              maxLength={2048}
              onChange={(e) => setDesc(e.target.value)}
              rows={3}
              className="w-full rounded-xl border border-white/15 bg-black/20 px-3.5 py-2.5 text-[13px] outline-none"
            />
            <p className="mt-1 text-right text-[10px] text-zinc-500">{desc.length}/2048</p>
          </div>
        </div>
        <div className="mt-auto flex justify-end">
          <button type="submit" disabled={!name.trim()} className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#21c063] text-[#0b1014] shadow-lg disabled:opacity-40">
            <ChevronRight className="h-6 w-6 stroke-[2.5]" />
          </button>
        </div>
      </form>
    );
  }

  if (active) {
    if (subView === 'manage') {
      const linkable = allGroups.filter((g) => g.kind === 'group' && g.thread_type !== 'channel' && g.community_id !== active.id);
      return (
        <div className="flex flex-1 min-h-0 flex-col p-4 space-y-4 overflow-y-auto">
          <div className="flex items-center gap-3">
            <button type="button" onClick={() => setSubView('home')} className="rounded-full p-1.5 hover:bg-white/10"><ArrowLeft className="h-5 w-5" /></button>
            <div>
              <h2 className="text-[17px] font-bold">Kelola grup</h2>
              <p className="text-[11px] text-zinc-400">{active.groups.length} grup aktif</p>
            </div>
          </div>
          <form onSubmit={handleAddNewGroup} className="flex gap-2">
            <input value={newGroupName} onChange={(e) => setNewGroupName(e.target.value)} placeholder="Buat grup baru..." className="flex-1 rounded-xl bg-[#1f272b] px-3 py-2 text-[13px] outline-none" />
            <button type="submit" disabled={!newGroupName.trim()} className="rounded-xl bg-[#21c063] px-3.5 text-[12px] font-bold text-[#0b1014] disabled:opacity-40">Tambah</button>
          </form>
          {linkable.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">Tambah grup yang ada</p>
              {linkable.slice(0, 4).map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={async () => {
                    await api(`/api/communities/${active.id}/groups`, { method: 'POST', body: JSON.stringify({ thread_id: g.id }) });
                    onRefresh();
                    onNotify?.(`"${g.title}" ditambahkan.`);
                  }}
                  className="flex w-full items-center justify-between rounded-xl px-3 py-2 hover:bg-white/5 text-left"
                >
                  <span className="truncate text-[13px]">{g.title}</span>
                  <Plus className="h-4 w-4 text-[#21c063]" />
                </button>
              ))}
            </div>
          )}
          <div className="space-y-1.5 pt-2 border-t border-white/10">
            <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">Grup di komunitas ini</p>
            {active.groups.map((g) => (
              <div key={g.id} className="flex items-center justify-between rounded-xl px-2 py-2 hover:bg-white/5">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Avatar initials={g.initials} gradient={g.avatar_gradient} size="xs" />
                  <span className="truncate text-[13px] font-medium">{g.title}</span>
                </div>
                {g.thread_type !== 'community_announce' && (
                  <button type="button" onClick={() => handleRemoveGroup(g.id, g.title)} className="rounded-full p-1 text-zinc-400 hover:text-rose-400">
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      );
    }

    if (subView === 'settings') {
      return (
        <div className="flex flex-1 min-h-0 flex-col p-4 space-y-4">
          <div className="flex items-center gap-3">
            <button type="button" onClick={() => setSubView('home')} className="rounded-full p-1.5 hover:bg-white/10"><ArrowLeft className="h-5 w-5" /></button>
            <h2 className="text-[17px] font-bold">Pengaturan komunitas</h2>
          </div>
          <p className="text-[11.5px] font-semibold text-zinc-400">Izin komunitas</p>
          <button type="button" onClick={() => setPermModal('add')} className="w-full rounded-xl px-2 py-2.5 text-left hover:bg-white/5">
            <p className="text-[14px] font-medium">Siapa yang dapat menambah anggota baru</p>
            <p className="text-[12px] text-zinc-400">{active.allow_member_add ? 'Semua orang' : 'Hanya admin'}</p>
          </button>
          <button type="button" onClick={() => setPermModal('groups')} className="w-full rounded-xl px-2 py-2.5 text-left hover:bg-white/5">
            <p className="text-[14px] font-medium">Siapa yang dapat menambah grup baru</p>
            <p className="text-[12px] text-zinc-400">{active.allow_member_groups ? 'Semua orang' : 'Hanya admin'}</p>
          </button>
          {permModal && (
            <div onClick={() => setPermModal(null)} className="fixed inset-0 z-[80] flex items-end justify-center bg-black/65">
              <div onClick={(e) => e.stopPropagation()} className="w-full max-w-md rounded-t-3xl bg-[#1f272b] p-5 space-y-3 text-white">
                <h3 className="text-[15px] font-bold text-center">{permModal === 'add' ? 'Tambah anggota baru' : 'Tambah grup baru'}</h3>
                {([
                  { val: true, label: 'Semua orang' },
                  { val: false, label: 'Hanya admin' },
                ] as const).map((opt) => {
                  const selected = permModal === 'add' ? Boolean(active.allow_member_add) === opt.val : Boolean(active.allow_member_groups) === opt.val;
                  return (
                    <button
                      key={opt.label}
                      type="button"
                      onClick={async () => {
                        await api(`/api/communities/${active.id}`, {
                          method: 'PATCH',
                          body: JSON.stringify(permModal === 'add' ? { allow_member_add: opt.val } : { allow_member_groups: opt.val }),
                        });
                        setPermModal(null);
                        onRefresh();
                      }}
                      className="flex w-full items-center justify-between rounded-xl px-3 py-2.5 hover:bg-white/5"
                    >
                      <span className="text-[14px]">{opt.label}</span>
                      <span className={`h-4 w-4 rounded-full border-2 ${selected ? 'border-[#21c063] bg-[#21c063]' : 'border-zinc-500'}`} />
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      );
    }

    if (subView === 'info') {
      return (
        <div className="flex flex-1 min-h-0 flex-col p-4 space-y-4 overflow-y-auto">
          <div className="flex items-center gap-3">
            <button type="button" onClick={() => setSubView('home')} className="rounded-full p-1.5 hover:bg-white/10"><ArrowLeft className="h-5 w-5" /></button>
            <h2 className="text-[17px] font-bold">Info komunitas</h2>
          </div>
          <div className="flex flex-col items-center text-center py-3">
            <Avatar initials={active.initials} gradient={active.avatar_gradient} size="xl" />
            <p className="mt-3 text-[18px] font-bold">{active.name}</p>
            <p className="text-[12px] text-zinc-400">Komunitas · {active.groups.length} grup</p>
            <p className="mt-2 max-w-xs text-[12.5px] text-zinc-300">{active.description}</p>
          </div>
          <div className="space-y-1 border-t border-white/10 pt-3">
            <button type="button" onClick={() => setSubView('manage')} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-[14px] hover:bg-white/5">
              <Users className="h-4 w-4 text-zinc-400" /> Kelola grup
            </button>
            <button type="button" onClick={() => setSubView('settings')} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-[14px] hover:bg-white/5">
              <Settings className="h-4 w-4 text-zinc-400" /> Pengaturan komunitas
            </button>
            <button type="button" onClick={() => setDeactivateConfirm(true)} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-[14px] text-rose-400 hover:bg-rose-500/10">
              <Trash2 className="h-4 w-4" /> Nonaktifkan komunitas
            </button>
          </div>
          {deactivateConfirm && (
            <div className="fixed inset-0 z-[82] flex items-center justify-center bg-black/75 p-4">
              <div className="w-full max-w-xs rounded-2xl bg-[#1f272b] p-5 space-y-3 text-white">
                <h3 className="text-[15px] font-bold">Nonaktifkan "{active.name}"?</h3>
                <p className="text-[12px] text-zinc-400">Grup di dalamnya akan dipisahkan dari komunitas tetapi tetap bisa dipakai.</p>
                <div className="flex justify-end gap-3 pt-2">
                  <button type="button" onClick={() => setDeactivateConfirm(false)} className="px-3 py-1.5 text-[12.5px] font-semibold text-[#21c063]">Batal</button>
                  <button type="button" onClick={handleDeactivate} className="rounded-full bg-rose-500 px-4 py-1.5 text-[12.5px] font-bold text-white">Nonaktifkan</button>
                </div>
              </div>
            </div>
          )}
        </div>
      );
    }

    return (
      <div className="flex flex-1 min-h-0 flex-col overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-white/[0.08]">
          <div className="flex items-center gap-2.5 min-w-0">
            <button type="button" onClick={() => onSelectCommunity(null)} className="rounded-full p-1 hover:bg-white/10"><ArrowLeft className="h-5 w-5" /></button>
            <Avatar initials={active.initials} gradient={active.avatar_gradient} size="sm" />
            <div className="min-w-0 leading-tight">
              <p className="truncate text-[15px] font-bold">{active.name}</p>
              <p className="text-[11px] text-zinc-400">Komunitas · {active.groups.length} grup</p>
            </div>
          </div>
          <div className="relative">
            <button type="button" onClick={() => setMenuOpen((v) => !v)} className="rounded-full p-2 hover:bg-white/10"><MoreVertical className="h-5 w-5" /></button>
            {menuOpen && (
              <div className="absolute right-0 top-10 z-30 w-48 rounded-2xl border border-white/10 bg-[#1f272b] py-1.5 shadow-2xl">
                <button type="button" onClick={() => { setMenuOpen(false); setSubView('info'); }} className="w-full px-4 py-2 text-left text-[13px] hover:bg-white/10">Info komunitas</button>
                <button type="button" onClick={() => { setMenuOpen(false); setSubView('settings'); }} className="w-full px-4 py-2 text-left text-[13px] hover:bg-white/10">Pengaturan komunitas</button>
              </div>
            )}
          </div>
        </div>
        <div className="flex-1 overflow-y-auto p-3 space-y-1.5">
          <p className="px-2 text-[11.5px] font-semibold text-zinc-400">Grup Anda</p>
          {active.groups.map((g) => (
            <button
              key={g.id}
              type="button"
              onClick={() => onOpenGroupThread(g.id)}
              className="flex w-full items-center gap-3 rounded-2xl px-2.5 py-2.5 text-left hover:bg-white/[0.06]"
            >
              {g.thread_type === 'community_announce' ? (
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#103529] text-[#21c063]">
                  <Megaphone className="h-5 w-5" />
                </span>
              ) : (
                <Avatar initials={g.initials} gradient={g.avatar_gradient} size="sm" className="!h-11 !w-11" />
              )}
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <p className="truncate text-[14px] font-semibold">{g.title}</p>
                  {g.last_message && <span className="text-[11px] text-zinc-400">{formatClock(g.last_message.created_at)}</span>}
                </div>
                <p className="truncate text-[12px] text-zinc-400">{g.last_message?.body || g.description}</p>
              </div>
            </button>
          ))}
        </div>
        <div className="p-4">
          <button type="button" onClick={() => setSubView('manage')} className="flex w-full items-center justify-center gap-1.5 rounded-full bg-[#21c063] py-2.5 text-[13px] font-bold text-[#0b1014]">
            <Plus className="h-4 w-4 stroke-[2.5]" /> Tambah grup
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-1 min-h-0 flex-col overflow-hidden">
      <div className="flex items-center justify-between px-4 pt-4 pb-3">
        <h2 className="text-[21px] font-bold tracking-tight">Komunitas</h2>
        <button type="button" onClick={() => setCreating(true)} className="rounded-full p-2 text-zinc-300 hover:bg-white/10" title="Komunitas baru">
          <Plus className="h-5 w-5" />
        </button>
      </div>
      <div className="flex-1 overflow-y-auto px-3 pb-24 space-y-4">
        {communities.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-4 py-12 text-center space-y-4">
            <div className="flex h-28 w-28 items-center justify-center rounded-3xl bg-[#d8fcd2]/90 text-[#0b141a] shadow-lg">
              <Users className="h-14 w-14" />
            </div>
            <h3 className="text-[18px] font-bold">Tetap terhubung dengan komunitas</h3>
            <p className="max-w-xs text-[12.5px] leading-relaxed text-zinc-400">
              Komunitas menyatukan anggota dalam grup berbasis topik dan memudahkan pengiriman pengumuman admin.
            </p>
            <button type="button" onClick={() => setCreating(true)} className="w-full max-w-xs rounded-full bg-[#21c063] py-2.5 text-[13.5px] font-bold text-[#0b1014]">
              Mulai komunitas Anda
            </button>
          </div>
        ) : (
          <div className="space-y-2">
            <button type="button" onClick={() => setCreating(true)} className={`flex w-full items-center gap-3 rounded-2xl px-2.5 py-2.5 text-left ${isDark ? 'hover:bg-white/5' : 'hover:bg-zinc-100'}`}>
              <span className="relative flex h-12 w-12 items-center justify-center rounded-2xl bg-[#2a343b] text-zinc-200">
                <Users className="h-6 w-6" />
                <span className="absolute -right-1 -bottom-1 flex h-5 w-5 items-center justify-center rounded-full bg-[#21c063] text-[#0b1014] ring-2 ring-[#0b1014]">
                  <Plus className="h-3 w-3 stroke-[3]" />
                </span>
              </span>
              <span className="text-[14.5px] font-semibold">Komunitas baru</span>
            </button>
            {communities.map((c) => (
              <div key={c.id} className={`overflow-hidden rounded-2xl border ${isDark ? 'border-white/[0.06] bg-[#131a1f]' : 'border-zinc-200 bg-zinc-50'}`}>
                <button type="button" onClick={() => onSelectCommunity(c.id)} className="flex w-full items-center gap-3 px-3 py-3 text-left border-b border-white/[0.06] hover:bg-white/5">
                  <Avatar initials={c.initials} gradient={c.avatar_gradient} size="sm" className="!h-10 !w-10 !rounded-xl" />
                  <span className="truncate text-[15px] font-bold">{c.name}</span>
                </button>
                {c.groups.slice(0, 2).map((g) => (
                  <button key={g.id} type="button" onClick={() => onOpenGroupThread(g.id)} className="flex w-full items-center gap-3 px-3 py-2.5 text-left hover:bg-white/5">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#103529] text-[#21c063]">
                      {g.thread_type === 'community_announce' ? <Megaphone className="h-4 w-4" /> : <MessageSquare className="h-4 w-4" />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-semibold">{g.title}</p>
                      <p className="truncate text-[11.5px] text-zinc-400">{g.last_message?.body || g.description}</p>
                    </div>
                  </button>
                ))}
                <button type="button" onClick={() => onSelectCommunity(c.id)} className="flex w-full items-center gap-2 px-4 py-2 text-[12px] text-zinc-400 hover:bg-white/5">
                  <ChevronRight className="h-3.5 w-3.5" /> Lihat semua
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

/* ── 8) Calls Tab View (4 Quick Buttons, Recent Call Logs, Active Overlay) ── */
export const CallsTabView: React.FC<{
  calls: CallLogItem[];
  personas: Persona[];
  isDark: boolean;
  isMobile: boolean;
  onStartCall: (target: { display_name: string; initials: string; avatar_gradient: string; call_type: 'voice' | 'video'; thread_id?: string | null; persona_id?: string | null }) => void;
  onRefresh: () => void;
  onNotify?: (msg: string) => void;
}> = ({ calls, personas, isDark, isMobile, onStartCall, onRefresh, onNotify }) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const [mode, setMode] = useState<'list' | 'keypad' | 'favs' | 'schedule'>('list');
  const [dial, setDial] = useState('');
  const [schedName, setSchedName] = useState('');

  async function clearLog() {
    setMenuOpen(false);
    await api('/api/calls', { method: 'DELETE' });
    onRefresh();
    onNotify?.('Log panggilan dibersihkan.');
  }

  return (
    <div className="relative flex flex-1 min-h-0 flex-col overflow-hidden">
      <div className="flex items-center justify-between px-4 pt-4 pb-3">
        <h2 className="text-[21px] font-bold tracking-tight">Panggilan</h2>
        <div className="relative flex items-center gap-1">
          <button type="button" onClick={() => setMenuOpen((v) => !v)} className="rounded-full p-2 text-zinc-300 hover:bg-white/10">
            <MoreVertical className="h-[19px] w-[19px]" />
          </button>
          {menuOpen && (
            <div className={`absolute right-0 top-10 z-30 w-48 rounded-2xl border py-1.5 shadow-2xl ${isDark ? 'border-white/10 bg-[#1f272b] text-white' : 'border-zinc-200 bg-white text-zinc-900'}`}>
              <button type="button" onClick={clearLog} className="w-full px-4 py-2 text-left text-[13px] hover:bg-white/10">Hapus log panggilan</button>
              <button type="button" onClick={() => { setMenuOpen(false); setMode('schedule'); }} className="w-full px-4 py-2 text-left text-[13px] hover:bg-white/10">Jadwalkan panggilan</button>
            </div>
          )}
        </div>
      </div>

      {/* 4 Circular Quick Buttons */}
      <div className="grid grid-cols-4 gap-2 px-4 pb-4">
        {([
          { id: 'list', label: 'Panggil', icon: Phone },
          { id: 'schedule', label: 'Jadwal', icon: Calendar },
          { id: 'keypad', label: 'Keypad', icon: QrCode },
          { id: 'favs', label: 'Favorit', icon: Heart },
        ] as const).map((b) => {
          const Icon = b.icon;
          const active = mode === b.id;
          return (
            <button key={b.id} type="button" onClick={() => setMode(b.id)} className="flex flex-col items-center gap-1.5">
              <span className={`flex h-12 w-12 items-center justify-center rounded-full transition ${active ? 'bg-[#103529] text-[#21c063]' : isDark ? 'bg-[#1f272b] text-zinc-200' : 'bg-zinc-200 text-zinc-700'}`}>
                <Icon className="h-5 w-5" />
              </span>
              <span className="text-[11px] font-medium text-zinc-300">{b.label}</span>
            </button>
          );
        })}
      </div>

      <div className="flex-1 overflow-y-auto px-3 pb-24">
        {mode === 'keypad' && (
          <div className="mx-auto max-w-[260px] space-y-4 py-2 text-center">
            <div className="flex h-12 items-center justify-center gap-2 rounded-2xl bg-[#1f272b] px-3 text-xl font-bold tracking-widest">
              <span className="truncate">{dial || '+62...'}</span>
              {dial && (
                <button type="button" onClick={() => setDial((d) => d.slice(0, -1))} className="text-zinc-400">
                  <Delete className="h-5 w-5" />
                </button>
              )}
            </div>
            <div className="grid grid-cols-3 gap-2">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '0', '#'].map((k) => (
                <button key={k} type="button" onClick={() => setDial((d) => d + k)} className="rounded-2xl bg-[#1f272b] py-3 text-lg font-bold hover:bg-white/10 active:scale-95">
                  {k}
                </button>
              ))}
            </div>
            <button
              type="button"
              disabled={!dial}
              onClick={() => onStartCall({ display_name: dial, initials: '#', avatar_gradient: 'from-emerald-700 to-teal-950', call_type: 'voice' })}
              className="mx-auto flex h-13 w-13 items-center justify-center rounded-full bg-[#21c063] text-[#0b1014] disabled:opacity-40"
            >
              <Phone className="h-5 w-5" />
            </button>
          </div>
        )}

        {mode === 'schedule' && (
          <div className="space-y-3 px-2">
            <p className="text-[13px] font-bold">Jadwalkan panggilan simulasi</p>
            <input value={schedName} onChange={(e) => setSchedName(e.target.value)} placeholder="Nama kontak / topik" className="w-full rounded-xl bg-[#1f272b] px-3.5 py-2.5 text-[13px] outline-none" />
            <button
              type="button"
              disabled={!schedName.trim()}
              onClick={async () => {
                await api('/api/calls', {
                  method: 'POST',
                  body: JSON.stringify({ display_name: schedName.trim(), call_type: 'voice', direction: 'outgoing', status: 'scheduled', scheduled_at: Date.now() + 3_600_000 }),
                });
                setSchedName('');
                setMode('list');
                onRefresh();
                onNotify?.('Panggilan dijadwalkan.');
              }}
              className="w-full rounded-full bg-[#21c063] py-2.5 text-xs font-bold text-[#0b1014] disabled:opacity-40"
            >
              Simpan Jadwal
            </button>
          </div>
        )}

        {mode === 'favs' && (
          <div className="space-y-1">
            {personas.filter((p) => p.id !== 'dopamind_ai').slice(0, 6).map((p) => (
              <div key={p.id} className="flex items-center justify-between rounded-2xl px-2.5 py-2 hover:bg-white/5">
                <div className="flex items-center gap-3 min-w-0">
                  <Avatar initials={p.initials} gradient={p.avatar_gradient} size="sm" />
                  <p className="truncate text-[13.5px] font-semibold">{p.display_name}</p>
                </div>
                <div className="flex items-center gap-1">
                  <button type="button" onClick={() => onStartCall({ display_name: p.display_name, initials: p.initials, avatar_gradient: p.avatar_gradient, call_type: 'voice', persona_id: p.id })} className="rounded-full p-2 hover:bg-white/10"><Phone className="h-4 w-4 text-[#21c063]" /></button>
                  <button type="button" onClick={() => onStartCall({ display_name: p.display_name, initials: p.initials, avatar_gradient: p.avatar_gradient, call_type: 'video', persona_id: p.id })} className="rounded-full p-2 hover:bg-white/10"><Video className="h-4 w-4 text-[#21c063]" /></button>
                </div>
              </div>
            ))}
          </div>
        )}

        {mode === 'list' && (
          <div className="space-y-1">
            <p className="px-2 pb-1 text-[13px] font-bold">Terbaru</p>
            {calls.length === 0 ? (
              <p className="py-12 text-center text-xs text-zinc-500">Belum ada riwayat panggilan.</p>
            ) : calls.map((c) => {
              const missed = c.status === 'missed';
              return (
                <div key={c.id} className="flex items-center justify-between rounded-2xl px-2.5 py-2.5 hover:bg-white/[0.05]">
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar initials={c.initials} gradient={c.avatar_gradient} size="md" className="!h-11 !w-11" />
                    <div className="min-w-0">
                      <p className={`truncate text-[14px] font-semibold ${missed ? 'text-rose-400' : ''}`}>{c.display_name}</p>
                      <p className="flex items-center gap-1 text-[12px] text-zinc-400">
                        {missed ? <PhoneMissed className="h-3.5 w-3.5 text-rose-400" /> : c.direction === 'incoming' ? <PhoneIncoming className="h-3.5 w-3.5 text-[#21c063]" /> : <PhoneOutgoing className="h-3.5 w-3.5 text-[#21c063]" />}
                        <span>{c.status === 'scheduled' ? 'Terjadwal' : timeAgo(c.created_at)}</span>
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onStartCall({ display_name: c.display_name, initials: c.initials, avatar_gradient: c.avatar_gradient, call_type: c.call_type, thread_id: c.thread_id, persona_id: c.persona_id })}
                    className="rounded-full p-2 hover:bg-white/10"
                    title="Panggil ulang"
                  >
                    {c.call_type === 'video' ? <Video className="h-5 w-5 text-zinc-200" /> : <Phone className="h-5 w-5 text-zinc-200" />}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {isMobile && (
        <button
          type="button"
          onClick={() => setMode('favs')}
          className="fixed right-5 bottom-[calc(5.2rem+var(--dm-safe-bottom))] z-30 flex h-13 w-13 items-center justify-center rounded-2xl bg-[#21c063] text-[#0b1014] shadow-xl active:scale-95"
          title="Panggilan baru"
        >
          <PhoneCall className="h-6 w-6" />
        </button>
      )}
    </div>
  );
};

/* ── Simulated Call Overlay ───────────────────────────────────────────── */
export const ActiveCallOverlay: React.FC<{
  call: { display_name: string; initials: string; avatar_gradient: string; call_type: 'voice' | 'video' } | null;
  onEnd: (durationSec: number) => void;
}> = ({ call, onEnd }) => {
  const [sec, setSec] = useState(0);
  const [muted, setMuted] = useState(false);

  useEffect(() => {
    if (!call) { setSec(0); return; }
    const id = window.setInterval(() => setSec((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [call]);

  if (!call) return null;
  const mm = String(Math.floor(sec / 60)).padStart(2, '0');
  const ss = String(sec % 60).padStart(2, '0');

  return (
    <div className="anim-fade-in fixed inset-0 z-[90] flex flex-col items-center justify-between bg-gradient-to-b from-[#0f1d24] via-[#0b141a] to-black p-8 pt-safe pb-safe text-white">
      <div className="text-center space-y-1">
        <p className="text-xs font-semibold uppercase tracking-widest text-[#21c063]">
          {call.call_type === 'video' ? 'Panggilan Video (Simulasi)' : 'Panggilan Suara (Simulasi)'}
        </p>
        <p className="text-2xl font-bold">{call.display_name}</p>
        <p className="text-sm tabular-nums text-white/70">{sec < 2 ? 'Memanggil...' : `${mm}:${ss}`}</p>
      </div>
      <Avatar initials={call.initials} gradient={call.avatar_gradient} size="xl" className="!h-32 !w-32 !text-4xl shadow-2xl ring-4 ring-[#21c063]/30" />
      <div className="flex items-center gap-6">
        <button type="button" onClick={() => setMuted((m) => !m)} className={`flex h-14 w-14 items-center justify-center rounded-full ${muted ? 'bg-white text-black' : 'bg-white/15 text-white'}`}>
          {muted ? <VolumeX className="h-6 w-6" /> : <Volume2 className="h-6 w-6" />}
        </button>
        <button type="button" onClick={() => onEnd(sec)} className="flex h-16 w-16 items-center justify-center rounded-full bg-rose-500 text-white shadow-xl active:scale-95">
          <PhoneOff className="h-7 w-7" />
        </button>
      </div>
    </div>
  );
};

/* ── 9) WhatsApp 2026 Settings View ("Juga dari Dopamind") ─────────────── */
export const ChatarsisSettingsView: React.FC<{
  state: AppStateOverview;
  isDark: boolean;
  onBack: () => void;
  onToggleTheme: () => void;
  onOpenCommand: (tab?: 'mcp' | 'telemetry' | 'personas' | 'settings') => void;
  onSwitchApp: (app: AppKey) => void;
  onOpenDopamindAi: () => void;
}> = ({ state, isDark, onBack, onToggleTheme, onOpenCommand, onSwitchApp, onOpenDopamindAi }) => {
  const [mood, setMood] = useState('Ada kabar apa?');
  const rows = [
    { icon: KeyRound, title: 'Akun', desc: 'Profil lokal & kontrol data', action: () => onOpenCommand('settings') },
    { icon: Lock, title: 'Privasi', desc: 'Tersimpan 100% lokal di perangkat', action: () => onOpenCommand('settings') },
    { icon: List, title: 'Daftar', desc: 'Kelola persona & filter chat', action: () => onOpenCommand('personas') },
    { icon: MessageSquare, title: 'Chat', desc: 'Tema obrolan & riwayat', action: onBack },
    { icon: Palette, title: 'Tampilan', desc: isDark ? 'Mode Gelap aktif (ketuk untuk ubah)' : 'Mode Terang aktif (ketuk untuk ubah)', action: onToggleTheme },
    { icon: Radio, title: 'Siaran', desc: 'Kelola saluran topik lokal', action: onBack },
    { icon: Calendar, title: 'Acara', desc: 'Lihat jadwal pesan & acara', badge: 'Baru', action: onBack },
    { icon: Bell, title: 'Notifikasi', desc: 'Suara & penanda belum dibaca', action: () => onOpenCommand('settings') },
    { icon: Globe, title: 'Bahasa aplikasi', desc: 'Bahasa Indonesia', action: () => {} },
    { icon: HelpCircle, title: 'Pusat Kontrol', desc: 'OmniRoute, MCP, Token & Evaluasi', action: () => onOpenCommand('mcp') },
  ];

  return (
    <div className={`flex flex-1 min-h-0 flex-col overflow-hidden ${isDark ? 'bg-[#0b1014] text-white' : 'bg-white text-zinc-900'}`}>
      <div className="flex items-center justify-between px-4 pt-safe py-3 border-b border-white/[0.08]">
        <div className="flex items-center gap-3 min-w-0">
          <button type="button" onClick={onBack} className="rounded-full p-1.5 hover:bg-white/10"><ArrowLeft className="h-5 w-5" /></button>
          <p className="truncate text-[17px] font-bold">{state.user_profile.display_name}</p>
        </div>
        <button type="button" onClick={() => onOpenCommand('settings')} className="rounded-full p-2 hover:bg-white/10" title="Edit profil">
          <Pencil className="h-4 w-4 text-zinc-300" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-4 pb-10 space-y-5">
        <div className="flex flex-col items-center pt-5 text-center space-y-2.5">
          <input
            value={mood}
            onChange={(e) => setMood(e.target.value)}
            className="rounded-full bg-[#1f272b] px-4 py-1 text-center text-[11.5px] text-zinc-200 outline-none"
          />
          <Avatar initials={state.user_profile.avatar_initials} gradient={state.user_profile.avatar_color} size="xl" className="!h-22 !w-22 !text-2xl" />
          <p className="text-[18px] font-bold">{state.user_profile.display_name}</p>
          <p className="max-w-xs text-[12px] text-zinc-400">{state.user_profile.bio}</p>
        </div>

        <div className="space-y-1">
          {rows.map((r) => {
            const Icon = r.icon;
            return (
              <button
                key={r.title}
                type="button"
                onClick={r.action}
                className="flex w-full items-center gap-4 rounded-2xl px-2.5 py-2.5 text-left transition hover:bg-white/[0.06]"
              >
                <Icon className="h-5 w-5 shrink-0 text-zinc-400" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="text-[14px] font-medium">{r.title}</span>
                    {r.badge && <span className="rounded-full bg-[#103529] px-1.5 py-[1px] text-[9.5px] font-bold text-[#21c063]">{r.badge}</span>}
                  </div>
                  <p className="truncate text-[11.5px] text-zinc-400">{r.desc}</p>
                </div>
              </button>
            );
          })}
        </div>

        <div className="border-t border-white/10 pt-4 space-y-3">
          <p className="text-[11.5px] font-semibold text-zinc-400">Juga dari Dopamind</p>
          <div className="grid grid-cols-4 gap-2 text-center">
            {([
              { label: 'Miragram', icon: Camera, action: () => onSwitchApp('miragram') },
              { label: 'TikToxin', icon: Film, action: () => onSwitchApp('tiktoxin') },
              { label: 'Dopamind AI', icon: Sparkles, action: onOpenDopamindAi },
              { label: 'Evaluasi', icon: BarChart3, action: () => onOpenCommand('telemetry') },
            ] as const).map((item) => {
              const Icon = item.icon;
              return (
                <button key={item.label} type="button" onClick={item.action} className="flex flex-col items-center gap-1.5">
                  <span className="flex h-12 w-12 items-center justify-center rounded-full border border-white/15 bg-[#1f272b] text-white hover:bg-white/10">
                    <Icon className="h-5 w-5" />
                  </span>
                  <span className="text-[11px] text-zinc-300">{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
