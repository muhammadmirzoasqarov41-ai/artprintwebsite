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
import {
  BUSINESS_STATUS_LABELS,
  formatDateTimeUz,
  formatUzs,
} from '@/lib/frontend/format';
import { mockPlatformService } from '@/lib/frontend/mockServices';
import type {
  PlatformOverviewStats,
  PreviewAuditEvent,
  PreviewBusiness,
  PreviewPlatformGrowthPoint,
} from '@/lib/frontend/types';
import { MIN_MONTHLY_SUBSCRIPTION_UZS } from '@/lib/saas/schemas';

export default function PlatformOverviewPage() {
  const [stats, setStats] = useState<PlatformOverviewStats | null>(null);
  const [growth, setGrowth] = useState<PreviewPlatformGrowthPoint[]>([]);
  const [businesses, setBusinesses] = useState<PreviewBusiness[]>([]);
  const [audits, setAudits] = useState<PreviewAuditEvent[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const [s, g, b, a] = await Promise.all([
          mockPlatformService.getOverviewStats(),
          mockPlatformService.getGrowthSeries(),
          mockPlatformService.listBusinesses(),
          mockPlatformService.listAuditEvents(),
        ]);
        if (!active) return;
        setStats(s);
        setGrowth(g);
        setBusinesses(b);
        setAudits(a);
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, []);

  if (loading || !stats) {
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
            Platforma umumiy ko‘rinishi
          </h1>
          <p className="text-sm text-muted-foreground">
            Minimal oylik tarif: {formatUzs(MIN_MONTHLY_SUBSCRIPTION_UZS)} / oy · namuna ma‘lumotlar
          </p>
        </div>
        <Link
          href="/platform/businesses"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline whitespace-nowrap"
        >
          <span>Barcha bizneslar</span>
          <ArrowRight className="h-4 w-4" />
        </Link>
      </div>

      <MetricRow
        items={[
          {
            label: 'Jami bizneslar',
            value: String(stats.totalBusinesses),
            meta: `${stats.activeBusinesses} tasi faol`,
            mono: true,
          },
          {
            label: 'Foydalanuvchilar',
            value: String(stats.totalUsers),
            meta: 'Platforma va biznes rollari',
            mono: true,
          },
          {
            label: 'Faol obunalar',
            value: String(stats.activeSubscriptions),
            meta: `${stats.pendingSubscriptions} ta kutilmoqda / muddati o‘tgan`,
            mono: true,
            tone: 'positive',
          },
          {
            label: 'Joriy oylik obuna (namuna)',
            value: formatUzs(stats.monthlyRecurringUzs),
            meta: `Jami qo‘lda kiritilgan: ${formatUzs(stats.manualCollectedTotalUzs)}`,
            mono: true,
          },
        ]}
      />

      <div className="grid gap-6 lg:grid-cols-12">
        <section className="rounded-xl border border-border bg-card p-5 lg:col-span-7">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-foreground">
                Bizneslar va faol obunalar o‘sishi (namuna)
              </h2>
              <p className="text-xs text-muted-foreground">Oxirgi 5 oy dinamikasi</p>
            </div>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={growth} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                <XAxis
                  dataKey="month"
                  tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'hsl(var(--card))',
                    borderColor: 'hsl(var(--border))',
                    borderRadius: '0.5rem',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="bizneslar" name="Bizneslar" fill="hsl(var(--chart-3))" radius={[4, 4, 0, 0]} />
                <Bar dataKey="obunalar" name="Faol obunalar" fill="hsl(var(--chart-1))" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="rounded-xl border border-border bg-card lg:col-span-5">
          <div className="flex items-center justify-between border-b border-border px-5 py-4">
            <h2 className="text-sm font-semibold text-foreground">So‘nggi audit yozuvlari</h2>
            <Link href="/platform/settings" className="text-xs font-medium text-primary hover:underline">
              Hammasi
            </Link>
          </div>
          <div className="divide-y divide-border">
            {audits.slice(0, 4).map((event) => (
              <div key={event.id} className="space-y-1 px-5 py-3.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-foreground truncate">{event.target}</span>
                  <span className="font-mono text-[11px] text-muted-foreground whitespace-nowrap">
                    {formatDateTimeUz(event.createdAt)}
                  </span>
                </div>
                <p className="text-xs text-muted-foreground leading-relaxed">{event.summaryUz}</p>
              </div>
            ))}
          </div>
        </section>
      </div>

      <section className="overflow-hidden rounded-xl border border-border bg-card">
        <div className="flex items-center justify-between border-b border-border px-5 py-4">
          <h2 className="text-sm font-semibold text-foreground">Ro‘yxatdagi bizneslar</h2>
          <Link href="/platform/businesses" className="text-xs font-medium text-primary hover:underline">
            Boshqarish →
          </Link>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="border-b border-border bg-muted/40 text-xs font-medium text-muted-foreground">
              <tr>
                <th className="px-5 py-3">Biznes</th>
                <th className="px-5 py-3">Egasi</th>
                <th className="px-5 py-3">Shahar</th>
                <th className="px-5 py-3">Holati</th>
                <th className="px-5 py-3 text-right">Modullar</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {businesses.map((biz) => (
                <tr key={biz.id} className="hover:bg-muted/20 transition-colors">
                  <td className="px-5 py-3">
                    <div className="font-medium text-foreground">{biz.name}</div>
                    <div className="text-xs text-muted-foreground">{biz.category}</div>
                  </td>
                  <td className="px-5 py-3 text-muted-foreground">{biz.ownerName}</td>
                  <td className="px-5 py-3 text-muted-foreground">{biz.city}</td>
                  <td className="px-5 py-3">
                    <StatusText
                      label={BUSINESS_STATUS_LABELS[biz.status]}
                      tone={statusToTone(biz.status)}
                    />
                  </td>
                  <td className="px-5 py-3 text-right font-mono tabular-nums text-foreground">
                    {biz.selectedModules.length} ta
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
