import React, { useEffect, useMemo, useState } from 'react';
import {
  Home, LayoutGrid, Activity, Sparkles, Cpu, Settings, Search,
  Play, ShieldCheck, Mic, Film, MessageCircle, Camera, Sun, Moon, ArrowRight, UserPen, HardDrive, Wifi, Copy, Check,
} from 'lucide-react';
import type { AiEngine, AppKey, AppStateOverview, ChatThread, NotificationItem, Post } from '../../lib/types';
import { DopamindLogo } from './DopamindLogo';
import { Avatar } from './Avatar';
import { heatColor, heatLabel, timeAgo } from '../../lib/api';
import { copyTextSafe, isAndroidClient, openAndroidServerSettings, useIsMobile } from '../../lib/platform';

interface LauncherHubProps {
  state: AppStateOverview;
  tiktoxinPosts: Post[];
  miragramPosts: Post[];
  threads: ChatThread[];
  notifications: NotificationItem[];
  onLaunchApp: (app: AppKey, threadId?: string) => void;
  onOpenCommand: (tab?: 'mcp' | 'telemetry' | 'personas' | 'settings') => void;
  onOpenUpload?: () => void;
  onOpenProfileEdit: () => void;
  onOpenWrapped: () => void;
  onToggleTheme: () => void;
  onSwitchAiEngine: (engine: AiEngine) => void;
}

/**
 * First-screen desktop launcher hub inspired by Google Play Games on PC:
 * full Light & Dark mode support, real Koleksi library view, smooth GPU motion.
 */
export const LauncherHub: React.FC<LauncherHubProps> = ({
  state,
  tiktoxinPosts,
  miragramPosts,
  threads,
  notifications,
  onLaunchApp,
  onOpenCommand,
  onOpenUpload,
  onOpenProfileEdit,
  onOpenWrapped,
  onToggleTheme,
  onSwitchAiEngine,
}) => {
  const [query, setQuery] = useState('');
  const [view, setView] = useState<'home' | 'library'>('home');
  const [libraryFilter, setLibraryFilter] = useState<'all' | 'tiktoxin' | 'miragram' | 'saved'>('all');
  const [checkInMood, setCheckInMood] = useState('tenang');
  const [checkInNote, setCheckInNote] = useState('');
  const [checkInTama, setCheckInTama] = useState(false);
  const [checkInSaved, setCheckInSaved] = useState('');
  const [lanInfo, setLanInfo] = useState<{ lan_ip: string | null; port: number } | null>(null);
  const [copiedLan, setCopiedLan] = useState(false);
  const androidMode = isAndroidClient();
  const isMobile = useIsMobile();
  const [libStats, setLibStats] = useState<{
    cap_per_app_bytes: number;
    cap_total_bytes: number;
    total_bytes: number;
    apps: { tiktoxin: { bytes: number; files: number }; miragram: { bytes: number; files: number }; chatarsis: { bytes: number; files: number }; audio: { bytes: number; files: number } };
  } | null>(null);
  const [backupUploading, setBackupUploading] = useState(false);
  const backupFileRef = React.useRef<HTMLInputElement>(null);
  const isDark = state.theme === 'dark';

  useEffect(() => {
    if (!androidMode) {
      fetch('/api/library/stats').then((r) => r.json()).then(setLibStats).catch(() => {});
      fetch('/api/network-info').then((r) => r.json()).then(setLanInfo).catch(() => {});
    }
  }, [view, tiktoxinPosts.length, miragramPosts.length, androidMode]);

  const ttUnread = notifications.filter((n) => n.app === 'tiktoxin' && !n.read).length;
  const igUnread = notifications.filter((n) => n.app === 'miragram' && !n.read).length;

  const allPosts = useMemo(
    () => [...tiktoxinPosts, ...miragramPosts].sort((a, b) => b.created_at - a.created_at),
    [tiktoxinPosts, miragramPosts]
  );

  const recentFeed = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = allPosts.filter((p) => {
      if (view === 'library') {
        if (libraryFilter === 'tiktoxin' && p.app !== 'tiktoxin') return false;
        if (libraryFilter === 'miragram' && p.app !== 'miragram') return false;
        if (libraryFilter === 'saved' && !p.saved) return false;
      }
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.caption.toLowerCase().includes(q) ||
        p.domain_label.toLowerCase().includes(q)
      );
    });
    return view === 'home' ? list.slice(0, 6) : list;
  }, [allPosts, query, view, libraryFilter]);

  const groupThreads = useMemo(
    () => threads.filter((t) => t.kind === 'group').slice(0, 5),
    [threads]
  );

  const surfaceCls = isDark
    ? 'border-white/10 bg-[#12151a] text-white'
    : 'border-zinc-200 bg-white text-zinc-900 shadow-sm';
  const mutedText = isDark ? 'text-zinc-400' : 'text-zinc-500';
  const bodyText = isDark ? 'text-zinc-300' : 'text-zinc-600';

  const appCards = [
    {
      id: 'tiktoxin' as AppKey,
      name: 'TikToxin',
      brand: 'tiktoxin' as const,
      subtitle: 'Video pendek, Explore 15 topik & reaksi cepat',
      stats: `${tiktoxinPosts.length} postingan`,
      badge: ttUnread,
      gradient: isDark
        ? 'from-[#E02424]/18 via-[#181615] to-[#0f0e0d]'
        : 'from-red-50 via-white to-white',
      border: 'hover:border-[#E02424]/60',
      accent: 'text-[#E02424]',
      btn: 'bg-[#E02424] text-white',
      icon: Film,
    },
    {
      id: 'chatarsis' as AppKey,
      name: 'Chatarsis',
      brand: 'chatarsis' as const,
      subtitle: 'Obrolan reflektif, 5 grup & voice note transkrip id-ID',
      stats: `${threads.length} ruang chat`,
      badge: state.counts.unread_by_app?.chatarsis ?? state.counts.unread_chats,
      gradient: isDark
        ? 'from-[#D95B26]/18 via-[#181513] to-[#0f0e0d]'
        : 'from-orange-50 via-white to-white',
      border: 'hover:border-[#D95B26]/60',
      accent: isDark ? 'text-[#E58E26]' : 'text-[#D95B26]',
      btn: 'bg-[#D95B26] text-white',
      icon: MessageCircle,
    },
    {
      id: 'miragram' as AppKey,
      name: 'Miragram',
      brand: 'miragram' as const,
      subtitle: 'Foto, story, DM & refleksi keseharian',
      stats: `${miragramPosts.length} unggahan`,
      badge: igUnread,
      gradient: isDark
        ? 'from-[#8F1D3A]/22 via-[#181416] to-[#0f0e0d]'
        : 'from-amber-50 via-white to-white',
      border: 'hover:border-[#D49B27]/60',
      accent: isDark ? 'text-[#D49B27]' : 'text-[#8F1D3A]',
      btn: 'bg-[#8F1D3A] text-white',
      icon: Camera,
    },
  ];

  const egoBadgeLight =
    state.avg_ego_heat >= 75
      ? 'border-rose-300 bg-rose-50 text-rose-700'
      : state.avg_ego_heat >= 50
        ? 'border-amber-300 bg-amber-50 text-amber-800'
        : 'border-emerald-300 bg-emerald-50 text-emerald-700';

  return (
    <div className={`flex h-full w-full min-h-0 overflow-hidden transition-colors duration-300 ${isDark ? 'bg-[#0b0d10] text-white' : 'bg-[#f4f6f8] text-zinc-900'}`}>
      {/* Left Vertical Rail (Desktop) */}
      {!isMobile && (
      <aside
        className={`flex w-[76px] shrink-0 flex-col items-center justify-between border-r py-5 transition-colors duration-300 ${
          isDark ? 'border-white/[0.07] bg-[#0f1216]' : 'border-zinc-200 bg-white'
        }`}
      >
        <div className="flex flex-col items-center gap-5">
          <button onClick={() => setView('home')} title="Dopamind Hub" className="anim-btn-press">
            <DopamindLogo brand="dopamind" size="md" isDark={isDark} />
          </button>

          <nav className="flex flex-col items-center gap-2">
            {[
              { id: 'home', label: 'Home', icon: Home, active: view === 'home', action: () => setView('home') },
              { id: 'library', label: 'Koleksi', icon: LayoutGrid, active: view === 'library', action: () => setView('library') },
              { id: 'ego', label: 'Cermin Ego', icon: Activity, active: false, action: () => onOpenCommand('telemetry') },
              { id: 'wrapped', label: 'Rekap 3D', icon: Sparkles, active: false, action: onOpenWrapped },
              { id: 'mcp', label: 'Antrian MCP', icon: Cpu, active: false, action: () => onOpenCommand('mcp'), badge: state.counts.pending_mcp },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  onClick={item.action}
                  title={item.label}
                  className={`anim-btn-press relative flex h-11 w-11 items-center justify-center rounded-xl transition ${
                    item.active
                      ? isDark
                        ? 'bg-[#21c063]/18 text-[#21c063]'
                        : 'bg-emerald-100 text-emerald-700'
                      : isDark
                        ? 'text-zinc-400 hover:bg-white/[0.07] hover:text-white'
                        : 'text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900'
                  }`}
                >
                  <Icon className="h-5 w-5" />
                  {item.badge ? (
                    <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#25f4ee] px-1 text-[9px] font-bold text-black">
                      {item.badge}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="flex flex-col items-center gap-2.5">
          <button
            onClick={onToggleTheme}
            title="Tema"
            className={`anim-btn-press flex h-10 w-10 items-center justify-center rounded-xl transition ${
              isDark ? 'text-zinc-400 hover:bg-white/[0.07] hover:text-white' : 'text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900'
            }`}
          >
            {isDark ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}
          </button>
          <button
            onClick={() => onOpenCommand('settings')}
            title="Pengaturan"
            className={`anim-btn-press flex h-10 w-10 items-center justify-center rounded-xl transition ${
              isDark ? 'text-zinc-400 hover:bg-white/[0.07] hover:text-white' : 'text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900'
            }`}
          >
            <Settings className="h-[18px] w-[18px]" />
          </button>
          <button onClick={onOpenProfileEdit} title="Edit profil lokal" className="anim-btn-press">
            <Avatar initials={state.user_profile.avatar_initials} gradient={state.user_profile.avatar_color} size="xs" className="!h-9 !w-9" />
          </button>
        </div>
      </aside>
      )}

      {/* Main Launcher Canvas */}
      <main className={`flex flex-1 min-w-0 min-h-0 flex-col overflow-y-auto overflow-x-hidden scroll-safe ${isMobile ? 'pt-safe px-3.5 pb-[calc(5.25rem+var(--dm-safe-bottom))]' : 'px-4 sm:px-6 lg:px-8 py-4 sm:py-6 pb-10'}`}>
        <div className="mx-auto w-full min-w-0 max-w-[1220px] space-y-6 sm:space-y-7">
          {/* Top Bar */}
          <header className="anim-slide-up flex flex-wrap items-center justify-between gap-4">
            <DopamindLogo
              brand="dopamind"
              size="sm"
              isDark={isDark}
              label="Dopamind"
              sublabel={`Halo, ${state.user_profile.display_name} · Ruang Simulasi Pribadi`}
            />

            <div
              className={`flex flex-1 max-w-md items-center gap-2.5 rounded-full border px-4 h-[42px] transition-colors ${
                isDark ? 'border-white/10 bg-[#15181e]' : 'border-zinc-300 bg-white shadow-sm'
              }`}
            >
              <Search className={`h-4 w-4 ${mutedText}`} />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Cari topik, postingan, atau obrolan..."
                className={`w-full bg-transparent text-sm outline-none ${isDark ? 'text-white placeholder-zinc-400' : 'text-zinc-900 placeholder-zinc-400'}`}
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div
                role="group"
                aria-label="Pilih mesin AI"
                className={`inline-flex items-center rounded-full border p-0.5 text-[11px] font-bold ${
                  isDark ? 'border-white/12 bg-black/40' : 'border-zinc-300 bg-zinc-100'
                }`}
              >
                <button
                  type="button"
                  aria-pressed={(state.ai_engine || 'omniroute') === 'omniroute'}
                  onClick={() => onSwitchAiEngine('omniroute')}
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 transition ${
                    (state.ai_engine || 'omniroute') === 'omniroute'
                      ? 'bg-[#D95B26] text-white shadow-sm'
                      : isDark
                        ? 'text-zinc-400 hover:text-white'
                        : 'text-zinc-600 hover:text-zinc-900'
                  }`}
                >
                  <Cpu className="h-3 w-3" /> OmniRoute
                </button>
                <button
                  type="button"
                  aria-pressed={state.ai_engine === 'antigravity'}
                  onClick={() => onSwitchAiEngine('antigravity')}
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 transition ${
                    state.ai_engine === 'antigravity'
                      ? 'bg-[#25f4ee] text-black shadow-sm'
                      : isDark
                        ? 'text-zinc-400 hover:text-white'
                        : 'text-zinc-600 hover:text-zinc-900'
                  }`}
                >
                  <Sparkles className="h-3 w-3" /> Antigravity
                </button>
              </div>
              <button
                onClick={onOpenProfileEdit}
                className={`anim-btn-press inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-semibold transition ${
                  isDark ? 'border-white/12 bg-white/[0.05] text-zinc-200 hover:bg-white/[0.1]' : 'border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-50'
                }`}
              >
                <UserPen className="h-3.5 w-3.5" /> Profil
              </button>
              {(state.max_streak || 0) > 0 && (
                <span className="hidden rounded-full border border-orange-400/40 bg-orange-500/15 px-3 py-1 text-[11px] font-bold text-orange-300 sm:inline-flex">
                  🔥 Streak {state.max_streak}h
                </span>
              )}
              <span className={`rounded-full border px-3 py-1 text-[11px] font-bold ${isDark ? heatColor(state.avg_ego_heat) : egoBadgeLight}`}>
                Ego {state.avg_ego_heat} · {heatLabel(state.avg_ego_heat)}
              </span>
              <span
                className={`hidden items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-medium sm:inline-flex ${
                  isDark ? 'border-white/10 bg-white/[0.04] text-zinc-300' : 'border-zinc-200 bg-white text-zinc-700'
                }`}
              >
                <ShieldCheck className="h-3.5 w-3.5 text-[#21c063]" /> Lokal & Privat
              </span>
            </div>
          </header>

          {view === 'home' ? (
            <div key="hub-home" className="anim-page-enter space-y-7">
              {/* Hero Spotlight Banner */}
              <section
                className={`relative overflow-hidden rounded-2xl border p-7 shadow-xl ${
                  isDark
                    ? 'border-white/10 bg-gradient-to-r from-[#111b1e] via-[#131722] to-[#1a131c]'
                    : 'border-zinc-200 bg-gradient-to-r from-emerald-50 via-white to-indigo-50'
                }`}
              >
                <div className="anim-float-slow pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-[#25f4ee]/15 blur-3xl" />
                <div className="anim-float-slow pointer-events-none absolute -bottom-24 left-1/3 h-64 w-64 rounded-full bg-[#4a5df9]/15 blur-3xl" style={{ animationDelay: '-4s' }} />
                <div className="relative flex flex-wrap items-end justify-between gap-6">
                  <div className="max-w-xl space-y-3">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold ${
                        isDark ? 'bg-white/[0.08] text-[#25f4ee]' : 'bg-emerald-100 text-emerald-800'
                      }`}
                    >
                      <Mic className="h-3.5 w-3.5" /> Voice Note id-ID · 42 Karakter · 15+ Topik
                    </span>
                    <h1 className="text-3xl font-black tracking-tight sm:text-4xl">
                      Cermin Realitas Harianmu
                    </h1>
                    <p className={`text-sm leading-relaxed ${bodyText}`}>
                      {state.user_profile.hobbies
                        ? `Aktif untuk minatmu (${state.user_profile.hobbies}). `
                        : ''}
                      Pilih ruang sosial lokalmu di bawah. Setiap postingan, story, atau pesan suara ditranskrip otomatis agar agent memahami konteks aslimu.
                    </p>
                    <div className="flex flex-wrap gap-2.5 pt-1">
                      <button
                        onClick={() => onLaunchApp('tiktoxin')}
                        className={`anim-btn-press inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-bold transition ${
                          isDark ? 'bg-white text-black hover:bg-zinc-200' : 'bg-zinc-900 text-white hover:bg-zinc-800'
                        }`}
                      >
                        <Play className="h-4 w-4 fill-current" /> Mulai di TikToxin
                      </button>
                      <button
                        onClick={onOpenWrapped}
                        className={`anim-btn-press inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-semibold transition ${
                          isDark ? 'border-white/15 bg-white/[0.07] text-white hover:bg-white/[0.12]' : 'border-zinc-300 bg-white text-zinc-900 hover:bg-zinc-50'
                        }`}
                      >
                        <Sparkles className="h-4 w-4 text-[#21c063]" /> Rekap 3D Mingguan
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-3 text-center">
                    {[
                      { val: allPosts.length, lbl: 'Postingan', clr: isDark ? 'text-white' : 'text-zinc-900' },
                      { val: threads.length, lbl: 'Ruang Chat', clr: isDark ? 'text-[#21c063]' : 'text-emerald-600' },
                      { val: state.counts.pending_mcp, lbl: 'Antrian MCP', clr: isDark ? 'text-[#25f4ee]' : 'text-indigo-600' },
                    ].map((s) => (
                      <div
                        key={s.lbl}
                        className={`rounded-2xl border px-4 py-3 backdrop-blur ${
                          isDark ? 'border-white/10 bg-black/35' : 'border-zinc-200 bg-white/85'
                        }`}
                      >
                        <p className={`text-2xl font-black ${s.clr}`}>{s.val}</p>
                        <p className={`text-[11px] ${mutedText}`}>{s.lbl}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </section>

              {/* Primary App Cards */}
              <section className="space-y-3.5">
                <div className="flex items-center justify-between">
                  <h2 className="text-lg font-bold tracking-tight">Aplikasi Kamu</h2>
                  <button
                    onClick={() => onOpenCommand('personas')}
                    className={`text-xs font-semibold transition ${isDark ? 'text-zinc-400 hover:text-white' : 'text-zinc-500 hover:text-zinc-900'}`}
                  >
                    Lihat 42 karakter →
                  </button>
                </div>
                <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                  {appCards.map((card, idx) => {
                    const Icon = card.icon;
                    return (
                      <button
                        key={card.id}
                        onClick={() => onLaunchApp(card.id)}
                        style={{ animationDelay: `${idx * 65}ms` }}
                        className={`anim-slide-up anim-card-lift group flex flex-col justify-between rounded-2xl border bg-gradient-to-br p-5 text-left ${
                          isDark ? 'border-white/10' : 'border-zinc-200 shadow-sm'
                        } ${card.gradient} ${card.border}`}
                      >
                        <div className="flex items-center gap-3">
                          <DopamindLogo brand={card.brand} size="lg" isDark={isDark} />
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="text-lg font-extrabold">{card.name}</span>
                              {card.badge > 0 && (
                                <span className="rounded-full bg-[#fe2c55] px-2 py-0.5 text-[10px] font-bold text-white">
                                  {card.badge}
                                </span>
                              )}
                            </div>
                            <span className={`inline-flex items-center gap-1 text-[11px] font-semibold ${card.accent}`}>
                              <Icon className="h-3 w-3" /> {card.stats}
                            </span>
                          </div>
                        </div>

                        <p className={`mt-4 text-xs leading-relaxed ${bodyText}`}>{card.subtitle}</p>

                        <div className="mt-5 flex items-center justify-between">
                          <span className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition group-hover:brightness-110 ${card.btn}`}>
                            Buka <ArrowRight className="h-3.5 w-3.5" />
                          </span>
                          <span className={`text-[11px] ${mutedText}`}>Siap dipakai</span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Bottom Split */}
              <section className="grid gap-5 lg:grid-cols-3">
                <div className="lg:col-span-2 space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-base font-bold tracking-tight">
                      {query.trim() ? `Hasil Pencarian (${recentFeed.length})` : 'Debat & Refleksi Terbaru'}
                    </h2>
                    <button onClick={() => setView('library')} className={`text-xs font-semibold ${mutedText} hover:underline`}>
                      Lihat semua ({allPosts.length})
                    </button>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {recentFeed.map((p, idx) => (
                      <button
                        key={p.id}
                        onClick={() => onLaunchApp(p.app)}
                        style={{ animationDelay: `${idx * 45}ms` }}
                        className={`anim-slide-up anim-card-lift flex flex-col justify-between rounded-2xl border p-4 text-left ${surfaceCls} ${isDark ? 'hover:border-white/25' : 'hover:border-zinc-400'}`}
                      >
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between text-[10.5px] font-semibold">
                            <span className={p.app === 'tiktoxin' ? 'text-[#fe2c55]' : isDark ? 'text-[#708dff]' : 'text-indigo-600'}>
                              {p.app === 'tiktoxin' ? 'TIKTOXIN' : 'MIRAGRAM'} · {p.domain_label}
                            </span>
                            <span className={mutedText}>{timeAgo(p.created_at)}</span>
                          </div>
                          <p className="line-clamp-1 text-sm font-bold">{p.title || p.caption}</p>
                          <p className={`line-clamp-2 text-xs ${mutedText}`}>{p.caption}</p>
                        </div>
                        <p className={`mt-3 text-[11px] ${mutedText}`}>
                          {p.comments_count} komentar · {p.views_count} tayangan
                        </p>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-3">
                  <h2 className="text-base font-bold tracking-tight">Grup Chat & Status AI</h2>
                  <div className={`rounded-2xl border p-3 space-y-1 ${surfaceCls}`}>
                    {groupThreads.map((g) => (
                      <button
                        key={g.id}
                        onClick={() => onLaunchApp('chatarsis', g.id)}
                        className={`anim-btn-press flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left transition ${isDark ? 'hover:bg-white/[0.06]' : 'hover:bg-zinc-100'}`}
                      >
                        <Avatar initials={g.initials} gradient={g.avatar_gradient} size="sm" />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-bold">{g.title}</p>
                          <p className={`truncate text-[11px] ${mutedText}`}>{g.description}</p>
                        </div>
                        {g.unread_count > 0 && (
                          <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-[#21c063] px-1 text-[10px] font-bold text-black">
                            {g.unread_count}
                          </span>
                        )}
                      </button>
                    ))}
                  </div>

                  <button
                    onClick={() => onOpenCommand('settings')}
                    className={`anim-card-lift flex w-full items-center justify-between rounded-2xl border p-4 text-left ${surfaceCls} hover:border-[#21c063]/50`}
                  >
                    <div className="space-y-0.5">
                      <p className="text-xs font-bold">Suara (id-ID) · MCP · OmniRoute</p>
                      <p className={`text-[11px] ${mutedText}`}>
                        MCP {state.last_mcp_heartbeat ? `aktif ${timeAgo(state.last_mcp_heartbeat)}` : 'siap dihubungkan'} · OmniRoute {state.llm_bridge.enabled ? 'aktif' : 'opsional'}
                      </p>
                    </div>
                    <ArrowRight className={`h-4 w-4 ${mutedText}`} />
                  </button>

                  {!androidMode && lanInfo?.lan_ip && (
                    <div className={`rounded-2xl border p-4 space-y-2 ${surfaceCls}`}>
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#25f4ee]">
                          <Wifi className="h-3.5 w-3.5" /> Koneksi HP Android (LAN)
                        </span>
                        <button
                          onClick={async () => {
                            await copyTextSafe(`http://${lanInfo.lan_ip}:${lanInfo.port}`);
                            setCopiedLan(true);
                            setTimeout(() => setCopiedLan(false), 1800);
                          }}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#25f4ee] px-2.5 py-0.5 text-[10px] font-bold text-black"
                        >
                          {copiedLan ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                          {copiedLan ? 'Disalin' : 'Salin'}
                        </button>
                      </div>
                      <p className={`text-[11px] leading-relaxed ${mutedText}`}>
                        Server aktif di Wi-Fi lokal:<br />
                        <code className="font-mono text-xs text-white">http://{lanInfo.lan_ip}:{lanInfo.port}</code>
                      </p>
                    </div>
                  )}

                  {/* 10-second Private Check-in straight into Cermin Ego */}
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const res = await fetch('/api/check-in', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ mood: checkInMood, note: checkInNote.trim(), share_to_tama: checkInTama }),
                      });
                      if (res.ok) {
                        setCheckInNote('');
                        setCheckInSaved('Tercatat ke Cermin Ego.');
                        window.setTimeout(() => setCheckInSaved(''), 2500);
                      }
                    }}
                    className={`rounded-2xl border p-4 space-y-2.5 ${surfaceCls}`}
                  >
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-bold">Check-in Cepat (10 detik)</p>
                      {checkInSaved && <span className="text-[10px] font-semibold text-[#21c063]">{checkInSaved}</span>}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {[
                        { id: 'pede_tinggi', label: 'Pede Tinggi' },
                        { id: 'fomo', label: 'FOMO' },
                        { id: 'kesal', label: 'Kesal' },
                        { id: 'capek', label: 'Capek' },
                        { id: 'tenang', label: 'Tenang' },
                      ].map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => setCheckInMood(m.id)}
                          className={`rounded-full border px-2.5 py-0.5 text-[10.5px] font-semibold transition ${
                            checkInMood === m.id
                              ? 'border-[#21c063] bg-[#21c063]/15 text-[#21c063]'
                              : isDark
                                ? 'border-white/10 text-zinc-400 hover:text-white'
                                : 'border-zinc-300 text-zinc-600'
                          }`}
                        >
                          {m.label}
                        </button>
                      ))}
                    </div>
                    <input
                      value={checkInNote}
                      onChange={(e) => setCheckInNote(e.target.value)}
                      placeholder="1 baris jujur soal hari ini (opsional)..."
                      className={`w-full rounded-xl border px-3 py-1.5 text-[11.5px] outline-none ${
                        isDark ? 'border-white/10 bg-black/35 text-white' : 'border-zinc-300 bg-zinc-50 text-zinc-900'
                      }`}
                    />
                    <div className="flex items-center justify-between gap-2">
                      <label className={`flex cursor-pointer items-center gap-1.5 text-[10.5px] ${mutedText}`}>
                        <input type="checkbox" checked={checkInTama} onChange={(e) => setCheckInTama(e.target.checked)} className="accent-[#21c063]" />
                        Kirim juga ke Tama
                      </label>
                      <button type="submit" className="rounded-lg bg-[#21c063] px-3 py-1 text-[11px] font-bold text-black hover:brightness-110">
                        Simpan
                      </button>
                    </div>
                  </form>
                </div>
              </section>
            </div>
          ) : (
            <div key="hub-library" className="anim-page-enter space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h1 className="text-2xl font-black tracking-tight">Koleksi Lintas Aplikasi</h1>
                  <p className={`text-xs ${mutedText}`}>Semua catatan, debat, dan unggahan tersimpan dari TikToxin & Miragram.</p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {([
                    { id: 'all', label: `Semua (${allPosts.length})` },
                    { id: 'tiktoxin', label: `TikToxin (${tiktoxinPosts.length})` },
                    { id: 'miragram', label: `Miragram (${miragramPosts.length})` },
                    { id: 'saved', label: `Tersimpan (${allPosts.filter((p) => p.saved).length})` },
                  ] as const).map((f) => (
                    <button
                      key={f.id}
                      onClick={() => setLibraryFilter(f.id)}
                      className={`anim-btn-press rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                        libraryFilter === f.id
                          ? 'bg-[#21c063] text-black'
                          : isDark
                            ? 'bg-white/[0.08] text-zinc-300 hover:bg-white/[0.14]'
                            : 'bg-zinc-200 text-zinc-700 hover:bg-zinc-300'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              {androidMode ? (
                <div className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-4 text-xs ${surfaceCls}`}>
                  <div className="space-y-0.5">
                    <p className="font-bold text-[#25f4ee]">Opsi B aktif · Terhubung ke Server Laptop</p>
                    <p className={mutedText}>Mode Android hanya menampilkan embed resmi TikTok/IG dan teks langsung dari server laptop.</p>
                  </div>
                  <div className="flex gap-2">
                    {onOpenUpload && (
                      <button
                        onClick={onOpenUpload}
                        className="rounded-xl bg-[#25f4ee] px-3 py-1.5 text-[11px] font-bold text-black"
                      >
                        + Link TikTok/IG
                      </button>
                    )}
                    <button
                      onClick={() => openAndroidServerSettings()}
                      className="rounded-xl border border-white/15 px-3 py-1.5 text-[11px] font-semibold"
                    >
                      Ganti Server
                    </button>
                  </div>
                </div>
              ) : libStats && (
                <div className={`rounded-2xl border p-4 ${surfaceCls}`}>
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 font-bold">
                      <HardDrive className="h-4 w-4 text-[#25f4ee]" /> Opsi B: Embed TikTok/IG (utama) · Opsi A: File Lokal Offline (cadangan, 3 GB/app)
                    </span>
                    <span className={`inline-flex items-center gap-2 font-semibold tabular-nums ${mutedText}`}>
                      <span>{(libStats.total_bytes / 1024 ** 2).toFixed(1)} MB / 9.0 GB</span>
                      {onOpenUpload && (
                        <button
                          onClick={onOpenUpload}
                          className="rounded-lg bg-[#25f4ee] px-2.5 py-0.5 text-[10px] font-bold text-black hover:brightness-110"
                        >
                          + Link TikTok/IG
                        </button>
                      )}
                      <input
                        ref={backupFileRef}
                        type="file"
                        accept="video/*,image/*"
                        className="hidden"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          e.target.value = '';
                          if (!file) return;
                          setBackupUploading(true);
                          try {
                            const fd = new FormData();
                            fd.append('app', libraryFilter === 'miragram' ? 'miragram' : 'tiktoxin');
                            fd.append('file', file);
                            await fetch('/api/library/upload-backup', { method: 'POST', body: fd });
                            const r = await fetch('/api/library/stats').then((x) => x.json()).catch(() => null);
                            if (r) setLibStats(r);
                          } finally {
                            setBackupUploading(false);
                          }
                        }}
                      />
                      <button
                        type="button"
                        disabled={backupUploading}
                        onClick={() => backupFileRef.current?.click()}
                        className="rounded-lg bg-[#21c063] px-2.5 py-0.5 text-[10px] font-bold text-black hover:brightness-110 disabled:opacity-50"
                      >
                        {backupUploading ? 'Mengunggah...' : '+ Upload MP4 Cadangan'}
                      </button>
                      <button
                        onClick={async () => {
                          await fetch('/api/library/import-local', { method: 'POST' }).catch(() => {});
                          const r = await fetch('/api/library/stats').then((x) => x.json()).catch(() => null);
                          if (r) setLibStats(r);
                        }}
                        className="rounded-lg border border-white/15 px-2 py-0.5 text-[10px] font-bold hover:bg-white/10"
                      >
                        Impor File Lokal
                      </button>
                    </span>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-3">
                    {([
                      { key: 'tiktoxin', label: 'TikToxin', bar: 'bg-[#fe2c55]', data: libStats.apps.tiktoxin },
                      { key: 'miragram', label: 'Miragram', bar: 'bg-[#4a5df9]', data: libStats.apps.miragram },
                      { key: 'chatarsis', label: 'Chatarsis Status', bar: 'bg-[#21c063]', data: libStats.apps.chatarsis },
                    ] as const).map((row) => {
                      const pct = Math.min(100, Math.max(row.data.bytes > 0 ? 2 : 0, (row.data.bytes / libStats.cap_per_app_bytes) * 100));
                      return (
                        <div key={row.key} className="space-y-1">
                          <div className="flex justify-between text-[11px]">
                            <span className="font-semibold">{row.label} ({row.data.files} video)</span>
                            <span className={mutedText}>{(row.data.bytes / 1024 ** 2).toFixed(1)} MB / 3 GB</span>
                          </div>
                          <div className={`h-1.5 w-full overflow-hidden rounded-full ${isDark ? 'bg-white/10' : 'bg-zinc-200'}`}>
                            <div className={`h-full rounded-full ${row.bar}`} style={{ width: `${pct}%` }} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {recentFeed.length === 0 ? (
                <div className={`rounded-2xl border border-dashed p-14 text-center text-sm ${mutedText} ${isDark ? 'border-white/15' : 'border-zinc-300'}`}>
                  Belum ada unggahan di kategori ini.
                </div>
              ) : (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {recentFeed.map((p, idx) => (
                    <button
                      key={p.id}
                      onClick={() => onLaunchApp(p.app)}
                      style={{ animationDelay: `${Math.min(idx * 35, 300)}ms` }}
                      className={`anim-slide-up anim-card-lift flex flex-col justify-between rounded-2xl border p-4 text-left ${surfaceCls}`}
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-[10.5px] font-semibold">
                          <span className={p.app === 'tiktoxin' ? 'text-[#fe2c55]' : isDark ? 'text-[#708dff]' : 'text-indigo-600'}>
                            {p.app === 'tiktoxin' ? 'TIKTOXIN' : 'MIRAGRAM'} · {p.domain_label}
                          </span>
                          <span className={mutedText}>{timeAgo(p.created_at)}</span>
                        </div>
                        <p className="line-clamp-1 text-sm font-bold">{p.title || p.caption}</p>
                        <p className={`line-clamp-3 text-xs ${mutedText}`}>{p.caption}</p>
                      </div>
                      <p className={`mt-3 text-[11px] ${mutedText}`}>
                        {p.comments_count} komentar · {p.views_count} tayangan
                      </p>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </main>

      {/* Mobile Bottom 4-Tab Bar */}
      {isMobile && (
        <nav
          className={`fixed bottom-0 left-0 right-0 z-40 flex items-center justify-around border-t pt-2 pb-safe backdrop-blur ${
            isDark ? 'border-white/10 bg-[#0f1216]/95 text-zinc-400' : 'border-zinc-200 bg-white/95 text-zinc-500'
          }`}
        >
          {[
            { id: 'home', label: 'Home', icon: Home, active: view === 'home', action: () => setView('home') },
            { id: 'library', label: 'Koleksi', icon: LayoutGrid, active: view === 'library', action: () => setView('library') },
            { id: 'ego', label: 'Cermin Ego', icon: Activity, active: false, action: () => onOpenCommand('telemetry') },
            { id: 'settings', label: 'Pengaturan', icon: Settings, active: false, action: () => onOpenCommand('settings') },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                onClick={item.action}
                className={`flex min-h-[44px] min-w-[56px] flex-col items-center justify-center gap-0.5 px-3 py-1 text-[10px] font-semibold ${
                  item.active ? 'text-[#E58E26]' : ''
                }`}
              >
                <Icon className="h-5 w-5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      )}
    </div>
  );
};
