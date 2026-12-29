"use client";

import * as React from 'react';
import {
  FileSpreadsheet,
  FileDown,
  Printer,
  Loader2,
  RefreshCw,
  AlertTriangle,
} from 'lucide-react';
import { AppShell } from '@/components/pos/AppShell';
import { AccessDenied } from '@/components/pos/AccessDenied';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuth } from '@/contexts/AuthContext';
import { usePosData } from '@/contexts/PosDataContext';
import { useAlert } from '@/contexts/AlertContext';
import {
  MISSING_PAYMENT_METHOD_LABEL,
  PAYMENT_METHOD_LABELS,
  type PosTransaction,
} from '@/types';
import { formatUzs, toIntUzs } from '@/lib/currencyUtils';
import {
  formatDateUz,
  getMonthLabelUz,
  shiftDateKey,
  toTashkentDateKey,
} from '@/lib/dateUtils';
import { exportSummaryRowsToExcel } from '@/lib/exportPosUtils';
import { scanAllTransactions } from '@/lib/ledgerService';
import {
  buildFinancialReportData,
  REPORT_PERIOD_OPTIONS,
  resolveReportPeriodRange,
  type ReportPeriodId,
} from '@/lib/financialReport';
import {
  exportFinancialReportToExcel,
  exportFinancialReportToPdf,
} from '@/lib/financialReportExport';

type ReportTab = 'daily' | 'weekly' | 'monthly' | 'yearly' | 'pnl' | 'categories' | 'methods' | 'debts';

const REPORT_TABS: ReadonlyArray<{ id: ReportTab; label: string }> = [
  { id: 'daily', label: 'Kunlik' },
  { id: 'weekly', label: 'Haftalik' },
  { id: 'monthly', label: 'Oylik' },
  { id: 'yearly', label: 'Yillik' },
  { id: 'pnl', label: 'Foyda va zarar' },
  { id: 'categories', label: "Toifalar bo'yicha xarajatlar" },
  { id: 'methods', label: "To'lov usullari" },
  { id: 'debts', label: 'Mijoz qarzlari' },
];

export default function ReportsPage() {
  const { businessId } = useAuth();
  const {
    transactions,
    customers,
    summary,
    hasMoreTransactions,
    canViewFullFinance,
  } = usePosData();
  const { success, info, error: showError } = useAlert();

  const initialPeriod = React.useMemo(() => resolveReportPeriodRange('this_month'), []);
  const [periodId, setPeriodId] = React.useState<ReportPeriodId>('this_month');
  const [dateFrom, setDateFrom] = React.useState(initialPeriod.startKey);
  const [dateTo, setDateTo] = React.useState(initialPeriod.endKey);
  const [tab, setTab] = React.useState<ReportTab>('pnl');

  const [fullRangeTxs, setFullRangeTxs] = React.useState<PosTransaction[] | null>(null);
  const [loadingRange, setLoadingRange] = React.useState(false);
  const [loadedCount, setLoadedCount] = React.useState(0);
  const [exportingFormat, setExportingFormat] = React.useState<'xlsx' | 'pdf' | null>(null);
  const [reportError, setReportError] = React.useState<string | null>(null);

  const resolvedPeriod = React.useMemo(
    () => resolveReportPeriodRange(periodId, dateFrom, dateTo),
    [periodId, dateFrom, dateTo]
  );

  // Reset cached full-range snapshot whenever selected range changes
  React.useEffect(() => {
    setFullRangeTxs(null);
    setReportError(null);
  }, [periodId, dateFrom, dateTo]);

  const handlePeriodChange = (nextId: ReportPeriodId) => {
    setPeriodId(nextId);
    const nextRange = resolveReportPeriodRange(nextId, dateFrom, dateTo);
    setDateFrom(nextRange.startKey);
    setDateTo(nextRange.endKey);
  };

  const handleDateFromChange = (val: string) => {
    setPeriodId('custom');
    setDateFrom(val);
  };

  const handleDateToChange = (val: string) => {
    setPeriodId('custom');
    setDateTo(val);
  };

  const loadCompletePeriod = React.useCallback(async (): Promise<PosTransaction[]> => {
    if (!businessId) {
      throw new Error("Biznes identifikatori topilmadi. Qayta tizimga kiring.");
    }
    setLoadingRange(true);
    setLoadedCount(0);
    setReportError(null);
    try {
      const list = await scanAllTransactions(businessId, {
        startIso: resolvedPeriod.startIso,
        endIso: resolvedPeriod.endIso,
        failIfTruncated: true,
        onProgress: (count) => setLoadedCount(count),
      });
      setFullRangeTxs(list);
      return list;
    } catch (err: unknown) {
      const msg =
        err instanceof Error && err.message
          ? err.message
          : "Hisobot ma'lumotlarini yuklashda xatolik yuz berdi.";
      setReportError(msg);
      throw new Error(msg);
    } finally {
      setLoadingRange(false);
    }
  }, [businessId, resolvedPeriod.startIso, resolvedPeriod.endIso]);

  const handleRefreshReport = async () => {
    try {
      const list = await loadCompletePeriod();
      success(
        `${list.length.toLocaleString('ru-RU')} ta tranzaksiya to'liq davr bo'yicha yangilandi.`,
        'Tayyor'
      );
    } catch (err: unknown) {
      showError(
        err instanceof Error ? err.message : "Hisobotni yangilab bo'lmadi.",
        'Xatolik'
      );
    }
  };

  const handleDownloadFullExcel = async () => {
    if (exportingFormat || loadingRange) return;
    setExportingFormat('xlsx');
    setReportError(null);
    try {
      const txs =
        fullRangeTxs !== null
          ? fullRangeTxs
          : hasMoreTransactions || periodId === 'all'
            ? await loadCompletePeriod()
            : transactions;
      const reportData = buildFinancialReportData(txs, resolvedPeriod);
      const filename = await exportFinancialReportToExcel(reportData);
      success(`Excel hisobot yuklandi: ${filename}`, 'Tayyor');
    } catch (err: unknown) {
      const msg =
        err instanceof Error && err.message
          ? err.message
          : "Excel hisobotni yaratishda xatolik yuz berdi.";
      setReportError(msg);
      showError(msg, 'Xatolik');
    } finally {
      setExportingFormat(null);
    }
  };

  const handleDownloadFullPdf = async () => {
    if (exportingFormat || loadingRange) return;
    setExportingFormat('pdf');
    setReportError(null);
    try {
      const txs =
        fullRangeTxs !== null
          ? fullRangeTxs
          : hasMoreTransactions || periodId === 'all'
            ? await loadCompletePeriod()
            : transactions;
      const reportData = buildFinancialReportData(txs, resolvedPeriod);
      const filename = await exportFinancialReportToPdf(reportData);
      success(`PDF hisobot yuklandi: ${filename}`, 'Tayyor');
    } catch (err: unknown) {
      const msg =
        err instanceof Error && err.message
          ? err.message
          : "PDF hisobotni yaratishda xatolik yuz berdi.";
      setReportError(msg);
      showError(msg, 'Xatolik');
    } finally {
      setExportingFormat(null);
    }
  };

  const sourceTransactions = fullRangeTxs ?? transactions;

  const financialReport = React.useMemo(
    () => buildFinancialReportData(sourceTransactions, resolvedPeriod),
    [sourceTransactions, resolvedPeriod]
  );

  const activeTxs = React.useMemo(() => {
    return sourceTransactions.filter((tx) => {
      if (tx.status === 'cancelled' || tx.type === 'transfer') return false;
      const ms = new Date(tx.date).getTime();
      if (Number.isNaN(ms)) return false;
      if (resolvedPeriod.startMs !== null && ms < resolvedPeriod.startMs) return false;
      if (resolvedPeriod.endMs !== null && ms > resolvedPeriod.endMs) return false;
      return true;
    });
  }, [sourceTransactions, resolvedPeriod.startMs, resolvedPeriod.endMs]);

  const debtRows = React.useMemo(() => {
    return customers
      .map((c) => ({
        id: c.id,
        name: c.name,
        phone: c.phone || '—',
        totalDebt: toIntUzs(c.totalDebt),
        totalPaid: toIntUzs(c.totalPaid),
        debtBalance: toIntUzs(c.debtBalance),
      }))
      .filter((c) => c.totalDebt > 0 || c.totalPaid > 0 || c.debtBalance !== 0)
      .sort((a, b) => b.debtBalance - a.debtBalance);
  }, [customers]);

  const totalDebtBalance = React.useMemo(
    () => debtRows.reduce((acc, r) => acc + Math.max(0, r.debtBalance), 0),
    [debtRows]
  );

  const totals = React.useMemo(
    () => ({
      income: financialReport.summary.totalIncome,
      expense: financialReport.summary.totalExpense,
      profit: financialReport.summary.netResult,
    }),
    [financialReport.summary]
  );

  const periodRows = React.useMemo(() => {
    const bucket = new Map<string, { label: string; income: number; expense: number }>();

    for (const tx of activeTxs) {
      const keyDay = toTashkentDateKey(tx.date);
      let k = keyDay;
      let label = formatDateUz(`${keyDay}T12:00:00+05:00`);

      if (tab === 'weekly') {
        const d = new Date(`${keyDay}T12:00:00+05:00`);
        const day = d.getUTCDay();
        const diff = day === 0 ? -6 : 1 - day;
        const monKey = shiftDateKey(keyDay, diff);
        const sunKey = shiftDateKey(monKey, 6);
        k = monKey;
        label = `${formatDateUz(`${monKey}T12:00:00+05:00`)} — ${formatDateUz(`${sunKey}T12:00:00+05:00`)}`;
      } else if (tab === 'monthly') {
        k = keyDay.slice(0, 7);
        label = getMonthLabelUz(k);
      } else if (tab === 'yearly') {
        k = keyDay.slice(0, 4);
        label = `${k}-yil`;
      }

      const cur = bucket.get(k) || { label, income: 0, expense: 0 };
      if (tx.type === 'income') cur.income += toIntUzs(tx.amount);
      else if (tx.type === 'expense') cur.expense += toIntUzs(tx.amount);
      bucket.set(k, cur);
    }

    return Array.from(bucket.entries())
      .sort(([a], [b]) => b.localeCompare(a))
      .map(([, v]) => ({ ...v, profit: v.income - v.expense }));
  }, [activeTxs, tab]);

  const expenseCategoryRows = React.useMemo(() => {
    const map = new Map<string, { amount: number; count: number }>();
    for (const tx of activeTxs) {
      if (tx.type !== 'expense') continue;
      const cur = map.get(tx.category) || { amount: 0, count: 0 };
      cur.amount += toIntUzs(tx.amount);
      cur.count += 1;
      map.set(tx.category, cur);
    }
    return Array.from(map.entries())
      .sort((a, b) => b[1].amount - a[1].amount)
      .map(([category, meta]) => ({
        category,
        amount: meta.amount,
        count: meta.count,
        share: totals.expense > 0 ? Math.round((meta.amount / totals.expense) * 100) : 0,
      }));
  }, [activeTxs, totals.expense]);

  const incomeCategoryRows = React.useMemo(() => {
    const map = new Map<string, { amount: number; count: number }>();
    for (const tx of activeTxs) {
      if (tx.type !== 'income') continue;
      const cur = map.get(tx.category) || { amount: 0, count: 0 };
      cur.amount += toIntUzs(tx.amount);
      cur.count += 1;
      map.set(tx.category, cur);
    }
    return Array.from(map.entries())
      .sort((a, b) => b[1].amount - a[1].amount)
      .map(([category, meta]) => ({
        category,
        amount: meta.amount,
        count: meta.count,
        share: totals.income > 0 ? Math.round((meta.amount / totals.income) * 100) : 0,
      }));
  }, [activeTxs, totals.income]);

  const paymentMethodRows = React.useMemo(() => {
    const keys: Array<'cash' | 'card' | 'bank' | 'missing'> = ['cash', 'card', 'bank', 'missing'];
    return keys
      .map((m) => {
        let income = 0;
        let expense = 0;
        let count = 0;
        for (const tx of activeTxs) {
          const txKey = tx.paymentMethod ?? 'missing';
          if (txKey !== m) continue;
          count += 1;
          if (tx.type === 'income') income += toIntUzs(tx.amount);
          else if (tx.type === 'expense') expense += toIntUzs(tx.amount);
        }
        return {
          method: m,
          label: m === 'missing' ? MISSING_PAYMENT_METHOD_LABEL : PAYMENT_METHOD_LABELS[m],
          income,
          expense,
          net: income - expense,
          count,
        };
      })
      .filter((row) => row.method === 'cash' || row.method === 'card' || row.count > 0);
  }, [activeTxs]);

  const handleExportCurrentTab = async () => {
    let rows: Array<Record<string, string | number>> = [];
    if (tab === 'daily' || tab === 'weekly' || tab === 'monthly' || tab === 'yearly') {
      rows = periodRows.map((r) => ({
        Davr: r.label,
        'Kirim (UZS)': r.income,
        'Chiqim (UZS)': r.expense,
        'Sof foyda (UZS)': r.profit,
      }));
    } else if (tab === 'categories') {
      rows = expenseCategoryRows.map((r) => ({
        Toifa: r.category,
        'Yozuvlar soni': r.count,
        'Summa (UZS)': r.amount,
        'Ulush (%)': r.share,
      }));
    } else if (tab === 'methods') {
      rows = paymentMethodRows.map((r) => ({
        "To'lov usuli": r.label,
        'Yozuvlar soni': r.count,
        'Kirim (UZS)': r.income,
        'Chiqim (UZS)': r.expense,
        'Sof farq (UZS)': r.net,
      }));
    } else if (tab === 'debts') {
      rows = debtRows.map((r) => ({
        Mijoz: r.name,
        Telefon: r.phone,
        'Jami qarz (UZS)': r.totalDebt,
        "To'langan (UZS)": r.totalPaid,
        "Qarz qoldig'i (UZS)": r.debtBalance,
      }));
    } else {
      await handleDownloadFullExcel();
      return;
    }
    if (rows.length === 0) {
      info("Eksport uchun ma'lumot yo'q.", "Ma'lumot yo'q");
      return;
    }
    await exportSummaryRowsToExcel(rows, 'Hisobot', `artprint-hisobot-${tab}`);
    success("Jadval Excel faylga yuklandi.", 'Tayyor');
  };

  const handlePrint = () => {
    document.body.classList.add('print-report-mode');
    window.print();
    setTimeout(() => {
      document.body.classList.remove('print-report-mode');
    }, 500);
  };

  const busy = loadingRange || exportingFormat !== null;
  const rs = financialReport.summary;

  if (!canViewFullFinance) {
    return (
      <AppShell title="Hisobotlar">
        <AccessDenied message="Moliyaviy hisobotlarni faqat Boss va Super Admin ko'rishi mumkin." />
      </AppShell>
    );
  }

  return (
    <AppShell
      title="Hisobotlar"
      headerActions={
        <div className="no-print flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={busy}
            onClick={() => void handleDownloadFullExcel()}
            className="h-9 gap-1.5 text-xs"
          >
            {exportingFormat === 'xlsx' ? (
              <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />
            ) : (
              <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
            )}
            Excel yuklab olish
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={busy}
            onClick={() => void handleDownloadFullPdf()}
            className="h-9 gap-1.5 text-xs"
          >
            {exportingFormat === 'pdf' ? (
              <Loader2 className="h-4 w-4 animate-spin text-red-600" />
            ) : (
              <FileDown className="h-4 w-4 text-red-600" />
            )}
            PDF yuklab olish
          </Button>
          <Button variant="outline" size="sm" onClick={handlePrint} className="h-9 gap-1.5 text-xs">
            <Printer className="h-4 w-4" />
            Chop etish
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        {/* Financial Report Export & Period Controls */}
        <div className="no-print bg-card border border-border rounded-xl shadow-sm p-4 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-foreground">
                Kirim va chiqim hisoboti (Excel &amp; PDF)
              </h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                Davr: <strong className="text-foreground">{financialReport.periodLabel}</strong> · Vaqt zonasi: Asia/Tashkent. Faylda faqat kirim, chiqim, transfer va bekor qilingan operatsiyalar bo&apos;ladi.
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={busy}
              onClick={() => void handleRefreshReport()}
              className="h-9 text-xs gap-1.5"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loadingRange ? 'animate-spin' : ''}`} />
              Hisobotni yangilash
            </Button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
            <div className="space-y-1.5">
              <Label htmlFor="report-period" className="text-xs text-muted-foreground">
                Davrni tanlash
              </Label>
              <select
                id="report-period"
                value={periodId}
                onChange={(e) => handlePeriodChange(e.target.value as ReportPeriodId)}
                disabled={busy}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-xs shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:opacity-50"
              >
                {REPORT_PERIOD_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="report-date-from" className="text-xs text-muted-foreground">
                Boshlanish sanasi
              </Label>
              <Input
                id="report-date-from"
                type="date"
                value={dateFrom}
                onChange={(e) => handleDateFromChange(e.target.value)}
                disabled={busy}
                className="h-9 text-xs"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="report-date-to" className="text-xs text-muted-foreground">
                Tugash sanasi
              </Label>
              <Input
                id="report-date-to"
                type="date"
                value={dateTo}
                onChange={(e) => handleDateToChange(e.target.value)}
                disabled={busy}
                className="h-9 text-xs"
              />
            </div>

            <div className="flex items-center gap-2">
              <Button
                type="button"
                size="sm"
                disabled={busy}
                onClick={() => void handleDownloadFullExcel()}
                className="h-9 flex-1 text-xs gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white"
              >
                {exportingFormat === 'xlsx' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <FileSpreadsheet className="h-3.5 w-3.5" />
                )}
                Excel (.xlsx)
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={busy}
                onClick={() => void handleDownloadFullPdf()}
                className="h-9 flex-1 text-xs gap-1.5 bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:hover:bg-slate-200 dark:text-slate-900 text-white"
              >
                {exportingFormat === 'pdf' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <FileDown className="h-3.5 w-3.5" />
                )}
                PDF (.pdf)
              </Button>
            </div>
          </div>

          {loadingRange && (
            <div className="flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50/70 px-3 py-2 text-xs text-blue-800 dark:border-blue-900 dark:bg-blue-950/40 dark:text-blue-200">
              <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
              <span>
                To&apos;liq davr tranzaksiyalari yuklanmoqda...{' '}
                {loadedCount > 0 ? `(${loadedCount.toLocaleString('ru-RU')} ta)` : ''}
              </span>
            </div>
          )}

          {reportError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50/80 px-3 py-2 text-xs text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200"
            >
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{reportError}</span>
            </div>
          )}

          {!loadingRange && !reportError && (hasMoreTransactions || periodId === 'all') && !fullRangeTxs && (
            <p className="text-[11px] text-amber-600 dark:text-amber-400">
              Eslatma: ekranda hozircha oxirgi yuklangan {transactions.length.toLocaleString('ru-RU')} ta yozuv ko&apos;rsatilmoqda. Excel/PDF yuklab olish yoki &quot;Hisobotni yangilash&quot; tugmasi bosilganda barcha tranzaksiyalar to&apos;liq yuklanadi.
            </p>
          )}
          {fullRangeTxs && !loadingRange && (
            <p className="text-[11px] text-emerald-600 dark:text-emerald-400">
              To&apos;liq davr yuklangan: {fullRangeTxs.length.toLocaleString('ru-RU')} ta tranzaksiya (pagination yo&apos;qotishsiz).
            </p>
          )}
        </div>

        {/* Summary KPI Strip */}
        <div className="print-report-area grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="bg-card border border-border rounded-xl p-4 shadow-sm">
            <div className="text-xs font-medium text-muted-foreground">Jami kirim</div>
            <div className="text-xl font-bold font-mono tabular-nums text-emerald-600 mt-1">
              {formatUzs(rs.totalIncome)}
            </div>
            <div className="text-[11px] text-muted-foreground mt-1 font-mono">
              Naqd: {formatUzs(rs.cashIncome)} · Karta: {formatUzs(rs.cardIncome)}
            </div>
          </div>
          <div className="bg-card border border-border rounded-xl p-4 shadow-sm">
            <div className="text-xs font-medium text-muted-foreground">Jami chiqim</div>
            <div className="text-xl font-bold font-mono tabular-nums text-red-600 mt-1">
              {formatUzs(rs.totalExpense)}
            </div>
            <div className="text-[11px] text-muted-foreground mt-1 font-mono">
              Naqd: {formatUzs(rs.cashExpense)} · Karta: {formatUzs(rs.cardExpense)}
            </div>
          </div>
          <div className="bg-card border border-border rounded-xl p-4 shadow-sm">
            <div className="text-xs font-medium text-muted-foreground">Sof moliyaviy natija</div>
            <div
              className={`text-xl font-bold font-mono tabular-nums mt-1 ${
                rs.netResult < 0 ? 'text-red-600' : 'text-foreground'
              }`}
            >
              {formatUzs(rs.netResult)}
            </div>
            <div className="text-[11px] text-muted-foreground mt-1">
              Kirim − chiqim (transferlarsiz)
            </div>
          </div>
          <div className="bg-card border border-border rounded-xl p-4 shadow-sm">
            <div className="text-xs font-medium text-muted-foreground">Transfer va holat</div>
            <div className="text-xl font-bold font-mono tabular-nums text-blue-600 mt-1">
              {formatUzs(rs.totalTransfers)}
            </div>
            <div className="text-[11px] text-muted-foreground mt-1">
              Faol: {rs.activeCount} ta · Bekor: {rs.cancelledCount} ta
            </div>
          </div>
        </div>

        {/* Existing Detailed Tabs */}
        <div className="no-print bg-card border border-border rounded-xl shadow-sm p-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-muted rounded-lg w-fit max-w-full overflow-x-auto">
            {REPORT_TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                  tab === t.id
                    ? 'bg-card text-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
          {tab !== 'pnl' && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void handleExportCurrentTab()}
              className="h-8 text-xs gap-1.5"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
              Joriy jadval (.xlsx)
            </Button>
          )}
        </div>

        {/* Report Body */}
        <section className="print-report-area bg-card border border-border rounded-xl shadow-sm overflow-hidden">
          {(tab === 'daily' || tab === 'weekly' || tab === 'monthly' || tab === 'yearly') && (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border bg-muted/40 text-left text-xs font-semibold text-muted-foreground">
                    <th className="py-3 px-4">Davr</th>
                    <th className="py-3 px-4 text-right">Kirim</th>
                    <th className="py-3 px-4 text-right">Chiqim</th>
                    <th className="py-3 px-4 text-right">Sof foyda</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {periodRows.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-10 text-center text-muted-foreground">
                        Tanlangan davr uchun ma&apos;lumot topilmadi.
                      </td>
                    </tr>
                  ) : (
                    periodRows.map((row) => (
                      <tr key={row.label} className="hover:bg-muted/30">
                        <td className="py-3 px-4 font-medium">{row.label}</td>
                        <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums text-emerald-600">
                          {formatUzs(row.income)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums text-red-600">
                          {formatUzs(row.expense)}
                        </td>
                        <td
                          className={`py-3 px-4 text-right font-mono font-bold tabular-nums ${
                            row.profit < 0 ? 'text-red-600' : 'text-foreground'
                          }`}
                        >
                          {formatUzs(row.profit)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}

          {tab === 'pnl' && (
            <div className="p-5 grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div>
                <h3 className="text-sm font-bold text-emerald-700 dark:text-emerald-400 mb-3">
                  Kirimlar tarkibi
                </h3>
                <div className="divide-y divide-border border border-border rounded-lg">
                  {incomeCategoryRows.length === 0 ? (
                    <div className="p-4 text-xs text-muted-foreground text-center">Kirim yo&apos;q</div>
                  ) : (
                    incomeCategoryRows.map((r) => (
                      <div key={r.category} className="px-4 py-2.5 flex items-center justify-between text-sm">
                        <span>{r.category} <span className="text-xs text-muted-foreground">({r.share}%)</span></span>
                        <span className="font-mono font-semibold tabular-nums text-emerald-600">{formatUzs(r.amount)}</span>
                      </div>
                    ))
                  )}
                  <div className="px-4 py-3 flex items-center justify-between bg-muted/40 font-bold text-sm">
                    <span>Jami kirim</span>
                    <span className="font-mono tabular-nums text-emerald-600">{formatUzs(totals.income)}</span>
                  </div>
                </div>
              </div>

              <div>
                <h3 className="text-sm font-bold text-red-700 dark:text-red-400 mb-3">
                  Xarajatlar tarkibi
                </h3>
                <div className="divide-y divide-border border border-border rounded-lg">
                  {expenseCategoryRows.length === 0 ? (
                    <div className="p-4 text-xs text-muted-foreground text-center">Chiqim yo&apos;q</div>
                  ) : (
                    expenseCategoryRows.map((r) => (
                      <div key={r.category} className="px-4 py-2.5 flex items-center justify-between text-sm">
                        <span>{r.category} <span className="text-xs text-muted-foreground">({r.share}%)</span></span>
                        <span className="font-mono font-semibold tabular-nums text-red-600">{formatUzs(r.amount)}</span>
                      </div>
                    ))
                  )}
                  <div className="px-4 py-3 flex items-center justify-between bg-muted/40 font-bold text-sm">
                    <span>Jami chiqim</span>
                    <span className="font-mono tabular-nums text-red-600">{formatUzs(totals.expense)}</span>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-2 pt-3 border-t border-border flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs text-muted-foreground">
                  Joriy balans (boshlang&apos;ich qoldiq + kirim − chiqim + o&apos;tkazmalar): Naqd{' '}
                  <strong className="font-mono text-foreground">{formatUzs(summary.cashBalance)}</strong> · Karta/Bank{' '}
                  <strong className="font-mono text-foreground">{formatUzs(summary.bankBalance)}</strong>
                  {summary.missingPaymentMethodCount > 0 && (
                    <span className="ml-2 text-amber-600 dark:text-amber-400 font-medium">
                      · To&apos;lov turi ko&apos;rsatilmagan: {summary.missingPaymentMethodCount} ta
                    </span>
                  )}
                </div>
                <div className="text-base font-bold">
                  Sof foyda:{' '}
                  <span className={`font-mono tabular-nums ${totals.profit < 0 ? 'text-red-600' : 'text-emerald-600'}`}>
                    {formatUzs(totals.profit)}
                  </span>
                </div>
              </div>
            </div>
          )}

          {tab === 'categories' && (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border bg-muted/40 text-left text-xs font-semibold text-muted-foreground">
                    <th className="py-3 px-4">Xarajat toifasi</th>
                    <th className="py-3 px-4 text-right">Yozuvlar soni</th>
                    <th className="py-3 px-4 text-right">Ulush</th>
                    <th className="py-3 px-4 text-right">Summa</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {expenseCategoryRows.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-10 text-center text-muted-foreground">
                        Tanlangan davrda xarajatlar yo&apos;q.
                      </td>
                    </tr>
                  ) : (
                    expenseCategoryRows.map((row) => (
                      <tr key={row.category} className="hover:bg-muted/30">
                        <td className="py-3 px-4 font-medium">{row.category}</td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-muted-foreground">{row.count}</td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-muted-foreground">{row.share}%</td>
                        <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums text-red-600">
                          {formatUzs(row.amount)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}

          {tab === 'methods' && (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border bg-muted/40 text-left text-xs font-semibold text-muted-foreground">
                    <th className="py-3 px-4">To&apos;lov usuli</th>
                    <th className="py-3 px-4 text-right">Yozuvlar</th>
                    <th className="py-3 px-4 text-right">Kirim</th>
                    <th className="py-3 px-4 text-right">Chiqim</th>
                    <th className="py-3 px-4 text-right">Sof farq</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {paymentMethodRows.map((row) => (
                    <tr key={row.method} className="hover:bg-muted/30">
                      <td className="py-3 px-4 font-medium">{row.label}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-muted-foreground">{row.count}</td>
                      <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums text-emerald-600">
                        {formatUzs(row.income)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums text-red-600">
                        {formatUzs(row.expense)}
                      </td>
                      <td className={`py-3 px-4 text-right font-mono font-bold tabular-nums ${row.net < 0 ? 'text-red-600' : 'text-foreground'}`}>
                        {formatUzs(row.net)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {tab === 'debts' && (
            <div className="overflow-x-auto">
              <div className="px-4 py-3 border-b border-border bg-muted/20 flex items-center justify-between text-xs">
                <span className="text-muted-foreground">Qarz tarixi mavjud mijozlar: {debtRows.length} ta</span>
                <span className="font-mono font-bold text-red-600">
                  Jami qarzdorlik: {formatUzs(totalDebtBalance)}
                </span>
              </div>
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border bg-muted/40 text-left text-xs font-semibold text-muted-foreground">
                    <th className="py-3 px-4">Mijoz</th>
                    <th className="py-3 px-4">Telefon</th>
                    <th className="py-3 px-4 text-right">Jami qarz</th>
                    <th className="py-3 px-4 text-right">To&apos;langan</th>
                    <th className="py-3 px-4 text-right">Qoldiq</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {debtRows.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-10 text-center text-muted-foreground">
                        Hozircha mijoz qarzlari qayd etilmagan.
                      </td>
                    </tr>
                  ) : (
                    debtRows.map((row) => (
                      <tr key={row.id} className="hover:bg-muted/30">
                        <td className="py-3 px-4 font-medium">{row.name}</td>
                        <td className="py-3 px-4 font-mono text-xs text-muted-foreground">{row.phone}</td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-foreground">
                          {formatUzs(row.totalDebt)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-emerald-600">
                          {formatUzs(row.totalPaid)}
                        </td>
                        <td className={`py-3 px-4 text-right font-mono font-bold tabular-nums ${row.debtBalance > 0 ? 'text-red-600' : 'text-emerald-600'}`}>
                          {formatUzs(row.debtBalance)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </AppShell>
  );
}
