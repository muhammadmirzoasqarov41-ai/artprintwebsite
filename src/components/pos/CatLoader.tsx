"use client";

import * as React from 'react';
import { cn } from '@/lib/utils';

type CatLoaderSize = 'xs' | 'sm' | 'md' | 'lg';

interface CatLoaderProps {
  size?: CatLoaderSize;
  label?: string;
  className?: string;
}

const SIZE_CLASSES: Record<CatLoaderSize, string> = {
  xs: 'h-4 w-4',
  sm: 'h-7 w-7',
  md: 'h-12 w-12',
  lg: 'h-20 w-20',
};

/**
 * Spinning cute cat chasing its tail loader for ARTPRINT.
 */
export function CatLoader({ size = 'md', label, className }: CatLoaderProps) {
  const iconClass = SIZE_CLASSES[size];

  if (size === 'xs') {
    const maskId = 'cat-loader-xs-eyes';
    return (
      <svg
        viewBox="0 0 48 48"
        fill="none"
        aria-label={label || 'Yuklanmoqda'}
        role="status"
        className={cn(iconClass, 'animate-[spin_1.2s_linear_infinite] shrink-0', className)}
      >
        <defs>
          <mask id={maskId}>
            <rect width="48" height="48" fill="white" />
            <circle cx="20.7" cy="25" r="1.6" fill="black" />
            <circle cx="27.3" cy="25" r="1.6" fill="black" />
          </mask>
        </defs>
        <circle
          cx="24"
          cy="24"
          r="20"
          stroke="currentColor"
          strokeOpacity="0.25"
          strokeWidth="3.5"
        />
        <path
          d="M24 4a20 20 0 0 1 18.5 12.4"
          stroke="currentColor"
          strokeWidth="3.5"
          strokeLinecap="round"
        />
        <g mask={`url(#${maskId})`} fill="currentColor">
          <path d="M15 26c0-5 3.6-8.5 9-8.5s9 3.5 9 8.5c0 4.5-3.6 7.5-9 7.5s-9-3-9-7.5Z" />
          <path d="M16 20l-2-7 6 3.2Z" />
          <path d="M32 20l2-7-6 3.2Z" />
        </g>
      </svg>
    );
  }

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={label || 'Yuklanmoqda'}
      className={cn('inline-flex flex-col items-center justify-center gap-2.5 select-none', className)}
    >
      <div className={cn('relative flex items-center justify-center', iconClass)}>
        {/* Spinning track + curled tail */}
        <svg
          viewBox="0 0 100 100"
          fill="none"
          className="h-full w-full animate-[spin_1.6s_linear_infinite]"
          aria-hidden="true"
        >
          {/* Subtle circular track */}
          <circle
            cx="50"
            cy="50"
            r="43"
            className="stroke-primary/15"
            strokeWidth="4"
          />
          {/* Accent progress arc */}
          <path
            d="M50 7 A43 43 0 0 1 91 37"
            className="stroke-emerald-500"
            strokeWidth="4.5"
            strokeLinecap="round"
          />
          {/* Tail curling around the cat */}
          <path
            d="M71 72 C84 58 84 36 70 24 C63 18 55 17 48 20"
            stroke="#1E3A5F"
            strokeWidth="9"
            strokeLinecap="round"
          />
          <path
            d="M71 72 C84 58 84 36 70 24 C63 18 55 17 48 20"
            stroke="#F59E0B"
            strokeWidth="6"
            strokeLinecap="round"
          />
          {/* Tail tip white */}
          <circle cx="48" cy="20" r="3" fill="#FFFBEB" />

          {/* Cat body curled inside */}
          <ellipse cx="47" cy="59" rx="22" ry="17" fill="#F59E0B" stroke="#1E3A5F" strokeWidth="2.5" />
          {/* Tummy spot */}
          <ellipse cx="50" cy="64" rx="11" ry="7" fill="#FEF3C7" />
          {/* Little tabby stripes on back */}
          <path d="M31 53 C35 55 37 58 37 61" stroke="#D97706" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M36 47 C40 50 42 53 42 56" stroke="#D97706" strokeWidth="2.5" strokeLinecap="round" />

          {/* Cute paws */}
          <ellipse cx="60" cy="68" rx="6" ry="4.5" fill="#FFFBEB" stroke="#1E3A5F" strokeWidth="2" />
          <ellipse cx="40" cy="72" rx="5.5" ry="4" fill="#FFFBEB" stroke="#1E3A5F" strokeWidth="2" />

          {/* Cat head */}
          <g transform="translate(0, -1)">
            {/* Left ear */}
            <path
              d="M27 38 L24 22 L39 30 Z"
              fill="#F59E0B"
              stroke="#1E3A5F"
              strokeWidth="2.5"
              strokeLinejoin="round"
            />
            <path d="M29 35 L27.5 26.5 L35.5 31 Z" fill="#FDA4AF" />
            {/* Right ear */}
            <path
              d="M46 28 L57 18 L59 35 Z"
              fill="#F59E0B"
              stroke="#1E3A5F"
              strokeWidth="2.5"
              strokeLinejoin="round"
            />
            <path d="M49 29 L55.2 22.8 L56.5 32.2 Z" fill="#FDA4AF" />

            {/* Face */}
            <circle cx="43" cy="40" r="15.5" fill="#F59E0B" stroke="#1E3A5F" strokeWidth="2.5" />
            {/* Forehead tabby stripes */}
            <path d="M43 26.5 V31" stroke="#B45309" strokeWidth="2" strokeLinecap="round" />
            <path d="M38.5 27.5 L40 31.2" stroke="#B45309" strokeWidth="1.8" strokeLinecap="round" />
            <path d="M47.5 27.5 L46 31.2" stroke="#B45309" strokeWidth="1.8" strokeLinecap="round" />

            {/* Happy eyes */}
            <circle cx="37.5" cy="39.5" r="2.2" fill="#0F172A" />
            <circle cx="38.2" cy="38.8" r="0.8" fill="#FFFFFF" />
            <circle cx="48.5" cy="39.5" r="2.2" fill="#0F172A" />
            <circle cx="49.2" cy="38.8" r="0.8" fill="#FFFFFF" />

            {/* Rosy cheeks */}
            <ellipse cx="33.5" cy="43.5" rx="2.6" ry="1.5" fill="#FDA4AF" fillOpacity="0.85" />
            <ellipse cx="52.5" cy="43.5" rx="2.6" ry="1.5" fill="#FDA4AF" fillOpacity="0.85" />

            {/* Nose & mouth */}
            <path d="M41.3 42.3 L44.7 42.3 L43 44.3 Z" fill="#FB7185" />
            <path
              d="M43 44.3 C42 46.2 39.8 46.3 39.2 44.8 M43 44.3 C44 46.2 46.2 46.3 46.8 44.8"
              stroke="#1E3A5F"
              strokeWidth="1.6"
              strokeLinecap="round"
            />

            {/* Whiskers */}
            <path d="M30 41 L24 39.5 M30 43.5 L24 44.5" stroke="#1E3A5F" strokeWidth="1.3" strokeLinecap="round" />
            <path d="M56 41 L62 39.5 M56 43.5 L62 44.5" stroke="#1E3A5F" strokeWidth="1.3" strokeLinecap="round" />
          </g>
        </svg>
      </div>
      {label && (
        <span className="text-xs font-medium text-muted-foreground tracking-wide">
          {label}
        </span>
      )}
    </div>
  );
}
