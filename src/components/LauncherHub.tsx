import React, { useMemo, useState } from 'react';
import {
  Home, LayoutGrid, Activity, Sparkles, Cpu, Settings, Search,
  Play, ShieldCheck, Mic, Film, MessageCircle, Camera, Sun, Moon, ArrowRight,
} from 'lucide-react';
import type { AppKey, AppStateOverview, ChatThread, NotificationItem, Post } from '../lib/types';
import { DopamindLogo } from './DopamindLogo';
import { Avatar } from './Avatar';
import { heatColor, heatLabel, timeAgo } from '../lib/api';

interface LauncherHubProps {
  state: AppStateOverview;
  tiktoxinPosts: Post[];
  miragramPosts: Post[];
  threads: ChatThread[];
  notifications: NotificationItem[];
  onLaunchApp: (app: AppKey, threadId?: string) => void;
  onOpenCommand: (tab?: 'mcp' | 'telemetry' | 'personas' | 'settings') => void;
  onOpenWrapped: () => void;
  onToggleTheme: () => void;
}

/**
 * First-screen desktop launcher hub inspired by Google Play Games on PC:
 * dark, minimalist, distraction-free, unified logo & corner tokens.
 */
export const LauncherHub: React.FC<LauncherHubProps> = ({
  state,
  tiktoxinPosts,
  miragramPosts,
  threads,
  notifications,
  onLaunchApp,
  onOpenCommand,
  onOpenWrapped,
  onToggleTheme,
}) => {
  const [query, setQuery] = useState('');
  const [view, setView] = useState<'home' | 'library'>('home');
  const isDark = state.theme === 'dark';

  const ttUnread = notifications.filter((n) => n.app === 'tiktoxin' && !n.read).length;
  const igUnread = notifications.filter((n) => n.app === 'miragram' && !n.read).length;

  const recentFeed = useMemo(() => {
    const merged = [...tiktoxinPosts, ...miragramPosts].sort((a, b) => b.created_at - a.created_at);
    if (!query.trim()) return merged.slice(0, 6);
    const q = query.toLowerCase();
    return merged
      .filter(
        (p) =>
          p.title.toLowerCase().includes(q) ||
          p.caption.toLowerCase().includes(q) ||
          p.domain_label.toLowerCase().includes(q)
      )
      .slice(0, 6);
  }, [tiktoxinPosts, miragramPosts, query]);

  const groupThreads = useMemo(
    () => threads.filter((t) => t.kind === 'group').slice(0, 4),
    [threads]
  );

  const appCards = [
    {
      id: 'tiktoxin' as AppKey,
      name: 'TikToxin',
      subtitle: 'Video pendek, Explore 15 topik & reaksi cepat',
      stats: `${tiktoxinPosts.length} postingan`,
      badge: ttUnread,
      gradient: 'from-[#fe2c55]/25 via-[#18181f] to-[#0e1014]',
      border: 'hover:border-[#fe2c55]/60',
      accent: 'text-[#fe2c55]',
      btn: 'bg-[#fe2c55] text-white',
      icon: Film,
    },
    {
      id: 'chatarsis' as AppKey,
      name: 'Chatarsis',
      subtitle: 'Obrolan reflektif, 5 grup & voice note transkrip id-ID',
      stats: `${threads.length} ruang chat`,
      badge: state.counts.unread_chats,
      gradient: 'from-[#21c063]/25 via-[#141a18] to-[#0e1014]',
      border: 'hover:border-[#21c063]/60',
      accent: 'text-[#21c063]',
      btn: 'bg-[#21c063] text-black',
      icon: MessageCircle,
    },
    {
      id: 'miragram' as AppKey,
      name: 'Miragram',
      subtitle: 'Foto, story, DM & refleksi keseharian',
      stats: `${miragramPosts.length} unggahan`,
      badge: igUnread,
      gradient: 'from-[#4a5df9]/25 via-[#161722] to-[#0e1014]',
      border: 'hover:border-[#4a5df9]/60',
      accent: 'text-[#708dff]',
      btn: 'bg-[#4a5df9] text-white',
      icon: Camera,
    },
  ];

  return (
    <div className={`flex h-screen w-screen overflow-hidden ${isDark ? 'bg-[#0b0d10] text-white' : 'bg-[#f4f6f8] text-zinc-900'}`}>
      {/* Sleek Google Play Games PC left vertical rail */}
      <aside
        className={`flex w-[76px] shrink-0 flex-col items-center justify-between border-r py-5 ${
          isDark ? 'border-white/[0.07] bg-[#0f1216]' : 'border-zinc-200 bg-white'
        }`}
      >
        <div className="flex flex-col items-center gap-5">
          <button onClick={() => setView('home')} title="Dopamind Hub">
            <DopamindLogo size="md" />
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
                  className={`relative flex h-11 w-11 items-center justify-center rounded-xl transition ${
                    item.active
                      ? isDark
                        ? 'bg-[#21c063]/18 text-[#21c063]'
                        : 'bg-emerald-100 text-emerald-700'
                      : 'text-zinc-400 hover:bg-white/[0.07] hover:text-white'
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
            className="flex h-10 w-10 items-center justify-center rounded-xl text-zinc-400 hover:bg-white/[0.07] hover:text-white"
          >
            {isDark ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}
          </button>
          <button
            onClick={() => onOpenCommand('settings')}
            title="Pengaturan"
            className="flex h-10 w-10 items-center justify-center rounded-xl text-zinc-400 hover:bg-white/[0.07] hover:text-white"
          >
            <Settings className="h-[18px] w-[18px]" />
          </button>
          <Avatar initials={state.user_profile.avatar_initials} gradient={state.user_profile.avatar_color} size="xs" className="!h-9 !w-9" />
        </div>
      </aside>

      {/* Main Launcher Canvas */}
      <main className="flex flex-1 flex-col overflow-y-auto px-8 py-6">
        <div className="mx-auto w-full max-w-[1220px] space-y-7">
          {/* Top Bar */}
          <header className="flex flex-wrap items-center justify-between gap-4">
            <DopamindLogo size="sm" label="Dopamind" sublabel="Launcher · Ruang Simulasi Sosial Pribadi" />

            <div className="flex flex-1 max-w-md items-center gap-2.5 rounded-full border border-white/10 bg-[#15181e] px-4 h-[42px]">
              <Search className="h-4 w-4 text-zinc-400" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Cari topik, postingan, atau obrolan..."
                className="w-full bg-transparent text-sm text-white placeholder-zinc-400 outline-none"
              />
            </div>

            <div className="flex items-center gap-2.5">
              <span className={`rounded-full border px-3 py-1 text-[11px] font-bold ${heatColor(state.avg_ego_heat)}`}>
                Ego {state.avg_ego_heat} · {heatLabel(state.avg_ego_heat)}
              </span>
              <span className="hidden items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-[11px] font-medium text-zinc-300 sm:inline-flex">
                <ShieldCheck className="h-3.5 w-3.5 text-[#21c063]" /> Lokal & Privat
              </span>
            </div>
          </header>

          {/* Hero Spotlight Banner */}
          {view === 'home' && (
            <section className="relative overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-r from-[#111b1e] via-[#131722] to-[#1a131c] p-7 shadow-2xl">
              <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-[#25f4ee]/12 blur-3xl" />
              <div className="pointer-events-none absolute -bottom-24 left-1/3 h-64 w-64 rounded-full bg-[#4a5df9]/14 blur-3xl" />
              <div className="relative flex flex-wrap items-end justify-between gap-6">
                <div className="max-w-xl space-y-3">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.08] px-3 py-1 text-[11px] font-semibold text-[#25f4ee]">
                    <Mic className="h-3.5 w-3.5" /> Voice Note id-ID · 28 Karakter Manusia · 13+ Topik
                  </span>
                  <h1 className="text-3xl font-black tracking-tight sm:text-4xl">
                    Cermin Realitas Harianmu
                  </h1>
                  <p className="text-sm leading-relaxed text-zinc-300">
                    Pilih ruang sosial lokalmu di bawah. Setiap postingan, story, atau pesan suara ditranskrip otomatis supaya agent membaca konteks aslimu — dari finansial, olahraga, karier, AI, relasi, sampai kebiasaan tidur.
                  </p>
                  <div className="flex flex-wrap gap-2.5 pt-1">
                    <button
                      onClick={() => onLaunchApp('tiktoxin')}
                      className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-2.5 text-sm font-bold text-black transition hover:bg-zinc-200"
                    >
                      <Play className="h-4 w-4 fill-black" /> Mulai di TikToxin
                    </button>
                    <button
                      onClick={onOpenWrapped}
                      className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/[0.07] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-white/[0.12]"
                    >
                      <Sparkles className="h-4 w-4 text-[#25f4ee]" /> Rekap 3D Mingguan
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3 text-center">
                  <div className="rounded-2xl border border-white/10 bg-black/35 px-4 py-3 backdrop-blur">
                    <p className="text-2xl font-black text-white">{tiktoxinPosts.length + miragramPosts.length}</p>
                    <p className="text-[11px] text-zinc-400">Postingan</p>
                  </div>
                  <div className="rounded-2xl border border-white/10 bg-black/35 px-4 py-3 backdrop-blur">
                    <p className="text-2xl font-black text-[#21c063]">{threads.length}</p>
                    <p className="text-[11px] text-zinc-400">Ruang Chat</p>
                  </div>
                  <div className="rounded-2xl border border-white/10 bg-black/35 px-4 py-3 backdrop-blur">
                    <p className="text-2xl font-black text-[#25f4ee]">{state.counts.pending_mcp}</p>
                    <p className="text-[11px] text-zinc-400">Antrian MCP</p>
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* Primary App Cards ("Aplikasi Kamu") */}
          <section className="space-y-3.5">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold tracking-tight">Aplikasi Kamu</h2>
              <button
                onClick={() => onOpenCommand('personas')}
                className="text-xs font-semibold text-zinc-400 hover:text-white"
              >
                Lihat 28 karakter →
              </button>
            </div>
            <div className="grid gap-4 md:grid-cols-3">
              {appCards.map((card) => {
                const Icon = card.icon;
                return (
                  <button
                    key={card.id}
                    onClick={() => onLaunchApp(card.id)}
                    className={`group flex flex-col justify-between rounded-2xl border border-white/10 bg-gradient-to-br p-5 text-left transition ${card.gradient} ${card.border}`}
                  >
                    <div className="flex items-start justify-between">
                      <div className="flex items-center gap-3">
                        <DopamindLogo size="lg" />
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-lg font-extrabold text-white">{card.name}</span>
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
                    </div>

                    <p className="mt-4 text-xs leading-relaxed text-zinc-300">{card.subtitle}</p>

                    <div className="mt-5 flex items-center justify-between">
                      <span className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition group-hover:brightness-110 ${card.btn}`}>
                        Buka <ArrowRight className="h-3.5 w-3.5" />
                      </span>
                      <span className="text-[11px] text-zinc-500">Siap dipakai</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Bottom Split: Recent Debates + Group Rooms & Voice/Bridge Status */}
          <section className="grid gap-5 lg:grid-cols-3">
            <div className="lg:col-span-2 space-y-3">
              <h2 className="text-base font-bold tracking-tight">
                {query.trim() ? `Hasil Pencarian (${recentFeed.length})` : 'Debat & Refleksi Terbaru'}
              </h2>
              <div className="grid gap-3 sm:grid-cols-2">
                {recentFeed.map((p) => (
                  <button
                    key={p.id}
                    onClick={() => onLaunchApp(p.app)}
                    className="flex flex-col justify-between rounded-2xl border border-white/10 bg-[#12151a] p-4 text-left transition hover:border-white/25"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-[10.5px] font-semibold">
                        <span className={p.app === 'tiktoxin' ? 'text-[#fe2c55]' : 'text-[#708dff]'}>
                          {p.app === 'tiktoxin' ? 'TIKTOXIN' : 'MIRAGRAM'} · {p.domain_label}
                        </span>
                        <span className="text-zinc-500">{timeAgo(p.created_at)}</span>
                      </div>
                      <p className="line-clamp-1 text-sm font-bold text-white">{p.title || p.caption}</p>
                      <p className="line-clamp-2 text-xs text-zinc-400">{p.caption}</p>
                    </div>
                    <p className="mt-3 text-[11px] text-zinc-500">
                      {p.comments_count} komentar · {p.views_count} tayangan
                    </p>
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-3">
              <h2 className="text-base font-bold tracking-tight">Grup Chat & Status AI</h2>
              <div className="rounded-2xl border border-white/10 bg-[#12151a] p-3 space-y-1">
                {groupThreads.map((g) => (
                  <button
                    key={g.id}
                    onClick={() => onLaunchApp('chatarsis', g.id)}
                    className="flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left hover:bg-white/[0.06]"
                  >
                    <Avatar initials={g.initials} gradient={g.avatar_gradient} size="sm" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-bold text-white">{g.title}</p>
                      <p className="truncate text-[11px] text-zinc-400">{g.description}</p>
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
                className="flex w-full items-center justify-between rounded-2xl border border-white/10 bg-[#12151a] p-4 text-left transition hover:border-cyan-400/40"
              >
                <div className="space-y-0.5">
                  <p className="text-xs font-bold text-white">Suara (id-ID) · MCP · OmniRoute</p>
                  <p className="text-[11px] text-zinc-400">
                    MCP {state.last_mcp_heartbeat ? `aktif ${timeAgo(state.last_mcp_heartbeat)}` : 'siap dihubungkan'} · OmniRoute {state.llm_bridge.enabled ? 'aktif' : 'opsional'}
                  </p>
                </div>
                <ArrowRight className="h-4 w-4 text-zinc-400" />
              </button>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
};
