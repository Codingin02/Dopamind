import React, { useEffect, useMemo, useState } from 'react';
import {
  X, Cpu, Activity, Users, User, Copy, Check, Zap, Clock,
  Download, RotateCcw, Sun, Moon, Eye, EyeOff, Volume2, VolumeX, RefreshCw,
  Wifi, LogOut, Smartphone, Lightbulb, Palette, HardDrive, Search, Power,
  AlertTriangle, CheckCircle2, Sparkles, BookOpen, Plus, Trash2,
} from 'lucide-react';
import { api, countdownLabel, heatColor, heatLabel, timeAgo } from '../../lib/api';
import { copyTextSafe, isAndroidClient, openAndroidServerSettings } from '../../lib/platform';
import type { AnalyticsData, AppStateOverview, Persona, TimingMode } from '../../lib/types';
import { Avatar } from './Avatar';
import { DopamindLogo } from './DopamindLogo';

type SettingsSection =
  | 'account'
  | 'ego'
  | 'community'
  | 'training'
  | 'queue'
  | 'display'
  | 'ai'
  | 'network'
  | 'storage';

interface CommandCenterProps {
  open: boolean;
  initialTab?: 'mcp' | 'telemetry' | 'personas' | 'settings';
  state: AppStateOverview;
  personas: Persona[];
  onClose: () => void;
  onStateChange: (next: AppStateOverview) => void;
  onRefreshAll: () => void;
  onOpenWrapped: () => void;
  onOpenProfileEdit: () => void;
  onLoggedOut?: () => void;
}

interface BridgeStatusResp {
  detected: {
    installed_path: string | null;
    configured_base_url: string | null;
    configured_model: string | null;
    env_auth_ready?: boolean;
  };
  probe: {
    ok: boolean;
    provider: string;
    endpoint: string;
    status?: number;
    latency_ms: number;
    using_env_auth?: boolean;
    models?: string[];
    error?: string;
    error_code?: string;
  };
  saved_enabled: boolean;
  saved_provider: string;
  saved_endpoint: string;
  saved_model: string;
}

function mapInitialTab(tab?: 'mcp' | 'telemetry' | 'personas' | 'settings'): SettingsSection {
  if (tab === 'telemetry') return 'ego';
  if (tab === 'personas') return 'community';
  if (tab === 'settings') return 'account';
  return 'queue';
}

const CHAT_THEMES: { id: 'default' | 'midnight' | 'forest' | 'slate' | 'warm'; label: string }[] = [
  { id: 'default', label: 'Klasik' },
  { id: 'midnight', label: 'Malam' },
  { id: 'forest', label: 'Rimba' },
  { id: 'slate', label: 'Arang' },
  { id: 'warm', label: 'Senja' },
];

const TogglePill: React.FC<{
  checked: boolean;
  onChange: () => void;
  disabled?: boolean;
  label?: string;
}> = ({ checked, onChange, disabled, label }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={label}
    disabled={disabled}
    onClick={onChange}
    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors ${
      checked
        ? 'border-[#D92D20] bg-[#D92D20]'
        : 'border-white/15 bg-white/10'
    } ${disabled ? 'opacity-50' : 'cursor-pointer hover:brightness-110'}`}
  >
    <span
      className={`inline-block h-4 w-4 transform rounded-full bg-[#F4EDE2] shadow transition-transform ${
        checked ? 'translate-x-6' : 'translate-x-1'
      }`}
    />
  </button>
);

const SettingRow: React.FC<{
  title: string;
  description?: string;
  isDark: boolean;
  children: React.ReactNode;
}> = ({ title, description, isDark, children }) => (
  <div
    className={`flex flex-wrap items-center justify-between gap-4 border-b py-3.5 ${
      isDark ? 'border-white/[0.07]' : 'border-zinc-200'
    }`}
  >
    <div className="min-w-0 flex-1 pr-2">
      <p className={`text-[13px] font-semibold ${isDark ? 'text-[#F4EDE2]' : 'text-zinc-900'}`}>{title}</p>
      {description && (
        <p className={`mt-0.5 text-[11.5px] leading-relaxed ${isDark ? 'text-zinc-400' : 'text-zinc-500'}`}>
          {description}
        </p>
      )}
    </div>
    <div className="shrink-0">{children}</div>
  </div>
);

export const CommandCenter: React.FC<CommandCenterProps> = ({
  open,
  initialTab = 'mcp',
  state,
  personas,
  onClose,
  onStateChange,
  onRefreshAll,
  onOpenWrapped,
  onOpenProfileEdit,
  onLoggedOut,
}) => {
  const androidMode = isAndroidClient();
  const isDark = state.theme === 'dark';

  const [section, setSection] = useState<SettingsSection>(mapInitialTab(initialTab));
  const [navQuery, setNavQuery] = useState('');
  const [personaQuery, setPersonaQuery] = useState('');
  const [queueData, setQueueData] = useState<{ mcp_pending: any[]; scheduled_items: any[] }>({
    mcp_pending: [],
    scheduled_items: [],
  });
  const [analytics, setAnalytics] = useState<AnalyticsData | null>(null);
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [copiedConfig, setCopiedConfig] = useState(false);
  const [copiedLan, setCopiedLan] = useState(false);
  const [lanInfo, setLanInfo] = useState<{
    lan_ip: string | null;
    port: number;
    android_url: string | null;
    lan_urls: { name: string; ip: string; url: string }[];
  } | null>(null);
  const [libStats, setLibStats] = useState<{
    cap_per_app_bytes: number;
    cap_total_bytes: number;
    total_bytes: number;
    apps: {
      tiktoxin: { bytes: number; files: number };
      miragram: { bytes: number; files: number };
      chatarsis: { bytes: number; files: number };
      audio: { bytes: number; files: number };
    };
  } | null>(null);
  const [selectedTrendIdx, setSelectedTrendIdx] = useState<number | null>(null);
  const [flushing, setFlushing] = useState(false);
  const [llmForm, setLlmForm] = useState(state.llm_bridge);
  const [savingLlm, setSavingLlm] = useState(false);
  const [testingBridge, setTestingBridge] = useState(false);
  const [launchingOmni, setLaunchingOmni] = useState(false);
  const [bridgeStatus, setBridgeStatus] = useState<BridgeStatusResp | null>(null);
  const [bridgeTestResult, setBridgeTestResult] = useState<{
    ok: boolean;
    endpoint?: string;
    latency_ms?: number;
    models?: string[];
    completion_ok?: boolean;
    completion_model?: string;
    completion_latency_ms?: number;
    error?: string;
    error_code?: string;
  } | null>(null);
  const [togglingPersonaId, setTogglingPersonaId] = useState<string | null>(null);
  const [trainingGuide, setTrainingGuide] = useState<{
    pillars: { id: string; label: string; description: string }[];
    books_count: number;
    books: { id: string; pillar: string; title: string; author: string; focus: string; rule: string }[];
    core_rules: { id: string; title: string; rule: string }[];
    few_shot_examples: { id: string; scenario: string; user_said: string; bad_reply: string; why_bad: string; good_reply: string }[];
    custom_rules: string[];
  } | null>(null);
  const [bookPillarFilter, setBookPillarFilter] = useState<'all' | 'communication' | 'critical_thinking' | 'psychology'>('all');
  const [newRuleDraft, setNewRuleDraft] = useState('');
  const [savingRules, setSavingRules] = useState(false);

  useEffect(() => {
    setSection(mapInitialTab(initialTab));
  }, [initialTab, open]);

  useEffect(() => {
    setLlmForm(state.llm_bridge);
  }, [state.llm_bridge]);

  const loadSectionData = async () => {
    if (!open) return;
    if (section === 'queue') {
      const q = await api('/api/queue').catch(() => ({ mcp_pending: [], scheduled_items: [] }));
      setQueueData({ mcp_pending: q.mcp_pending, scheduled_items: q.scheduled_items });
    } else if (section === 'ego') {
      const a = await api<AnalyticsData>('/api/analytics').catch(() => null);
      if (a) setAnalytics(a);
    } else if (section === 'ai') {
      const st = await api<BridgeStatusResp>('/api/llm-bridge/status').catch(() => null);
      if (st) setBridgeStatus(st);
    } else if (section === 'training') {
      const tg = await api<any>('/api/training-guide').catch(() => null);
      if (tg) setTrainingGuide(tg);
    } else if (section === 'network' && !androidMode) {
      api('/api/network-info').then(setLanInfo).catch(() => {});
    } else if (section === 'storage' && !androidMode) {
      api('/api/library/stats').then(setLibStats).catch(() => {});
    }
  };

  useEffect(() => {
    loadSectionData();
  }, [open, section]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const categories = useMemo(
    () => [
      { id: 'account' as SettingsSection, label: 'Akun & Profil', sub: 'Identitas lokal & sesi', icon: User },
      { id: 'ego' as SettingsSection, label: 'Cermin Ego', sub: 'Radar, tren & statistik kata', icon: Activity },
      { id: 'community' as SettingsSection, label: `Komunitas (${personas.length})`, sub: 'Warga, gaya & jadwal', icon: Users },
      { id: 'training' as SettingsSection, label: 'Training & Buku', sub: '18 buku, aturan anti-halu & kustom', icon: BookOpen },
      { id: 'queue' as SettingsSection, label: 'Antrian & Ritme', sub: 'Jeda balasan & catch-up offline', icon: Clock, badge: state.counts.pending_mcp },
      { id: 'display' as SettingsSection, label: 'Tampilan', sub: 'Tema, suara & ruang obrolan', icon: Palette },
      { id: 'ai' as SettingsSection, label: 'AI, MCP & Router', sub: 'OmniRoute, Gemini, Whisper', icon: Cpu },
      { id: 'network' as SettingsSection, label: 'Jaringan & HP', sub: 'Koneksi LAN Android APK', icon: Wifi },
      { id: 'storage' as SettingsSection, label: 'Penyimpanan & Data', sub: 'Library lokal, ekspor & reset', icon: HardDrive },
    ],
    [personas.length, state.counts.pending_mcp]
  );

  const visibleCategories = useMemo(() => {
    const q = navQuery.trim().toLowerCase();
    if (!q) return categories;
    return categories.filter((c) => `${c.label} ${c.sub}`.toLowerCase().includes(q));
  }, [categories, navQuery]);

  const activeCategory = categories.find((c) => c.id === section) || categories[0];

  const filteredPersonas = useMemo(() => {
    const q = personaQuery.trim().toLowerCase();
    if (!q) return personas;
    return personas.filter((p) =>
      `${p.display_name} ${p.handle} ${p.archetype} ${p.bio} ${p.short_label}`.toLowerCase().includes(q)
    );
  }, [personas, personaQuery]);

  if (!open) return null;

  async function updateSettings(patch: Record<string, any>) {
    const res = await api<{ state: AppStateOverview }>('/api/settings', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
    onStateChange(res.state);
  }

  async function flushNow() {
    setFlushing(true);
    try {
      await api('/api/queue/flush-now', { method: 'POST' });
      await loadSectionData();
      onRefreshAll();
    } finally {
      setFlushing(false);
    }
  }

  async function resetSeed() {
    if (!window.confirm('Reset seluruh postingan/chat lokal kembali ke data awal contoh?')) return;
    await api('/api/reset-seed', { method: 'POST' });
    onRefreshAll();
    loadSectionData();
  }

  async function togglePersonaActive(p: Persona) {
    setTogglingPersonaId(p.id);
    try {
      await api(`/api/personas/${p.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ active: p.active ? 0 : 1 }),
      });
      onRefreshAll();
    } finally {
      setTogglingPersonaId(null);
    }
  }

  async function handleLaunchOmniRoute() {
    setLaunchingOmni(true);
    setBridgeTestResult(null);
    try {
      const res = await api<any>('/api/llm-bridge/launch-omniroute', { method: 'POST' });
      const testRes = res.test_result || { ok: res.ok, error: res.error };
      setBridgeTestResult({
        ok: Boolean(res.ok),
        endpoint: testRes?.endpoint || res.configured_base_url,
        latency_ms: testRes?.latency_ms,
        models: testRes?.models,
        error: res.ok ? undefined : res.error || testRes?.error,
        error_code: testRes?.error_code,
      });
      if (res.ok && (!llmForm.endpoint || llmForm.provider === 'omniroute')) {
        setLlmForm((prev) => ({
          ...prev,
          provider: 'omniroute',
          endpoint: res.configured_base_url || prev.endpoint || 'http://127.0.0.1:20128/v1',
          model: !prev.model || prev.model === 'auto' ? 'antigravity/gemini-3-flash' : prev.model,
        }));
      }
      await loadSectionData();
    } catch (err: any) {
      setBridgeTestResult({ ok: false, error: err?.message || 'Gagal menjalankan OmniRoute.' });
    } finally {
      setLaunchingOmni(false);
    }
  }

  const mcpPrompt =
    'Proses antrian Dopamind lewat MCP: panggil dopamind_get_pending_events dan dopamind_get_user_patterns, lalu balas secara cerdas, tajam, Bahasa Indonesia natural non-template, dengan penjadwalan acak bertahap lewat dopamind_submit_reaction_batch.';

  const mcpConfigJson = JSON.stringify(
    {
      mcpServers: {
        dopamind: {
          command: 'node',
          args: ['E:\\Projects\\Tools Windows\\Dopamind\\mcp\\index.mjs'],
        },
      },
    },
    null,
    2
  );

  const shellCls = isDark
    ? 'border-white/12 bg-[#1b1d20] text-[#F4EDE2]'
    : 'border-zinc-300 bg-white text-zinc-900';
  const sidebarCls = isDark
    ? 'border-white/[0.08] bg-[#141517]'
    : 'border-zinc-200 bg-zinc-100';
  const cardCls = isDark
    ? 'border-white/[0.08] bg-[#141517]'
    : 'border-zinc-200 bg-zinc-50';
  const inputCls = isDark
    ? 'border-white/12 bg-[#0f1012] text-[#F4EDE2] placeholder-zinc-500 focus:border-[#E58E26]'
    : 'border-zinc-300 bg-white text-zinc-900 placeholder-zinc-400 focus:border-[#D95B26]';

  return (
    <div
      onClick={onClose}
      className="anim-fade-in fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/78 p-0 md:p-5 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`anim-scale-in flex h-[94dvh] md:h-[86dvh] w-full max-w-[1060px] flex-col md:flex-row overflow-hidden rounded-t-2xl md:rounded-xl border shadow-2xl ${shellCls}`}
      >
        {/* Left Steam-Style Category Sidebar (Desktop) */}
        <aside className={`hidden md:flex w-[236px] shrink-0 min-h-0 flex-col border-r ${sidebarCls}`}>
          <div className={`px-4 pt-4 pb-3 border-b ${isDark ? 'border-white/[0.07]' : 'border-zinc-200'}`}>
            <DopamindLogo brand="dopamind" size="sm" isDark={isDark} label="Pengaturan" sublabel="Dopamind Desktop" />
          </div>

          <div className="px-3 pt-3 pb-2">
            <div className={`flex items-center gap-2 rounded-lg border px-2.5 h-8 ${inputCls}`}>
              <Search className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
              <input
                value={navQuery}
                onChange={(e) => setNavQuery(e.target.value)}
                placeholder="Cari pengaturan..."
                className="w-full bg-transparent text-[11.5px] outline-none"
              />
            </div>
          </div>

          <nav className="flex-1 min-h-0 overflow-y-auto scroll-safe px-2 py-1 space-y-0.5">
            {visibleCategories.map((cat) => {
              const Icon = cat.icon;
              const active = section === cat.id;
              return (
                <button
                  key={cat.id}
                  onClick={() => setSection(cat.id)}
                  className={`relative flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[12.5px] font-medium transition ${
                    active
                      ? isDark
                        ? 'bg-white/[0.09] text-[#F4EDE2]'
                        : 'bg-white text-zinc-900 shadow-sm'
                      : isDark
                        ? 'text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-100'
                        : 'text-zinc-600 hover:bg-white/60 hover:text-zinc-900'
                  }`}
                >
                  {active && (
                    <span className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r bg-[#D92D20]" />
                  )}
                  <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-[#E58E26]' : 'text-zinc-500'}`} />
                  <span className="min-w-0 flex-1 truncate">{cat.label}</span>
                  {cat.badge ? (
                    <span className="shrink-0 rounded-full bg-[#D92D20] px-1.5 py-0.5 text-[9.5px] font-bold text-white leading-none">
                      {cat.badge}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </nav>

          <div className={`border-t p-3 ${isDark ? 'border-white/[0.07]' : 'border-zinc-200'}`}>
            <button
              onClick={() => { onClose(); onOpenWrapped(); }}
              className="w-full rounded-lg bg-[#D92D20] px-3 py-2 text-[11.5px] font-bold text-[#F4EDE2] transition hover:brightness-110"
            >
              Rekap 3D Mingguan
            </button>
          </div>
        </aside>

        {/* Right Scrollable Settings Panel */}
        <div className="flex flex-1 min-w-0 min-h-0 flex-col">
          {/* Header */}
          <div className={`flex shrink-0 items-center justify-between border-b px-4 md:px-6 py-3.5 ${isDark ? 'border-white/[0.08] bg-[#17191c]' : 'border-zinc-200 bg-zinc-50'}`}>
            <div className="flex items-center gap-3 min-w-0">
              <div className="md:hidden">
                <DopamindLogo brand="dopamind" size="sm" isDark={isDark} />
              </div>
              <div className="min-w-0">
                <h2 className="truncate text-[15px] font-bold tracking-tight">{activeCategory.label}</h2>
                <p className="truncate text-[11px] text-zinc-400">{activeCategory.sub}</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => { onClose(); onOpenWrapped(); }}
                className="md:hidden rounded-lg bg-[#D92D20] px-2.5 py-1.5 text-[10.5px] font-bold text-white"
              >
                Rekap 3D
              </button>
              <button
                onClick={onClose}
                className={`rounded-lg p-1.5 transition ${isDark ? 'text-zinc-400 hover:bg-white/10 hover:text-white' : 'text-zinc-500 hover:bg-zinc-200'}`}
                aria-label="Tutup pengaturan"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>

          {/* Mobile Horizontal Category Strip */}
          <div className={`flex md:hidden shrink-0 gap-1.5 overflow-x-auto no-scrollbar border-b px-3 py-2 ${isDark ? 'border-white/[0.07] bg-[#141517]' : 'border-zinc-200 bg-zinc-100'}`}>
            {categories.map((cat) => {
              const Icon = cat.icon;
              const active = section === cat.id;
              return (
                <button
                  key={cat.id}
                  onClick={() => setSection(cat.id)}
                  className={`flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11.5px] font-semibold transition ${
                    active ? 'bg-[#D92D20] text-white' : isDark ? 'bg-white/[0.05] text-zinc-300' : 'bg-white text-zinc-700'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{cat.label}</span>
                </button>
              );
            })}
          </div>

          {/* Scrollable Body */}
          <div className="flex-1 min-h-0 overflow-y-auto scroll-safe px-4 md:px-6 py-5 pb-[calc(2.5rem+env(safe-area-inset-bottom))] space-y-5">
            {section === 'account' && (
              <div className="space-y-4">
                <div className={`flex flex-wrap items-center justify-between gap-4 rounded-xl border p-4 ${cardCls}`}>
                  <div className="flex items-center gap-3.5 min-w-0">
                    <Avatar initials={state.user_profile.avatar_initials} gradient={state.user_profile.avatar_color} size="lg" />
                    <div className="min-w-0">
                      <p className="text-base font-bold truncate">
                        {state.user_profile.display_name}{' '}
                        <span className="text-xs font-normal text-zinc-400">@{state.user_profile.handle}</span>
                      </p>
                      <p className="mt-0.5 truncate text-xs text-zinc-400">
                        {state.user_profile.location || 'Indonesia'}
                        {state.user_profile.birth_date ? ` · ${state.user_profile.birth_date}` : ''}
                      </p>
                      {state.user_profile.hobbies && (
                        <p className="mt-1 truncate text-[11px] text-[#E58E26]">{state.user_profile.hobbies}</p>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      onClick={onOpenProfileEdit}
                      className="rounded-lg bg-[#D95B26] px-4 py-2 text-xs font-bold text-white hover:brightness-110"
                    >
                      Edit Profil & Hobi
                    </button>
                    <button
                      onClick={async () => {
                        await updateSettings({ onboarding_done: false });
                        onClose();
                        onLoggedOut?.();
                      }}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-semibold ${
                        isDark ? 'border-amber-500/35 bg-amber-500/10 text-amber-200 hover:bg-amber-500/20' : 'border-amber-300 bg-amber-50 text-amber-800'
                      }`}
                    >
                      <LogOut className="h-3.5 w-3.5" /> Keluar Sesi (Mode Tamu)
                    </button>
                  </div>
                </div>

                <div>
                  <SettingRow
                    title="Status Profil Lokal"
                    description="Semua data disimpan langsung di SQLite perangkatmu tanpa email atau password."
                    isDark={isDark}
                  >
                    <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${state.onboarding_done ? 'bg-amber-500/20 text-[#E58E26]' : 'bg-zinc-500/20 text-zinc-300'}`}>
                      {state.onboarding_done ? 'Aktif' : 'Mode Tamu'}
                    </span>
                  </SettingRow>
                  <SettingRow
                    title="Streak Tertinggi"
                    description="Konsistensi obrolan reflektif harian lintas aplikasi."
                    isDark={isDark}
                  >
                    <span className="text-sm font-bold text-[#E58E26]">{state.max_streak || 0} hari</span>
                  </SettingRow>
                </div>
              </div>
            )}

            {section === 'ego' && (
              !analytics ? (
                <p className="py-12 text-center text-xs text-zinc-400">Memuat analisis Cermin Ego...</p>
              ) : (
                <div className="space-y-5">
                  {/* Clarity Score + 5-axis Radar + Action Tips */}
                  {analytics.evaluation && (
                    <div className="grid gap-4 lg:grid-cols-3">
                      {(() => {
                        const score = analytics.evaluation?.clarity_score ?? Math.max(10, 100 - analytics.overview.avg_ego_heat);
                        const r = 46;
                        const circ = 2 * Math.PI * r;
                        const offset = circ * (1 - score / 100);
                        const tone = score >= 72 ? '#E58E26' : score >= 52 ? '#D49B27' : '#D92D20';
                        return (
                          <div className={`rounded-xl border p-4 flex flex-col items-center justify-center text-center ${cardCls}`}>
                            <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">Skor Kejernihan</p>
                            <div className="relative mt-3 h-28 w-28">
                              <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90">
                                <circle cx="60" cy="60" r={r} fill="none" stroke={isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)'} strokeWidth="10" />
                                <circle cx="60" cy="60" r={r} fill="none" stroke={tone} strokeWidth="10" strokeLinecap="round" strokeDasharray={circ} strokeDashoffset={offset} />
                              </svg>
                              <div className="absolute inset-0 flex flex-col items-center justify-center">
                                <span className="text-3xl font-black" style={{ color: tone }}>{score}</span>
                                <span className="text-[10px] text-zinc-400">/ 100</span>
                              </div>
                            </div>
                            <p className="mt-2 text-xs text-zinc-400">
                              {score >= 72 ? 'Sadar diri & cukup membumi' : score >= 52 ? 'Mulai stabil, jaga rem ego' : 'Waspada euforia & impuls'}
                            </p>
                            {analytics.evaluation?.community_mirror && (
                              <div className="mt-3 w-full space-y-1 border-t border-white/10 pt-2.5 text-[11px] text-left">
                                <div className="flex justify-between">
                                  <span className="text-zinc-500">Komentar ke kamu</span>
                                  <span className="font-bold">{analytics.evaluation.community_mirror.total_comments_received}</span>
                                </div>
                                <div className="flex justify-between">
                                  <span className="text-zinc-500">Warga aktif</span>
                                  <span className="font-bold">{analytics.evaluation.community_mirror.active_personas_count}</span>
                                </div>
                                {analytics.evaluation.community_mirror.top_challenger && (
                                  <div className="flex justify-between gap-2">
                                    <span className="text-zinc-500 shrink-0">Pengkritik utama</span>
                                    <span className="font-semibold truncate text-[#E02424]">{analytics.evaluation.community_mirror.top_challenger.display_name}</span>
                                  </div>
                                )}
                                {analytics.evaluation.community_mirror.top_supporter && (
                                  <div className="flex justify-between gap-2">
                                    <span className="text-zinc-500 shrink-0">Penyeimbang</span>
                                    <span className="font-semibold truncate text-[#E58E26]">{analytics.evaluation.community_mirror.top_supporter.display_name}</span>
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })()}

                      {analytics.evaluation.dimensions && analytics.evaluation.dimensions.length === 5 && (() => {
                        const dims = analytics.evaluation!.dimensions!;
                        const cx = 130;
                        const cy = 112;
                        const maxR = 72;
                        const angleOf = (i: number) => -Math.PI / 2 + (i * 2 * Math.PI) / 5;
                        const pt = (i: number, frac: number) => [cx + Math.cos(angleOf(i)) * maxR * frac, cy + Math.sin(angleOf(i)) * maxR * frac];
                        const dataPoly = dims.map((d, i) => pt(i, d.score / 100).join(',')).join(' ');
                        return (
                          <div className={`rounded-xl border p-4 ${cardCls}`}>
                            <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-400 text-center">Radar 5 Dimensi Psikologis</p>
                            <svg viewBox="0 0 260 225" className="mx-auto mt-1 h-[205px] w-full max-w-[260px]">
                              {[0.25, 0.5, 0.75, 1].map((lv) => (
                                <polygon key={lv} points={dims.map((_, i) => pt(i, lv).join(',')).join(' ')} fill="none" stroke={isDark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.1)'} strokeWidth="1" />
                              ))}
                              {dims.map((_, i) => {
                                const [ex, ey] = pt(i, 1);
                                return <line key={i} x1={cx} y1={cy} x2={ex} y2={ey} stroke={isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)'} />;
                              })}
                              <polygon points={dataPoly} fill="rgba(229,142,38,0.22)" stroke="#E58E26" strokeWidth="2.2" />
                              {dims.map((d, i) => {
                                const [dx, dy] = pt(i, d.score / 100);
                                const [lx, ly] = pt(i, 1.28);
                                return (
                                  <g key={d.key}>
                                    <circle cx={dx} cy={dy} r="3.8" fill="#E58E26" stroke="#141517" strokeWidth="1.2" />
                                    <text x={lx} y={ly} textAnchor="middle" fill={isDark ? '#F4EDE2' : '#27272a'} fontSize="9.5" fontWeight="600">{d.label}</text>
                                    <text x={lx} y={ly + 11} textAnchor="middle" fill="#E58E26" fontSize="9" fontWeight="700">{d.score}</text>
                                  </g>
                                );
                              })}
                            </svg>
                          </div>
                        );
                      })()}

                      <div className={`rounded-xl border p-4 space-y-2.5 ${cardCls}`}>
                        <p className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#E58E26]">
                          <Lightbulb className="h-3.5 w-3.5" /> 3 Langkah Minggu Ini
                        </p>
                        <div className="space-y-2">
                          {(analytics.evaluation.action_tips || []).map((tip, idx) => (
                            <div key={idx} className={`rounded-lg p-2.5 text-xs leading-relaxed ${isDark ? 'bg-black/30 text-zinc-200' : 'bg-white text-zinc-800'}`}>
                              <span className="mr-1.5 font-black text-[#D95B26]">{idx + 1}.</span>
                              {tip}
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Top KPIs */}
                  <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
                    <div className={`rounded-xl border p-4 ${cardCls}`}>
                      <p className="text-[11px] text-zinc-400">Rata-rata Panas Ego</p>
                      <div className="mt-1.5 flex items-center gap-2">
                        <span className="text-3xl font-black">{analytics.overview.avg_ego_heat}</span>
                        <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${heatColor(analytics.overview.avg_ego_heat)}`}>
                          {heatLabel(analytics.overview.avg_ego_heat)}
                        </span>
                      </div>
                    </div>
                    <div className={`rounded-xl border p-4 ${cardCls}`}>
                      <p className="text-[11px] text-zinc-400">Evaluasi Diri</p>
                      <div className="mt-1.5 flex items-baseline gap-2 text-sm font-bold">
                        <span className="text-[#E58E26]">{analytics.evaluation?.balance.right_count ?? 0} benar</span>
                        <span className="text-zinc-600">/</span>
                        <span className="text-[#E02424]">{analytics.evaluation?.balance.wrong_count ?? 0} waspada</span>
                      </div>
                      <p className="mt-0.5 text-[10px] text-zinc-500">reflektif vs bias ego</p>
                    </div>
                    <div className={`rounded-xl border p-4 ${cardCls}`}>
                      <p className="text-[11px] text-zinc-400">Total Kata & Kalimat</p>
                      <p className="mt-1.5 text-xl font-black">
                        {analytics.evaluation?.word_stats.total_words ?? 0} <span className="text-xs font-medium text-zinc-400">kata</span>
                      </p>
                      <p className="mt-0.5 text-[10px] text-zinc-500">
                        {analytics.evaluation?.word_stats.total_sentences ?? 0} kalimat • avg {analytics.evaluation?.word_stats.avg_words_per_entry ?? 0} kata/post
                      </p>
                    </div>
                    <div className={`rounded-xl border p-4 ${cardCls}`}>
                      <p className="text-[11px] text-zinc-400">Token Antigravity & Bridge</p>
                      <p className="mt-1.5 text-xl font-black text-[#D49B27]">
                        {(analytics.token_stats?.total_tokens ?? 0).toLocaleString('id-ID')}
                      </p>
                      <p className="mt-0.5 text-[10px] text-zinc-500">
                        MCP {(analytics.token_stats?.mcp_tokens ?? 0).toLocaleString('id-ID')} • Omni {(analytics.token_stats?.omniroute_tokens ?? 0).toLocaleString('id-ID')}
                      </p>
                    </div>
                  </div>

                  {/* Ego Trend Chart */}
                  {analytics.evaluation && analytics.evaluation.ego_trend.length > 0 && (() => {
                    const pts = analytics.evaluation!.ego_trend;
                    const W = 680;
                    const H = 165;
                    const padX = 30;
                    const padY = 16;
                    const innerW = W - padX * 2;
                    const innerH = H - padY * 2 - 14;
                    const yOf = (val: number) => padY + ((100 - val) / 100) * innerH;
                    const xy = pts.map((p, i) => ({
                      x: padX + (pts.length === 1 ? innerW / 2 : (i / (pts.length - 1)) * innerW),
                      y: yOf(p.ego_heat),
                      ...p,
                    }));
                    const lineD = xy.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
                    const areaD = `${lineD} L ${xy[xy.length - 1].x.toFixed(1)} ${yOf(0)} L ${xy[0].x.toFixed(1)} ${yOf(0)} Z`;
                    const activePt = selectedTrendIdx !== null && xy[selectedTrendIdx] ? xy[selectedTrendIdx] : xy[xy.length - 1];
                    return (
                      <div className={`rounded-xl border p-4 space-y-2 ${cardCls}`}>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-400">Grafik Tren Panas Ego (0 = tenang, 100 = impulsif)</h3>
                          <span className="text-[10px] text-zinc-500">klik titik untuk detail</span>
                        </div>
                        <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-[165px]">
                          <rect x={padX} y={yOf(100)} width={innerW} height={yOf(70) - yOf(100)} fill="rgba(217,45,32,0.09)" />
                          <rect x={padX} y={yOf(70)} width={innerW} height={yOf(40) - yOf(70)} fill="rgba(229,142,38,0.07)" />
                          <rect x={padX} y={yOf(40)} width={innerW} height={yOf(0) - yOf(40)} fill="rgba(212,155,39,0.04)" />
                          {[40, 70].map((lv) => {
                            const y = yOf(lv);
                            return (
                              <g key={lv}>
                                <line x1={padX} y1={y} x2={W - padX} y2={y} stroke="rgba(255,255,255,0.12)" strokeDasharray="4 4" />
                                <text x={4} y={y + 3} fill="#71717a" fontSize="9">{lv}</text>
                              </g>
                            );
                          })}
                          <path d={areaD} fill="rgba(217,45,32,0.14)" />
                          <path d={lineD} fill="none" stroke="#D92D20" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
                          {xy.map((p, i) => {
                            const selected = activePt.index === p.index;
                            return (
                              <g key={i} className="cursor-pointer" onMouseEnter={() => setSelectedTrendIdx(i)} onClick={() => setSelectedTrendIdx(i)}>
                                <circle cx={p.x} cy={p.y} r={selected ? 7 : 4.5} fill={p.ego_heat >= 62 ? '#D92D20' : p.ego_heat <= 42 ? '#D49B27' : '#E58E26'} stroke="#141517" strokeWidth="1.5" />
                                {(xy.length <= 12 || i % 2 === 0 || i === xy.length - 1) && (
                                  <text x={p.x} y={H - 4} textAnchor="middle" fill="#a1a1aa" fontSize="9">{p.date_label}</text>
                                )}
                              </g>
                            );
                          })}
                        </svg>
                        {activePt && (
                          <div className={`flex flex-wrap items-center justify-between gap-2 rounded-lg px-3 py-2 text-[11px] ${isDark ? 'bg-black/35 text-zinc-200' : 'bg-zinc-100 text-zinc-800'}`}>
                            <span className="truncate">
                              <strong className="uppercase text-[#E58E26]">{activePt.source_app}</strong> · {activePt.domain_label} · {activePt.date_label} — {activePt.summary}
                            </span>
                            <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-bold ${heatColor(activePt.ego_heat)}`}>
                              Ego {activePt.ego_heat}
                            </span>
                          </div>
                        )}
                      </div>
                    );
                  })()}

                  {/* Salah vs Benar */}
                  {analytics.evaluation && (
                    <div className="grid gap-4 md:grid-cols-2">
                      <div className={`rounded-xl border p-4 space-y-2.5 ${cardCls}`}>
                        <h3 className="text-xs font-bold uppercase tracking-wider text-[#E02424]">Perlu Dikoreksi ({analytics.evaluation.balance.wrong_count})</h3>
                        <div className="flex flex-wrap gap-1.5">
                          {analytics.evaluation.balance.wrong_reasons.map((r) => (
                            <span key={r.pattern} className="rounded-full bg-[#E02424]/15 px-2.5 py-0.5 text-[10px] font-semibold text-[#fca5a5]">
                              {r.label} ({r.count})
                            </span>
                          ))}
                        </div>
                        <div className="space-y-1.5 text-xs">
                          {analytics.evaluation.balance.wrong_examples.map((ex, i) => (
                            <div key={i} className="rounded-lg bg-black/25 p-2.5 text-zinc-300">
                              <span className="text-[10px] font-semibold text-[#E02424] uppercase">{ex.app} • {ex.domain_label} • Ego {ex.ego_heat}</span>
                              <p className="mt-0.5">{ex.text}</p>
                            </div>
                          ))}
                        </div>
                      </div>
                      <div className={`rounded-xl border p-4 space-y-2.5 ${cardCls}`}>
                        <h3 className="text-xs font-bold uppercase tracking-wider text-[#E58E26]">Sudah Membumi ({analytics.evaluation.balance.right_count})</h3>
                        <div className="flex flex-wrap gap-1.5">
                          {analytics.evaluation.balance.right_reasons.map((r) => (
                            <span key={r.pattern} className="rounded-full bg-[#E58E26]/15 px-2.5 py-0.5 text-[10px] font-semibold text-[#fde68a]">
                              {r.label} ({r.count})
                            </span>
                          ))}
                        </div>
                        <div className="space-y-1.5 text-xs">
                          {analytics.evaluation.balance.right_examples.map((ex, i) => (
                            <div key={i} className="rounded-lg bg-black/25 p-2.5 text-zinc-300">
                              <span className="text-[10px] font-semibold text-[#E58E26] uppercase">{ex.app} • {ex.domain_label} • Ego {ex.ego_heat}</span>
                              <p className="mt-0.5">{ex.text}</p>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Word stats & 24h Histogram */}
                  {analytics.evaluation && (
                    <div className="grid gap-4 md:grid-cols-2">
                      <div className={`rounded-xl border p-4 space-y-3 ${cardCls}`}>
                        <div className="flex items-center justify-between">
                          <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-400">Statistik Kata & Kalimat</h3>
                          <span className="text-[10px] text-zinc-500">{analytics.evaluation.word_stats.total_entries} tulisanmu</span>
                        </div>
                        <div className="grid grid-cols-2 gap-2 text-xs">
                          <div className="rounded-lg bg-[#D92D20]/15 px-3 py-2">
                            <span className="text-[10px] text-[#fca5a5] block">Kata Ego / Flex</span>
                            <span className="text-lg font-black text-[#F4EDE2]">{analytics.evaluation.word_stats.ego_word_count}</span>
                          </div>
                          <div className="rounded-lg bg-[#D49B27]/15 px-3 py-2">
                            <span className="text-[10px] text-[#fde68a] block">Kata Refleksi / Tenang</span>
                            <span className="text-lg font-black text-[#F4EDE2]">{analytics.evaluation.word_stats.reflection_word_count}</span>
                          </div>
                        </div>
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {analytics.evaluation.word_stats.top_words.map((tw) => (
                            <span key={tw.word} className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-0.5 text-[11px] text-zinc-200">
                              {tw.word} <strong className="text-[#E58E26]">{tw.count}</strong>
                            </span>
                          ))}
                        </div>
                      </div>

                      <div className={`rounded-xl border p-4 space-y-3 ${cardCls}`}>
                        <div className="flex items-center justify-between">
                          <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-400">Jam Aktif Menulis (00–23)</h3>
                          <span className="text-[10px] text-[#fca5a5]">merah = rawan impuls malam</span>
                        </div>
                        <div className="flex h-[108px] items-end gap-1 pt-2">
                          {analytics.evaluation.word_stats.hour_histogram.map((h) => {
                            const maxH = Math.max(1, ...analytics.evaluation!.word_stats.hour_histogram.map((x) => x.count));
                            const pct = h.count > 0 ? Math.max(20, Math.round((h.count / maxH) * 100)) : 5;
                            const isLate = h.hour >= 23 || h.hour < 5;
                            return (
                              <div key={h.hour} className="flex h-full flex-1 flex-col items-center justify-end gap-1" title={`${String(h.hour).padStart(2, '0')}:00 — ${h.count} tulisan`}>
                                <div className={`w-full rounded-t-sm ${isLate ? 'bg-[#D92D20]' : 'bg-[#D49B27]'}`} style={{ height: `${pct}%`, opacity: h.count > 0 ? 0.95 : 0.2 }} />
                                <span className="h-[10px] text-[8px] leading-none text-zinc-500">{h.hour % 6 === 0 ? String(h.hour).padStart(2, '0') : ''}</span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Sector & Persona Share */}
                  <div className="grid gap-4 md:grid-cols-2">
                    <div className={`rounded-xl border p-4 space-y-2.5 ${cardCls}`}>
                      <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-400">Panas Ego per Sektor</h3>
                      {analytics.by_domain.map((d) => (
                        <div key={d.domain} className="space-y-1">
                          <div className="flex justify-between text-xs">
                            <span>{d.label} ({d.count})</span>
                            <span className="font-semibold text-zinc-300">{d.avg_heat}/100</span>
                          </div>
                          <div className="h-2 overflow-hidden rounded-full bg-white/8">
                            <div className="h-full rounded-full" style={{ width: `${d.avg_heat}%`, background: d.avg_heat >= 70 ? '#D92D20' : d.avg_heat >= 48 ? '#E58E26' : '#D49B27' }} />
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className={`rounded-xl border p-4 space-y-2.5 ${cardCls}`}>
                      <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-400">Porsi Suara Warga</h3>
                      {analytics.persona_stats.slice(0, 10).map((ps) => {
                        const max = Math.max(1, ...analytics.persona_stats.map((x) => x.delivered_count));
                        return (
                          <div key={ps.id} className="flex items-center gap-2 text-xs">
                            <span className="w-36 shrink-0 truncate font-medium">{ps.display_name}</span>
                            <div className="h-2 flex-1 overflow-hidden rounded-full bg-white/8">
                              <div className="h-full rounded-full" style={{ width: `${(ps.delivered_count / max) * 100}%`, backgroundColor: ps.accent_color }} />
                            </div>
                            <span className="w-6 text-right text-zinc-400">{ps.delivered_count}</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )
            )}

            {section === 'community' && (
              <div className="space-y-4">
                <div className={`flex items-center gap-2 rounded-lg border px-3 h-9 ${inputCls}`}>
                  <Search className="h-4 w-4 text-zinc-500" />
                  <input
                    value={personaQuery}
                    onChange={(e) => setPersonaQuery(e.target.value)}
                    placeholder="Cari nama, gaya bicara, atau archetype warga..."
                    className="w-full bg-transparent text-xs outline-none"
                  />
                </div>
                <div className="grid gap-3 md:grid-cols-2">
                  {filteredPersonas.map((p) => (
                    <div key={p.id} className={`rounded-xl border p-3.5 space-y-2 ${cardCls}`}>
                      <div className="flex items-start gap-3">
                        <Avatar initials={p.initials} gradient={p.avatar_gradient} verified={Boolean(p.verified)} size="md" />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-sm font-bold truncate">{p.display_name}</p>
                            <TogglePill
                              checked={Boolean(p.active)}
                              disabled={togglingPersonaId === p.id}
                              onChange={() => togglePersonaActive(p)}
                              label={`Aktifkan ${p.display_name}`}
                            />
                          </div>
                          <p className="text-[11px] text-zinc-400 truncate">
                            @{p.handle} • {p.archetype} • <span className="text-[#E58E26]">{p.chat_style || 'normal'}</span>
                          </p>
                        </div>
                      </div>
                      <p className="text-xs text-zinc-300 leading-relaxed">{p.role_summary}</p>
                      <p className="text-[10.5px] text-zinc-500">
                        Jeda realistis: {Math.round((p.min_delay_sec / 60) * 10) / 10}–{Math.round(p.max_delay_sec / 60)} menit
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {section === 'training' && (
              <div className="space-y-5">
                {!trainingGuide ? (
                  <p className="text-xs text-zinc-400">Memuat panduan training & buku...</p>
                ) : (
                  <>
                    {/* Custom Rules Editor */}
                    <div className={`rounded-xl border p-4 space-y-3 ${cardCls}`}>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="text-xs font-bold">Aturan Khusus Kamu (Custom Rules)</p>
                          <p className="text-[11px] text-zinc-400">
                            Instruksi prioritas tinggi yang otomatis disuntikkan ke semua agen saat membalas (OmniRoute & MCP).
                          </p>
                        </div>
                        <span className="rounded-full bg-[#E58E26]/15 px-2 py-0.5 text-[10.5px] font-bold text-[#E58E26]">
                          {(state.custom_agent_rules || []).length}/20 aturan
                        </span>
                      </div>
                      <form
                        onSubmit={async (e) => {
                          e.preventDefault();
                          const rule = newRuleDraft.trim();
                          if (!rule || savingRules) return;
                          setSavingRules(true);
                          try {
                            const nextRules = [...(state.custom_agent_rules || []), rule].slice(0, 20);
                            await updateSettings({ custom_agent_rules: nextRules });
                            setTrainingGuide((prev) => (prev ? { ...prev, custom_rules: nextRules } : prev));
                            setNewRuleDraft('');
                          } finally {
                            setSavingRules(false);
                          }
                        }}
                        className="flex gap-2"
                      >
                        <input
                          value={newRuleDraft}
                          onChange={(e) => setNewRuleDraft(e.target.value)}
                          placeholder="mis. Jawab santai tanpa bahasa puitis, akui salah kalau gak nyambung..."
                          className={`flex-1 rounded-lg border px-3 py-2 text-xs outline-none ${inputCls}`}
                        />
                        <button
                          type="submit"
                          disabled={!newRuleDraft.trim() || savingRules || (state.custom_agent_rules || []).length >= 20}
                          className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#D95B26] px-3.5 py-2 text-xs font-bold text-white hover:brightness-110 disabled:opacity-50"
                        >
                          <Plus className="h-3.5 w-3.5" /> Tambah
                        </button>
                      </form>
                      {(state.custom_agent_rules || []).length === 0 ? (
                        <p className="text-[11px] text-zinc-500">Belum ada aturan khusus. Tambahkan aturanmu sendiri di atas.</p>
                      ) : (
                        <div className="space-y-1.5">
                          {(state.custom_agent_rules || []).map((rule, idx) => (
                            <div
                              key={`${idx}-${rule.slice(0, 12)}`}
                              className={`flex items-start justify-between gap-2 rounded-lg border px-3 py-2 text-xs ${
                                isDark ? 'border-white/10 bg-black/30 text-zinc-200' : 'border-zinc-200 bg-white text-zinc-800'
                              }`}
                            >
                              <span className="leading-relaxed">
                                <strong className="text-[#E58E26] mr-1.5">{idx + 1}.</strong>
                                {rule}
                              </span>
                              <button
                                type="button"
                                onClick={async () => {
                                  const nextRules = (state.custom_agent_rules || []).filter((_, i) => i !== idx);
                                  await updateSettings({ custom_agent_rules: nextRules });
                                  setTrainingGuide((prev) => (prev ? { ...prev, custom_rules: nextRules } : prev));
                                }}
                                className="shrink-0 rounded p-1 text-zinc-500 hover:bg-rose-500/15 hover:text-rose-400"
                                title="Hapus aturan"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* 10 Core Intelligence Rules */}
                    <div className={`rounded-xl border p-4 space-y-2.5 ${cardCls}`}>
                      <p className="text-xs font-bold">10 Aturan Kecerdasan & Anti-Halu</p>
                      <div className="grid gap-2 md:grid-cols-2">
                        {trainingGuide.core_rules.map((r, i) => (
                          <div
                            key={r.id}
                            className={`rounded-lg border p-3 text-xs ${isDark ? 'border-white/[0.07] bg-black/25' : 'border-zinc-200 bg-white'}`}
                          >
                            <p className="font-bold text-[#E58E26]">
                              {i + 1}. {r.title}
                            </p>
                            <p className={`mt-1 text-[11px] leading-relaxed ${isDark ? 'text-zinc-300' : 'text-zinc-600'}`}>{r.rule}</p>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Few-shot SALAH vs BENAR */}
                    <div className={`rounded-xl border p-4 space-y-3 ${cardCls}`}>
                      <p className="text-xs font-bold">Contoh Training: Salah vs Benar</p>
                      <div className="space-y-2.5">
                        {trainingGuide.few_shot_examples.map((ex) => (
                          <div
                            key={ex.id}
                            className={`rounded-lg border p-3 space-y-1.5 text-[11px] ${isDark ? 'border-white/[0.07] bg-black/25' : 'border-zinc-200 bg-white'}`}
                          >
                            <p className="font-bold text-[#F4EDE2]">{ex.scenario}</p>
                            <p className="text-zinc-400">User: &ldquo;{ex.user_said}&rdquo;</p>
                            <p className="text-rose-400"><strong>SALAH:</strong> &ldquo;{ex.bad_reply}&rdquo;</p>
                            <p className="text-emerald-400"><strong>BENAR:</strong> &ldquo;{ex.good_reply}&rdquo;</p>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* 18-Book Canon across 3 Pillars */}
                    <div className={`rounded-xl border p-4 space-y-3 ${cardCls}`}>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-xs font-bold">3 Pilar & {trainingGuide.books_count} Buku Panduan</p>
                        <div className="flex flex-wrap gap-1">
                          {([
                            { id: 'all', label: `Semua (${trainingGuide.books_count})` },
                            { id: 'communication', label: 'Komunikasi & Empati (6)' },
                            { id: 'critical_thinking', label: 'Kritis & Fakta (2)' },
                            { id: 'psychology', label: 'Psikologi & Risiko (10)' },
                          ] as const).map((tab) => (
                            <button
                              key={tab.id}
                              type="button"
                              onClick={() => setBookPillarFilter(tab.id)}
                              className={`rounded-full px-2.5 py-1 text-[10.5px] font-semibold transition ${
                                bookPillarFilter === tab.id
                                  ? 'bg-[#D95B26] text-white'
                                  : isDark
                                    ? 'bg-white/[0.06] text-zinc-300 hover:bg-white/[0.12]'
                                    : 'bg-zinc-200 text-zinc-700'
                              }`}
                            >
                              {tab.label}
                            </button>
                          ))}
                        </div>
                      </div>
                      <div className="grid gap-2.5 md:grid-cols-2">
                        {trainingGuide.books
                          .filter((b) => bookPillarFilter === 'all' || b.pillar === bookPillarFilter)
                          .map((b) => {
                            const pillarBadge =
                              b.pillar === 'communication'
                                ? { lbl: 'Komunikasi', cls: 'bg-cyan-500/15 text-cyan-300' }
                                : b.pillar === 'critical_thinking'
                                  ? { lbl: 'Kritis & Fakta', cls: 'bg-emerald-500/15 text-emerald-300' }
                                  : { lbl: 'Psikologi', cls: 'bg-amber-500/15 text-amber-300' };
                            return (
                              <div
                                key={b.id}
                                className={`rounded-lg border p-3 space-y-1 text-xs ${isDark ? 'border-white/[0.07] bg-black/25' : 'border-zinc-200 bg-white'}`}
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <p className="font-bold leading-snug">{b.title}</p>
                                  <span className={`shrink-0 rounded-full px-2 py-0.5 text-[9.5px] font-bold ${pillarBadge.cls}`}>
                                    {pillarBadge.lbl}
                                  </span>
                                </div>
                                <p className="text-[10.5px] text-zinc-400">{b.author} · {b.focus}</p>
                                <p className={`text-[11px] leading-relaxed ${isDark ? 'text-zinc-300' : 'text-zinc-600'}`}>{b.rule}</p>
                              </div>
                            );
                          })}
                      </div>
                    </div>
                  </>
                )}
              </div>
            )}

            {section === 'queue' && (
              <div className="space-y-4">
                <div className="grid gap-3 sm:grid-cols-3">
                  <div className={`rounded-xl border p-3.5 ${cardCls}`}>
                    <p className="text-[10.5px] uppercase tracking-wider text-zinc-400">Menunggu Respons</p>
                    <p className="mt-1 text-2xl font-black text-[#E58E26]">{state.counts.pending_mcp}</p>
                    <p className="mt-0.5 text-[11px] text-zinc-500">event di antrian MCP</p>
                  </div>
                  <div className={`rounded-xl border p-3.5 ${cardCls}`}>
                    <p className="text-[10.5px] uppercase tracking-wider text-zinc-400">Terjadwal Acak</p>
                    <p className="mt-1 text-2xl font-black text-[#D49B27]">{state.counts.scheduled_total}</p>
                    <p className="mt-0.5 text-[11px] text-zinc-500">menunggu waktu asli tiba</p>
                  </div>
                  <div className={`rounded-xl border p-3.5 ${cardCls}`}>
                    <p className="text-[10.5px] uppercase tracking-wider text-zinc-400">Heartbeat MCP</p>
                    <p className="mt-1 text-sm font-bold text-[#F4EDE2]">
                      {state.last_mcp_heartbeat ? `Aktif ${timeAgo(state.last_mcp_heartbeat)}` : 'Standby'}
                    </p>
                    <p className="mt-0.5 text-[11px] text-zinc-500">server: dopamind-mcp</p>
                  </div>
                </div>

                <SettingRow
                  title="Ritme Pengiriman Balasan"
                  description="Realistis meniru jeda manusia asli (2–55 menit sesuai gaya warga). Cepat (~18–75 dtk). Instan (2–6 dtk)."
                  isDark={isDark}
                >
                  <div className="flex gap-1 rounded-lg bg-black/25 p-1">
                    {(['realistic', 'fast', 'instant'] as TimingMode[]).map((m) => (
                      <button
                        key={m}
                        onClick={() => updateSettings({ timing_mode: m })}
                        className={`rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                          state.timing_mode === m ? 'bg-[#D92D20] text-white' : 'text-zinc-400 hover:text-white'
                        }`}
                      >
                        {m === 'realistic' ? 'Realistis' : m === 'fast' ? 'Cepat' : 'Instan'}
                      </button>
                    ))}
                  </div>
                </SettingRow>

                <div className={`rounded-xl border p-4 text-xs leading-relaxed ${isDark ? 'border-[#D49B27]/30 bg-[#D49B27]/[0.07] text-zinc-200' : 'border-amber-300 bg-amber-50 text-zinc-800'}`}>
                  <p className="font-bold text-[#E58E26]">Mode Catch-Up Offline Aktif</p>
                  <p className="mt-1">
                    Jika kamu mengirim pesan pukul <strong>16:13</strong> lalu menutup aplikasi dan kembali pukul <strong>17:13</strong>, semua balasan yang jadwal aslinya sudah lewat akan langsung masuk saat kamu terhubung dengan <strong>cap waktu asli di tengah offline</strong> (mis. 16:37), bukan jam saat kamu login kembali.
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={async () => {
                      await api('/api/world/request-dialogue', {
                        method: 'POST',
                        body: JSON.stringify({
                          app: 'tiktoxin',
                          topic: 'Debat antar warga: karier, AI, FOMO, relasi, tidur, keuangan, dan olahraga',
                        }),
                      });
                      await loadSectionData();
                      onRefreshAll();
                    }}
                    className="rounded-lg bg-[#D95B26] px-3 py-1.5 text-xs font-bold text-white hover:brightness-110"
                  >
                    + Picu Obrolan Antar-Warga
                  </button>
                  <button
                    onClick={() => {
                      copyTextSafe(mcpPrompt);
                      setCopiedPrompt(true);
                      setTimeout(() => setCopiedPrompt(false), 1800);
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold ${isDark ? 'border-white/15 hover:bg-white/10' : 'border-zinc-300 hover:bg-zinc-100'}`}
                  >
                    {copiedPrompt ? <Check className="h-3.5 w-3.5 text-[#E58E26]" /> : <Copy className="h-3.5 w-3.5" />}
                    {copiedPrompt ? 'Prompt Disalin' : 'Salin Prompt MCP'}
                  </button>
                  {queueData.scheduled_items.length > 0 && (
                    <button
                      onClick={flushNow}
                      disabled={flushing}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#D49B27] px-3 py-1.5 text-xs font-bold text-black hover:brightness-110"
                    >
                      <Zap className="h-3.5 w-3.5" /> Kirim Semua Sekarang
                    </button>
                  )}
                  <button onClick={loadSectionData} className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs text-zinc-400 hover:text-white">
                    <RefreshCw className="h-3.5 w-3.5" /> Segarkan
                  </button>
                </div>

                {/* Pending */}
                <div className="space-y-2">
                  <h3 className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">Event Menunggu Respons ({queueData.mcp_pending.length})</h3>
                  {queueData.mcp_pending.length === 0 ? (
                    <p className={`rounded-xl border border-dashed p-4 text-center text-xs text-zinc-500 ${isDark ? 'border-white/10' : 'border-zinc-300'}`}>
                      Antrian kosong.
                    </p>
                  ) : (
                    queueData.mcp_pending.map((q) => (
                      <div key={q.id} className={`rounded-xl border p-3 text-xs ${cardCls}`}>
                        <div className="flex items-center justify-between">
                          <span className="font-bold uppercase text-[#E58E26]">{q.app} • {q.event_type}</span>
                          <span className="text-[10.5px] text-zinc-500">{timeAgo(q.created_at)}</span>
                        </div>
                        <p className="mt-1 line-clamp-2 text-zinc-300">
                          {q.payload?.caption || q.payload?.user_message || q.payload?.user_comment || q.payload?.title}
                        </p>
                      </div>
                    ))
                  )}
                </div>

                {/* Scheduled */}
                <div className="space-y-2">
                  <h3 className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">Sedang Mengantre Waktu ({queueData.scheduled_items.length})</h3>
                  {queueData.scheduled_items.length === 0 ? (
                    <p className="text-xs text-zinc-500">Belum ada balasan terjadwal saat ini.</p>
                  ) : (
                    queueData.scheduled_items.map((it) => (
                      <div key={it.id} className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs ${cardCls}`}>
                        <div className="min-w-0">
                          <span className="font-semibold" style={{ color: it.persona?.accent_color || '#F4EDE2' }}>
                            {it.persona?.display_name || it.persona_id}
                          </span>{' '}
                          <span className="text-zinc-500">• {it.kind}</span>
                          {it.body && <p className="truncate text-[11px] text-zinc-400">{it.body}</p>}
                        </div>
                        <span className="shrink-0 rounded-full bg-[#E58E26]/15 px-2.5 py-0.5 text-[10px] font-bold text-[#E58E26]">
                          {countdownLabel(it.deliver_at)}
                        </span>
                      </div>
                    ))
                  )}
                </div>

                {/* MCP JSON */}
                <div className={`rounded-xl border p-3.5 ${cardCls}`}>
                  <div className="mb-2 flex items-center justify-between">
                    <p className="text-[11px] font-semibold text-zinc-400">Konfigurasi mcp_config.json</p>
                    <button
                      onClick={() => {
                        copyTextSafe(mcpConfigJson);
                        setCopiedConfig(true);
                        setTimeout(() => setCopiedConfig(false), 1800);
                      }}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#E58E26] hover:underline"
                    >
                      {copiedConfig ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                      {copiedConfig ? 'Disalin' : 'Salin JSON'}
                    </button>
                  </div>
                  <pre className="overflow-x-auto text-[11px] text-zinc-300">{mcpConfigJson}</pre>
                </div>
              </div>
            )}

            {section === 'display' && (
              <div>
                <SettingRow
                  title="Tema Tampilan"
                  description="Beralih antara antarmuka gelap hangat dan terang."
                  isDark={isDark}
                >
                  <button
                    onClick={() => updateSettings({ theme: isDark ? 'light' : 'dark' })}
                    className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-1.5 text-xs font-semibold ${isDark ? 'border-white/15 bg-white/[0.06]' : 'border-zinc-300 bg-zinc-100'}`}
                  >
                    {isDark ? <Moon className="h-3.5 w-3.5 text-[#E58E26]" /> : <Sun className="h-3.5 w-3.5 text-[#D95B26]" />}
                    {isDark ? 'Gelap' : 'Terang'}
                  </button>
                </SettingRow>
                <SettingRow
                  title="Label Archetype Warga"
                  description="Matikan untuk menyembunyikan peran psikologis agar terasa 100% seperti medsos asli."
                  isDark={isDark}
                >
                  <div className="flex items-center gap-2">
                    {state.spoiler_tags ? <Eye className="h-4 w-4 text-[#E58E26]" /> : <EyeOff className="h-4 w-4 text-zinc-500" />}
                    <TogglePill checked={Boolean(state.spoiler_tags)} onChange={() => updateSettings({ spoiler_tags: !state.spoiler_tags })} label="Label Archetype" />
                  </div>
                </SettingRow>
                <SettingRow
                  title="Suara Notifikasi Halus"
                  description="Putar bunyi pelan ketika balasan atau komentar baru tiba."
                  isDark={isDark}
                >
                  <div className="flex items-center gap-2">
                    {state.sound_enabled ? <Volume2 className="h-4 w-4 text-[#E58E26]" /> : <VolumeX className="h-4 w-4 text-zinc-500" />}
                    <TogglePill checked={Boolean(state.sound_enabled)} onChange={() => updateSettings({ sound_enabled: !state.sound_enabled })} label="Suara notifikasi" />
                  </div>
                </SettingRow>
                <SettingRow
                  title="Tema Ruang Obrolan Chatarsis"
                  description="Ubah latar ruang chat pribadi maupun grup."
                  isDark={isDark}
                >
                  <div className="flex flex-wrap gap-1.5">
                    {CHAT_THEMES.map((t) => (
                      <button
                        key={t.id}
                        onClick={() => updateSettings({ chat_theme: t.id })}
                        className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold ${
                          (state.chat_theme || 'default') === t.id
                            ? 'border-[#D95B26] bg-[#D95B26] text-white'
                            : isDark
                              ? 'border-white/12 text-zinc-400 hover:text-white'
                              : 'border-zinc-300 text-zinc-700'
                        }`}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>
                </SettingRow>
              </div>
            )}

            {section === 'ai' && (
              <div className="space-y-4">
                {/* Primary AI Engine Switch: OmniRoute (default) vs Antigravity MCP */}
                <div className={`rounded-xl border p-4 space-y-3 ${cardCls}`}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-bold">Otak AI Utama</p>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-bold ${
                        (state.ai_engine || 'omniroute') === 'omniroute'
                          ? 'bg-[#D95B26]/20 text-[#E58E26]'
                          : 'bg-[#25f4ee]/20 text-[#25f4ee]'
                      }`}
                    >
                      {(state.ai_engine || 'omniroute') === 'omniroute' ? 'OmniRoute (Default)' : 'Antigravity MCP'}
                    </span>
                  </div>
                  <div className="grid gap-2.5 sm:grid-cols-2" role="group" aria-label="Pilih otak AI utama">
                    <button
                      type="button"
                      aria-pressed={(state.ai_engine || 'omniroute') === 'omniroute'}
                      onClick={async () => {
                        await updateSettings({ ai_engine: 'omniroute' });
                        await loadSectionData();
                      }}
                      className={`rounded-xl border p-3 text-left transition ${
                        (state.ai_engine || 'omniroute') === 'omniroute'
                          ? isDark
                            ? 'border-[#D95B26] bg-[#D95B26]/15 text-[#F4EDE2]'
                            : 'border-[#D95B26] bg-orange-50 text-zinc-900'
                          : isDark
                            ? 'border-white/10 bg-black/25 text-zinc-300 hover:bg-white/[0.05]'
                            : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100'
                      }`}
                    >
                      <div className="flex items-center gap-2 text-xs font-bold">
                        <Cpu className={`h-4 w-4 ${(state.ai_engine || 'omniroute') === 'omniroute' ? 'text-[#E58E26]' : 'text-zinc-500'}`} />
                        <span>OmniRoute (Default)</span>
                      </div>
                      <p className={`mt-1 text-[11px] leading-relaxed ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                        Balasan otomatis lewat router lokal (localhost:20128/v1), cocok untuk Laptop & Android.
                      </p>
                    </button>
                    <button
                      type="button"
                      aria-pressed={state.ai_engine === 'antigravity'}
                      onClick={async () => {
                        await updateSettings({ ai_engine: 'antigravity' });
                        await loadSectionData();
                      }}
                      className={`rounded-xl border p-3 text-left transition ${
                        state.ai_engine === 'antigravity'
                          ? isDark
                            ? 'border-[#25f4ee] bg-[#25f4ee]/12 text-[#F4EDE2]'
                            : 'border-cyan-500 bg-cyan-50 text-zinc-900'
                          : isDark
                            ? 'border-white/10 bg-black/25 text-zinc-300 hover:bg-white/[0.05]'
                            : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100'
                      }`}
                    >
                      <div className="flex items-center gap-2 text-xs font-bold">
                        <Sparkles className={`h-4 w-4 ${state.ai_engine === 'antigravity' ? 'text-[#25f4ee]' : 'text-zinc-500'}`} />
                        <span>Antigravity (MCP)</span>
                      </div>
                      <p className={`mt-1 text-[11px] leading-relaxed ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                        Semua event masuk antrian MCP untuk dibalas langsung oleh Antigravity.
                      </p>
                    </button>
                  </div>
                </div>

                {/* Live OmniRoute Health & One-Click Launch */}
                <div
                  className={`rounded-xl border p-4 space-y-3 ${
                    bridgeStatus?.probe?.ok
                      ? isDark
                        ? 'border-[#E58E26]/40 bg-[#E58E26]/[0.08]'
                        : 'border-amber-300 bg-amber-50'
                      : isDark
                        ? 'border-[#D92D20]/40 bg-[#D92D20]/[0.08]'
                        : 'border-red-300 bg-red-50'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2 text-xs font-bold">
                        {bridgeStatus?.probe?.ok ? (
                          <CheckCircle2 className="h-4 w-4 text-[#E58E26]" />
                        ) : (
                          <AlertTriangle className="h-4 w-4 text-[#D92D20]" />
                        )}
                        <span>
                          {bridgeStatus?.probe?.ok
                            ? `OmniRoute Terhubung (${bridgeStatus.probe.latency_ms}ms)`
                            : 'OmniRoute / Router Belum Aktif'}
                        </span>
                      </div>
                      <p className="text-[11.5px] text-zinc-300 leading-relaxed">
                        {bridgeStatus?.probe?.ok
                          ? `Endpoint ${bridgeStatus.probe.endpoint} merespons normal.${bridgeStatus.probe.models?.length ? ` Model tersedia: ${bridgeStatus.probe.models.slice(0, 5).join(', ')}` : ''}`
                          : bridgeStatus?.probe?.error || 'Sedang memeriksa status router lokal di port 20128...'}
                      </p>
                      {bridgeStatus?.detected?.installed_path && (
                        <p className="text-[10.5px] font-mono text-zinc-400">
                          Terdeteksi: {bridgeStatus.detected.installed_path}
                        </p>
                      )}
                      {llmForm.provider === 'omniroute' && (state.llm_bridge.using_env_auth || bridgeStatus?.detected?.env_auth_ready) && (
                        <p className="inline-flex items-center gap-1 rounded-md border border-[#E58E26]/35 bg-[#E58E26]/12 px-2 py-0.5 text-[10.5px] font-semibold text-[#fde68a]">
                          <CheckCircle2 className="h-3 w-3" /> API Key otomatis aktif dari OMNIROUTE_API_KEY
                        </p>
                      )}
                    </div>
                    {!androidMode && (
                      <button
                        onClick={handleLaunchOmniRoute}
                        disabled={launchingOmni}
                        className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-[#D92D20] px-3.5 py-2 text-xs font-bold text-white transition hover:brightness-110 disabled:opacity-60"
                      >
                        <Power className="h-3.5 w-3.5" />
                        {launchingOmni ? 'Menyalakan...' : bridgeStatus?.probe?.ok ? 'Cek Ulang Router' : 'Nyalakan OmniRoute Sekarang'}
                      </button>
                    )}
                  </div>
                </div>

                <SettingRow
                  title="Respon Interaktif Lokal (Fallback Otomatis)"
                  description="Aktif jika mesin utama (OmniRoute / Antigravity MCP) sedang offline atau belum merespons setelah jeda aman."
                  isDark={isDark}
                >
                  <TogglePill
                    checked={state.interactive_fallback !== false}
                    onChange={() => updateSettings({ interactive_fallback: state.interactive_fallback === false })}
                    label="Respon interaktif lokal"
                  />
                </SettingRow>

                <SettingRow
                  title="Aktifkan LLM Bridge / OmniRoute"
                  description="Saat aktif, setiap event baru diteruskan ke router/provider pilihanmu."
                  isDark={isDark}
                >
                  <TogglePill
                    checked={Boolean(llmForm.enabled)}
                    onChange={() => setLlmForm({ ...llmForm, enabled: !llmForm.enabled })}
                    label="Aktifkan bridge LLM"
                  />
                </SettingRow>

                <div className={`rounded-xl border p-4 space-y-3 ${cardCls}`}>
                  <p className="text-xs font-bold">Konfigurasi Router / Provider</p>
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    <select
                      value={llmForm.provider}
                      onChange={(e) => {
                        const nextP = e.target.value as any;
                        setBridgeTestResult(null);
                        setLlmForm({
                          ...llmForm,
                          provider: nextP,
                          endpoint:
                            nextP === 'omniroute'
                              ? bridgeStatus?.detected?.configured_base_url || 'http://127.0.0.1:20128/v1'
                              : nextP === 'ollama'
                                ? 'http://127.0.0.1:11434'
                                : '',
                          model: nextP === 'omniroute' ? 'antigravity/gemini-3-flash' : llmForm.model,
                        });
                      }}
                      className={`rounded-lg border px-3 py-2 text-xs outline-none ${inputCls}`}
                    >
                      <option value="omniroute">OmniRoute (localhost:20128/v1)</option>
                      <option value="gemini">Google Gemini API</option>
                      <option value="openai">OpenAI-compatible</option>
                      <option value="ollama">Ollama Lokal</option>
                    </select>
                    <input
                      value={llmForm.model}
                      onChange={(e) => setLlmForm({ ...llmForm, model: e.target.value })}
                      placeholder="Model (mis. antigravity/gemini-3-flash)"
                      className={`rounded-lg border px-3 py-2 text-xs outline-none ${inputCls}`}
                    />
                    <input
                      value={llmForm.endpoint}
                      onChange={(e) => setLlmForm({ ...llmForm, endpoint: e.target.value })}
                      placeholder="http://127.0.0.1:20128/v1"
                      className={`rounded-lg border px-3 py-2 text-xs outline-none ${inputCls}`}
                    />
                    <input
                      type="password"
                      value={llmForm.api_key}
                      onChange={(e) => setLlmForm({ ...llmForm, api_key: e.target.value })}
                      placeholder="API Key (opsional untuk OmniRoute/Ollama)"
                      className={`rounded-lg border px-3 py-2 text-xs outline-none ${inputCls}`}
                    />
                  </div>
                  {llmForm.provider === 'omniroute' && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[10.5px] text-zinc-400">Preset cepat:</span>
                      {[
                        { id: 'antigravity/gemini-3-flash', label: 'Gemini 3 Flash (Rekomendasi)' },
                        { id: 'antigravity/gemini-2.5-flash', label: 'Gemini 2.5 Flash' },
                        { id: 'antigravity/gemini-3.1-flash-lite', label: 'Flash Lite (Cepat)' },
                        { id: 'kilocode/openrouter/free', label: 'OpenRouter Free' },
                      ].map((preset) => (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => setLlmForm({ ...llmForm, model: preset.id })}
                          className={`rounded-md border px-2 py-1 text-[10.5px] font-semibold transition ${
                            llmForm.model === preset.id
                              ? 'border-[#E58E26] bg-[#E58E26]/15 text-[#fde68a]'
                              : isDark
                                ? 'border-white/12 text-zinc-300 hover:bg-white/10'
                                : 'border-zinc-300 text-zinc-700 hover:bg-zinc-100'
                          }`}
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>
                  )}
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      onClick={async () => {
                        setSavingLlm(true);
                        await updateSettings({ llm_bridge: llmForm });
                        setSavingLlm(false);
                        loadSectionData();
                      }}
                      className="rounded-lg bg-[#D95B26] px-4 py-1.5 text-xs font-bold text-white hover:brightness-110"
                    >
                      {savingLlm ? 'Menyimpan...' : 'Simpan Pengaturan Bridge'}
                    </button>
                    <button
                      onClick={async () => {
                        setTestingBridge(true);
                        setBridgeTestResult(null);
                        try {
                          const r = await api('/api/llm-bridge/test', {
                            method: 'POST',
                            body: JSON.stringify({ ...llmForm, test_completion: true }),
                          });
                          setBridgeTestResult(r);
                        } catch (err: any) {
                          setBridgeTestResult({ ok: false, error: err.message });
                        } finally {
                          setTestingBridge(false);
                        }
                      }}
                      className={`rounded-lg border px-3.5 py-1.5 text-xs font-semibold ${isDark ? 'border-white/15 hover:bg-white/10' : 'border-zinc-300 hover:bg-zinc-100'}`}
                    >
                      {testingBridge ? 'Menguji...' : 'Tes Koneksi'}
                    </button>
                  </div>
                  {bridgeTestResult && (
                    <div
                      className={`rounded-lg border px-3 py-2 text-[11.5px] leading-relaxed ${
                        bridgeTestResult.ok
                          ? 'border-[#E58E26]/40 bg-[#E58E26]/10 text-[#fde68a]'
                          : 'border-[#D92D20]/40 bg-[#D92D20]/10 text-[#fca5a5]'
                      }`}
                    >
                      {bridgeTestResult.ok
                        ? `Terhubung (${bridgeTestResult.latency_ms}ms) ke ${bridgeTestResult.endpoint}${
                            bridgeTestResult.completion_model
                              ? ` • Completion aktif: ${bridgeTestResult.completion_model} (${bridgeTestResult.completion_latency_ms}ms)`
                              : ''
                          }${bridgeTestResult.models?.length ? ` • Models: ${bridgeTestResult.models.slice(0, 5).join(', ')}` : ''}`
                        : bridgeTestResult.error || `Belum terhubung ke ${bridgeTestResult.endpoint}.`}
                    </div>
                  )}
                </div>
              </div>
            )}

            {section === 'network' && (
              <div className="space-y-4">
                {androidMode ? (
                  <div className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4 ${cardCls}`}>
                    <div className="flex items-center gap-3">
                      <Smartphone className="h-5 w-5 text-[#E58E26]" />
                      <div>
                        <p className="text-xs font-bold">Mode Android (Opsi B saja)</p>
                        <p className="text-[11px] text-zinc-400">Terhubung ke server laptop di Wi-Fi/LAN yang sama.</p>
                      </div>
                    </div>
                    <button
                      onClick={() => openAndroidServerSettings()}
                      className="rounded-lg bg-[#D95B26] px-3.5 py-2 text-xs font-bold text-white hover:brightness-110"
                    >
                      Ganti Alamat Server Laptop
                    </button>
                  </div>
                ) : (
                  <div className={`rounded-xl border p-4 space-y-3 ${cardCls}`}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="inline-flex items-center gap-1.5 text-xs font-bold text-[#E58E26]">
                        <Wifi className="h-4 w-4" /> Koneksi HP Android (LAN Wi-Fi)
                      </p>
                      {lanInfo?.lan_ip && (
                        <button
                          onClick={async () => {
                            await copyTextSafe(`http://${lanInfo.lan_ip}:${lanInfo.port}`);
                            setCopiedLan(true);
                            setTimeout(() => setCopiedLan(false), 1800);
                          }}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#D95B26] px-3 py-1 text-[11px] font-bold text-white"
                        >
                          {copiedLan ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                          {copiedLan ? 'Disalin' : 'Salin URL'}
                        </button>
                      )}
                    </div>
                    {lanInfo?.lan_ip ? (
                      <>
                        <p className="text-xs text-zinc-300 leading-relaxed">
                          Pastikan laptop dan HP berada di Wi-Fi yang sama, lalu masukkan alamat ini di aplikasi Dopamind Android:
                        </p>
                        <code className="block rounded-lg bg-black/40 px-3 py-2 font-mono text-sm text-[#fde68a]">
                          http://{lanInfo.lan_ip}:{lanInfo.port}
                        </code>
                      </>
                    ) : (
                      <p className="text-xs text-zinc-400">Sedang mendeteksi IP LAN...</p>
                    )}
                  </div>
                )}
              </div>
            )}

            {section === 'storage' && (
              <div className="space-y-4">
                {libStats && (
                  <div className={`rounded-xl border p-4 space-y-3 ${cardCls}`}>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-bold">Library Media Lokal (Opsi A Cadangan)</span>
                      <span className="font-mono text-zinc-400">
                        {(libStats.total_bytes / 1024 ** 2).toFixed(1)} MB / 9.0 GB
                      </span>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-3">
                      {([
                        { key: 'tiktoxin', label: 'TikToxin', bar: 'bg-[#E02424]', data: libStats.apps.tiktoxin },
                        { key: 'miragram', label: 'Miragram', bar: 'bg-[#8F1D3A]', data: libStats.apps.miragram },
                        { key: 'chatarsis', label: 'Chatarsis Status', bar: 'bg-[#D95B26]', data: libStats.apps.chatarsis },
                      ] as const).map((row) => {
                        const pct = Math.min(100, Math.max(row.data.bytes > 0 ? 2 : 0, (row.data.bytes / libStats.cap_per_app_bytes) * 100));
                        return (
                          <div key={row.key} className="space-y-1">
                            <div className="flex justify-between text-[11px]">
                              <span className="font-semibold">{row.label} ({row.data.files})</span>
                              <span className="text-zinc-400">{(row.data.bytes / 1024 ** 2).toFixed(1)} MB</span>
                            </div>
                            <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                              <div className={`h-full rounded-full ${row.bar}`} style={{ width: `${pct}%` }} />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                <SettingRow
                  title="Ekspor Jurnal JSON"
                  description="Unduh seluruh postingan, komentar, obrolan, dan telemetri dalam satu file JSON."
                  isDark={isDark}
                >
                  <a
                    href="/api/export"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#D49B27] px-3.5 py-1.5 text-xs font-bold text-black hover:brightness-110"
                  >
                    <Download className="h-3.5 w-3.5" /> Ekspor JSON
                  </a>
                </SettingRow>
                <SettingRow
                  title="Reset ke Data Awal"
                  description="Hapus perubahan lokal dan bangun ulang postingan serta obrolan contoh."
                  isDark={isDark}
                >
                  <button
                    onClick={resetSeed}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#D92D20]/45 bg-[#D92D20]/15 px-3.5 py-1.5 text-xs font-bold text-[#fca5a5] hover:bg-[#D92D20]/25"
                  >
                    <RotateCcw className="h-3.5 w-3.5" /> Reset Data
                  </button>
                </SettingRow>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
