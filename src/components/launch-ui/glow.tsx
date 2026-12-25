/**
 * Adapted from Launch UI (https://github.com/launch-ui/launch-ui)
 * Copyright (c) 2024 Mikolaj Dobrucki — MIT License
 */
import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const glowVariants = cva('pointer-events-none absolute inset-x-0 w-full', {
  variants: {
    variant: {
      top: 'top-0',
      above: '-top-[128px]',
      bottom: 'bottom-0',
      below: '-bottom-[128px]',
      center: 'top-1/2',
    },
  },
  defaultVariants: {
    variant: 'top',
  },
});

function Glow({
  className,
  variant,
  ...props
}: React.ComponentProps<'div'> & VariantProps<typeof glowVariants>) {
  return (
    <div
      data-slot="glow"
      aria-hidden="true"
      className={cn(glowVariants({ variant }), className)}
      {...props}
    >
      <div
        className={cn(
          'lui-glow-primary absolute left-1/2 h-[220px] w-[72%] -translate-x-1/2 scale-150 rounded-[50%] opacity-40 blur-2xl sm:h-[380px] dark:opacity-70',
          variant === 'center' && '-translate-y-1/2'
        )}
      />
      <div
        className={cn(
          'lui-glow-secondary absolute left-1/2 h-[140px] w-[46%] -translate-x-1/2 scale-150 rounded-[50%] opacity-35 blur-2xl sm:h-[240px] dark:opacity-65',
          variant === 'center' && '-translate-y-1/2'
        )}
      />
    </div>
  );
}

export { Glow };
