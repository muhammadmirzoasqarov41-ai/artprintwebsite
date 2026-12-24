'use client';

import { AlertCircle, CheckCircle2, Clock3, MinusCircle, Ban } from 'lucide-react';
import { cn } from '@/lib/utils';

export type StatusTone = 'success' | 'warning' | 'danger' | 'neutral';

interface StatusTextProps {
  label: string;
  tone: StatusTone;
  className?: string;
}

const TONE_MAP: Record<StatusTone, string> = {
  success: 'text-emerald-700 dark:text-emerald-400',
  warning: 'text-amber-700 dark:text-amber-400',
  danger: 'text-rose-700 dark:text-rose-400',
  neutral: 'text-muted-foreground',
};

function StatusIcon({ tone }: { tone: StatusTone }) {
  switch (tone) {
    case 'success':
      return <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />;
    case 'warning':
      return <Clock3 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />;
    case 'danger':
      return <Ban className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />;
    default:
      return <MinusCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />;
  }
}

export function StatusText({ label, tone, className }: StatusTextProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap',
        TONE_MAP[tone],
        className
      )}
    >
      <StatusIcon tone={tone} />
      <span>{label}</span>
    </span>
  );
}

export function statusToTone(status: string): StatusTone {
  switch (status) {
    case 'active':
      return 'success';
    case 'pending_activation':
    case 'pending_setup':
    case 'past_due':
      return 'warning';
    case 'blocked':
    case 'cancelled':
      return 'danger';
    default:
      return 'neutral';
  }
}

export function InlineHint({ children, className }: { children: string; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-1.5 text-xs text-muted-foreground', className)}>
      <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{children}</span>
    </span>
  );
}
