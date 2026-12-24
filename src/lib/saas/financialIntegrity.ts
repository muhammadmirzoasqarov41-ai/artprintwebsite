import { computeAccountingSummary, getAccountBucket } from '@/lib/accounting';
import { toIntUzs } from '@/lib/currencyUtils';
import type { BusinessRole } from '@/lib/saas/roles';
import type { RegisterClosing } from '@/lib/saas/schemas';
import type { PosTransaction, TransactionStatus } from '@/types';

const SAFE_KEY_SEGMENT_RE = /^[a-zA-Z0-9_-]{1,64}$/;

/**
 * Builds a deterministic, tenant-scoped idempotency key for atomic transaction writes.
 * Throws if any segment is empty or contains unsafe characters.
 */
export function buildIdempotencyKey(params: {
  businessId: string;
  actorUid: string;
  clientRequestId: string;
}): string {
  const b = params.businessId.trim();
  const a = params.actorUid.trim();
  const r = params.clientRequestId.trim();
  if (!SAFE_KEY_SEGMENT_RE.test(b)) {
    throw new Error('Invalid businessId for idempotency key.');
  }
  if (!SAFE_KEY_SEGMENT_RE.test(a)) {
    throw new Error('Invalid actorUid for idempotency key.');
  }
  if (!SAFE_KEY_SEGMENT_RE.test(r)) {
    throw new Error('Invalid clientRequestId for idempotency key.');
  }
  const key = `${b.slice(0, 24)}_${a.slice(0, 24)}_${r.slice(0, 64)}`;
  return key.slice(0, 128);
}

export function isDuplicateIdempotencyKey(
  existingKeys: ReadonlySet<string>,
  candidateKey: string
): boolean {
  return existingKeys.has(candidateKey);
}

/**
 * Formats a unique, sequential, collision-free transaction number per business per day.
 * Example: AP-261224-0001
 */
export function formatSequentialTxNumber(
  businessPrefix: string,
  dateKey: string,
  sequence: number
): string {
  const prefix = businessPrefix.replace(/[^A-Z0-9]/gi, '').toUpperCase().slice(0, 6) || 'TX';
  if (!/^\d{6}$/.test(dateKey)) {
    throw new Error('dateKey must match YYMMDD format.');
  }
  if (!Number.isInteger(sequence) || sequence < 1) {
    throw new Error('sequence must be a positive integer.');
  }
  return `${prefix}-${dateKey}-${String(sequence).padStart(4, '0')}`;
}

export function dateToDateKey(date: Date = new Date()): string {
  const y = String(date.getFullYear()).slice(-2);
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}${m}${d}`;
}

/**
 * Computes atomic cash & bank balance deltas for a single confirmed transaction.
 * Used when preparing Firestore `runTransaction` balance updates.
 * Cancelled transactions and same-bucket transfers produce zero delta.
 */
export function computeTransactionBalanceDelta(
  tx: Pick<PosTransaction, 'type' | 'status' | 'amount' | 'paymentMethod' | 'toPaymentMethod'>
): { cashDelta: number; bankDelta: number } {
  if (tx.status === 'cancelled') {
    return { cashDelta: 0, bankDelta: 0 };
  }
  const amount = toIntUzs(tx.amount);
  if (amount <= 0) {
    return { cashDelta: 0, bankDelta: 0 };
  }

  const fromBucket = getAccountBucket(tx.paymentMethod);
  if (tx.type === 'income') {
    return fromBucket === 'cash'
      ? { cashDelta: amount, bankDelta: 0 }
      : { cashDelta: 0, bankDelta: amount };
  }
  if (tx.type === 'expense') {
    return fromBucket === 'cash'
      ? { cashDelta: -amount, bankDelta: 0 }
      : { cashDelta: 0, bankDelta: -amount };
  }
  if (tx.type === 'transfer' && tx.toPaymentMethod) {
    const toBucket = getAccountBucket(tx.toPaymentMethod);
    if (fromBucket === toBucket) {
      return { cashDelta: 0, bankDelta: 0 };
    }
    return fromBucket === 'cash'
      ? { cashDelta: -amount, bankDelta: amount }
      : { cashDelta: amount, bankDelta: -amount };
  }
  return { cashDelta: 0, bankDelta: 0 };
}

/**
 * Enforces terminal immutability for cancelled transactions and role-gated cancellation.
 */
export function validateTransactionStatusTransition(params: {
  currentStatus: TransactionStatus;
  nextStatus: TransactionStatus;
  actorRole: BusinessRole;
  isRegisterClosedForDate?: boolean;
}): { allowed: true } | { allowed: false; reason: string } {
  if (params.currentStatus === 'cancelled') {
    return {
      allowed: false,
      reason: 'Cancelled transactions are immutable and cannot be modified or reopened.',
    };
  }
  if (params.isRegisterClosedForDate) {
    return {
      allowed: false,
      reason: 'Transactions belonging to a closed register period are immutable.',
    };
  }
  if (params.nextStatus === 'cancelled' && params.actorRole !== 'business_owner') {
    return {
      allowed: false,
      reason: 'Only the business owner may cancel a confirmed transaction.',
    };
  }
  return { allowed: true };
}

/**
 * Builds an immutable persisted end-of-day register closing snapshot using the
 * canonical integer-UZS accounting summary (transfers & cancelled excluded from profit).
 */
export function computeRegisterClosingSnapshot(params: {
  id: string;
  businessId: string;
  closingDate: string; // YYYY-MM-DD
  openingCashBalance: number;
  openingBankBalance: number;
  transactions: PosTransaction[];
  countedCashBalance: number;
  countedBankBalance: number;
  closedByUid: string;
  closedByName: string;
  notes?: string;
  createdAt: string;
}): RegisterClosing {
  const summary = computeAccountingSummary(
    params.transactions,
    params.openingCashBalance,
    params.openingBankBalance
  );
  const countedCash = Math.max(0, toIntUzs(params.countedCashBalance));
  const countedBank = Math.max(0, toIntUzs(params.countedBankBalance));

  const snapshot: RegisterClosing = {
    id: params.id,
    businessId: params.businessId,
    closingDate: params.closingDate,
    openingCashBalance: summary.openingCashBalance,
    openingBankBalance: summary.openingBankBalance,
    expectedCashBalance: summary.cashBalance,
    expectedBankBalance: summary.bankBalance,
    countedCashBalance: countedCash,
    countedBankBalance: countedBank,
    cashVariance: countedCash - summary.cashBalance,
    bankVariance: countedBank - summary.bankBalance,
    transactionCount: summary.confirmedCount,
    closedByUid: params.closedByUid,
    closedByName: params.closedByName.trim().slice(0, 120),
    status: 'closed',
    createdAt: params.createdAt,
  };

  const trimmedNotes = params.notes?.trim();
  if (trimmedNotes) {
    snapshot.notes = trimmedNotes.slice(0, 600);
  }
  return snapshot;
}
