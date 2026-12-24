import { describe, expect, it } from 'vitest';
import {
  computeAccountingSummary,
  computePeriodComparison,
  computePeriodTotals,
  generateTxNumber,
  getAccountBucket,
  isValidPaymentMethod,
} from '@/lib/accounting';
import { toIntUzs } from '@/lib/currencyUtils';
import type { PosTransaction } from '@/types';

function makeTx(overrides: Partial<PosTransaction> = {}): PosTransaction {
  return {
    id: overrides.id ?? 'tx-1',
    txNumber: overrides.txNumber ?? 'AP-261224-1001',
    businessId: overrides.businessId ?? 'biz-1',
    type: overrides.type ?? 'income',
    status: overrides.status ?? 'confirmed',
    amount: overrides.amount ?? 100_000,
    date: overrides.date ?? '2026-12-24T10:00:00.000Z',
    category: overrides.category ?? 'Banner reklama',
    paymentMethod: overrides.paymentMethod ?? 'cash',
    toPaymentMethod: overrides.toPaymentMethod,
    customerId: overrides.customerId,
    customerName: overrides.customerName,
    description: overrides.description ?? '',
    createdByUid: overrides.createdByUid ?? 'uid-owner',
    createdByName: overrides.createdByName ?? 'Admin',
    createdAt: overrides.createdAt ?? '2026-12-24T10:00:00.000Z',
  };
}

describe('toIntUzs (integer UZS calculations)', () => {
  it('rounds floating values and handles numeric strings cleanly', () => {
    expect(toIntUzs(100000)).toBe(100000);
    expect(toIntUzs(1500.7)).toBe(1501);
    expect(toIntUzs(1500.2)).toBe(1500);
    expect(toIntUzs('250 000')).toBe(250000);
    expect(toIntUzs('100,000')).toBe(100000);
  });

  it('returns 0 for invalid or non-finite inputs', () => {
    expect(toIntUzs('')).toBe(0);
    expect(toIntUzs(null)).toBe(0);
    expect(toIntUzs(undefined)).toBe(0);
    expect(toIntUzs(Number.NaN)).toBe(0);
    expect(toIntUzs(Number.POSITIVE_INFINITY)).toBe(0);
  });
});

describe('getAccountBucket & isValidPaymentMethod', () => {
  it('maps cash to cash bucket and card/bank to bank bucket', () => {
    expect(getAccountBucket('cash')).toBe('cash');
    expect(getAccountBucket('card')).toBe('bank');
    expect(getAccountBucket('bank')).toBe('bank');
  });

  it('validates supported payment methods strictly', () => {
    expect(isValidPaymentMethod('cash')).toBe(true);
    expect(isValidPaymentMethod('card')).toBe(true);
    expect(isValidPaymentMethod('bank')).toBe(true);
    expect(isValidPaymentMethod('crypto')).toBe(false);
    expect(isValidPaymentMethod(null)).toBe(false);
  });
});

describe('computeAccountingSummary', () => {
  it('returns opening balances when there are no transactions', () => {
    const summary = computeAccountingSummary([], 500_000, 1_200_000);
    expect(summary.openingCashBalance).toBe(500_000);
    expect(summary.openingBankBalance).toBe(1_200_000);
    expect(summary.cashBalance).toBe(500_000);
    expect(summary.bankBalance).toBe(1_200_000);
    expect(summary.totalBalance).toBe(1_700_000);
    expect(summary.totalIncome).toBe(0);
    expect(summary.totalExpense).toBe(0);
    expect(summary.netProfit).toBe(0);
    expect(summary.confirmedCount).toBe(0);
    expect(summary.cancelledCount).toBe(0);
  });

  it('calculates income, expense, profit, cash balance, and bank/card balance separately', () => {
    const txs: PosTransaction[] = [
      makeTx({ id: '1', type: 'income', amount: 300_000, paymentMethod: 'cash' }),
      makeTx({ id: '2', type: 'income', amount: 450_000, paymentMethod: 'card' }),
      makeTx({ id: '3', type: 'income', amount: 250_000, paymentMethod: 'bank' }),
      makeTx({ id: '4', type: 'expense', amount: 120_000, paymentMethod: 'cash' }),
      makeTx({ id: '5', type: 'expense', amount: 200_000, paymentMethod: 'bank' }),
    ];

    const summary = computeAccountingSummary(txs, 100_000, 50_000);
    expect(summary.totalIncome).toBe(1_000_000);
    expect(summary.totalExpense).toBe(320_000);
    expect(summary.netProfit).toBe(680_000);

    // Cash: 100k + 300k - 120k = 280k
    expect(summary.cashIncome).toBe(300_000);
    expect(summary.cashExpense).toBe(120_000);
    expect(summary.cashBalance).toBe(280_000);

    // Bank/Card: 50k + (450k + 250k) - 200k = 550k
    expect(summary.bankIncome).toBe(700_000);
    expect(summary.bankExpense).toBe(200_000);
    expect(summary.bankBalance).toBe(550_000);

    expect(summary.totalBalance).toBe(830_000);
    expect(summary.confirmedCount).toBe(5);
    expect(summary.cancelledCount).toBe(0);
  });

  it('excludes internal transfers from income, expense, and profit while shifting balances', () => {
    const txs: PosTransaction[] = [
      makeTx({ id: '1', type: 'income', amount: 500_000, paymentMethod: 'cash' }),
      makeTx({
        id: '2',
        type: 'transfer',
        amount: 200_000,
        paymentMethod: 'cash',
        toPaymentMethod: 'bank',
      }),
      makeTx({
        id: '3',
        type: 'transfer',
        amount: 50_000,
        paymentMethod: 'card',
        toPaymentMethod: 'cash',
      }),
      // Same-bucket transfer (card -> bank) must not distort balances
      makeTx({
        id: '4',
        type: 'transfer',
        amount: 75_000,
        paymentMethod: 'card',
        toPaymentMethod: 'bank',
      }),
    ];

    const summary = computeAccountingSummary(txs, 0, 100_000);
    expect(summary.totalIncome).toBe(500_000);
    expect(summary.totalExpense).toBe(0);
    expect(summary.netProfit).toBe(500_000);
    expect(summary.cashTransferOut).toBe(200_000);
    expect(summary.cashTransferIn).toBe(50_000);
    expect(summary.bankTransferIn).toBe(200_000);
    expect(summary.bankTransferOut).toBe(50_000);
    expect(summary.cashBalance).toBe(350_000);
    expect(summary.bankBalance).toBe(250_000);
    expect(summary.totalBalance).toBe(600_000);
  });

  it('excludes cancelled transactions from all financial totals and balances', () => {
    const txs: PosTransaction[] = [
      makeTx({ id: '1', type: 'income', amount: 400_000, paymentMethod: 'cash', status: 'confirmed' }),
      makeTx({ id: '2', type: 'income', amount: 900_000, paymentMethod: 'cash', status: 'cancelled' }),
      makeTx({ id: '3', type: 'expense', amount: 150_000, paymentMethod: 'bank', status: 'confirmed' }),
      makeTx({ id: '4', type: 'expense', amount: 500_000, paymentMethod: 'bank', status: 'cancelled' }),
      makeTx({
        id: '5',
        type: 'transfer',
        amount: 100_000,
        paymentMethod: 'cash',
        toPaymentMethod: 'bank',
        status: 'cancelled',
      }),
    ];

    const summary = computeAccountingSummary(txs, 50_000, 200_000);
    expect(summary.totalIncome).toBe(400_000);
    expect(summary.totalExpense).toBe(150_000);
    expect(summary.netProfit).toBe(250_000);
    expect(summary.cashBalance).toBe(450_000);
    expect(summary.bankBalance).toBe(50_000);
    expect(summary.totalBalance).toBe(500_000);
    expect(summary.confirmedCount).toBe(2);
    expect(summary.cancelledCount).toBe(3);
  });

  it('handles integer UZS rounding consistently across transactions and opening balances', () => {
    const txs: PosTransaction[] = [
      makeTx({ id: '1', type: 'income', amount: 1000.6, paymentMethod: 'cash' }),
      makeTx({ id: '2', type: 'expense', amount: 300.4, paymentMethod: 'cash' }),
      makeTx({ id: '3', type: 'income', amount: 0, paymentMethod: 'cash' }),
      makeTx({ id: '4', type: 'income', amount: -500, paymentMethod: 'cash' }),
    ];

    const summary = computeAccountingSummary(txs, 100.4, 200.6);
    expect(summary.openingCashBalance).toBe(100);
    expect(summary.openingBankBalance).toBe(201);
    expect(summary.totalIncome).toBe(1001);
    expect(summary.totalExpense).toBe(300);
    expect(summary.netProfit).toBe(701);
    expect(summary.cashBalance).toBe(801);
    expect(summary.confirmedCount).toBe(2);
  });
});

describe('computePeriodTotals & computePeriodComparison', () => {
  const txs: PosTransaction[] = [
    makeTx({ id: 'p1', date: '2026-12-10T12:00:00.000Z', type: 'income', amount: 200_000 }),
    makeTx({ id: 'p2', date: '2026-12-11T12:00:00.000Z', type: 'expense', amount: 100_000 }),
    makeTx({ id: 'p3', date: '2026-12-20T12:00:00.000Z', type: 'income', amount: 300_000 }),
    makeTx({ id: 'p4', date: '2026-12-21T12:00:00.000Z', type: 'expense', amount: 50_000 }),
    makeTx({
      id: 'p5',
      date: '2026-12-21T15:00:00.000Z',
      type: 'transfer',
      amount: 500_000,
      paymentMethod: 'cash',
      toPaymentMethod: 'bank',
    }),
    makeTx({
      id: 'p6',
      date: '2026-12-21T16:00:00.000Z',
      type: 'income',
      amount: 999_000,
      status: 'cancelled',
    }),
  ];

  it('filters by date range and excludes transfers and cancelled items', () => {
    const totals = computePeriodTotals(
      txs,
      new Date('2026-12-18T00:00:00.000Z'),
      new Date('2026-12-24T23:59:59.999Z')
    );
    expect(totals).toEqual({
      income: 300_000,
      expense: 50_000,
      profit: 250_000,
    });
  });

  it('computes accurate percentage delta against previous period', () => {
    const cmp = computePeriodComparison(
      txs,
      new Date('2026-12-18T00:00:00.000Z'),
      new Date('2026-12-24T23:59:59.999Z'),
      new Date('2026-12-08T00:00:00.000Z'),
      new Date('2026-12-14T23:59:59.999Z')
    );
    expect(cmp.currentIncome).toBe(300_000);
    expect(cmp.previousIncome).toBe(200_000);
    expect(cmp.incomeDeltaPct).toBe(50);
    expect(cmp.currentExpense).toBe(50_000);
    expect(cmp.previousExpense).toBe(100_000);
    expect(cmp.expenseDeltaPct).toBe(-50);
    expect(cmp.currentProfit).toBe(250_000);
    expect(cmp.previousProfit).toBe(100_000);
    expect(cmp.profitDeltaPct).toBe(150);
  });
});

describe('generateTxNumber', () => {
  it('generates formatted AP-YYMMDD-XXXX transaction identifiers', () => {
    const txNo = generateTxNumber(new Date(2026, 11, 24));
    expect(txNo).toMatch(/^AP-261224-\d{4}$/);
  });
});
