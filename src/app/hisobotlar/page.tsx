"use client";

import * as React from 'react';
import { FileSpreadsheet, Printer, Loader2 } from 'lucide-react';
import { AppShell } from '@/components/pos/AppShell';
import { AccessDenied } from '@/components/pos/AccessDenied';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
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
  tashkentEndOfDay,
  tashkentStartOfDay,
  toTashkentDateKey,
} from '@/lib/dateUtils';
import { exportSummaryRowsToExcel } from '@/lib/exportPosUtils';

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
  const {
    transactions,
    customers,
    summary,
    hasMoreTransactions,
    fetchRangeTransactions,
    canViewFullFinance,
  } = usePosData();
  const { success, info } = useAlert();

  const [tab, setTab] = React.useState<ReportTab>('pnl');
  const [dateFrom, setDateFrom] = React.useState(shiftDateKey(toTashkentDateKey(), -30));
  const [dateTo, setDateTo] = React.useState(toTashkentDateKey());
  const [fullRangeTxs, setFullRangeTxs] = React.useState<PosTransaction[] | null>(null);
  const [loadingRange, setLoadingRange] = React.useState(false);

  React.useEffect(() => {
    setFullRangeTxs(null);
  }, [dateFrom, dateTo]);

  const sourceTransactions = fullRangeTxs ?? transactions;

  const activeTxs = React.useMemo(() => {
    const rawFrom = dateFrom && dateTo && dateFrom > dateTo ? dateTo : dateFrom;
    const rawTo = dateFrom && dateTo && dateFrom > dateTo ? dateFrom : dateTo;
    const sMs = rawFrom ? tashkentStartOfDay(rawFrom).getTime() : null;
    const eMs = rawTo ? tashkentEndOfDay(rawTo).getTime() : null;
    return sourceTransactions.filter((tx) => {
      if (tx.status === 'cancelled' || tx.type === 'transfer') return false;
      const ms = new Date(tx.date).getTime();
      if (sMs !== null && ms < sMs) return false;
      if (eMs !== null && ms > eMs) return false;
      return true;
    });
  }, [sourceTransactions, dateFrom, dateTo]);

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

  const handleLoadFullRange = async () => {
    const rawFrom = dateFrom && dateTo && dateFrom > dateTo ? dateTo : dateFrom;
    const rawTo = dateFrom && dateTo && dateFrom > dateTo ? dateFrom : dateTo;
    const startIso = rawFrom ? tashkentStartOfDay(rawFrom).toISOString() : undefined;
    const endIso = rawTo ? tashkentEndOfDay(rawTo).toISOString() : undefined;
    setLoadingRange(true);
    try {
      const list = await fetchRangeTransactions(startIso, endIso);
      setFullRangeTxs(list);
      success(`${list.length.toLocaleString('ru-RU')} ta tranzaksiya to'liq davr bo'yicha yuklandi.`, 'Tayyor');
    } finally {
      setLoadingRange(false);
    }
  };

  const totals = React.useMemo(() => {
    let income = 0;
    let expense = 0;
    for (const tx of activeTxs) {
      if (tx.type === 'income') income += toIntUzs(tx.amount);
      else if (tx.type === 'expense') expense += toIntUzs(tx.amount);
    }
    return { income, expense, profit: income - expense };
  }, [activeTxs]);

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

  const handleExport = async () => {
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
      rows = [
        { "Ko'rsatkich": 'Jami kirim', 'Summa (UZS)': totals.income },
        { "Ko'rsatkich": 'Jami chiqim', 'Summa (UZS)': totals.expense },
        { "Ko'rsatkich": 'Sof foyda', 'Summa (UZS)': totals.profit },
        { "Ko'rsatkich": 'Joriy naqd kassa balansi', 'Summa (UZS)': summary.cashBalance },
        { "Ko'rsatkich": 'Joriy bank/karta balansi', 'Summa (UZS)': summary.bankBalance },
        { "Ko'rsatkich": 'Jami mijoz qarzlari', 'Summa (UZS)': totalDebtBalance },
      ];
    }
    if (rows.length === 0) {
      info("Eksport uchun ma'lumot yo'q.", "Ma'lumot yo'q");
      return;
    }
    await exportSummaryRowsToExcel(rows, 'Hisobot', `artprint-hisobot-${tab}`);
    success("Hisobot Excel faylga yuklandi.", 'Tayyor');
  };

  const handlePrint = () => {
    document.body.classList.add('print-report-mode');
    window.print();
    setTimeout(() => {
      document.body.classList.remove('print-report-mode');
    }, 500);
  };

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
        <div className="no-print flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={handleExport} className="h-9 gap-1.5 text-xs">
            <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
            Excel eksport
          </Button>
          <Button variant="outline" size="sm" onClick={handlePrint} className="h-9 gap-1.5 text-xs">
            <Printer className="h-4 w-4" />
            Chop etish
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        {/* Controls */}
        <div className="no-print bg-card border border-border rounded-xl shadow-sm p-4 space-y-3">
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

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-muted-foreground">Sana oralig&apos;i:</span>
              <Input
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                className="h-9 w-36 text-xs"
              />
              <span className="text-xs text-muted-foreground">—</span>
              <Input
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                className="h-9 w-36 text-xs"
              />
            </div>

            {hasMoreTransactions && tab !== 'debts' && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={loadingRange}
                onClick={() => void handleLoadFullRange()}
                className="h-9 text-xs gap-1.5"
              >
                {loadingRange && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                {fullRangeTxs
                  ? `To'liq yuklangan (${fullRangeTxs.length.toLocaleString('ru-RU')} ta)`
                  : "To'liq davrni yuklash"}
              </Button>
            )}
          </div>
          {hasMoreTransactions && !fullRangeTxs && tab !== 'debts' && (
            <p className="text-[11px] text-amber-600 dark:text-amber-400">
              Eslatma: hozircha oxirgi yuklangan {transactions.length} ta yozuv ko&apos;rsatilmoqda. Yillik yoki uzoq davr uchun &quot;To&apos;liq davrni yuklash&quot; tugmasini bosing.
            </p>
          )}
        </div>

        {/* Summary KPI Strip */}
        <div className="print-report-area grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-card border border-border rounded-xl p-4 shadow-sm">
            <div className="text-xs font-medium text-muted-foreground">Jami kirim</div>
            <div className="text-xl font-bold font-mono tabular-nums text-emerald-600 mt-1">
              {formatUzs(totals.income)}
            </div>
          </div>
          <div className="bg-card border border-border rounded-xl p-4 shadow-sm">
            <div className="text-xs font-medium text-muted-foreground">Jami chiqim</div>
            <div className="text-xl font-bold font-mono tabular-nums text-red-600 mt-1">
              {formatUzs(totals.expense)}
            </div>
          </div>
          <div className="bg-card border border-border rounded-xl p-4 shadow-sm">
            <div className="text-xs font-medium text-muted-foreground">Sof foyda</div>
            <div
              className={`text-xl font-bold font-mono tabular-nums mt-1 ${
                totals.profit < 0 ? 'text-red-600' : 'text-foreground'
              }`}
            >
              {formatUzs(totals.profit)}
            </div>
          </div>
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
