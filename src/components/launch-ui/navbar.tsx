/**
 * Adapted from Launch UI (https://github.com/launch-ui/launch-ui)
 * Copyright (c) 2024 Mikolaj Dobrucki — MIT License
 */
import * as React from 'react';
import { cn } from '@/lib/utils';

function Navbar({ className, ...props }: React.ComponentProps<'nav'>) {
  return (
    <nav
      data-slot="navbar"
      className={cn('flex items-center justify-between gap-8 py-4', className)}
      {...props}
    />
  );
}

function NavbarLeft({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="navbar-left"
      className={cn('flex items-center justify-start gap-6', className)}
      {...props}
    />
  );
}

function NavbarCenter({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="navbar-center"
      className={cn('flex items-center justify-center gap-6', className)}
      {...props}
    />
  );
}

function NavbarRight({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="navbar-right"
      className={cn('flex items-center justify-end gap-3', className)}
      {...props}
    />
  );
}

export { Navbar, NavbarCenter, NavbarLeft, NavbarRight };
