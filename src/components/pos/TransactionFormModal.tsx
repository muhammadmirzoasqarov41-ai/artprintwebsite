"use client";

import * as React from 'react';
import { AlertTriangle, ArrowLeftRight, Banknote, CreditCard, Printer } from 'lucide-react';
import { CatLoader } from '@/components/pos/CatLoader';
import { CustomerPicker } from '@/components/pos/CustomerPicker';
import { QuickAddCustomerModal } from '@/components/pos/QuickAddCustomerModal';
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
  DEFAULT_EXPENSE_CATEGORIES,
  DEFAULT_INCOME_CATEGORIES,
  ENTRY_PAYMENT_METHODS,
  type Customer,
  type EntryPaymentMethod,
  type PosTransaction,
  type TransactionType,
} from '@/types';
import { formatUzs, parseStrictIntUzs, toIntUzs } from '@/lib/currencyUtils';
import { generateIdempotencyKey, isValidEntryPaymentMethod } from '@/lib/accounting';
import {
  buildIsoFromTashkentInput,
  formatTimeUz,
  isValidDateKey,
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
    business,
    customers,
    addTransaction,
    updateTransaction,
    addCustomer,
    canViewCustomers,
    canManageCustomers,
    canAddTransfer,
    maxExpenseLimit,
  } = usePosData();

  const [type, setType] = React.useState<TransactionType>(initialType);
  const [amountRaw, setAmountRaw] = React.useState('');
  const [dateKey, setDateKey] = React.useState(toTashkentDateKey(new Date()));
  const [timeStr, setTimeStr] = React.useState(formatTimeUz(new Date()));
  const [category, setCategory] = React.useState('');
  const [paymentMethod, setPaymentMethod] = React.useState<EntryPaymentMethod | ''>('');
  const [toPaymentMethod, setToPaymentMethod] = React.useState<EntryPaymentMethod | ''>('');
  const [customerId, setCustomerId] = React.useState('');
  const [customerNameText, setCustomerNameText] = React.useState('');
  const [recentlyCreatedCustomer, setRecentlyCreatedCustomer] = React.useState<Customer | null>(null);
  const [customerError, setCustomerError] = React.useState<string | null>(null);
  const [quickAddOpen, setQuickAddOpen] = React.useState(false);
  const [description, setDescription] = React.useState('');
  const [submitting, setSubmitting] = React.useState(false);
  const [formError, setFormError] = React.useState<string | null>(null);
  const idempotencyKeyRef = React.useRef<string>(generateIdempotencyKey('tx'));

  const availableCustomers = React.useMemo(() => {
    if (!recentlyCreatedCustomer) return customers;
    if (customers.some((c) => c.id === recentlyCreatedCustomer.id)) return customers;
    return [recentlyCreatedCustomer, ...customers];
  }, [customers, recentlyCreatedCustomer]);

  const isLegacyMissingMethod = Boolean(
    editingTransaction && !isValidEntryPaymentMethod(editingTransaction.paymentMethod)
  );

  React.useEffect(() => {
    if (!open) return;
    setFormError(null);
    setCustomerError(null);
    idempotencyKeyRef.current = generateIdempotencyKey('tx');
    if (editingTransaction) {
      setType(editingTransaction.type);
      setAmountRaw(String(toIntUzs(editingTransaction.amount)));
      setDateKey(toTashkentDateKey(editingTransaction.date));
      setTimeStr(formatTimeUz(editingTransaction.date));
      setCategory(editingTransaction.category || '');
      setPaymentMethod(
        isValidEntryPaymentMethod(editingTransaction.paymentMethod)
          ? editingTransaction.paymentMethod
          : ''
      );
      setToPaymentMethod(
        isValidEntryPaymentMethod(editingTransaction.toPaymentMethod)
          ? editingTransaction.toPaymentMethod
          : ''
      );
      setCustomerId(editingTransaction.customerId || '');
      setCustomerNameText(editingTransaction.customerName || '');
      setDescription(editingTransaction.description || '');
    } else {
      setType(initialType);
      setAmountRaw('');
      setDateKey(toTashkentDateKey(new Date()));
      setTimeStr(formatTimeUz(new Date()));
      setCategory('');
      // Payment method MUST NOT be preselected on creation
      setPaymentMethod('');
      setToPaymentMethod('');
      setCustomerId('');
      setCustomerNameText('');
      setDescription('');
    }
  }, [open, editingTransaction, initialType]);

  const categoryOptions = React.useMemo(() => {
    if (type === 'income') {
      return business?.incomeCategories?.length
        ? business.incomeCategories
        : [...DEFAULT_INCOME_CATEGORIES];
    }
    if (type === 'expense') {
      return business?.expenseCategories?.length
        ? business.expenseCategories
        : [...DEFAULT_EXPENSE_CATEGORIES];
    }
    return ["Ichki o'tkazma"];
  }, [type, business?.incomeCategories, business?.expenseCategories]);

  const handleTypeChange = (nextType: TransactionType) => {
    setType(nextType);
    setFormError(null);
    if (nextType === 'transfer' && paymentMethod && paymentMethod === toPaymentMethod) {
      setToPaymentMethod('');
    }
  };

  const strictAmount = parseStrictIntUzs(amountRaw, { positive: true });
  const parsedAmount = strictAmount.ok ? strictAmount.value : 0;
  const hasCustomerDirectory = availableCustomers.length > 0;
  const requireCustomer = !editingTransaction && type === 'income';

  const handleSubmit = async (printAfter: boolean) => {
    if (!strictAmount.ok) {
      setFormError(strictAmount.error);
      return;
    }
    if (!isValidEntryPaymentMethod(paymentMethod)) {
      setFormError("To'lov turini tanlang: Naqd pul yoki Karta.");
      return;
    }
    if (type === 'expense' && maxExpenseLimit > 0 && parsedAmount > maxExpenseLimit) {
      setFormError(`Siz uchun bir martalik chiqim limiti: ${formatUzs(maxExpenseLimit)}`);
      return;
    }
    if (type === 'transfer') {
      if (!isValidEntryPaymentMethod(toPaymentMethod)) {
        setFormError("Qabul qiluvchi hisobni tanlang: Naqd pul yoki Karta.");
        return;
      }
      if (paymentMethod === toPaymentMethod) {
        setFormError("Manba va qabul qiluvchi hisob har xil bo'lishi kerak.");
        return;
      }
    }

    const selectedCustomer = hasCustomerDirectory
      ? availableCustomers.find((c) => c.id === customerId)
      : undefined;

    if (requireCustomer && !selectedCustomer) {
      setCustomerError('Iltimos, mijozni tanlang');
      setFormError('Iltimos, mijozni tanlang');
      return;
    }

    const finalCustomerId =
      type === 'income'
        ? selectedCustomer?.id || (!requireCustomer ? editingTransaction?.customerId || '' : '')
        : '';
    const finalCustomerName =
      type === 'income'
        ? selectedCustomer?.name ||
          (!requireCustomer ? (canViewCustomers ? editingTransaction?.customerName || '' : customerNameText.trim()) : '')
        : '';

    if ((editingTransaction || type === 'transfer') && !isValidDateKey(dateKey)) {
      setFormError("Sana noto'g'ri formatda kiritilgan.");
      return;
    }
    const isoDate =
      editingTransaction || type === 'transfer'
        ? buildIsoFromTashkentInput(dateKey, timeStr)
        : new Date().toISOString();

    const defaultCategory =
      type === 'income' ? 'Kirim' : type === 'expense' ? 'Chiqim' : "Ichki o'tkazma";
    const finalCategory = category.trim() || editingTransaction?.category || defaultCategory;

    setFormError(null);
    setSubmitting(true);
    try {
      if (editingTransaction) {
        const ok = await updateTransaction(editingTransaction.id, {
          type,
          amount: parsedAmount,
          date: isoDate,
          category: finalCategory,
          paymentMethod,
          toPaymentMethod: type === 'transfer' && isValidEntryPaymentMethod(toPaymentMethod) ? toPaymentMethod : undefined,
          customerId: finalCustomerId,
          customerName: finalCustomerName,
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
                category: finalCategory,
                paymentMethod,
                paymentMethodMissing: undefined,
                toPaymentMethod:
                  type === 'transfer' && isValidEntryPaymentMethod(toPaymentMethod)
                    ? toPaymentMethod
                    : undefined,
                customerId: finalCustomerId || undefined,
                customerName: finalCustomerName || undefined,
                description: description.trim(),
              },
              type === 'income' && printAfter
            );
          }
        }
      } else {
        const created = await addTransaction(
          {
            type,
            amount: parsedAmount,
            date: isoDate,
            category: finalCategory,
            paymentMethod,
            toPaymentMethod:
              type === 'transfer' && isValidEntryPaymentMethod(toPaymentMethod)
                ? toPaymentMethod
                : undefined,
            customerId: finalCustomerId || undefined,
            customerName: finalCustomerName || undefined,
            description: description.trim(),
          },
          { idempotencyKey: idempotencyKeyRef.current }
        );
        if (created) {
          idempotencyKeyRef.current = generateIdempotencyKey('tx');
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
    <>
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[520px] p-0 overflow-hidden bg-card border-border rounded-xl">
        <div className="px-6 py-4 pr-10 border-b border-border bg-card">
          <DialogHeader className="space-y-0.5 text-left">
            <DialogTitle className="text-lg font-semibold text-foreground">{title}</DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              {type === 'transfer'
                ? "Hisoblar o'rtasida pul ko'chirish foyda yoki xarajatga qo'shilmaydi."
                : "Barcha summalar butun O'zbek so'mida (UZS) hisoblanadi. To'lov turi majburiy."}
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
          {isLegacyMissingMethod && (
            <div className="flex items-start gap-2 rounded-lg border border-amber-200 dark:border-amber-900 bg-amber-50/80 dark:bg-amber-950/30 p-3 text-xs text-amber-800 dark:text-amber-300">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>
                Ushbu eski yozuvda faol to&apos;lov turi ko&apos;rsatilmagan
                {editingTransaction?.paymentMethod === 'bank' ? " (eski: Bank o'tkazmasi)" : ''}.
                Saqlashdan oldin <strong>Naqd pul</strong> yoki <strong>Karta</strong>ni tanlang.
              </span>
            </div>
          )}

          {/* Segmented type switcher (locked while editing) */}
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

          {/* Mandatory Payment Method Selector (NOT preselected) */}
          {type !== 'transfer' ? (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label>
                  To&apos;lov turi <span className="text-red-500">*</span>
                </Label>
                {!paymentMethod && (
                  <span className="text-[11px] font-medium text-amber-600 dark:text-amber-400">
                    Tanlash majburiy
                  </span>
                )}
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setPaymentMethod('cash');
                    setFormError(null);
                  }}
                  aria-pressed={paymentMethod === 'cash'}
                  className={`flex items-center justify-center gap-2 h-10 rounded-lg border text-sm font-medium transition-colors ${
                    paymentMethod === 'cash'
                      ? 'border-emerald-600 bg-emerald-600 text-white shadow-sm'
                      : 'border-border bg-background text-foreground hover:bg-muted'
                  }`}
                >
                  <Banknote className="h-4 w-4" />
                  Naqd pul
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPaymentMethod('card');
                    setFormError(null);
                  }}
                  aria-pressed={paymentMethod === 'card'}
                  className={`flex items-center justify-center gap-2 h-10 rounded-lg border text-sm font-medium transition-colors ${
                    paymentMethod === 'card'
                      ? 'border-blue-600 bg-blue-600 text-white shadow-sm'
                      : 'border-border bg-background text-foreground hover:bg-muted'
                  }`}
                >
                  <CreditCard className="h-4 w-4" />
                  Karta
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="pos-tx-method">
                  Qaysi hisobdan <span className="text-red-500">*</span>
                </Label>
                <select
                  id="pos-tx-method"
                  value={paymentMethod}
                  onChange={(e) => {
                    setPaymentMethod(e.target.value as EntryPaymentMethod | '');
                    setFormError(null);
                  }}
                  required
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <option value="">Tanlang...</option>
                  {ENTRY_PAYMENT_METHODS.map((pm) => (
                    <option key={pm.value} value={pm.value}>
                      {pm.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pos-tx-to-method">
                  Qaysi hisobga <span className="text-red-500">*</span>
                </Label>
                <select
                  id="pos-tx-to-method"
                  value={toPaymentMethod}
                  onChange={(e) => {
                    setToPaymentMethod(e.target.value as EntryPaymentMethod | '');
                    setFormError(null);
                  }}
                  required
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <option value="">Tanlang...</option>
                  {ENTRY_PAYMENT_METHODS.map((pm) => (
                    <option key={pm.value} value={pm.value}>
                      {pm.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          {/* Date, Time & Category (shown for Edit and Transfer so all fields are editable) */}
          {(editingTransaction || type === 'transfer') && (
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
          )}

          {editingTransaction && type !== 'transfer' && (
            <div className="space-y-1.5">
              <Label htmlFor="pos-tx-category">Toifa</Label>
              <Input
                id="pos-tx-category"
                list="pos-tx-category-options"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="Masalan: Banner bosma"
                maxLength={80}
              />
              <datalist id="pos-tx-category-options">
                {categoryOptions.map((cat) => (
                  <option key={cat} value={cat} />
                ))}
              </datalist>
            </div>
          )}

          {/* Customer (mandatory for new income; optional/preserved when editing) */}
          {type === 'income' && (
            canViewCustomers ? (
              <CustomerPicker
                id="pos-tx-customer"
                customers={availableCustomers}
                selectedCustomerId={customerId}
                onSelect={(nextId) => {
                  setCustomerId(nextId);
                  setCustomerError(null);
                  if (formError === 'Iltimos, mijozni tanlang') {
                    setFormError(null);
                  }
                }}
                canAddCustomer={canManageCustomers}
                onAddClick={() => setQuickAddOpen(true)}
                required={requireCustomer}
                error={customerError}
              />
            ) : requireCustomer ? (
              <div className="rounded-lg border border-amber-200 dark:border-amber-900 bg-amber-50/70 dark:bg-amber-950/30 p-3 text-xs text-amber-800 dark:text-amber-300">
                Yangi kirim uchun mijoz tanlash majburiy. Mijozlar bazasidan tanlash va yangi mijoz qo&apos;shish huquqi faqat Boss va Super Admin rollariga berilgan.
              </div>
            ) : (
              <div className="space-y-1.5">
                <Label htmlFor="pos-tx-customer">Mijoz</Label>
                <Input
                  id="pos-tx-customer"
                  value={customerNameText}
                  onChange={(e) => setCustomerNameText(e.target.value)}
                  placeholder="Mijoz ismi (ixtiyoriy)"
                  maxLength={140}
                />
              </div>
            )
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
                    : "Masalan: Kassadan karta hisobiga topshirildi..."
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
                  disabled={submitting || !paymentMethod}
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
                  disabled={submitting || !paymentMethod}
                >
                  Saqlash
                </Button>
              </>
            ) : (
              <Button
                type="submit"
                disabled={submitting || !paymentMethod || (type === 'transfer' && !toPaymentMethod)}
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
    {canManageCustomers && (
      <QuickAddCustomerModal
        open={quickAddOpen}
        onOpenChange={setQuickAddOpen}
        existingCustomers={availableCustomers}
        onCreateCustomer={addCustomer}
        onCreated={(created) => {
          setRecentlyCreatedCustomer(created);
          setCustomerId(created.id);
          setCustomerError(null);
          if (formError === 'Iltimos, mijozni tanlang') {
            setFormError(null);
          }
        }}
      />
    )}
    </>
  );
}
