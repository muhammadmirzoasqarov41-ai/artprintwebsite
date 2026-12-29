import { safeAddIntUzs, toIntUzs } from '@/lib/currencyUtils';
import {
  formatDateTimeUz,
  formatDateUz,
  getMonthLabelUz,
  shiftDateKey,
  tashkentEndOfDay,
  tashkentStartOfDay,
  TASHKENT_TZ,
  toTashkentDateKey,
} from '@/lib/dateUtils';
import {
  MISSING_PAYMENT_METHOD_LABEL,
  TRANSACTION_TYPE_LABELS,
  type PaymentMethod,
  type PosTransaction,
} from '@/types';

export type ReportPeriodId =
  | 'today'
  | 'yesterday'
  | 'last_7_days'
  | 'this_week'
  | 'last_week'
  | 'this_month'
  | 'last_month'
  | 'this_year'
  | 'all'
  | 'custom';

export interface ReportPeriodOption {
  id: ReportPeriodId;
  label: string;
}

export const REPORT_PERIOD_OPTIONS: ReadonlyArray<ReportPeriodOption> = [
  { id: 'today', label: 'Bugungi kun' },
  { id: 'yesterday', label: 'Kechagi kun' },
  { id: 'last_7_days', label: 'Oxirgi 7 kun' },
  { id: 'this_week', label: 'Joriy hafta' },
  { id: 'last_week', label: 'O‘tgan hafta' },
  { id: 'this_month', label: 'Joriy oy' },
  { id: 'last_month', label: 'O‘tgan oy' },
  { id: 'this_year', label: 'Joriy yil' },
  { id: 'all', label: 'Barcha davr' },
  { id: 'custom', label: 'Ixtiyoriy sana oralig‘i' },
];

export interface ResolvedReportPeriod {
  id: ReportPeriodId;
  label: string;
  startKey: string;
  endKey: string;
  startMs: number | null;
  endMs: number | null;
  startIso?: string;
  endIso?: string;
}

function getMondayKey(dateKey: string): string {
  const mid = new Date(`${dateKey}T12:00:00+05:00`);
  const wdShort = new Intl.DateTimeFormat('en-US', {
    timeZone: TASHKENT_TZ,
    weekday: 'short',
  }).format(mid);
  const offsetMap: Record<string, number> = {
    Mon: 0,
    Tue: 1,
    Wed: 2,
    Thu: 3,
    Fri: 4,
    Sat: 5,
    Sun: 6,
  };
  return shiftDateKey(dateKey, -(offsetMap[wdShort] ?? 0));
}

function formatKeyRangeUz(startKey: string, endKey: string): string {
  if (!startKey && !endKey) return 'Barcha davr';
  if (startKey === endKey) return formatDateUz(`${startKey}T12:00:00+05:00`);
  return `${formatDateUz(`${startKey}T12:00:00+05:00`)} — ${formatDateUz(`${endKey}T12:00:00+05:00`)}`;
}

/**
 * Resolves any of the 10 financial report periods strictly in Asia/Tashkent timezone.
 */
export function resolveReportPeriodRange(
  id: ReportPeriodId,
  customStart?: string,
  customEnd?: string,
  now: Date = new Date()
): ResolvedReportPeriod {
  const todayKey = toTashkentDateKey(now);

  let startKey = todayKey;
  let endKey = todayKey;

  if (id === 'all') {
    return {
      id,
      label: 'Barcha davr (birinchi tranzaksiyadan hozirgacha)',
      startKey: '',
      endKey: '',
      startMs: null,
      endMs: null,
    };
  }

  if (id === 'today') {
    startKey = todayKey;
    endKey = todayKey;
  } else if (id === 'yesterday') {
    startKey = shiftDateKey(todayKey, -1);
    endKey = startKey;
  } else if (id === 'last_7_days') {
    startKey = shiftDateKey(todayKey, -6);
    endKey = todayKey;
  } else if (id === 'this_week') {
    startKey = getMondayKey(todayKey);
    endKey = shiftDateKey(startKey, 6);
  } else if (id === 'last_week') {
    const thisMon = getMondayKey(todayKey);
    startKey = shiftDateKey(thisMon, -7);
    endKey = shiftDateKey(thisMon, -1);
  } else if (id === 'this_month') {
    const [y, m] = todayKey.split('-').map(Number);
    const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
    startKey = `${y}-${String(m).padStart(2, '0')}-01`;
    endKey = `${y}-${String(m).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
  } else if (id === 'last_month') {
    const [y, m] = todayKey.split('-').map(Number);
    const prevMonth = m === 1 ? 12 : m - 1;
    const prevYear = m === 1 ? y - 1 : y;
    const lastDay = new Date(Date.UTC(prevYear, prevMonth, 0)).getUTCDate();
    startKey = `${prevYear}-${String(prevMonth).padStart(2, '0')}-01`;
    endKey = `${prevYear}-${String(prevMonth).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
  } else if (id === 'this_year') {
    const [y] = todayKey.split('-').map(Number);
    startKey = `${y}-01-01`;
    endKey = `${y}-12-31`;
  } else {
    // custom
    const rawStart = (customStart || '').trim() || todayKey;
    const rawEnd = (customEnd || '').trim() || rawStart;
    startKey = rawStart <= rawEnd ? rawStart : rawEnd;
    endKey = rawStart <= rawEnd ? rawEnd : rawStart;
  }

  const startDate = tashkentStartOfDay(startKey);
  const endDate = tashkentEndOfDay(endKey);
  const optionLabel = REPORT_PERIOD_OPTIONS.find((o) => o.id === id)?.label ?? 'Davr';

  return {
    id,
    label: id === 'custom' ? formatKeyRangeUz(startKey, endKey) : `${optionLabel} (${formatKeyRangeUz(startKey, endKey)})`,
    startKey,
    endKey,
    startMs: startDate.getTime(),
    endMs: endDate.getTime(),
    startIso: startDate.toISOString(),
    endIso: endDate.toISOString(),
  };
}

function toShortPaymentAccountLabel(method?: PaymentMethod | null): string {
  if (method === 'cash') return 'Naqd';
  if (method === 'card') return 'Karta';
  if (method === 'bank') return 'Karta (bank)';
  return MISSING_PAYMENT_METHOD_LABEL;
}

function getMethodBucket(method?: PaymentMethod | null): 'cash' | 'card' | 'missing' {
  if (method === 'cash') return 'cash';
  if (method === 'card' || method === 'bank') return 'card';
  return 'missing';
}

export interface FinancialReportTxRow {
  dateTime: string;
  txNumber: string;
  category: string;
  description: string;
  amount: number;
  paymentMethodLabel: string;
}

export interface FinancialReportTransferRow {
  dateTime: string;
  txNumber: string;
  fromAccountLabel: string;
  toAccountLabel: string;
  amount: number;
  description: string;
}

export interface FinancialReportCancelledRow {
  dateTime: string;
  txNumber: string;
  typeLabel: string;
  amount: number;
  reason: string;
}

export interface FinancialReportBreakdownRow {
  key: string;
  label: string;
  income: number;
  expense: number;
  net: number;
  transfers: number;
}

export interface FinancialReportSummary {
  totalIncome: number;
  totalExpense: number;
  netResult: number;
  cashIncome: number;
  cashExpense: number;
  cashTransferIn: number;
  cashTransferOut: number;
  cashNetFlow: number;
  cardIncome: number;
  cardExpense: number;
  cardTransferIn: number;
  cardTransferOut: number;
  cardNetFlow: number;
  unclassifiedIncome: number;
  unclassifiedExpense: number;
  missingPaymentMethodCount: number;
  legacyBankCount: number;
  totalTransfers: number;
  transferCount: number;
  activeCount: number;
  cancelledCount: number;
}

export interface FinancialReportData {
  title: string;
  periodId: ReportPeriodId;
  periodLabel: string;
  startKey: string;
  endKey: string;
  generatedAt: string;
  breakdownMode: 'daily' | 'monthly';
  summary: FinancialReportSummary;
  breakdown: FinancialReportBreakdownRow[];
  incomes: FinancialReportTxRow[];
  expenses: FinancialReportTxRow[];
  transfers: FinancialReportTransferRow[];
  cancelled: FinancialReportCancelledRow[];
}

/**
 * Builds a complete, PII-free financial report dataset (ONLY income, expense, transfer,
 * cancelled records, and overall cash/card balances — NO customer, debt, or employee PII).
 */
export function buildFinancialReportData(
  transactions: ReadonlyArray<PosTransaction>,
  period: ResolvedReportPeriod,
  now: Date = new Date()
): FinancialReportData {
  const filtered = transactions
    .filter((tx) => {
      const ms = new Date(tx.date).getTime();
      if (Number.isNaN(ms)) return false;
      if (period.startMs !== null && ms < period.startMs) return false;
      if (period.endMs !== null && ms > period.endMs) return false;
      return true;
    })
    .slice()
    .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

  let totalIncome = 0;
  let totalExpense = 0;
  let cashIncome = 0;
  let cashExpense = 0;
  let cashTransferIn = 0;
  let cashTransferOut = 0;
  let cardIncome = 0;
  let cardExpense = 0;
  let cardTransferIn = 0;
  let cardTransferOut = 0;
  let unclassifiedIncome = 0;
  let unclassifiedExpense = 0;
  let missingPaymentMethodCount = 0;
  let legacyBankCount = 0;
  let totalTransfers = 0;
  let transferCount = 0;
  let activeCount = 0;
  let cancelledCount = 0;

  const incomes: FinancialReportTxRow[] = [];
  const expenses: FinancialReportTxRow[] = [];
  const transfers: FinancialReportTransferRow[] = [];
  const cancelled: FinancialReportCancelledRow[] = [];

  let effectiveStartKey = period.startKey;
  let effectiveEndKey = period.endKey;
  if (period.id === 'all' && filtered.length > 0) {
    effectiveStartKey = toTashkentDateKey(filtered[0].date);
    effectiveEndKey = toTashkentDateKey(filtered[filtered.length - 1].date);
  }

  let spanDays = 1;
  if (effectiveStartKey && effectiveEndKey) {
    spanDays =
      Math.round(
        (tashkentStartOfDay(effectiveEndKey).getTime() -
          tashkentStartOfDay(effectiveStartKey).getTime()) /
          86_400_000
      ) + 1;
  }
  const breakdownMode: 'daily' | 'monthly' = spanDays > 62 ? 'monthly' : 'daily';
  const breakdownMap = new Map<
    string,
    { label: string; income: number; expense: number; transfers: number }
  >();

  for (const tx of filtered) {
    const amt = toIntUzs(tx.amount);
    const dt = formatDateTimeUz(tx.date);
    const safeDesc = (tx.description || '').trim();

    if (tx.status === 'cancelled') {
      cancelledCount += 1;
      cancelled.push({
        dateTime: dt,
        txNumber: tx.txNumber,
        typeLabel: TRANSACTION_TYPE_LABELS[tx.type],
        amount: amt,
        reason: (tx.cancelledReason || '').trim() || '—',
      });
      continue;
    }

    if (amt <= 0) continue;
    activeCount += 1;

    const dayKey = toTashkentDateKey(tx.date);
    const bucketKey = breakdownMode === 'monthly' ? dayKey.slice(0, 7) : dayKey;
    const bucketLabel =
      breakdownMode === 'monthly'
        ? getMonthLabelUz(bucketKey)
        : formatDateUz(`${dayKey}T12:00:00+05:00`);
    const curBucket = breakdownMap.get(bucketKey) ?? {
      label: bucketLabel,
      income: 0,
      expense: 0,
      transfers: 0,
    };

    const fromBucket = getMethodBucket(tx.paymentMethod);
    if (fromBucket === 'missing') missingPaymentMethodCount += 1;
    if (tx.paymentMethod === 'bank') legacyBankCount += 1;

    if (tx.type === 'income') {
      totalIncome = safeAddIntUzs(totalIncome, amt);
      curBucket.income = safeAddIntUzs(curBucket.income, amt);
      if (fromBucket === 'cash') cashIncome = safeAddIntUzs(cashIncome, amt);
      else if (fromBucket === 'card') cardIncome = safeAddIntUzs(cardIncome, amt);
      else unclassifiedIncome = safeAddIntUzs(unclassifiedIncome, amt);

      incomes.push({
        dateTime: dt,
        txNumber: tx.txNumber,
        category: tx.category,
        description: safeDesc || '—',
        amount: amt,
        paymentMethodLabel: toShortPaymentAccountLabel(tx.paymentMethod),
      });
    } else if (tx.type === 'expense') {
      totalExpense = safeAddIntUzs(totalExpense, amt);
      curBucket.expense = safeAddIntUzs(curBucket.expense, amt);
      if (fromBucket === 'cash') cashExpense = safeAddIntUzs(cashExpense, amt);
      else if (fromBucket === 'card') cardExpense = safeAddIntUzs(cardExpense, amt);
      else unclassifiedExpense = safeAddIntUzs(unclassifiedExpense, amt);

      expenses.push({
        dateTime: dt,
        txNumber: tx.txNumber,
        category: tx.category,
        description: safeDesc || '—',
        amount: amt,
        paymentMethodLabel: toShortPaymentAccountLabel(tx.paymentMethod),
      });
    } else if (tx.type === 'transfer') {
      totalTransfers = safeAddIntUzs(totalTransfers, amt);
      transferCount += 1;
      curBucket.transfers = safeAddIntUzs(curBucket.transfers, amt);

      const toBucket = getMethodBucket(tx.toPaymentMethod);
      if (tx.toPaymentMethod === 'bank') legacyBankCount += 1;
      if (fromBucket !== 'missing' && toBucket !== 'missing' && fromBucket !== toBucket) {
        if (fromBucket === 'cash') cashTransferOut = safeAddIntUzs(cashTransferOut, amt);
        else cardTransferOut = safeAddIntUzs(cardTransferOut, amt);
        if (toBucket === 'cash') cashTransferIn = safeAddIntUzs(cashTransferIn, amt);
        else cardTransferIn = safeAddIntUzs(cardTransferIn, amt);
      }

      transfers.push({
        dateTime: dt,
        txNumber: tx.txNumber,
        fromAccountLabel: toShortPaymentAccountLabel(tx.paymentMethod),
        toAccountLabel: toShortPaymentAccountLabel(tx.toPaymentMethod),
        amount: amt,
        description: safeDesc || '—',
      });
    }

    breakdownMap.set(bucketKey, curBucket);
  }

  const netResult = safeAddIntUzs(totalIncome, -totalExpense);
  const cashNetFlow = safeAddIntUzs(
    safeAddIntUzs(cashIncome, -cashExpense),
    safeAddIntUzs(cashTransferIn, -cashTransferOut)
  );
  const cardNetFlow = safeAddIntUzs(
    safeAddIntUzs(cardIncome, -cardExpense),
    safeAddIntUzs(cardTransferIn, -cardTransferOut)
  );

  const breakdown: FinancialReportBreakdownRow[] = Array.from(breakdownMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, v]) => ({
      key,
      label: v.label,
      income: v.income,
      expense: v.expense,
      net: safeAddIntUzs(v.income, -v.expense),
      transfers: v.transfers,
    }));

  const periodLabel =
    period.id === 'all' && effectiveStartKey && effectiveEndKey
      ? `Barcha davr (${formatKeyRangeUz(effectiveStartKey, effectiveEndKey)})`
      : period.label;

  return {
    title: 'ARTPRINT CRM',
    periodId: period.id,
    periodLabel,
    startKey: effectiveStartKey,
    endKey: effectiveEndKey,
    generatedAt: formatDateTimeUz(now),
    breakdownMode,
    summary: {
      totalIncome,
      totalExpense,
      netResult,
      cashIncome,
      cashExpense,
      cashTransferIn,
      cashTransferOut,
      cashNetFlow,
      cardIncome,
      cardExpense,
      cardTransferIn,
      cardTransferOut,
      cardNetFlow,
      unclassifiedIncome,
      unclassifiedExpense,
      missingPaymentMethodCount,
      legacyBankCount,
      totalTransfers,
      transferCount,
      activeCount,
      cancelledCount,
    },
    breakdown,
    incomes,
    expenses,
    transfers,
    cancelled,
  };
}

export function buildFinancialReportFilename(ext: 'xlsx' | 'pdf', now: Date = new Date()): string {
  return `ARTPRINT_Kirim_Chiqim_${toTashkentDateKey(now)}.${ext}`;
}
