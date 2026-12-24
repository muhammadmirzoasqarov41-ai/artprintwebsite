'use client';

import type { ReactNode } from 'react';
import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Building2,
  CreditCard,
  LayoutDashboard,
  Menu,
  Moon,
  Settings,
  Sun,
  Users,
  X,
  ArrowUpRight,
} from 'lucide-react';
import { AnjurLogo } from '@/components/saas/AnjurLogo';
import { DemoNoticeBanner } from '@/components/saas/DemoNoticeBanner';
import { useTheme } from '@/contexts/ThemeContext';
import { cn } from '@/lib/utils';

const PLATFORM_NAV = [
  { href: '/platform', label: 'Umumiy ko‘rinish', icon: LayoutDashboard, exact: true },
  { href: '/platform/businesses', label: 'Bizneslar', icon: Building2, exact: false },
  { href: '/platform/users', label: 'Foydalanuvchilar', icon: Users, exact: false },
  { href: '/platform/subscriptions', label: 'Obunalar va to‘lovlar', icon: CreditCard, exact: false },
  { href: '/platform/settings', label: 'Sozlamalar va audit', icon: Settings, exact: false },
] as const;

export function PlatformShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { mode, toggleMode, hasMounted } = useTheme();
  const [mobileOpen, setMobileOpen] = useState(false);

  const isActive = (href: string, exact: boolean) =>
    exact ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);

  const navContent = (onNavigate?: () => void) => (
    <div className="flex h-full flex-col">
      <div className="flex h-16 items-center justify-between border-b border-border px-5">
        <Link href="/landing" onClick={onNavigate} className="focus:outline-none">
          <AnjurLogo subtitle="Super Admin Preview" />
        </Link>
        {onNavigate ? (
          <button
            type="button"
            onClick={onNavigate}
            aria-label="Menyuni yopish"
            className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        ) : null}
      </div>

      <nav className="flex-1 space-y-1 px-3 py-4" aria-label="Platforma navigatsiyasi">
        <div className="px-2.5 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          Platforma boshqaruvi
        </div>
        {PLATFORM_NAV.map((item) => {
          const active = isActive(item.href, item.exact);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onNavigate}
              className={cn(
                'flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors',
                active
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:bg-muted hover:text-foreground'
              )}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span className="truncate">{item.label}</span>
            </Link>
          );
        })}

        <div className="my-4 border-t border-border" />
        <div className="px-2.5 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          Tezkor o‘tish
        </div>
        <Link
          href="/business"
          onClick={onNavigate}
          className="flex items-center justify-between rounded-lg px-2.5 py-2 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <span>Biznes paneli</span>
          <ArrowUpRight className="h-3.5 w-3.5" />
        </Link>
        <Link
          href="/landing"
          onClick={onNavigate}
          className="flex items-center justify-between rounded-lg px-2.5 py-2 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <span>Landing sahifa</span>
          <ArrowUpRight className="h-3.5 w-3.5" />
        </Link>
        <Link
          href="/"
          onClick={onNavigate}
          className="flex items-center justify-between rounded-lg px-2.5 py-2 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <span>ARTPRINT POS</span>
          <ArrowUpRight className="h-3.5 w-3.5" />
        </Link>
      </nav>

      <div className="border-t border-border px-4 py-3 text-xs text-muted-foreground">
        <div className="font-medium text-foreground">Demo Super Admin</div>
        <div className="mt-0.5 font-mono text-[11px]">Backend ulanmagan</div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-background text-foreground">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 border-r border-border bg-card lg:block">
        {navContent()}
      </aside>

      {mobileOpen ? (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <button
            type="button"
            aria-label="Qoplamani yopish"
            className="fixed inset-0 bg-slate-950/40 backdrop-blur-[1px]"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 h-full w-64 max-w-[82vw] border-r border-border bg-card shadow-xl">
            {navContent(() => setMobileOpen(false))}
          </aside>
        </div>
      ) : null}

      <div className="flex min-h-screen flex-col lg:pl-60">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-border bg-card/95 px-4 backdrop-blur sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Menyuni ochish"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-border bg-background text-foreground hover:bg-muted lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <div className="truncate text-sm font-semibold text-foreground">
                Platforma Super Admin
              </div>
              <div className="truncate text-xs text-muted-foreground">
                AnjurXKassa SaaS · Namuna boshqaruv paneli
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={toggleMode}
              aria-label="Mavzuni almashtirish"
              className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-border bg-background text-foreground hover:bg-muted transition-colors"
            >
              {hasMounted && mode === 'dark' ? (
                <Sun className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>
            <Link
              href="/saas-login"
              className="hidden h-9 items-center rounded-md border border-border bg-background px-3 text-xs font-medium text-foreground hover:bg-muted transition-colors sm:inline-flex whitespace-nowrap"
            >
              Kirish preview
            </Link>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 space-y-6 px-4 py-6 sm:px-6">
          <DemoNoticeBanner />
          {children}
        </main>
      </div>
    </div>
  );
}
