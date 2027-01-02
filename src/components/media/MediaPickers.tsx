import React, { useMemo, useState } from 'react';
import { Loader2, Search } from 'lucide-react';
import { api } from '../../lib/api';

export type PlatformKind = 'tiktoxin' | 'chatarsis' | 'miragram';
export type StickerCategory = 'all' | 'tiktok' | 'funny' | 'cat';

export interface AnimatedSticker {
  id: string;
  giphyId: string;
  url: string;
  label: string;
  category: Exclude<StickerCategory, 'all'>;
}

const mk = (
  id: string,
  giphyId: string,
  label: string,
  category: Exclude<StickerCategory, 'all'>
): AnimatedSticker => ({
  id,
  giphyId,
  url: `https://media.giphy.com/media/${giphyId}/200w.webp`,
  label,
  category,
});

// 21 verified live HTTP-200 official TikTok channel & funny/cat animated WebP stickers
export const ANIMATED_STICKERS: AnimatedSticker[] = [
  // Official TikTok channel stickers
  mk('tt_thanks', 'elmOKf1oDu0H8RXYiP', 'Makasih (TikTok)', 'tiktok'),
  mk('tt_cool', 'bGI74WsJNKkGc1zBcr', 'Keren Abis (TikTok)', 'tiktok'),
  mk('tt_vibe', 'grpz5guG22hDKQPR3Z', 'Nyanyi Vibe (TikTok)', 'tiktok'),
  mk('tt_gg', '2xDatoOo8UIFOqRlOw', 'GG Gaming (TikTok)', 'tiktok'),
  mk('tt_seen', 'cjtiBu7DivLn9HLe6r', 'As Seen On TikTok', 'tiktok'),
  mk('tt_dance', 'XCmtfMILiVYTcKj61D', 'Joget TikTok', 'tiktok'),
  mk('tt_ty', 'Xfh1N9XrKaLP34KWGS', 'Thank You (TikTok)', 'tiktok'),
  mk('tt_slay', 'YkXIgPhR444jKUxbdl', 'Slay (TikTok)', 'tiktok'),
  // Funny reaction stickers
  mk('fn_laugh', 'H3poCHkA6YwLEy5g2q', 'Ngakak', 'funny'),
  mk('fn_notfunny', 'YkI8miBXI09nng4Abn', 'Gak Lucu', 'funny'),
  mk('fn_facepalm', 'VSX5MvDEK42WDz2Qcj', 'Tepok Jidat', 'funny'),
  mk('fn_wow', '2d8gBdn1FpvDRwcFH3', 'Wow Kaget', 'funny'),
  mk('fn_seriously', 'u38V1fiYZh5PGuXnsW', 'Seriusan?!', 'funny'),
  mk('fn_happy', 'WpLcHEWDOV3Jr1ethy', 'Joget Seneng', 'funny'),
  mk('fn_noway', 'hIVdE79NnLvjMtVSdy', 'Masa Sih?!', 'funny'),
  // Cat meme stickers
  mk('cat_shock', '98ncVEch9vmRT1xRQH', 'Kucing Kaget', 'cat'),
  mk('cat_syok', 'NEmydmd0cXFdj4ZH9m', 'Kucing Syok', 'cat'),
  mk('cat_happy', 'eAot8Ldr85y3peseC3', 'Kucing Happy', 'cat'),
  mk('cat_vibe', 'BXjqytvu9bKzCUHdzz', 'Kucing Vibing', 'cat'),
  mk('cat_run', 'JXYpWj1qM7YTPesiVB', 'Kucing Kabur', 'cat'),
  mk('cat_chill', 'XUA7ZZcBl0McuVqwd8', 'Kucing Santuy', 'cat'),
];

const STICKER_MAP: Record<string, AnimatedSticker> = Object.fromEntries(
  ANIMATED_STICKERS.map((s) => [s.id, s])
);

const LEGACY_STICKER_MAP: Record<string, string> = {
  tt_cuan: 'fn_seriously',
  tt_humble: 'fn_facepalm',
  tt_ego: 'fn_notfunny',
  tt_pause: 'cat_shock',
  tt_ggwp: 'tt_gg',
  tt_nangis: 'cat_syok',
  wa_sip: 'tt_cool',
  wa_kopi: 'cat_chill',
  wa_cermin: 'fn_seriously',
  wa_merah: 'cat_shock',
  wa_peluk: 'cat_happy',
  wa_sleep: 'cat_chill',
  wa_lari: 'cat_run',
  wa_tenang: 'tt_thanks',
  ig_heart: 'tt_ty',
  ig_fire: 'tt_slay',
  ig_clap: 'fn_happy',
  ig_think: 'fn_facepalm',
  ig_mood: 'cat_syok',
  ig_crown: 'tt_cool',
};

export function resolveAnimatedSticker(code: string): AnimatedSticker | null {
  const rawId = String(code || '').replace(/^stk:/i, '').trim();
  if (!rawId) return null;
  if (rawId.startsWith('giphy:')) {
    const gid = rawId.slice(6).replace(/[^a-zA-Z0-9_-]/g, '');
    if (!gid) return null;
    return {
      id: `giphy:${gid}`,
      giphyId: gid,
      url: `https://media.giphy.com/media/${gid}/200w.webp`,
      label: 'Stiker Gerak',
      category: 'funny',
    };
  }
  if (STICKER_MAP[rawId]) return STICKER_MAP[rawId];
  const mapped = LEGACY_STICKER_MAP[rawId];
  return mapped ? STICKER_MAP[mapped] || null : null;
}

const EMOJI_SETS: Record<PlatformKind, { label: string; items: string[] }[]> = {
  tiktoxin: [
    {
      label: 'Reaksi TikToxin',
      items: ['😂', '💀', '😭', '🔥', '🤡', '🫡', '🙏', '😌', '🫠', '👀', '🤔', '😤', '😮‍💨', '🤝', '🍜', '✈️', '☕', '❤️'],
    },
    {
      label: 'Ekspresi Cepat',
      items: ['💔', '✨', '🎯', '⚡', '🫶', '😎', '😬', '🙄', '😴', '🤨', '🫣', '💯', '🥶', '🥵', '🤯', '👏', '✌️', '🗿'],
    },
  ],
  chatarsis: [
    {
      label: 'Sering Dipakai',
      items: ['😅', '🙏', '👍', '❤️', '😂', '😭', '🤝', '😮‍💨', '🙂', '😔', '🔥', '💀', '👀', '🤔', '✨', '☕', '😌', '👌'],
    },
    {
      label: 'Keseharian & Seru',
      items: ['🍜', '🍔', '🍕', '🧋', '✈️', '🏖️', '⛰️', '📸', '🎮', '🎬', '💤', '🏃', '🏊', '⚡', '🎉', '🤷', '🥹', '🤍'],
    },
  ],
  miragram: [
    {
      label: 'IG Favorites',
      items: ['❤️', '🔥', '😂', '😍', '🙌', '👏', '🥹', '💀', '🤍', '✨', '💯', '👀', '🙏', '😅', '😭', '🫠', '🫶', '😌'],
    },
    {
      label: 'Mood',
      items: ['☕', '🌙', '🍜', '✈️', '🤔', '🙄', '😬', '😤', '🤝', '🫡', '🏃', '🎯', '💭', '🤐', '🌿', '😮‍💨', '✌️', '🗿'],
    },
  ],
};

export const StickerBubble: React.FC<{ code: string; compact?: boolean }> = ({ code, compact }) => {
  const s = resolveAnimatedSticker(code);
  if (!s) return <span className="text-2xl">{code}</span>;
  return (
    <img
      src={s.url}
      alt={s.label}
      title={s.label}
      loading="lazy"
      draggable={false}
      className={`${compact ? 'h-20 w-20' : 'h-28 w-28'} select-none rounded-xl bg-transparent object-contain`}
    />
  );
};

interface MediaPickerProps {
  platform: PlatformKind;
  onEmoji: (emoji: string) => void;
  onSticker?: (stickerId: string) => void;
  defaultTab?: 'emoji' | 'sticker';
  className?: string;
}

export const MediaPicker: React.FC<MediaPickerProps> = ({
  platform,
  onEmoji,
  onSticker,
  defaultTab = 'emoji',
  className = '',
}) => {
  const [tab, setTab] = useState<'emoji' | 'sticker'>(onSticker && defaultTab === 'sticker' ? 'sticker' : 'emoji');
  const [category, setCategory] = useState<StickerCategory>('all');
  const [query, setQuery] = useState('');
  const [onlineStickers, setOnlineStickers] = useState<AnimatedSticker[]>([]);
  const [searchingOnline, setSearchingOnline] = useState(false);
  const [onlineTried, setOnlineTried] = useState(false);
  const [onlineError, setOnlineError] = useState('');

  async function searchOnlineStickers(overrideQ?: string) {
    const q = (overrideQ ?? query).trim() || 'tiktok funny';
    setSearchingOnline(true);
    setOnlineError('');
    setOnlineTried(true);
    try {
      const res = await api<{ ok: boolean; stickers: AnimatedSticker[] }>(
        `/api/stickers/search?q=${encodeURIComponent(q)}`
      );
      setOnlineStickers(Array.isArray(res.stickers) ? res.stickers : []);
    } catch (e: any) {
      setOnlineError(e?.message || 'Gagal memuat stiker online.');
    } finally {
      setSearchingOnline(false);
    }
  }

  const skin =
    platform === 'tiktoxin'
      ? { bg: 'bg-[#1f1f23] border-white/12', active: 'border-[#fe2c55] text-white', pill: 'bg-[#fe2c55] text-white', muted: 'text-white/50' }
      : platform === 'chatarsis'
        ? { bg: 'bg-[#242626] border-white/10', active: 'border-[#21c063] text-[#21c063]', pill: 'bg-[#21c063] text-black', muted: 'text-zinc-400' }
        : { bg: 'bg-[#212328] border-[#363636]', active: 'border-[#4a5df9] text-[#708dff]', pill: 'bg-[#4a5df9] text-white', muted: 'text-[#a2aab4]' };

  const sets = EMOJI_SETS[platform];
  const filteredStickers = useMemo(() => {
    const q = query.trim().toLowerCase();
    return ANIMATED_STICKERS.filter((s) => {
      if (category !== 'all' && s.category !== category) return false;
      if (q && !`${s.label} ${s.category} ${s.id}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [category, query]);

  return (
    <div className={`anim-scale-in w-[320px] max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border shadow-2xl ${skin.bg} ${className}`}>
      <div className="flex border-b border-white/[0.08] text-xs font-bold">
        <button
          type="button"
          onClick={() => setTab('emoji')}
          className={`flex-1 border-b-2 py-2.5 ${tab === 'emoji' ? skin.active : `border-transparent ${skin.muted}`}`}
        >
          Emoji
        </button>
        {onSticker && (
          <button
            type="button"
            onClick={() => setTab('sticker')}
            className={`flex-1 border-b-2 py-2.5 ${tab === 'sticker' ? skin.active : `border-transparent ${skin.muted}`}`}
          >
            Stiker Gerak
          </button>
        )}
      </div>

      <div className="max-h-[270px] overflow-y-auto p-3 space-y-2.5">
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
                    className="flex h-9 items-center justify-center rounded-xl text-xl transition hover:scale-125 hover:bg-white/[0.08]"
                  >
                    {em}
                  </button>
                ))}
              </div>
            </div>
          ))
        ) : (
          <div className="space-y-2">
            <div className="flex items-center gap-1.5">
              <input
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  if (!e.target.value.trim()) {
                    setOnlineStickers([]);
                    setOnlineTried(false);
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    searchOnlineStickers();
                  }
                }}
                placeholder="Cari stiker gerak online..."
                className="h-8 flex-1 rounded-xl bg-white/[0.08] px-3 text-[11.5px] text-white placeholder-white/45 outline-none focus:bg-white/[0.12]"
              />
              <button
                type="button"
                onClick={() => searchOnlineStickers()}
                disabled={searchingOnline}
                title="Cari stiker gerak GIPHY/TikTok secara langsung"
                className={`inline-flex h-8 shrink-0 items-center gap-1 rounded-xl px-2.5 text-[10.5px] font-bold transition disabled:opacity-50 ${skin.pill}`}
              >
                {searchingOnline ? <Loader2 className="h-3 w-3 animate-spin" /> : <Search className="h-3 w-3" />}
                Cari Online
              </button>
            </div>
            <div className="flex flex-wrap gap-1">
              {([
                { id: 'all', label: 'Semua' },
                { id: 'tiktok', label: 'TikTok Resmi' },
                { id: 'funny', label: 'Ngakak' },
                { id: 'cat', label: 'Kucing' },
              ] as const).map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    setCategory(c.id);
                    setOnlineStickers([]);
                    setOnlineTried(false);
                  }}
                  className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold transition ${
                    category === c.id && !onlineTried ? skin.pill : 'bg-white/[0.08] text-white/75 hover:bg-white/[0.15]'
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>
            {onlineError && (
              <p className="text-[10.5px] text-rose-400">{onlineError}</p>
            )}
            <div className="grid grid-cols-3 gap-2 pt-0.5">
              {(onlineTried ? onlineStickers : filteredStickers).map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => onSticker?.(st.id)}
                  title={st.label}
                  className="flex aspect-square items-center justify-center overflow-hidden rounded-xl bg-white/[0.04] p-1.5 transition hover:scale-105 hover:bg-white/[0.12]"
                >
                  <img
                    src={st.url}
                    alt={st.label}
                    loading="lazy"
                    draggable={false}
                    className="h-full w-full object-contain"
                  />
                </button>
              ))}
            </div>
            {!searchingOnline && (onlineTried ? onlineStickers : filteredStickers).length === 0 && (
              <p className="py-5 text-center text-[11px] text-white/45">
                {onlineTried ? 'Tidak ada stiker online untuk kata kunci itu.' : 'Klik "Cari Online" untuk mencari stiker gerak lain.'}
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
