import React, { useEffect, useRef, useState } from 'react';
import { X, Upload, Music, Loader2, Film, Image as ImageIcon, Type, Link2 } from 'lucide-react';
import { api, uploadMediaFile } from '../lib/api';
import { MUSIC_LIBRARY, fetchAllMusicTracks, type MusicTrack } from '../lib/music';
import { parseSocialEmbed } from '../lib/embed';
import { isAndroidClient, openAndroidServerSettings, readClipboardSafe } from '../lib/platform';
import { EmbedPlayer } from './EmbedPlayer';

interface StoryCreatorModalProps {
  open: boolean;
  title?: string;
  isDark: boolean;
  onClose: () => void;
  onCreated: () => void;
}

const STORY_BGS = [
  { id: 'night', cls: 'from-slate-900 via-zinc-950 to-black', label: 'Malam' },
  { id: 'emerald', cls: 'from-emerald-950 via-teal-950 to-black', label: 'Tenang' },
  { id: 'amber', cls: 'from-amber-950 via-stone-950 to-black', label: 'Kopi' },
  { id: 'indigo', cls: 'from-indigo-950 via-slate-950 to-black', label: 'Fokus' },
];

/**
 * Shared Photo / Video / Text Story & Status creator with bottom caption
 * and royalty-free local music soundtrack picker (or custom local audio upload).
 */
export const StoryCreatorModal: React.FC<StoryCreatorModalProps> = ({
  open,
  title = 'Buat Status / Story Baru',
  isDark,
  onClose,
  onCreated,
}) => {
  const androidMode = isAndroidClient();
  const [mode, setMode] = useState<'link' | 'media' | 'text'>('link');
  const [linkInput, setLinkInput] = useState('');
  const [resolving, setResolving] = useState(false);
  const [mediaUrl, setMediaUrl] = useState<string | null>(null);
  const [mediaType, setMediaType] = useState<'image' | 'video' | 'text'>('image');
  const [caption, setCaption] = useState('');
  const [bgGradient, setBgGradient] = useState(STORY_BGS[0].cls);
  const [musicTitle, setMusicTitle] = useState('');
  const [musicUrl, setMusicUrl] = useState<string | null>(null);
  const [closeFriends, setCloseFriends] = useState(false);
  const [tracks, setTracks] = useState<MusicTrack[]>(MUSIC_LIBRARY);
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);

  useEffect(() => {
    if (!open) return;
    setError('');
    if (androidMode && mode === 'media') setMode('link');
    fetchAllMusicTracks().then(setTracks).catch(() => {});
  }, [open, androidMode]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  async function handleFile(file?: File) {
    if (!file) return;
    setUploading(true);
    setError('');
    try {
      const up = await uploadMediaFile(file);
      if (up.media_type === 'audio') {
        setMusicUrl(up.url);
        setMusicTitle(up.original_name.replace(/\.[^/.]+$/, ''));
      } else {
        setMediaUrl(up.url);
        setMediaType(up.media_type === 'video' ? 'video' : 'image');
        setMode('media');
      }
    } catch (err: any) {
      setError(err?.message || 'Gagal unggah file.');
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
      setMediaUrl(res.canonical_url);
      setMediaType('video');
      if (!caption.trim() && res.title) setCaption(res.title);
    } catch (err: any) {
      const local = parseSocialEmbed(target);
      if (local) {
        setMediaUrl(local.originalUrl);
        setMediaType('video');
      } else {
        setError(err?.message || 'Link TikTok/Instagram tidak valid.');
      }
    } finally {
      setResolving(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (mode === 'link' && !mediaUrl) {
      setError('Tempel & muat link TikTok/IG dulu.');
      return;
    }
    if (mode === 'media' && !mediaUrl && !caption.trim()) {
      setError('Pilih foto/video atau tulis caption status.');
      return;
    }
    if (mode === 'text' && !caption.trim()) {
      setError('Tulis teks status terlebih dahulu.');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      await api('/api/stories', {
        method: 'POST',
        body: JSON.stringify({
          media_type: mode === 'text' ? 'text' : mode === 'link' ? 'video' : mediaUrl ? mediaType : 'text',
          media_url: mode === 'text' ? null : mediaUrl,
          text: caption.trim(),
          caption: caption.trim(),
          bg_gradient: bgGradient,
          music_title: musicTitle,
          music_url: musicUrl,
          close_friends: closeFriends,
        }),
      });
      setMediaUrl(null);
      setLinkInput('');
      setCaption('');
      setMusicTitle('');
      setMusicUrl(null);
      setCloseFriends(false);
      onCreated();
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Gagal mengirim status.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div onClick={onClose} className="anim-fade-in fixed inset-0 z-[75] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <form
        onClick={(e) => e.stopPropagation()}
        onSubmit={handleSubmit}
        className={`anim-scale-in flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border shadow-2xl ${
          isDark ? 'border-white/12 bg-[#16181c] text-white' : 'border-zinc-200 bg-white text-zinc-900'
        }`}
      >
        <div className={`flex items-center justify-between border-b px-5 py-3.5 ${isDark ? 'border-white/10' : 'border-zinc-200'}`}>
          <h3 className="text-sm font-bold">{title}</h3>
          <button type="button" onClick={onClose} className="rounded-full p-1 text-zinc-400 hover:bg-white/10">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => { setMode('link'); setMediaUrl(null); }}
              className={`anim-btn-press flex flex-1 items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-semibold ${
                mode === 'link' ? 'border-[#25f4ee] bg-[#25f4ee]/15 text-[#25f4ee]' : isDark ? 'border-white/10 text-zinc-400' : 'border-zinc-300 text-zinc-600'
              }`}
            >
              <Link2 className="h-3.5 w-3.5" /> Link TikTok/IG
            </button>
            {!androidMode && (
              <button
                type="button"
                onClick={() => setMode('media')}
                className={`anim-btn-press flex flex-1 items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-semibold ${
                  mode === 'media' ? 'border-[#21c063] bg-[#21c063]/15 text-[#21c063]' : isDark ? 'border-white/10 text-zinc-400' : 'border-zinc-300 text-zinc-600'
                }`}
              >
                <Film className="h-3.5 w-3.5" /> <ImageIcon className="h-3.5 w-3.5" /> Lokal
              </button>
            )}
            <button
              type="button"
              onClick={() => setMode('text')}
              className={`anim-btn-press flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold ${
                mode === 'text' ? 'border-[#21c063] bg-[#21c063]/15 text-[#21c063]' : isDark ? 'border-white/10 text-zinc-400' : 'border-zinc-300 text-zinc-600'
              }`}
            >
              <Type className="h-3.5 w-3.5" /> Teks
            </button>
          </div>

          <input
            ref={fileRef}
            type="file"
            accept="image/*,video/*,audio/*"
            className="hidden"
            onChange={(e) => handleFile(e.target.files?.[0])}
          />

          {mode === 'link' ? (
            <div className="space-y-2.5">
              <div className="flex gap-2">
                <input
                  value={linkInput}
                  onChange={(e) => setLinkInput(e.target.value)}
                  placeholder="Tempel link TikTok / IG Reel..."
                  className={`flex-1 rounded-xl border px-3 py-2 text-xs outline-none focus:border-[#25f4ee] ${
                    isDark ? 'border-white/12 bg-black/40 text-white' : 'border-zinc-300 bg-zinc-50 text-zinc-900'
                  }`}
                />
                <button
                  type="button"
                  onClick={async () => {
                    const clip = await readClipboardSafe();
                    if (clip?.trim()) { setLinkInput(clip.trim()); resolveLink(clip.trim()); }
                  }}
                  className="rounded-xl border border-white/15 px-2.5 py-2 text-[11px] font-semibold text-zinc-300 hover:bg-white/10"
                >
                  Tempel
                </button>
                <button
                  type="button"
                  onClick={() => resolveLink()}
                  disabled={resolving || !linkInput.trim()}
                  className="rounded-xl bg-[#25f4ee] px-3.5 py-2 text-xs font-bold text-black disabled:opacity-40"
                >
                  {resolving ? '...' : 'Muat'}
                </button>
              </div>
              {androidMode && (
                <div className="flex items-center justify-between rounded-xl border border-cyan-500/25 bg-cyan-500/10 px-3 py-1.5 text-[11px] text-cyan-200">
                  <span>Opsi B aktif · Terhubung ke Server Laptop</span>
                  <button type="button" onClick={() => openAndroidServerSettings()} className="font-bold underline">Ganti Server</button>
                </div>
              )}
              {(() => {
                const em = parseSocialEmbed(mediaUrl);
                return em ? (
                  <div className="h-[260px] overflow-hidden rounded-2xl border border-white/12 bg-black">
                    <EmbedPlayer embed={em} />
                  </div>
                ) : null;
              })()}
            </div>
          ) : mode === 'media' ? (
            mediaUrl ? (
              <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-black">
                {mediaType === 'video' ? (
                  <video src={mediaUrl} controls muted className="max-h-[260px] w-full object-contain" />
                ) : (
                  <img src={mediaUrl} alt="" className="max-h-[260px] w-full object-contain" />
                )}
                <button
                  type="button"
                  onClick={() => setMediaUrl(null)}
                  className="absolute top-2 right-2 rounded-full bg-black/70 p-1.5 text-white hover:bg-rose-600"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className={`flex w-full flex-col items-center justify-center rounded-2xl border-2 border-dashed py-10 text-center ${
                  isDark ? 'border-white/15 hover:border-[#21c063]/60 hover:bg-white/[0.03]' : 'border-zinc-300 hover:border-emerald-500'
                }`}
              >
                {uploading ? <Loader2 className="mb-2 h-7 w-7 animate-spin text-[#21c063]" /> : <Upload className="mb-2 h-7 w-7 text-zinc-400" />}
                <p className="text-xs font-bold">Pilih Foto atau Video (9:16, 1:1, atau landscape)</p>
                <p className="mt-1 text-[11px] text-zinc-500">JPG, PNG, WebP, MP4, WebM — lokal di perangkat</p>
              </button>
            )
          ) : (
            <div className="space-y-2">
              <div className={`flex h-36 items-center justify-center rounded-2xl bg-gradient-to-br p-5 text-center text-sm font-bold text-white ${bgGradient}`}>
                {caption || 'Tulis pikiran singkatmu...'}
              </div>
              <div className="flex gap-2">
                {STORY_BGS.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => setBgGradient(b.cls)}
                    className={`rounded-full border px-3 py-1 text-[11px] font-semibold ${
                      bgGradient === b.cls ? 'border-[#21c063] text-[#21c063]' : 'border-white/12 text-zinc-400'
                    }`}
                  >
                    {b.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-semibold text-zinc-400">
              {mode === 'media' ? 'Caption (tampil rapi di bagian bawah)' : 'Teks status'}
            </label>
            <textarea
              rows={2}
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder={mode === 'media' ? 'mis. kopi kedua hari ini, santai dulu bentar' : 'Tulis status jujur hari ini...'}
              className={`w-full resize-none rounded-xl border px-3.5 py-2 text-xs outline-none ${
                isDark ? 'border-white/12 bg-black/40 text-white' : 'border-zinc-300 bg-zinc-50 text-zinc-900'
              }`}
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-400">
                <Music className="h-3.5 w-3.5 text-[#25f4ee]" /> Pilih Lagu / Suasana
              </span>
              {!androidMode && (
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="text-[11px] font-semibold text-[#25f4ee] hover:underline"
                >
                  + MP3 sendiri
                </button>
              )}
            </div>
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
              {tracks.map((t) => {
                const active = musicUrl === t.url;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      setMusicTitle(`${t.title} — ${t.artist}`);
                      setMusicUrl(t.url);
                      if (audioRef.current) {
                        audioRef.current.src = t.url;
                        audioRef.current.volume = 0.35;
                        audioRef.current.play().catch(() => {});
                      }
                    }}
                    className={`rounded-full border px-3 py-1 text-[11px] font-semibold ${
                      active ? 'border-[#25f4ee] bg-[#25f4ee]/15 text-[#25f4ee]' : isDark ? 'border-white/12 text-zinc-300 hover:bg-white/10' : 'border-zinc-300 text-zinc-700'
                    }`}
                  >
                    ♪ {t.title}
                  </button>
                );
              })}
            </div>
            <audio ref={audioRef} loop className="hidden" />
          </div>

          <label className="flex cursor-pointer items-center justify-between rounded-xl border border-white/10 px-3 py-2 text-xs">
            <span className="font-semibold text-[#21c063]">★ Close Friends (ring hijau)</span>
            <input type="checkbox" checked={closeFriends} onChange={(e) => setCloseFriends(e.target.checked)} className="accent-[#21c063]" />
          </label>

          {error && <p className="text-xs text-rose-400">{error}</p>}
        </div>

        <div className={`flex justify-end gap-2 border-t px-5 py-3.5 ${isDark ? 'border-white/10' : 'border-zinc-200'}`}>
          <button type="button" onClick={onClose} className="rounded-xl px-4 py-2 text-xs font-semibold text-zinc-400 hover:bg-white/10">
            Batal
          </button>
          <button
            type="submit"
            disabled={submitting || uploading}
            className="anim-btn-press inline-flex items-center gap-1.5 rounded-xl bg-[#21c063] px-5 py-2 text-xs font-bold text-black disabled:opacity-50"
          >
            {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            Bagikan
          </button>
        </div>
      </form>
    </div>
  );
};
