import React from 'react';

interface DopamindLogoProps {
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
  lg: 'h-11 w-11',
  xl: 'h-14 w-14',
};

/** Unified Dopamind brand mark shared across Launcher, TikToxin, Chatarsis, Miragram, and Command Center. */
export const DopamindLogo: React.FC<DopamindLogoProps> = ({
  size = 'sm',
  label,
  sublabel,
  isDark = true,
  className = '',
}) => {
  const gradId = React.useId().replace(/:/g, '');
  return (
    <span className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      <svg
        viewBox="0 0 64 64"
        fill="none"
        className={`${SIZE_MAP[size]} shrink-0`}
        aria-label="Dopamind Logo"
      >
        <defs>
          <linearGradient id={gradId} x1="10" y1="8" x2="54" y2="56" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#25F4EE" />
            <stop offset="52%" stopColor="#21C063" />
            <stop offset="100%" stopColor="#4A5DF9" />
          </linearGradient>
        </defs>
        <rect width="64" height="64" rx="16" fill={isDark ? '#101318' : '#12161c'} />
        <rect x="2" y="2" width="60" height="60" rx="14" stroke={`url(#${gradId})`} strokeOpacity="0.55" strokeWidth="2.4" />
        <path
          d="M21 17h11.5C41.613 17 48 23.387 48 32s-6.387 15-15.5 15H21V17Z"
          stroke={`url(#${gradId})`}
          strokeWidth="5.4"
          strokeLinejoin="round"
        />
        <path d="M29.5 24.5h3c4.694 0 8 3.218 8 7.5s-3.306 7.5-8 7.5h-3v-15Z" fill={`url(#${gradId})`} fillOpacity="0.22" />
        <line x1="21" y1="32" x2="36" y2="32" stroke={`url(#${gradId})`} strokeWidth="3.2" strokeLinecap="round" strokeOpacity="0.85" />
      </svg>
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
