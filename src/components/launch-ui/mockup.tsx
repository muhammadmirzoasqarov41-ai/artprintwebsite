/**
 * Adapted from Launch UI (https://github.com/launch-ui/launch-ui)
 * Copyright (c) 2024 Mikolaj Dobrucki — MIT License
 */
import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const mockupVariants = cva(
  'relative z-10 flex overflow-hidden border border-border/80 lui-mockup-shadow dark:border-border/20',
  {
    variants: {
      type: {
        mobile: 'max-w-[350px] rounded-[40px]',
        responsive: 'rounded-xl',
      },
    },
    defaultVariants: {
      type: 'responsive',
    },
  }
);

export interface MockupProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof mockupVariants> {}

function Mockup({ className, type, ...props }: MockupProps) {
  return (
    <div
      data-slot="mockup"
      className={cn(mockupVariants({ type, className }))}
      {...props}
    />
  );
}

const frameVariants = cva(
  'relative z-10 flex overflow-hidden rounded-2xl border border-border/70 bg-muted/60 dark:border-white/10 dark:bg-white/[0.04]',
  {
    variants: {
      size: {
        small: 'p-2 sm:p-2.5',
        large: 'p-3 sm:p-4',
      },
    },
    defaultVariants: {
      size: 'small',
    },
  }
);

export interface MockupFrameProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof frameVariants> {}

function MockupFrame({ className, size, ...props }: MockupFrameProps) {
  return (
    <div
      data-slot="mockup-frame"
      className={cn(frameVariants({ size, className }))}
      {...props}
    />
  );
}

export { Mockup, MockupFrame };
