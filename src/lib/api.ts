export async function api<T = any>(path: string, options?: RequestInit): Promise<T> {
  const isFormData = options?.body instanceof FormData;
  const res = await fetch(path, {
    ...options,
    headers: isFormData
      ? options?.headers
      : { 'Content-Type': 'application/json', ...(options?.headers || {}) },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `HTTP ${res.status}`);
  }
  return data as T;
}

export async function uploadMediaFile(file: File): Promise<{
  url: string;
  media_type: 'image' | 'video' | 'audio';
  original_name: string;
}> {
  const fd = new FormData();
  fd.append('file', file);
  return api('/api/upload', { method: 'POST', body: fd });
}

export function timeAgo(ts: number): string {
  const diff = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diff < 15) return 'baru saja';
  if (diff < 60) return `${diff} dtk`;
  if (diff < 3600) return `${Math.floor(diff / 60)} mnt`;
  if (diff < 86400) return `${Math.floor(diff / 3600)} jam`;
  return `${Math.floor(diff / 86400)} hari`;
}

export function formatClock(ts: number): string {
  const d = new Date(ts);
  return d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', hour12: false });
}

export function countdownLabel(targetTs: number): string {
  const diff = Math.max(0, Math.ceil((targetTs - Date.now()) / 1000));
  if (diff <= 0) return 'segera';
  if (diff < 60) return `${diff} dtk lagi`;
  if (diff < 3600) return `${Math.ceil(diff / 60)} mnt lagi`;
  return `${Math.floor(diff / 3600)} jam lagi`;
}

export function heatColor(heat: number): string {
  if (heat >= 75) return 'text-rose-400 bg-rose-500/15 border-rose-500/30';
  if (heat >= 50) return 'text-amber-300 bg-amber-500/15 border-amber-500/30';
  if (heat >= 28) return 'text-sky-300 bg-sky-500/15 border-sky-500/30';
  return 'text-emerald-300 bg-emerald-500/15 border-emerald-500/30';
}

export function heatLabel(heat: number): string {
  if (heat >= 75) return 'Ego Panas';
  if (heat >= 50) return 'Waspada';
  if (heat >= 28) return 'Seimbang';
  return 'Membumi';
}

export function formatCount(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}jt`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}rb`;
  return String(n);
}

export function playSoftTick() {
  try {
    const Ctx = window.AudioContext || (window as any).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(580, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(840, ctx.currentTime + 0.06);
    gain.gain.setValueAtTime(0.035, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.14);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.15);
  } catch {
    // ignore autoplay restriction
  }
}
