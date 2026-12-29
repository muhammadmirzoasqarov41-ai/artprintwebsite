import type {
  AccountingSummary,
  CustomerDebtEntry,
  CustomerDebtSummary,
  DailySummary,
  EntryPaymentMethod,
  LedgerAggregate,
  LedgerCounters,
  PaymentMethod,
  PeriodComparison,
  PosTransaction,
  ReconciliationDiff,
  ReconciliationResult,
} from '@/types';
import { assertSafeIntUzs, safeAddIntUzs, toIntUzs } from '@/lib/currencyUtils';
import { toTashkentDateKey } from '@/lib/dateUtils';

export const LEDGER_SCHEMA_VERSION = 1;

export const LEDGER_COUNTER_FIELDS: ReadonlyArray<keyof LedgerCounters> = [
  'totalIncome',
  'totalExpense',
  'cashIncome',
  'cashExpense',
  'cashTransferIn',
  'cashTransferOut',
  'bankIncome',
  'bankExpense',
  'bankTransferIn',
  'bankTransferOut',
  'unclassifiedIncome',
  'unclassifiedExpense',
  'missingPaymentMethodCount',
  'confirmedCount',
  'cancelledCount',
  'totalCount',
] as const;

export type LedgerTxSnapshot = Pick<
  PosTransaction,
  'type' | 'status' | 'amount' | 'paymentMethod' | 'toPaymentMethod'
>;

export type DailySummaryDelta = Omit<DailySummary, 'businessId' | 'dateKey' | 'updatedAt'>;

/**
 * Maps payment method to accounting balance bucket:
 *  - 'cash' -> Naqd kassa
 *  - 'card' | 'bank' -> Karta / Bank hisobi
 *  - missing / invalid -> 'unclassified' (NEVER silently defaults to cash or card)
 */
export function getAccountBucket(method?: PaymentMethod | null): 'cash' | 'bank' | 'unclassified' {
  if (method === 'cash') return 'cash';
  if (method === 'card' || method === 'bank') return 'bank';
  return 'unclassified';
}

export function createEmptyLedgerCounters(): LedgerCounters {
  return {
    totalIncome: 0,
    totalExpense: 0,
    cashIncome: 0,
    cashExpense: 0,
    cashTransferIn: 0,
    cashTransferOut: 0,
    bankIncome: 0,
    bankExpense: 0,
    bankTransferIn: 0,
    bankTransferOut: 0,
    unclassifiedIncome: 0,
    unclassifiedExpense: 0,
    missingPaymentMethodCount: 0,
    confirmedCount: 0,
    cancelledCount: 0,
    totalCount: 0,
  };
}

export function createEmptyLedgerAggregate(
  businessId: string,
  nowIso: string = new Date().toISOString()
): LedgerAggregate {
  return {
    ...createEmptyLedgerCounters(),
    schemaVersion: LEDGER_SCHEMA_VERSION,
    businessId,
    updatedAt: nowIso,
  };
}

export function createEmptyDailySummary(
  businessId: string,
  dateKey: string,
  nowIso: string = new Date().toISOString()
): DailySummary {
  return {
    businessId,
    dateKey,
    totalIncome: 0,
    totalExpense: 0,
    cashIncome: 0,
    cashExpense: 0,
    bankIncome: 0,
    bankExpense: 0,
    cashTransferIn: 0,
    cashTransferOut: 0,
    bankTransferIn: 0,
    bankTransferOut: 0,
    unclassifiedIncome: 0,
    unclassifiedExpense: 0,
    missingPaymentMethodCount: 0,
    confirmedCount: 0,
    cancelledCount: 0,
    updatedAt: nowIso,
  };
}

/**
 * Safely reads integer counters from any persisted ledger document (backward-compatible).
 */
export function normalizeLedgerCounters(raw: Partial<LedgerCounters> | null | undefined): LedgerCounters {
  const c = createEmptyLedgerCounters();
  if (!raw) return c;
  for (const field of LEDGER_COUNTER_FIELDS) {
    c[field] = toIntUzs(raw[field]);
  }
  return c;
}

/**
 * Computes the EXACT integer delta contributed by a single transaction snapshot.
 * Rules enforced:
 *  - Cancelled transactions contribute 0 to all financial buckets and only increment cancelledCount.
 *  - Internal transfers NEVER contribute to totalIncome or totalExpense.
 *  - Same-bucket transfers (card <-> bank) contribute 0 to bucket transfer counters.
 *  - Missing/invalid paymentMethod is tracked in unclassifiedIncome/Expense & missingPaymentMethodCount
 *    (NEVER silently misclassified as cash or card).
 */
export function computeTransactionDelta(
  tx: LedgerTxSnapshot,
  options: { strict?: boolean } = {}
): LedgerCounters {
  const d = createEmptyLedgerCounters();
  d.totalCount = 1;

  if (tx.status === 'cancelled') {
    d.cancelledCount = 1;
    return d;
  }

  const amount = options.strict
    ? assertSafeIntUzs(tx.amount, { positive: true, label: 'Tranzaksiya summasi' })
    : toIntUzs(tx.amount);

  if (amount <= 0) {
    d.totalCount = 0;
    return d;
  }

  d.confirmedCount = 1;
  const fromBucket = getAccountBucket(tx.paymentMethod);
  if (fromBucket === 'unclassified') {
    d.missingPaymentMethodCount = 1;
  }

  if (tx.type === 'income') {
    d.totalIncome = amount;
    if (fromBucket === 'cash') d.cashIncome = amount;
    else if (fromBucket === 'bank') d.bankIncome = amount;
    else d.unclassifiedIncome = amount;
  } else if (tx.type === 'expense') {
    d.totalExpense = amount;
    if (fromBucket === 'cash') d.cashExpense = amount;
    else if (fromBucket === 'bank') d.bankExpense = amount;
    else d.unclassifiedExpense = amount;
  } else if (tx.type === 'transfer' && tx.toPaymentMethod && fromBucket !== 'unclassified') {
    const toBucket = getAccountBucket(tx.toPaymentMethod);
    if (toBucket !== 'unclassified' && fromBucket !== toBucket) {
      if (fromBucket === 'cash') d.cashTransferOut = amount;
      else d.bankTransferOut = amount;
      if (toBucket === 'cash') d.cashTransferIn = amount;
      else d.bankTransferIn = amount;
    }
  }

  return d;
}

/**
 * Computes the exact net delta when transitioning a transaction from `prevTx` to `nextTx`:
 *   delta = contribution(nextTx) - contribution(prevTx)
 * Correctly reverses the previous accounting effect and applies the new effect exactly once.
 */
export function computeTransitionDelta(
  prevTx: LedgerTxSnapshot | null,
  nextTx: LedgerTxSnapshot | null,
  options: { strict?: boolean } = {}
): LedgerCounters {
  const prev = prevTx ? computeTransactionDelta(prevTx, options) : createEmptyLedgerCounters();
  const next = nextTx ? computeTransactionDelta(nextTx, options) : createEmptyLedgerCounters();
  const diff = createEmptyLedgerCounters();
  for (const field of LEDGER_COUNTER_FIELDS) {
    diff[field] = safeAddIntUzs(next[field] ?? 0, -(prev[field] ?? 0));
  }
  return diff;
}

/**
 * Applies an integer delta vector onto existing counters without floating-point drift.
 */
export function applyLedgerDelta(
  base: Partial<LedgerCounters> | null | undefined,
  delta: LedgerCounters
): LedgerCounters {
  const cur = normalizeLedgerCounters(base);
  const out = createEmptyLedgerCounters();
  for (const field of LEDGER_COUNTER_FIELDS) {
    out[field] = safeAddIntUzs(cur[field] ?? 0, delta[field] ?? 0);
  }
  return out;
}

/**
 * Converts a LedgerCounters delta into a DailySummary delta.
 */
export function ledgerDeltaToDailyDelta(delta: LedgerCounters): DailySummaryDelta {
  return {
    totalIncome: delta.totalIncome,
    totalExpense: delta.totalExpense,
    cashIncome: delta.cashIncome,
    cashExpense: delta.cashExpense,
    bankIncome: delta.bankIncome,
    bankExpense: delta.bankExpense,
    cashTransferIn: delta.cashTransferIn,
    cashTransferOut: delta.cashTransferOut,
    bankTransferIn: delta.bankTransferIn,
    bankTransferOut: delta.bankTransferOut,
    unclassifiedIncome: delta.unclassifiedIncome ?? 0,
    unclassifiedExpense: delta.unclassifiedExpense ?? 0,
    missingPaymentMethodCount: delta.missingPaymentMethodCount ?? 0,
    confirmedCount: delta.confirmedCount,
    cancelledCount: delta.cancelledCount,
  };
}

/**
 * Applies a DailySummaryDelta onto an existing DailySummary document safely.
 */
export function applyDailySummaryDelta(
  base: Partial<DailySummary> | null | undefined,
  delta: DailySummaryDelta,
  businessId: string,
  dateKey: string,
  nowIso: string = new Date().toISOString()
): DailySummary {
  const cur = base ?? createEmptyDailySummary(businessId, dateKey, nowIso);
  return {
    businessId,
    dateKey,
    totalIncome: safeAddIntUzs(toIntUzs(cur.totalIncome), delta.totalIncome),
    totalExpense: safeAddIntUzs(toIntUzs(cur.totalExpense), delta.totalExpense),
    cashIncome: safeAddIntUzs(toIntUzs(cur.cashIncome), delta.cashIncome),
    cashExpense: safeAddIntUzs(toIntUzs(cur.cashExpense), delta.cashExpense),
    bankIncome: safeAddIntUzs(toIntUzs(cur.bankIncome), delta.bankIncome),
    bankExpense: safeAddIntUzs(toIntUzs(cur.bankExpense), delta.bankExpense),
    cashTransferIn: safeAddIntUzs(toIntUzs(cur.cashTransferIn), delta.cashTransferIn),
    cashTransferOut: safeAddIntUzs(toIntUzs(cur.cashTransferOut), delta.cashTransferOut),
    bankTransferIn: safeAddIntUzs(toIntUzs(cur.bankTransferIn), delta.bankTransferIn),
    bankTransferOut: safeAddIntUzs(toIntUzs(cur.bankTransferOut), delta.bankTransferOut),
    unclassifiedIncome: safeAddIntUzs(toIntUzs(cur.unclassifiedIncome), delta.unclassifiedIncome ?? 0),
    unclassifiedExpense: safeAddIntUzs(toIntUzs(cur.unclassifiedExpense), delta.unclassifiedExpense ?? 0),
    missingPaymentMethodCount: safeAddIntUzs(
      toIntUzs(cur.missingPaymentMethodCount),
      delta.missingPaymentMethodCount ?? 0
    ),
    confirmedCount: safeAddIntUzs(toIntUzs(cur.confirmedCount), delta.confirmedCount),
    cancelledCount: safeAddIntUzs(toIntUzs(cur.cancelledCount), delta.cancelledCount),
    updatedAt: nowIso,
  };
}

/**
 * O(1) constant-time accounting summary derived from the atomic ledger aggregate.
 * Independent of how many transaction documents are loaded in the browser.
 */
export function computeSummaryFromLedger(
  ledger: Partial<LedgerCounters> | null | undefined,
  openingCashBalance: number = 0,
  openingBankBalance: number = 0
): AccountingSummary {
  const openCash = toIntUzs(openingCashBalance);
  const openBank = toIntUzs(openingBankBalance);
  const c = normalizeLedgerCounters(ledger);

  const netProfit = safeAddIntUzs(c.totalIncome, -c.totalExpense);
  const cashBalance = safeAddIntUzs(
    safeAddIntUzs(openCash, safeAddIntUzs(c.cashIncome, -c.cashExpense)),
    safeAddIntUzs(c.cashTransferIn, -c.cashTransferOut)
  );
  const bankBalance = safeAddIntUzs(
    safeAddIntUzs(openBank, safeAddIntUzs(c.bankIncome, -c.bankExpense)),
    safeAddIntUzs(c.bankTransferIn, -c.bankTransferOut)
  );

  return {
    totalIncome: c.totalIncome,
    totalExpense: c.totalExpense,
    netProfit,
    openingCashBalance: openCash,
    openingBankBalance: openBank,
    cashIncome: c.cashIncome,
    cashExpense: c.cashExpense,
    cashTransferIn: c.cashTransferIn,
    cashTransferOut: c.cashTransferOut,
    cashBalance,
    bankIncome: c.bankIncome,
    bankExpense: c.bankExpense,
    bankTransferIn: c.bankTransferIn,
    bankTransferOut: c.bankTransferOut,
    bankBalance,
    totalBalance: safeAddIntUzs(cashBalance, bankBalance),
    unclassifiedIncome: c.unclassifiedIncome ?? 0,
    unclassifiedExpense: c.unclassifiedExpense ?? 0,
    missingPaymentMethodCount: c.missingPaymentMethodCount ?? 0,
    confirmedCount: c.confirmedCount,
    cancelledCount: c.cancelledCount,
  };
}

/**
 * Computes exact integer UZS ledger counters by replaying all provided transactions.
 */
export function computeLedgerCountersFromTransactions(
  transactions: ReadonlyArray<LedgerTxSnapshot>
): LedgerCounters {
  let acc = createEmptyLedgerCounters();
  for (const tx of transactions) {
    const delta = computeTransactionDelta(tx);
    acc = applyLedgerDelta(acc, delta);
  }
  return acc;
}

/**
 * Computes exact integer UZS accounting summary from an array of transactions.
 * Preserved for reconciliation, reporting, legacy fallback, and unit tests.
 */
export function computeAccountingSummary(
  transactions: PosTransaction[],
  openingCashBalance: number = 0,
  openingBankBalance: number = 0
): AccountingSummary {
  const counters = computeLedgerCountersFromTransactions(transactions);
  return computeSummaryFromLedger(counters, openingCashBalance, openingBankBalance);
}

/**
 * Compares pre-aggregated expected ledger counters against a stored LedgerAggregate.
 * Allows streaming cursor-based reconciliation without holding all transactions in RAM.
 */
export function compareLedgerCounters(
  expected: LedgerCounters,
  storedAggregate: Partial<LedgerCounters> | null | undefined,
  transactionCount: number,
  checkedAt: string = new Date().toISOString()
): ReconciliationResult {
  const actual = normalizeLedgerCounters(storedAggregate);
  const diffs: ReconciliationDiff[] = [];

  for (const field of LEDGER_COUNTER_FIELDS) {
    const exp = expected[field] ?? 0;
    const act = actual[field] ?? 0;
    const delta = safeAddIntUzs(exp, -act);
    if (delta !== 0) {
      diffs.push({
        field,
        expected: exp,
        actual: act,
        delta,
      });
    }
  }

  return {
    matches: diffs.length === 0,
    transactionCount,
    expected,
    actual,
    diffs,
    checkedAt,
  };
}

/**
 * Reconciles a stored LedgerAggregate against the full underlying transaction ledger.
 */
export function reconcileLedgerAggregate(
  transactions: ReadonlyArray<LedgerTxSnapshot>,
  storedAggregate: Partial<LedgerCounters> | null | undefined,
  checkedAt: string = new Date().toISOString()
): ReconciliationResult {
  const expected = computeLedgerCountersFromTransactions(transactions);
  return compareLedgerCounters(expected, storedAggregate, transactions.length, checkedAt);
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
    if (Number.isNaN(ms)) continue;
    if (startMs !== null && ms < startMs) continue;
    if (endMs !== null && ms > endMs) continue;
    const amt = toIntUzs(tx.amount);
    if (amt <= 0) continue;
    if (tx.type === 'income') income = safeAddIntUzs(income, amt);
    else if (tx.type === 'expense') expense = safeAddIntUzs(expense, amt);
  }

  return { income, expense, profit: safeAddIntUzs(income, -expense) };
}

/**
 * Computes period totals directly from pre-aggregated DailySummary documents (O(days)).
 */
export function computePeriodTotalsFromDailySummaries(
  summaries: ReadonlyArray<DailySummary>,
  startKey: string | null,
  endKey: string | null
): { income: number; expense: number; profit: number; confirmedCount: number } {
  let income = 0;
  let expense = 0;
  let confirmedCount = 0;

  for (const s of summaries) {
    if (startKey && s.dateKey < startKey) continue;
    if (endKey && s.dateKey > endKey) continue;
    income = safeAddIntUzs(income, toIntUzs(s.totalIncome));
    expense = safeAddIntUzs(expense, toIntUzs(s.totalExpense));
    confirmedCount = safeAddIntUzs(confirmedCount, toIntUzs(s.confirmedCount));
  }

  return { income, expense, profit: safeAddIntUzs(income, -expense), confirmedCount };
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

export function computePeriodComparisonFromDailySummaries(
  summaries: ReadonlyArray<DailySummary>,
  startKey: string | null,
  endKey: string | null,
  prevStartKey: string | null,
  prevEndKey: string | null
): PeriodComparison {
  const cur = computePeriodTotalsFromDailySummaries(summaries, startKey, endKey);
  if (!prevStartKey || !prevEndKey) {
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
  const prev = computePeriodTotalsFromDailySummaries(summaries, prevStartKey, prevEndKey);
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
 * Computes exact customer debt balance from underlying debt entries.
 * Formula:
 *   debtBalance = (totalDebt + adjustmentsIncrease) - (totalPaid + adjustmentsDecrease)
 * Positive balance = customer owes ARTPRINT money.
 * Negative balance = customer has advance/overpayment credit.
 */
export function computeCustomerDebtSummary(
  entries: ReadonlyArray<
    Pick<CustomerDebtEntry, 'type' | 'status' | 'amount' | 'adjustmentDirection'>
  >
): CustomerDebtSummary {
  let totalDebt = 0;
  let totalPaid = 0;
  let adjustmentsIncrease = 0;
  let adjustmentsDecrease = 0;
  let confirmedCount = 0;
  let cancelledCount = 0;

  for (const entry of entries) {
    if (entry.status === 'cancelled') {
      cancelledCount += 1;
      continue;
    }
    const amt = toIntUzs(entry.amount);
    if (amt <= 0) continue;
    confirmedCount += 1;

    if (entry.type === 'debt') {
      totalDebt = safeAddIntUzs(totalDebt, amt);
    } else if (entry.type === 'payment') {
      totalPaid = safeAddIntUzs(totalPaid, amt);
    } else if (entry.type === 'adjustment') {
      if (entry.adjustmentDirection === 'decrease') {
        adjustmentsDecrease = safeAddIntUzs(adjustmentsDecrease, amt);
      } else {
        adjustmentsIncrease = safeAddIntUzs(adjustmentsIncrease, amt);
      }
    }
  }

  const debtBalance = safeAddIntUzs(
    safeAddIntUzs(totalDebt, adjustmentsIncrease),
    -safeAddIntUzs(totalPaid, adjustmentsDecrease)
  );

  return {
    totalDebt,
    totalPaid,
    adjustmentsIncrease,
    adjustmentsDecrease,
    debtBalance,
    confirmedCount,
    cancelledCount,
  };
}

/**
 * Computes signed delta to apply to Customer aggregate debt fields for a single entry.
 */
export function computeCustomerDebtEntryDelta(
  entry: Pick<CustomerDebtEntry, 'type' | 'status' | 'amount' | 'adjustmentDirection'>,
  options: { strict?: boolean } = {}
): { totalDebt: number; totalPaid: number; debtBalance: number; debtEntryCount: number } {
  if (entry.status === 'cancelled') {
    return { totalDebt: 0, totalPaid: 0, debtBalance: 0, debtEntryCount: 1 };
  }
  const amt = options.strict
    ? assertSafeIntUzs(entry.amount, { positive: true, label: 'Qarz summasi' })
    : toIntUzs(entry.amount);
  if (amt <= 0) {
    return { totalDebt: 0, totalPaid: 0, debtBalance: 0, debtEntryCount: 0 };
  }
  if (entry.type === 'debt') {
    return { totalDebt: amt, totalPaid: 0, debtBalance: amt, debtEntryCount: 1 };
  }
  if (entry.type === 'payment') {
    return { totalDebt: 0, totalPaid: amt, debtBalance: -amt, debtEntryCount: 1 };
  }
  const isDecrease = entry.adjustmentDirection === 'decrease';
  return {
    totalDebt: 0,
    totalPaid: 0,
    debtBalance: isDecrease ? -amt : amt,
    debtEntryCount: 1,
  };
}

/**
 * Generates a compact, collision-resistant ARTPRINT transaction ID in Asia/Tashkent time.
 * Example: AP-261229-A7F92C
 */
export function generateTxNumber(dateInput: Date = new Date()): string {
  const dateKey = toTashkentDateKey(dateInput); // YYYY-MM-DD (Asia/Tashkent)
  const compactDate = dateKey.slice(2).replace(/-/g, ''); // YYMMDD
  const alphabet = '0123456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  let suffix = '';
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(6);
    globalThis.crypto.getRandomValues(bytes);
    for (let i = 0; i < bytes.length; i += 1) {
      suffix += alphabet[bytes[i] % alphabet.length];
    }
  } else {
    suffix = Math.floor(Math.random() * 1_679_616)
      .toString(36)
      .toUpperCase()
      .padStart(4, '0');
  }
  return `AP-${compactDate}-${suffix}`;
}

/**
 * Generates a deterministic idempotency key for client financial write retries.
 */
export function generateIdempotencyKey(prefix = 'op'): string {
  const safePrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 12) || 'op';
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.randomUUID === 'function') {
    return `${safePrefix}_${globalThis.crypto.randomUUID().replace(/-/g, '')}`;
  }
  return `${safePrefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
}

export function isValidPaymentMethod(val: unknown): val is PaymentMethod {
  return val === 'cash' || val === 'card' || val === 'bank';
}

export function isValidEntryPaymentMethod(val: unknown): val is EntryPaymentMethod {
  return val === 'cash' || val === 'card';
}
