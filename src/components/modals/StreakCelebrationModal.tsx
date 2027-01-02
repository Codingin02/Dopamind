import React, { useState } from 'react';
import { Flame, Share2, X, Check, Loader2 } from 'lucide-react';
import { Avatar } from '../layout/Avatar';
import { api } from '../../lib/api';

export interface StreakModalPayload {
  threadId: string;
  app: 'tiktoxin' | 'miragram' | 'chatarsis';
  partnerName: string;
  partnerInitials: string;
  partnerGradient: string;
  streakCount: number;
  dailyBubbles: number;
  unlocked?: boolean;
}

interface StreakCelebrationModalProps {
  data: StreakModalPayload | null;
  onClose: () => void;
  onStoryShared?: (app: 'tiktoxin' | 'miragram' | 'chatarsis') => void;
}

export const StreakCelebrationModal: React.FC<StreakCelebrationModalProps> = ({
  data,
  onClose,
  onStoryShared,
}) => {
  const [sharingApp, setSharingApp] = useState<'tiktoxin' | 'miragram' | 'chatarsis' | null>(null);
  const [sharedApp, setSharedApp] = useState<string | null>(null);
  const [err, setErr] = useState('');

  if (!data) return null;

  const isActive = data.streakCount > 0;
  const tierGradient =
    data.streakCount >= 21
      ? 'from-fuchsia-500 via-orange-500 to-amber-300'
      : data.streakCount >= 7
        ? 'from-rose-500 via-orange-500 to-amber-300'
        : 'from-amber-500 via-orange-500 to-yellow-300';

  async function uploadToStory(targetApp: 'tiktoxin' | 'miragram' | 'chatarsis') {
    if (!data || sharingApp) return;
    setSharingApp(targetApp);
    setErr('');
    try {
      const cap = isActive
        ? `Streak api ${data.streakCount} hari nyala bareng ${data.partnerName}!`
        : `Lagi ngobrol (${data.dailyBubbles}/5 gelembung) bareng ${data.partnerName} hari ini.`;
      await api('/api/stories', {
        method: 'POST',
        body: JSON.stringify({
          app: targetApp,
          media_type: 'text',
          media_url: null,
          caption: cap,
          text: cap,
          bg_gradient: 'from-orange-700 via-rose-800 to-zinc-950',
        }),
      });
      setSharedApp(targetApp);
      onStoryShared?.(targetApp);
    } catch (e: any) {
      setErr(e?.message || 'Gagal upload ke story.');
    } finally {
      setSharingApp(null);
    }
  }

  return (
    <div
      onClick={onClose}
      className="anim-fade-in fixed inset-0 z-[85] flex items-center justify-center bg-black/80 p-4 backdrop-blur-md"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="anim-scale-in relative w-full max-w-sm overflow-hidden rounded-3xl border border-orange-500/35 bg-[#121216] p-6 text-center text-white shadow-2xl"
      >
        <button
          onClick={onClose}
          className="absolute top-3.5 right-3.5 rounded-full bg-white/10 p-1.5 text-white/75 hover:bg-white/20"
          title="Tutup"
        >
          <X className="h-4 w-4" />
        </button>

        {/* Animated TikTok-style blazing flame stage */}
        <div className="relative mx-auto mb-4 flex h-32 w-32 items-center justify-center">
          <div
            className={`absolute inset-2 rounded-full bg-gradient-to-tr ${tierGradient} opacity-25 blur-xl ${isActive ? 'dm-flame-glow' : ''}`}
          />
          <span className="dm-spark dm-spark-1 absolute top-3 left-5 h-2 w-2 rounded-full bg-amber-300" />
          <span className="dm-spark dm-spark-2 absolute top-6 right-4 h-2.5 w-2.5 rounded-full bg-orange-400" />
          <span className="dm-spark dm-spark-3 absolute bottom-6 left-4 h-1.5 w-1.5 rounded-full bg-rose-400" />
          <div
            className={`relative flex h-24 w-24 items-center justify-center rounded-full bg-gradient-to-br ${tierGradient} shadow-[0_0_40px_rgba(249,115,22,0.45)] ${isActive ? 'dm-flame' : 'opacity-65 grayscale-[35%]'}`}
          >
            <Flame className="h-14 w-14 fill-white text-amber-100 drop-shadow-lg" />
          </div>
        </div>

        <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-orange-300/90">
          {data.unlocked ? 'Streak Api Menyala!' : isActive ? 'Streak Aktif' : 'Belum Menyala'}
        </p>

        <div className="mt-1 flex items-baseline justify-center gap-1.5">
          <span className={`bg-gradient-to-r ${tierGradient} bg-clip-text text-5xl font-black tabular-nums text-transparent`}>
            {isActive ? data.streakCount : `${Math.min(5, data.dailyBubbles)}/5`}
          </span>
          <span className="text-sm font-bold text-white/75">
            {isActive ? 'hari' : 'gelembung'}
          </span>
        </div>

        <div className="mt-4 flex items-center justify-center gap-2.5">
          <Avatar initials="KM" gradient="from-zinc-700 to-zinc-900" size="sm" />
          <span className="text-sm font-bold text-orange-400">×</span>
          <Avatar initials={data.partnerInitials} gradient={data.partnerGradient} size="sm" />
        </div>
        <p className="mt-2 text-sm font-bold">Kamu × {data.partnerName}</p>
        <p className="mt-1.5 text-[11.5px] leading-relaxed text-zinc-400">
          Reset otomatis jam 00:00 malam · Minimal 5 gelembung dialog/hari (keduanya membalas) agar api menyala.
        </p>

        {/* 1-Click Upload ke Story */}
        <div className="mt-5 space-y-2 border-t border-white/10 pt-4">
          <p className="inline-flex items-center gap-1.5 text-[11px] font-bold text-zinc-300">
            <Share2 className="h-3.5 w-3.5 text-orange-400" /> Upload ke Story
          </p>
          <div className="grid grid-cols-3 gap-2">
            {([
              { id: 'tiktoxin', label: 'TikToxin', cls: 'bg-[#fe2c55]/20 border-[#fe2c55]/45 text-white hover:bg-[#fe2c55]/35' },
              { id: 'miragram', label: 'Miragram', cls: 'bg-[#4a5df9]/20 border-[#4a5df9]/45 text-white hover:bg-[#4a5df9]/35' },
              { id: 'chatarsis', label: 'Chatarsis', cls: 'bg-[#21c063]/20 border-[#21c063]/45 text-[#d7ffe7] hover:bg-[#21c063]/35' },
            ] as const).map((b) => {
              const done = sharedApp === b.id;
              return (
                <button
                  key={b.id}
                  type="button"
                  disabled={Boolean(sharingApp)}
                  onClick={() => uploadToStory(b.id)}
                  className={`anim-btn-press inline-flex items-center justify-center gap-1 rounded-xl border py-2 text-[11px] font-bold transition disabled:opacity-50 ${b.cls}`}
                >
                  {sharingApp === b.id ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : done ? (
                    <Check className="h-3.5 w-3.5 text-emerald-300" />
                  ) : null}
                  {b.label}
                </button>
              );
            })}
          </div>
          {sharedApp && (
            <p className="text-[11px] font-semibold text-emerald-400">
              Berhasil dibagikan ke Story {sharedApp === 'tiktoxin' ? 'TikToxin' : sharedApp === 'miragram' ? 'Miragram' : 'Chatarsis'}!
            </p>
          )}
          {err && <p className="text-[11px] text-rose-400">{err}</p>}
        </div>
      </div>
    </div>
  );
};
