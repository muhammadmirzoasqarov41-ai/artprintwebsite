'use client';

import { Info } from 'lucide-react';
import { cn } from '@/lib/utils';

interface DemoNoticeBannerProps {
  title?: string;
  description?: string;
  className?: string;
}

export function DemoNoticeBanner({
  title = 'Frontend preview rejimi — namuna ma‘lumotlar',
  description = 'Ushbu sahifadagi barcha ko‘rsatkichlar va amallar simulyatsiya qilingan. Backend, ma‘lumotlar bazasi va haqiqiy autentifikatsiya ulanmagan.',
  className,
}: DemoNoticeBannerProps) {
  return (
    <div
      role="note"
      className={cn(
        'flex items-start gap-2.5 rounded-lg border border-amber-300/70 bg-amber-50/70 px-3.5 py-2.5 text-xs text-amber-950 dark:border-amber-700/50 dark:bg-amber-950/30 dark:text-amber-100',
        className
      )}
    >
      <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-400" />
      <p className="leading-relaxed">
        <span className="font-semibold">{title}.</span>{' '}
        <span className="text-amber-900/85 dark:text-amber-100/80">{description}</span>
      </p>
    </div>
  );
}
