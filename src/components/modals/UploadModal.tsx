import React, { useRef, useState } from 'react';
import { X, Upload, Film, Image as ImageIcon, Type, Sparkles, Loader2, ShieldAlert, Music, Link2 } from 'lucide-react';
import { api, uploadMediaFile } from '../../lib/api';
import { MUSIC_LIBRARY, fetchAllMusicTracks, type MusicTrack } from '../../lib/music';
import { parseSocialEmbed } from '../../lib/embed';
import { isAndroidClient, openAndroidServerSettings, readClipboardSafe } from '../../lib/platform';
import { EmbedPlayer } from '../media/EmbedPlayer';
import type { Post } from '../../lib/types';

interface UploadModalProps {
  open: boolean;
  defaultApp: 'tiktoxin' | 'miragram';
  onClose: () => void;
  onCreated: (post: Post) => void;
  theme: 'dark' | 'light';
}

const GRADIENTS = [
  { id: 'zinc', cls: 'from-zinc-900 via-neutral-950 to-black', label: 'Obsidian' },
  { id: 'emerald', cls: 'from-emerald-950 via-zinc-950 to-black', label: 'Market' },
  { id: 'rose', cls: 'from-rose-950 via-zinc-950 to-black', label: 'Alarm Ego' },
  { id: 'indigo', cls: 'from-blue-950 via-slate-950 to-black', label: 'Stoic' },
  { id: 'amber', cls: 'from-amber-950 via-stone-950 to-black', label: 'Warm' },
];

const DOMAINS = [
  { id: 'auto', label: 'Deteksi Otomatis' },
  { id: 'electrical_engineering', label: 'Teknik Elektro' },
  { id: 'swimming', label: 'Renang' },
  { id: 'sports_athletics', label: 'Olahraga' },
  { id: 'finance_crypto', label: 'Kripto' },
  { id: 'stocks_trading', label: 'Saham & Trading' },
  { id: 'career_achievement', label: 'Karier & Bisnis' },
  { id: 'tech_ai', label: 'Teknologi & AI' },
  { id: 'lifestyle_spending', label: 'Gaya Hidup & Belanja' },
  { id: 'health_habits', label: 'Kesehatan & Kebiasaan' },
  { id: 'learning_growth', label: 'Belajar & Diri' },
  { id: 'creative_hobby', label: 'Hobi & Kreatif' },
  { id: 'relationship', label: 'Relasi' },
  { id: 'family_social', label: 'Keluarga & Sosial' },
  { id: 'emotion_vent', label: 'Luapan Emosi' },
  { id: 'life_meaning', label: 'Makna & Arah Hidup' },
  { id: 'daily_life', label: 'Keseharian' },
];

const ASPECT_OPTIONS: { id: 'auto' | '1:1' | '4:5' | '4:3' | '9:16' | '16:9'; label: string }[] = [
  { id: 'auto', label: 'Asli' },
  { id: '1:1', label: '1:1' },
  { id: '4:5', label: '4:5' },
  { id: '4:3', label: '4:3' },
  { id: '9:16', label: '9:16' },
  { id: '16:9', label: '16:9' },
];

const ASPECT_CSS: Record<string, string> = {
  '1:1': 'aspect-square',
  '4:5': 'aspect-[4/5]',
  '4:3': 'aspect-[4/3]',
  '9:16': 'aspect-[9/16]',
  '16:9': 'aspect-video',
};

export const UploadModal: React.FC<UploadModalProps> = ({ open, defaultApp, onClose, onCreated, theme }) => {
  const androidMode = isAndroidClient();
  const [app, setApp] = useState<'tiktoxin' | 'miragram'>(defaultApp);
  const [mode, setMode] = useState<'link' | 'media' | 'text'>('link');
  const [linkInput, setLinkInput] = useState('');
  const [resolving, setResolving] = useState(false);
  const [resolvedEmbed, setResolvedEmbed] = useState<{ embed_url: string; canonical_url: string; provider: 'tiktok' | 'instagram'; id: string; title?: string; author_name?: string } | null>(null);
  const [aspectRatio, setAspectRatio] = useState<'auto' | '1:1' | '4:5' | '4:3' | '9:16' | '16:9'>('auto');
  const [title, setTitle] = useState('');
  const [caption, setCaption] = useState('');
  const [musicTitle, setMusicTitle] = useState('');
  const [musicUrl, setMusicUrl] = useState<string | null>(null);
  const [tracks, setTracks] = useState<MusicTrack[]>(MUSIC_LIBRARY);
  const [domain, setDomain] = useState('auto');
  const [bgGradient, setBgGradient] = useState(GRADIENTS[0].cls);
  const [mediaUrls, setMediaUrls] = useState<string[]>([]);
  const [mediaType, setMediaType] = useState<'image' | 'video' | 'text' | 'carousel'>('text');
  const [requestReview, setRequestReview] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    if (open) {
      setApp(defaultApp);
      setError('');
      if (androidMode && mode === 'media') setMode('link');
      fetchAllMusicTracks().then(setTracks).catch(() => {});
    }
  }, [open, defaultApp, androidMode]);

  React.useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const isDark = theme === 'dark';

  async function handleFiles(files: FileList | null) {
    if (!files || files.length === 0) return;
    setUploading(true);
    setError('');
    try {
      const uploaded: string[] = [];
      let detectedType: 'image' | 'video' = 'image';
      for (const file of Array.from(files).slice(0, 6)) {
        const res = await uploadMediaFile(file);
        uploaded.push(res.url);
        if (res.media_type === 'video') detectedType = 'video';
      }
      const next = [...mediaUrls, ...uploaded];
      setMediaUrls(next);
      setMediaType(next.length > 1 ? 'carousel' : detectedType);
      setMode('media');
    } catch (err: any) {
      setError(err.message || 'Gagal mengunggah file.');
    } finally {
      setUploading(false);
    }
  }

  async function resolveLink(raw?: string) {
    const target = (raw ?? linkInput).trim();
    if (!target) return;
    setResolving(true);
    setError('');
    try {
      const res = await api<any>('/api/embed/resolve', {
        method: 'POST',
        body: JSON.stringify({ url: target }),
      });
      setResolvedEmbed(res);
      setMediaUrls([res.canonical_url]);
      setMediaType('video');
      if (res.provider === 'tiktok') setApp('tiktoxin');
      else if (res.provider === 'instagram') setApp('miragram');
      if (!title.trim() && res.author_name) setTitle(`@${res.author_name}`);
      if (!caption.trim() && res.title) setCaption(res.title);
    } catch (err: any) {
      const local = parseSocialEmbed(target);
      if (local) {
        setResolvedEmbed({ embed_url: local.embedUrl, canonical_url: local.originalUrl, provider: local.provider, id: local.id });
        setMediaUrls([local.originalUrl]);
        setMediaType('video');
      } else {
        setResolvedEmbed(null);
        setError(err?.message || 'Link TikTok/Instagram tidak valid.');
      }
    } finally {
      setResolving(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (mode === 'link' && !resolvedEmbed) {
      setError('Tempel dan muat link TikTok/Instagram dulu (atau pindah ke tab File Lokal Offline).');
      return;
    }
    if (mode !== 'link' && !caption.trim() && !title.trim() && mediaUrls.length === 0) {
      setError('Tulis status/caption atau unggah foto/video terlebih dahulu.');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      const finalUrls = mode === 'text' ? [] : mode === 'link' && resolvedEmbed ? [resolvedEmbed.canonical_url] : mediaUrls;
      const finalType = mode === 'text' || finalUrls.length === 0 ? 'text' : mode === 'link' ? 'video' : mediaType;
      const res = await api<{ post: Post }>('/api/posts', {
        method: 'POST',
        body: JSON.stringify({
          app,
          title: title.trim(),
          caption: caption.trim(),
          domain,
          music_title: musicTitle.trim() || undefined,
          music_url: musicUrl || undefined,
          media_type: finalType,
          media_urls: finalUrls,
          aspect_ratio: aspectRatio,
          bg_gradient: bgGradient,
          request_agent_review: requestReview,
        }),
      });
      setTitle('');
      setCaption('');
      setMusicTitle('');
      setMusicUrl(null);
      setMediaUrls([]);
      setLinkInput('');
      setResolvedEmbed(null);
      setMediaType('text');
      setAspectRatio('auto');
      onCreated(res.post);
      onClose();
    } catch (err: any) {
      setError(err.message || 'Gagal memposting.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="anim-fade-in fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div
        className={`anim-scale-in flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border shadow-2xl ${
          isDark ? 'border-white/12 bg-[#141416] text-white' : 'border-black/10 bg-white text-zinc-900'
        }`}
      >
        <div className={`flex items-center justify-between border-b px-5 py-3.5 ${isDark ? 'border-white/10' : 'border-zinc-200'}`}>
          <div className="flex items-center gap-3">
            <h2 className="text-base font-bold tracking-tight">Buat Unggahan Baru</h2>
            <div className={`flex rounded-xl p-0.5 text-xs font-semibold ${isDark ? 'bg-white/8' : 'bg-zinc-100'}`}>
              <button
                type="button"
                onClick={() => setApp('tiktoxin')}
                className={`rounded-xl px-3 py-1 transition ${
                  app === 'tiktoxin' ? 'bg-[#fe2c55] text-white' : isDark ? 'text-zinc-400 hover:text-white' : 'text-zinc-600'
                }`}
              >
                TikToxin
              </button>
              <button
                type="button"
                onClick={() => setApp('miragram')}
                className={`rounded-xl px-3 py-1 transition ${
                  app === 'miragram' ? 'bg-gradient-to-r from-fuchsia-600 to-amber-500 text-white' : isDark ? 'text-zinc-400 hover:text-white' : 'text-zinc-600'
                }`}
              >
                Miragram
              </button>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className={`rounded-full p-1.5 transition ${isDark ? 'hover:bg-white/10 text-zinc-400' : 'hover:bg-zinc-100 text-zinc-600'}`}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="overflow-y-auto p-5 space-y-4">
          {/* Primary: Opsi B (Official TikTok/IG Link Embed) | Backup: Opsi A (Local Offline File) | Text */}
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setMode('link')}
              className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl border py-2.5 text-xs font-semibold transition ${
                mode === 'link'
                  ? 'border-[#25f4ee]/70 bg-[#25f4ee]/12 text-[#25f4ee]'
                  : isDark
                    ? 'border-white/10 text-zinc-400 hover:bg-white/5'
                    : 'border-zinc-200 text-zinc-600 hover:bg-zinc-50'
              }`}
            >
              <Link2 className="h-4 w-4" />
              Link TikTok / IG
            </button>
            {!androidMode && (
              <button
                type="button"
                onClick={() => setMode('media')}
                className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl border py-2.5 text-xs font-semibold transition ${
                  mode === 'media'
                    ? isDark
                      ? 'border-emerald-400/60 bg-emerald-500/10 text-emerald-300'
                      : 'border-zinc-900 bg-zinc-900 text-white'
                    : isDark
                      ? 'border-white/10 text-zinc-400 hover:bg-white/5'
                      : 'border-zinc-200 text-zinc-600 hover:bg-zinc-50'
                }`}
              >
                <Film className="h-3.5 w-3.5" />
                <ImageIcon className="h-3.5 w-3.5" />
                File Lokal
              </button>
            )}
            <button
              type="button"
              onClick={() => setMode('text')}
              className={`flex items-center justify-center gap-1.5 rounded-xl border px-3.5 py-2.5 text-xs font-semibold transition ${
                mode === 'text'
                  ? isDark
                    ? 'border-white/30 bg-white/10 text-white'
                    : 'border-zinc-900 bg-zinc-900 text-white'
                  : isDark
                    ? 'border-white/10 text-zinc-400 hover:bg-white/5'
                    : 'border-zinc-200 text-zinc-600 hover:bg-zinc-50'
              }`}
            >
              <Type className="h-3.5 w-3.5" />
              Teks
            </button>
          </div>

          {mode === 'link' ? (
            <div className="space-y-3">
              <div className="flex gap-2">
                <input
                  value={linkInput}
                  onChange={(e) => setLinkInput(e.target.value)}
                  onPaste={(e) => {
                    const pasted = e.clipboardData.getData('text');
                    if (/tiktok\.com|instagram\.com/i.test(pasted)) {
                      window.setTimeout(() => resolveLink(pasted), 60);
                    }
                  }}
                  placeholder="Tempel link video TikTok / vt.tiktok.com / Instagram Reel atau Post..."
                  className={`flex-1 rounded-xl border px-3.5 py-2.5 text-xs outline-none focus:border-[#25f4ee] ${
                    isDark ? 'border-white/12 bg-black/45 text-white' : 'border-zinc-300 bg-zinc-50 text-zinc-900'
                  }`}
                />
                <button
                  type="button"
                  onClick={async () => {
                    const clip = await readClipboardSafe();
                    if (clip?.trim()) {
                      setLinkInput(clip.trim());
                      resolveLink(clip.trim());
                    } else {
                      setError('Clipboard kosong atau belum diizinkan — tempel manual di kolom link.');
                    }
                  }}
                  className={`shrink-0 rounded-xl border px-3 py-2 text-xs font-semibold ${
                    isDark ? 'border-white/12 text-zinc-300 hover:bg-white/10' : 'border-zinc-300 text-zinc-700 hover:bg-zinc-100'
                  }`}
                  title="Tempel link dari clipboard"
                >
                  Tempel
                </button>
                <button
                  type="button"
                  onClick={() => resolveLink()}
                  disabled={resolving || !linkInput.trim()}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[#25f4ee] px-4 py-2 text-xs font-bold text-black disabled:opacity-45"
                >
                  {resolving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Link2 className="h-3.5 w-3.5" />}
                  Muat
                </button>
              </div>
              {resolvedEmbed ? (
                <div className="max-h-[420px] w-full overflow-y-auto rounded-2xl border border-white/12 bg-[#141517]">
                  <EmbedPlayer
                    embed={{
                      provider: resolvedEmbed.provider,
                      id: resolvedEmbed.id,
                      embedUrl: resolvedEmbed.embed_url,
                      embedV2Url: resolvedEmbed.provider === 'tiktok' ? `https://www.tiktok.com/embed/v2/${resolvedEmbed.id}` : undefined,
                      originalUrl: resolvedEmbed.canonical_url,
                    }}
                    aspectRatio={aspectRatio}
                    mode="feed"
                  />
                </div>
              ) : (
                <p className={`rounded-xl border border-dashed px-4 py-3 text-[11px] leading-relaxed ${isDark ? 'border-white/15 text-zinc-400' : 'border-zinc-300 text-zinc-600'}`}>
                  {androidMode ? (
                    <span className="flex flex-wrap items-center justify-between gap-2">
                      <span><strong>Opsi B aktif · Terhubung ke Server Laptop</strong> — hanya link TikTok/IG asli & teks.</span>
                      <button type="button" onClick={() => openAndroidServerSettings()} className="font-bold text-[#25f4ee] underline">Ganti Server</button>
                    </span>
                  ) : (
                    <>
                      <strong>Utama (Opsi B):</strong> Menampilkan video TikTok & IG asli via embed resmi (lengkap watermark, kreator asli & lagu viral asli, hemat disk).<br />
                      <strong>Cadangan Offline (Opsi A):</strong> Pilih tab <strong>File Lokal</strong> atau taruh MP4/foto ke <code>data/library/{app}/</code> lalu klik <em>Impor File Lokal</em> di Koleksi.
                    </>
                  )}
                </p>
              )}
            </div>
          ) : mode === 'media' ? (
            <div>
              <input
                ref={fileRef}
                type="file"
                multiple
                accept="image/*,video/*"
                className="hidden"
                onChange={(e) => handleFiles(e.target.files)}
              />
              {mediaUrls.length === 0 ? (
                <div
                  onClick={() => fileRef.current?.click()}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    handleFiles(e.dataTransfer.files);
                  }}
                  className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-10 text-center transition ${
                    isDark ? 'border-white/15 hover:border-cyan-400/50 hover:bg-white/[0.03]' : 'border-zinc-300 hover:border-zinc-500'
                  }`}
                >
                  {uploading ? (
                    <Loader2 className="mb-2 h-8 w-8 animate-spin text-cyan-400" />
                  ) : (
                    <Upload className="mb-2 h-8 w-8 text-zinc-400" />
                  )}
                  <p className="text-sm font-semibold">Klik atau tarik foto/video ke sini</p>
                  <p className="mt-1 text-xs text-zinc-500">MP4, WebM, MOV, JPG, PNG, WebP (maks. 120MB, tersimpan lokal)</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {/* Live Framed Preview respecting selected aspect ratio */}
                  <div className="flex items-center justify-center rounded-2xl border border-white/10 bg-black p-2">
                    <div
                      className={`relative flex max-h-[260px] w-full items-center justify-center overflow-hidden rounded-xl bg-black ${
                        aspectRatio === 'auto' ? '' : `${ASPECT_CSS[aspectRatio]} mx-auto max-w-full`
                      }`}
                    >
                      {/\.(mp4|webm|mov|m4v)$/i.test(mediaUrls[0]) ? (
                        <video
                          src={mediaUrls[0]}
                          controls
                          muted
                          className={
                            aspectRatio === 'auto'
                              ? 'max-h-[250px] max-w-full object-contain'
                              : 'h-full w-full object-cover'
                          }
                        />
                      ) : (
                        <img
                          src={mediaUrls[0]}
                          alt=""
                          className={
                            aspectRatio === 'auto'
                              ? 'max-h-[250px] max-w-full object-contain'
                              : 'h-full w-full object-cover'
                          }
                        />
                      )}
                    </div>
                  </div>

                  {/* Aspect Ratio Selector (like Instagram's crop picker) */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="mr-1 text-[11px] font-medium text-zinc-400">Rasio:</span>
                    {ASPECT_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setAspectRatio(opt.id)}
                        className={`rounded-xl border px-2.5 py-1 text-[11px] font-semibold transition ${
                          aspectRatio === opt.id
                            ? 'border-[#4a5df9] bg-[#4a5df9]/20 text-white'
                            : isDark
                              ? 'border-white/12 text-zinc-400 hover:text-white'
                              : 'border-zinc-300 text-zinc-600'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                    {mediaUrls.map((u, idx) => (
                      <div key={u} className="relative overflow-hidden rounded-xl border border-white/10 bg-black">
                        {/\.(mp4|webm|mov|m4v)$/i.test(u) ? (
                          <video src={u} className="h-24 w-full object-contain" muted />
                        ) : (
                          <img src={u} alt="" className="h-24 w-full object-contain" />
                        )}
                        <button
                          type="button"
                          onClick={() => setMediaUrls((prev) => prev.filter((_, i) => i !== idx))}
                          className="absolute top-1 right-1 rounded-full bg-black/75 p-1 text-white hover:bg-rose-600"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                    <button
                      type="button"
                      onClick={() => fileRef.current?.click()}
                      className={`flex h-24 flex-col items-center justify-center rounded-xl border border-dashed text-[11px] ${
                        isDark ? 'border-white/15 text-zinc-400 hover:bg-white/5' : 'border-zinc-300 text-zinc-500'
                      }`}
                    >
                      <Upload className="mb-1 h-4 w-4" />
                      Tambah
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-2">
              <div className={`rounded-2xl border border-white/10 bg-gradient-to-br p-6 text-center ${bgGradient}`}>
                <p className="text-lg font-bold tracking-tight text-white">
                  {title || 'Judul kartu pikiranmu...'}
                </p>
                <p className="mt-2 line-clamp-4 text-sm text-zinc-300">
                  {caption || 'Tulis dorongan ego, pencapaian, atau kegelisahan mentah tanpa difilter.'}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {GRADIENTS.map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => setBgGradient(g.cls)}
                    className={`rounded-xl border px-2.5 py-1 text-xs transition ${
                      bgGradient === g.cls ? 'border-cyan-400 text-cyan-300' : 'border-white/10 text-zinc-400'
                    }`}
                  >
                    {g.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-400">Judul singkat (opsional)</label>
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="mis. Judul singkat unggahan"
                className={`w-full rounded-xl border px-3 py-2 text-sm outline-none focus:border-cyan-400 ${
                  isDark ? 'border-white/12 bg-black/40 text-white' : 'border-zinc-300 bg-zinc-50 text-zinc-900'
                }`}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-400">Sektor / Topik</label>
              <select
                value={domain}
                onChange={(e) => setDomain(e.target.value)}
                className={`w-full rounded-xl border px-3 py-2 text-sm outline-none focus:border-cyan-400 ${
                  isDark ? 'border-white/12 bg-[#1c1c20] text-white' : 'border-zinc-300 bg-zinc-50 text-zinc-900'
                }`}
              >
                {DOMAINS.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-400">
              Caption / Isi Status (gunakan #tagar jika perlu)
            </label>
            <textarea
              rows={4}
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="Tulis persis seperti yang ingin kamu unggah ke dunia nyata — termasuk humblebrag, euforia, atau rasa capek..."
              className={`w-full resize-none rounded-xl border px-3.5 py-2.5 text-sm outline-none focus:border-cyan-400 ${
                isDark ? 'border-white/12 bg-black/40 text-white' : 'border-zinc-300 bg-zinc-50 text-zinc-900'
              }`}
            />
          </div>

          <div className="space-y-2">
            <label className="flex items-center gap-1.5 text-xs font-medium text-zinc-400">
              <Music className="h-3.5 w-3.5 text-[#25f4ee]" /> Pilih Lagu / Suasana (opsional)
            </label>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => { setMusicTitle(''); setMusicUrl(null); }}
                className={`rounded-full border px-3 py-1 text-[11px] font-semibold ${
                  !musicUrl ? 'border-[#21c063] bg-[#21c063]/15 text-[#21c063]' : 'border-white/12 text-zinc-400'
                }`}
              >
                Tanpa lagu
              </button>
              {tracks.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setMusicTitle(`${t.title} — ${t.artist}`);
                    setMusicUrl(t.url);
                  }}
                  className={`rounded-full border px-3 py-1 text-[11px] font-semibold ${
                    musicUrl === t.url ? 'border-[#25f4ee] bg-[#25f4ee]/15 text-[#25f4ee]' : isDark ? 'border-white/12 text-zinc-300 hover:bg-white/10' : 'border-zinc-300 text-zinc-700'
                  }`}
                >
                  ♪ {t.title}
                </button>
              ))}
            </div>
          </div>

          <p className="text-[11px] text-zinc-500">
            Tersimpan secara lokal dan privat di perangkat ini.
          </p>

          {error && (
            <div className="flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
              <ShieldAlert className="h-4 w-4 shrink-0" />
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className={`rounded-xl px-4 py-2 text-sm font-medium ${isDark ? 'text-zinc-400 hover:bg-white/10' : 'text-zinc-600 hover:bg-zinc-100'}`}
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting || uploading}
              className="inline-flex items-center gap-2 rounded-xl bg-[#fe2c55] px-5 py-2 text-sm font-semibold text-white transition hover:bg-[#e11d48] disabled:opacity-50"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              Unggah ke {app === 'tiktoxin' ? 'TikToxin' : 'Miragram'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
