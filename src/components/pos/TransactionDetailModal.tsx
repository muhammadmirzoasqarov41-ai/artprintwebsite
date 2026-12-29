"use client";

import * as React from 'react';
import { Printer, Pencil, Ban } from 'lucide-react';
import { CatLoader } from '@/components/pos/CatLoader';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { formatPaymentMethodLabel, TRANSACTION_TYPE_LABELS, type PosTransaction } from '@/types';
import { formatUzs } from '@/lib/currencyUtils';
import { formatDateTimeUz } from '@/lib/dateUtils';
import { usePosData } from '@/contexts/PosDataContext';

interface TransactionDetailModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  transaction: PosTransaction | null;
  onPrint: (tx: PosTransaction) => void;
  onEdit: (tx: PosTransaction) => void;
  hidePrint?: boolean;
}

export function TransactionDetailModal({
  open,
  onOpenChange,
  transaction,
  onPrint,
  onEdit,
  hidePrint = false,
}: TransactionDetailModalProps) {
  const { canEditTransaction, canCancelTransaction, cancelTransaction } = usePosData();
  const [confirmCancel, setConfirmCancel] = React.useState(false);
  const [reason, setReason] = React.useState('');
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => {
    if (open) {
      setConfirmCancel(false);
      setReason('');
    }
  }, [open, transaction?.id]);

  if (!transaction) return null;

  const isIncome = transaction.type === 'income';
  const isExpense = transaction.type === 'expense';
  const isLegacyMissing = !transaction.paymentMethod || transaction.paymentMethod === 'bank';
  const methodDisplay =
    transaction.type === 'transfer' && transaction.toPaymentMethod
      ? `${formatPaymentMethodLabel(transaction.paymentMethod)} → ${formatPaymentMethodLabel(transaction.toPaymentMethod)}`
      : formatPaymentMethodLabel(transaction.paymentMethod);

  const handleConfirmCancel = async () => {
    setBusy(true);
    try {
      const ok = await cancelTransaction(transaction.id, reason);
      if (ok) {
        onOpenChange(false);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[480px] p-0 overflow-hidden bg-card border-border rounded-xl">
        <div className="px-6 py-4 pr-10 border-b border-border">
          <DialogHeader className="space-y-0.5 text-left">
            <DialogTitle className="text-base font-semibold text-foreground">
              Tranzaksiya tafsilotlari
            </DialogTitle>
            <div className="text-xs font-mono text-muted-foreground">
              {transaction.txNumber} · {formatDateTimeUz(transaction.date)}
            </div>
          </DialogHeader>
        </div>

        <div className="p-6 space-y-4">
          <div className="flex items-center justify-between py-3 px-4 rounded-lg bg-muted/50 border border-border">
            <div>
              <div className="text-xs text-muted-foreground">
                {TRANSACTION_TYPE_LABELS[transaction.type]} ·{' '}
                {transaction.status === 'confirmed' ? 'Tasdiqlangan' : 'Bekor qilingan'}
              </div>
              <div
                className={`text-2xl font-bold font-mono tabular-nums mt-0.5 ${
                  transaction.status === 'cancelled'
                    ? 'text-muted-foreground line-through'
                    : isIncome
                      ? 'text-emerald-600'
                      : isExpense
                        ? 'text-red-600'
                        : 'text-foreground'
                }`}
              >
                {formatUzs(transaction.amount)}
              </div>
            </div>
          </div>

          <dl className="divide-y divide-border text-sm">
            <div className="py-2.5 flex justify-between gap-4">
              <dt className="text-muted-foreground">Toifa</dt>
              <dd className="font-medium text-right">{transaction.category}</dd>
            </div>
            <div className="py-2.5 flex justify-between gap-4">
              <dt className="text-muted-foreground">To&apos;lov usuli</dt>
              <dd
                className={`font-medium text-right ${
                  isLegacyMissing ? 'text-amber-600 dark:text-amber-400' : ''
                }`}
              >
                {methodDisplay}
              </dd>
            </div>
            {transaction.customerName && (
              <div className="py-2.5 flex justify-between gap-4">
                <dt className="text-muted-foreground">Mijoz</dt>
                <dd className="font-medium text-right">{transaction.customerName}</dd>
              </div>
            )}
            <div className="py-2.5 flex justify-between gap-4">
              <dt className="text-muted-foreground">Izoh</dt>
              <dd className="text-right max-w-[260px] break-words">
                {transaction.description || '—'}
              </dd>
            </div>
            <div className="py-2.5 flex justify-between gap-4">
              <dt className="text-muted-foreground">Kiritgan xodim</dt>
              <dd className="text-right">{transaction.createdByName}</dd>
            </div>
            {transaction.updatedAt && (
              <div className="py-2.5 flex justify-between gap-4">
                <dt className="text-muted-foreground">Oxirgi tahrir</dt>
                <dd className="text-right text-xs font-mono text-muted-foreground">
                  {formatDateTimeUz(transaction.updatedAt)} ({transaction.updatedByName || 'Xodim'})
                </dd>
              </div>
            )}
            {transaction.status === 'cancelled' && (
              <div className="py-2.5 flex justify-between gap-4 text-red-600">
                <dt>Bekor qilish sababi</dt>
                <dd className="text-right">
                  <div>{transaction.cancelledReason || '—'}</div>
                  <div className="text-xs font-mono opacity-80">
                    {transaction.cancelledAt ? `${formatDateTimeUz(transaction.cancelledAt)} · ` : ''}
                    {transaction.cancelledByName || 'Xodim'}
                  </div>
                </dd>
              </div>
            )}
          </dl>

          {isLegacyMissing && transaction.status === 'confirmed' && (
            <div className="rounded-lg border border-amber-200 dark:border-amber-900 bg-amber-50/70 dark:bg-amber-950/30 px-3.5 py-2.5 text-xs text-amber-800 dark:text-amber-300">
              Ushbu eski yozuvda faol to&apos;lov turi ko&apos;rsatilmagan (Naqd pul yoki Karta). Xavfsiz tuzatish uchun{' '}
              <strong>Tahrirlash</strong> tugmasini bosing.
            </div>
          )}

          {confirmCancel && (
            <div className="p-3.5 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 space-y-2.5">
              <Label htmlFor="cancel-reason" className="text-xs font-medium text-red-700 dark:text-red-300">
                Bekor qilish sababi (audit tarixi uchun saqlanadi)
              </Label>
              <Input
                id="cancel-reason"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Masalan: Summa noto'g'ri kiritilgan"
              />
              <div className="flex justify-end gap-2">
                <Button size="sm" variant="outline" onClick={() => setConfirmCancel(false)} disabled={busy}>
                  Ortga
                </Button>
                <Button
                  size="sm"
                  onClick={handleConfirmCancel}
                  disabled={busy}
                  className="bg-red-600 hover:bg-red-700 text-white gap-1.5"
                >
                  {busy && <CatLoader size="xs" />}
                  {busy ? 'Bekor qilinmoqda...' : 'Tasdiqlash'}
                </Button>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border">
            <div className="flex items-center gap-2">
              {!hidePrint && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="gap-1.5"
                  onClick={() => {
                    onOpenChange(false);
                    onPrint(transaction);
                  }}
                >
                  <Printer className="h-3.5 w-3.5" />
                  Chek
                </Button>
              )}
              {canEditTransaction && transaction.status === 'confirmed' && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="gap-1.5"
                  onClick={() => {
                    onOpenChange(false);
                    onEdit(transaction);
                  }}
                >
                  <Pencil className="h-3.5 w-3.5" />
                  Tahrirlash
                </Button>
              )}
            </div>
            {canCancelTransaction && transaction.status === 'confirmed' && !confirmCancel && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="gap-1.5 text-red-600 border-red-200 hover:bg-red-50 hover:text-red-700 dark:border-red-900 dark:text-red-400 dark:hover:bg-red-950/40 dark:hover:text-red-300"
                onClick={() => setConfirmCancel(true)}
              >
                <Ban className="h-3.5 w-3.5" />
                Bekor qilish
              </Button>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
