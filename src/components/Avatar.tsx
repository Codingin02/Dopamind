import React from 'react';
import { BadgeCheck } from 'lucide-react';
import type { Persona } from '../lib/types';

interface AvatarProps {
  initials: string;
  gradient?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  ring?: boolean;
  verified?: boolean;
  accentColor?: string;
  online?: boolean;
  className?: string;
}

const SIZE_MAP = {
  xs: 'w-7 h-7 text-[10px]',
  sm: 'w-9 h-9 text-xs',
  md: 'w-11 h-11 text-sm',
  lg: 'w-14 h-14 text-base',
  xl: 'w-20 h-20 text-xl',
};

export const Avatar: React.FC<AvatarProps> = ({
  initials,
  gradient = 'from-zinc-600 via-zinc-800 to-black',
  size = 'md',
  ring = false,
  verified = false,
  online = false,
  className = '',
}) => {
  const core = (
    <div
      className={`relative flex shrink-0 items-center justify-center rounded-full bg-gradient-to-br ${gradient} font-bold tracking-tight text-white select-none shadow-inner ${SIZE_MAP[size]} ${className}`}
    >
      <span>{initials.slice(0, 2).toUpperCase()}</span>
      {verified && (
        <span className="absolute -right-0.5 -bottom-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-black text-cyan-400">
          <BadgeCheck className="h-3.5 w-3.5 fill-cyan-400 text-black" />
        </span>
      )}
      {online && !verified && (
        <span className="absolute right-0 bottom-0 h-2.5 w-2.5 rounded-full border-2 border-[#111b21] bg-emerald-400" />
      )}
    </div>
  );

  if (!ring) return core;
  return (
    <div className="ig-story-ring inline-flex shrink-0 rounded-full p-[2.5px]">
      <div className="rounded-full bg-black p-[2px]">{core}</div>
    </div>
  );
};

export const PersonaTag: React.FC<{
  persona?: Persona | null;
  psychTag?: string;
  showSpoiler: boolean;
}> = ({ persona, psychTag, showSpoiler }) => {
  if (!showSpoiler || (!persona && !psychTag)) return null;
  return (
    <span
      className="inline-flex items-center gap-1 rounded-full border px-1.5 py-[1px] text-[10px] font-semibold tracking-wide"
      style={{
        borderColor: persona ? `${persona.accent_color}55` : 'rgba(255,255,255,0.18)',
        color: persona?.accent_color || '#d4d4d8',
        backgroundColor: persona ? `${persona.accent_color}16` : 'rgba(255,255,255,0.06)',
      }}
    >
      {psychTag || persona?.short_label}
    </span>
  );
};

/** TikTok / IG / WA style flame streak counter (amber -> orange -> purple Super Streak at 21+ days). */
export const StreakBadge: React.FC<{ count?: number; compact?: boolean }> = ({ count = 0, compact = false }) => {
  if (!count || count <= 0) return null;
  const tier =
    count >= 21
      ? 'bg-fuchsia-500/18 text-fuchsia-300 border-fuchsia-400/40'
      : count >= 7
        ? 'bg-orange-500/18 text-orange-300 border-orange-400/40'
        : 'bg-amber-500/15 text-amber-300 border-amber-400/35';
  return (
    <span
      title={`Streak ${count} hari berturut-turut`}
      className={`inline-flex shrink-0 items-center gap-0.5 rounded-full border font-bold tabular-nums ${tier} ${
        compact ? 'px-1.5 py-[0.5px] text-[9.5px]' : 'px-2 py-0.5 text-[10.5px]'
      }`}
    >
      <span aria-hidden="true">🔥</span>
      {count}
    </span>
  );
};
