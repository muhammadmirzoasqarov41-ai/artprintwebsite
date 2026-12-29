import { describe, expect, it } from 'vitest';
import {
  computeCustomerDebtEntryDelta,
  computeCustomerDebtSummary,
} from '@/lib/accounting';
import {
  buildIsoFromTashkentInput,
  getPresetDateRange,
  isValidDateKey,
  tashkentEndOfDay,
  tashkentStartOfDay,
  toTashkentDateKey,
} from '@/lib/dateUtils';
import { parseStrictIntUzs, safeAddIntUzs } from '@/lib/currencyUtils';
import type { CustomerDebtEntry } from '@/types';

function makeDebtEntry(overrides: Partial<CustomerDebtEntry>): CustomerDebtEntry {
  return {
    id: overrides.id ?? 'd1',
    businessId: 'biz_1',
    customerId: 'cust_1',
    type: overrides.type ?? 'debt',
    status: overrides.status ?? 'confirmed',
    amount: overrides.amount ?? 100_000,
    adjustmentDirection: overrides.adjustmentDirection,
    paymentMethod: overrides.paymentMethod,
    date: overrides.date ?? '2026-12-20T10:00:00.000Z',
    description: '',
    createdByUid: 'uid_admin',
    createdByName: 'Admin',
    createdAt: overrides.createdAt ?? '2026-12-20T10:00:00.000Z',
  };
}

describe('customer debt accounting', () => {
  it('handles debt, partial repayment, full repayment, overpayment credit, and adjustments', () => {
    const entries: CustomerDebtEntry[] = [
      makeDebtEntry({ id: '1', type: 'debt', amount: 500_000 }),
      makeDebtEntry({ id: '2', type: 'payment', amount: 200_000, paymentMethod: 'cash' }),
      makeDebtEntry({ id: '3', type: 'adjustment', amount: 50_000, adjustmentDirection: 'increase' }),
      makeDebtEntry({ id: '4', type: 'adjustment', amount: 20_000, adjustmentDirection: 'decrease' }),
    ];

    const summary = computeCustomerDebtSummary(entries);
    expect(summary.totalDebt).toBe(500_000);
    expect(summary.totalPaid).toBe(200_000);
    expect(summary.adjustmentsIncrease).toBe(50_000);
    expect(summary.adjustmentsDecrease).toBe(20_000);
    expect(summary.debtBalance).toBe(330_000);
    expect(summary.confirmedCount).toBe(4);
    expect(summary.cancelledCount).toBe(0);

    // Full payment + overpayment creates negative credit balance
    const overpaid = computeCustomerDebtSummary([
      ...entries,
      makeDebtEntry({ id: '5', type: 'payment', amount: 400_000, paymentMethod: 'bank' }),
    ]);
    expect(overpaid.debtBalance).toBe(-70_000);
  });

  it('excludes cancelled entries cleanly and computes matching signed deltas', () => {
    const debt = makeDebtEntry({ id: '1', type: 'debt', amount: 300_000 });
    const cancelledPayment = makeDebtEntry({ id: '2', type: 'payment', amount: 300_000, status: 'cancelled' });
    const validPayment = makeDebtEntry({ id: '3', type: 'payment', amount: 120_000 });

    const summary = computeCustomerDebtSummary([debt, cancelledPayment, validPayment]);
    expect(summary.totalDebt).toBe(300_000);
    expect(summary.totalPaid).toBe(120_000);
    expect(summary.debtBalance).toBe(180_000);
    expect(summary.cancelledCount).toBe(1);

    // Incremental deltas match full summary
    const d1 = computeCustomerDebtEntryDelta(debt, { strict: true });
    const d2 = computeCustomerDebtEntryDelta(cancelledPayment, { strict: true });
    const d3 = computeCustomerDebtEntryDelta(validPayment, { strict: true });
    expect(d1.debtBalance + d2.debtBalance + d3.debtBalance).toBe(180_000);
  });

  it('throws on non-integer debt amount in strict mode', () => {
    expect(() =>
      computeCustomerDebtEntryDelta(makeDebtEntry({ amount: 125.75 }), { strict: true })
    ).toThrow();
  });

  it('throws on integer overflow in safeAddIntUzs and rejects fractional/invalid strings in parseStrictIntUzs', () => {
    expect(() => safeAddIntUzs(Number.MAX_SAFE_INTEGER, 1)).toThrow();
    expect(() => safeAddIntUzs(Number.MIN_SAFE_INTEGER, -1)).toThrow();
    expect(safeAddIntUzs(1_500_000, -500_000)).toBe(1_000_000);

    expect(parseStrictIntUzs('0', { nonNegative: true })).toEqual({ ok: true, value: 0 });
    expect(parseStrictIntUzs('500000', { nonNegative: true })).toEqual({ ok: true, value: 500_000 });
    expect(parseStrictIntUzs('-10', { nonNegative: true }).ok).toBe(false);
    expect(parseStrictIntUzs('125.50', { nonNegative: true }).ok).toBe(false);
    expect(parseStrictIntUzs('abc', { nonNegative: true }).ok).toBe(false);
  });
});

describe('Asia/Tashkent date boundaries and yearly/custom ranges', () => {
  it('handles UTC midnight boundary correctly for UTC+5', () => {
    // 2026-12-31 18:59:59Z = 2026-12-31 23:59:59+05:00
    expect(toTashkentDateKey('2026-12-31T18:59:59.000Z')).toBe('2026-12-31');
    // 2026-12-31 19:00:00Z = 2027-01-01 00:00:00+05:00
    expect(toTashkentDateKey('2026-12-31T19:00:00.000Z')).toBe('2027-01-01');
  });

  it('builds exact Tashkent start/end of day instants', () => {
    const start = tashkentStartOfDay('2026-12-25');
    const end = tashkentEndOfDay('2026-12-25');
    expect(start.toISOString()).toBe('2026-12-24T19:00:00.000Z');
    expect(end.toISOString()).toBe('2026-12-25T18:59:59.999Z');
    expect(end.getTime() - start.getTime()).toBe(86_400_000 - 1);
  });

  it('validates date keys and supports yearly preset range', () => {
    expect(isValidDateKey('2026-12-25')).toBe(true);
    expect(isValidDateKey('2026-13-01')).toBe(false);
    expect(isValidDateKey('not-a-date')).toBe(false);
    expect(buildIsoFromTashkentInput('2026-12-25', '09:30')).toBe('2026-12-25T04:30:00.000Z');

    const currentYear = Number(toTashkentDateKey(new Date()).slice(0, 4));
    const yearRange = getPresetDateRange('year');
    expect(yearRange.startKey).toBe(`${currentYear}-01-01`);
    expect(yearRange.endKey).toBe(`${currentYear}-12-31`);
    expect(yearRange.prevStart && toTashkentDateKey(yearRange.prevStart)).toBe(`${currentYear - 1}-01-01`);
    expect(yearRange.prevEnd && toTashkentDateKey(yearRange.prevEnd)).toBe(`${currentYear - 1}-12-31`);

    const customRange = getPresetDateRange('custom', '2026-03-01', '2026-03-10');
    expect(customRange.startKey).toBe('2026-03-01');
    expect(customRange.endKey).toBe('2026-03-10');
  });
});
