'use client';

import type { FormEvent } from 'react';
import { useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { StatusText, statusToTone } from '@/components/saas/StatusText';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  formatDateUz,
  formatUzs,
  PAYMENT_METHOD_LABELS,
  SUBSCRIPTION_STATUS_LABELS,
} from '@/lib/frontend/format';
import { mockPlatformService } from '@/lib/frontend/mockServices';
import type {
  PreviewBusiness,
  PreviewManualPayment,
  PreviewSubscription,
} from '@/lib/frontend/types';
import {
  MIN_MONTHLY_SUBSCRIPTION_UZS,
  type ManualPaymentMethod,
  type SubscriptionStatus,
} from '@/lib/saas/schemas';

export default function PlatformSubscriptionsPage() {
  const [subscriptions, setSubscriptions] = useState<PreviewSubscription[]>([]);
  const [payments, setPayments] = useState<PreviewManualPayment[]>([]);
  const [businesses, setBusinesses] = useState<PreviewBusiness[]>([]);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);

  const [payBusinessId, setPayBusinessId] = useState('biz_artprint');
  const [payAmount, setPayAmount] = useState(String(MIN_MONTHLY_SUBSCRIPTION_UZS));
  const [payMethod, setPayMethod] = useState<ManualPaymentMethod>('manual_bank');
  const [payRef, setPayRef] = useState('');
  const [payNotes, setPayNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    void Promise.all([
      mockPlatformService.listSubscriptions(),
      mockPlatformService.listPayments(),
      mockPlatformService.listBusinesses(),
    ]).then(([s, p, b]) => {
      setSubscriptions(s);
      setPayments(p);
      setBusinesses(b);
      if (b[0]) setPayBusinessId(b[0].id);
    });
  }, []);

  const handleStatusChange = async (sub: PreviewSubscription, next: SubscriptionStatus) => {
    const res = await mockPlatformService.updateSubscriptionStatus(sub.id, next);
    setSubscriptions((prev) => prev.map((item) => (item.id === sub.id ? res.data : item)));
    setFeedback(res.messageUz);
  };

  const handleRecordPayment = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const amountNum = Number(payAmount);
    if (!Number.isFinite(amountNum) || amountNum < MIN_MONTHLY_SUBSCRIPTION_UZS) {
      setFormError(`Minimal to‘lov miqdori: ${formatUzs(MIN_MONTHLY_SUBSCRIPTION_UZS)}.`);
      return;
    }

    setSaving(true);
    try {
      const res = await mockPlatformService.recordManualPayment({
        businessId: payBusinessId,
        amountUzs: Math.round(amountNum),
        paymentMethod: payMethod,
        reference: payRef,
        notes: payNotes,
        paidAt: new Date().toISOString(),
      });
      setPayments((prev) => [res.data, ...prev]);
      const refreshedSubs = await mockPlatformService.listSubscriptions();
      setSubscriptions(refreshedSubs);
      setFeedback(res.messageUz);
      setPayRef('');
      setPayNotes('');
      setDialogOpen(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-headline text-2xl font-bold tracking-tight text-foreground">
            Obunalar va qo‘lda to‘lovlar
          </h1>
          <p className="text-sm text-muted-foreground">
            Minimal oylik narx: {formatUzs(MIN_MONTHLY_SUBSCRIPTION_UZS)} / oy. Yakuniy tarif
            paketlari va onlayn to‘lov integratsiyasi hali belgilanmagan.
          </p>
        </div>
        <Button type="button" onClick={() => setDialogOpen(true)}>
          <Plus className="mr-1.5 h-4 w-4" />
          Qo‘lda to‘lov kiritish (namuna)
        </Button>
      </div>

      {feedback ? (
        <div
          role="status"
          className="rounded-lg border border-emerald-300/70 bg-emerald-50/70 px-3.5 py-2.5 text-xs text-emerald-950 dark:border-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-200"
        >
          {feedback}
        </div>
      ) : null}

      <section className="overflow-hidden rounded-xl border border-border bg-card">
        <div className="border-b border-border px-5 py-4">
          <h2 className="text-sm font-semibold text-foreground">Biznes obunalari</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="border-b border-border bg-muted/40 text-xs font-medium text-muted-foreground">
              <tr>
                <th className="px-5 py-3">Biznes</th>
                <th className="px-5 py-3">Oylik narx</th>
                <th className="px-5 py-3">Tugash sanasi</th>
                <th className="px-5 py-3">Holat</th>
                <th className="px-5 py-3 text-right">Boshqarish</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {subscriptions.map((sub) => (
                <tr key={sub.id} className="hover:bg-muted/20 transition-colors">
                  <td className="px-5 py-3.5">
                    <div className="font-medium text-foreground">{sub.businessName}</div>
                    <div className="text-xs text-muted-foreground">{sub.planLabel}</div>
                  </td>
                  <td className="px-5 py-3.5 font-mono tabular-nums text-foreground">
                    {formatUzs(sub.monthlyPriceUzs)}
                  </td>
                  <td className="px-5 py-3.5 font-mono text-xs text-muted-foreground whitespace-nowrap">
                    {formatDateUz(sub.currentPeriodEnd)}
                  </td>
                  <td className="px-5 py-3.5">
                    <StatusText
                      label={SUBSCRIPTION_STATUS_LABELS[sub.status]}
                      tone={statusToTone(sub.status)}
                    />
                  </td>
                  <td className="px-5 py-3.5 text-right">
                    <select
                      aria-label={`${sub.businessName} obuna holati`}
                      value={sub.status}
                      onChange={(e) =>
                        void handleStatusChange(sub, e.target.value as SubscriptionStatus)
                      }
                      className="h-8 rounded-md border border-input bg-background px-2.5 text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <option value="active">Faol</option>
                      <option value="pending_activation">Faollashtirish kutilmoqda</option>
                      <option value="past_due">Muddati o‘tgan</option>
                      <option value="suspended">To‘xtatilgan</option>
                      <option value="cancelled">Bekor qilingan</option>
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="overflow-hidden rounded-xl border border-border bg-card">
        <div className="border-b border-border px-5 py-4">
          <h2 className="text-sm font-semibold text-foreground">
            Qo‘lda kiritilgan to‘lovlar tarixi (namuna)
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[740px] text-left text-sm">
            <thead className="border-b border-border bg-muted/40 text-xs font-medium text-muted-foreground">
              <tr>
                <th className="px-5 py-3">Sana</th>
                <th className="px-5 py-3">Biznes</th>
                <th className="px-5 py-3">Usul</th>
                <th className="px-5 py-3">Raqam / Izoh</th>
                <th className="px-5 py-3 text-right">Summa</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {payments.map((pay) => (
                <tr key={pay.id} className="hover:bg-muted/20 transition-colors">
                  <td className="px-5 py-3.5 font-mono text-xs text-muted-foreground whitespace-nowrap">
                    {formatDateUz(pay.paidAt)}
                  </td>
                  <td className="px-5 py-3.5 font-medium text-foreground">{pay.businessName}</td>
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
            </tbody>
          </table>
        </div>
      </section>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Qo‘lda to‘lov kiritish (simulyatsiya)</DialogTitle>
            <DialogDescription>
              Bu amal faqat frontend preview jadvalida yangi qator qo‘shadi.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleRecordPayment} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="pay-biz">Biznes</Label>
              <select
                id="pay-biz"
                value={payBusinessId}
                onChange={(e) => setPayBusinessId(e.target.value)}
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground"
              >
                {businesses.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="pay-amount">Summa (so&apos;m)</Label>
                <Input
                  id="pay-amount"
                  type="number"
                  min={MIN_MONTHLY_SUBSCRIPTION_UZS}
                  step={1000}
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pay-method">To‘lov usuli</Label>
                <select
                  id="pay-method"
                  value={payMethod}
                  onChange={(e) => setPayMethod(e.target.value as ManualPaymentMethod)}
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground"
                >
                  <option value="manual_bank">Bank o‘tkazmasi</option>
                  <option value="manual_cash">Naqd</option>
                  <option value="manual_card">Karta (qo‘lda)</option>
                </select>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pay-ref">Kvitansiya / hujjat raqami</Label>
              <Input
                id="pay-ref"
                value={payRef}
                onChange={(e) => setPayRef(e.target.value)}
                placeholder="BNK-2026-..."
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pay-notes">Izoh</Label>
              <Textarea
                id="pay-notes"
                rows={2}
                value={payNotes}
                onChange={(e) => setPayNotes(e.target.value)}
                placeholder="Qaysi oy uchun to‘lov..."
              />
            </div>
            {formError ? (
              <p className="text-xs font-medium text-rose-700 dark:text-rose-400">{formError}</p>
            ) : null}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
                Bekor qilish
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? 'Saqlanmoqda...' : 'Kiritish (namuna)'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
