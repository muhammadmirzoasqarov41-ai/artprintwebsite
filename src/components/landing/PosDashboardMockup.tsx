'use client';

import { useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  BarChart3,
  LayoutDashboard,
  ListOrdered,
  Printer,
  Settings,
  Users,
} from 'lucide-react';
import { AnjurLogo } from '@/components/saas/AnjurLogo';
import { cn } from '@/lib/utils';

type DemoPeriod = 'bugun' | 'hafta' | 'oy';

interface PeriodDataset {
  label: string;
  income: string;
  expense: string;
  profit: string;
  balance: string;
  cashSplit: string;
  bars: ReadonlyArray<{ day: string; incomePct: number; expensePct: number }>;
}

const DEMO_DATASETS: Record<DemoPeriod, PeriodDataset> = {
  bugun: {
    label: 'Bugungi demo ko‘rsatkich',
    income: '2 490 000',
    expense: '920 000',
    profit: '1 570 000',
    balance: '47 250 000',
    cashSplit: 'Naqd 14,8 mln · Bank 32,4 mln',
    bars: [
      { day: '09:00', incomePct: 34, expensePct: 16 },
      { day: '11:00', incomePct: 68, expensePct: 24 },
      { day: '13:00', incomePct: 48, expensePct: 12 },
      { day: '15:00', incomePct: 84, expensePct: 38 },
      { day: '17:00', incomePct: 58, expensePct: 20 },
      { day: '19:00', incomePct: 40, expensePct: 10 },
    ],
  },
  hafta: {
    label: 'Haftalik demo ko‘rsatkich',
    income: '18 420 000',
    expense: '7 150 000',
    profit: '11 270 000',
    balance: '47 250 000',
    cashSplit: 'Naqd 14,8 mln · Bank 32,4 mln',
    bars: [
      { day: 'Dush', incomePct: 54, expensePct: 22 },
      { day: 'Sesh', incomePct: 72, expensePct: 31 },
      { day: 'Chor', incomePct: 46, expensePct: 18 },
      { day: 'Pay', incomePct: 88, expensePct: 36 },
      { day: 'Juma', incomePct: 78, expensePct: 28 },
      { day: 'Shan', incomePct: 62, expensePct: 24 },
      { day: 'Yak', incomePct: 30, expensePct: 12 },
    ],
  },
  oy: {
    label: 'Oylik demo ko‘rsatkich',
    income: '74 850 000',
    expense: '29 640 000',
    profit: '45 210 000',
    balance: '47 250 000',
    cashSplit: 'Naqd 14,8 mln · Bank 32,4 mln',
    bars: [
      { day: '1-haf', incomePct: 60, expensePct: 25 },
      { day: '2-haf', incomePct: 74, expensePct: 30 },
      { day: '3-haf', incomePct: 92, expensePct: 39 },
      { day: '4-haf', incomePct: 80, expensePct: 28 },
    ],
  },
};

const DEMO_ROWS = [
  {
    receipt: 'AK-1042',
    title: 'Banner chop etish — Orzu Market',
    type: 'Kirim' as const,
    method: 'Karta',
    amount: '+1 850 000',
  },
  {
    receipt: 'AK-1041',
    title: 'Vizitka va buklet buyurtmasi',
    type: 'Kirim' as const,
    method: 'Naqd',
    amount: '+640 000',
  },
  {
    receipt: 'AK-1040',
    title: 'Qog‘oz va bo‘yoq xaridi',
    type: 'Chiqim' as const,
    method: 'Bank',
    amount: '−920 000',
  },
];

const SIDEBAR_ITEMS = [
  { label: 'Boshqaruv paneli', icon: LayoutDashboard, active: true },
  { label: 'Kirim', icon: ArrowDownLeft, active: false },
  { label: 'Chiqim', icon: ArrowUpRight, active: false },
  { label: 'Tranzaksiyalar', icon: ListOrdered, active: false },
  { label: 'Mijozlar', icon: Users, active: false },
  { label: 'Hisobotlar', icon: BarChart3, active: false },
  { label: 'Sozlamalar', icon: Settings, active: false },
] as const;

export function PosDashboardMockup() {
  const [period, setPeriod] = useState<DemoPeriod>('hafta');
  const current = DEMO_DATASETS[period];

  return (
    <div
      className="w-full bg-card text-left text-foreground"
      aria-label="AnjurXKassa POS boshqaruv paneli demo ko‘rinishi"
    >
      {/* Top window chrome */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-muted/40 px-4 py-2.5 sm:px-5">
        <div className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-full bg-slate-300 dark:bg-slate-600" aria-hidden="true" />
          <span className="h-2.5 w-2.5 rounded-full bg-slate-300 dark:bg-slate-600" aria-hidden="true" />
          <span className="h-2.5 w-2.5 rounded-full bg-slate-300 dark:bg-slate-600" aria-hidden="true" />
          <span className="ml-2 font-mono text-[11px] text-muted-foreground">
            anjurxkassa.uz · demo ko‘rinish
          </span>
        </div>

        <div className="flex items-center gap-1 rounded-md border border-border bg-background p-0.5" role="tablist" aria-label="Demo davr tanlovi">
          {(
            [
              { id: 'bugun', label: 'Bugun' },
              { id: 'hafta', label: 'Hafta' },
              { id: 'oy', label: 'Oy' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={period === tab.id}
              onClick={() => setPeriod(tab.id)}
              className={cn(
                'rounded px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap',
                period === tab.id
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12">
        {/* Mini sidebar (desktop/tablet) */}
        <aside className="hidden border-r border-border bg-muted/20 p-4 md:col-span-3 md:flex md:flex-col md:justify-between">
          <div className="space-y-4">
            <AnjurLogo />
            <div className="space-y-1">
              {SIDEBAR_ITEMS.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.label}
                    className={cn(
                      'flex items-center gap-2 rounded-md px-2.5 py-1.5 text-xs font-medium',
                      item.active
                        ? 'bg-primary text-primary-foreground'
                        : 'text-muted-foreground'
                    )}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate">{item.label}</span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="mt-6 border-t border-border pt-3 text-[11px] text-muted-foreground">
            <div className="font-medium text-foreground">ARTPRINT (namuna)</div>
            <div>Demo ma‘lumotlar</div>
          </div>
        </aside>

        {/* Main dashboard content */}
        <div className="space-y-4 p-4 sm:p-5 md:col-span-9">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-sm font-semibold text-foreground">
                Kassa va moliyaviy holat
              </div>
              <div className="text-[11px] text-muted-foreground">
                {current.label} · barcha raqamlar namuna sifatida berilgan
              </div>
            </div>
            <div className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground">
              <Printer className="h-3.5 w-3.5" aria-hidden="true" />
              <span>80mm chek tayyor</span>
            </div>
          </div>

          {/* 4 KPI Strip */}
          <div className="grid grid-cols-2 divide-y divide-border overflow-hidden rounded-lg border border-border bg-background sm:grid-cols-4 sm:divide-x sm:divide-y-0">
            <div className="p-3">
              <div className="text-[11px] text-muted-foreground">Kirim</div>
              <div className="mt-1 font-mono text-sm font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                {current.income}
              </div>
              <div className="text-[10px] text-muted-foreground">so‘m</div>
            </div>
            <div className="border-l border-border p-3 sm:border-l-0">
              <div className="text-[11px] text-muted-foreground">Chiqim</div>
              <div className="mt-1 font-mono text-sm font-bold tabular-nums text-rose-700 dark:text-rose-400">
                {current.expense}
              </div>
              <div className="text-[10px] text-muted-foreground">so‘m</div>
            </div>
            <div className="p-3">
              <div className="text-[11px] text-muted-foreground">Sof foyda</div>
              <div className="mt-1 font-mono text-sm font-bold tabular-nums text-foreground">
                {current.profit}
              </div>
              <div className="text-[10px] text-muted-foreground">so‘m</div>
            </div>
            <div className="border-l border-border p-3 sm:border-l-0">
              <div className="text-[11px] text-muted-foreground">Kassa balansi</div>
              <div className="mt-1 font-mono text-sm font-bold tabular-nums text-foreground">
                {current.balance}
              </div>
              <div className="truncate text-[10px] text-muted-foreground">{current.cashSplit}</div>
            </div>
          </div>

          {/* Chart + Recent rows */}
          <div className="grid gap-4 lg:grid-cols-12">
            <div className="rounded-lg border border-border bg-background p-3.5 lg:col-span-5">
              <div className="mb-3 flex items-center justify-between text-[11px]">
                <span className="font-semibold text-foreground">Kirim / Chiqim</span>
                <span className="text-muted-foreground">demo grafik</span>
              </div>
              <div className="flex h-28 items-end justify-between gap-2 pt-2">
                {current.bars.map((bar) => (
                  <div key={bar.day} className="flex flex-1 flex-col items-center gap-1.5">
                    <div className="flex h-20 w-full items-end justify-center gap-0.5">
                      <div
                        className="w-2 rounded-t-sm bg-emerald-600/90 transition-all duration-300 dark:bg-emerald-500"
                        style={{ height: `${bar.incomePct}%` }}
                      />
                      <div
                        className="w-2 rounded-t-sm bg-rose-500/75 transition-all duration-300 dark:bg-rose-400/80"
                        style={{ height: `${bar.expensePct}%` }}
                      />
                    </div>
                    <span className="font-mono text-[10px] text-muted-foreground">
                      {bar.day}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="overflow-hidden rounded-lg border border-border bg-background lg:col-span-7">
              <div className="flex items-center justify-between border-b border-border px-3.5 py-2.5 text-[11px]">
                <span className="font-semibold text-foreground">So‘nggi operatsiyalar</span>
                <span className="text-muted-foreground">demo jadval</span>
              </div>
              <div className="divide-y divide-border">
                {DEMO_ROWS.map((row) => (
                  <div
                    key={row.receipt}
                    className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="truncate font-medium text-foreground">{row.title}</div>
                      <div className="font-mono text-[10px] text-muted-foreground">
                        {row.receipt} · {row.type} · {row.method}
                      </div>
                    </div>
                    <div
                      className={cn(
                        'shrink-0 font-mono text-xs font-semibold tabular-nums whitespace-nowrap',
                        row.type === 'Kirim'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-rose-700 dark:text-rose-400'
                      )}
                    >
                      {row.amount}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
