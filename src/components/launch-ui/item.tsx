/**
 * Adapted from Launch UI (https://github.com/launch-ui/launch-ui)
 * Copyright (c) 2024 Mikolaj Dobrucki — MIT License
 */
import * as React from 'react';
import { cn } from '@/lib/utils';

function Item({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="item"
      className={cn('flex flex-col gap-2.5 p-4 text-foreground', className)}
      {...props}
    />
  );
}

function ItemTitle({ className, ...props }: React.ComponentProps<'h3'>) {
  return (
    <h3
      data-slot="item-title"
      className={cn(
        'text-sm font-semibold leading-snug tracking-tight sm:text-base',
        className
      )}
      {...props}
    />
  );
}

function ItemDescription({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="item-description"
      className={cn(
        'flex max-w-[260px] flex-col gap-2 text-sm leading-relaxed text-muted-foreground',
        className
      )}
      {...props}
    />
  );
}

function ItemIcon({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="item-icon"
      className={cn('flex shrink-0 items-center text-primary', className)}
      {...props}
    />
  );
}

export { Item, ItemDescription, ItemIcon, ItemTitle };
