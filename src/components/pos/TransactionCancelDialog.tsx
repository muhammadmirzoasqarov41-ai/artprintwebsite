"use client";

import * as React from 'react';
import { AlertTriangle, Trash2 } from 'lucide-react';
import { CatLoader } from '@/components/pos/CatLoader';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  formatPaymentMethodLabel,
  TRANSACTION_TYPE_LABELS,
  type PosTransaction,
} from '@/types';
import { formatUzs } from '@/lib/currencyUtils';
import { formatDateTimeUz } from '@/lib/dateUtils';
import { usePosData } from '@/contexts/PosDataContext';

interface TransactionCancelDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  transaction: PosTransaction | null;
  onCancelled?: (tx: PosTransaction) => void;
}

/**
 * Reusable soft-delete (cancel) confirmation dialog for POS transactions.
 * Never hard-deletes financial records; reverses ledger deltas atomically
 * and records previous values + reason in auditLogs.
 */
export function TransactionCancelDialog({
  open,
  onOpenChange,
  transaction,
  onCancelled,
}: TransactionCancelDialogProps) {
  const { cancelTransaction } = usePosData();
  const [reason, setReason] = React.useState('');
  const [reasonError, setReasonError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => {
    if (open) {
      setReason('');
      setReasonError(null);
    }
  }, [open, transaction?.id]);

  if (!transaction) return null;

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = reason.trim();
    if (trimmed.length < 3) {
      setReasonError('Bekor qilish sababini kiriting (kamida 3 ta belgi).');
      return;
    }
    setReasonError(null);
    setBusy(true);
    try {
      const ok = await cancelTransaction(transaction.id, trimmed);
      if (ok) {
        onCancelled?.(transaction);
        onOpenChange(false);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !busy && onOpenChange(next)}>
      <DialogContent className="sm:max-w-[440px] bg-card border-border rounded-xl">
        <DialogHeader className="space-y-1 text-left">
          <DialogTitle className="flex items-center gap-2 text-base font-semibold text-foreground">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-red-100 text-red-600 dark:bg-red-950/60 dark:text-red-400">
              <Trash2 className="h-4 w-4" />
            </span>
            Tranzaksiyani bekor qilish
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            Moliyaviy yozuv bazadan butunlay o&apos;chirilmaydi — bekor qilingan holatga o&apos;tkazilib,
            balans va kunlik hisobotdan qaytariladi. Oldingi qiymatlar audit jurnaliga yoziladi.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleConfirm} className="space-y-4">
          <div className="rounded-lg border border-border bg-muted/40 p-3 text-xs space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-muted-foreground">{transaction.txNumber}</span>
              <span className="font-mono font-bold tabular-nums text-foreground">
                {formatUzs(transaction.amount)}
              </span>
            </div>
            <div className="text-muted-foreground">
              {TRANSACTION_TYPE_LABELS[transaction.type]} · {formatPaymentMethodLabel(transaction.paymentMethod)} ·{' '}
              {formatDateTimeUz(transaction.date)}
            </div>
            {(transaction.customerName || transaction.description) && (
              <div className="text-foreground truncate">
                {transaction.customerName || transaction.description}
              </div>
            )}
          </div>

          {transaction.category === "Qarz to'lovi" && (
            <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50/80 p-3 text-xs text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400 mt-0.5" />
              <p className="leading-relaxed">
                Bu yozuv <strong>Qarz to&apos;lovi</strong> toifasida. Uni shu yerdan bekor qilish mijozning qarz
                qoldig&apos;ini avtomatik o&apos;zgartirmasligi mumkin. Bog&apos;langan qarz yozuvini{' '}
                <strong>Mijozlar</strong> bo&apos;limidan tekshiring va kerak bo&apos;lsa o&apos;sha yerdan bekor qiling.
              </p>
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="tx-cancel-reason" className="text-xs">
              Bekor qilish sababi <span className="text-red-500">*</span>
            </Label>
            <Input
              id="tx-cancel-reason"
              value={reason}
              onChange={(e) => {
                setReason(e.target.value);
                if (reasonError) setReasonError(null);
              }}
              placeholder="Masalan: Summa noto'g'ri kiritilgan yoki takroriy yozuv"
              minLength={3}
              maxLength={300}
              required
              autoFocus
              aria-invalid={Boolean(reasonError)}
            />
            {reasonError && (
              <p className="text-xs text-red-600 dark:text-red-400" role="alert">
                {reasonError}
              </p>
            )}
          </div>

          <DialogFooter className="gap-2 pt-1">
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() => onOpenChange(false)}
            >
              Ortga
            </Button>
            <Button
              type="submit"
              disabled={busy || reason.trim().length < 3}
              className="bg-red-600 hover:bg-red-700 text-white gap-1.5"
            >
              {busy && <CatLoader size="xs" />}
              {busy ? 'Bekor qilinmoqda...' : 'Bekor qilishni tasdiqlash'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
