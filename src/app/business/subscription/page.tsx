'use client';

import { useEffect, useState } from 'react';
import { StatusText, statusToTone } from '@/components/saas/StatusText';
import {
  formatDateUz,
  formatUzs,
  PAYMENT_METHOD_LABELS,
  SUBSCRIPTION_STATUS_LABELS,
} from '@/lib/frontend/format';
import { mockBusinessService } from '@/lib/frontend/mockServices';
import type { PreviewManualPayment, PreviewSubscription } from '@/lib/frontend/types';
import { MIN_MONTHLY_SUBSCRIPTION_UZS } from '@/lib/saas/schemas';

export default function BusinessSubscriptionPage() {
  const [sub, setSub] = useState<PreviewSubscription | null>(null);
  const [payments, setPayments] = useState<PreviewManualPayment[]>([]);

  useEffect(() => {
    void Promise.all([
      mockBusinessService.getSubscription(),
      mockBusinessService.listPayments(),
    ]).then(([s, p]) => {
      setSub(s);
      setPayments(p);
    });
  }, []);

  if (!sub) {
    return <div className="h-64 animate-pulse rounded-xl bg-muted" />;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-headline text-2xl font-bold tracking-tight text-foreground">
          Obuna va to‘lovlar tarixi
        </h1>
        <p className="text-sm text-muted-foreground">
          Minimal oylik narx: {formatUzs(MIN_MONTHLY_SUBSCRIPTION_UZS)} / oy. Yakuniy tarif
          rejalari va avtomatik to‘lov tizimlari hali ulanmagan.
        </p>
      </div>

      <section className="rounded-xl border border-border bg-card p-6">
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-1">
            <div className="text-xs text-muted-foreground">Joriy holat</div>
            <StatusText
              label={SUBSCRIPTION_STATUS_LABELS[sub.status]}
              tone={statusToTone(sub.status)}
            />
          </div>
          <div className="space-y-1">
            <div className="text-xs text-muted-foreground">Oylik obuna (minimal)</div>
            <div className="font-mono text-lg font-bold tabular-nums text-foreground">
              {formatUzs(sub.monthlyPriceUzs)}
            </div>
          </div>
          <div className="space-y-1">
            <div className="text-xs text-muted-foreground">Davr boshlanishi</div>
            <div className="font-mono text-sm font-medium text-foreground">
              {formatDateUz(sub.currentPeriodStart)}
            </div>
          </div>
          <div className="space-y-1">
            <div className="text-xs text-muted-foreground">Amal qilish muddati</div>
            <div className="font-mono text-sm font-medium text-foreground">
              {formatDateUz(sub.currentPeriodEnd)}
            </div>
          </div>
        </div>
        <p className="mt-5 border-t border-border pt-4 text-xs leading-relaxed text-muted-foreground">
          Eslatma: Hozirgi bosqichda obuna to‘lovlari faqat administrator tomonidan qo‘lda qayd
          etiladi. Onlayn to‘lov shlyuzi (karta/Click/Payme va hokazo), sinov muddati yoki
          imtiyozli davr shartlari keyingi bosqichda tasdiqlanadi.
        </p>
      </section>

      <section className="overflow-hidden rounded-xl border border-border bg-card">
        <div className="border-b border-border px-5 py-4">
          <h2 className="text-sm font-semibold text-foreground">To‘lovlar tarixi (namuna)</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="border-b border-border bg-muted/40 text-xs font-medium text-muted-foreground">
              <tr>
                <th className="px-5 py-3">Sana</th>
                <th className="px-5 py-3">Usul</th>
                <th className="px-5 py-3">Hujjat / Izoh</th>
                <th className="px-5 py-3 text-right">Summa</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {payments.map((pay) => (
                <tr key={pay.id} className="hover:bg-muted/20 transition-colors">
                  <td className="px-5 py-3.5 font-mono text-xs text-muted-foreground whitespace-nowrap">
                    {formatDateUz(pay.paidAt)}
                  </td>
                  <td className="px-5 py-3.5 text-muted-foreground">
                    {PAYMENT_METHOD_LABELS[pay.paymentMethod]}
                  </td>
                  <td className="px-5 py-3.5">
                    <div className="font-mono text-xs text-foreground">{pay.reference}</div>
                    <div className="text-xs text-muted-foreground">{pay.notes}</div>
                  </td>
                  <td className="px-5 py-3.5 text-right font-mono font-semibold tabular-nums text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                    {formatUzs(pay.amountUzs)}
                  </td>
                </tr>
              ))}
              {payments.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-5 py-10 text-center text-sm text-muted-foreground">
                    To‘lovlar tarixi hozircha bo‘sh.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
