"use client";

import * as React from 'react';
import {
  Download,
  FileSpreadsheet,
  Printer,
  Eye,
  Pencil,
  ArrowDownLeft,
  ArrowUpRight,
  ArrowLeftRight,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
} from 'lucide-react';
import { AppShell } from '@/components/pos/AppShell';
import { AccessDenied } from '@/components/pos/AccessDenied';
import { TransactionFormModal } from '@/components/pos/TransactionFormModal';
import { TransactionDetailModal } from '@/components/pos/TransactionDetailModal';
import { ReceiptPrintModal } from '@/components/pos/ReceiptPrintModal';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { usePosData } from '@/contexts/PosDataContext';
import { useAlert } from '@/contexts/AlertContext';
import {
  PAYMENT_METHOD_LABELS,
  PAYMENT_METHODS,
  TRANSACTION_TYPE_LABELS,
  type PosTransaction,
  type TransactionType,
} from '@/types';
import { formatUzs, toIntUzs } from '@/lib/currencyUtils';
import { formatDateTimeUz, tashkentEndOfDay, tashkentStartOfDay } from '@/lib/dateUtils';
import { exportTransactionsToCsv, exportTransactionsToExcel } from '@/lib/exportPosUtils';

type SortOption = 'date-desc' | 'date-asc' | 'amount-desc' | 'amount-asc';

const PAGE_SIZE = 20;

export default function TransactionsPage() {
  const {
    business,
    transactions,
    canAddIncome,
    canAddExpense,
    canAddTransfer,
    canViewFullFinance,
    canEditTransaction,
  } = usePosData();
  const { success, info } = useAlert();

  const [searchQuery, setSearchQuery] = React.useState('');
  const [dateFrom, setDateFrom] = React.useState('');
  const [dateTo, setDateTo] = React.useState('');
  const [filterType, setFilterType] = React.useState<'all' | TransactionType>('all');
  const [filterCategory, setFilterCategory] = React.useState('all');
  const [filterMethod, setFilterMethod] = React.useState<'all' | 'cash' | 'card' | 'bank'>('all');
  const [filterStatus, setFilterStatus] = React.useState<'all' | 'confirmed' | 'cancelled'>('all');
  const [sortBy, setSortBy] = React.useState<SortOption>('date-desc');
  const [page, setPage] = React.useState(1);

  const [formOpen, setFormOpen] = React.useState(false);
  const [formType, setFormType] = React.useState<TransactionType>('income');
  const [editingTx, setEditingTx] = React.useState<PosTransaction | null>(null);
  const [detailTx, setDetailTx] = React.useState<PosTransaction | null>(null);
  const [receiptTx, setReceiptTx] = React.useState<PosTransaction | null>(null);

  const allCategoriesList = React.useMemo(() => {
    const set = new Set<string>([
      ...(business?.incomeCategories ?? []),
      ...(business?.expenseCategories ?? []),
      ...transactions.map((t) => t.category),
    ]);
    return Array.from(set).filter(Boolean).sort();
  }, [business?.incomeCategories, business?.expenseCategories, transactions]);

  const filtered = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const rawFrom = dateFrom && dateTo && dateFrom > dateTo ? dateTo : dateFrom;
    const rawTo = dateFrom && dateTo && dateFrom > dateTo ? dateFrom : dateTo;
    const startMs = rawFrom ? tashkentStartOfDay(rawFrom).getTime() : null;
    const endMs = rawTo ? tashkentEndOfDay(rawTo).getTime() : null;

    const result = transactions.filter((tx) => {
      if (filterType !== 'all' && tx.type !== filterType) return false;
      if (filterCategory !== 'all' && tx.category !== filterCategory) return false;
      if (filterMethod !== 'all' && tx.paymentMethod !== filterMethod && tx.toPaymentMethod !== filterMethod) return false;
      if (filterStatus !== 'all' && tx.status !== filterStatus) return false;
      const ms = new Date(tx.date).getTime();
      if (startMs !== null && ms < startMs) return false;
      if (endMs !== null && ms > endMs) return false;
      if (q) {
        const hay = `${tx.txNumber} ${tx.description || ''} ${tx.category} ${tx.customerName || ''} ${tx.createdByName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    result.sort((a, b) => {
      if (sortBy === 'date-asc') return new Date(a.date).getTime() - new Date(b.date).getTime();
      if (sortBy === 'amount-desc') return toIntUzs(b.amount) - toIntUzs(a.amount);
      if (sortBy === 'amount-asc') return toIntUzs(a.amount) - toIntUzs(b.amount);
      return new Date(b.date).getTime() - new Date(a.date).getTime();
    });

    return result;
  }, [transactions, searchQuery, dateFrom, dateTo, filterType, filterCategory, filterMethod, filterStatus, sortBy]);

  React.useEffect(() => {
    setPage(1);
  }, [searchQuery, dateFrom, dateTo, filterType, filterCategory, filterMethod, filterStatus, sortBy]);

  const totals = React.useMemo(() => {
    let income = 0;
    let expense = 0;
    for (const tx of filtered) {
      if (tx.status === 'cancelled') continue;
      if (tx.type === 'income') income += toIntUzs(tx.amount);
      else if (tx.type === 'expense') expense += toIntUzs(tx.amount);
    }
    return { income, expense, profit: income - expense };
  }, [filtered]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paginated = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const resetFilters = () => {
    setSearchQuery('');
    setDateFrom('');
    setDateTo('');
    setFilterType('all');
    setFilterCategory('all');
    setFilterMethod('all');
    setFilterStatus('all');
    setSortBy('date-desc');
  };

  const handleExportCsv = () => {
    if (filtered.length === 0) {
      info("Eksport qilish uchun yozuvlar yo'q.", "Ma'lumot yo'q");
      return;
    }
    exportTransactionsToCsv(filtered);
    success(`${filtered.length} ta yozuv CSV faylga yuklandi.`, 'Tayyor');
  };

  const handleExportExcel = async () => {
    if (filtered.length === 0) {
      info("Eksport qilish uchun yozuvlar yo'q.", "Ma'lumot yo'q");
      return;
    }
    await exportTransactionsToExcel(filtered);
    success(`${filtered.length} ta yozuv Excel faylga yuklandi.`, 'Tayyor');
  };

  const handlePrintReport = () => {
    document.body.classList.add('print-report-mode');
    window.print();
    setTimeout(() => {
      document.body.classList.remove('print-report-mode');
    }, 500);
  };

  const openModal = (type: TransactionType) => {
    setEditingTx(null);
    setFormType(type);
    setFormOpen(true);
  };

  if (!canViewFullFinance) {
    return (
      <AppShell title="Barcha tranzaksiyalar">
        <AccessDenied message="Barcha moliyaviy tranzaksiyalarni faqat Boss va Super Admin ko'rishi mumkin." />
      </AppShell>
    );
  }

  return (
    <AppShell
      title="Barcha tranzaksiyalar"
      searchValue={searchQuery}
      onSearchChange={setSearchQuery}
      searchPlaceholder="ID, izoh, mijoz..."
      headerActions={
        <div className="flex items-center gap-2">
          {canAddIncome && (
            <Button
              size="sm"
              onClick={() => openModal('income')}
              className="bg-emerald-600 hover:bg-emerald-700 text-white h-9 gap-1"
            >
              <ArrowDownLeft className="h-4 w-4" />
              <span className="hidden sm:inline">Kirim</span>
            </Button>
          )}
          {canAddExpense && (
            <Button
              size="sm"
              onClick={() => openModal('expense')}
              className="bg-red-600 hover:bg-red-700 text-white h-9 gap-1"
            >
              <ArrowUpRight className="h-4 w-4" />
              <span className="hidden sm:inline">Chiqim</span>
            </Button>
          )}
          {canAddTransfer && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => openModal('transfer')}
              className="h-9 gap-1 hidden md:inline-flex"
            >
              <ArrowLeftRight className="h-4 w-4" />
              O&apos;tkazma
            </Button>
          )}
        </div>
      }
    >
      <div className="space-y-4">
        {/* Filters Panel */}
        <section className="no-print bg-card border border-border rounded-xl shadow-sm p-4 space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
            <Input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="h-9 text-xs"
              aria-label="Boshlanish sanasi"
            />
            <Input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="h-9 text-xs"
              aria-label="Tugash sanasi"
            />
            <select
              value={filterType}
              onChange={(e) => setFilterType(e.target.value as 'all' | TransactionType)}
              className="h-9 rounded-md border border-input bg-background px-2.5 text-xs"
            >
              <option value="all">Barcha turlar</option>
              <option value="income">Kirim</option>
              <option value="expense">Chiqim</option>
              <option value="transfer">O&apos;tkazma</option>
            </select>
            <select
              value={filterCategory}
              onChange={(e) => setFilterCategory(e.target.value)}
              className="h-9 rounded-md border border-input bg-background px-2.5 text-xs"
            >
              <option value="all">Barcha toifalar</option>
              {allCategoriesList.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
            <select
              value={filterMethod}
              onChange={(e) => setFilterMethod(e.target.value as 'all' | 'cash' | 'card' | 'bank')}
              className="h-9 rounded-md border border-input bg-background px-2.5 text-xs"
            >
              <option value="all">Barcha to&apos;lov usullari</option>
              {PAYMENT_METHODS.map((pm) => (
                <option key={pm.value} value={pm.value}>
                  {pm.label}
                </option>
              ))}
            </select>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              className="h-9 rounded-md border border-input bg-background px-2.5 text-xs"
            >
              <option value="date-desc">Yangi sana bo&apos;yicha</option>
              <option value="date-asc">Eski sana bo&apos;yicha</option>
              <option value="amount-desc">Katta summa</option>
              <option value="amount-asc">Kichik summa</option>
            </select>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border">
            <div className="flex items-center gap-2">
              <select
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value as 'all' | 'confirmed' | 'cancelled')}
                className="h-8 rounded-md border border-input bg-background px-2.5 text-xs"
              >
                <option value="all">Barcha holatlar</option>
                <option value="confirmed">Tasdiqlangan</option>
                <option value="cancelled">Bekor qilingan</option>
              </select>
              <Button variant="ghost" size="sm" onClick={resetFilters} className="h-8 gap-1 text-xs">
                <RotateCcw className="h-3.5 w-3.5" />
                Tozalash
              </Button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button variant="outline" size="sm" onClick={handleExportExcel} className="h-8 gap-1.5 text-xs">
                <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
                Excel
              </Button>
              <Button variant="outline" size="sm" onClick={handleExportCsv} className="h-8 gap-1.5 text-xs">
                <Download className="h-3.5 w-3.5" />
                CSV
              </Button>
              <Button variant="outline" size="sm" onClick={handlePrintReport} className="h-8 gap-1.5 text-xs">
                <Printer className="h-3.5 w-3.5" />
                Chop etish
              </Button>
            </div>
          </div>
        </section>

        {/* Filtered Totals Bar */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="bg-card border border-border rounded-xl px-4 py-3 flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">Jami kirim (filtr)</span>
            <span className="font-mono font-bold tabular-nums text-sm text-emerald-600">
              {formatUzs(totals.income)}
            </span>
          </div>
          <div className="bg-card border border-border rounded-xl px-4 py-3 flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">Jami chiqim (filtr)</span>
            <span className="font-mono font-bold tabular-nums text-sm text-red-600">
              {formatUzs(totals.expense)}
            </span>
          </div>
          <div className="bg-card border border-border rounded-xl px-4 py-3 flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">Sof farq</span>
            <span
              className={`font-mono font-bold tabular-nums text-sm ${
                totals.profit < 0 ? 'text-red-600' : 'text-foreground'
              }`}
            >
              {formatUzs(totals.profit)}
            </span>
          </div>
        </div>

        {/* Ledger Table */}
        <section className="print-report-area bg-card border border-border rounded-xl shadow-sm overflow-hidden">
          {paginated.length === 0 ? (
            <div className="py-14 text-center text-sm text-muted-foreground">
              Filtrlarga mos tranzaksiyalar topilmadi.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border bg-muted/40 text-left text-xs font-semibold text-muted-foreground">
                    <th className="py-3 px-3 whitespace-nowrap">ID</th>
                    <th className="py-3 px-3 whitespace-nowrap">Sana</th>
                    <th className="py-3 px-3">Izoh</th>
                    <th className="py-3 px-3 whitespace-nowrap">Toifa</th>
                    <th className="py-3 px-3 text-right whitespace-nowrap">Kirim</th>
                    <th className="py-3 px-3 text-right whitespace-nowrap">Chiqim</th>
                    <th className="py-3 px-3 whitespace-nowrap">To&apos;lov usuli</th>
                    <th className="py-3 px-3 whitespace-nowrap">Kiritgan xodim</th>
                    <th className="no-print py-3 px-3 text-right whitespace-nowrap">Amallar</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {paginated.map((tx) => {
                    const isCancelled = tx.status === 'cancelled';
                    const isTransfer = tx.type === 'transfer';
                    const methodDisplay =
                      isTransfer && tx.toPaymentMethod
                        ? `${PAYMENT_METHOD_LABELS[tx.paymentMethod]} → ${PAYMENT_METHOD_LABELS[tx.toPaymentMethod]}`
                        : PAYMENT_METHOD_LABELS[tx.paymentMethod];

                    return (
                      <tr
                        key={tx.id}
                        className={`hover:bg-muted/30 transition-colors ${isCancelled ? 'opacity-55' : ''}`}
                      >
                        <td className="py-2.5 px-3 text-xs font-mono text-muted-foreground whitespace-nowrap">
                          {tx.txNumber}
                        </td>
                        <td className="py-2.5 px-3 text-xs font-mono tabular-nums text-muted-foreground whitespace-nowrap">
                          {formatDateTimeUz(tx.date)}
                        </td>
                        <td className="py-2.5 px-3 max-w-[220px]">
                          <div className="font-medium text-foreground truncate">
                            {tx.description || tx.customerName || TRANSACTION_TYPE_LABELS[tx.type]}
                            {isCancelled ? ' (bekor)' : ''}
                          </div>
                          {tx.customerName && tx.description && (
                            <div className="text-[11px] text-muted-foreground truncate">{tx.customerName}</div>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-xs text-muted-foreground whitespace-nowrap">
                          {tx.category}
                        </td>
                        <td
                          className={`py-2.5 px-3 text-right font-mono font-semibold tabular-nums whitespace-nowrap ${
                            isCancelled ? 'line-through text-muted-foreground' : 'text-emerald-600'
                          }`}
                        >
                          {tx.type === 'income' ? formatUzs(tx.amount) : '—'}
                        </td>
                        <td
                          className={`py-2.5 px-3 text-right font-mono font-semibold tabular-nums whitespace-nowrap ${
                            isCancelled
                              ? 'line-through text-muted-foreground'
                              : isTransfer
                                ? 'text-primary'
                                : 'text-red-600'
                          }`}
                        >
                          {tx.type === 'expense' ? formatUzs(tx.amount) : isTransfer ? `${formatUzs(tx.amount)} (o'tkazma)` : '—'}
                        </td>
                        <td className="py-2.5 px-3 text-xs text-muted-foreground whitespace-nowrap">
                          {methodDisplay}
                        </td>
                        <td className="py-2.5 px-3 text-xs text-muted-foreground whitespace-nowrap">
                          {tx.createdByName}
                        </td>
                        <td className="no-print py-2.5 px-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-0.5">
                            <button
                              type="button"
                              onClick={() => setDetailTx(tx)}
                              className="p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted"
                              title="Batafsil"
                            >
                              <Eye className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setReceiptTx(tx)}
                              className="p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted"
                              title="Chek chop etish"
                            >
                              <Printer className="h-4 w-4" />
                            </button>
                            {canEditTransaction && !isCancelled && (
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingTx(tx);
                                  setFormType(tx.type);
                                  setFormOpen(true);
                                }}
                                className="p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted"
                                title="Tahrirlash"
                              >
                                <Pencil className="h-4 w-4" />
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

          {/* Pagination */}
          {filtered.length > PAGE_SIZE && (
            <div className="no-print px-4 py-3 border-t border-border flex items-center justify-between text-xs text-muted-foreground">
              <span>
                {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, filtered.length)} / jami {filtered.length} ta
              </span>
              <div className="flex items-center gap-1.5">
                <Button
                  size="sm"
                  variant="outline"
                  className="h-8 px-2"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                >
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <span className="px-2 font-mono font-semibold text-foreground">
                  {page} / {totalPages}
                </span>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-8 px-2"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          )}
        </section>
      </div>

      <TransactionFormModal
        open={formOpen}
        onOpenChange={(o) => {
          setFormOpen(o);
          if (!o) setEditingTx(null);
        }}
        initialType={formType}
        editingTransaction={editingTx}
        onSaved={(tx, printAfter) => {
          if (printAfter) setReceiptTx(tx);
        }}
      />
      <TransactionDetailModal
        open={Boolean(detailTx)}
        onOpenChange={(o) => !o && setDetailTx(null)}
        transaction={detailTx}
        onPrint={(tx) => setReceiptTx(tx)}
        onEdit={(tx) => {
          setEditingTx(tx);
          setFormType(tx.type);
          setFormOpen(true);
        }}
      />
      <ReceiptPrintModal
        open={Boolean(receiptTx)}
        onOpenChange={(o) => !o && setReceiptTx(null)}
        transaction={receiptTx}
      />
    </AppShell>
  );
}
