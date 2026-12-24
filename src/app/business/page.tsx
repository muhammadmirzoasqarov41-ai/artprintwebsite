'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { MetricRow } from '@/components/saas/MetricRow';
import { StatusText, statusToTone } from '@/components/saas/StatusText';
import { useBusinessPreview } from '@/contexts/BusinessPreviewContext';
import {
  formatDateTimeUz,
  formatDateUz,
  formatUzs,
  formatUzsCompact,
  SUBSCRIPTION_STATUS_LABELS,
} from '@/lib/frontend/format';
import { mockBusinessService } from '@/lib/frontend/mockServices';
import type {
  BusinessOverviewStats,
  PreviewBusinessTransaction,
  PreviewCashflowPoint,
  PreviewSubscription,
} from '@/lib/frontend/types';
import { SAAS_MODULE_REGISTRY } from '@/lib/saas/modules';

const TX_TYPE_LABELS: Record<PreviewBusinessTransaction['type'], string> = {
  income: 'Kirim',
  expense: 'Chiqim',
  transfer: 'O‘tkazma',
};

export default function BusinessOverviewPage() {
  const { business } = useBusinessPreview();
  const [stats, setStats] = useState<BusinessOverviewStats | null>(null);
  const [series, setSeries] = useState<PreviewCashflowPoint[]>([]);
  const [txs, setTxs] = useState<PreviewBusinessTransaction[]>([]);
  const [sub, setSub] = useState<PreviewSubscription | null>(null);

  useEffect(() => {
    let active = true;
    void Promise.all([
      mockBusinessService.getOverviewStats(),
      mockBusinessService.getCashflowSeries(),
      mockBusinessService.listRecentTransactions(),
      mockBusinessService.getSubscription(),
    ]).then(([s, c, t, su]) => {
      if (!active) return;
      setStats(s);
      setSeries(c);
      setTxs(t);
      setSub(su);
    });
    return () => {
      active = false;
    };
  }, [business?.selectedModules.length]);

  if (!business || !stats) {
    return (
      <div className="space-y-6">
        <div className="h-8 w-56 animate-pulse rounded-md bg-muted" />
        <div className="h-24 animate-pulse rounded-xl bg-muted" />
        <div className="h-72 animate-pulse rounded-xl bg-muted" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-headline text-2xl font-bold tracking-tight text-foreground">
            {business.name} — boshqaruv paneli
          </h1>
          <p className="text-sm text-muted-foreground">
            {business.city} · {business.category} · Biznes egasi preview
          </p>
        </div>
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline whitespace-nowrap"
        >
          <span>Mavjud ARTPRINT POS ni ochish</span>
          <ArrowRight className="h-4 w-4" />
        </Link>
      </div>

      <MetricRow
        items={[
          {
            label: 'Bugungi kirim (namuna)',
            value: formatUzs(stats.todayIncomeUzs),
            meta: '24 dekabr ko‘rsatkichi',
            mono: true,
            tone: 'positive',
          },
          {
            label: 'Bugungi chiqim (namuna)',
            value: formatUzs(stats.todayExpenseUzs),
            meta: 'Xarajatlar jami',
            mono: true,
            tone: 'negative',
          },
          {
            label: 'Naqd kassa qoldig‘i',
            value: formatUzs(stats.cashBalanceUzs),
            meta: `Bank: ${formatUzsCompact(stats.bankBalanceUzs)} so'm`,
            mono: true,
          },
          {
            label: 'Faol jamoa va modullar',
            value: `${stats.activeMemberCount} / ${business.selectedModules.length}`,
            meta: 'Faol xodim / yoqilgan modul',
            mono: true,
          },
        ]}
      />

      <div className="grid gap-6 lg:grid-cols-12">
        <section className="rounded-xl border border-border bg-card p-5 lg:col-span-8">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-foreground">
                7 kunlik kirim va chiqim (namuna)
              </h2>
              <p className="text-xs text-muted-foreground">O‘zbek so‘mida (UZS)</p>
            </div>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={series} margin={{ top: 8, right: 8, left: 4, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                <XAxis
                  dataKey="day"
                  tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tickFormatter={(v: number) => `${Math.round(v / 1_000_000)}m`}
                  tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  formatter={(value: number) => formatUzs(value)}
                  contentStyle={{
                    backgroundColor: 'hsl(var(--card))',
                    borderColor: 'hsl(var(--border))',
                    borderRadius: '0.5rem',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="kirim" name="Kirim" fill="hsl(var(--chart-1))" radius={[4, 4, 0, 0]} />
                <Bar dataKey="chiqim" name="Chiqim" fill="hsl(var(--chart-2))" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="flex flex-col justify-between gap-5 rounded-xl border border-border bg-card p-5 lg:col-span-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-foreground">Faol modullar</h2>
              <Link href="/business/modules" className="text-xs font-medium text-primary hover:underline">
                Sozlash
              </Link>
            </div>
            <ul className="divide-y divide-border text-xs">
              {business.selectedModules.slice(0, 6).map((key) => (
                <li key={key} className="flex items-center justify-between py-2">
                  <span className="text-foreground">{SAAS_MODULE_REGISTRY[key].labelUz}</span>
                  <span className="text-muted-foreground">
                    {SAAS_MODULE_REGISTRY[key].core ? 'Asosiy' : 'Yoqilgan'}
                  </span>
                </li>
              ))}
            </ul>
            {business.selectedModules.length > 6 ? (
              <p className="text-xs text-muted-foreground">
                Yana {business.selectedModules.length - 6} ta modul faol.
              </p>
            ) : null}
          </div>

          {sub ? (
            <div className="space-y-1.5 border-t border-border pt-4 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Obuna holati</span>
                <StatusText
                  label={SUBSCRIPTION_STATUS_LABELS[sub.status]}
                  tone={statusToTone(sub.status)}
                />
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Keyingi sana</span>
                <span className="font-mono text-foreground">{formatDateUz(sub.currentPeriodEnd)}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Oylik narx (min)</span>
                <span className="font-mono font-semibold text-foreground">
                  {formatUzs(sub.monthlyPriceUzs)}
                </span>
              </div>
              <Link
                href="/business/subscription"
                className="inline-block pt-1 font-medium text-primary hover:underline"
              >
                To‘lovlar tarixini ko‘rish →
              </Link>
            </div>
          ) : null}
        </section>
      </div>

      <section className="overflow-hidden rounded-xl border border-border bg-card">
        <div className="flex items-center justify-between border-b border-border px-5 py-4">
          <h2 className="text-sm font-semibold text-foreground">So‘nggi tranzaksiyalar (namuna)</h2>
          <Link href="/tranzaksiyalar" className="text-xs font-medium text-primary hover:underline">
            Haqiqiy POS tarixi →
          </Link>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead className="border-b border-border bg-muted/40 text-xs font-medium text-muted-foreground">
              <tr>
                <th className="px-5 py-3">Chek / Sana</th>
                <th className="px-5 py-3">Toifa / Mijoz</th>
                <th className="px-5 py-3">Turi / Usul</th>
                <th className="px-5 py-3">Xodim</th>
                <th className="px-5 py-3 text-right">Summa</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {txs.map((tx) => (
                <tr key={tx.id} className="hover:bg-muted/20 transition-colors">
                  <td className="px-5 py-3">
                    <div className="font-mono text-xs font-medium text-foreground">{tx.receiptNo}</div>
                    <div className="font-mono text-[11px] text-muted-foreground">
                      {formatDateTimeUz(tx.createdAt)}
                    </div>
                  </td>
                  <td className="px-5 py-3">
                    <div className="text-foreground">{tx.category}</div>
                    <div className="text-xs text-muted-foreground">{tx.counterparty}</div>
                  </td>
                  <td className="px-5 py-3 text-xs text-muted-foreground whitespace-nowrap">
                    {TX_TYPE_LABELS[tx.type]} · {tx.method}
                  </td>
                  <td className="px-5 py-3 text-xs text-muted-foreground whitespace-nowrap">
                    {tx.recordedBy}
                  </td>
                  <td
                    className={`px-5 py-3 text-right font-mono font-semibold tabular-nums whitespace-nowrap ${
                      tx.type === 'income'
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : tx.type === 'expense'
                        ? 'text-rose-700 dark:text-rose-400'
                        : 'text-foreground'
                    }`}
                  >
                    {tx.type === 'expense' ? '−' : tx.type === 'income' ? '+' : ''}
                    {formatUzs(tx.amountUzs)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
