import React, { useEffect, useState } from 'react';
import {
  X, Cpu, Activity, Users, Settings, Copy, Check, Zap, Clock,
  Download, RotateCcw, Sun, Moon, Eye, EyeOff, Volume2, VolumeX, RefreshCw,
} from 'lucide-react';
import { api, countdownLabel, heatColor, heatLabel, timeAgo } from '../lib/api';
import type { AnalyticsData, AppStateOverview, Persona, TimingMode } from '../lib/types';
import { Avatar } from './Avatar';

interface CommandCenterProps {
  open: boolean;
  initialTab?: 'mcp' | 'telemetry' | 'personas' | 'settings';
  state: AppStateOverview;
  personas: Persona[];
  onClose: () => void;
  onStateChange: (next: AppStateOverview) => void;
  onRefreshAll: () => void;
}

export const CommandCenter: React.FC<CommandCenterProps> = ({
  open,
  initialTab = 'mcp',
  state,
  personas,
  onClose,
  onStateChange,
  onRefreshAll,
}) => {
  const [tab, setTab] = useState<'mcp' | 'telemetry' | 'personas' | 'settings'>(initialTab);
  const [queueData, setQueueData] = useState<{ mcp_pending: any[]; scheduled_items: any[] }>({
    mcp_pending: [],
    scheduled_items: [],
  });
  const [analytics, setAnalytics] = useState<AnalyticsData | null>(null);
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [copiedConfig, setCopiedConfig] = useState(false);
  const [flushing, setFlushing] = useState(false);
  const [llmForm, setLlmForm] = useState(state.llm_bridge);
  const [savingLlm, setSavingLlm] = useState(false);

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
    }
  };

  useEffect(() => {
    loadTab();
  }, [open, tab]);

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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div
        className={`flex max-h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border shadow-2xl ${
          isDark ? 'border-white/12 bg-[#101114] text-white' : 'border-zinc-200 bg-white text-zinc-900'
        }`}
      >
        {/* Header */}
        <div className={`flex items-center justify-between border-b px-5 py-3.5 ${isDark ? 'border-white/10' : 'border-zinc-200'}`}>
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-[#25f4ee] via-emerald-400 to-[#fe2c55] text-black font-black text-sm">
              D
            </div>
            <div>
              <h2 className="text-sm font-bold tracking-tight">Dopamind Command Center</h2>
              <p className="text-[11px] text-zinc-400">
                Antrian MCP • Telemetri Ego • Persona Agen • Pengaturan Detoks
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-full p-1.5 text-zinc-400 hover:bg-white/10 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className={`flex gap-1 border-b px-4 py-2 ${isDark ? 'border-white/10 bg-black/25' : 'border-zinc-200 bg-zinc-50'}`}>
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
                className={`flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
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
                <div className={`rounded-xl border p-3.5 ${isDark ? 'border-white/10 bg-white/[0.03]' : 'border-zinc-200 bg-zinc-50'}`}>
                  <p className="text-[11px] uppercase tracking-wider text-zinc-400">Menunggu Antigravity</p>
                  <p className="mt-1 text-2xl font-bold text-cyan-400">{state.counts.pending_mcp}</p>
                  <p className="mt-0.5 text-[11px] text-zinc-500">event belum dianalisis</p>
                </div>
                <div className={`rounded-xl border p-3.5 ${isDark ? 'border-white/10 bg-white/[0.03]' : 'border-zinc-200 bg-zinc-50'}`}>
                  <p className="text-[11px] uppercase tracking-wider text-zinc-400">Terjadwal Acak</p>
                  <p className="mt-1 text-2xl font-bold text-amber-300">{state.counts.scheduled_total}</p>
                  <p className="mt-0.5 text-[11px] text-zinc-500">balasan sedang mengantre waktu</p>
                </div>
                <div className={`rounded-xl border p-3.5 ${isDark ? 'border-white/10 bg-white/[0.03]' : 'border-zinc-200 bg-zinc-50'}`}>
                  <p className="text-[11px] uppercase tracking-wider text-zinc-400">Heartbeat MCP</p>
                  <p className="mt-1 text-sm font-semibold text-emerald-300">
                    {state.last_mcp_heartbeat ? `Aktif ${timeAgo(state.last_mcp_heartbeat)}` : 'Belum dipanggil'}
                  </p>
                  <p className="mt-0.5 text-[11px] text-zinc-500">server: dopamind-mcp</p>
                </div>
              </div>

              {/* Timing mode selector */}
              <div className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3.5 ${isDark ? 'border-white/10 bg-white/[0.03]' : 'border-zinc-200 bg-zinc-50'}`}>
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
                      className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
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

              {/* Quick prompt copier */}
              <div className={`rounded-xl border p-4 space-y-2 ${isDark ? 'border-cyan-500/25 bg-cyan-500/[0.04]' : 'border-cyan-600/25 bg-cyan-50'}`}>
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-bold text-cyan-300">Pemicu Cepat Antigravity (via MCP)</p>
                  <button
                    onClick={() => {
                      navigator.clipboard.writeText(mcpPrompt);
                      setCopiedPrompt(true);
                      setTimeout(() => setCopiedPrompt(false), 1800);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-400 px-3 py-1 text-[11px] font-bold text-black hover:bg-cyan-300"
                  >
                    {copiedPrompt ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    {copiedPrompt ? 'Disalin' : 'Salin Prompt'}
                  </button>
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
                  <p className="rounded-xl border border-dashed border-white/10 p-4 text-center text-xs text-zinc-500">
                    Tidak ada antrian menunggu. Saat kamu memposting atau mengirim chat baru, event akan masuk ke sini.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {queueData.mcp_pending.map((q) => (
                      <div key={q.id} className={`rounded-xl border p-3 text-xs ${isDark ? 'border-white/10 bg-black/30' : 'border-zinc-200'}`}>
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
                      className="inline-flex items-center gap-1.5 rounded-lg bg-amber-400/20 px-2.5 py-1 text-[11px] font-semibold text-amber-300 hover:bg-amber-400/30"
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
                      <div key={it.id} className={`flex items-center justify-between rounded-xl border px-3 py-2 text-xs ${isDark ? 'border-white/8 bg-white/[0.02]' : 'border-zinc-200'}`}>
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
              <div className={`rounded-xl border p-3.5 ${isDark ? 'border-white/10 bg-black/40' : 'border-zinc-200 bg-zinc-50'}`}>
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
              <div className="grid gap-3 md:grid-cols-3">
                <div className={`rounded-xl border p-4 ${isDark ? 'border-white/10 bg-white/[0.03]' : 'border-zinc-200 bg-zinc-50'}`}>
                  <p className="text-[11px] text-zinc-400">Rata-rata Panas Ego</p>
                  <div className="mt-1.5 flex items-center gap-2">
                    <span className="text-3xl font-black">{analytics.overview.avg_ego_heat}</span>
                    <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${heatColor(analytics.overview.avg_ego_heat)}`}>
                      {heatLabel(analytics.overview.avg_ego_heat)}
                    </span>
                  </div>
                </div>
                <div className={`rounded-xl border p-4 ${isDark ? 'border-white/10 bg-white/[0.03]' : 'border-zinc-200 bg-zinc-50'}`}>
                  <p className="text-[11px] text-zinc-400">Distribusi Unggahan</p>
                  <div className="mt-2 flex gap-4 text-sm font-bold">
                    {analytics.posts_count.map((pc) => (
                      <div key={pc.app}>
                        <span className="capitalize text-zinc-400 text-xs block">{pc.app}</span>
                        <span>{pc.c}</span>
                      </div>
                    ))}
                  </div>
                </div>
                <div className={`rounded-xl border p-4 ${isDark ? 'border-white/10 bg-white/[0.03]' : 'border-zinc-200 bg-zinc-50'}`}>
                  <p className="text-[11px] text-zinc-400">Pola Terkuat</p>
                  <p className="mt-2 text-sm font-bold text-rose-300">
                    {analytics.top_patterns[0]?.label || 'Belum cukup data'}
                  </p>
                  <p className="text-[11px] text-zinc-500">
                    {analytics.top_patterns[0]?.count || 0} kemunculan
                  </p>
                </div>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <div className={`rounded-xl border p-4 space-y-2.5 ${isDark ? 'border-white/10 bg-white/[0.02]' : 'border-zinc-200'}`}>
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

                <div className={`rounded-xl border p-4 space-y-2 ${isDark ? 'border-white/10 bg-white/[0.02]' : 'border-zinc-200'}`}>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-400">Porsi Suara Persona</h3>
                  {analytics.persona_stats.map((ps) => {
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

              <div className="space-y-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-400">Log Cermin Terbaru</h3>
                {analytics.recent_telemetry.map((t) => (
                  <div key={t.id} className={`rounded-xl border p-3 text-xs ${isDark ? 'border-white/8 bg-black/30' : 'border-zinc-200'}`}>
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
                <div key={p.id} className={`rounded-xl border p-3.5 space-y-2 ${isDark ? 'border-white/10 bg-white/[0.025]' : 'border-zinc-200'}`}>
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
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-3">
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

              {/* Optional autonomous LLM bridge */}
              <div className={`rounded-xl border p-4 space-y-3 ${isDark ? 'border-white/10 bg-white/[0.02]' : 'border-zinc-200'}`}>
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs font-bold">Bridge LLM Otonom (Opsional — Nonaktif Default)</p>
                    <p className="text-[11px] text-zinc-400">
                      Secara default Dopamind memakai kecerdasan Antigravity lewat MCP tanpa API key. Aktifkan ini hanya jika ingin balasan otomatis 24/7 lewat Gemini / OpenAI-compatible / Ollama lokal.
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={Boolean(llmForm.enabled)}
                    onChange={(e) => setLlmForm({ ...llmForm, enabled: e.target.checked })}
                    className="h-4 w-4 accent-cyan-400"
                  />
                </div>
                {llmForm.enabled && (
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    <select
                      value={llmForm.provider}
                      onChange={(e) => setLlmForm({ ...llmForm, provider: e.target.value as any })}
                      className="rounded-lg border border-white/15 bg-black/40 px-3 py-2 text-xs"
                    >
                      <option value="gemini">Google Gemini API</option>
                      <option value="openai">OpenAI-compatible</option>
                      <option value="ollama">Ollama Lokal</option>
                    </select>
                    <input
                      value={llmForm.model}
                      onChange={(e) => setLlmForm({ ...llmForm, model: e.target.value })}
                      placeholder="Model (mis. gemini-2.5-flash / llama3.1)"
                      className="rounded-lg border border-white/15 bg-black/40 px-3 py-2 text-xs"
                    />
                    <input
                      value={llmForm.endpoint}
                      onChange={(e) => setLlmForm({ ...llmForm, endpoint: e.target.value })}
                      placeholder="Endpoint (opsional utk Gemini/OpenAI, wajib utk Ollama)"
                      className="rounded-lg border border-white/15 bg-black/40 px-3 py-2 text-xs"
                    />
                    <input
                      type="password"
                      value={llmForm.api_key}
                      onChange={(e) => setLlmForm({ ...llmForm, api_key: e.target.value })}
                      placeholder="API Key (disimpan lokal di data/)"
                      className="rounded-lg border border-white/15 bg-black/40 px-3 py-2 text-xs"
                    />
                  </div>
                )}
                <button
                  onClick={async () => {
                    setSavingLlm(true);
                    await updateSettings({ llm_bridge: llmForm });
                    setSavingLlm(false);
                  }}
                  className="rounded-lg bg-white/12 px-3.5 py-1.5 text-xs font-semibold hover:bg-white/20"
                >
                  {savingLlm ? 'Menyimpan...' : 'Simpan Pengaturan Bridge'}
                </button>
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
