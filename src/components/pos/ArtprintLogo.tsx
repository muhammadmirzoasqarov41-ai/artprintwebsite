"use client";

import * as React from 'react';

interface ArtprintLogoProps {
  compact?: boolean;
  darkText?: boolean;
  className?: string;
}

export function ArtprintLogo({ compact = false, darkText = true, className = '' }: ArtprintLogoProps) {
  return (
    <div className={`flex items-center gap-2.5 select-none ${className}`}>
      <svg
        width="34"
        height="34"
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="shrink-0"
        aria-hidden="true"
      >
        <rect width="36" height="36" rx="8" fill="#1E3A5F" />
        <path
          d="M18 7.5L27 27H22.8L20.9 22.6H15.1L13.2 27H9L18 7.5ZM18 13.8L16.2 19.1H19.8L18 13.8Z"
          fill="#FFFFFF"
        />
        <rect x="24" y="8" width="4" height="4" rx="1" fill="#10B981" />
      </svg>
      {!compact && (
        <div className="leading-tight min-w-0">
          <div
            className={`text-base font-bold tracking-tight ${
              darkText ? 'text-foreground' : 'text-white'
            }`}
          >
            ARTPRINT
          </div>
          <div
            className={`text-[11px] font-medium ${
              darkText ? 'text-muted-foreground' : 'text-slate-300'
            }`}
          >
            Moliya va kassa
          </div>
        </div>
      )}
    </div>
  );
}
