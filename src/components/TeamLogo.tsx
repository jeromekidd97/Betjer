import { useState } from 'react';

interface TeamLogoProps {
  src?: string;
  name: string;
  shortCode?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
  onDark?: boolean;
}

const SIZE_MAP: Record<NonNullable<TeamLogoProps['size']>, string> = {
  xs: 'w-4 h-4 text-[7px]',
  sm: 'w-5 h-5 text-[8px]',
  md: 'w-7 h-7 text-[10px]',
  lg: 'w-12 h-12 text-sm',
};

export function TeamLogo({
  src,
  name,
  shortCode,
  size = 'sm',
  className = '',
  onDark = false,
}: TeamLogoProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const showImg = Boolean(src) && failedSrc !== src;
  const fallback = (shortCode || name || '?').replace(/[^A-Za-z0-9]/g, '').slice(0, 3).toUpperCase();

  const frameClasses = onDark
    ? 'bg-white/95 ring-1 ring-white/25'
    : 'bg-neutral-100 dark:bg-white/95 ring-1 ring-neutral-200/80 dark:ring-white/15';

  if (showImg) {
    return (
      <span
        className={`inline-flex items-center justify-center rounded-full overflow-hidden shrink-0 ${SIZE_MAP[size]} ${frameClasses} ${className}`}
      >
        <img
          src={src}
          alt={name}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setFailedSrc(src ?? null)}
          className="w-[82%] h-[82%] object-contain"
        />
      </span>
    );
  }

  return (
    <span
      aria-label={name}
      className={`inline-flex items-center justify-center rounded-full shrink-0 font-display font-bold tracking-tight ${SIZE_MAP[size]} ${
        onDark
          ? 'bg-white/15 text-white ring-1 ring-white/25'
          : 'bg-neutral-200 dark:bg-[#23282D] text-neutral-700 dark:text-neutral-200 ring-1 ring-neutral-300/60 dark:ring-[#323940]'
      } ${className}`}
    >
      {fallback}
    </span>
  );
}
