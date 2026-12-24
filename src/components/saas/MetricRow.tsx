'use client';

import { cn } from '@/lib/utils';

export interface MetricItem {
  label: string;
  value: string;
  meta?: string;
  mono?: boolean;
  tone?: 'default' | 'positive' | 'negative';
}

interface MetricRowProps {
  items: MetricItem[];
  className?: string;
}

export function MetricRow({ items, className }: MetricRowProps) {
  return (
    <div
      className={cn(
        'grid grid-cols-1 divide-y divide-border rounded-xl border border-border bg-card sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x',
        className
      )}
    >
      {items.map((item, idx) => (
        <div
          key={item.label}
          className={cn(
            'flex flex-col justify-between gap-2 px-5 py-4',
            idx >= 2 && 'sm:border-t sm:border-border lg:border-t-0',
            idx % 2 === 1 && 'sm:border-l sm:border-border lg:border-l-0'
          )}
        >
          <span className="text-xs font-medium text-muted-foreground">{item.label}</span>
          <div
            className={cn(
              'text-xl font-bold tracking-tight sm:text-2xl',
              item.mono && 'font-mono tabular-nums',
              item.tone === 'positive' && 'text-emerald-700 dark:text-emerald-400',
              item.tone === 'negative' && 'text-rose-700 dark:text-rose-400',
              (!item.tone || item.tone === 'default') && 'text-foreground'
            )}
          >
            {item.value}
          </div>
          {item.meta ? (
            <span className="text-xs text-muted-foreground">{item.meta}</span>
          ) : null}
        </div>
      ))}
    </div>
  );
}
