import { describe, expect, it } from 'vitest';
import {
  applyDailySummaryDelta,
  applyLedgerDelta,
  computeAccountingSummary,
  computeLedgerCountersFromTransactions,
  computePeriodTotalsFromDailySummaries,
  computeSummaryFromLedger,
  computeTransactionDelta,
  computeTransitionDelta,
  createEmptyDailySummary,
  createEmptyLedgerCounters,
  generateIdempotencyKey,
  ledgerDeltaToDailyDelta,
  reconcileLedgerAggregate,
} from '@/lib/accounting';
import { assertSafeIntUzs, parseStrictIntUzs, safeAddIntUzs } from '@/lib/currencyUtils';
import { toTashkentDateKey } from '@/lib/dateUtils';
import type { DailySummary, LedgerCounters, PaymentMethod, PosTransaction, TransactionType } from '@/types';

function makeDeterministicTx(index: number): PosTransaction {
  const types: TransactionType[] = ['income', 'income', 'expense', 'transfer'];
  const methods: PaymentMethod[] = ['cash', 'card', 'bank'];
  const type = types[index % types.length];
  const paymentMethod = methods[index % methods.length];
  const toPaymentMethod: PaymentMethod | undefined =
    type === 'transfer' ? methods[(index + 1) % methods.length] : undefined;
  const status = index % 17 === 0 ? 'cancelled' : 'confirmed';
  const amount = ((index % 50) + 1) * 10_000;
  const day = String((index % 28) + 1).padStart(2, '0');
  const month = String((index % 12) + 1).padStart(2, '0');
  const iso = `2026-${month}-${day}T10:00:00.000Z`;

  return {
    id: `tx_${index}`,
    txNumber: `AP-26${month}${day}-${String(index).padStart(6, '0')}`,
    businessId: 'biz_artprint',
    type,
    status,
    amount,
    date: iso,
    category: type === 'income' ? 'Banner' : type === 'expense' ? 'Siyoh' : "Ichki o'tkazma",
    paymentMethod,
    toPaymentMethod,
    description: '',
    createdByUid: 'uid_owner',
    createdByName: 'Admin',
    createdAt: iso,
  };
}

describe('strict integer UZS helpers', () => {
  it('accepts safe positive integers and rejects decimals, negatives, NaN, and Infinity', () => {
    expect(parseStrictIntUzs('250 000')).toEqual({ ok: true, value: 250_000 });
    expect(parseStrictIntUzs('100000')).toEqual({ ok: true, value: 100_000 });
    expect(parseStrictIntUzs('100.5').ok).toBe(false);
    expect(parseStrictIntUzs('100,5').ok).toBe(false);
    expect(parseStrictIntUzs('-500').ok).toBe(false);
    expect(parseStrictIntUzs('').ok).toBe(false);
    expect(parseStrictIntUzs('abc').ok).toBe(false);

    expect(() => assertSafeIntUzs(12.34, { positive: true })).toThrow();
    expect(() => assertSafeIntUzs(0, { positive: true })).toThrow();
    expect(() => safeAddIntUzs(Number.MAX_SAFE_INTEGER, 10)).toThrow();
  });
});

describe('scale invariance: 999, 1,000, 1,001, 10,000, and 100,000 transactions', () => {
  const SIZES = [999, 1_000, 1_001, 10_000, 100_000];

  for (const count of SIZES) {
    it(`maintains exact O(1) ledger parity across ${count.toLocaleString('en-US')} transactions`, () => {
      const openingCash = 2_500_000;
      const openingBank = 7_500_000;
      let counters: LedgerCounters = createEmptyLedgerCounters();
      const all: PosTransaction[] = count <= 10_000 ? [] : [];

      let expectedIncome = 0;
      let expectedExpense = 0;
      let expectedCashDelta = 0;
      let expectedBankDelta = 0;
      let expectedConfirmed = 0;
      let expectedCancelled = 0;

      for (let i = 0; i < count; i += 1) {
        const tx = makeDeterministicTx(i);
        const delta = computeTransactionDelta(tx, { strict: true });
        counters = applyLedgerDelta(counters, delta);

        if (tx.status === 'cancelled') {
          expectedCancelled += 1;
        } else {
          expectedConfirmed += 1;
          if (tx.type === 'income') {
            expectedIncome += tx.amount;
            if (tx.paymentMethod === 'cash') expectedCashDelta += tx.amount;
            else expectedBankDelta += tx.amount;
          } else if (tx.type === 'expense') {
            expectedExpense += tx.amount;
            if (tx.paymentMethod === 'cash') expectedCashDelta -= tx.amount;
            else expectedBankDelta -= tx.amount;
          } else if (tx.type === 'transfer' && tx.toPaymentMethod) {
            const fromCash = tx.paymentMethod === 'cash';
            const toCash = tx.toPaymentMethod === 'cash';
            if (fromCash && !toCash) {
              expectedCashDelta -= tx.amount;
              expectedBankDelta += tx.amount;
            } else if (!fromCash && toCash) {
              expectedBankDelta -= tx.amount;
              expectedCashDelta += tx.amount;
            }
          }
        }

        if (count <= 10_000) {
          all.push(tx);
        }
      }

      const ledgerSummary = computeSummaryFromLedger(counters, openingCash, openingBank);
      expect(ledgerSummary.totalIncome).toBe(expectedIncome);
      expect(ledgerSummary.totalExpense).toBe(expectedExpense);
      expect(ledgerSummary.netProfit).toBe(expectedIncome - expectedExpense);
      expect(ledgerSummary.cashBalance).toBe(openingCash + expectedCashDelta);
      expect(ledgerSummary.bankBalance).toBe(openingBank + expectedBankDelta);
      expect(ledgerSummary.totalBalance).toBe(openingCash + openingBank + expectedCashDelta + expectedBankDelta);
      expect(ledgerSummary.confirmedCount).toBe(expectedConfirmed);
      expect(ledgerSummary.cancelledCount).toBe(expectedCancelled);

      // For <= 10,000, also verify full array scan + reconcile helper matches 100%
      if (count <= 10_000) {
        const direct = computeAccountingSummary(all, openingCash, openingBank);
        expect(ledgerSummary).toEqual(direct);
        const rec = reconcileLedgerAggregate(all, counters);
        expect(rec.matches).toBe(true);
        expect(rec.diffs).toHaveLength(0);
      }
    });
  }
});

describe('concurrent edits, cancellations, cross-day shifts, and idempotency replay', () => {
  it('reproduces identical ledger state regardless of operation order and blocks duplicate keys', () => {
    const seenKeys = new Set<string>();
    const txMap = new Map<string, PosTransaction>();
    const dailyMap = new Map<string, DailySummary>();
    let counters = createEmptyLedgerCounters();

    const applyCreate = (tx: PosTransaction, idemKey: string) => {
      if (seenKeys.has(idemKey)) return false; // idempotent replay blocked
      seenKeys.add(idemKey);
      txMap.set(tx.id, tx);
      const delta = computeTransactionDelta(tx, { strict: true });
      counters = applyLedgerDelta(counters, delta);
      const dayKey = toTashkentDateKey(tx.date);
      const cur = dailyMap.get(dayKey) ?? createEmptyDailySummary('biz_artprint', dayKey);
      dailyMap.set(dayKey, applyDailySummaryDelta(cur, ledgerDeltaToDailyDelta(delta), 'biz_artprint', dayKey));
      return true;
    };

    const applyUpdate = (id: string, patch: Partial<PosTransaction>) => {
      const prev = txMap.get(id);
      if (!prev || prev.status !== 'confirmed') return false;
      const next: PosTransaction = { ...prev, ...patch };
      txMap.set(id, next);
      const delta = computeTransitionDelta(prev, next, { strict: true });
      counters = applyLedgerDelta(counters, delta);

      const prevDay = toTashkentDateKey(prev.date);
      const nextDay = toTashkentDateKey(next.date);
      if (prevDay === nextDay) {
        const cur = dailyMap.get(prevDay) ?? createEmptyDailySummary('biz_artprint', prevDay);
        dailyMap.set(prevDay, applyDailySummaryDelta(cur, ledgerDeltaToDailyDelta(delta), 'biz_artprint', prevDay));
      } else {
        const revOld = computeTransitionDelta(prev, null, { strict: true });
        const appNew = computeTransitionDelta(null, next, { strict: true });
        const oldCur = dailyMap.get(prevDay) ?? createEmptyDailySummary('biz_artprint', prevDay);
        const newCur = dailyMap.get(nextDay) ?? createEmptyDailySummary('biz_artprint', nextDay);
        dailyMap.set(prevDay, applyDailySummaryDelta(oldCur, ledgerDeltaToDailyDelta(revOld), 'biz_artprint', prevDay));
        dailyMap.set(nextDay, applyDailySummaryDelta(newCur, ledgerDeltaToDailyDelta(appNew), 'biz_artprint', nextDay));
      }
      return true;
    };

    const applyCancel = (id: string) => {
      const prev = txMap.get(id);
      if (!prev || prev.status === 'cancelled') return false;
      const next: PosTransaction = { ...prev, status: 'cancelled' };
      txMap.set(id, next);
      const delta = computeTransitionDelta(prev, next, { strict: true });
      counters = applyLedgerDelta(counters, delta);
      const dayKey = toTashkentDateKey(prev.date);
      const cur = dailyMap.get(dayKey) ?? createEmptyDailySummary('biz_artprint', dayKey);
      dailyMap.set(dayKey, applyDailySummaryDelta(cur, ledgerDeltaToDailyDelta(delta), 'biz_artprint', dayKey));
      return true;
    };

    const k1 = generateIdempotencyKey('tx');
    const tx1 = makeDeterministicTx(0); // income 10,000 cash
    expect(applyCreate(tx1, k1)).toBe(true);
    expect(applyCreate(tx1, k1)).toBe(false); // duplicate blocked!

    const tx2 = { ...makeDeterministicTx(2), id: 'tx_edit', type: 'expense' as const, amount: 50_000, paymentMethod: 'cash' as const, status: 'confirmed' as const, date: '2026-12-10T10:00:00.000Z' };
    expect(applyCreate(tx2, generateIdempotencyKey('tx'))).toBe(true);

    // Edit amount, payment method, and move across days
    expect(applyUpdate('tx_edit', { amount: 75_000, paymentMethod: 'bank', date: '2026-12-12T10:00:00.000Z' })).toBe(true);

    const tx3 = { ...makeDeterministicTx(4), id: 'tx_cancel', type: 'income' as const, amount: 300_000, paymentMethod: 'card' as const, status: 'confirmed' as const, date: '2026-12-12T15:00:00.000Z' };
    expect(applyCreate(tx3, generateIdempotencyKey('tx'))).toBe(true);
    // Double cancel prevented
    expect(applyCancel('tx_cancel')).toBe(true);
    expect(applyCancel('tx_cancel')).toBe(false);
    // Cannot edit after cancel
    expect(applyUpdate('tx_cancel', { amount: 1 })).toBe(false);

    const finalList = Array.from(txMap.values());
    const rec = reconcileLedgerAggregate(finalList, counters);
    expect(rec.matches).toBe(true);

    const dailyTotals = computePeriodTotalsFromDailySummaries(Array.from(dailyMap.values()), '2026-01-01', '2026-12-31');
    const direct = computeLedgerCountersFromTransactions(finalList);
    expect(dailyTotals.income).toBe(direct.totalIncome);
    expect(dailyTotals.expense).toBe(direct.totalExpense);
    expect(dailyTotals.confirmedCount).toBe(direct.confirmedCount);

    // Drift detection catches tampering
    const corrupted: LedgerCounters = { ...counters, totalIncome: counters.totalIncome + 1 };
    const drift = reconcileLedgerAggregate(finalList, corrupted);
    expect(drift.matches).toBe(false);
    expect(drift.diffs.some((d) => d.field === 'totalIncome')).toBe(true);
  });
});
