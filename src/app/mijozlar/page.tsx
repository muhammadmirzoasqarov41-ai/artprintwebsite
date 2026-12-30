"use client";

import * as React from 'react';
import { Plus, Pencil, Trash2, Printer, Phone, FileText, RefreshCw, Ban, Loader2 } from 'lucide-react';
import { CatLoader } from '@/components/pos/CatLoader';
import { AppShell } from '@/components/pos/AppShell';
import { AccessDenied } from '@/components/pos/AccessDenied';
import { ReceiptPrintModal } from '@/components/pos/ReceiptPrintModal';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { usePosData } from '@/contexts/PosDataContext';
import {
  ENTRY_PAYMENT_METHODS,
  formatPaymentMethodLabel,
  type Customer,
  type CustomerDebtEntry,
  type CustomerDebtEntryType,
  type EntryPaymentMethod,
  type PosTransaction,
} from '@/types';
import { formatUzs, parseStrictIntUzs, toIntUzs } from '@/lib/currencyUtils';
import { generateIdempotencyKey, isValidEntryPaymentMethod } from '@/lib/accounting';
import { filterCustomersByQuery, formatTelegramUsername } from '@/lib/customerUtils';
import { formatDateTimeUz } from '@/lib/dateUtils';

export default function CustomersPage() {
  const {
    customers,
    transactions,
    addCustomer,
    updateCustomer,
    deleteCustomer,
    fetchCustomerHistory,
    fetchCustomerDebts,
    addCustomerDebt,
    cancelCustomerDebt,
    reconcileCustomer,
    canManageCustomers,
    canViewCustomers,
    isSuperAdmin,
  } = usePosData();

  const [searchQuery, setSearchQuery] = React.useState('');
  const [modalOpen, setModalOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<Customer | null>(null);
  const [name, setName] = React.useState('');
  const [phone, setPhone] = React.useState('');
  const [telegramUsername, setTelegramUsername] = React.useState('');
  const [note, setNote] = React.useState('');
  const [submitting, setSubmitting] = React.useState(false);

  const [selectedCustomerId, setSelectedCustomerId] = React.useState<string | null>(null);
  const selectedCustomer = React.useMemo(
    () => customers.find((c) => c.id === selectedCustomerId) ?? null,
    [customers, selectedCustomerId]
  );

  const [detailTab, setDetailTab] = React.useState<'debts' | 'transactions'>('debts');
  const [fullHistory, setFullHistory] = React.useState<PosTransaction[]>([]);
  const [debtEntries, setDebtEntries] = React.useState<CustomerDebtEntry[]>([]);
  const [detailLoading, setDetailLoading] = React.useState(false);
  const [reconciling, setReconciling] = React.useState(false);

  // Debt entry form inside customer detail modal
  const [debtMode, setDebtMode] = React.useState<CustomerDebtEntryType | null>(null);
  const [debtAmountRaw, setDebtAmountRaw] = React.useState('');
  const [debtMethod, setDebtMethod] = React.useState<EntryPaymentMethod | ''>('');
  const [debtRecordCashbox, setDebtRecordCashbox] = React.useState(true);
  const [debtDesc, setDebtDesc] = React.useState('');
  const [debtError, setDebtError] = React.useState<string | null>(null);
  const [debtSaving, setDebtSaving] = React.useState(false);
  const debtIdemRef = React.useRef<string>(generateIdempotencyKey('debt'));

  // Inline cancel confirmation for debt entry (Super Admin)
  const [cancelEntryTarget, setCancelEntryTarget] = React.useState<CustomerDebtEntry | null>(null);
  const [cancelReason, setCancelReason] = React.useState('');
  const [cancellingEntry, setCancellingEntry] = React.useState(false);

  const [receiptTx, setReceiptTx] = React.useState<PosTransaction | null>(null);
  const [deleteTarget, setDeleteTarget] = React.useState<Customer | null>(null);
  const [deleting, setDeleting] = React.useState(false);

  const statsMap = React.useMemo(() => {
    const map = new Map<string, { total: number; count: number }>();
    for (const tx of transactions) {
      if (tx.status === 'cancelled' || tx.type !== 'income' || !tx.customerId) continue;
      const cur = map.get(tx.customerId) || { total: 0, count: 0 };
      cur.total += toIntUzs(tx.amount);
      cur.count += 1;
      map.set(tx.customerId, cur);
    }
    return map;
  }, [transactions]);

  const debtKpis = React.useMemo(() => {
    let totalBalance = 0;
    let totalPaid = 0;
    let debtorsCount = 0;
    for (const c of customers) {
      const bal = toIntUzs(c.debtBalance);
      if (bal > 0) {
        totalBalance += bal;
        debtorsCount += 1;
      }
      totalPaid += toIntUzs(c.totalPaid);
    }
    return { totalBalance, totalPaid, debtorsCount };
  }, [customers]);

  const filtered = React.useMemo(() => {
    const q = searchQuery.trim();
    if (!q) return customers;
    const base = filterCustomersByQuery(customers, q);
    const ids = new Set(base.map((c) => c.id));
    const lower = q.toLowerCase();
    for (const c of customers) {
      if (!ids.has(c.id) && (c.note || '').toLowerCase().includes(lower)) {
        base.push(c);
      }
    }
    return base;
  }, [customers, searchQuery]);

  const refreshCustomerDetails = React.useCallback(
    async (customerId: string) => {
      setDetailLoading(true);
      try {
        const [hist, debts] = await Promise.all([
          fetchCustomerHistory(customerId),
          fetchCustomerDebts(customerId),
        ]);
        setFullHistory(hist);
        setDebtEntries(debts);
      } finally {
        setDetailLoading(false);
      }
    },
    [fetchCustomerHistory, fetchCustomerDebts]
  );

  React.useEffect(() => {
    if (!selectedCustomerId) {
      setFullHistory([]);
      setDebtEntries([]);
      setDebtMode(null);
      setCancelEntryTarget(null);
      return;
    }
    void refreshCustomerDetails(selectedCustomerId);
  }, [selectedCustomerId, refreshCustomerDetails]);

  const openAdd = () => {
    setEditing(null);
    setName('');
    setPhone('');
    setTelegramUsername('');
    setNote('');
    setModalOpen(true);
  };

  const openEdit = (c: Customer) => {
    setEditing(c);
    setName(c.name);
    setPhone(c.phone || '');
    setTelegramUsername(c.telegramUsername || '');
    setNote(c.note || '');
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSubmitting(true);
    try {
      if (editing) {
        const ok = await updateCustomer(editing.id, { name, phone, telegramUsername, note });
        if (ok) setModalOpen(false);
      } else {
        const created = await addCustomer({ name, phone, telegramUsername, note });
        if (created) setModalOpen(false);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const openDebtForm = (mode: CustomerDebtEntryType) => {
    setDebtMode(mode);
    setDebtAmountRaw('');
    setDebtMethod('');
    setDebtRecordCashbox(true);
    setDebtDesc('');
    setDebtError(null);
    debtIdemRef.current = generateIdempotencyKey('debt');
  };

  const handleSaveDebt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCustomer || !debtMode) return;
    const strictParsed = parseStrictIntUzs(debtAmountRaw, { positive: true });
    if (!strictParsed.ok) {
      setDebtError(strictParsed.error);
      return;
    }
    if (debtMode === 'payment' && !isValidEntryPaymentMethod(debtMethod)) {
      setDebtError("To'lov turini tanlang: Naqd pul yoki Karta.");
      return;
    }
    const amt = strictParsed.value;
    setDebtError(null);
    setDebtSaving(true);
    try {
      const created = await addCustomerDebt({
        customerId: selectedCustomer.id,
        customerName: selectedCustomer.name,
        type: debtMode,
        amount: amt,
        paymentMethod: debtMode === 'payment' && isValidEntryPaymentMethod(debtMethod) ? debtMethod : undefined,
        recordInCashbox: debtMode === 'payment' ? debtRecordCashbox : false,
        description: debtDesc,
        idempotencyKey: debtIdemRef.current,
      });
      if (created) {
        debtIdemRef.current = generateIdempotencyKey('debt');
        setDebtMode(null);
        await refreshCustomerDetails(selectedCustomer.id);
      }
    } finally {
      setDebtSaving(false);
    }
  };

  const handleCancelDebtEntry = async () => {
    if (!selectedCustomer || !cancelEntryTarget) return;
    const trimmed = cancelReason.trim();
    if (trimmed.length < 3) return;
    setCancellingEntry(true);
    try {
      const ok = await cancelCustomerDebt(
        selectedCustomer.id,
        cancelEntryTarget.id,
        trimmed
      );
      if (ok) {
        setCancelEntryTarget(null);
        setCancelReason('');
        await refreshCustomerDetails(selectedCustomer.id);
      }
    } finally {
      setCancellingEntry(false);
    }
  };

  const handleReconcile = async () => {
    if (!selectedCustomer) return;
    setReconciling(true);
    try {
      const res = await reconcileCustomer(selectedCustomer.id, false);
      if (res && !res.matches && isSuperAdmin) {
        await reconcileCustomer(selectedCustomer.id, true);
      }
      await refreshCustomerDetails(selectedCustomer.id);
    } finally {
      setReconciling(false);
    }
  };

  const totalFullPayments = React.useMemo(
    () =>
      fullHistory
        .filter((t) => t.status === 'confirmed' && t.type === 'income')
        .reduce((acc, t) => acc + toIntUzs(t.amount), 0),
    [fullHistory]
  );

  if (!canViewCustomers) {
    return (
      <AppShell title="Mijozlar">
        <AccessDenied message="Mijozlar bazasini faqat Boss va Super Admin ko'rishi mumkin." />
      </AppShell>
    );
  }

  return (
    <AppShell
      title="Mijozlar"
      searchValue={searchQuery}
      onSearchChange={setSearchQuery}
      searchPlaceholder="Mijoz nomi yoki telefon..."
      headerActions={
        canManageCustomers ? (
          <Button size="sm" onClick={openAdd} className="h-9 gap-1.5 bg-primary text-primary-foreground">
            <Plus className="h-4 w-4" />
            Mijoz qo&apos;shish
          </Button>
        ) : undefined
      }
    >
      <div className="space-y-4">
        {/* Compact Debt KPI Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="bg-card border border-border rounded-xl px-4 py-3 flex items-center justify-between shadow-sm">
            <span className="text-xs font-medium text-muted-foreground">Jami qarzdorlik</span>
            <span className={`font-mono font-bold tabular-nums text-sm ${debtKpis.totalBalance > 0 ? 'text-red-600' : 'text-foreground'}`}>
              {formatUzs(debtKpis.totalBalance)}
            </span>
          </div>
          <div className="bg-card border border-border rounded-xl px-4 py-3 flex items-center justify-between shadow-sm">
            <span className="text-xs font-medium text-muted-foreground">Qarzdor mijozlar</span>
            <span className="font-mono font-bold tabular-nums text-sm text-foreground">
              {debtKpis.debtorsCount} ta
            </span>
          </div>
          <div className="bg-card border border-border rounded-xl px-4 py-3 flex items-center justify-between shadow-sm">
            <span className="text-xs font-medium text-muted-foreground">To&apos;langan qarzlar</span>
            <span className="font-mono font-bold tabular-nums text-sm text-emerald-600">
              {formatUzs(debtKpis.totalPaid)}
            </span>
          </div>
        </div>

        <div className="bg-card border border-border rounded-xl shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-border flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-foreground">Mijozlar bazasi</h2>
              <p className="text-xs text-muted-foreground">Jami {filtered.length} ta mijoz</p>
            </div>
          </div>

          {filtered.length === 0 ? (
            <div className="py-14 px-5 text-center space-y-3">
              <p className="text-sm text-muted-foreground">Hozircha mijozlar qo&apos;shilmagan.</p>
              {canManageCustomers && (
                <Button size="sm" onClick={openAdd} className="gap-1.5">
                  <Plus className="h-4 w-4" />
                  Birinchi mijozni qo&apos;shish
                </Button>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border bg-muted/40 text-left text-xs font-semibold text-muted-foreground">
                    <th className="py-3 px-4">Ism yoki kompaniya nomi</th>
                    <th className="py-3 px-4 whitespace-nowrap">Telefon raqami</th>
                    <th className="py-3 px-4">Izoh</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">Qarz qoldig&apos;i</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">So&apos;nggi to&apos;lovlar</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">Amallar</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {filtered.map((c) => {
                    const st = statsMap.get(c.id) || { total: 0, count: 0 };
                    const debtBal = toIntUzs(c.debtBalance);
                    return (
                      <tr
                        key={c.id}
                        onClick={() => {
                          setSelectedCustomerId(c.id);
                          setDetailTab('debts');
                        }}
                        className="hover:bg-muted/30 transition-colors cursor-pointer"
                      >
                        <td className="py-3 px-4 font-semibold text-foreground">{c.name}</td>
                        <td className="py-3 px-4 text-xs font-mono text-muted-foreground whitespace-nowrap">
                          {c.phone || '—'}
                        </td>
                        <td className="py-3 px-4 text-xs text-muted-foreground max-w-[200px] truncate">
                          {c.note || '—'}
                        </td>
                        <td
                          className={`py-3 px-4 text-right font-mono font-semibold tabular-nums whitespace-nowrap ${
                            debtBal > 0 ? 'text-red-600' : 'text-muted-foreground'
                          }`}
                        >
                          {debtBal > 0 ? formatUzs(debtBal) : '—'}
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums text-emerald-600 whitespace-nowrap">
                          {formatUzs(st.total)}
                        </td>
                        <td
                          className="py-3 px-4 text-right whitespace-nowrap"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="inline-flex items-center gap-0.5">
                            {canManageCustomers && (
                              <button
                                type="button"
                                onClick={() => openEdit(c)}
                                className="p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted"
                                title="Tahrirlash"
                              >
                                <Pencil className="h-4 w-4" />
                              </button>
                            )}
                            {isSuperAdmin && (
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(c)}
                                className="p-1.5 rounded-md text-muted-foreground hover:text-red-600 hover:bg-red-50 dark:hover:text-red-400 dark:hover:bg-red-950/40"
                                title="O'chirish"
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
        </div>
      </div>

      {/* Add/Edit Customer Modal */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="sm:max-w-[440px] bg-card border-border rounded-xl">
          <DialogHeader>
            <DialogTitle>{editing ? 'Mijozni tahrirlash' : "Yangi mijoz qo'shish"}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSave} className="space-y-4 pt-2">
            <div className="space-y-1.5">
              <Label htmlFor="cust-name">Ism yoki kompaniya nomi</Label>
              <Input
                id="cust-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Masalan: Sardor / Mega Stroy MCHJ"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cust-phone">Telefon raqami</Label>
              <Input
                id="cust-phone"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+998 90 123 45 67"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cust-tg">Telegram username (ixtiyoriy)</Label>
              <Input
                id="cust-tg"
                value={telegramUsername}
                onChange={(e) => setTelegramUsername(e.target.value)}
                placeholder="@artprint_client"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cust-note">Izoh</Label>
              <Textarea
                id="cust-note"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Qo'shimcha ma'lumot..."
                rows={2}
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
                Bekor qilish
              </Button>
              <Button type="submit" disabled={submitting} className="bg-primary text-primary-foreground gap-1.5">
                {submitting && <CatLoader size="xs" />}
                {submitting ? 'Saqlanmoqda...' : 'Saqlash'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Customer Detail: Debt Ledger & Full Transaction History Modal */}
      <Dialog open={Boolean(selectedCustomer)} onOpenChange={(o) => !o && setSelectedCustomerId(null)}>
        <DialogContent className="sm:max-w-[700px] p-0 overflow-hidden bg-card border-border rounded-xl">
          <div className="px-6 py-4 pr-10 border-b border-border flex flex-wrap items-start justify-between gap-2">
            <div>
              <DialogTitle className="text-base font-bold text-foreground">
                {selectedCustomer?.name}
              </DialogTitle>
              <div className="flex flex-wrap items-center gap-3 mt-1 text-xs text-muted-foreground">
                {selectedCustomer?.phone && (
                  <span className="inline-flex items-center gap-1 font-mono">
                    <Phone className="h-3 w-3" />
                    {selectedCustomer.phone}
                  </span>
                )}
                {selectedCustomer?.telegramUsername && (
                  <span className="inline-flex items-center gap-1">
                    {formatTelegramUsername(selectedCustomer.telegramUsername)}
                  </span>
                )}
                {selectedCustomer?.note && (
                  <span className="inline-flex items-center gap-1">
                    <FileText className="h-3 w-3" />
                    {selectedCustomer.note}
                  </span>
                )}
              </div>
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={reconciling}
              onClick={() => void handleReconcile()}
              className="h-8 gap-1.5 text-xs"
            >
              {reconciling ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
              Solishtirish
            </Button>
          </div>

          <div className="p-5 max-h-[72vh] overflow-y-auto space-y-4">
            {/* Summary Strip */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
              <div className="rounded-lg border border-border bg-muted/30 p-3">
                <div className="text-muted-foreground">Jami qarz</div>
                <div className="font-mono font-bold text-sm text-foreground tabular-nums mt-0.5">
                  {formatUzs(toIntUzs(selectedCustomer?.totalDebt))}
                </div>
              </div>
              <div className="rounded-lg border border-border bg-muted/30 p-3">
                <div className="text-muted-foreground">To&apos;langan qarz</div>
                <div className="font-mono font-bold text-sm text-emerald-600 tabular-nums mt-0.5">
                  {formatUzs(toIntUzs(selectedCustomer?.totalPaid))}
                </div>
              </div>
              <div className="rounded-lg border border-border bg-muted/30 p-3">
                <div className="text-muted-foreground">Joriy qoldiq</div>
                <div
                  className={`font-mono font-bold text-sm tabular-nums mt-0.5 ${
                    toIntUzs(selectedCustomer?.debtBalance) > 0 ? 'text-red-600' : 'text-emerald-600'
                  }`}
                >
                  {formatUzs(toIntUzs(selectedCustomer?.debtBalance))}
                </div>
              </div>
            </div>

            {/* Action Buttons */}
            {canManageCustomers && (
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="outline" onClick={() => openDebtForm('debt')} className="h-8 text-xs gap-1">
                  <Plus className="h-3.5 w-3.5" />
                  Qarz yozish
                </Button>
                <Button
                  size="sm"
                  onClick={() => openDebtForm('payment')}
                  className="h-8 text-xs gap-1 bg-emerald-600 hover:bg-emerald-700 text-white"
                >
                  <Plus className="h-3.5 w-3.5" />
                  To&apos;lov qabul qilish
                </Button>
              </div>
            )}

            {/* Inline Debt / Payment Entry Form */}
            {debtMode && (
              <form onSubmit={handleSaveDebt} className="rounded-lg border border-border bg-muted/30 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold text-foreground">
                    {debtMode === 'debt' ? 'Yangi qarz yozish' : "Qarz to'lovini qabul qilish"}
                  </h4>
                  <button
                    type="button"
                    onClick={() => setDebtMode(null)}
                    className="text-xs text-muted-foreground hover:text-foreground"
                  >
                    Yopish
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label htmlFor="debt-amt" className="text-xs">Summa (UZS)</Label>
                    <Input
                      id="debt-amt"
                      type="text"
                      inputMode="numeric"
                      value={debtAmountRaw}
                      onChange={(e) => setDebtAmountRaw(e.target.value.replace(/[^\d]/g, ''))}
                      placeholder="Masalan: 300000"
                      className="font-mono h-9"
                      required
                    />
                  </div>
                  {debtMode === 'payment' && (
                    <div className="space-y-1">
                      <Label htmlFor="debt-method" className="text-xs">
                        To&apos;lov usuli <span className="text-red-500">*</span>
                      </Label>
                      <select
                        id="debt-method"
                        value={debtMethod}
                        onChange={(e) => {
                          setDebtMethod(e.target.value as EntryPaymentMethod | '');
                          setDebtError(null);
                        }}
                        required
                        className="flex h-9 w-full rounded-md border border-input bg-background px-2.5 text-xs"
                      >
                        <option value="">Tanlang (Naqd pul yoki Karta)...</option>
                        {ENTRY_PAYMENT_METHODS.map((pm) => (
                          <option key={pm.value} value={pm.value}>
                            {pm.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
                {debtMode === 'payment' && (
                  <label className="flex items-center gap-2 text-xs text-foreground cursor-pointer">
                    <input
                      type="checkbox"
                      checked={debtRecordCashbox}
                      onChange={(e) => setDebtRecordCashbox(e.target.checked)}
                    />
                    Kassa/bank kirim tranzaksiyasiga avtomatik yozish
                  </label>
                )}
                <Input
                  placeholder="Izoh (ixtiyoriy)..."
                  value={debtDesc}
                  onChange={(e) => setDebtDesc(e.target.value)}
                  className="h-9 text-xs"
                  maxLength={500}
                />
                {debtError && <p className="text-xs text-destructive font-medium">{debtError}</p>}
                <div className="flex justify-end gap-2">
                  <Button type="button" size="sm" variant="outline" onClick={() => setDebtMode(null)}>
                    Bekor qilish
                  </Button>
                  <Button type="submit" size="sm" disabled={debtSaving} className="gap-1.5">
                    {debtSaving && <CatLoader size="xs" />}
                    Saqlash
                  </Button>
                </div>
              </form>
            )}

            {/* Tabs */}
            <div className="flex gap-1 p-1 bg-muted rounded-lg w-fit">
              <button
                type="button"
                onClick={() => setDetailTab('debts')}
                className={`px-3 py-1 rounded-md text-xs font-medium ${
                  detailTab === 'debts' ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground'
                }`}
              >
                Qarz daftari ({debtEntries.length})
              </button>
              <button
                type="button"
                onClick={() => setDetailTab('transactions')}
                className={`px-3 py-1 rounded-md text-xs font-medium ${
                  detailTab === 'transactions' ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground'
                }`}
              >
                Barcha to&apos;lovlar ({fullHistory.length})
              </button>
            </div>

            {detailLoading ? (
              <div className="py-8 flex justify-center">
                <CatLoader size="sm" />
              </div>
            ) : detailTab === 'debts' ? (
              debtEntries.length === 0 ? (
                <div className="py-8 text-center text-sm text-muted-foreground">
                  Bu mijoz bo&apos;yicha qarz yozuvlari hali mavjud emas.
                </div>
              ) : (
                <div className="divide-y divide-border border border-border rounded-lg overflow-hidden">
                  {debtEntries.map((entry) => {
                    const isCancelled = entry.status === 'cancelled';
                    const isPayment = entry.type === 'payment';
                    return (
                      <div
                        key={entry.id}
                        className={`px-4 py-3 flex items-center justify-between gap-3 text-sm ${
                          isCancelled ? 'opacity-55' : ''
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="font-medium text-foreground truncate">
                            {isPayment ? "Qarz to'lovi" : entry.type === 'debt' ? 'Qarz yozuvi' : 'Tuzatish'}
                            {entry.description ? ` — ${entry.description}` : ''}
                            {isCancelled ? ' (bekor)' : ''}
                          </div>
                          <div className="text-xs text-muted-foreground font-mono">
                            {formatDateTimeUz(entry.date)}
                            {entry.paymentMethod ? ` · ${formatPaymentMethodLabel(entry.paymentMethod)}` : ''}
                            {entry.linkedTxNumber ? ` · ${entry.linkedTxNumber}` : ''}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span
                            className={`font-mono font-semibold tabular-nums ${
                              isCancelled
                                ? 'line-through text-muted-foreground'
                                : isPayment
                                  ? 'text-emerald-600'
                                  : 'text-red-600'
                            }`}
                          >
                            {isPayment ? '−' : '+'}
                            {formatUzs(entry.amount)}
                          </span>
                          {isSuperAdmin && !isCancelled && (
                            <button
                              type="button"
                              onClick={() => {
                                setCancelEntryTarget(entry);
                                setCancelReason('');
                              }}
                              className="p-1.5 rounded-md text-muted-foreground hover:text-red-600 hover:bg-muted"
                              title="Bekor qilish"
                            >
                              <Ban className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )
            ) : (
              <>
                <div className="flex items-center justify-between px-4 py-2.5 rounded-lg bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900">
                  <span className="text-xs font-medium text-emerald-800 dark:text-emerald-300">
                    Jami tasdiqlangan to&apos;lovlar (to&apos;liq tarix)
                  </span>
                  <span className="font-mono font-bold text-emerald-700 dark:text-emerald-300 tabular-nums text-sm">
                    {formatUzs(totalFullPayments)}
                  </span>
                </div>
                {fullHistory.length === 0 ? (
                  <div className="py-8 text-center text-sm text-muted-foreground">
                    Bu mijoz bo&apos;yicha tranzaksiyalar hali mavjud emas.
                  </div>
                ) : (
                  <div className="divide-y divide-border border border-border rounded-lg overflow-hidden">
                    {fullHistory.map((tx) => (
                      <div
                        key={tx.id}
                        className={`px-4 py-3 flex items-center justify-between gap-3 text-sm ${
                          tx.status === 'cancelled' ? 'opacity-55' : ''
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="font-medium text-foreground truncate">
                            {tx.description || tx.category}
                          </div>
                          <div className="text-xs text-muted-foreground font-mono">
                            {tx.txNumber} · {formatDateTimeUz(tx.date)} · {formatPaymentMethodLabel(tx.paymentMethod)}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span
                            className={`font-mono font-semibold tabular-nums ${
                              tx.status === 'cancelled' ? 'line-through text-muted-foreground' : 'text-emerald-600'
                            }`}
                          >
                            {formatUzs(tx.amount)}
                          </span>
                          <button
                            type="button"
                            onClick={() => setReceiptTx(tx)}
                            className="p-1.5 rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
                            title="Chek"
                          >
                            <Printer className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}

            {/* Inline Cancel Debt Entry Confirmation */}
            {cancelEntryTarget && (
              <div className="rounded-lg border border-red-200 dark:border-red-900 bg-red-50/70 dark:bg-red-950/30 p-3.5 space-y-2.5">
                <p className="text-xs font-semibold text-red-900 dark:text-red-200">
                  {formatUzs(cancelEntryTarget.amount)} qarz yozuvini bekor qilasizmi? Bog&apos;langan kassa operatsiyasi ham bekor qilinadi.
                </p>
                <Input
                  placeholder="Bekor qilish sababi (kamida 3 ta belgi)..."
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  maxLength={300}
                  className="h-8 text-xs bg-background"
                  required
                />
                <div className="flex justify-end gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={cancellingEntry}
                    onClick={() => setCancelEntryTarget(null)}
                  >
                    Yopish
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    disabled={cancellingEntry || cancelReason.trim().length < 3}
                    className="bg-red-600 hover:bg-red-700 text-white gap-1.5"
                    onClick={() => void handleCancelDebtEntry()}
                  >
                    {cancellingEntry && <CatLoader size="xs" />}
                    Bekor qilishni tasdiqlash
                  </Button>
                </div>
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>

      <ReceiptPrintModal
        open={Boolean(receiptTx)}
        onOpenChange={(o) => !o && setReceiptTx(null)}
        transaction={receiptTx}
      />

      {/* Delete confirmation dialog */}
      <Dialog open={Boolean(deleteTarget)} onOpenChange={(o) => !o && !deleting && setDeleteTarget(null)}>
        <DialogContent className="sm:max-w-[400px] bg-card border-border rounded-xl">
          <DialogHeader>
            <DialogTitle>Mijozni o&apos;chirish</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            <strong className="text-foreground">{deleteTarget?.name}</strong> mijozlar bazasidan o&apos;chirilsinmi?
            Qarz qoldig&apos;i 0 bo&apos;lmagan mijozni o&apos;chirib bo&apos;lmaydi.
          </p>
          <DialogFooter className="gap-2 pt-2">
            <Button variant="outline" disabled={deleting} onClick={() => setDeleteTarget(null)}>
              Bekor qilish
            </Button>
            <Button
              disabled={deleting}
              className="bg-red-600 hover:bg-red-700 text-white gap-1.5"
              onClick={async () => {
                if (!deleteTarget) return;
                setDeleting(true);
                try {
                  const ok = await deleteCustomer(deleteTarget.id);
                  if (ok) {
                    if (selectedCustomerId === deleteTarget.id) setSelectedCustomerId(null);
                    setDeleteTarget(null);
                  }
                } finally {
                  setDeleting(false);
                }
              }}
            >
              {deleting && <CatLoader size="xs" />}
              O&apos;chirish
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}
