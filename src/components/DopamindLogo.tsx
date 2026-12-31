import React from 'react';

export type BrandLogoKey = 'dopamind' | 'tiktoxin' | 'chatarsis' | 'miragram';

interface DopamindLogoProps {
  brand?: BrandLogoKey;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  label?: string;
  sublabel?: string;
  isDark?: boolean;
  className?: string;
}

const SIZE_MAP = {
  xs: 'h-6 w-6',
  sm: 'h-8 w-8',
  md: 'h-9 w-9',
  lg: 'h-12 w-12',
  xl: 'h-16 w-16',
};

const BRAND_ALT: Record<BrandLogoKey, string> = {
  dopamind: 'Dopamind Logo',
  tiktoxin: 'TikToxin Logo',
  chatarsis: 'Chatarsis Logo',
  miragram: 'Miragram Logo',
};

/** Transparent standalone emblem per brand (no background box, no border, distinct identities). */
export const DopamindLogo: React.FC<DopamindLogoProps> = ({
  brand = 'dopamind',
  size = 'sm',
  label,
  sublabel,
  isDark = true,
  className = '',
}) => {
  return (
    <span className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      <img
        src={`/logos/${brand}.png`}
        alt={BRAND_ALT[brand]}
        draggable={false}
        className={`${SIZE_MAP[size]} shrink-0 object-contain drop-shadow-[0_1px_2px_rgba(0,0,0,0.28)]`}
      />
      {(label || sublabel) && (
        <span className="flex flex-col leading-tight text-left">
          {label && (
            <span className={`text-[17px] font-extrabold tracking-[-0.03em] ${isDark ? 'text-white' : 'text-zinc-900'}`}>
              {label}
            </span>
          )}
          {sublabel && (
            <span className={`text-[10.5px] font-medium ${isDark ? 'text-zinc-400' : 'text-zinc-500'}`}>
              {sublabel}
            </span>
          )}
        </span>
      )}
    </span>
  );
};
