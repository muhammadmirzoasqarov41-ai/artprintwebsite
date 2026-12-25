/**
 * Adapted from Launch UI (https://github.com/launch-ui/launch-ui)
 * Copyright (c) 2024 Mikolaj Dobrucki — MIT License
 */
import * as React from 'react';
import { cn } from '@/lib/utils';

function Section({ className, ...props }: React.ComponentProps<'section'>) {
  return (
    <section
      data-slot="section"
      className={cn('lui-line-b px-4 py-14 sm:px-6 sm:py-20 md:py-24', className)}
      {...props}
    />
  );
}

export { Section };
