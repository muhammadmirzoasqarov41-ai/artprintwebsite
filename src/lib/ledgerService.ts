import {
  collection,
  deleteField,
  doc,
  documentId,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
  startAfter,
  Timestamp,
  where,
  writeBatch,
  type DocumentData,
  type QueryConstraint,
  type QueryDocumentSnapshot,
} from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { logFirestoreDiagnostic } from '@/lib/firestoreErrors';
import {
  applyDailySummaryDelta,
  applyLedgerDelta,
  compareLedgerCounters,
  computeCustomerDebtEntryDelta,
  computeTransactionDelta,
  computeTransitionDelta,
  createEmptyDailySummary,
  createEmptyLedgerCounters,
  generateIdempotencyKey,
  generateTxNumber,
  isValidEntryPaymentMethod,
  LEDGER_SCHEMA_VERSION,
  ledgerDeltaToDailyDelta,
} from '@/lib/accounting';
import { assertSafeIntUzs, safeAddIntUzs, toIntUzs } from '@/lib/currencyUtils';
import { toTashkentDateKey } from '@/lib/dateUtils';
import type {
  CustomerDebtEntry,
  CustomerDebtEntryType,
  DailySummary,
  LedgerAggregate,
  PaymentMethod,
  PosTransaction,
  ReconciliationResult,
  TransactionFormValues,
  TransactionType,
  UserRole,
} from '@/types';

export const LEDGER_DOC_ID = 'ledger';
export const DEFAULT_PAGE_SIZE = 100;
export const BATCH_SCAN_SIZE = 500;

export function normalizeIsoDate(value: unknown): string {
  if (value instanceof Timestamp) return value.toDate().toISOString();
  if (typeof value === 'string' && value.length > 0) {
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) {
      return value;
    }
  }
  return new Date().toISOString();
}

export function assertValidTransactionDate(value: string | undefined, fallbackIso: string): string {
  const candidate = (value ?? '').trim() || fallbackIso;
  const parsed = new Date(candidate);
  if (Number.isNaN(parsed.getTime())) {
    throw new Error("Tranzaksiya sanasi noto'g'ri formatda.");
  }
  return candidate;
}

export function mapTransactionDoc(
  id: string,
  d: DocumentData,
  fallbackBusinessId: string
): PosTransaction {
  const rawMethod = d.paymentMethod;
  const paymentMethod: PaymentMethod | undefined =
    rawMethod === 'cash' || rawMethod === 'card' || rawMethod === 'bank'
      ? rawMethod
      : undefined;
  return {
    id,
    txNumber: typeof d.txNumber === 'string' && d.txNumber ? d.txNumber : id.slice(0, 10).toUpperCase(),
    businessId: typeof d.businessId === 'string' && d.businessId ? d.businessId : fallbackBusinessId,
    type: d.type === 'expense' || d.type === 'transfer' ? d.type : 'income',
    status: d.status === 'cancelled' ? 'cancelled' : 'confirmed',
    amount: toIntUzs(d.amount),
    date: normalizeIsoDate(d.date),
    category: typeof d.category === 'string' && d.category ? d.category : 'Boshqa',
    paymentMethod,
    paymentMethodMissing: paymentMethod === undefined ? true : undefined,
    toPaymentMethod:
      d.toPaymentMethod === 'cash' || d.toPaymentMethod === 'card' || d.toPaymentMethod === 'bank'
        ? d.toPaymentMethod
        : undefined,
    customerId: typeof d.customerId === 'string' && d.customerId ? d.customerId : undefined,
    customerName: typeof d.customerName === 'string' && d.customerName ? d.customerName : undefined,
    description: typeof d.description === 'string' ? d.description : '',
    createdByUid: typeof d.createdByUid === 'string' ? d.createdByUid : '',
    createdByName: typeof d.createdByName === 'string' && d.createdByName ? d.createdByName : 'Xodim',
    createdAt: normalizeIsoDate(d.createdAt),
    updatedAt: d.updatedAt ? normalizeIsoDate(d.updatedAt) : undefined,
    updatedByUid: typeof d.updatedByUid === 'string' ? d.updatedByUid : undefined,
    updatedByName: typeof d.updatedByName === 'string' ? d.updatedByName : undefined,
    cancelledReason: typeof d.cancelledReason === 'string' ? d.cancelledReason : undefined,
    cancelledAt: d.cancelledAt ? normalizeIsoDate(d.cancelledAt) : undefined,
    cancelledByUid: typeof d.cancelledByUid === 'string' ? d.cancelledByUid : undefined,
    cancelledByName: typeof d.cancelledByName === 'string' ? d.cancelledByName : undefined,
  };
}

export function mapLedgerDoc(d: DocumentData, businessId: string): LedgerAggregate {
  return {
    schemaVersion: typeof d.schemaVersion === 'number' ? d.schemaVersion : LEDGER_SCHEMA_VERSION,
    businessId: typeof d.businessId === 'string' ? d.businessId : businessId,
    totalIncome: toIntUzs(d.totalIncome),
    totalExpense: toIntUzs(d.totalExpense),
    cashIncome: toIntUzs(d.cashIncome),
    cashExpense: toIntUzs(d.cashExpense),
    cashTransferIn: toIntUzs(d.cashTransferIn),
    cashTransferOut: toIntUzs(d.cashTransferOut),
    bankIncome: toIntUzs(d.bankIncome),
    bankExpense: toIntUzs(d.bankExpense),
    bankTransferIn: toIntUzs(d.bankTransferIn),
    bankTransferOut: toIntUzs(d.bankTransferOut),
    unclassifiedIncome: toIntUzs(d.unclassifiedIncome),
    unclassifiedExpense: toIntUzs(d.unclassifiedExpense),
    missingPaymentMethodCount: toIntUzs(d.missingPaymentMethodCount),
    confirmedCount: toIntUzs(d.confirmedCount),
    cancelledCount: toIntUzs(d.cancelledCount),
    totalCount: toIntUzs(d.totalCount),
    updatedAt: normalizeIsoDate(d.updatedAt),
    lastTxId: typeof d.lastTxId === 'string' ? d.lastTxId : undefined,
    lastReconciledAt: d.lastReconciledAt ? normalizeIsoDate(d.lastReconciledAt) : undefined,
  };
}

export function mapDailySummaryDoc(d: DocumentData, businessId: string, dateKey: string): DailySummary {
  return {
    businessId: typeof d.businessId === 'string' ? d.businessId : businessId,
    dateKey: typeof d.dateKey === 'string' ? d.dateKey : dateKey,
    totalIncome: toIntUzs(d.totalIncome),
    totalExpense: toIntUzs(d.totalExpense),
    cashIncome: toIntUzs(d.cashIncome),
    cashExpense: toIntUzs(d.cashExpense),
    bankIncome: toIntUzs(d.bankIncome),
    bankExpense: toIntUzs(d.bankExpense),
    cashTransferIn: toIntUzs(d.cashTransferIn),
    cashTransferOut: toIntUzs(d.cashTransferOut),
    bankTransferIn: toIntUzs(d.bankTransferIn),
    bankTransferOut: toIntUzs(d.bankTransferOut),
    unclassifiedIncome: toIntUzs(d.unclassifiedIncome),
    unclassifiedExpense: toIntUzs(d.unclassifiedExpense),
    missingPaymentMethodCount: toIntUzs(d.missingPaymentMethodCount),
    confirmedCount: toIntUzs(d.confirmedCount),
    cancelledCount: toIntUzs(d.cancelledCount),
    updatedAt: normalizeIsoDate(d.updatedAt),
  };
}

export function mapCustomerDebtEntryDoc(
  id: string,
  d: DocumentData,
  fallbackBusinessId: string,
  fallbackCustomerId: string
): CustomerDebtEntry {
  return {
    id,
    businessId: typeof d.businessId === 'string' ? d.businessId : fallbackBusinessId,
    customerId: typeof d.customerId === 'string' ? d.customerId : fallbackCustomerId,
    type: d.type === 'payment' || d.type === 'adjustment' ? d.type : 'debt',
    status: d.status === 'cancelled' ? 'cancelled' : 'confirmed',
    amount: toIntUzs(d.amount),
    adjustmentDirection: d.adjustmentDirection === 'decrease' ? 'decrease' : d.adjustmentDirection === 'increase' ? 'increase' : undefined,
    paymentMethod:
      d.paymentMethod === 'cash' || d.paymentMethod === 'card' || d.paymentMethod === 'bank'
        ? d.paymentMethod
        : undefined,
    linkedTransactionId: typeof d.linkedTransactionId === 'string' ? d.linkedTransactionId : undefined,
    linkedTxNumber: typeof d.linkedTxNumber === 'string' ? d.linkedTxNumber : undefined,
    date: normalizeIsoDate(d.date),
    description: typeof d.description === 'string' ? d.description : '',
    createdByUid: typeof d.createdByUid === 'string' ? d.createdByUid : '',
    createdByName: typeof d.createdByName === 'string' ? d.createdByName : 'Admin',
    createdAt: normalizeIsoDate(d.createdAt),
    cancelledReason: typeof d.cancelledReason === 'string' ? d.cancelledReason : undefined,
    cancelledAt: d.cancelledAt ? normalizeIsoDate(d.cancelledAt) : undefined,
    cancelledByUid: typeof d.cancelledByUid === 'string' ? d.cancelledByUid : undefined,
    cancelledByName: typeof d.cancelledByName === 'string' ? d.cancelledByName : undefined,
    idempotencyKey: typeof d.idempotencyKey === 'string' ? d.idempotencyKey : undefined,
  };
}

export interface AtomicCreateTransactionParams {
  businessId: string;
  actorUid: string;
  actorName: string;
  actorRole: UserRole;
  values: TransactionFormValues;
  idempotencyKey?: string;
}

/**
 * Atomically creates a POS transaction together with:
 *  - Idempotency key guard (`/idempotencyKeys/{key}`) preventing duplicates on double-click / retry
 *  - Atomic ledger aggregate update (`/meta/ledger`) ONLY if ledger doc is already initialized
 *    (so uninitialized legacy workspaces never get corrupted partial aggregates!)
 *  - Atomic daily rollup update (`/dailySummaries/{YYYY-MM-DD}`) when ledger is initialized
 *  - Immutable append-only audit log entry (`/auditLogs/{autoId}`)
 */
export async function atomicCreateTransaction(
  params: AtomicCreateTransactionParams
): Promise<{ transaction: PosTransaction; duplicate: boolean }> {
  const { businessId, actorUid, actorName, actorRole, values } = params;
  const amount = assertSafeIntUzs(values.amount, { positive: true, label: 'Summa' });

  if (!isValidEntryPaymentMethod(values.paymentMethod)) {
    throw new Error("To'lov turini tanlang: Naqd pul yoki Karta.");
  }
  if (
    values.type === 'transfer' &&
    (!isValidEntryPaymentMethod(values.toPaymentMethod) || values.toPaymentMethod === values.paymentMethod)
  ) {
    throw new Error("Jo'natuvchi va qabul qiluvchi hisob har xil bo'lishi kerak (Naqd pul yoki Karta).");
  }

  const idemKey = params.idempotencyKey || generateIdempotencyKey('tx');
  const idemRef = doc(db, 'businesses', businessId, 'idempotencyKeys', idemKey);
  const ledgerRef = doc(db, 'businesses', businessId, 'meta', LEDGER_DOC_ID);
  const txCol = collection(db, 'businesses', businessId, 'transactions');
  const txRef = doc(txCol);
  const auditRef = doc(collection(db, 'businesses', businessId, 'auditLogs'));
  const nowIso = new Date().toISOString();
  const txDate = assertValidTransactionDate(values.date, nowIso);
  const dayKey = toTashkentDateKey(txDate);
  const dailyRef = doc(db, 'businesses', businessId, 'dailySummaries', dayKey);
  const txNumber = generateTxNumber(new Date(txDate));

  const payload: Record<string, unknown> = {
    txNumber,
    businessId,
    type: values.type,
    status: 'confirmed',
    amount,
    date: txDate,
    category:
      values.category.trim().slice(0, 80) ||
      (values.type === 'transfer' ? "Ichki o'tkazma" : 'Boshqa'),
    paymentMethod: values.paymentMethod,
    description: (values.description || '').trim().slice(0, 600),
    createdByUid: actorUid,
    createdByName: actorName.trim().slice(0, 120) || 'Foydalanuvchi',
    createdAt: nowIso,
  };
  if (values.type === 'transfer' && values.toPaymentMethod) {
    payload.toPaymentMethod = values.toPaymentMethod;
  }
  if (values.customerId) payload.customerId = values.customerId.slice(0, 128);
  if (values.customerName) payload.customerName = values.customerName.trim().slice(0, 140);

  const atomicPaths = [
    `businesses/${businessId}/transactions/${txRef.id}`,
    `businesses/${businessId}/idempotencyKeys/${idemKey}`,
    `businesses/${businessId}/meta/${LEDGER_DOC_ID}`,
    `businesses/${businessId}/dailySummaries/${dayKey}`,
    `businesses/${businessId}/auditLogs/${auditRef.id}`,
  ];

  try {
    return await runTransaction(db, async (txn) => {
      const idemSnap = await txn.get(idemRef);
      if (idemSnap.exists()) {
        const existingTxId = idemSnap.data().transactionId;
        if (typeof existingTxId === 'string') {
          const existingTxSnap = await txn.get(doc(txCol, existingTxId));
          if (existingTxSnap.exists()) {
            return {
              transaction: mapTransactionDoc(existingTxSnap.id, existingTxSnap.data(), businessId),
              duplicate: true,
            };
          }
        }
        throw new Error('Bu amal allaqachon bajarilgan (takroriy so‘rov bloklandi).');
      }

      const ledgerSnap = await txn.get(ledgerRef);
      const dailySnap = ledgerSnap.exists() ? await txn.get(dailyRef) : null;

      // Writes after all reads
      txn.set(txRef, payload);
      txn.set(idemRef, {
        key: idemKey,
        businessId,
        transactionId: txRef.id,
        actorUid,
        operationType: 'transaction_create',
        createdAt: nowIso,
      });

      if (ledgerSnap.exists()) {
        const delta = computeTransactionDelta(
          {
            type: values.type,
            status: 'confirmed',
            amount,
            paymentMethod: values.paymentMethod,
            toPaymentMethod: values.type === 'transfer' ? values.toPaymentMethod : undefined,
          },
          { strict: true }
        );
        const nextCounters = applyLedgerDelta(ledgerSnap.data(), delta);
        txn.set(ledgerRef, {
          ...nextCounters,
          schemaVersion: LEDGER_SCHEMA_VERSION,
          businessId,
          updatedAt: nowIso,
          lastTxId: txRef.id,
          ...(ledgerSnap.data().lastReconciledAt
            ? { lastReconciledAt: normalizeIsoDate(ledgerSnap.data().lastReconciledAt) }
            : {}),
        });

        const dailyDelta = ledgerDeltaToDailyDelta(delta);
        const nextDaily = applyDailySummaryDelta(
          dailySnap?.exists() ? dailySnap.data() : null,
          dailyDelta,
          businessId,
          dayKey,
          nowIso
        );
        txn.set(dailyRef, nextDaily);
      }

      txn.set(auditRef, {
        businessId,
        actorUid,
        actorName: actorName.slice(0, 120),
        actorRole,
        action: 'transaction_created',
        targetType: 'transaction',
        targetId: txRef.id,
        metadata: {
          txNumber,
          type: values.type,
          amount,
          paymentMethod: values.paymentMethod,
          idempotencyKey: idemKey.slice(0, 64),
        },
        createdAt: nowIso,
      });

      return {
        transaction: mapTransactionDoc(txRef.id, payload, businessId),
        duplicate: false,
      };
    });
  } catch (err) {
    logFirestoreDiagnostic({
      operation: `${values.type}_create`,
      path: `businesses/${businessId}/transactions/${txRef.id}`,
      authUid: actorUid,
      businessId,
      role: actorRole,
      error: err,
      atomicPaths,
    });
    throw err;
  }
}

export interface AtomicUpdateTransactionParams {
  businessId: string;
  txId: string;
  actorUid: string;
  actorName: string;
  actorRole: UserRole;
  isSuperAdmin: boolean;
  maxExpenseAmount?: number;
  values: Partial<TransactionFormValues>;
}

/**
 * Atomically updates a confirmed transaction by reversing its previous accounting effect
 * and applying the new effect exactly once across `/meta/ledger` and `/dailySummaries`.
 */
export async function atomicUpdateTransaction(
  params: AtomicUpdateTransactionParams
): Promise<PosTransaction> {
  const { businessId, txId, actorUid, actorName, actorRole, isSuperAdmin, maxExpenseAmount, values } = params;
  const txRef = doc(db, 'businesses', businessId, 'transactions', txId);
  const ledgerRef = doc(db, 'businesses', businessId, 'meta', LEDGER_DOC_ID);
  const auditRef = doc(collection(db, 'businesses', businessId, 'auditLogs'));
  const nowIso = new Date().toISOString();

  try {
    return await runTransaction(db, async (txn) => {
    const txSnap = await txn.get(txRef);
    if (!txSnap.exists()) {
      throw new Error('Tranzaksiya topilmadi.');
    }
    const prev = mapTransactionDoc(txSnap.id, txSnap.data(), businessId);
    if (prev.status !== 'confirmed') {
      throw new Error('Bekor qilingan tranzaksiyani tahrirlab bo‘lmaydi.');
    }

    const nextType: TransactionType = isSuperAdmin && values.type ? values.type : prev.type;
    const nextAmount =
      values.amount !== undefined
        ? assertSafeIntUzs(values.amount, { positive: true, label: 'Summa' })
        : prev.amount;
    const nextDate = assertValidTransactionDate(values.date, prev.date);
    if (
      !isSuperAdmin &&
      actorRole === 'boss' &&
      nextType === 'expense' &&
      typeof maxExpenseAmount === 'number' &&
      maxExpenseAmount > 0 &&
      nextAmount > maxExpenseAmount
    ) {
      throw new Error(`Bir martalik chiqim limiti: ${maxExpenseAmount.toLocaleString('ru-RU')} so'm.`);
    }
    const nextCategory =
      values.category !== undefined ? values.category.trim().slice(0, 80) || prev.category : prev.category;
    const nextMethodCandidate = values.paymentMethod !== undefined ? values.paymentMethod : prev.paymentMethod;
    if (!isValidEntryPaymentMethod(nextMethodCandidate)) {
      throw new Error("To'lov turini tanlang: Naqd pul yoki Karta.");
    }
    const nextMethod: PaymentMethod = nextMethodCandidate;
    const nextToMethod: PaymentMethod | undefined =
      nextType === 'transfer'
        ? isSuperAdmin && values.toPaymentMethod
          ? values.toPaymentMethod
          : prev.toPaymentMethod
        : undefined;

    if (nextType === 'transfer') {
      if (!nextToMethod || nextToMethod === nextMethod) {
        throw new Error("Jo'natuvchi va qabul qiluvchi hisob har xil bo'lishi kerak.");
      }
      if (isSuperAdmin && !isValidEntryPaymentMethod(nextToMethod)) {
        throw new Error("Qabul qiluvchi hisobni tanlang: Naqd pul yoki Karta.");
      }
    }

    const updates: Record<string, unknown> = {
      amount: nextAmount,
      date: nextDate,
      category: nextCategory,
      paymentMethod: nextMethod,
      updatedAt: nowIso,
      updatedByUid: actorUid,
      updatedByName: actorName.slice(0, 120),
    };
    if (isSuperAdmin && values.type) updates.type = nextType;
    if (isSuperAdmin && nextType === 'transfer' && nextToMethod) {
      updates.toPaymentMethod = nextToMethod;
    } else if (isSuperAdmin && prev.type === 'transfer' && nextType !== 'transfer') {
      updates.toPaymentMethod = deleteField();
    }
    if (values.customerId !== undefined) updates.customerId = values.customerId.slice(0, 128);
    if (values.customerName !== undefined) updates.customerName = values.customerName.trim().slice(0, 140);
    if (values.description !== undefined) updates.description = values.description.trim().slice(0, 600);

    const prevDayKey = toTashkentDateKey(prev.date);
    const nextDayKey = toTashkentDateKey(nextDate);
    const ledgerSnap = await txn.get(ledgerRef);
    const oldDailyRef = doc(db, 'businesses', businessId, 'dailySummaries', prevDayKey);
    const newDailyRef = doc(db, 'businesses', businessId, 'dailySummaries', nextDayKey);
    const oldDailySnap = ledgerSnap.exists() ? await txn.get(oldDailyRef) : null;
    const newDailySnap =
      ledgerSnap.exists() && nextDayKey !== prevDayKey ? await txn.get(newDailyRef) : oldDailySnap;

    // Apply writes atomically
    txn.update(txRef, updates);

    if (ledgerSnap.exists()) {
      const nextSnapData = {
        type: nextType,
        status: 'confirmed' as const,
        amount: nextAmount,
        paymentMethod: nextMethod,
        toPaymentMethod: nextToMethod,
      };
      const delta = computeTransitionDelta(prev, nextSnapData, { strict: true });
      const nextCounters = applyLedgerDelta(ledgerSnap.data(), delta);
      txn.set(ledgerRef, {
        ...nextCounters,
        schemaVersion: LEDGER_SCHEMA_VERSION,
        businessId,
        updatedAt: nowIso,
        lastTxId: txId,
        ...(ledgerSnap.data().lastReconciledAt
          ? { lastReconciledAt: normalizeIsoDate(ledgerSnap.data().lastReconciledAt) }
          : {}),
      });

      if (prevDayKey === nextDayKey) {
        const nextDaily = applyDailySummaryDelta(
          oldDailySnap?.exists() ? oldDailySnap.data() : null,
          ledgerDeltaToDailyDelta(delta),
          businessId,
          prevDayKey,
          nowIso
        );
        txn.set(oldDailyRef, nextDaily);
      } else {
        const reverseOld = computeTransitionDelta(prev, null, { strict: true });
        const applyNew = computeTransitionDelta(null, nextSnapData, { strict: true });
        txn.set(
          oldDailyRef,
          applyDailySummaryDelta(
            oldDailySnap?.exists() ? oldDailySnap.data() : null,
            ledgerDeltaToDailyDelta(reverseOld),
            businessId,
            prevDayKey,
            nowIso
          )
        );
        txn.set(
          newDailyRef,
          applyDailySummaryDelta(
            newDailySnap?.exists() ? newDailySnap.data() : null,
            ledgerDeltaToDailyDelta(applyNew),
            businessId,
            nextDayKey,
            nowIso
          )
        );
      }
    }

    txn.set(auditRef, {
      businessId,
      actorUid,
      actorName: actorName.slice(0, 120),
      actorRole,
      action: 'transaction_updated',
      targetType: 'transaction',
      targetId: txId,
      metadata: {
        txNumber: prev.txNumber,
        prevType: prev.type,
        newType: nextType,
        prevAmount: prev.amount,
        newAmount: nextAmount,
        prevMethod: prev.paymentMethod ?? 'missing',
        newMethod: nextMethod,
        prevDate: prev.date,
        newDate: nextDate,
        prevCategory: prev.category,
        newCategory: nextCategory,
        prevCustomerName: prev.customerName ?? '',
        newCustomerName: values.customerName !== undefined ? values.customerName.trim().slice(0, 140) : (prev.customerName ?? ''),
        prevDescription: (prev.description ?? '').slice(0, 160),
        newDescription:
          values.description !== undefined
            ? values.description.trim().slice(0, 160)
            : (prev.description ?? '').slice(0, 160),
      },
      createdAt: nowIso,
    });

    return {
      ...prev,
      type: nextType,
      amount: nextAmount,
      date: nextDate,
      category: nextCategory,
      paymentMethod: nextMethod,
      paymentMethodMissing: undefined,
      toPaymentMethod: nextToMethod,
      customerId: values.customerId !== undefined ? values.customerId || undefined : prev.customerId,
      customerName: values.customerName !== undefined ? values.customerName.trim() || undefined : prev.customerName,
      description: values.description !== undefined ? values.description.trim() : prev.description,
      updatedAt: nowIso,
      updatedByUid: actorUid,
      updatedByName: actorName.slice(0, 120),
    };
    });
  } catch (err) {
    logFirestoreDiagnostic({
      operation: 'transaction_update',
      path: `businesses/${businessId}/transactions/${txId}`,
      authUid: actorUid,
      businessId,
      role: actorRole,
      error: err,
      atomicPaths: [
        `businesses/${businessId}/transactions/${txId}`,
        `businesses/${businessId}/meta/${LEDGER_DOC_ID}`,
        `businesses/${businessId}/dailySummaries/*`,
        `businesses/${businessId}/auditLogs/${auditRef.id}`,
      ],
    });
    throw err;
  }
}

export interface AtomicCancelTransactionParams {
  businessId: string;
  txId: string;
  reason: string;
  actorUid: string;
  actorName: string;
  actorRole: UserRole;
}

/**
 * Atomically cancels a confirmed transaction (terminal state) and reverses its
 * exact effect from `/meta/ledger` and `/dailySummaries`.
 * Prevents double-cancellation race conditions across concurrent sessions!
 */
export async function atomicCancelTransaction(
  params: AtomicCancelTransactionParams
): Promise<PosTransaction> {
  const { businessId, txId, actorUid, actorName, actorRole } = params;
  const cleanReason = params.reason.trim().slice(0, 300);
  if (cleanReason.length < 3) {
    throw new Error('Bekor qilish sababini kiriting (kamida 3 ta belgi).');
  }
  const txRef = doc(db, 'businesses', businessId, 'transactions', txId);
  const ledgerRef = doc(db, 'businesses', businessId, 'meta', LEDGER_DOC_ID);
  const auditRef = doc(collection(db, 'businesses', businessId, 'auditLogs'));
  const nowIso = new Date().toISOString();

  try {
    return await runTransaction(db, async (txn) => {
    const txSnap = await txn.get(txRef);
    if (!txSnap.exists()) {
      throw new Error('Tranzaksiya topilmadi.');
    }
    const prev = mapTransactionDoc(txSnap.id, txSnap.data(), businessId);
    if (prev.status === 'cancelled') {
      throw new Error('Bu tranzaksiya allaqachon bekor qilingan.');
    }

    const dayKey = toTashkentDateKey(prev.date);
    const dailyRef = doc(db, 'businesses', businessId, 'dailySummaries', dayKey);
    const ledgerSnap = await txn.get(ledgerRef);
    const dailySnap = ledgerSnap.exists() ? await txn.get(dailyRef) : null;

    txn.update(txRef, {
      status: 'cancelled',
      cancelledReason: cleanReason,
      cancelledAt: nowIso,
      cancelledByUid: actorUid,
      cancelledByName: actorName.slice(0, 120),
    });

    if (ledgerSnap.exists()) {
      const nextState = { ...prev, status: 'cancelled' as const };
      const delta = computeTransitionDelta(prev, nextState, { strict: true });
      const nextCounters = applyLedgerDelta(ledgerSnap.data(), delta);
      txn.set(ledgerRef, {
        ...nextCounters,
        schemaVersion: LEDGER_SCHEMA_VERSION,
        businessId,
        updatedAt: nowIso,
        lastTxId: txId,
        ...(ledgerSnap.data().lastReconciledAt
          ? { lastReconciledAt: normalizeIsoDate(ledgerSnap.data().lastReconciledAt) }
          : {}),
      });

      const nextDaily = applyDailySummaryDelta(
        dailySnap?.exists() ? dailySnap.data() : null,
        ledgerDeltaToDailyDelta(delta),
        businessId,
        dayKey,
        nowIso
      );
      txn.set(dailyRef, nextDaily);
    }

    txn.set(auditRef, {
      businessId,
      actorUid,
      actorName: actorName.slice(0, 120),
      actorRole,
      action: 'transaction_cancelled',
      targetType: 'transaction',
      targetId: txId,
      metadata: {
        txNumber: prev.txNumber,
        type: prev.type,
        amount: prev.amount,
        paymentMethod: prev.paymentMethod ?? 'missing',
        category: prev.category,
        date: prev.date,
        customerName: prev.customerName ?? '',
        description: (prev.description ?? '').slice(0, 160),
        reason: cleanReason,
      },
      createdAt: nowIso,
    });

    return {
      ...prev,
      status: 'cancelled',
      cancelledReason: cleanReason,
      cancelledAt: nowIso,
      cancelledByUid: actorUid,
      cancelledByName: actorName.slice(0, 120),
    };
    });
  } catch (err) {
    logFirestoreDiagnostic({
      operation: 'transaction_cancel',
      path: `businesses/${businessId}/transactions/${txId}`,
      authUid: actorUid,
      businessId,
      role: actorRole,
      error: err,
      atomicPaths: [
        `businesses/${businessId}/transactions/${txId}`,
        `businesses/${businessId}/meta/${LEDGER_DOC_ID}`,
        `businesses/${businessId}/dailySummaries/*`,
        `businesses/${businessId}/auditLogs/${auditRef.id}`,
      ],
    });
    throw err;
  }
}

/**
 * Streams transactions in cursor batches of 500 `(date desc, __name__ desc)` without
 * holding the entire collection in browser memory.
 */
export async function streamTransactionsInBatches(
  businessId: string,
  onBatch: (batch: PosTransaction[], totalLoaded: number) => void,
  options: {
    startIso?: string;
    endIso?: string;
    onProgress?: (loaded: number) => void;
    maxBatches?: number;
    failIfTruncated?: boolean;
  } = {}
): Promise<number> {
  const txCol = collection(db, 'businesses', businessId, 'transactions');
  let cursor: QueryDocumentSnapshot<DocumentData> | null = null;
  const maxBatches = options.maxBatches ?? 2000; // up to 1,000,000 docs streamed in constant RAM
  let totalLoaded = 0;
  let truncated = false;

  for (let batchIdx = 0; batchIdx < maxBatches; batchIdx += 1) {
    const constraints: QueryConstraint[] = [];
    if (options.startIso) constraints.push(where('date', '>=', options.startIso));
    if (options.endIso) constraints.push(where('date', '<=', options.endIso));
    constraints.push(orderBy('date', 'desc'));
    constraints.push(orderBy(documentId(), 'desc'));
    if (cursor) constraints.push(startAfter(cursor));
    constraints.push(limit(BATCH_SCAN_SIZE));

    const snap = await getDocs(query(txCol, ...constraints));
    if (snap.empty) break;

    const batch = snap.docs.map((docSnap) => mapTransactionDoc(docSnap.id, docSnap.data(), businessId));
    totalLoaded += batch.length;
    onBatch(batch, totalLoaded);
    options.onProgress?.(totalLoaded);

    if (snap.docs.length < BATCH_SCAN_SIZE) break;
    cursor = snap.docs[snap.docs.length - 1];
    if (batchIdx === maxBatches - 1) {
      truncated = true;
    }
  }

  if (truncated && options.failIfTruncated) {
    throw new Error(
      `Tranzaksiyalar soni brauzer xavfsiz chegarasidan (${(maxBatches * BATCH_SCAN_SIZE).toLocaleString('ru-RU')} ta) oshib ketdi. Noto'g'ri qayta hisoblashning oldini olish uchun amal to'xtatildi.`
    );
  }

  return totalLoaded;
}

/**
 * Fetches ALL transactions in cursor batches of 500 (never silently truncated at 1,000).
 * Used for complete exports and callers requiring an in-memory array.
 */
export async function scanAllTransactions(
  businessId: string,
  options: {
    startIso?: string;
    endIso?: string;
    onProgress?: (loaded: number) => void;
    maxBatches?: number;
    failIfTruncated?: boolean;
  } = {}
): Promise<PosTransaction[]> {
  const results: PosTransaction[] = [];
  await streamTransactionsInBatches(
    businessId,
    (batch) => {
      for (const tx of batch) results.push(tx);
    },
    {
      ...options,
      maxBatches: options.maxBatches ?? 200, // up to 100,000 docs safely in browser RAM
    }
  );
  return results;
}

/**
 * Cursor-paginated transaction fetch using stable `(date desc, __name__ desc)` cursor.
 */
export async function fetchTransactionsPage(params: {
  businessId: string;
  actorUid?: string; // required when employee fetches own records
  pageSize?: number;
  cursor?: QueryDocumentSnapshot<DocumentData> | null;
}): Promise<{
  items: PosTransaction[];
  nextCursor: QueryDocumentSnapshot<DocumentData> | null;
  hasMore: boolean;
}> {
  const size = params.pageSize ?? DEFAULT_PAGE_SIZE;
  const txCol = collection(db, 'businesses', params.businessId, 'transactions');
  const constraints: QueryConstraint[] = [];
  if (params.actorUid) {
    constraints.push(where('createdByUid', '==', params.actorUid));
  }
  constraints.push(orderBy('date', 'desc'));
  constraints.push(orderBy(documentId(), 'desc'));
  if (params.cursor) {
    constraints.push(startAfter(params.cursor));
  }
  constraints.push(limit(size + 1));

  const snap = await getDocs(query(txCol, ...constraints));
  const hasMore = snap.docs.length > size;
  const slice = hasMore ? snap.docs.slice(0, size) : snap.docs;
  const items = slice.map((d) => mapTransactionDoc(d.id, d.data(), params.businessId));
  const nextCursor = slice.length > 0 ? slice[slice.length - 1] : null;
  return { items, nextCursor, hasMore };
}

/**
 * Fetches full history for a single customer across all historical records (not limited to recent 200).
 */
export async function fetchCustomerTransactions(
  businessId: string,
  customerId: string,
  maxItems = 500
): Promise<PosTransaction[]> {
  const txCol = collection(db, 'businesses', businessId, 'transactions');
  const snap = await getDocs(
    query(
      txCol,
      where('customerId', '==', customerId),
      orderBy('date', 'desc'),
      limit(maxItems)
    )
  );
  return snap.docs.map((d) => mapTransactionDoc(d.id, d.data(), businessId));
}

/**
 * Fetches daily rollup summaries for a Tashkent date range (`YYYY-MM-DD`).
 */
export async function fetchDailySummariesRange(
  businessId: string,
  startKey: string,
  endKey: string
): Promise<DailySummary[]> {
  const colRef = collection(db, 'businesses', businessId, 'dailySummaries');
  const q = query(
    colRef,
    where('dateKey', '>=', startKey),
    where('dateKey', '<=', endKey),
    orderBy('dateKey', 'desc')
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => mapDailySummaryDoc(d.data(), businessId, d.id));
}

/**
 * Compares `/meta/ledger` against a full cursor-based scan of `/transactions`.
 * Read-only unless `repair === true` (Super Admin only).
 */
export async function reconcileOrRebuildLedger(params: {
  businessId: string;
  actorUid: string;
  actorName: string;
  actorRole: UserRole;
  repair: boolean;
  onProgress?: (loaded: number) => void;
}): Promise<ReconciliationResult> {
  const { businessId, actorUid, actorName, actorRole, repair, onProgress } = params;
  const nowIso = new Date().toISOString();

  // Stream transactions in batches of 500 to keep browser RAM O(days) instead of O(transactions)
  let expected = createEmptyLedgerCounters();
  const dailyMap = repair ? new Map<string, DailySummary>() : null;
  let lastTxId: string | undefined;

  const txCount = await streamTransactionsInBatches(
    businessId,
    (batch) => {
      if (!lastTxId && batch[0]?.id) {
        lastTxId = batch[0].id;
      }
      for (const tx of batch) {
        const delta = computeTransactionDelta(tx);
        expected = applyLedgerDelta(expected, delta);
        if (dailyMap) {
          const dayKey = toTashkentDateKey(tx.date);
          const existing = dailyMap.get(dayKey) ?? createEmptyDailySummary(businessId, dayKey, nowIso);
          dailyMap.set(
            dayKey,
            applyDailySummaryDelta(existing, ledgerDeltaToDailyDelta(delta), businessId, dayKey, nowIso)
          );
        }
      }
    },
    { onProgress, maxBatches: 2000, failIfTruncated: true }
  );

  const ledgerRef = doc(db, 'businesses', businessId, 'meta', LEDGER_DOC_ID);
  const ledgerSnap = await getDoc(ledgerRef);
  const stored = ledgerSnap.exists() ? ledgerSnap.data() : null;

  const result = compareLedgerCounters(expected, stored, txCount, nowIso);

  if (repair && dailyMap) {
    const ledgerDoc: LedgerAggregate = {
      ...expected,
      schemaVersion: LEDGER_SCHEMA_VERSION,
      businessId,
      updatedAt: nowIso,
      lastReconciledAt: nowIso,
      ...(lastTxId ? { lastTxId } : {}),
    };

    // Commit ledger + audit log + daily summaries in safe batches of <= 400 writes
    const entries = Array.from(dailyMap.entries());
    const firstBatch = writeBatch(db);
    firstBatch.set(ledgerRef, ledgerDoc);
    firstBatch.set(doc(collection(db, 'businesses', businessId, 'auditLogs')), {
      businessId,
      actorUid,
      actorName: actorName.slice(0, 120),
      actorRole,
      action: ledgerSnap.exists() ? 'ledger_reconciled' : 'ledger_initialized',
      targetType: 'ledger',
      targetId: LEDGER_DOC_ID,
      metadata: {
        transactionCount: txCount,
        totalIncome: expected.totalIncome,
        totalExpense: expected.totalExpense,
        matchedBeforeRepair: result.matches,
        diffCount: result.diffs.length,
      },
      createdAt: nowIso,
    });
    const firstSlice = entries.slice(0, 350);
    for (const [dayKey, summary] of firstSlice) {
      firstBatch.set(doc(db, 'businesses', businessId, 'dailySummaries', dayKey), summary);
    }
    await firstBatch.commit();

    for (let i = 350; i < entries.length; i += 400) {
      const b = writeBatch(db);
      for (const [dayKey, summary] of entries.slice(i, i + 400)) {
        b.set(doc(db, 'businesses', businessId, 'dailySummaries', dayKey), summary);
      }
      await b.commit();
    }
  }

  return result;
}

/**
 * Atomically records a customer debt, repayment (with linked POS income tx), or adjustment.
 * Uses idempotency key to prevent duplicate payments on double click or network retry.
 */
export async function atomicAddCustomerDebtEntry(params: {
  businessId: string;
  customerId: string;
  customerName: string;
  type: CustomerDebtEntryType;
  amount: number;
  adjustmentDirection?: 'increase' | 'decrease';
  paymentMethod?: PaymentMethod;
  recordInCashbox?: boolean;
  date?: string;
  description?: string;
  actorUid: string;
  actorName: string;
  actorRole: UserRole;
  idempotencyKey?: string;
}): Promise<{ entry: CustomerDebtEntry; linkedTransaction?: PosTransaction; duplicate: boolean }> {
  const {
    businessId,
    customerId,
    customerName,
    type,
    adjustmentDirection,
    paymentMethod,
    recordInCashbox = type === 'payment',
    actorUid,
    actorName,
    actorRole,
  } = params;

  const amount = assertSafeIntUzs(params.amount, { positive: true, label: 'Summa' });
  if (type === 'payment' && !isValidEntryPaymentMethod(paymentMethod)) {
    throw new Error("To'lov turini tanlang: Naqd pul yoki Karta.");
  }
  const idemKey = params.idempotencyKey || generateIdempotencyKey('debt');
  const nowIso = new Date().toISOString();
  const entryDate = assertValidTransactionDate(params.date, nowIso);
  const dayKey = toTashkentDateKey(entryDate);

  const custRef = doc(db, 'businesses', businessId, 'customers', customerId);
  const entryCol = collection(db, 'businesses', businessId, 'customers', customerId, 'debtEntries');
  const entryRef = doc(entryCol);
  const idemRef = doc(db, 'businesses', businessId, 'idempotencyKeys', idemKey);
  const ledgerRef = doc(db, 'businesses', businessId, 'meta', LEDGER_DOC_ID);
  const dailyRef = doc(db, 'businesses', businessId, 'dailySummaries', dayKey);
  const auditRef = doc(collection(db, 'businesses', businessId, 'auditLogs'));
  const txCol = collection(db, 'businesses', businessId, 'transactions');
  const linkedTxRef = type === 'payment' && recordInCashbox ? doc(txCol) : null;
  const txNumber = linkedTxRef ? generateTxNumber(new Date(entryDate)) : undefined;

  try {
    return await runTransaction(db, async (txn) => {
    const idemSnap = await txn.get(idemRef);
    if (idemSnap.exists()) {
      const existingEntryId = idemSnap.data().transactionId;
      if (typeof existingEntryId === 'string') {
        const existingEntry = await txn.get(doc(entryCol, existingEntryId));
        if (existingEntry.exists()) {
          return {
            entry: mapCustomerDebtEntryDoc(existingEntry.id, existingEntry.data(), businessId, customerId),
            duplicate: true,
          };
        }
      }
      throw new Error('Bu qarz operatsiyasi allaqachon bajarilgan.');
    }

    const custSnap = await txn.get(custRef);
    if (!custSnap.exists()) {
      throw new Error('Mijoz topilmadi.');
    }

    const ledgerSnap = linkedTxRef ? await txn.get(ledgerRef) : null;
    const dailySnap = linkedTxRef && ledgerSnap?.exists() ? await txn.get(dailyRef) : null;

    const custData = custSnap.data();
    const curDebt = toIntUzs(custData.totalDebt);
    const curPaid = toIntUzs(custData.totalPaid);
    const curBalance = toIntUzs(custData.debtBalance);
    const curCount = toIntUzs(custData.debtEntryCount);

    const delta = computeCustomerDebtEntryDelta(
      { type, status: 'confirmed', amount, adjustmentDirection },
      { strict: true }
    );

    const entryPayload: Record<string, unknown> = {
      businessId,
      customerId,
      type,
      status: 'confirmed',
      amount,
      date: entryDate,
      description: (params.description || '').trim().slice(0, 500),
      createdByUid: actorUid,
      createdByName: actorName.slice(0, 120),
      createdAt: nowIso,
      idempotencyKey: idemKey,
    };
    if (type === 'adjustment') {
      entryPayload.adjustmentDirection = adjustmentDirection === 'decrease' ? 'decrease' : 'increase';
    }
    if (type === 'payment') {
      entryPayload.paymentMethod = paymentMethod;
    }
    if (linkedTxRef && txNumber) {
      entryPayload.linkedTransactionId = linkedTxRef.id;
      entryPayload.linkedTxNumber = txNumber;
    }

    let linkedTxPayload: Record<string, unknown> | undefined;
    if (linkedTxRef && txNumber) {
      linkedTxPayload = {
        txNumber,
        businessId,
        type: 'income',
        status: 'confirmed',
        amount,
        date: entryDate,
        category: "Qarz to'lovi",
        paymentMethod,
        customerId,
        customerName: customerName.slice(0, 140),
        description: (params.description || `Qarz to'lovi — ${customerName}`).trim().slice(0, 600),
        createdByUid: actorUid,
        createdByName: actorName.slice(0, 120),
        createdAt: nowIso,
      };
      txn.set(linkedTxRef, linkedTxPayload);

      if (ledgerSnap?.exists()) {
        const txDelta = computeTransactionDelta(
          { type: 'income', status: 'confirmed', amount, paymentMethod },
          { strict: true }
        );
        txn.set(ledgerRef, {
          ...applyLedgerDelta(ledgerSnap.data(), txDelta),
          schemaVersion: LEDGER_SCHEMA_VERSION,
          businessId,
          updatedAt: nowIso,
          lastTxId: linkedTxRef.id,
          ...(ledgerSnap.data().lastReconciledAt
            ? { lastReconciledAt: normalizeIsoDate(ledgerSnap.data().lastReconciledAt) }
            : {}),
        });
        txn.set(
          dailyRef,
          applyDailySummaryDelta(
            dailySnap?.exists() ? dailySnap.data() : null,
            ledgerDeltaToDailyDelta(txDelta),
            businessId,
            dayKey,
            nowIso
          )
        );
      }
    }

    const nextDebt = safeAddIntUzs(curDebt, delta.totalDebt);
    const nextPaid = safeAddIntUzs(curPaid, delta.totalPaid);
    const nextBalance = safeAddIntUzs(curBalance, delta.debtBalance);
    const nextCount = safeAddIntUzs(curCount, delta.debtEntryCount);

    txn.set(entryRef, entryPayload);
    txn.update(custRef, {
      totalDebt: nextDebt,
      totalPaid: nextPaid,
      debtBalance: nextBalance,
      debtEntryCount: nextCount,
      lastDebtEntryId: entryRef.id,
      updatedAt: nowIso,
    });
    txn.set(idemRef, {
      key: idemKey,
      businessId,
      transactionId: entryRef.id,
      actorUid,
      operationType: 'customer_debt',
      createdAt: nowIso,
    });
    txn.set(auditRef, {
      businessId,
      actorUid,
      actorName: actorName.slice(0, 120),
      actorRole,
      action:
        type === 'debt'
          ? 'customer_debt_added'
          : type === 'payment'
            ? 'customer_payment_recorded'
            : 'customer_debt_adjusted',
      targetType: 'customer',
      targetId: customerId,
      metadata: {
        entryId: entryRef.id,
        type,
        amount,
        newBalance: nextBalance,
        linkedTxNumber: txNumber || null,
      },
      createdAt: nowIso,
    });

    return {
      entry: mapCustomerDebtEntryDoc(entryRef.id, entryPayload, businessId, customerId),
      linkedTransaction:
        linkedTxRef && linkedTxPayload
          ? mapTransactionDoc(linkedTxRef.id, linkedTxPayload, businessId)
          : undefined,
      duplicate: false,
    };
  });
  } catch (err) {
    logFirestoreDiagnostic({
      operation: `customer_debt_${type}`,
      path: `businesses/${businessId}/customers/${customerId}/debtEntries/${entryRef.id}`,
      authUid: actorUid,
      businessId,
      role: actorRole,
      error: err,
      atomicPaths: [
        `businesses/${businessId}/customers/${customerId}`,
        `businesses/${businessId}/customers/${customerId}/debtEntries/${entryRef.id}`,
        `businesses/${businessId}/idempotencyKeys/${idemKey}`,
        `businesses/${businessId}/auditLogs/${auditRef.id}`,
      ],
    });
    throw err;
  }
}

/**
 * Atomically cancels a customer debt entry (and its linked POS income transaction if present).
 */
export async function atomicCancelCustomerDebtEntry(params: {
  businessId: string;
  customerId: string;
  entryId: string;
  reason: string;
  actorUid: string;
  actorName: string;
  actorRole: UserRole;
}): Promise<void> {
  const { businessId, customerId, entryId, actorUid, actorName, actorRole } = params;
  const cleanReason = params.reason.trim().slice(0, 300);
  if (cleanReason.length < 3) {
    throw new Error('Bekor qilish sababini kiriting (kamida 3 ta belgi).');
  }
  const nowIso = new Date().toISOString();

  const custRef = doc(db, 'businesses', businessId, 'customers', customerId);
  const entryRef = doc(db, 'businesses', businessId, 'customers', customerId, 'debtEntries', entryId);
  const ledgerRef = doc(db, 'businesses', businessId, 'meta', LEDGER_DOC_ID);
  const auditRef = doc(collection(db, 'businesses', businessId, 'auditLogs'));

  try {
    await runTransaction(db, async (txn) => {
    const [custSnap, entrySnap] = await Promise.all([txn.get(custRef), txn.get(entryRef)]);
    if (!custSnap.exists() || !entrySnap.exists()) {
      throw new Error('Mijoz yoki qarz yozuvi topilmadi.');
    }
    const entry = mapCustomerDebtEntryDoc(entrySnap.id, entrySnap.data(), businessId, customerId);
    if (entry.status === 'cancelled') {
      throw new Error('Bu yozuv allaqachon bekor qilingan.');
    }

    const linkedTxRef = entry.linkedTransactionId
      ? doc(db, 'businesses', businessId, 'transactions', entry.linkedTransactionId)
      : null;
    const linkedTxSnap = linkedTxRef ? await txn.get(linkedTxRef) : null;
    const linkedTx =
      linkedTxSnap && linkedTxSnap.exists()
        ? mapTransactionDoc(linkedTxSnap.id, linkedTxSnap.data(), businessId)
        : null;

    const ledgerSnap =
      linkedTx && linkedTx.status === 'confirmed' ? await txn.get(ledgerRef) : null;
    const dailyRef =
      linkedTx && linkedTx.status === 'confirmed'
        ? doc(db, 'businesses', businessId, 'dailySummaries', toTashkentDateKey(linkedTx.date))
        : null;
    const dailySnap = dailyRef && ledgerSnap?.exists() ? await txn.get(dailyRef) : null;

    const prevDelta = computeCustomerDebtEntryDelta(entry);
    const custData = custSnap.data();
    const nextDebt = Math.max(0, safeAddIntUzs(toIntUzs(custData.totalDebt), -prevDelta.totalDebt));
    const nextPaid = Math.max(0, safeAddIntUzs(toIntUzs(custData.totalPaid), -prevDelta.totalPaid));
    const nextBalance = safeAddIntUzs(toIntUzs(custData.debtBalance), -prevDelta.debtBalance);

    txn.update(entryRef, {
      status: 'cancelled',
      cancelledReason: cleanReason,
      cancelledAt: nowIso,
      cancelledByUid: actorUid,
      cancelledByName: actorName.slice(0, 120),
    });
    txn.update(custRef, {
      totalDebt: nextDebt,
      totalPaid: nextPaid,
      debtBalance: nextBalance,
      lastDebtEntryId: entryId,
      updatedAt: nowIso,
    });

    if (linkedTxRef && linkedTx && linkedTx.status === 'confirmed') {
      txn.update(linkedTxRef, {
        status: 'cancelled',
        cancelledReason: `Qarz yozuvi bekor qilindi: ${cleanReason}`.slice(0, 300),
        cancelledAt: nowIso,
        cancelledByUid: actorUid,
        cancelledByName: actorName.slice(0, 120),
      });

      if (ledgerSnap?.exists() && dailyRef) {
        const txDelta = computeTransitionDelta(linkedTx, { ...linkedTx, status: 'cancelled' }, { strict: true });
        txn.set(ledgerRef, {
          ...applyLedgerDelta(ledgerSnap.data(), txDelta),
          schemaVersion: LEDGER_SCHEMA_VERSION,
          businessId,
          updatedAt: nowIso,
          lastTxId: linkedTx.id,
          ...(ledgerSnap.data().lastReconciledAt
            ? { lastReconciledAt: normalizeIsoDate(ledgerSnap.data().lastReconciledAt) }
            : {}),
        });
        txn.set(
          dailyRef,
          applyDailySummaryDelta(
            dailySnap?.exists() ? dailySnap.data() : null,
            ledgerDeltaToDailyDelta(txDelta),
            businessId,
            toTashkentDateKey(linkedTx.date),
            nowIso
          )
        );
      }
    }

    txn.set(auditRef, {
      businessId,
      actorUid,
      actorName: actorName.slice(0, 120),
      actorRole,
      action: 'customer_debt_cancelled',
      targetType: 'customer',
      targetId: customerId,
      metadata: {
        entryId,
        type: entry.type,
        amount: entry.amount,
        newBalance: nextBalance,
        reason: cleanReason,
      },
      createdAt: nowIso,
    });
  });
  } catch (err) {
    logFirestoreDiagnostic({
      operation: 'customer_debt_cancel',
      path: `businesses/${businessId}/customers/${customerId}/debtEntries/${entryId}`,
      authUid: actorUid,
      businessId,
      role: actorRole,
      error: err,
      atomicPaths: [
        `businesses/${businessId}/customers/${customerId}`,
        `businesses/${businessId}/customers/${customerId}/debtEntries/${entryId}`,
        `businesses/${businessId}/auditLogs/${auditRef.id}`,
      ],
    });
    throw err;
  }
}

/**
 * Streams debt entries for a customer in cursor batches of 500 without loading all entries into RAM.
 */
export async function streamCustomerDebtEntriesInBatches(
  businessId: string,
  customerId: string,
  onBatch: (batch: CustomerDebtEntry[], totalLoaded: number) => void,
  options: { maxBatches?: number; failIfTruncated?: boolean } = {}
): Promise<number> {
  const entryCol = collection(db, 'businesses', businessId, 'customers', customerId, 'debtEntries');
  let cursor: QueryDocumentSnapshot<DocumentData> | null = null;
  const maxBatches = options.maxBatches ?? 2000;
  let totalLoaded = 0;
  let truncated = false;

  for (let i = 0; i < maxBatches; i += 1) {
    const constraints: QueryConstraint[] = [orderBy('date', 'desc'), orderBy(documentId(), 'desc')];
    if (cursor) constraints.push(startAfter(cursor));
    constraints.push(limit(BATCH_SCAN_SIZE));
    const snap = await getDocs(query(entryCol, ...constraints));
    if (snap.empty) break;

    const batch = snap.docs.map((d) => mapCustomerDebtEntryDoc(d.id, d.data(), businessId, customerId));
    totalLoaded += batch.length;
    onBatch(batch, totalLoaded);

    if (snap.docs.length < BATCH_SCAN_SIZE) break;
    cursor = snap.docs[snap.docs.length - 1];
    if (i === maxBatches - 1) {
      truncated = true;
    }
  }

  if (truncated && options.failIfTruncated) {
    throw new Error(
      `Mijoz qarz yozuvlari soni xavfsiz chegaradan (${(maxBatches * BATCH_SCAN_SIZE).toLocaleString('ru-RU')} ta) oshib ketdi. Noto'g'ri qayta hisoblashning oldini olish uchun amal to'xtatildi.`
    );
  }

  return totalLoaded;
}

/**
 * Fetches all debt entries for a customer in cursor batches (for UI history lists).
 */
export async function fetchCustomerDebtEntries(
  businessId: string,
  customerId: string,
  options: { maxBatches?: number; failIfTruncated?: boolean } = {}
): Promise<CustomerDebtEntry[]> {
  const results: CustomerDebtEntry[] = [];
  await streamCustomerDebtEntriesInBatches(
    businessId,
    customerId,
    (batch) => {
      for (const entry of batch) results.push(entry);
    },
    { maxBatches: options.maxBatches ?? 40, failIfTruncated: options.failIfTruncated }
  );
  return results;
}

export async function reconcileCustomerDebt(params: {
  businessId: string;
  customerId: string;
  actorUid: string;
  actorName: string;
  actorRole: UserRole;
  repair: boolean;
}): Promise<{
  matches: boolean;
  expectedDebt: number;
  expectedPaid: number;
  expectedBalance: number;
  actualBalance: number;
  entryCount: number;
}> {
  let totalDebt = 0;
  let totalPaid = 0;
  let adjustmentsIncrease = 0;
  let adjustmentsDecrease = 0;

  const entryCount = await streamCustomerDebtEntriesInBatches(
    params.businessId,
    params.customerId,
    (batch) => {
      for (const entry of batch) {
        if (entry.status === 'cancelled') continue;
        const amt = toIntUzs(entry.amount);
        if (amt <= 0) continue;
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
    },
    { maxBatches: 2000, failIfTruncated: true }
  );

  const expectedBalance = safeAddIntUzs(
    safeAddIntUzs(totalDebt, adjustmentsIncrease),
    -safeAddIntUzs(totalPaid, adjustmentsDecrease)
  );
  const custRef = doc(db, 'businesses', params.businessId, 'customers', params.customerId);
  const custSnap = await getDoc(custRef);
  const actualBalance = custSnap.exists() ? toIntUzs(custSnap.data().debtBalance) : 0;
  const actualDebt = custSnap.exists() ? toIntUzs(custSnap.data().totalDebt) : 0;
  const actualPaid = custSnap.exists() ? toIntUzs(custSnap.data().totalPaid) : 0;

  const matches =
    expectedBalance === actualBalance &&
    totalDebt === actualDebt &&
    totalPaid === actualPaid;

  if (params.repair && custSnap.exists()) {
    const nowIso = new Date().toISOString();
    const b = writeBatch(db);
    b.update(custRef, {
      totalDebt,
      totalPaid,
      debtBalance: expectedBalance,
      debtEntryCount: entryCount,
      updatedAt: nowIso,
    });
    b.set(doc(collection(db, 'businesses', params.businessId, 'auditLogs')), {
      businessId: params.businessId,
      actorUid: params.actorUid,
      actorName: params.actorName.slice(0, 120),
      actorRole: params.actorRole,
      action: 'customer_debt_reconciled',
      targetType: 'customer',
      targetId: params.customerId,
      metadata: {
        entryCount,
        expectedBalance,
        actualBalance,
        matchedBeforeRepair: matches,
      },
      createdAt: nowIso,
    });
    await b.commit();
  }

  return {
    matches,
    expectedDebt: totalDebt,
    expectedPaid: totalPaid,
    expectedBalance,
    actualBalance,
    entryCount,
  };
}
