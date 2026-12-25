/**
 * Adapted from Launch UI (https://github.com/launch-ui/launch-ui)
 * Copyright (c) 2024 Mikolaj Dobrucki — MIT License
 */
import * as React from 'react';
import { cn } from '@/lib/utils';

function Footer({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="footer"
      className={cn('bg-background pb-6 pt-12 text-foreground', className)}
      {...props}
    />
  );
}

function FooterContent({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="footer-content"
      className={cn(
        'grid grid-cols-2 gap-8 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5',
        className
      )}
      {...props}
    />
  );
}

function FooterColumn({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="footer-column"
      className={cn('flex flex-col gap-3', className)}
      {...props}
    />
  );
}

function FooterBottom({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="footer-bottom"
      className={cn(
        'lui-line-t mt-10 flex flex-col items-center justify-between gap-4 pt-5 text-xs text-muted-foreground sm:flex-row',
        className
      )}
      {...props}
    />
  );
}

export { Footer, FooterBottom, FooterColumn, FooterContent };
