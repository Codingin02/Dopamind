import React, { useEffect, useState } from 'react';
import {
  X, Cpu, Activity, Users, Settings, Copy, Check, Zap, Clock,
  Download, RotateCcw, Sun, Moon, Eye, EyeOff, Volume2, VolumeX, RefreshCw,
  Wifi, LogOut, Smartphone, Lightbulb,
} from 'lucide-react';
import { api, countdownLabel, heatColor, heatLabel, timeAgo } from '../lib/api';
import { copyTextSafe, isAndroidClient, openAndroidServerSettings } from '../lib/platform';
import type { AnalyticsData, AppStateOverview, Persona, TimingMode } from '../lib/types';
import { Avatar } from './Avatar';
import { DopamindLogo } from './DopamindLogo';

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
  const [tab, setTab] = useState<'mcp' | 'telemetry' | 'personas' | 'settings'>(initialTab);
  const [queueData, setQueueData] = useState<{ mcp_pending: any[]; scheduled_items: any[] }>({
    mcp_pending: [],
    scheduled_items: [],
  });
  const [analytics, setAnalytics] = useState<AnalyticsData | null>(null);
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [copiedConfig, setCopiedConfig] = useState(false);
  const [copiedLan, setCopiedLan] = useState(false);
  const [lanInfo, setLanInfo] = useState<{ lan_ip: string | null; port: number; android_url: string | null; lan_urls: { name: string; ip: string; url: string }[] } | null>(null);
  const [selectedTrendIdx, setSelectedTrendIdx] = useState<number | null>(null);
  const [flushing, setFlushing] = useState(false);
  const [llmForm, setLlmForm] = useState(state.llm_bridge);
  const [savingLlm, setSavingLlm] = useState(false);
  const [testingBridge, setTestingBridge] = useState(false);
  const [bridgeTestResult, setBridgeTestResult] = useState<{
    ok: boolean;
    endpoint?: string;
    latency_ms?: number;
    models?: string[];
    error?: string;
  } | null>(null);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab, open]);

  useEffect(() => {
    setLlmForm(state.llm_bridge);
  }, [state.llm_bridge]);

  const loadTab = async () => {
    if (!open) return;
    if (tab === 'mcp') {
      const q = await api('/api/queue');
      setQueueData({ mcp_pending: q.mcp_pending, scheduled_items: q.scheduled_items });
    } else if (tab === 'telemetry') {
      const a = await api<AnalyticsData>('/api/analytics');
      setAnalytics(a);
    } else if (tab === 'settings' && !androidMode) {
      api('/api/network-info').then(setLanInfo).catch(() => {});
    }
  };

  useEffect(() => {
    loadTab();
  }, [open, tab]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const isDark = state.theme === 'dark';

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
      await loadTab();
      onRefreshAll();
    } finally {
      setFlushing(false);
    }
  }

  async function resetSeed() {
    if (!window.confirm('Reset seluruh postingan/chat lokal kembali ke data awal contoh?')) return;
    await api('/api/reset-seed', { method: 'POST' });
    onRefreshAll();
    loadTab();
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

  return (
    <div
      onClick={onClose}
      className="anim-fade-in fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 p-0 sm:p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`anim-scale-in flex max-h-[92vh] sm:max-h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-t-2xl sm:rounded-2xl border shadow-2xl ${
          isDark ? 'border-white/12 bg-[#101114] text-white' : 'border-zinc-200 bg-white text-zinc-900'
        }`}
      >
        {/* Header */}
        <div className={`flex items-center justify-between border-b px-5 py-3.5 ${isDark ? 'border-white/10' : 'border-zinc-200'}`}>
          <div className="flex items-center gap-3">
            <DopamindLogo size="sm" isDark={isDark} />
            <div>
              <h2 className="text-sm font-bold tracking-tight">Dopamind Command Center</h2>
              <p className="text-[11px] text-zinc-400">
                Antrian MCP • Telemetri Ego • Persona Agen • Pengaturan Detoks
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                onClose();
                onOpenWrapped();
              }}
              className="rounded-full bg-gradient-to-r from-[#25f4ee] via-emerald-400 to-[#4a5df9] px-3.5 py-1.5 text-[11px] font-bold text-black transition hover:brightness-110"
            >
              Rekap 3D Mingguan
            </button>
            <button
              onClick={onClose}
              className="rounded-full p-1.5 text-zinc-400 hover:bg-white/10 hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div className={`flex gap-1 overflow-x-auto border-b px-3 sm:px-4 py-2 ${isDark ? 'border-white/10 bg-black/25' : 'border-zinc-200 bg-zinc-50'}`}>
          {[
            { id: 'mcp', label: `Antrian MCP (${state.counts.pending_mcp})`, icon: Cpu },
            { id: 'telemetry', label: 'Cermin Ego', icon: Activity },
            { id: 'personas', label: `Persona (${personas.length})`, icon: Users },
            { id: 'settings', label: 'Pengaturan', icon: Settings },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setTab(item.id as any)}
                className={`flex shrink-0 items-center gap-1.5 sm:gap-2 rounded-xl px-2.5 sm:px-3 py-1.5 text-xs font-semibold transition ${
                  active
                    ? isDark
                      ? 'bg-white/12 text-cyan-300'
                      : 'bg-zinc-900 text-white'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {tab === 'mcp' && (
            <div className="space-y-4">
              <div className="grid gap-3 md:grid-cols-3">
                <div className={`rounded-2xl border p-3.5 ${isDark ? 'border-white/10 bg-white/[0.03]' : 'border-zinc-200 bg-zinc-50'}`}>
                  <p className="text-[11px] uppercase tracking-wider text-zinc-400">Menunggu Antigravity</p>
                  <p className="mt-1 text-2xl font-bold text-cyan-400">{state.counts.pending_mcp}</p>
                  <p className="mt-0.5 text-[11px] text-zinc-500">event belum dianalisis</p>
                </div>
                <div className={`rounded-2xl border p-3.5 ${isDark ? 'border-white/10 bg-white/[0.03]' : 'border-zinc-200 bg-zinc-50'}`}>
                  <p className="text-[11px] uppercase tracking-wider text-zinc-400">Terjadwal Acak</p>
                  <p className="mt-1 text-2xl font-bold text-amber-300">{state.counts.scheduled_total}</p>
                  <p className="mt-0.5 text-[11px] text-zinc-500">balasan sedang mengantre waktu</p>
                </div>
                <div className={`rounded-2xl border p-3.5 ${isDark ? 'border-white/10 bg-white/[0.03]' : 'border-zinc-200 bg-zinc-50'}`}>
                  <p className="text-[11px] uppercase tracking-wider text-zinc-400">Heartbeat MCP</p>
                  <p className="mt-1 text-sm font-semibold text-emerald-300">
                    {state.last_mcp_heartbeat ? `Aktif ${timeAgo(state.last_mcp_heartbeat)}` : 'Belum dipanggil'}
                  </p>
                  <p className="mt-0.5 text-[11px] text-zinc-500">server: dopamind-mcp</p>
                </div>
              </div>

              {/* Timing mode selector */}
              <div className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-3.5 ${isDark ? 'border-white/10 bg-white/[0.03]' : 'border-zinc-200 bg-zinc-50'}`}>
                <div>
                  <p className="text-xs font-semibold flex items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5 text-cyan-400" />
                    Ritme Pengiriman Balasan (Acak Bertahap)
                  </p>
                  <p className="text-[11px] text-zinc-400">
                    Realistis meniru jeda medsos asli (~25 dtk–40 mnt). Cepat (~4–95 dtk) cocok buat uji langsung.
                  </p>
                </div>
                <div className="flex gap-1.5">
                  {(['realistic', 'fast', 'instant'] as TimingMode[]).map((m) => (
                    <button
                      key={m}
                      onClick={() => updateSettings({ timing_mode: m })}
                      className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                        state.timing_mode === m
                          ? 'bg-cyan-400 text-black'
                          : isDark
                            ? 'bg-white/8 text-zinc-300 hover:bg-white/15'
                            : 'bg-zinc-200 text-zinc-700'
                      }`}
                    >
                      {m === 'realistic' ? 'Realistis' : m === 'fast' ? 'Cepat' : 'Instan'}
                    </button>
                  ))}
                </div>
              </div>

              {/* Quick prompt copier + Autonomous debate trigger */}
              <div className={`rounded-2xl border p-4 space-y-2.5 ${isDark ? 'border-cyan-500/25 bg-cyan-500/[0.04]' : 'border-cyan-600/25 bg-cyan-50'}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-bold text-cyan-300">Pemicu Cepat Antigravity (via MCP)</p>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      onClick={async () => {
                        await api('/api/world/request-dialogue', {
                          method: 'POST',
                          body: JSON.stringify({
                            app: 'tiktoxin',
                            topic: 'Debat antar 4–5 warga lintas topik: karier, AI/gadget, FOMO belanja, relasi/batas diri, tidur & kebiasaan, belajar, hobi, keuangan, olahraga, atau makna hidup',
                          }),
                        });
                        await loadTab();
                        onRefreshAll();
                      }}
                      className="inline-flex items-center gap-1 rounded-xl border border-emerald-500/35 bg-emerald-500/15 px-3 py-1 text-[11px] font-bold text-emerald-300 hover:bg-emerald-500/25"
                    >
                      + Picu Obrolan Antar-Warga
                    </button>
                    <button
                      onClick={() => {
                        navigator.clipboard.writeText(mcpPrompt);
                        setCopiedPrompt(true);
                        setTimeout(() => setCopiedPrompt(false), 1800);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-cyan-400 px-3 py-1 text-[11px] font-bold text-black hover:bg-cyan-300"
                    >
                      {copiedPrompt ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                      {copiedPrompt ? 'Disalin' : 'Salin Prompt'}
                    </button>
                  </div>
                </div>
                <p className="text-xs text-zinc-400 leading-relaxed">{mcpPrompt}</p>
              </div>

              {/* Pending MCP queue list */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-400">Event Menunggu Respons AI</h3>
                  <button
                    onClick={loadTab}
                    className="inline-flex items-center gap-1 text-[11px] text-zinc-400 hover:text-white"
                  >
                    <RefreshCw className="h-3 w-3" /> Muat ulang
                  </button>
                </div>
                {queueData.mcp_pending.length === 0 ? (
                  <p className="rounded-2xl border border-dashed border-white/10 p-4 text-center text-xs text-zinc-500">
                    Tidak ada antrian menunggu. Saat kamu memposting atau mengirim chat baru, event akan masuk ke sini.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {queueData.mcp_pending.map((q) => (
                      <div key={q.id} className={`rounded-2xl border p-3 text-xs ${isDark ? 'border-white/10 bg-black/30' : 'border-zinc-200'}`}>
                        <div className="flex items-center justify-between">
                          <span className="font-semibold uppercase text-cyan-400">
                            {q.app} • {q.event_type}
                          </span>
                          <span className="text-[11px] text-zinc-500">{timeAgo(q.created_at)}</span>
                        </div>
                        <p className="mt-1 line-clamp-2 text-zinc-300">
                          {q.payload?.caption || q.payload?.user_message || q.payload?.user_comment || q.payload?.title}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Scheduled staggered delivery list */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-400">
                    Sedang Mengantre Waktu Pengiriman ({queueData.scheduled_items.length})
                  </h3>
                  {queueData.scheduled_items.length > 0 && (
                    <button
                      onClick={flushNow}
                      disabled={flushing}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400/20 px-2.5 py-1 text-[11px] font-semibold text-amber-300 hover:bg-amber-400/30"
                    >
                      <Zap className="h-3 w-3" /> Kirim Semua Sekarang
                    </button>
                  )}
                </div>
                {queueData.scheduled_items.length === 0 ? (
                  <p className="text-xs text-zinc-500">Belum ada balasan terjadwal saat ini.</p>
                ) : (
                  <div className="space-y-1.5">
                    {queueData.scheduled_items.map((it) => (
                      <div key={it.id} className={`flex items-center justify-between rounded-2xl border px-3 py-2 text-xs ${isDark ? 'border-white/8 bg-white/[0.02]' : 'border-zinc-200'}`}>
                        <div className="min-w-0">
                          <span className="font-semibold" style={{ color: it.persona?.accent_color || '#fff' }}>
                            {it.persona?.display_name || it.persona_id}
                          </span>{' '}
                          <span className="text-zinc-500">• {it.kind}</span>
                          {it.body && <p className="truncate text-[11px] text-zinc-400">{it.body}</p>}
                        </div>
                        <span className="shrink-0 rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
                          {countdownLabel(it.deliver_at)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* MCP Config snippet */}
              <div className={`rounded-2xl border p-3.5 ${isDark ? 'border-white/10 bg-black/40' : 'border-zinc-200 bg-zinc-50'}`}>
                <div className="mb-2 flex items-center justify-between">
                  <p className="text-[11px] font-semibold text-zinc-400">Konfigurasi `mcp_config.json`</p>
                  <button
                    onClick={() => {
                      navigator.clipboard.writeText(mcpConfigJson);
                      setCopiedConfig(true);
                      setTimeout(() => setCopiedConfig(false), 1800);
                    }}
                    className="inline-flex items-center gap-1 text-[11px] text-cyan-400 hover:underline"
                  >
                    {copiedConfig ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                    {copiedConfig ? 'Disalin' : 'Salin JSON'}
                  </button>
                </div>
                <pre className="overflow-x-auto text-[11px] text-zinc-300">{mcpConfigJson}</pre>
              </div>
            </div>
          )}

          {tab === 'telemetry' && analytics && (
            <div className="space-y-5">
              {/* Clarity Score Donut Gauge + 5-Axis Radar Chart + Community Mirror */}
              {analytics.evaluation && (
                <div className="grid gap-4 lg:grid-cols-3">
                  {/* Donut Clarity Score */}
                  {(() => {
                    const score = analytics.evaluation?.clarity_score ?? Math.max(10, 100 - analytics.overview.avg_ego_heat);
                    const r = 46;
                    const circ = 2 * Math.PI * r;
                    const offset = circ * (1 - score / 100);
                    const tone = score >= 72 ? '#34d399' : score >= 52 ? '#fbbf24' : '#f43f5e';
                    return (
                      <div className={`rounded-2xl border p-4 flex flex-col items-center justify-center text-center ${isDark ? 'border-white/10 bg-gradient-to-br from-white/[0.04] to-transparent' : 'border-zinc-200 bg-zinc-50'}`}>
                        <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">Skor Kejernihan</p>
                        <div className="relative mt-3 h-28 w-28">
                          <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90">
                            <circle cx="60" cy="60" r={r} fill="none" stroke={isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)'} strokeWidth="10" />
                            <circle
                              cx="60"
                              cy="60"
                              r={r}
                              fill="none"
                              stroke={tone}
                              strokeWidth="10"
                              strokeLinecap="round"
                              strokeDasharray={circ}
                              strokeDashoffset={offset}
                            />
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
                                <span className="font-semibold truncate text-rose-300">{analytics.evaluation.community_mirror.top_challenger.display_name}</span>
                              </div>
                            )}
                            {analytics.evaluation.community_mirror.top_supporter && (
                              <div className="flex justify-between gap-2">
                                <span className="text-zinc-500 shrink-0">Penyeimbang</span>
                                <span className="font-semibold truncate text-emerald-300">{analytics.evaluation.community_mirror.top_supporter.display_name}</span>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })()}

                  {/* 5-Axis SVG Pentagon Radar Chart */}
                  {analytics.evaluation.dimensions && analytics.evaluation.dimensions.length === 5 && (() => {
                    const dims = analytics.evaluation!.dimensions!;
                    const cx = 130;
                    const cy = 112;
                    const maxR = 72;
                    const angleOf = (i: number) => -Math.PI / 2 + (i * 2 * Math.PI) / 5;
                    const pt = (i: number, frac: number) => [
                      cx + Math.cos(angleOf(i)) * maxR * frac,
                      cy + Math.sin(angleOf(i)) * maxR * frac,
                    ];
                    const dataPoly = dims.map((d, i) => pt(i, d.score / 100).join(',')).join(' ');
                    return (
                      <div className={`rounded-2xl border p-4 ${isDark ? 'border-white/10 bg-white/[0.02]' : 'border-zinc-200 bg-zinc-50'}`}>
                        <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-400 text-center">Radar 5 Dimensi Psikologis</p>
                        <svg viewBox="0 0 260 225" className="mx-auto mt-1 h-[205px] w-full max-w-[260px]">
                          {[0.25, 0.5, 0.75, 1].map((lv) => (
                            <polygon
                              key={lv}
                              points={dims.map((_, i) => pt(i, lv).join(',')).join(' ')}
                              fill="none"
                              stroke={isDark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.1)'}
                              strokeWidth="1"
                            />
                          ))}
                          {dims.map((_, i) => {
                            const [ex, ey] = pt(i, 1);
                            return <line key={i} x1={cx} y1={cy} x2={ex} y2={ey} stroke={isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)'} />;
                          })}
                          <polygon points={dataPoly} fill="rgba(37,244,238,0.22)" stroke="#25f4ee" strokeWidth="2.2" />
                          {dims.map((d, i) => {
                            const [dx, dy] = pt(i, d.score / 100);
                            const [lx, ly] = pt(i, 1.28);
                            return (
                              <g key={d.key}>
                                <circle cx={dx} cy={dy} r="3.8" fill="#25f4ee" stroke="#090b0f" strokeWidth="1.2" />
                                <text x={lx} y={ly} textAnchor="middle" fill={isDark ? '#e4e4e7' : '#27272a'} fontSize="9.5" fontWeight="600">
                                  {d.label}
                                </text>
                                <text x={lx} y={ly + 11} textAnchor="middle" fill="#25f4ee" fontSize="9" fontWeight="700">
                                  {d.score}
                                </text>
                              </g>
                            );
                          })}
                        </svg>
                      </div>
                    );
                  })()}

                  {/* 3 Dynamic Weekly Action Tips */}
                  <div className={`rounded-2xl border p-4 space-y-2.5 ${isDark ? 'border-emerald-500/25 bg-emerald-500/[0.04]' : 'border-emerald-200 bg-emerald-50'}`}>
                    <p className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-emerald-400">
                      <Lightbulb className="h-3.5 w-3.5" /> 3 Langkah Minggu Ini
                    </p>
                    <div className="space-y-2">
                      {(analytics.evaluation.action_tips || []).map((tip, idx) => (
                        <div key={idx} className={`rounded-xl p-2.5 text-xs leading-relaxed ${isDark ? 'bg-black/30 text-zinc-200' : 'bg-white text-zinc-800'}`}>
                          <span className="mr-1.5 font-black text-emerald-400">{idx + 1}.</span>
                          {tip}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* Top KPI Strip */}
              <div className="grid gap-3 grid-cols-2 md:grid-cols-4">
                <div className={`rounded-2xl border p-4 ${isDark ? 'border-white/10 bg-white/[0.03]' : 'border-zinc-200 bg-zinc-50'}`}>
                  <p className="text-[11px] text-zinc-400">Rata-rata Panas Ego</p>
                  <div className="mt-1.5 flex items-center gap-2">
                    <span className="text-3xl font-black">{analytics.overview.avg_ego_heat}</span>
                    <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${heatColor(analytics.overview.avg_ego_heat)}`}>
                      {heatLabel(analytics.overview.avg_ego_heat)}
                    </span>
                  </div>
                </div>
                <div className={`rounded-2xl border p-4 ${isDark ? 'border-white/10 bg-white/[0.03]' : 'border-zinc-200 bg-zinc-50'}`}>
                  <p className="text-[11px] text-zinc-400">Evaluasi Diri</p>
                  <div className="mt-1.5 flex items-baseline gap-2.5 text-sm font-bold">
                    <span className="text-emerald-400">{analytics.evaluation?.balance.right_count ?? 0} benar</span>
                    <span className="text-zinc-600">/</span>
                    <span className="text-rose-400">{analytics.evaluation?.balance.wrong_count ?? 0} waspada</span>
                  </div>
                  <p className="mt-0.5 text-[10px] text-zinc-500">reflektif vs bias ego</p>
                </div>
                <div className={`rounded-2xl border p-4 ${isDark ? 'border-white/10 bg-white/[0.03]' : 'border-zinc-200 bg-zinc-50'}`}>
                  <p className="text-[11px] text-zinc-400">Total Kata & Kalimat</p>
                  <p className="mt-1.5 text-xl font-black">
                    {analytics.evaluation?.word_stats.total_words ?? 0} <span className="text-xs font-medium text-zinc-400">kata</span>
                  </p>
                  <p className="mt-0.5 text-[10px] text-zinc-500">
                    {analytics.evaluation?.word_stats.total_sentences ?? 0} kalimat • avg {analytics.evaluation?.word_stats.avg_words_per_entry ?? 0} kata/post
                  </p>
                </div>
                <div className={`rounded-2xl border p-4 ${isDark ? 'border-white/10 bg-white/[0.03]' : 'border-zinc-200 bg-zinc-50'}`}>
                  <p className="text-[11px] text-zinc-400">Token Antigravity & Bridge</p>
                  <p className="mt-1.5 text-xl font-black text-cyan-400">
                    {(analytics.token_stats?.total_tokens ?? 0).toLocaleString('id-ID')}
                  </p>
                  <p className="mt-0.5 text-[10px] text-zinc-500">
                    MCP {(analytics.token_stats?.mcp_tokens ?? 0).toLocaleString('id-ID')} • Omni {(analytics.token_stats?.omniroute_tokens ?? 0).toLocaleString('id-ID')}
                  </p>
                </div>
              </div>

              {/* SVG Trend Line Chart with bands + interactive tooltip */}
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
                  <div className={`rounded-2xl border p-4 space-y-2 ${isDark ? 'border-white/10 bg-white/[0.02]' : 'border-zinc-200'}`}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-400">Grafik Tren Panas Ego (0 = tenang, 100 = impulsif/pamer)</h3>
                      <span className="text-[10px] text-zinc-500">sentuh/klik titik untuk detail</span>
                    </div>
                    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-[165px]">
                      <defs>
                        <linearGradient id="egoGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#f43f5e" stopOpacity="0.32" />
                          <stop offset="100%" stopColor="#10b981" stopOpacity="0.03" />
                        </linearGradient>
                      </defs>
                      {/* Zone bands */}
                      <rect x={padX} y={yOf(100)} width={innerW} height={yOf(70) - yOf(100)} fill="rgba(244,63,94,0.08)" />
                      <rect x={padX} y={yOf(70)} width={innerW} height={yOf(40) - yOf(70)} fill="rgba(251,191,36,0.06)" />
                      <rect x={padX} y={yOf(40)} width={innerW} height={yOf(0) - yOf(40)} fill="rgba(52,211,153,0.06)" />
                      {[40, 70].map((lv) => {
                        const y = yOf(lv);
                        return (
                          <g key={lv}>
                            <line x1={padX} y1={y} x2={W - padX} y2={y} stroke="rgba(255,255,255,0.12)" strokeDasharray="4 4" />
                            <text x={4} y={y + 3} fill="#71717a" fontSize="9">{lv}</text>
                          </g>
                        );
                      })}
                      <path d={areaD} fill="url(#egoGrad)" />
                      <path d={lineD} fill="none" stroke="#f43f5e" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                      {xy.map((p, i) => {
                        const selected = activePt.index === p.index;
                        return (
                          <g
                            key={i}
                            className="cursor-pointer"
                            onMouseEnter={() => setSelectedTrendIdx(i)}
                            onClick={() => setSelectedTrendIdx(i)}
                          >
                            <circle cx={p.x} cy={p.y} r={selected ? 7 : 4.5} fill={p.ego_heat >= 62 ? '#f43f5e' : p.ego_heat <= 42 ? '#34d399' : '#fbbf24'} stroke="#0b0b0d" strokeWidth="1.5" />
                            {(xy.length <= 12 || i % 2 === 0 || i === xy.length - 1) && (
                              <text x={p.x} y={H - 4} textAnchor="middle" fill="#a1a1aa" fontSize="9">{p.date_label}</text>
                            )}
                          </g>
                        );
                      })}
                    </svg>
                    {activePt && (
                      <div className={`flex flex-wrap items-center justify-between gap-2 rounded-xl px-3 py-2 text-[11px] ${isDark ? 'bg-black/35 text-zinc-200' : 'bg-zinc-100 text-zinc-800'}`}>
                        <span className="truncate">
                          <strong className="uppercase text-cyan-300">{activePt.source_app}</strong> · {activePt.domain_label} · {activePt.date_label} — {activePt.summary}
                        </span>
                        <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-bold ${heatColor(activePt.ego_heat)}`}>
                          Ego {activePt.ego_heat}
                        </span>
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Kapan Aku Salah vs Kapan Aku Benar */}
              {analytics.evaluation && (
                <div className="grid gap-4 md:grid-cols-2">
                  <div className={`rounded-2xl border p-4 space-y-2.5 ${isDark ? 'border-rose-500/25 bg-rose-500/[0.04]' : 'border-rose-200 bg-rose-50'}`}>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-rose-400">
                      Bagian yang Perlu Dikoreksi ({analytics.evaluation.balance.wrong_count})
                    </h3>
                    <div className="flex flex-wrap gap-1.5">
                      {analytics.evaluation.balance.wrong_reasons.map((r) => (
                        <span key={r.pattern} className="rounded-full bg-rose-500/15 px-2.5 py-0.5 text-[10px] font-semibold text-rose-300">
                          {r.label} ({r.count})
                        </span>
                      ))}
                    </div>
                    <div className="space-y-1.5 text-xs">
                      {analytics.evaluation.balance.wrong_examples.map((ex, i) => (
                        <div key={i} className="rounded-xl bg-black/25 p-2.5 text-zinc-300">
                          <span className="text-[10px] font-semibold text-rose-300 uppercase">{ex.app} • {ex.domain_label} • Ego {ex.ego_heat}</span>
                          <p className="mt-0.5">{ex.text}</p>
                        </div>
                      ))}
                      {analytics.evaluation.balance.wrong_examples.length === 0 && (
                        <p className="text-zinc-500 text-xs">Belum ada pola ego tinggi tercatat.</p>
                      )}
                    </div>
                  </div>

                  <div className={`rounded-2xl border p-4 space-y-2.5 ${isDark ? 'border-emerald-500/25 bg-emerald-500/[0.04]' : 'border-emerald-200 bg-emerald-50'}`}>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-emerald-400">
                      Bagian yang Sudah Benar / Membumi ({analytics.evaluation.balance.right_count})
                    </h3>
                    <div className="flex flex-wrap gap-1.5">
                      {analytics.evaluation.balance.right_reasons.map((r) => (
                        <span key={r.pattern} className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-300">
                          {r.label} ({r.count})
                        </span>
                      ))}
                    </div>
                    <div className="space-y-1.5 text-xs">
                      {analytics.evaluation.balance.right_examples.map((ex, i) => (
                        <div key={i} className="rounded-xl bg-black/25 p-2.5 text-zinc-300">
                          <span className="text-[10px] font-semibold text-emerald-300 uppercase">{ex.app} • {ex.domain_label} • Ego {ex.ego_heat}</span>
                          <p className="mt-0.5">{ex.text}</p>
                        </div>
                      ))}
                      {analytics.evaluation.balance.right_examples.length === 0 && (
                        <p className="text-zinc-500 text-xs">Tulis refleksi jujur untuk melihat progresmu di sini.</p>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* Word & Sentence Statistics + 24-hour Impulse Histogram */}
              {analytics.evaluation && (
                <div className="grid gap-4 md:grid-cols-2">
                  <div className={`rounded-2xl border p-4 space-y-3 ${isDark ? 'border-white/10 bg-white/[0.02]' : 'border-zinc-200'}`}>
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-400">Statistik Kata & Kalimat</h3>
                      <span className="text-[10px] text-zinc-500">{analytics.evaluation.word_stats.total_entries} tulisanmu</span>
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div className="rounded-xl bg-rose-500/10 px-3 py-2">
                        <span className="text-[10px] text-rose-300 block">Kata Ego / Flex</span>
                        <span className="text-lg font-black text-rose-200">{analytics.evaluation.word_stats.ego_word_count}</span>
                      </div>
                      <div className="rounded-xl bg-emerald-500/10 px-3 py-2">
                        <span className="text-[10px] text-emerald-300 block">Kata Refleksi / Tenang</span>
                        <span className="text-lg font-black text-emerald-200">{analytics.evaluation.word_stats.reflection_word_count}</span>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {analytics.evaluation.word_stats.top_words.map((tw) => (
                        <span key={tw.word} className="rounded-full border border-white/10 bg-white/[0.05] px-2.5 py-0.5 text-[11px] text-zinc-200">
                          {tw.word} <strong className="text-cyan-300">{tw.count}</strong>
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className={`rounded-2xl border p-4 space-y-3 ${isDark ? 'border-white/10 bg-white/[0.02]' : 'border-zinc-200'}`}>
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-400">Jam Aktif Menulis (00–23 WIB)</h3>
                      <span className="text-[10px] text-rose-300">merah = rawan impuls malam</span>
                    </div>
                    <div className="flex h-[108px] items-end gap-1 pt-2">
                      {analytics.evaluation.word_stats.hour_histogram.map((h) => {
                        const maxH = Math.max(1, ...analytics.evaluation!.word_stats.hour_histogram.map((x) => x.count));
                        const pct = h.count > 0 ? Math.max(20, Math.round((h.count / maxH) * 100)) : 5;
                        const isLate = h.hour >= 23 || h.hour < 5;
                        return (
                          <div key={h.hour} className="flex h-full flex-1 flex-col items-center justify-end gap-1" title={`${String(h.hour).padStart(2, '0')}:00 — ${h.count} tulisan`}>
                            <div
                              className={`w-full rounded-t-sm ${isLate ? 'bg-rose-400' : 'bg-cyan-400'}`}
                              style={{ height: `${pct}%`, opacity: h.count > 0 ? 0.95 : 0.18 }}
                            />
                            <span className="h-[10px] text-[8px] leading-none text-zinc-500">
                              {h.hour % 6 === 0 ? String(h.hour).padStart(2, '0') : ''}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* Existing Domain & Persona Bars */}
              <div className="grid gap-4 md:grid-cols-2">
                <div className={`rounded-2xl border p-4 space-y-2.5 ${isDark ? 'border-white/10 bg-white/[0.02]' : 'border-zinc-200'}`}>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-400">Panas Ego per Sektor</h3>
                  {analytics.by_domain.map((d) => (
                    <div key={d.domain} className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span>{d.label} ({d.count})</span>
                        <span className="font-semibold text-zinc-300">{d.avg_heat}/100</span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-white/8">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${d.avg_heat}%`,
                            background: d.avg_heat >= 70 ? '#f43f5e' : d.avg_heat >= 48 ? '#fbbf24' : '#34d399',
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>

                <div className={`rounded-2xl border p-4 space-y-2 ${isDark ? 'border-white/10 bg-white/[0.02]' : 'border-zinc-200'}`}>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-400">Porsi Suara Persona</h3>
                  {analytics.persona_stats.slice(0, 10).map((ps) => {
                    const max = Math.max(1, ...analytics.persona_stats.map((x) => x.delivered_count));
                    return (
                      <div key={ps.id} className="flex items-center gap-2 text-xs">
                        <span className="w-36 shrink-0 truncate font-medium">{ps.display_name}</span>
                        <div className="h-2 flex-1 overflow-hidden rounded-full bg-white/8">
                          <div
                            className="h-full rounded-full"
                            style={{
                              width: `${(ps.delivered_count / max) * 100}%`,
                              backgroundColor: ps.accent_color,
                            }}
                          />
                        </div>
                        <span className="w-6 text-right text-zinc-400">{ps.delivered_count}</span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Token Ledger (Antigravity MCP & OmniRoute) */}
              {analytics.token_stats && (
                <div className={`rounded-2xl border p-4 space-y-2.5 ${isDark ? 'border-cyan-500/20 bg-cyan-500/[0.03]' : 'border-zinc-200'}`}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-cyan-300">Pemakaian Token (Antigravity MCP & OmniRoute)</h3>
                    <span className="text-[10px] text-zinc-500">
                      {analytics.token_stats.total_calls} panggilan • MCP estimasi (~4 karakter/token), OmniRoute/API exact
                    </span>
                  </div>
                  {analytics.token_stats.recent_logs.length === 0 ? (
                    <p className="text-xs text-zinc-500">Belum ada panggilan MCP atau OmniRoute tercatat di sesi ini.</p>
                  ) : (
                    <div className="space-y-1 text-[11px]">
                      {analytics.token_stats.recent_logs.slice(0, 6).map((log) => (
                        <div key={log.id} className="flex items-center justify-between rounded-xl bg-black/25 px-3 py-1.5">
                          <span className="truncate text-zinc-300">
                            <strong className="text-cyan-300">{log.source}</strong> • {log.tool_name} ({log.model_label})
                          </span>
                          <span className="shrink-0 font-mono text-zinc-200">
                            {log.total_tokens.toLocaleString('id-ID')} tok {log.is_estimated ? '~est' : 'exact'}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <div className="space-y-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-400">Log Cermin Terbaru</h3>
                {analytics.recent_telemetry.map((t) => (
                  <div key={t.id} className={`rounded-2xl border p-3 text-xs ${isDark ? 'border-white/8 bg-black/30' : 'border-zinc-200'}`}>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-zinc-200">
                        {t.source_app.toUpperCase()} • {t.domain_label}
                      </span>
                      <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${heatColor(t.ego_heat)}`}>
                        Ego {t.ego_heat}
                      </span>
                    </div>
                    {t.reflection_summary && <p className="mt-1 text-zinc-300">{t.reflection_summary}</p>}
                    {t.grounding_prompt && (
                      <p className="mt-1 text-emerald-300/90 italic">Refleksi: {t.grounding_prompt}</p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'personas' && (
            <div className="grid gap-3 md:grid-cols-2">
              {personas.map((p) => (
                <div key={p.id} className={`rounded-2xl border p-3.5 space-y-2 ${isDark ? 'border-white/10 bg-white/[0.025]' : 'border-zinc-200'}`}>
                  <div className="flex items-start gap-3">
                    <Avatar initials={p.initials} gradient={p.avatar_gradient} verified={Boolean(p.verified)} size="md" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-bold truncate">{p.display_name}</p>
                        <span
                          className="shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold"
                          style={{ borderColor: `${p.accent_color}55`, color: p.accent_color, background: `${p.accent_color}14` }}
                        >
                          {p.short_label}
                        </span>
                      </div>
                      <p className="text-[11px] text-zinc-500">@{p.handle} • {p.archetype}</p>
                    </div>
                  </div>
                  <p className="text-xs text-zinc-300 leading-relaxed">{p.role_summary}</p>
                  <p className="text-[11px] text-zinc-500">
                    Jeda realistis: {Math.round(p.min_delay_sec / 60 * 10) / 10}–{Math.round(p.max_delay_sec / 60)} menit
                  </p>
                </div>
              ))}
            </div>
          )}

          {tab === 'settings' && (
            <div className="anim-slide-up space-y-4">
              {/* Profile Quick Summary Card (no login, direct edit!) */}
              <div className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-4 ${isDark ? 'border-white/10 bg-white/[0.03]' : 'border-zinc-200 bg-zinc-50'}`}>
                <div className="flex items-center gap-3 min-w-0">
                  <Avatar initials={state.user_profile.avatar_initials} gradient={state.user_profile.avatar_color} size="md" />
                  <div className="min-w-0">
                    <p className="text-sm font-bold">{state.user_profile.display_name} <span className="text-xs font-normal text-zinc-400">@{state.user_profile.handle}</span></p>
                    <p className="truncate text-[11px] text-zinc-400">
                      {state.user_profile.location}{state.user_profile.birth_date ? ` · ${state.user_profile.birth_date}` : ''}{state.user_profile.hobbies ? ` · ${state.user_profile.hobbies}` : ''}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={onOpenProfileEdit}
                    className="anim-btn-press rounded-xl bg-[#21c063] px-4 py-2 text-xs font-bold text-black hover:brightness-110"
                  >
                    Edit Profil & Hobi
                  </button>
                  <button
                    onClick={async () => {
                      await updateSettings({ onboarding_done: false });
                      onClose();
                      onLoggedOut?.();
                    }}
                    className={`anim-btn-press inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold ${isDark ? 'border-amber-400/35 bg-amber-500/10 text-amber-200 hover:bg-amber-500/20' : 'border-amber-300 bg-amber-50 text-amber-800'}`}
                  >
                    <LogOut className="h-3.5 w-3.5" /> Keluar Sesi (Cek Mode Tamu)
                  </button>
                </div>
              </div>

              {/* LAN Connection (Desktop) / Switch Server (Android) */}
              {androidMode ? (
                <div className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-4 ${isDark ? 'border-cyan-500/25 bg-cyan-500/[0.06]' : 'border-cyan-200 bg-cyan-50'}`}>
                  <div className="flex items-center gap-3">
                    <Smartphone className="h-5 w-5 text-[#25f4ee]" />
                    <div>
                      <p className="text-xs font-bold">Mode Android (Opsi B saja)</p>
                      <p className="text-[11px] text-zinc-400">Terhubung ke server laptop di Wi-Fi/LAN yang sama.</p>
                    </div>
                  </div>
                  <button
                    onClick={() => openAndroidServerSettings()}
                    className="rounded-xl bg-[#25f4ee] px-3.5 py-2 text-xs font-bold text-black hover:brightness-110"
                  >
                    Ganti Alamat Server Laptop
                  </button>
                </div>
              ) : (
                <div className={`rounded-2xl border p-4 space-y-2 ${isDark ? 'border-cyan-500/25 bg-cyan-500/[0.05]' : 'border-cyan-200 bg-cyan-50'}`}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="inline-flex items-center gap-1.5 text-xs font-bold text-cyan-300">
                      <Wifi className="h-4 w-4" /> Koneksi HP Android (LAN Wi-Fi)
                    </p>
                    {lanInfo?.lan_ip && (
                      <button
                        onClick={async () => {
                          await copyTextSafe(`http://${lanInfo.lan_ip}:${lanInfo.port}`);
                          setCopiedLan(true);
                          setTimeout(() => setCopiedLan(false), 1800);
                        }}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#25f4ee] px-2.5 py-1 text-[11px] font-bold text-black"
                      >
                        {copiedLan ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                        {copiedLan ? 'Disalin' : 'Salin URL'}
                      </button>
                    )}
                  </div>
                  {lanInfo?.lan_ip ? (
                    <p className="text-xs text-zinc-300">
                      Pastikan laptop & HP di Wi-Fi sama, lalu masukkan <code className="rounded bg-black/40 px-1.5 py-0.5 font-mono text-cyan-200">http://{lanInfo.lan_ip}:{lanInfo.port}</code> di aplikasi Dopamind Android.
                    </p>
                  ) : (
                    <p className="text-xs text-zinc-400">Sedang mendeteksi IP LAN...</p>
                  )}
                </div>
              )}
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <button
                  onClick={() => updateSettings({ interactive_fallback: !state.interactive_fallback })}
                  className={`flex items-center justify-between rounded-xl border p-3.5 text-xs font-semibold ${isDark ? 'border-white/10 bg-white/[0.03]' : 'border-zinc-200 bg-zinc-50'}`}
                  title="Prioritas: MCP Antigravity -> OmniRoute/Bridge -> Respon Interaktif Lokal"
                >
                  <span>Respon Interaktif: {state.interactive_fallback !== false ? 'Aktif' : 'Mati'}</span>
                  <span className={`h-2.5 w-2.5 rounded-full ${state.interactive_fallback !== false ? 'bg-[#21c063]' : 'bg-zinc-600'}`} />
                </button>
                <button
                  onClick={() => updateSettings({ theme: isDark ? 'light' : 'dark' })}
                  className={`flex items-center justify-between rounded-xl border p-3.5 text-xs font-semibold ${isDark ? 'border-white/10 bg-white/[0.03]' : 'border-zinc-200 bg-zinc-50'}`}
                >
                  <span>Tema: {isDark ? 'Gelap' : 'Terang'}</span>
                  {isDark ? <Moon className="h-4 w-4 text-cyan-400" /> : <Sun className="h-4 w-4 text-amber-500" />}
                </button>
                <button
                  onClick={() => updateSettings({ spoiler_tags: !state.spoiler_tags })}
                  className={`flex items-center justify-between rounded-xl border p-3.5 text-xs font-semibold ${isDark ? 'border-white/10 bg-white/[0.03]' : 'border-zinc-200 bg-zinc-50'}`}
                >
                  <span>Label Archetype: {state.spoiler_tags ? 'Tampil' : 'Sembunyi'}</span>
                  {state.spoiler_tags ? <Eye className="h-4 w-4 text-emerald-400" /> : <EyeOff className="h-4 w-4 text-zinc-500" />}
                </button>
                <button
                  onClick={() => updateSettings({ sound_enabled: !state.sound_enabled })}
                  className={`flex items-center justify-between rounded-xl border p-3.5 text-xs font-semibold ${isDark ? 'border-white/10 bg-white/[0.03]' : 'border-zinc-200 bg-zinc-50'}`}
                >
                  <span>Suara Halus: {state.sound_enabled ? 'Aktif' : 'Mati'}</span>
                  {state.sound_enabled ? <Volume2 className="h-4 w-4 text-cyan-400" /> : <VolumeX className="h-4 w-4 text-zinc-500" />}
                </button>
              </div>

              {/* Optional autonomous LLM bridge (including OmniRoute!) */}
              <div className={`rounded-2xl border p-4 space-y-3 ${isDark ? 'border-white/10 bg-white/[0.02]' : 'border-zinc-200'}`}>
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-xs font-bold">Bridge LLM Otonom & OmniRoute (Opsional — Nonaktif Default)</p>
                    <p className="mt-0.5 text-[11px] text-zinc-400 leading-relaxed">
                      Default memakai MCP Antigravity tanpa API key. Bisa dihubungkan ke <strong>OmniRoute</strong> lokal (<code>http://127.0.0.1:20128/v1</code>), Gemini, OpenAI-compatible, atau Ollama. Mendukung transkrip suara via <code>/audio/transcriptions</code> (Whisper) saat teks Speech API kosong.
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={Boolean(llmForm.enabled)}
                    onChange={(e) => setLlmForm({ ...llmForm, enabled: e.target.checked })}
                    className="mt-1 h-4 w-4 shrink-0 accent-cyan-400"
                  />
                </div>
                <div className="grid gap-2.5 sm:grid-cols-2">
                  <select
                    value={llmForm.provider}
                    onChange={(e) => {
                      const nextP = e.target.value as any;
                      setBridgeTestResult(null);
                      setLlmForm({
                        ...llmForm,
                        provider: nextP,
                        endpoint: nextP === 'omniroute' ? 'http://127.0.0.1:20128/v1' : nextP === 'ollama' ? 'http://127.0.0.1:11434' : '',
                        model: nextP === 'omniroute' ? 'auto' : llmForm.model,
                      });
                    }}
                    className="rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-xs"
                  >
                    <option value="omniroute">OmniRoute (localhost:20128/v1)</option>
                    <option value="gemini">Google Gemini API</option>
                    <option value="openai">OpenAI-compatible</option>
                    <option value="ollama">Ollama Lokal</option>
                  </select>
                  <input
                    value={llmForm.model}
                    onChange={(e) => setLlmForm({ ...llmForm, model: e.target.value })}
                    placeholder="Model (mis. auto / gemini-2.5-flash)"
                    className="rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-xs"
                  />
                  <input
                    value={llmForm.endpoint}
                    onChange={(e) => setLlmForm({ ...llmForm, endpoint: e.target.value })}
                    placeholder="http://127.0.0.1:20128/v1"
                    className="rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-xs"
                  />
                  <input
                    type="password"
                    value={llmForm.api_key}
                    onChange={(e) => setLlmForm({ ...llmForm, api_key: e.target.value })}
                    placeholder="API Key (opsional utk OmniRoute/Ollama)"
                    className="rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-xs"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    onClick={async () => {
                      setSavingLlm(true);
                      await updateSettings({ llm_bridge: llmForm });
                      setSavingLlm(false);
                    }}
                    className="rounded-xl bg-white/12 px-3.5 py-1.5 text-xs font-semibold hover:bg-white/20"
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
                          body: JSON.stringify(llmForm),
                        });
                        setBridgeTestResult(r);
                      } catch (err: any) {
                        setBridgeTestResult({ ok: false, error: err.message });
                      } finally {
                        setTestingBridge(false);
                      }
                    }}
                    className="rounded-xl border border-cyan-500/35 bg-cyan-500/10 px-3.5 py-1.5 text-xs font-semibold text-cyan-300 hover:bg-cyan-500/20"
                  >
                    {testingBridge ? 'Menguji...' : 'Tes Koneksi OmniRoute / Bridge'}
                  </button>
                </div>
                {bridgeTestResult && (
                  <div className={`rounded-xl border px-3 py-2 text-[11px] ${bridgeTestResult.ok ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300' : 'border-amber-500/30 bg-amber-500/10 text-amber-200'}`}>
                    {bridgeTestResult.ok
                      ? `Terhubung (${bridgeTestResult.latency_ms}ms) ke ${bridgeTestResult.endpoint}${bridgeTestResult.models?.length ? ` • Models: ${bridgeTestResult.models.slice(0, 4).join(', ')}` : ''}`
                      : `Belum terhubung ke ${bridgeTestResult.endpoint || 'endpoint'}: ${bridgeTestResult.error || 'pastikan OmniRoute sedang berjalan di port 20128.'}`}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap gap-2 pt-1">
                <a
                  href="/api/export"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/20"
                >
                  <Download className="h-3.5 w-3.5" /> Ekspor Jurnal JSON
                </a>
                <button
                  onClick={resetSeed}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2 text-xs font-semibold text-rose-300 hover:bg-rose-500/20"
                >
                  <RotateCcw className="h-3.5 w-3.5" /> Reset ke Data Awal
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
