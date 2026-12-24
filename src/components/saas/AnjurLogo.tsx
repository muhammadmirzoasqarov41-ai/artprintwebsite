'use client';

import { cn } from '@/lib/utils';

interface AnjurLogoProps {
  className?: string;
  compact?: boolean;
  subtitle?: string;
}

export function AnjurLogo({ className, compact = false, subtitle }: AnjurLogoProps) {
  return (
    <div className={cn('inline-flex items-center gap-2.5 shrink-0', className)}>
      <svg
        width="28"
        height="28"
        viewBox="0 0 28 28"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect
          width="28"
          height="28"
          rx="7"
          className="fill-[#1E3A5F] dark:fill-slate-100"
        />
        <path
          d="M8.5 19.5L13.1 8.5H15.2L19.8 19.5H17.3L16.3 17H12L11 19.5H8.5ZM12.8 15H15.5L14.15 11.4L12.8 15Z"
          className="fill-white dark:fill-slate-900"
        />
        <circle cx="21" cy="7.5" r="2.6" fill="#10B981" />
      </svg>
      {!compact && (
        <div className="flex flex-col leading-none">
          <span className="font-headline text-[16px] font-bold tracking-tight text-foreground whitespace-nowrap">
            AnjurX<span className="text-[#10B981]">Kassa</span>
          </span>
          {subtitle ? (
            <span className="mt-0.5 text-[11px] font-medium text-muted-foreground whitespace-nowrap">
              {subtitle}
            </span>
          ) : null}
        </div>
      )}
    </div>
  );
}
