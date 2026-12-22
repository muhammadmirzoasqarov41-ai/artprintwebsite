import type {
  AccountingSummary,
  PaymentMethod,
  PeriodComparison,
  PosTransaction,
} from '@/types';
import { toIntUzs } from '@/lib/currencyUtils';

/**
 * Maps payment method to accounting balance bucket:
 *  - 'cash' -> Naqd kassa
 *  - 'card' | 'bank' -> Bank / Karta hisobi
 */
export function getAccountBucket(method: PaymentMethod): 'cash' | 'bank' {
  return method === 'cash' ? 'cash' : 'bank';
}

/**
 * Computes exact integer UZS accounting summary.
 * Rules enforced:
 *  - Cancelled/reversed transactions are NEVER counted.
 *  - Internal transfers NEVER count as income or expense.
 *  - Cash and bank balances are calculated separately.
 *  - Every operation uses integer UZS (no floating point drift).
 */
export function computeAccountingSummary(
  transactions: PosTransaction[],
  openingCashBalance: number = 0,
  openingBankBalance: number = 0
): AccountingSummary {
  const openCash = toIntUzs(openingCashBalance);
  const openBank = toIntUzs(openingBankBalance);

  let totalIncome = 0;
  let totalExpense = 0;
  let cashIncome = 0;
  let cashExpense = 0;
  let cashTransferIn = 0;
  let cashTransferOut = 0;
  let bankIncome = 0;
  let bankExpense = 0;
  let bankTransferIn = 0;
  let bankTransferOut = 0;
  let confirmedCount = 0;
  let cancelledCount = 0;

  for (const tx of transactions) {
    if (tx.status === 'cancelled') {
      cancelledCount += 1;
      continue;
    }

    const amount = toIntUzs(tx.amount);
    if (amount <= 0) continue;

    confirmedCount += 1;
    const fromBucket = getAccountBucket(tx.paymentMethod);

    if (tx.type === 'income') {
      totalIncome += amount;
      if (fromBucket === 'cash') cashIncome += amount;
      else bankIncome += amount;
    } else if (tx.type === 'expense') {
      totalExpense += amount;
      if (fromBucket === 'cash') cashExpense += amount;
      else bankExpense += amount;
    } else if (tx.type === 'transfer' && tx.toPaymentMethod) {
      const toBucket = getAccountBucket(tx.toPaymentMethod);
      if (fromBucket !== toBucket) {
        if (fromBucket === 'cash') cashTransferOut += amount;
        else bankTransferOut += amount;
        if (toBucket === 'cash') cashTransferIn += amount;
        else bankTransferIn += amount;
      }
    }
  }

  const netProfit = totalIncome - totalExpense;
  const cashBalance = openCash + cashIncome - cashExpense + cashTransferIn - cashTransferOut;
  const bankBalance = openBank + bankIncome - bankExpense + bankTransferIn - bankTransferOut;

  return {
    totalIncome,
    totalExpense,
    netProfit,
    openingCashBalance: openCash,
    openingBankBalance: openBank,
    cashIncome,
    cashExpense,
    cashTransferIn,
    cashTransferOut,
    cashBalance,
    bankIncome,
    bankExpense,
    bankTransferIn,
    bankTransferOut,
    bankBalance,
    totalBalance: cashBalance + bankBalance,
    confirmedCount,
    cancelledCount,
  };
}

/**
 * Computes totals for a specific date range (excluding cancelled and transfers).
 */
export function computePeriodTotals(
  transactions: PosTransaction[],
  start: Date | null,
  end: Date | null
): { income: number; expense: number; profit: number } {
  let income = 0;
  let expense = 0;
  const startMs = start ? start.getTime() : null;
  const endMs = end ? end.getTime() : null;

  for (const tx of transactions) {
    if (tx.status === 'cancelled' || tx.type === 'transfer') continue;
    const ms = new Date(tx.date).getTime();
    if (startMs !== null && ms < startMs) continue;
    if (endMs !== null && ms > endMs) continue;
    const amt = toIntUzs(tx.amount);
    if (tx.type === 'income') income += amt;
    else if (tx.type === 'expense') expense += amt;
  }

  return { income, expense, profit: income - expense };
}

function deltaPct(current: number, previous: number): number | null {
  if (previous === 0) return null;
  return Math.round(((current - previous) / Math.abs(previous)) * 100);
}

export function computePeriodComparison(
  allTransactions: PosTransaction[],
  start: Date | null,
  end: Date | null,
  prevStart: Date | null,
  prevEnd: Date | null
): PeriodComparison {
  const cur = computePeriodTotals(allTransactions, start, end);
  if (!prevStart || !prevEnd) {
    return {
      currentIncome: cur.income,
      previousIncome: 0,
      incomeDeltaPct: null,
      currentExpense: cur.expense,
      previousExpense: 0,
      expenseDeltaPct: null,
      currentProfit: cur.profit,
      previousProfit: 0,
      profitDeltaPct: null,
    };
  }
  const prev = computePeriodTotals(allTransactions, prevStart, prevEnd);
  return {
    currentIncome: cur.income,
    previousIncome: prev.income,
    incomeDeltaPct: deltaPct(cur.income, prev.income),
    currentExpense: cur.expense,
    previousExpense: prev.expense,
    expenseDeltaPct: deltaPct(cur.expense, prev.expense),
    currentProfit: cur.profit,
    previousProfit: prev.profit,
    profitDeltaPct: deltaPct(cur.profit, prev.profit),
  };
}

/**
 * Generates a compact, readable ARTPRINT transaction ID (e.g. AP-261221-4821).
 */
export function generateTxNumber(dateInput: Date = new Date()): string {
  const y = String(dateInput.getFullYear()).slice(-2);
  const m = String(dateInput.getMonth() + 1).padStart(2, '0');
  const d = String(dateInput.getDate()).padStart(2, '0');
  const rand = String(Math.floor(1000 + Math.random() * 9000));
  return `AP-${y}${m}${d}-${rand}`;
}

export function isValidPaymentMethod(val: unknown): val is PaymentMethod {
  return val === 'cash' || val === 'card' || val === 'bank';
}
