"use client";

import * as React from 'react';
import { Banknote, CreditCard, Eye, Pencil, Plus, Printer, Trash2 } from 'lucide-react';
import { CatLoader } from '@/components/pos/CatLoader';
import { AppShell } from '@/components/pos/AppShell';
import { ReceiptPrintModal } from '@/components/pos/ReceiptPrintModal';
import { TransactionCancelDialog } from '@/components/pos/TransactionCancelDialog';
import { TransactionDetailModal } from '@/components/pos/TransactionDetailModal';
import { TransactionFormModal } from '@/components/pos/TransactionFormModal';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  formatPaymentMethodLabel,
  type EntryPaymentMethod,
  type PosTransaction,
} from '@/types';
import { formatUzs, parseStrictIntUzs } from '@/lib/currencyUtils';
import { generateIdempotencyKey, isValidEntryPaymentMethod } from '@/lib/accounting';
import { formatDateTimeUz } from '@/lib/dateUtils';
import { usePosData } from '@/contexts/PosDataContext';

const QUICK_AMOUNTS = [50_000, 100_000, 200_000, 500_000, 1_000_000, 2_000_000];

export function QuickEntryView({ mode }: { mode: 'income' | 'expense' }) {
  const {
    transactions,
    customers,
    addTransaction,
    addCustomer,
    canAddIncome,
    canAddExpense,
    canManageCustomers,
    canEditTransaction,
    canCancelTransaction,
    maxExpenseLimit,
    summary,
  } = usePosData();

  const isIncome = mode === 'income';
  const allowed = isIncome ? canAddIncome : canAddExpense;

  const [amountRaw, setAmountRaw] = React.useState('');
  const [paymentMethod, setPaymentMethod] = React.useState<EntryPaymentMethod | ''>('');
  const [customerId, setCustomerId] = React.useState('');
  const [description, setDescription] = React.useState('');
  const [submitting, setSubmitting] = React.useState(false);
  const [formError, setFormError] = React.useState<string | null>(null);
  const idempotencyKeyRef = React.useRef<string>(generateIdempotencyKey('tx'));

  // Quick customer add
  const [showNewCustomer, setShowNewCustomer] = React.useState(false);
  const [newCustomerName, setNewCustomerName] = React.useState('');
  const [newCustomerPhone, setNewCustomerPhone] = React.useState('');

  // Modals
  const [receiptTx, setReceiptTx] = React.useState<PosTransaction | null>(null);
  const [detailTx, setDetailTx] = React.useState<PosTransaction | null>(null);
  const [editTx, setEditTx] = React.useState<PosTransaction | null>(null);
  const [cancelTx, setCancelTx] = React.useState<PosTransaction | null>(null);

  const recentList = React.useMemo(
    () => transactions.filter((t) => t.type === mode).slice(0, 12),
    [transactions, mode]
  );

  const strictAmount = parseStrictIntUzs(amountRaw, { positive: true });
  const parsedAmount = strictAmount.ok ? strictAmount.value : 0;

  const handleSave = async (printAfter: boolean) => {
    if (!allowed) return;
    if (!strictAmount.ok) {
      setFormError(strictAmount.error);
      return;
    }
    if (!isValidEntryPaymentMethod(paymentMethod)) {
      setFormError("To'lov turini tanlang: Naqd pul yoki Karta.");
      return;
    }
    if (!isIncome && maxExpenseLimit > 0 && parsedAmount > maxExpenseLimit) {
      setFormError(`Bir martalik chiqim limiti: ${formatUzs(maxExpenseLimit)}.`);
      return;
    }

    const selectedCustomer = customers.find((c) => c.id === customerId);

    setFormError(null);
    setSubmitting(true);
    try {
      const created = await addTransaction(
        {
          type: mode,
          amount: parsedAmount,
          date: new Date().toISOString(),
          category: isIncome ? 'Kirim' : 'Chiqim',
          paymentMethod,
          customerId: isIncome && selectedCustomer ? selectedCustomer.id : undefined,
          customerName: isIncome && selectedCustomer ? selectedCustomer.name : undefined,
          description: description.trim(),
        },
        { idempotencyKey: idempotencyKeyRef.current }
      );
      if (created) {
        idempotencyKeyRef.current = generateIdempotencyKey('tx');
        setAmountRaw('');
        setPaymentMethod('');
        setDescription('');
        setCustomerId('');
        if (isIncome && printAfter) setReceiptTx(created);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuickAddCustomer = async () => {
    if (!newCustomerName.trim()) return;
    const created = await addCustomer({
      name: newCustomerName,
      phone: newCustomerPhone,
    });
    if (created) {
      setCustomerId(created.id);
      setNewCustomerName('');
      setNewCustomerPhone('');
      setShowNewCustomer(false);
    }
  };

  return (
    <AppShell title={isIncome ? "Kirim qo'shish" : "Chiqim qo'shish"}>
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Simplified Form Card */}
        <section className="xl:col-span-5 bg-card border border-border rounded-xl shadow-sm p-5 sm:p-6 space-y-5">
          <div className="flex items-start justify-between gap-3 border-b border-border pb-4">
            <div>
              <h2 className="text-base font-bold text-foreground">
                {isIncome ? 'Yangi kirim yozuvi' : 'Yangi chiqim yozuvi'}
              </h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                {isIncome
                  ? "Summa va to'lov turini tanlang, kerak bo'lsa chek chop eting."
                  : "Xarajat summasi va to'lov turini (Naqd/Karta) tanlang."}
              </p>
            </div>
            <div className="text-right shrink-0">
              <div className="text-[11px] text-muted-foreground">Joriy balans</div>
              <div className="text-sm font-mono font-bold tabular-nums text-foreground">
                {formatUzs(summary.totalBalance)}
              </div>
            </div>
          </div>

          {!allowed ? (
            <div className="p-4 rounded-lg bg-muted text-sm text-muted-foreground">
              Sizning rolingizga yangi {isIncome ? 'kirim' : 'chiqim'} kiritish huquqi berilmagan.
            </div>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSave(isIncome);
              }}
              className="space-y-4"
            >
              {/* Amount */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label htmlFor="qe-amount">Summa (UZS)</Label>
                  {parsedAmount > 0 && (
                    <span
                      className={`text-xs font-mono font-semibold tabular-nums ${
                        isIncome ? 'text-emerald-600' : 'text-red-600'
                      }`}
                    >
                      {formatUzs(parsedAmount)}
                    </span>
                  )}
                </div>
                <Input
                  id="qe-amount"
                  type="text"
                  inputMode="numeric"
                  placeholder="0"
                  value={amountRaw}
                  onChange={(e) => setAmountRaw(e.target.value.replace(/[^\d]/g, ''))}
                  className="h-12 text-xl font-mono font-bold tabular-nums"
                  autoFocus
                  required
                />
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_AMOUNTS.map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => setAmountRaw(String(amt))}
                      className="px-2.5 py-1 text-xs font-mono rounded-md border border-border bg-muted/50 hover:bg-muted text-foreground transition-colors"
                    >
                      {amt >= 1_000_000 ? `${amt / 1_000_000} mln` : `${amt / 1_000} ming`}
                    </button>
                  ))}
                </div>
                {!isIncome && maxExpenseLimit > 0 && (
                  <p className="text-[11px] text-amber-600 dark:text-amber-400 font-medium">
                    Bir martalik chiqim limiti: {formatUzs(maxExpenseLimit)} gacha.
                  </p>
                )}
              </div>

              {/* Mandatory Payment Method Selector */}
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
                    className={`flex items-center justify-center gap-2 h-11 rounded-lg border text-sm font-medium transition-colors ${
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
                    className={`flex items-center justify-center gap-2 h-11 rounded-lg border text-sm font-medium transition-colors ${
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

              {/* Customer (Income only, optional) */}
              {isIncome && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="qe-customer">Mijoz (ixtiyoriy)</Label>
                    {canManageCustomers && (
                      <button
                        type="button"
                        onClick={() => setShowNewCustomer((v) => !v)}
                        className="text-xs font-medium text-primary hover:underline flex items-center gap-1"
                      >
                        <Plus className="h-3 w-3" />
                        Yangi mijoz
                      </button>
                    )}
                  </div>
                  {showNewCustomer ? (
                    <div className="p-3 rounded-lg bg-muted/50 border border-border space-y-2">
                      <Input
                        placeholder="Ism yoki kompaniya nomi"
                        value={newCustomerName}
                        onChange={(e) => setNewCustomerName(e.target.value)}
                      />
                      <Input
                        placeholder="Telefon raqami (+998 ...)"
                        value={newCustomerPhone}
                        onChange={(e) => setNewCustomerPhone(e.target.value)}
                      />
                      <div className="flex justify-end gap-2">
                        <Button size="sm" variant="outline" type="button" onClick={() => setShowNewCustomer(false)}>
                          Bekor qilish
                        </Button>
                        <Button size="sm" type="button" onClick={handleQuickAddCustomer}>
                          Qo&apos;shish
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <select
                      id="qe-customer"
                      value={customerId}
                      onChange={(e) => setCustomerId(e.target.value)}
                      className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <option value="">Umumiy mijoz (tanlanmagan)</option>
                      {customers.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                          {c.phone ? ` — ${c.phone}` : ''}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              )}

              {/* Optional Description */}
              <div className="space-y-1.5">
                <Label htmlFor="qe-desc">Izoh (ixtiyoriy)</Label>
                <Textarea
                  id="qe-desc"
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder={
                    isIncome
                      ? "Buyurtma tafsilotlari (ixtiyoriy)..."
                      : "Xarajat sababi (ixtiyoriy)..."
                  }
                  maxLength={600}
                />
              </div>

              {formError && (
                <p className="text-xs font-medium text-destructive">{formError}</p>
              )}

              {isIncome ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2">
                  <Button
                    type="button"
                    disabled={submitting || !paymentMethod}
                    onClick={() => handleSave(true)}
                    className="h-11 font-semibold bg-emerald-600 hover:bg-emerald-700 text-white gap-2"
                  >
                    {submitting ? <CatLoader size="xs" /> : <Printer className="h-4 w-4" />}
                    {submitting ? 'Saqlanmoqda...' : 'Saqlash va chek'}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={submitting || !paymentMethod}
                    onClick={() => handleSave(false)}
                    className="h-11 font-medium"
                  >
                    Saqlash
                  </Button>
                </div>
              ) : (
                <div className="pt-2">
                  <Button
                    type="button"
                    disabled={submitting || !paymentMethod}
                    onClick={() => handleSave(false)}
                    className="w-full h-11 font-semibold bg-red-600 hover:bg-red-700 text-white gap-2"
                  >
                    {submitting && <CatLoader size="xs" />}
                    {submitting ? 'Saqlanmoqda...' : 'Saqlash'}
                  </Button>
                </div>
              )}
            </form>
          )}
        </section>

        {/* Recent Entries Table */}
        <section className="xl:col-span-7 bg-card border border-border rounded-xl shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-border flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-foreground">
                {isIncome ? "So'nggi kirimlar" : "So'nggi chiqimlar"}
              </h2>
              <p className="text-xs text-muted-foreground">
                {isIncome ? 'Oxirgi 12 ta kirim yozuvi' : 'Oxirgi 12 ta chiqim yozuvi'}
              </p>
            </div>
            <div className={`text-sm font-mono font-bold tabular-nums ${isIncome ? 'text-emerald-600' : 'text-red-600'}`}>
              {formatUzs(isIncome ? summary.totalIncome : summary.totalExpense)}
            </div>
          </div>

          {recentList.length === 0 ? (
            <div className="py-12 px-5 text-center text-sm text-muted-foreground">
              Hozircha {isIncome ? 'kirim' : 'chiqim'} yozuvlari kiritilmagan.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border bg-muted/40 text-left text-xs font-semibold text-muted-foreground">
                    <th className="py-3 px-4 whitespace-nowrap">Sana</th>
                    <th className="py-3 px-4">Izoh</th>
                    <th className="py-3 px-4 whitespace-nowrap">To&apos;lov</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">Summa</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">Amallar</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {recentList.map((tx) => {
                    const isMissing = !tx.paymentMethod || tx.paymentMethod === 'bank';
                    return (
                      <tr
                        key={tx.id}
                        className={`hover:bg-muted/30 transition-colors ${
                          tx.status === 'cancelled' ? 'opacity-55' : ''
                        }`}
                      >
                        <td className="py-3 px-4 text-xs font-mono tabular-nums whitespace-nowrap text-muted-foreground">
                          {formatDateTimeUz(tx.date)}
                        </td>
                        <td className="py-3 px-4 max-w-[220px]">
                          <div className="font-medium text-foreground truncate">
                            {tx.customerName || tx.description || (isIncome ? 'Kirim' : 'Chiqim')}
                          </div>
                          {tx.customerName && tx.description && (
                            <div className="text-xs text-muted-foreground truncate">{tx.description}</div>
                          )}
                        </td>
                        <td className="py-3 px-4 text-xs whitespace-nowrap">
                          <span
                            className={
                              isMissing
                                ? 'text-amber-600 dark:text-amber-400 font-medium'
                                : 'text-muted-foreground'
                            }
                          >
                            {formatPaymentMethodLabel(tx.paymentMethod)}
                          </span>
                        </td>
                        <td
                          className={`py-3 px-4 text-right font-mono font-semibold tabular-nums whitespace-nowrap ${
                            tx.status === 'cancelled'
                              ? 'line-through text-muted-foreground'
                              : isIncome
                                ? 'text-emerald-600'
                                : 'text-red-600'
                          }`}
                        >
                          {isIncome ? '+' : '-'}
                          {formatUzs(tx.amount)}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-0.5">
                            <button
                              type="button"
                              onClick={() => setDetailTx(tx)}
                              className="p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted"
                              title="Batafsil"
                            >
                              <Eye className="h-4 w-4" />
                            </button>
                            {isIncome && (
                              <button
                                type="button"
                                onClick={() => setReceiptTx(tx)}
                                className="p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted"
                                title="Chek chop etish"
                              >
                                <Printer className="h-4 w-4" />
                              </button>
                            )}
                            {canEditTransaction && tx.status === 'confirmed' && (
                              <button
                                type="button"
                                onClick={() => setEditTx(tx)}
                                className="p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted"
                                title="Tahrirlash"
                              >
                                <Pencil className="h-4 w-4" />
                              </button>
                            )}
                            {canCancelTransaction && tx.status === 'confirmed' && (
                              <button
                                type="button"
                                onClick={() => setCancelTx(tx)}
                                className="p-1.5 rounded-md text-muted-foreground hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
                                title="Bekor qilish"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      <ReceiptPrintModal
        open={Boolean(receiptTx)}
        onOpenChange={(o) => !o && setReceiptTx(null)}
        transaction={receiptTx}
      />
      <TransactionDetailModal
        open={Boolean(detailTx)}
        onOpenChange={(o) => !o && setDetailTx(null)}
        transaction={detailTx}
        onPrint={(tx) => setReceiptTx(tx)}
        onEdit={(tx) => setEditTx(tx)}
        hidePrint={!isIncome}
      />
      <TransactionFormModal
        open={Boolean(editTx)}
        onOpenChange={(o) => !o && setEditTx(null)}
        editingTransaction={editTx}
      />
      <TransactionCancelDialog
        open={Boolean(cancelTx)}
        onOpenChange={(o) => !o && setCancelTx(null)}
        transaction={cancelTx}
      />
    </AppShell>
  );
}
