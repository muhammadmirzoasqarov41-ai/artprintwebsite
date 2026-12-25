/**
 * Adapted from Launch UI (https://github.com/launch-ui/launch-ui)
 * Copyright (c) 2024 Mikolaj Dobrucki — MIT License
 */
import * as React from 'react';
import { cn } from '@/lib/utils';

function LayoutLines({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      aria-hidden="true"
      className={cn('pointer-events-none fixed inset-0 top-0 z-0 hidden xl:block', className)}
      {...props}
    >
      <div className="lui-container lui-line-y lui-line-dashed mx-auto flex h-full flex-col opacity-55" />
    </div>
  );
}

export { LayoutLines };
