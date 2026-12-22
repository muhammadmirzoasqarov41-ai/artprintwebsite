"use client";

import * as React from 'react';
import { ArrowLeftRight, Printer } from 'lucide-react';
import { CatLoader } from '@/components/pos/CatLoader';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  PAYMENT_METHODS,
  type PaymentMethod,
  type PosTransaction,
  type TransactionType,
} from '@/types';
import { formatUzs, toIntUzs } from '@/lib/currencyUtils';
import {
  buildIsoFromTashkentInput,
  formatTimeUz,
  toTashkentDateKey,
} from '@/lib/dateUtils';
import { usePosData } from '@/contexts/PosDataContext';

const QUICK_AMOUNTS = [50_000, 100_000, 250_000, 500_000, 1_000_000];

interface TransactionFormModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialType?: TransactionType;
  editingTransaction?: PosTransaction | null;
  onSaved?: (tx: PosTransaction, printAfter: boolean) => void;
}

export function TransactionFormModal({
  open,
  onOpenChange,
  initialType = 'income',
  editingTransaction,
  onSaved,
}: TransactionFormModalProps) {
  const {
    customers,
    addTransaction,
    updateTransaction,
    canAddTransfer,
    maxExpenseLimit,
  } = usePosData();

  const [type, setType] = React.useState<TransactionType>(initialType);
  const [amountRaw, setAmountRaw] = React.useState('');
  const [dateKey, setDateKey] = React.useState(toTashkentDateKey(new Date()));
  const [timeStr, setTimeStr] = React.useState(formatTimeUz(new Date()));
  const [paymentMethod, setPaymentMethod] = React.useState<PaymentMethod>('cash');
  const [toPaymentMethod, setToPaymentMethod] = React.useState<PaymentMethod>('bank');
  const [customerId, setCustomerId] = React.useState('');
  const [description, setDescription] = React.useState('');
  const [submitting, setSubmitting] = React.useState(false);
  const [formError, setFormError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!open) return;
    setFormError(null);
    if (editingTransaction) {
      setType(editingTransaction.type);
      setAmountRaw(String(toIntUzs(editingTransaction.amount)));
      setDateKey(toTashkentDateKey(editingTransaction.date));
      setTimeStr(formatTimeUz(editingTransaction.date));
      setPaymentMethod(editingTransaction.paymentMethod);
      setToPaymentMethod(
        editingTransaction.toPaymentMethod ||
          (editingTransaction.paymentMethod === 'cash' ? 'bank' : 'cash')
      );
      setCustomerId(editingTransaction.customerId || '');
      setDescription(editingTransaction.description || '');
    } else {
      setType(initialType);
      setAmountRaw('');
      setDateKey(toTashkentDateKey(new Date()));
      setTimeStr(formatTimeUz(new Date()));
      setPaymentMethod('cash');
      setToPaymentMethod('bank');
      setCustomerId('');
      setDescription('');
    }
  }, [open, editingTransaction, initialType]);

  const handleTypeChange = (nextType: TransactionType) => {
    setType(nextType);
    setFormError(null);
    if (nextType === 'transfer' && paymentMethod === toPaymentMethod) {
      setToPaymentMethod(paymentMethod === 'cash' ? 'bank' : 'cash');
    }
  };

  const parsedAmount = toIntUzs(amountRaw);

  const handleSubmit = async (printAfter: boolean) => {
    if (parsedAmount <= 0) {
      setFormError("Iltimos, musbat butun summa kiriting (so'm).");
      return;
    }
    if (type === 'expense' && maxExpenseLimit > 0 && parsedAmount > maxExpenseLimit) {
      setFormError(`Siz uchun bir martalik chiqim limiti: ${formatUzs(maxExpenseLimit)}`);
      return;
    }
    if (type === 'transfer' && paymentMethod === toPaymentMethod) {
      setFormError("Manba va qabul qiluvchi hisob har xil bo'lishi kerak.");
      return;
    }

    const selectedCustomer = customers.find((c) => c.id === customerId);
    const isoDate =
      type === 'transfer'
        ? buildIsoFromTashkentInput(dateKey, timeStr)
        : editingTransaction
          ? editingTransaction.date
          : new Date().toISOString();

    const defaultCategory =
      type === 'income' ? 'Kirim' : type === 'expense' ? 'Chiqim' : "Ichki o'tkazma";

    const finalMethod: PaymentMethod =
      type === 'transfer' ? paymentMethod : editingTransaction ? editingTransaction.paymentMethod : 'cash';

    setFormError(null);
    setSubmitting(true);
    try {
      if (editingTransaction) {
        const ok = await updateTransaction(editingTransaction.id, {
          type,
          amount: parsedAmount,
          date: isoDate,
          category: editingTransaction.category || defaultCategory,
          paymentMethod: finalMethod,
          toPaymentMethod: type === 'transfer' ? toPaymentMethod : undefined,
          customerId: type === 'income' && selectedCustomer ? selectedCustomer.id : '',
          customerName: type === 'income' && selectedCustomer ? selectedCustomer.name : '',
          description: description.trim(),
        });
        if (ok) {
          onOpenChange(false);
          if (onSaved) {
            onSaved(
              {
                ...editingTransaction,
                type,
                amount: parsedAmount,
                date: isoDate,
                category: editingTransaction.category || defaultCategory,
                paymentMethod: finalMethod,
                toPaymentMethod: type === 'transfer' ? toPaymentMethod : undefined,
                customerId: type === 'income' ? selectedCustomer?.id : undefined,
                customerName: type === 'income' ? selectedCustomer?.name : undefined,
                description: description.trim(),
              },
              type === 'income' && printAfter
            );
          }
        }
      } else {
        const created = await addTransaction({
          type,
          amount: parsedAmount,
          date: isoDate,
          category: defaultCategory,
          paymentMethod: finalMethod,
          toPaymentMethod: type === 'transfer' ? toPaymentMethod : undefined,
          customerId: type === 'income' ? selectedCustomer?.id : undefined,
          customerName: type === 'income' ? selectedCustomer?.name : undefined,
          description: description.trim(),
        });
        if (created) {
          onOpenChange(false);
          if (onSaved) onSaved(created, type === 'income' && printAfter);
        }
      }
    } finally {
      setSubmitting(false);
    }
  };

  const title = editingTransaction
    ? 'Tranzaksiyani tahrirlash'
    : type === 'income'
      ? "Kirim qo'shish"
      : type === 'expense'
        ? "Chiqim qo'shish"
        : "Hisoblararo o'tkazma";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[500px] p-0 overflow-hidden bg-card border-border rounded-xl">
        <div className="px-6 py-4 pr-10 border-b border-border bg-card">
          <DialogHeader className="space-y-0.5 text-left">
            <DialogTitle className="text-lg font-semibold text-foreground">{title}</DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              {type === 'transfer'
                ? "Hisoblar o'rtasida pul ko'chirish foyda yoki xarajatga qo'shilmaydi."
                : "Barcha summalar butun O'zbek so'mida (UZS) hisoblanadi."}
            </DialogDescription>
          </DialogHeader>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSubmit(type === 'income' && !editingTransaction);
          }}
          className="p-6 space-y-4 max-h-[78vh] overflow-y-auto"
        >
          {/* Segmented type switcher (locked while editing to prevent role/field mismatches) */}
          <div className={`grid ${canAddTransfer ? 'grid-cols-3' : 'grid-cols-2'} gap-1 p-1 bg-muted rounded-lg`}>
            <button
              type="button"
              disabled={Boolean(editingTransaction)}
              onClick={() => handleTypeChange('income')}
              className={`py-2 text-sm font-medium rounded-md transition-colors disabled:opacity-60 disabled:cursor-not-allowed ${
                type === 'income'
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              Kirim
            </button>
            <button
              type="button"
              disabled={Boolean(editingTransaction)}
              onClick={() => handleTypeChange('expense')}
              className={`py-2 text-sm font-medium rounded-md transition-colors disabled:opacity-60 disabled:cursor-not-allowed ${
                type === 'expense'
                  ? 'bg-red-600 text-white shadow-sm'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              Chiqim
            </button>
            {canAddTransfer && (
              <button
                type="button"
                disabled={Boolean(editingTransaction)}
                onClick={() => handleTypeChange('transfer')}
                className={`py-2 text-sm font-medium rounded-md transition-colors flex items-center justify-center gap-1 disabled:opacity-60 disabled:cursor-not-allowed ${
                  type === 'transfer'
                    ? 'bg-primary text-primary-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                <ArrowLeftRight className="h-3.5 w-3.5" />
                O&apos;tkazma
              </button>
            )}
          </div>

          {/* Amount */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label htmlFor="pos-tx-amount">Summa (UZS)</Label>
              {parsedAmount > 0 && (
                <span
                  className={`text-xs font-mono font-semibold tabular-nums ${
                    type === 'income'
                      ? 'text-emerald-600'
                      : type === 'expense'
                        ? 'text-red-600'
                        : 'text-primary'
                  }`}
                >
                  {formatUzs(parsedAmount)}
                </span>
              )}
            </div>
            <Input
              id="pos-tx-amount"
              type="text"
              inputMode="numeric"
              placeholder="Masalan: 250000"
              value={amountRaw}
              onChange={(e) => setAmountRaw(e.target.value.replace(/[^\d]/g, ''))}
              className="h-11 text-lg font-mono font-semibold tabular-nums"
              autoFocus
              required
            />
            <div className="flex flex-wrap gap-1.5">
              {QUICK_AMOUNTS.map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => setAmountRaw(String(amt))}
                  className="px-2.5 py-1 text-xs font-mono rounded-md border border-border bg-muted/50 text-foreground hover:bg-muted transition-colors"
                >
                  {(amt / 1000).toLocaleString('ru-RU')} ming
                </button>
              ))}
            </div>
          </div>

          {/* Customer (for income, optional) */}
          {type === 'income' && (
            <div className="space-y-1.5">
              <Label htmlFor="pos-tx-customer">Mijoz (ixtiyoriy)</Label>
              <select
                id="pos-tx-customer"
                value={customerId}
                onChange={(e) => setCustomerId(e.target.value)}
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <option value="">Mijoz tanlanmagan</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}{c.phone ? ` (${c.phone})` : ''}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Transfer-only fields */}
          {type === 'transfer' && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="pos-tx-date">Sana</Label>
                  <Input
                    id="pos-tx-date"
                    type="date"
                    value={dateKey}
                    onChange={(e) => setDateKey(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="pos-tx-time">Vaqt (24 soat)</Label>
                  <Input
                    id="pos-tx-time"
                    type="time"
                    value={timeStr}
                    onChange={(e) => setTimeStr(e.target.value)}
                    required
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="pos-tx-method">Qaysi hisobdan</Label>
                  <select
                    id="pos-tx-method"
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {PAYMENT_METHODS.map((pm) => (
                      <option key={pm.value} value={pm.value}>
                        {pm.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="pos-tx-to-method">Qaysi hisobga</Label>
                  <select
                    id="pos-tx-to-method"
                    value={toPaymentMethod}
                    onChange={(e) => setToPaymentMethod(e.target.value as PaymentMethod)}
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {PAYMENT_METHODS.map((pm) => (
                      <option key={pm.value} value={pm.value}>
                        {pm.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </>
          )}

          {/* Optional Description */}
          <div className="space-y-1.5">
            <Label htmlFor="pos-tx-desc">Izoh (ixtiyoriy)</Label>
            <Textarea
              id="pos-tx-desc"
              placeholder={
                type === 'income'
                  ? "Masalan: 3x6m banner bosma (ixtiyoriy)..."
                  : type === 'expense'
                    ? "Masalan: CMYK siyoh to'plami (ixtiyoriy)..."
                    : "Masalan: Kassadan bank hisobiga topshirildi..."
              }
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={2}
              maxLength={600}
            />
          </div>

          {formError && (
            <p className="text-xs font-medium text-destructive">{formError}</p>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t border-border">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={submitting}
            >
              Bekor qilish
            </Button>
            {type === 'income' && !editingTransaction ? (
              <>
                <Button
                  type="button"
                  disabled={submitting}
                  onClick={() => handleSubmit(true)}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold gap-1.5"
                >
                  {submitting ? <CatLoader size="xs" /> : <Printer className="h-4 w-4" />}
                  {submitting ? 'Saqlanmoqda...' : 'Saqlash va chek'}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => handleSubmit(false)}
                  disabled={submitting}
                >
                  Saqlash
                </Button>
              </>
            ) : (
              <Button
                type="submit"
                disabled={submitting}
                className={
                  type === 'income'
                    ? 'bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5'
                    : type === 'expense'
                      ? 'bg-red-600 hover:bg-red-700 text-white gap-1.5'
                      : 'bg-primary hover:bg-primary/90 text-primary-foreground gap-1.5'
                }
              >
                {submitting && <CatLoader size="xs" />}
                {submitting ? 'Saqlanmoqda...' : 'Saqlash'}
              </Button>
            )}
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
