import React, { useState } from 'react';

export type PlatformKind = 'tiktoxin' | 'chatarsis' | 'miragram';

export interface AnimatedSticker {
  id: string;
  emoji: string;
  label: string;
  sub: string;
  anim: 'stk-bounce' | 'stk-wiggle' | 'stk-pulse' | 'stk-float' | 'stk-shake';
  bg: string;
  ring: string;
}

const EMOJI_SETS: Record<PlatformKind, { label: string; items: string[] }[]> = {
  tiktoxin: [
    {
      label: 'Reaksi TikToxin',
      items: ['😂', '💀', '😭', '🔥', '🤡', '🫡', '🙏', '😌', '🫠', '👀', '🤔', '😤', '😮‍💨', '🤝', '📈', '📉', '🏃', '☕'],
    },
    {
      label: 'Ekspresi Cepat',
      items: ['❤️', '💔', '✨', '🎯', '⚡', '🫶', '😎', '😬', '🙄', '😴', '🤨', '🫣', '💯', '🥶', '🥵', '🤯', '👏', '✌️'],
    },
  ],
  chatarsis: [
    {
      label: 'Sering Dipakai',
      items: ['😅', '🙏', '👍', '❤️', '😂', '😭', '🤝', '😮‍💨', '🙂', '😔', '🔥', '💀', '👀', '🤔', '✨', '☕', '😌', '👌'],
    },
    {
      label: 'Emosi & Refleksi',
      items: ['🪞', '🧠', '😶', '🫠', '😢', '😠', '😰', '🥹', '🤍', '🫂', '🌿', '🌙', '⏳', '🛑', '⚖️', '🧘', '😮', '🤷'],
    },
    {
      label: 'Pasar & Olahraga',
      items: ['📈', '📉', '💸', '💰', '📊', '🎲', '⚠️', '🛡️', '🏃', '🏋️', '⚽', '🏸', '🥊', '🥇', '🩹', '💤', '💧', '🔥'],
    },
  ],
  miragram: [
    {
      label: 'IG Favorites',
      items: ['❤️', '🔥', '😂', '😍', '🙌', '👏', '🥹', '💀', '🤍', '✨', '💯', '👀', '🙏', '😅', '😭', '🫠', '🫶', '😌'],
    },
    {
      label: 'Mood',
      items: ['☕', '🌙', '📈', '📉', '🤔', '🙄', '😬', '😤', '🤝', '🫡', '🏃', '🎯', '💭', '🤐', '🥀', '🧘', '😮‍💨', '✌️'],
    },
  ],
};

export const STICKER_PACKS: Record<PlatformKind, AnimatedSticker[]> = {
  tiktoxin: [
    { id: 'tt_cuan', emoji: '🤑', label: 'CUAN?', sub: 'skill apa hoki', anim: 'stk-shake', bg: 'from-rose-600/90 to-zinc-950', ring: 'border-[#fe2c55]/60' },
    { id: 'tt_humble', emoji: '🙄', label: 'HUMBLE?', sub: 'iseng aja nih', anim: 'stk-wiggle', bg: 'from-fuchsia-700/90 to-zinc-950', ring: 'border-fuchsia-400/50' },
    { id: 'tt_ego', emoji: '📈', label: 'EGO +100', sub: 'rem dikit bro', anim: 'stk-bounce', bg: 'from-cyan-700/90 to-zinc-950', ring: 'border-[#25f4ee]/60' },
    { id: 'tt_pause', emoji: '⏸️', label: 'PAUSE DULU', sub: 'cek niat awal', anim: 'stk-pulse', bg: 'from-zinc-700 to-black', ring: 'border-white/30' },
    { id: 'tt_ggwp', emoji: '🫡', label: 'GGWP', sub: 'tetap membumi', anim: 'stk-float', bg: 'from-emerald-700/90 to-zinc-950', ring: 'border-emerald-400/50' },
    { id: 'tt_nangis', emoji: '😭', label: 'CAPEK YA', sub: 'istirahat dulu', anim: 'stk-shake', bg: 'from-indigo-700/90 to-zinc-950', ring: 'border-indigo-400/50' },
  ],
  chatarsis: [
    { id: 'wa_sip', emoji: '👍', label: 'OKE SIP', sub: 'noted gan', anim: 'stk-bounce', bg: 'from-[#144d37] to-[#0b1f17]', ring: 'border-[#21c063]/50' },
    { id: 'wa_kopi', emoji: '☕', label: 'NGOPI DULU', sub: 'jangan impulsif', anim: 'stk-float', bg: 'from-amber-800/90 to-stone-950', ring: 'border-amber-400/50' },
    { id: 'wa_cermin', emoji: '🪞', label: 'CEK NIAT', sub: 'bukan panggung', anim: 'stk-pulse', bg: 'from-teal-800/90 to-zinc-950', ring: 'border-teal-400/50' },
    { id: 'wa_merah', emoji: '📉', label: 'AWAS MERAH', sub: 'jaga ukuran lot', anim: 'stk-shake', bg: 'from-red-800/90 to-zinc-950', ring: 'border-red-400/50' },
    { id: 'wa_peluk', emoji: '🫂', label: 'SANTAI AJA', sub: 'boleh capek kok', anim: 'stk-wiggle', bg: 'from-violet-800/90 to-zinc-950', ring: 'border-violet-400/50' },
    { id: 'wa_sleep', emoji: '😴', label: 'TIDUR BRO', sub: 'jangan overthink', anim: 'stk-float', bg: 'from-slate-700 to-zinc-950', ring: 'border-slate-400/40' },
    { id: 'wa_lari', emoji: '🏃', label: 'EASY RUN', sub: 'bukan ego pace', anim: 'stk-bounce', bg: 'from-orange-700/90 to-zinc-950', ring: 'border-orange-400/50' },
    { id: 'wa_tenang', emoji: '🙏', label: 'TENANG', sub: 'semua ada siklus', anim: 'stk-pulse', bg: 'from-emerald-800/90 to-black', ring: 'border-emerald-300/40' },
  ],
  miragram: [
    { id: 'ig_heart', emoji: '❤️', label: 'REAL LOVE', sub: 'tanpa drama', anim: 'stk-pulse', bg: 'from-[#4a5df9]/90 to-[#1f2447]', ring: 'border-[#708dff]/60' },
    { id: 'ig_fire', emoji: '🔥', label: 'HOT TAKE', sub: 'cek ulang ego', anim: 'stk-wiggle', bg: 'from-orange-600/90 to-[#1c1014]', ring: 'border-orange-400/55' },
    { id: 'ig_clap', emoji: '👏', label: 'PROSES!', sub: 'bukan hoki sesaat', anim: 'stk-bounce', bg: 'from-fuchsia-700/90 to-[#14101c]', ring: 'border-fuchsia-400/50' },
    { id: 'ig_think', emoji: '🤔', label: 'YAKIN?', sub: 'coba pikir 24 jam', anim: 'stk-float', bg: 'from-sky-700/90 to-[#0c1014]', ring: 'border-sky-400/50' },
    { id: 'ig_mood', emoji: '😮‍💨', label: 'HELA NAPAS', sub: 'dunia gak buru-buru', anim: 'stk-pulse', bg: 'from-zinc-700 to-[#0c1014]', ring: 'border-white/25' },
    { id: 'ig_crown', emoji: '👑', label: 'STAY HUMBLE', sub: 'di atas masih ada langit', anim: 'stk-shake', bg: 'from-amber-600/90 to-[#16120c]', ring: 'border-amber-300/50' },
  ],
};

const ALL_STICKERS: Record<string, AnimatedSticker> = Object.fromEntries(
  Object.values(STICKER_PACKS)
    .flat()
    .map((s) => [s.id, s])
);

export const StickerBubble: React.FC<{ code: string; compact?: boolean }> = ({ code, compact }) => {
  const id = code.replace(/^stk:/, '').trim();
  const s = ALL_STICKERS[id];
  if (!s) return <span className="text-3xl">{code}</span>;
  return (
    <div
      className={`inline-flex flex-col items-center justify-center rounded-2xl border bg-gradient-to-br shadow-xl select-none ${s.bg} ${s.ring} ${
        compact ? 'px-3.5 py-2.5 min-w-[98px]' : 'px-5 py-3.5 min-w-[126px]'
      }`}
    >
      <span className={`${compact ? 'text-3xl' : 'text-5xl'} leading-none ${s.anim}`}>{s.emoji}</span>
      <span className="mt-1.5 text-[11px] font-black tracking-wider text-white">{s.label}</span>
      <span className="text-[9.5px] text-white/75">{s.sub}</span>
    </div>
  );
};

interface MediaPickerProps {
  platform: PlatformKind;
  onEmoji: (emoji: string) => void;
  onSticker?: (stickerId: string) => void;
  className?: string;
}

export const MediaPicker: React.FC<MediaPickerProps> = ({ platform, onEmoji, onSticker, className = '' }) => {
  const [tab, setTab] = useState<'emoji' | 'sticker'>('emoji');

  const skin =
    platform === 'tiktoxin'
      ? { bg: 'bg-[#1f1f23] border-white/12', active: 'border-[#fe2c55] text-white', muted: 'text-white/50' }
      : platform === 'chatarsis'
        ? { bg: 'bg-[#242626] border-white/10', active: 'border-[#21c063] text-[#21c063]', muted: 'text-zinc-400' }
        : { bg: 'bg-[#212328] border-[#363636]', active: 'border-[#4a5df9] text-[#708dff]', muted: 'text-[#a2aab4]' };

  const sets = EMOJI_SETS[platform];
  const stickers = STICKER_PACKS[platform];

  return (
    <div className={`w-[320px] overflow-hidden rounded-2xl border shadow-2xl ${skin.bg} ${className}`}>
      <div className="flex border-b border-white/[0.08] text-xs font-bold">
        <button
          type="button"
          onClick={() => setTab('emoji')}
          className={`flex-1 border-b-2 py-2.5 transition ${tab === 'emoji' ? skin.active : `border-transparent ${skin.muted}`}`}
        >
          Emoji
        </button>
        {onSticker && (
          <button
            type="button"
            onClick={() => setTab('sticker')}
            className={`flex-1 border-b-2 py-2.5 transition ${tab === 'sticker' ? skin.active : `border-transparent ${skin.muted}`}`}
          >
            Stiker Gerak
          </button>
        )}
      </div>

      <div className="max-h-[250px] overflow-y-auto p-3 space-y-3">
        {tab === 'emoji' ? (
          sets.map((grp) => (
            <div key={grp.label} className="space-y-1.5">
              <p className={`text-[10px] font-semibold uppercase tracking-wider ${skin.muted}`}>{grp.label}</p>
              <div className="grid grid-cols-6 gap-1">
                {grp.items.map((em) => (
                  <button
                    key={em}
                    type="button"
                    onClick={() => onEmoji(em)}
                    className="flex h-9 items-center justify-center rounded-lg text-xl transition hover:scale-125 hover:bg-white/[0.08]"
                  >
                    {em}
                  </button>
                ))}
              </div>
            </div>
          ))
        ) : (
          <div className="grid grid-cols-2 gap-2">
            {stickers.map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => onSticker?.(st.id)}
                className={`flex flex-col items-center justify-center rounded-xl border bg-gradient-to-br p-2.5 transition hover:scale-[1.03] ${st.bg} ${st.ring}`}
              >
                <span className={`text-3xl leading-none ${st.anim}`}>{st.emoji}</span>
                <span className="mt-1 text-[10px] font-black tracking-wide text-white">{st.label}</span>
                <span className="text-[9px] text-white/70">{st.sub}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
