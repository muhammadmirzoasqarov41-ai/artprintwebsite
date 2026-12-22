"use client";

import * as React from 'react';
import { cn } from '@/lib/utils';

type CatLoaderSize = 'xs' | 'sm' | 'md' | 'lg';

interface CatLoaderProps {
  size?: CatLoaderSize;
  label?: string;
  sublabel?: string;
  className?: string;
}

/**
 * Creative ARTPRINT CMYK mini print-press loader used across buttons, panels, and full screens.
 * Keeps the CatLoader export name for seamless drop-in compatibility everywhere in the app.
 */
export function CatLoader({ size = 'md', label, sublabel, className }: CatLoaderProps) {
  if (size === 'xs') {
    return (
      <span
        role="status"
        aria-label={label || 'Yuklanmoqda'}
        className={cn('relative inline-flex h-4 w-4 shrink-0 items-center justify-center', className)}
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          className="h-4 w-4 animate-spin ap-anim"
          aria-hidden="true"
        >
          <circle
            cx="12"
            cy="12"
            r="9"
            stroke="currentColor"
            strokeOpacity="0.22"
            strokeWidth="2.8"
          />
          <path
            d="M12 3a9 9 0 0 1 9 9"
            stroke="currentColor"
            strokeWidth="2.8"
            strokeLinecap="round"
          />
          <path
            d="M21 12a9 9 0 0 1-3.2 6.9"
            stroke="#06B6D4"
            strokeWidth="2.8"
            strokeLinecap="round"
          />
        </svg>
      </span>
    );
  }

  if (size === 'sm') {
    const dots = [
      { color: 'bg-cyan-500', delay: '0ms' },
      { color: 'bg-pink-500', delay: '120ms' },
      { color: 'bg-amber-400', delay: '240ms' },
      { color: 'bg-slate-800 dark:bg-slate-200', delay: '360ms' },
    ];
    return (
      <div
        role="status"
        aria-live="polite"
        aria-label={label || 'Yuklanmoqda'}
        className={cn('inline-flex flex-col items-center justify-center gap-2 select-none', className)}
      >
        <div className="flex items-center gap-1.5 h-5">
          {dots.map((d, idx) => (
            <span
              key={idx}
              className={cn('h-2.5 w-2.5 rounded-full ap-anim', d.color)}
              style={{
                animation: `ap-dot-wave 1.1s ease-in-out infinite`,
                animationDelay: d.delay,
              }}
            />
          ))}
        </div>
        {label && (
          <span className="text-[11px] font-medium text-muted-foreground tracking-wide">
            {label}
          </span>
        )}
      </div>
    );
  }

  const isLarge = size === 'lg';

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={label || 'Yuklanmoqda'}
      className={cn('inline-flex flex-col items-center justify-center select-none', isLarge ? 'gap-4' : 'gap-2.5', className)}
    >
      {/* Creative Mini Print-Press Animation */}
      <div className={cn('relative flex flex-col items-center', isLarge ? 'scale-110' : 'scale-90')}>
        {/* Subtle CMYK glow behind printer */}
        <div
          aria-hidden="true"
          className="absolute -inset-3 rounded-full bg-gradient-to-tr from-cyan-400/20 via-pink-400/15 to-amber-400/20 blur-xl ap-anim animate-pulse"
        />

        {/* Printer Chassis */}
        <div className="relative z-10 w-[86px]">
          {/* Paper Feed Backplate */}
          <div className="mx-auto h-3.5 w-14 rounded-t-md border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-100 shadow-inner flex items-end justify-center overflow-hidden">
            <div className="w-10 h-1.5 rounded-t-sm bg-slate-200/80 mb-0.5" />
          </div>

          {/* Printer Body */}
          <div className="relative h-10 w-full rounded-xl bg-slate-900 dark:bg-slate-800 border border-slate-700/80 shadow-lg px-2.5 flex flex-col justify-between py-2">
            {/* Top indicator row */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1">
                <span className="h-1.5 w-1.5 rounded-full bg-cyan-400 ap-anim" style={{ animation: 'ap-led-pulse 1.2s ease-in-out infinite 0ms' }} />
                <span className="h-1.5 w-1.5 rounded-full bg-pink-400 ap-anim" style={{ animation: 'ap-led-pulse 1.2s ease-in-out infinite 200ms' }} />
                <span className="h-1.5 w-1.5 rounded-full bg-amber-400 ap-anim" style={{ animation: 'ap-led-pulse 1.2s ease-in-out infinite 400ms' }} />
              </div>
              <span className="text-[7px] font-bold tracking-[0.18em] text-slate-300">
                PRO
              </span>
            </div>

            {/* Gliding Printhead Track */}
            <div className="relative h-2.5 w-full rounded-full bg-slate-950/90 border border-slate-700/60 overflow-hidden px-0.5 flex items-center">
              <div
                className="h-1.5 w-6 rounded-full bg-gradient-to-r from-cyan-400 via-pink-500 to-amber-400 shadow-sm ap-anim"
                style={{ animation: 'ap-printhead 1.45s cubic-bezier(0.45, 0, 0.55, 1) infinite' }}
              />
            </div>
          </div>

          {/* Printed Sheet Emerging Below */}
          <div className="relative z-20 mx-auto -mt-1.5 w-14 overflow-hidden">
            <div
              className="rounded-b-md border border-t-0 border-slate-200 dark:border-slate-300 bg-white shadow-md px-2 py-2 space-y-1.5 ap-anim"
              style={{ animation: 'ap-paper-roll 1.85s ease-in-out infinite' }}
            >
              <div
                className="h-1 rounded-full bg-cyan-500 origin-left ap-anim"
                style={{ animation: 'ap-ink-sweep 1.85s ease-in-out infinite 0ms' }}
              />
              <div
                className="h-1 w-4/5 rounded-full bg-pink-500 origin-left ap-anim"
                style={{ animation: 'ap-ink-sweep 1.85s ease-in-out infinite 140ms' }}
              />
              <div
                className="h-1 w-full rounded-full bg-amber-400 origin-left ap-anim"
                style={{ animation: 'ap-ink-sweep 1.85s ease-in-out infinite 280ms' }}
              />
              <div
                className="h-1 w-3/5 rounded-full bg-slate-800 origin-left ap-anim"
                style={{ animation: 'ap-ink-sweep 1.85s ease-in-out infinite 420ms' }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Brand Wordmark + Progress Bar + Label */}
      <div className="flex flex-col items-center gap-2">
        {isLarge && (
          <div className="text-sm font-extrabold tracking-[0.26em] text-foreground">
            ART<span className="text-primary">PRINT</span>
          </div>
        )}

        {isLarge && (
          <div className="relative h-1.5 w-40 overflow-hidden rounded-full bg-muted border border-border/60">
            <div
              className="absolute inset-y-0 left-0 w-1/2 rounded-full bg-gradient-to-r from-cyan-500 via-pink-500 to-amber-400 ap-anim"
              style={{ animation: 'ap-cmyk-bar 1.35s ease-in-out infinite' }}
            />
          </div>
        )}

        {label && (
          <div className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground tracking-wide">
            <span>{label}</span>
            <span className="inline-flex items-center gap-0.5" aria-hidden="true">
              <span
                className="h-1 w-1 rounded-full bg-cyan-500 ap-anim"
                style={{ animation: 'ap-dot-wave 1.1s ease-in-out infinite 0ms' }}
              />
              <span
                className="h-1 w-1 rounded-full bg-pink-500 ap-anim"
                style={{ animation: 'ap-dot-wave 1.1s ease-in-out infinite 150ms' }}
              />
              <span
                className="h-1 w-1 rounded-full bg-amber-400 ap-anim"
                style={{ animation: 'ap-dot-wave 1.1s ease-in-out infinite 300ms' }}
              />
            </span>
          </div>
        )}

        {sublabel && (
          <p className="text-[11px] text-muted-foreground/80 text-center max-w-[240px]">
            {sublabel}
          </p>
        )}
      </div>
    </div>
  );
}

/**
 * Full-screen cohesive loading surface for route transitions and authentication gates.
 */
export function ArtprintLoadingScreen({
  label = 'Yuklanmoqda',
  sublabel,
}: {
  label?: string;
  sublabel?: string;
}) {
  return (
    <div className="relative min-h-screen overflow-hidden bg-background flex items-center justify-center px-4">
      {/* Subtle ambient CMYK washes */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed -top-24 -left-24 h-72 w-72 rounded-full bg-cyan-400/10 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed -bottom-24 -right-24 h-72 w-72 rounded-full bg-amber-400/10 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 h-80 w-80 rounded-full bg-pink-400/5 blur-3xl"
      />

      <div
        className="relative z-10 rounded-2xl border border-border/70 bg-card/85 backdrop-blur-md shadow-xl px-10 py-9"
        style={{ animation: 'ap-fade-in 220ms ease-out both' }}
      >
        <CatLoader size="lg" label={label} sublabel={sublabel} />
      </div>
    </div>
  );
}
