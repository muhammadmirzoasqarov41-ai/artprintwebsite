"use client";

import React, { createContext, useContext, useEffect, useMemo, useState, useCallback, useRef } from 'react';
import {
  collection,
  doc,
  documentId,
  onSnapshot,
  orderBy,
  query,
  where,
  setDoc,
  addDoc,
  updateDoc,
  deleteDoc,
  getDoc,
  getDocs,
  limit,
  Timestamp,
  type DocumentData,
  type QueryDocumentSnapshot,
  type UpdateData,
} from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useAuth } from '@/contexts/AuthContext';
import { useAlert } from '@/contexts/AlertContext';
import {
  buildFirestoreErrorInfo,
  formatFirestoreErrorUz,
  logFirestoreDiagnostic,
  OperationType,
  type FirestoreErrorDisplayContext,
} from '@/lib/firestoreErrors';
import { assertSafeIntUzs, toIntUzs } from '@/lib/currencyUtils';
import {
  applyLedgerDelta,
  computeAccountingSummary,
  computeSummaryFromLedger,
  computeTransactionDelta,
  createEmptyLedgerCounters,
  generateIdempotencyKey,
  isValidEntryPaymentMethod,
} from '@/lib/accounting';
import { validateCustomerInput } from '@/lib/customerUtils';
import {
  atomicAddCustomerDebtEntry,
  atomicCancelCustomerDebtEntry,
  atomicCancelTransaction,
  atomicCreateTransaction,
  atomicUpdateTransaction,
  fetchCustomerDebtEntries,
  fetchCustomerTransactions,
  fetchDailySummariesRange,
  fetchTransactionsPage,
  LEDGER_DOC_ID,
  mapLedgerDoc,
  mapTransactionDoc,
  reconcileCustomerDebt,
  reconcileOrRebuildLedger,
  scanAllTransactions,
  streamTransactionsInBatches,
} from '@/lib/ledgerService';
import {
  getRolePermissions,
  isValidPassword,
  isValidUsername,
  normalizeRole,
  normalizeUsername,
} from '@/lib/authUtils';
import { provisionStaffAuthAccount } from '@/lib/provisioning';
import {
  DEFAULT_EXPENSE_CATEGORIES,
  DEFAULT_INCOME_CATEGORIES,
  type AccountingSummary,
  type AppNotification,
  type AuditLog,
  type Business,
  type BusinessMember,
  type Customer,
  type CustomerDebtEntry,
  type CustomerDebtEntryType,
  type DailySummary,
  type EmployeeReport,
  type LedgerAggregate,
  type LedgerCounters,
  type PaymentMethod,
  type PosTransaction,
  type ReconciliationResult,
  type ReportStatus,
  type TransactionFormValues,
  type UserRole,
} from '@/types';

const REALTIME_TX_LIMIT = 200;

function getErrorCode(err: unknown): string | undefined {
  if (typeof err === 'object' && err !== null && 'code' in err && typeof err.code === 'string') {
    return err.code;
  }
  return undefined;
}

function getErrorMessage(
  err: unknown,
  fallback: string,
  context?: FirestoreErrorDisplayContext
): string {
  return formatFirestoreErrorUz(err, fallback, context);
}

type BusinessSettingsUpdateFields = {
  name?: string;
  phone?: string;
  address?: string;
  openingCashBalance?: number;
  openingBankBalance?: number;
  incomeCategories?: string[];
  expenseCategories?: string[];
  updatedAt: string;
};

type MemberUpdateFields = {
  displayName?: string;
  phone?: string;
  role?: UserRole;
  canAddTransactions?: boolean;
  maxExpenseAmount?: number;
  active?: boolean;
  mustChangePassword?: boolean;
};

type UserProfileUpdateFields = {
  displayName?: string;
  phone?: string;
  role?: UserRole;
  active?: boolean;
  mustChangePassword?: boolean;
};

interface CreateStaffInput {
  displayName: string;
  username: string;
  initialPassword: string;
  role: UserRole;
  phone?: string;
  canAddTransactions: boolean;
  maxExpenseAmount: number;
  active: boolean;
}

interface AddTransactionOptions {
  idempotencyKey?: string;
  silent?: boolean;
}

interface AddCustomerDebtInput {
  customerId: string;
  customerName: string;
  type: CustomerDebtEntryType;
  amount: number;
  adjustmentDirection?: 'increase' | 'decrease';
  paymentMethod?: PaymentMethod;
  recordInCashbox?: boolean;
  date?: string;
  description?: string;
  idempotencyKey?: string;
}

interface PosDataContextValue {
  business: Business | null;
  transactions: PosTransaction[];
  customers: Customer[];
  members: BusinessMember[];
  reports: EmployeeReport[];
  auditLogs: AuditLog[];
  notifications: AppNotification[];
  summary: AccountingSummary;
  ledgerAggregate: LedgerAggregate | null;
  ledgerInitialized: boolean;
  ledgerReconciling: boolean;
  hasMoreTransactions: boolean;
  loadingMoreTransactions: boolean;
  dataLoading: boolean;
  summaryLoading: boolean;
  role: UserRole;
  isSuperAdmin: boolean;
  isBoss: boolean;
  isEmployee: boolean;
  isBossOrAdmin: boolean;
  canViewFullFinance: boolean;
  canViewCustomers: boolean;
  canManageUsers: boolean;
  canCreateBossOrAdmin: boolean;
  canManageSettings: boolean;
  canViewAuditLogs: boolean;
  canAddIncome: boolean;
  canAddExpense: boolean;
  canAddTransfer: boolean;
  canEditOrCancel: boolean;
  canEditTransaction: boolean;
  canCancelTransaction: boolean;
  canManageCustomers: boolean;
  canReviewReports: boolean;
  canSendAnnouncements: boolean;
  maxExpenseLimit: number;
  legacyCount: number;
  writeAuditLog: (
    action: string,
    targetType?: string,
    targetId?: string,
    metadata?: Record<string, string | number | boolean | null>
  ) => Promise<void>;
  loadMoreTransactions: () => Promise<number>;
  fetchRangeTransactions: (startIso?: string, endIso?: string) => Promise<PosTransaction[]>;
  fetchDailySummaries: (startKey: string, endKey: string) => Promise<DailySummary[]>;
  reconcileLedger: (repair: boolean) => Promise<ReconciliationResult | null>;
  addTransaction: (values: TransactionFormValues, options?: AddTransactionOptions) => Promise<PosTransaction | null>;
  updateTransaction: (txId: string, values: Partial<TransactionFormValues>) => Promise<boolean>;
  cancelTransaction: (txId: string, reason: string) => Promise<boolean>;
  addCustomer: (data: {
    name: string;
    phone?: string;
    telegramUsername?: string;
    note?: string;
  }) => Promise<Customer | null>;
  updateCustomer: (
    id: string,
    data: { name: string; phone?: string; telegramUsername?: string; note?: string }
  ) => Promise<boolean>;
  deleteCustomer: (id: string) => Promise<boolean>;
  fetchCustomerHistory: (customerId: string) => Promise<PosTransaction[]>;
  fetchCustomerDebts: (customerId: string) => Promise<CustomerDebtEntry[]>;
  addCustomerDebt: (input: AddCustomerDebtInput) => Promise<CustomerDebtEntry | null>;
  cancelCustomerDebt: (customerId: string, entryId: string, reason: string) => Promise<boolean>;
  reconcileCustomer: (
    customerId: string,
    repair: boolean
  ) => Promise<{
    matches: boolean;
    expectedDebt: number;
    expectedPaid: number;
    expectedBalance: number;
    actualBalance: number;
    entryCount: number;
  } | null>;
  updateBusinessSettings: (
    data: Partial<
      Pick<
        Business,
        | 'name'
        | 'phone'
        | 'address'
        | 'openingCashBalance'
        | 'openingBankBalance'
        | 'incomeCategories'
        | 'expenseCategories'
      >
    >
  ) => Promise<boolean>;
  createStaffUser: (input: CreateStaffInput) => Promise<boolean>;
  updateStaffMember: (
    memberId: string,
    data: Partial<
      Pick<
        BusinessMember,
        'displayName' | 'phone' | 'role' | 'canAddTransactions' | 'maxExpenseAmount' | 'active' | 'mustChangePassword'
      >
    >
  ) => Promise<boolean>;
  removeMember: (memberId: string) => Promise<boolean>;
  submitEmployeeReport: (data: {
    date: string;
    completedWork: string;
    dailyTasks?: string;
    note?: string;
    extraInfo?: string;
  }) => Promise<boolean>;
  updateEmployeeReport: (
    reportId: string,
    data: { completedWork: string; dailyTasks?: string; note?: string; extraInfo?: string }
  ) => Promise<boolean>;
  reviewEmployeeReport: (
    reportId: string,
    status: ReportStatus,
    reviewComment?: string,
    rejectionReason?: string
  ) => Promise<boolean>;
  sendAnnouncement: (data: { title: string; message: string; target: string }) => Promise<boolean>;
  importLegacyTransactions: () => Promise<number>;
}

const PosDataContext = createContext<PosDataContextValue | undefined>(undefined);

function normalizeDate(value: unknown): string {
  if (value instanceof Timestamp) return value.toDate().toISOString();
  if (typeof value === 'string' && value.length > 0) return value;
  return new Date().toISOString();
}

function mergeTransactions(live: PosTransaction[], older: PosTransaction[]): PosTransaction[] {
  if (older.length === 0) return live;
  const byId = new Map<string, PosTransaction>();
  for (const tx of older) byId.set(tx.id, tx);
  for (const tx of live) byId.set(tx.id, tx); // live updates always win
  const merged = Array.from(byId.values());
  merged.sort((a, b) => {
    const dt = new Date(b.date).getTime() - new Date(a.date).getTime();
    if (dt !== 0) return dt;
    return b.id.localeCompare(a.id);
  });
  return merged;
}

export function PosDataProvider({ children }: { children: React.ReactNode }) {
  const { user, businessId, role, memberRecord, authReady, loading: authLoading } = useAuth();
  const { success, error } = useAlert();

  const [business, setBusiness] = useState<Business | null>(null);
  const [liveTransactions, setLiveTransactions] = useState<PosTransaction[]>([]);
  const [olderTransactions, setOlderTransactions] = useState<PosTransaction[]>([]);
  const [hasMoreTransactions, setHasMoreTransactions] = useState(false);
  const [loadingMoreTransactions, setLoadingMoreTransactions] = useState(false);
  const cursorRef = useRef<QueryDocumentSnapshot<DocumentData> | null>(null);

  const [ledgerAggregate, setLedgerAggregate] = useState<LedgerAggregate | null>(null);
  const [ledgerInitialized, setLedgerInitialized] = useState(false);
  const [ledgerCheckDone, setLedgerCheckDone] = useState(false);
  const [ledgerReconciling, setLedgerReconciling] = useState(false);
  const [fullScannedCounters, setFullScannedCounters] = useState<LedgerCounters | null>(null);
  const [fullScanFailed, setFullScanFailed] = useState(false);
  const fullScanKeyRef = useRef<string | null>(null);

  const [customers, setCustomers] = useState<Customer[]>([]);
  const [members, setMembers] = useState<BusinessMember[]>([]);
  const [reports, setReports] = useState<EmployeeReport[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [dataLoading, setDataLoading] = useState(true);
  const [legacyCount, setLegacyCount] = useState(0);

  const perms = useMemo(
    () => getRolePermissions(role, memberRecord?.canAddTransactions),
    [role, memberRecord?.canAddTransactions]
  );

  const actorName = useMemo(
    () => memberRecord?.displayName || user?.displayName || user?.email?.split('@')[0] || 'Foydalanuvchi',
    [memberRecord?.displayName, user?.displayName, user?.email]
  );

  const transactions = useMemo(
    () => mergeTransactions(liveTransactions, olderTransactions),
    [liveTransactions, olderTransactions]
  );

  const writeAuditLog = useCallback(
    async (
      action: string,
      targetType = '',
      targetId = '',
      metadata?: Record<string, string | number | boolean | null>
    ) => {
      if (!user || !businessId) return;
      try {
        await addDoc(collection(db, 'businesses', businessId, 'auditLogs'), {
          businessId,
          actorUid: user.uid,
          actorName: actorName.slice(0, 120),
          actorRole: role,
          action: action.slice(0, 80),
          targetType: targetType.slice(0, 60),
          targetId: targetId.slice(0, 128),
          metadata: metadata || {},
          createdAt: new Date().toISOString(),
        });
      } catch (err) {
        logFirestoreDiagnostic({
          operation: 'audit_log_create',
          path: `businesses/${businessId}/auditLogs`,
          authUid: user.uid,
          businessId,
          role,
          error: err,
        });
      }
    },
    [user, businessId, actorName, role]
  );

  useEffect(() => {
    if (!authReady || authLoading) return;
    if (!user || !businessId) {
      setBusiness(null);
      setLiveTransactions([]);
      setOlderTransactions([]);
      setHasMoreTransactions(false);
      cursorRef.current = null;
      setLedgerAggregate(null);
      setLedgerInitialized(false);
      setLedgerCheckDone(false);
      setFullScannedCounters(null);
      setFullScanFailed(false);
      fullScanKeyRef.current = null;
      setCustomers([]);
      setMembers([]);
      setReports([]);
      setAuditLogs([]);
      setNotifications([]);
      setLegacyCount(0);
      setDataLoading(false);
      return;
    }

    setDataLoading(true);
    setLedgerCheckDone(false);
    setFullScannedCounters(null);
    setFullScanFailed(false);
    fullScanKeyRef.current = null;
    setOlderTransactions([]);
    cursorRef.current = null;
    setHasMoreTransactions(false);
    let txLoaded = false;

    const unsubs: Array<() => void> = [];

    // 1. Business info (all active members can read)
    unsubs.push(
      onSnapshot(
        doc(db, 'businesses', businessId),
        (snap) => {
          if (snap.exists()) {
            const d = snap.data();
            setBusiness({
              id: snap.id,
              name: d.name || 'ARTPRINT',
              ownerId: d.ownerId || businessId,
              phone: d.phone || '',
              address: d.address || '',
              openingCashBalance: toIntUzs(d.openingCashBalance),
              openingBankBalance: toIntUzs(d.openingBankBalance),
              incomeCategories:
                Array.isArray(d.incomeCategories) && d.incomeCategories.length > 0
                  ? d.incomeCategories
                  : [...DEFAULT_INCOME_CATEGORIES],
              expenseCategories:
                Array.isArray(d.expenseCategories) && d.expenseCategories.length > 0
                  ? d.expenseCategories
                  : [...DEFAULT_EXPENSE_CATEGORIES],
              createdAt: d.createdAt,
              updatedAt: d.updatedAt,
            });
          }
        },
        (err) => {
          console.error(
            'Business listener error:',
            JSON.stringify(buildFirestoreErrorInfo(err, OperationType.GET, `businesses/${businessId}`))
          );
        }
      )
    );

    // 1b. Atomic Ledger Aggregate (all active members — O(1) constant-time balances)
    unsubs.push(
      onSnapshot(
        doc(db, 'businesses', businessId, 'meta', LEDGER_DOC_ID),
        (snap) => {
          if (snap.exists()) {
            setLedgerAggregate(mapLedgerDoc(snap.data(), businessId));
            setLedgerInitialized(true);
            setFullScannedCounters(null);
            setFullScanFailed(false);
            fullScanKeyRef.current = null;
          } else {
            setLedgerAggregate(null);
            setLedgerInitialized(false);
          }
          setLedgerCheckDone(true);
        },
        (err) => {
          logFirestoreDiagnostic({
            operation: 'ledger_read',
            path: `businesses/${businessId}/meta/${LEDGER_DOC_ID}`,
            authUid: user.uid,
            businessId,
            role,
            error: err,
          });
          setLedgerAggregate(null);
          setLedgerInitialized(false);
          setLedgerCheckDone(true);
        }
      )
    );

    // 2. Bounded recent transactions listener (all active members see the full dataset with cursor pagination)
    const txCol = collection(db, 'businesses', businessId, 'transactions');
    const txQuery = query(
      txCol,
      orderBy('date', 'desc'),
      orderBy(documentId(), 'desc'),
      limit(REALTIME_TX_LIMIT)
    );

    unsubs.push(
      onSnapshot(
        txQuery,
        (snap) => {
          const list: PosTransaction[] = [];
          snap.forEach((docSnap) => {
            list.push(mapTransactionDoc(docSnap.id, docSnap.data(), businessId));
          });
          setLiveTransactions(list);
          // Initialize cursor only if user has not loaded older pages yet
          if (cursorRef.current === null && snap.docs.length > 0) {
            cursorRef.current = snap.docs[snap.docs.length - 1];
            setHasMoreTransactions(snap.docs.length >= REALTIME_TX_LIMIT);
          } else if (snap.docs.length < REALTIME_TX_LIMIT && cursorRef.current === null) {
            setHasMoreTransactions(false);
          }
          if (!txLoaded) {
            txLoaded = true;
            setDataLoading(false);
          }
        },
        (err) => {
          console.error(
            'Transactions listener error:',
            JSON.stringify(buildFirestoreErrorInfo(err, OperationType.LIST, `businesses/${businessId}/transactions`))
          );
          setDataLoading(false);
        }
      )
    );

    // 3. Customers (Boss & Super Admin only)
    if (perms.canViewCustomers) {
      unsubs.push(
        onSnapshot(
          collection(db, 'businesses', businessId, 'customers'),
          (snap) => {
            const list: Customer[] = [];
            snap.forEach((docSnap) => {
              const d = docSnap.data();
              list.push({
                id: docSnap.id,
                businessId: d.businessId || businessId,
                name: d.name || '',
                phone: d.phone || '',
                telegramUsername: typeof d.telegramUsername === 'string' ? d.telegramUsername : '',
                note: d.note || '',
                totalDebt: toIntUzs(d.totalDebt),
                totalPaid: toIntUzs(d.totalPaid),
                debtBalance: toIntUzs(d.debtBalance),
                debtEntryCount: toIntUzs(d.debtEntryCount),
                createdByUid: d.createdByUid || '',
                createdAt: normalizeDate(d.createdAt),
                updatedAt: d.updatedAt ? normalizeDate(d.updatedAt) : undefined,
              });
            });
            list.sort((a, b) => a.name.localeCompare(b.name));
            setCustomers(list);
          },
          (err) => {
            logFirestoreDiagnostic({
              operation: 'customers_list',
              path: `businesses/${businessId}/customers`,
              authUid: user.uid,
              businessId,
              role,
              error: err,
            });
          }
        )
      );
    } else {
      setCustomers([]);
    }

    // 4. Members list (Boss & Super Admin only — protects employee PII from other employees)
    if (perms.isBossOrAdmin) {
      unsubs.push(
        onSnapshot(
          collection(db, 'businesses', businessId, 'members'),
          (snap) => {
            const list: BusinessMember[] = [];
            snap.forEach((docSnap) => {
              const d = docSnap.data();
              list.push({
                id: docSnap.id,
                uid: d.uid || docSnap.id,
                username: d.username || '',
                email: d.email || '',
                displayName: d.displayName || 'Xodim',
                phone: d.phone || '',
                role: normalizeRole(d.role, d.uid === businessId),
                canAddTransactions: Boolean(d.canAddTransactions),
                maxExpenseAmount: toIntUzs(d.maxExpenseAmount),
                active: d.active !== false,
                mustChangePassword: Boolean(d.mustChangePassword),
                createdAt: d.createdAt ? normalizeDate(d.createdAt) : undefined,
                lastLoginAt: d.lastLoginAt ? normalizeDate(d.lastLoginAt) : undefined,
              });
            });
            list.sort((a, b) => a.displayName.localeCompare(b.displayName));
            setMembers(list);
          },
          () => {}
        )
      );
    } else {
      setMembers([]);
    }

    // 5. Daily Employee Reports (Boss/Super Admin see all; Employee sees ONLY own)
    const reportsCol = collection(db, 'businesses', businessId, 'employeeReports');
    const reportsQuery = perms.isBossOrAdmin
      ? query(reportsCol, limit(500))
      : query(reportsCol, where('employeeUid', '==', user.uid), limit(150));

    unsubs.push(
      onSnapshot(
        reportsQuery,
        (snap) => {
          const list: EmployeeReport[] = [];
          snap.forEach((docSnap) => {
            const d = docSnap.data();
            list.push({
              id: docSnap.id,
              businessId: d.businessId || businessId,
              employeeUid: d.employeeUid || '',
              employeeName: d.employeeName || 'Xodim',
              date: d.date || '',
              completedWork: d.completedWork || '',
              dailyTasks: d.dailyTasks || '',
              note: d.note || '',
              extraInfo: d.extraInfo || '',
              status:
                d.status === 'korib_chiqilmoqda' || d.status === 'tasdiqlandi' || d.status === 'rad_etildi'
                  ? d.status
                  : 'yangi',
              reviewComment: d.reviewComment || '',
              rejectionReason: d.rejectionReason || '',
              reviewedByUid: d.reviewedByUid || undefined,
              reviewedByName: d.reviewedByName || undefined,
              reviewedAt: d.reviewedAt ? normalizeDate(d.reviewedAt) : undefined,
              createdAt: normalizeDate(d.createdAt),
              updatedAt: d.updatedAt ? normalizeDate(d.updatedAt) : undefined,
            });
          });
          list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
          setReports(list);
        },
        () => {}
      )
    );

    // 6. Audit Logs (Super Admin only)
    if (perms.canViewAuditLogs) {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'businesses', businessId, 'auditLogs'), orderBy('createdAt', 'desc'), limit(250)),
          (snap) => {
            const list: AuditLog[] = [];
            snap.forEach((docSnap) => {
              const d = docSnap.data();
              list.push({
                id: docSnap.id,
                businessId: d.businessId || businessId,
                actorUid: d.actorUid || '',
                actorName: d.actorName || '',
                actorRole: normalizeRole(d.actorRole),
                action: d.action || '',
                targetType: d.targetType || '',
                targetId: d.targetId || '',
                metadata: d.metadata || {},
                createdAt: normalizeDate(d.createdAt),
              });
            });
            setAuditLogs(list);
          },
          () => {}
        )
      );
    } else {
      setAuditLogs([]);
    }

    // 7. Notifications (Boss/Super Admin see all; Employee queries targeted or 'all')
    const notifCol = collection(db, 'businesses', businessId, 'notifications');
    const notifQuery = perms.isBossOrAdmin
      ? query(notifCol, limit(100))
      : query(notifCol, where('target', 'in', ['all', user.uid]), limit(50));

    unsubs.push(
      onSnapshot(
        notifQuery,
        (snap) => {
          const list: AppNotification[] = [];
          snap.forEach((docSnap) => {
            const d = docSnap.data();
            list.push({
              id: docSnap.id,
              businessId: d.businessId || businessId,
              title: d.title || '',
              message: d.message || '',
              target: d.target || 'all',
              senderUid: d.senderUid || '',
              senderName: d.senderName || 'Rahbariyat',
              senderRole: d.senderRole === 'boss' ? 'boss' : 'super_admin',
              createdAt: normalizeDate(d.createdAt),
              expiresAt: d.expiresAt ? normalizeDate(d.expiresAt) : undefined,
            });
          });
          list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
          setNotifications(list);
        },
        () => {}
      )
    );

    if (businessId === user.uid && perms.isSuperAdmin) {
      getDocs(query(collection(db, 'users', user.uid, 'transactions'), limit(50)))
        .then((snap) => setLegacyCount(snap.size))
        .catch(() => setLegacyCount(0));
    } else {
      setLegacyCount(0);
    }

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [user, businessId, role, perms.isBossOrAdmin, perms.canViewCustomers, perms.canViewAuditLogs, perms.isSuperAdmin, authReady, authLoading]);

  const maxExpenseLimit = perms.isBoss ? toIntUzs(memberRecord?.maxExpenseAmount ?? 0) : 0;

  // Legacy safety: when /meta/ledger is missing and more than REALTIME_TX_LIMIT docs exist,
  // compute exact integer counters across ALL real Firestore transactions (never truncate at 200).
  useEffect(() => {
    if (!authReady || authLoading || !user || !businessId || dataLoading) return;
    if (!ledgerCheckDone || ledgerInitialized || !hasMoreTransactions) return;

    const latestId = liveTransactions[0]?.id ?? '';
    const latestUpdated = liveTransactions[0]?.updatedAt ?? liveTransactions[0]?.cancelledAt ?? '';
    const scanKey = `${businessId}:${liveTransactions.length}:${latestId}:${latestUpdated}`;
    if (fullScanKeyRef.current === scanKey) return;
    fullScanKeyRef.current = scanKey;

    let cancelled = false;
    let counters = createEmptyLedgerCounters();
    streamTransactionsInBatches(
      businessId,
      (batch) => {
        for (const tx of batch) {
          counters = applyLedgerDelta(counters, computeTransactionDelta(tx));
        }
      },
      { maxBatches: 2000, failIfTruncated: false }
    )
      .then(() => {
        if (!cancelled) {
          setFullScannedCounters(counters);
          setFullScanFailed(false);
        }
      })
      .catch((err) => {
        console.error('Full ledger fallback scan error:', err);
        if (!cancelled) {
          setFullScanFailed(true);
          fullScanKeyRef.current = null;
        }
      });

    return () => {
      cancelled = true;
    };
  }, [
    authReady,
    authLoading,
    user,
    businessId,
    dataLoading,
    ledgerCheckDone,
    ledgerInitialized,
    hasMoreTransactions,
    liveTransactions,
  ]);

  // O(1) exact balance from /meta/ledger when initialized; full cursor scan on legacy >200 tx workspaces
  const summary = useMemo(() => {
    const openingCash = business?.openingCashBalance ?? 0;
    const openingBank = business?.openingBankBalance ?? 0;
    if (ledgerInitialized && ledgerAggregate) {
      return computeSummaryFromLedger(ledgerAggregate, openingCash, openingBank);
    }
    if (hasMoreTransactions && fullScannedCounters) {
      return computeSummaryFromLedger(fullScannedCounters, openingCash, openingBank);
    }
    return computeAccountingSummary(transactions, openingCash, openingBank);
  }, [
    ledgerInitialized,
    ledgerAggregate,
    hasMoreTransactions,
    fullScannedCounters,
    transactions,
    business?.openingCashBalance,
    business?.openingBankBalance,
  ]);

  const summaryLoading =
    dataLoading ||
    !ledgerCheckDone ||
    (!ledgerInitialized && hasMoreTransactions && !fullScannedCounters && !fullScanFailed);

  const loadMoreTransactions = useCallback(async (): Promise<number> => {
    if (!user || !businessId || loadingMoreTransactions || !hasMoreTransactions) return 0;
    setLoadingMoreTransactions(true);
    try {
      const page = await fetchTransactionsPage({
        businessId,
        pageSize: 100,
        cursor: cursorRef.current,
      });
      cursorRef.current = page.nextCursor;
      setHasMoreTransactions(page.hasMore);
      if (page.items.length > 0) {
        setOlderTransactions((prev) => mergeTransactions(prev, page.items));
      }
      return page.items.length;
    } catch (err: unknown) {
      error(getErrorMessage(err, "Eski tranzaksiyalarni yuklab bo'lmadi."), 'Xatolik');
      return 0;
    } finally {
      setLoadingMoreTransactions(false);
    }
  }, [user, businessId, loadingMoreTransactions, hasMoreTransactions, error]);

  const fetchRangeTransactions = useCallback(
    async (startIso?: string, endIso?: string): Promise<PosTransaction[]> => {
      if (!user || !businessId) return [];
      try {
        return await scanAllTransactions(businessId, { startIso, endIso });
      } catch (err: unknown) {
        error(getErrorMessage(err, "To'liq davr ma'lumotlarini yuklab bo'lmadi."), 'Xatolik');
        return [];
      }
    },
    [user, businessId, error]
  );

  const fetchDailySummaries = useCallback(
    async (startKey: string, endKey: string): Promise<DailySummary[]> => {
      if (!user || !businessId) return [];
      try {
        return await fetchDailySummariesRange(businessId, startKey, endKey);
      } catch {
        return [];
      }
    },
    [user, businessId]
  );

  const reconcileLedger = useCallback(
    async (repair: boolean): Promise<ReconciliationResult | null> => {
      if (!user || !businessId || !perms.isSuperAdmin) {
        error('Faqat Super Admin balans registrini solishtirishi mumkin.', "Ruxsat yo'q");
        return null;
      }
      setLedgerReconciling(true);
      try {
        const result = await reconcileOrRebuildLedger({
          businessId,
          actorUid: user.uid,
          actorName,
          actorRole: role,
          repair,
        });
        if (repair) {
          success(
            `Balans registri ${result.transactionCount.toLocaleString('ru-RU')} ta tranzaksiyadan qayta hisoblandi.`,
            'Sinxronlandi'
          );
        } else if (result.matches) {
          success(
            `Barcha ${result.transactionCount.toLocaleString('ru-RU')} ta tranzaksiya balans registri bilan 100% mos!`,
            'Tasdiqlandi'
          );
        } else {
          error(
            `Balans registrida ${result.diffs.length} ta tafovut aniqlandi. Tiklash tugmasini bosing.`,
            'Tafovut topildi'
          );
        }
        return result;
      } catch (err: unknown) {
        error(getErrorMessage(err, "Balansni solishtirib bo'lmadi."), 'Xatolik');
        return null;
      } finally {
        setLedgerReconciling(false);
      }
    },
    [user, businessId, perms.isSuperAdmin, actorName, role, success, error]
  );

  const addTransaction = useCallback(
    async (
      values: TransactionFormValues,
      options: AddTransactionOptions = {}
    ): Promise<PosTransaction | null> => {
      if (!user || !businessId) return null;
      if (
        (values.type === 'income' && !perms.canAddIncome) ||
        (values.type === 'expense' && !perms.canAddExpense) ||
        (values.type === 'transfer' && !perms.canAddTransfer)
      ) {
        error("Sizda bu turdagi operatsiyani qo'shish huquqi yo'q.", "Ruxsat yo'q");
        return null;
      }
      let amount: number;
      try {
        amount = assertSafeIntUzs(values.amount, { positive: true, label: 'Summa' });
      } catch (err: unknown) {
        error(getErrorMessage(err, "Summa musbat butun son bo'lishi kerak."), 'Xatolik');
        return null;
      }
      if (!isValidEntryPaymentMethod(values.paymentMethod)) {
        error("To'lov turini tanlang: Naqd pul yoki Karta.", 'Majburiy maydon');
        return null;
      }
      if (values.type === 'expense' && perms.isBoss && maxExpenseLimit > 0 && amount > maxExpenseLimit) {
        error(`Bir martalik chiqim limiti: ${maxExpenseLimit.toLocaleString('ru-RU')} so'm.`, 'Ruxsat cheklangan');
        return null;
      }
      if (values.type === 'income' && (!values.customerId?.trim() || !values.customerName?.trim())) {
        error('Iltimos, mijozni tanlang', 'Majburiy maydon');
        return null;
      }
      if (
        values.type === 'transfer' &&
        (!isValidEntryPaymentMethod(values.toPaymentMethod) || values.toPaymentMethod === values.paymentMethod)
      ) {
        error("Jo'natuvchi va qabul qiluvchi hisob har xil bo'lishi kerak (Naqd pul yoki Karta).", 'Xatolik');
        return null;
      }

      try {
        const res = await atomicCreateTransaction({
          businessId,
          actorUid: user.uid,
          actorName,
          actorRole: role,
          values: { ...values, amount },
          idempotencyKey: options.idempotencyKey || generateIdempotencyKey('tx'),
        });
        if (!options.silent) {
          const label = values.type === 'income' ? 'Kirim' : values.type === 'expense' ? 'Chiqim' : "O'tkazma";
          success(
            res.duplicate
              ? `Ushbu ${label.toLowerCase()} allaqachon saqlangan (${res.transaction.txNumber}).`
              : `${label} muvaffaqiyatli saqlandi (${res.transaction.txNumber}).`,
            'Saqlandi'
          );
        }
        return res.transaction;
      } catch (err: unknown) {
        error(
          getErrorMessage(err, "Tranzaksiyani saqlab bo'lmadi.", {
            operation: `${values.type}_create`,
            path: `businesses/${businessId}/transactions`,
            role,
            businessId,
            active: memberRecord ? memberRecord.active : null,
            hasMemberRecord: Boolean(memberRecord),
            canAddTransactions: memberRecord ? memberRecord.canAddTransactions : null,
            maxExpenseAmount: perms.isBoss ? maxExpenseLimit : null,
            amount,
            paymentMethod: values.paymentMethod,
            txType: values.type,
            atomicCollections: [
              'transactions',
              'idempotencyKeys',
              'meta/ledger',
              'dailySummaries',
              'auditLogs',
            ],
          }),
          'Xatolik'
        );
        return null;
      }
    },
    [
      user,
      businessId,
      perms.canAddIncome,
      perms.canAddExpense,
      perms.canAddTransfer,
      perms.isBoss,
      memberRecord,
      maxExpenseLimit,
      actorName,
      role,
      success,
      error,
    ]
  );

  const updateTransaction = useCallback(
    async (txId: string, values: Partial<TransactionFormValues>): Promise<boolean> => {
      if (!user || !businessId || !perms.canEditTransaction) {
        error("Sizda tranzaksiyani tahrirlash huquqi yo'q.", "Ruxsat yo'q");
        return false;
      }
      if (values.paymentMethod !== undefined && !isValidEntryPaymentMethod(values.paymentMethod)) {
        error("To'lov turini tanlang: Naqd pul yoki Karta.", 'Majburiy maydon');
        return false;
      }
      let nextValues = values;
      if (values.amount !== undefined) {
        try {
          const validAmount = assertSafeIntUzs(values.amount, { positive: true, label: 'Summa' });
          nextValues = { ...values, amount: validAmount };
        } catch (err: unknown) {
          error(getErrorMessage(err, "Summa musbat butun son bo'lishi kerak."), 'Xatolik');
          return false;
        }
      }
      try {
        const updated = await atomicUpdateTransaction({
          businessId,
          txId,
          actorUid: user.uid,
          actorName,
          actorRole: role,
          isSuperAdmin: perms.isSuperAdmin,
          maxExpenseAmount: perms.isBoss ? maxExpenseLimit : undefined,
          values: nextValues,
        });
        // Immediately reflect update in older pagination cache if present
        setOlderTransactions((prev) => prev.map((t) => (t.id === txId ? updated : t)));
        success('Tranzaksiya yangilandi va balanslar atomar qayta hisoblandi.', 'Yangilandi');
        return true;
      } catch (err: unknown) {
        error(
          getErrorMessage(err, "Tranzaksiyani yangilab bo'lmadi.", {
            operation: 'transaction_update',
            path: `businesses/${businessId}/transactions/${txId}`,
            role,
            businessId,
            active: memberRecord ? memberRecord.active : null,
            hasMemberRecord: Boolean(memberRecord),
            canAddTransactions: memberRecord ? memberRecord.canAddTransactions : null,
            maxExpenseAmount: perms.isBoss ? maxExpenseLimit : null,
            amount: nextValues.amount ?? null,
            paymentMethod: nextValues.paymentMethod ?? null,
            txType: nextValues.type ?? null,
            atomicCollections: ['transactions', 'meta/ledger', 'dailySummaries', 'auditLogs'],
          }),
          'Xatolik'
        );
        return false;
      }
    },
    [user, businessId, perms.canEditTransaction, perms.isSuperAdmin, perms.isBoss, memberRecord, maxExpenseLimit, actorName, role, success, error]
  );

  const cancelTransaction = useCallback(
    async (txId: string, reason: string): Promise<boolean> => {
      if (!user || !businessId || !perms.canCancelTransaction) {
        error("Sizda tranzaksiyani bekor qilish huquqi yo'q.", "Ruxsat yo'q");
        return false;
      }
      try {
        const cancelled = await atomicCancelTransaction({
          businessId,
          txId,
          reason,
          actorUid: user.uid,
          actorName,
          actorRole: role,
        });
        setOlderTransactions((prev) => prev.map((t) => (t.id === txId ? cancelled : t)));
        success('Tranzaksiya bekor qilindi. Balans va foyda qayta hisoblandi.', 'Bekor qilindi');
        return true;
      } catch (err: unknown) {
        error(
          getErrorMessage(err, "Bekor qilib bo'lmadi.", {
            operation: 'transaction_cancel',
            path: `businesses/${businessId}/transactions/${txId}`,
            role,
            businessId,
            active: memberRecord ? memberRecord.active : null,
            hasMemberRecord: Boolean(memberRecord),
            canAddTransactions: memberRecord ? memberRecord.canAddTransactions : null,
            atomicCollections: ['transactions', 'meta/ledger', 'dailySummaries', 'auditLogs'],
          }),
          'Xatolik'
        );
        return false;
      }
    },
    [user, businessId, perms.canCancelTransaction, memberRecord, actorName, role, success, error]
  );

  const addCustomer = useCallback(
    async (data: {
      name: string;
      phone?: string;
      telegramUsername?: string;
      note?: string;
    }): Promise<Customer | null> => {
      if (!user || !businessId || !perms.canViewCustomers) {
        error("Sizda mijoz qo'shish huquqi yo'q.", "Ruxsat yo'q");
        return null;
      }
      const validation = validateCustomerInput(data, customers, { requirePhone: false });
      if (!validation.ok) {
        error(validation.error, 'Xatolik');
        return null;
      }
      const nowIso = new Date().toISOString();
      const payload: {
        businessId: string;
        name: string;
        phone: string;
        telegramUsername?: string;
        note: string;
        totalDebt: number;
        totalPaid: number;
        debtBalance: number;
        debtEntryCount: number;
        createdByUid: string;
        createdAt: string;
        updatedAt: string;
      } = {
        businessId,
        name: validation.data.name,
        phone: validation.data.phone,
        note: validation.data.note,
        totalDebt: 0,
        totalPaid: 0,
        debtBalance: 0,
        debtEntryCount: 0,
        createdByUid: user.uid,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      if (validation.data.telegramUsername) {
        payload.telegramUsername = validation.data.telegramUsername;
      }
      try {
        const ref = await addDoc(collection(db, 'businesses', businessId, 'customers'), payload);
        await writeAuditLog('customer_created', 'customer', ref.id, {
          name: validation.data.name,
          phone: validation.data.phone || null,
        });
        success(`${validation.data.name} mijozlar bazasiga qo'shildi.`, 'Saqlandi');
        return { id: ref.id, ...payload };
      } catch (err: unknown) {
        logFirestoreDiagnostic({
          operation: 'customer_create',
          path: `businesses/${businessId}/customers`,
          authUid: user.uid,
          businessId,
          role,
          error: err,
        });
        error(
          getErrorMessage(err, "Mijozni qo'shib bo'lmadi.", {
            operation: 'customer_create',
            path: `businesses/${businessId}/customers`,
            role,
            businessId,
            active: memberRecord ? memberRecord.active : null,
            hasMemberRecord: Boolean(memberRecord),
            canAddTransactions: memberRecord ? memberRecord.canAddTransactions : null,
          }),
          'Xatolik'
        );
        return null;
      }
    },
    [user, businessId, role, memberRecord, perms.canViewCustomers, customers, writeAuditLog, success, error]
  );

  const updateCustomer = useCallback(
    async (
      id: string,
      data: { name: string; phone?: string; telegramUsername?: string; note?: string }
    ): Promise<boolean> => {
      if (!user || !businessId || !perms.canViewCustomers) return false;
      const validation = validateCustomerInput(data, customers, {
        requirePhone: false,
        excludeCustomerId: id,
      });
      if (!validation.ok) {
        error(validation.error, 'Xatolik');
        return false;
      }
      const updates: Record<string, string> = {
        name: validation.data.name,
        phone: validation.data.phone,
        note: validation.data.note,
        updatedAt: new Date().toISOString(),
      };
      if (validation.data.telegramUsername || data.telegramUsername !== undefined) {
        updates.telegramUsername = validation.data.telegramUsername;
      }
      try {
        await updateDoc(doc(db, 'businesses', businessId, 'customers', id), updates);
        await writeAuditLog('customer_updated', 'customer', id, { name: validation.data.name });
        success("Mijoz ma'lumotlari yangilandi.", 'Yangilandi');
        return true;
      } catch (err: unknown) {
        logFirestoreDiagnostic({
          operation: 'customer_update',
          path: `businesses/${businessId}/customers/${id}`,
          authUid: user.uid,
          businessId,
          role,
          error: err,
        });
        error(
          getErrorMessage(err, "Mijozni yangilab bo'lmadi.", {
            operation: 'customer_update',
            path: `businesses/${businessId}/customers/${id}`,
            role,
            businessId,
            active: memberRecord ? memberRecord.active : null,
            hasMemberRecord: Boolean(memberRecord),
            canAddTransactions: memberRecord ? memberRecord.canAddTransactions : null,
          }),
          'Xatolik'
        );
        return false;
      }
    },
    [user, businessId, role, memberRecord, perms.canViewCustomers, customers, writeAuditLog, success, error]
  );

  const deleteCustomer = useCallback(
    async (id: string): Promise<boolean> => {
      if (!user || !businessId || !perms.isSuperAdmin) return false;
      const target = customers.find((c) => c.id === id);
      if (target && toIntUzs(target.debtBalance) !== 0) {
        error("Qarz qoldig'i mavjud mijozni o'chirib bo'lmaydi. Avval qarzni yoping.", 'Cheklangan');
        return false;
      }
      try {
        await deleteDoc(doc(db, 'businesses', businessId, 'customers', id));
        await writeAuditLog('customer_deleted', 'customer', id);
        success("Mijoz o'chirildi.", "O'chirildi");
        return true;
      } catch (err: unknown) {
        error(
          getErrorMessage(err, "Mijozni o'chirib bo'lmadi.", {
            operation: 'customer_delete',
            path: `businesses/${businessId}/customers/${id}`,
            role,
            businessId,
            active: memberRecord ? memberRecord.active : null,
            hasMemberRecord: Boolean(memberRecord),
          }),
          'Xatolik'
        );
        return false;
      }
    },
    [user, businessId, role, memberRecord, perms.isSuperAdmin, customers, writeAuditLog, success, error]
  );

  const fetchCustomerHistory = useCallback(
    async (customerId: string): Promise<PosTransaction[]> => {
      if (!user || !businessId || !perms.canViewCustomers) return [];
      try {
        return await fetchCustomerTransactions(businessId, customerId);
      } catch {
        return [];
      }
    },
    [user, businessId, perms.canViewCustomers]
  );

  const fetchCustomerDebts = useCallback(
    async (customerId: string): Promise<CustomerDebtEntry[]> => {
      if (!user || !businessId || !perms.canViewCustomers) return [];
      try {
        return await fetchCustomerDebtEntries(businessId, customerId);
      } catch {
        return [];
      }
    },
    [user, businessId, perms.canViewCustomers]
  );

  const addCustomerDebt = useCallback(
    async (input: AddCustomerDebtInput): Promise<CustomerDebtEntry | null> => {
      if (!user || !businessId || !perms.canViewCustomers) return null;
      try {
        const res = await atomicAddCustomerDebtEntry({
          businessId,
          customerId: input.customerId,
          customerName: input.customerName,
          type: input.type,
          amount: input.amount,
          adjustmentDirection: input.adjustmentDirection,
          paymentMethod: input.paymentMethod,
          recordInCashbox: input.recordInCashbox,
          date: input.date,
          description: input.description,
          actorUid: user.uid,
          actorName,
          actorRole: role,
          idempotencyKey: input.idempotencyKey,
        });
        const label =
          input.type === 'debt'
            ? 'Qarz yozildi'
            : input.type === 'payment'
              ? "Qarz to'lovi qabul qilindi"
              : 'Qarz tuzatildi';
        success(res.duplicate ? `${label} (takroriy so'rov bloklandi).` : `${label}.`, 'Saqlandi');
        return res.entry;
      } catch (err: unknown) {
        error(
          getErrorMessage(err, "Qarz operatsiyasini saqlab bo'lmadi.", {
            operation: `customer_debt_${input.type}`,
            path: `businesses/${businessId}/customers/${input.customerId}/debtEntries`,
            role,
            businessId,
            active: memberRecord ? memberRecord.active : null,
            hasMemberRecord: Boolean(memberRecord),
            atomicCollections: ['customers', 'debtEntries', 'idempotencyKeys', 'auditLogs'],
          }),
          'Xatolik'
        );
        return null;
      }
    },
    [user, businessId, memberRecord, perms.canViewCustomers, actorName, role, success, error]
  );

  const cancelCustomerDebt = useCallback(
    async (customerId: string, entryId: string, reason: string): Promise<boolean> => {
      if (!user || !businessId || !perms.isSuperAdmin) {
        error('Faqat Super Admin qarz yozuvini bekor qila oladi.', "Ruxsat yo'q");
        return false;
      }
      try {
        await atomicCancelCustomerDebtEntry({
          businessId,
          customerId,
          entryId,
          reason,
          actorUid: user.uid,
          actorName,
          actorRole: role,
        });
        success('Qarz yozuvi va bog‘langan kassa operatsiyasi bekor qilindi.', 'Bekor qilindi');
        return true;
      } catch (err: unknown) {
        error(
          getErrorMessage(err, "Qarz yozuvini bekor qilib bo'lmadi.", {
            operation: 'customer_debt_cancel',
            path: `businesses/${businessId}/customers/${customerId}/debtEntries/${entryId}`,
            role,
            businessId,
            active: memberRecord ? memberRecord.active : null,
            hasMemberRecord: Boolean(memberRecord),
            atomicCollections: ['customers', 'debtEntries', 'auditLogs'],
          }),
          'Xatolik'
        );
        return false;
      }
    },
    [user, businessId, memberRecord, perms.isSuperAdmin, actorName, role, success, error]
  );

  const reconcileCustomer = useCallback(
    async (customerId: string, repair: boolean) => {
      if (!user || !businessId || !perms.canViewCustomers) return null;
      if (repair && !perms.isSuperAdmin) {
        error("Mijoz qarzini qayta hisoblab tuzatish faqat Super Admin uchun ruxsat etilgan.", 'Ruxsat berilmadi');
        return null;
      }
      try {
        const res = await reconcileCustomerDebt({
          businessId,
          customerId,
          actorUid: user.uid,
          actorName,
          actorRole: role,
          repair,
        });
        if (repair) {
          success('Mijoz qarzi tarix asosida qayta hisoblandi.', 'Yangilandi');
        } else if (res.matches) {
          success('Mijoz qarzi tarix bilan 100% mos!', 'Tasdiqlandi');
        } else {
          error("Mijoz qarz qoldig'ida tafovut aniqlandi.", 'Tafovut');
        }
        return res;
      } catch (err: unknown) {
        error(
          getErrorMessage(err, "Mijoz qarzini solishtirib bo'lmadi.", {
            operation: repair ? 'customer_debt_reconcile_repair' : 'customer_debt_reconcile',
            role,
            path: `businesses/${businessId}/customers/${customerId}`,
          }),
          'Xatolik'
        );
        return null;
      }
    },
    [user, businessId, perms.canViewCustomers, perms.isSuperAdmin, actorName, role, success, error]
  );

  const updateBusinessSettings = useCallback(
    async (
      data: Partial<
        Pick<
          Business,
          | 'name'
          | 'phone'
          | 'address'
          | 'openingCashBalance'
          | 'openingBankBalance'
          | 'incomeCategories'
          | 'expenseCategories'
        >
      >
    ): Promise<boolean> => {
      if (!user || !businessId || !perms.canManageSettings) {
        error("Faqat Super Admin sozlamalarni o'zgartira oladi.", "Ruxsat yo'q");
        return false;
      }
      const payload: UpdateData<BusinessSettingsUpdateFields> = { updatedAt: new Date().toISOString() };
      if (data.name !== undefined) payload.name = data.name.trim().slice(0, 120) || 'ARTPRINT';
      if (data.phone !== undefined) payload.phone = data.phone.trim().slice(0, 40);
      if (data.address !== undefined) payload.address = data.address.trim().slice(0, 240);
      try {
        if (data.openingCashBalance !== undefined) {
          payload.openingCashBalance = assertSafeIntUzs(data.openingCashBalance, {
            nonNegative: true,
            label: "Boshlang'ich naqd balans",
          });
        }
        if (data.openingBankBalance !== undefined) {
          payload.openingBankBalance = assertSafeIntUzs(data.openingBankBalance, {
            nonNegative: true,
            label: "Boshlang'ich bank/karta balansi",
          });
        }
      } catch (err: unknown) {
        error(getErrorMessage(err, "Boshlang'ich balans noto'g'ri."), 'Xatolik');
        return false;
      }
      if (data.incomeCategories !== undefined)
        payload.incomeCategories = data.incomeCategories.slice(0, 40);
      if (data.expenseCategories !== undefined)
        payload.expenseCategories = data.expenseCategories.slice(0, 40);

      try {
        await updateDoc(doc(db, 'businesses', businessId), payload);
        await writeAuditLog('settings_updated', 'business', businessId);
        success('Korxona sozlamalari saqlandi.', 'Saqlandi');
        return true;
      } catch (err: unknown) {
        error(getErrorMessage(err, "Sozlamalarni saqlab bo'lmadi."), 'Xatolik');
        return false;
      }
    },
    [user, businessId, perms.canManageSettings, writeAuditLog, success, error]
  );

  const createStaffUser = useCallback(
    async (input: CreateStaffInput): Promise<boolean> => {
      if (!user || !businessId || !perms.canManageUsers) {
        error("Foydalanuvchi yaratish huquqi yo'q.", "Ruxsat yo'q");
        return false;
      }
      if (!perms.canCreateBossOrAdmin && input.role !== 'employee') {
        error('Boss faqat Xodim (employee) hisobini yarata oladi.', "Ruxsat yo'q");
        return false;
      }
      if (!input.displayName.trim()) {
        error('Ism familiyani kiriting.', 'Xatolik');
        return false;
      }
      const cleanUsername = normalizeUsername(input.username);
      if (!isValidUsername(cleanUsername)) {
        error("Foydalanuvchi nomi 3–32 ta kichik lotin harf, raqam yoki (._-) belgilaridan iborat bo'lsin.", 'Xatolik');
        return false;
      }
      if (!isValidPassword(input.initialPassword)) {
        error("Boshlang'ich parol kamida 8 ta belgidan iborat bo'lsin.", 'Xatolik');
        return false;
      }

      try {
        const usernameRef = doc(db, 'businesses', businessId, 'usernames', cleanUsername);
        const existingSnap = await getDoc(usernameRef);
        if (existingSnap.exists()) {
          error('Bu foydalanuvchi nomi allaqachon band.', 'Xatolik');
          return false;
        }

        const { uid, email } = await provisionStaffAuthAccount({
          username: cleanUsername,
          initialPassword: input.initialPassword,
          displayName: input.displayName,
        });

        const nowIso = new Date().toISOString();
        await setDoc(doc(db, 'businesses', businessId, 'members', uid), {
          uid,
          username: cleanUsername,
          email,
          displayName: input.displayName.trim().slice(0, 100),
          phone: (input.phone || '').trim().slice(0, 40),
          role: input.role,
          canAddTransactions: input.role === 'employee' ? Boolean(input.canAddTransactions) : true,
          maxExpenseAmount:
            input.role === 'boss'
              ? assertSafeIntUzs(input.maxExpenseAmount, { nonNegative: true, label: 'Chiqim limiti' })
              : 0,
          active: input.active,
          mustChangePassword: true,
          createdAt: nowIso,
        });

        await setDoc(doc(db, 'users', uid), {
          businessId,
          username: cleanUsername,
          displayName: input.displayName.trim().slice(0, 100),
          email,
          phone: (input.phone || '').trim().slice(0, 40),
          role: input.role,
          active: input.active,
          mustChangePassword: true,
          currency: 'UZS',
          createdAt: nowIso,
        });

        await setDoc(usernameRef, {
          uid,
          username: cleanUsername,
          createdAt: nowIso,
        });

        await writeAuditLog('user_created', 'user', uid, {
          username: cleanUsername,
          role: input.role,
        });
        success(`${input.displayName} (${cleanUsername}) muvaffaqiyatli yaratildi.`, 'Saqlandi');
        return true;
      } catch (err: unknown) {
        error(
          getErrorCode(err) === 'auth/email-already-in-use'
            ? 'Bu foydalanuvchi nomi allaqachon band.'
            : getErrorMessage(err, "Xodim yaratib bo'lmadi."),
          'Xatolik'
        );
        return false;
      }
    },
    [user, businessId, perms.canManageUsers, perms.canCreateBossOrAdmin, writeAuditLog, success, error]
  );

  const updateStaffMember = useCallback(
    async (
      memberId: string,
      data: Partial<
        Pick<
          BusinessMember,
          'displayName' | 'phone' | 'role' | 'canAddTransactions' | 'maxExpenseAmount' | 'active' | 'mustChangePassword'
        >
      >
    ): Promise<boolean> => {
      if (!user || !businessId || !perms.canManageUsers) return false;
      const target = members.find((m) => m.id === memberId);
      if (!target) return false;
      if (target.uid === business?.ownerId && ((data.role && data.role !== 'super_admin') || data.active === false)) {
        error("Asosiy Super Admin hisobini o'zgartirib yoki bloklab bo'lmaydi.", "Ruxsat yo'q");
        return false;
      }
      if (perms.isBoss && target.role !== 'employee') {
        error('Boss faqat Xodim hisoblarini boshqara oladi.', "Ruxsat yo'q");
        return false;
      }
      if (perms.isBoss && data.role && data.role !== 'employee') {
        error('Boss foydalanuvchi rolini oshira olmaydi.', "Ruxsat yo'q");
        return false;
      }

      const memberUpdates: UpdateData<MemberUpdateFields> = {};
      const userUpdates: UpdateData<UserProfileUpdateFields> = {};
      if (data.displayName !== undefined) {
        memberUpdates.displayName = data.displayName.trim().slice(0, 100);
        userUpdates.displayName = data.displayName.trim().slice(0, 100);
      }
      if (data.phone !== undefined) {
        memberUpdates.phone = data.phone.trim().slice(0, 40);
        userUpdates.phone = data.phone.trim().slice(0, 40);
      }
      if (perms.isSuperAdmin && data.role !== undefined) {
        memberUpdates.role = data.role;
        userUpdates.role = data.role;
      }
      if (data.canAddTransactions !== undefined) {
        memberUpdates.canAddTransactions = Boolean(data.canAddTransactions);
      }
      if (data.maxExpenseAmount !== undefined) {
        try {
          memberUpdates.maxExpenseAmount = assertSafeIntUzs(data.maxExpenseAmount, {
            nonNegative: true,
            label: 'Chiqim limiti',
          });
        } catch (err: unknown) {
          error(getErrorMessage(err, "Chiqim limiti noto'g'ri."), 'Xatolik');
          return false;
        }
      }
      if (data.active !== undefined) {
        memberUpdates.active = Boolean(data.active);
        userUpdates.active = Boolean(data.active);
      }
      if (data.mustChangePassword !== undefined) {
        memberUpdates.mustChangePassword = Boolean(data.mustChangePassword);
        userUpdates.mustChangePassword = Boolean(data.mustChangePassword);
      }

      try {
        await updateDoc(doc(db, 'businesses', businessId, 'members', memberId), memberUpdates);
        if (Object.keys(userUpdates).length > 0) {
          await updateDoc(doc(db, 'users', memberId), userUpdates).catch(() => {});
        }
        const actionName =
          data.active === false
            ? 'user_deactivated'
            : data.active === true
              ? 'user_activated'
              : data.role && data.role !== target.role
                ? 'role_changed'
                : data.mustChangePassword === true && Object.keys(data).length === 1
                  ? 'password_change_required'
                  : 'user_updated';
        await writeAuditLog(actionName, 'user', memberId, {
          newRole: data.role || target.role,
          active: data.active ?? target.active,
        });
        success("Foydalanuvchi ma'lumotlari yangilandi.", 'Yangilandi');
        return true;
      } catch (err: unknown) {
        error(getErrorMessage(err, "Yangilab bo'lmadi."), 'Xatolik');
        return false;
      }
    },
    [user, businessId, perms.canManageUsers, perms.isBoss, perms.isSuperAdmin, members, business?.ownerId, writeAuditLog, success, error]
  );

  const removeMember = useCallback(
    async (memberId: string): Promise<boolean> => {
      if (!user || !businessId || !perms.isSuperAdmin) return false;
      if (memberId === business?.ownerId) {
        error("Asosiy Super Admin hisobini o'chirib bo'lmaydi.", "Ruxsat yo'q");
        return false;
      }
      const target = members.find((m) => m.id === memberId);
      try {
        await deleteDoc(doc(db, 'businesses', businessId, 'members', memberId));
        if (target?.username) {
          await deleteDoc(doc(db, 'businesses', businessId, 'usernames', target.username)).catch(() => {});
        }
        await updateDoc(doc(db, 'users', memberId), { active: false }).catch(() => {});
        void writeAuditLog('user_removed', 'user', memberId, {
          username: target?.username || null,
        });
        success("Xodim o'chirildi.", "O'chirildi");
        return true;
      } catch (err: unknown) {
        error(getErrorMessage(err, "O'chirib bo'lmadi."), 'Xatolik');
        return false;
      }
    },
    [user, businessId, perms.isSuperAdmin, business?.ownerId, members, writeAuditLog, success, error]
  );

  const submitEmployeeReport = useCallback(
    async (data: {
      date: string;
      completedWork: string;
      dailyTasks?: string;
      note?: string;
      extraInfo?: string;
    }): Promise<boolean> => {
      if (!user || !businessId) return false;
      if (!data.completedWork.trim()) {
        error('Bajarilgan ishlar maydonini to‘ldiring.', 'Xatolik');
        return false;
      }
      const nowIso = new Date().toISOString();
      try {
        const ref = await addDoc(collection(db, 'businesses', businessId, 'employeeReports'), {
          businessId,
          employeeUid: user.uid,
          employeeName: actorName.slice(0, 120),
          date: data.date,
          completedWork: data.completedWork.trim().slice(0, 2000),
          dailyTasks: (data.dailyTasks || '').trim().slice(0, 2000),
          note: (data.note || '').trim().slice(0, 1000),
          extraInfo: (data.extraInfo || '').trim().slice(0, 1000),
          status: 'yangi',
          createdAt: nowIso,
        });
        await writeAuditLog('report_submitted', 'report', ref.id, { date: data.date });
        success('Kunlik hisobot muvaffaqiyatli yuborildi.', 'Yuborildi');
        return true;
      } catch (err: unknown) {
        error(getErrorMessage(err, "Hisobotni yuborib bo'lmadi."), 'Xatolik');
        return false;
      }
    },
    [user, businessId, actorName, writeAuditLog, success, error]
  );

  const updateEmployeeReport = useCallback(
    async (
      reportId: string,
      data: { completedWork: string; dailyTasks?: string; note?: string; extraInfo?: string }
    ): Promise<boolean> => {
      if (!user || !businessId) return false;
      try {
        await updateDoc(doc(db, 'businesses', businessId, 'employeeReports', reportId), {
          completedWork: data.completedWork.trim().slice(0, 2000),
          dailyTasks: (data.dailyTasks || '').trim().slice(0, 2000),
          note: (data.note || '').trim().slice(0, 1000),
          extraInfo: (data.extraInfo || '').trim().slice(0, 1000),
          status: 'yangi',
          updatedAt: new Date().toISOString(),
        });
        await writeAuditLog('report_updated', 'report', reportId);
        success('Hisobot yangilandi.', 'Yangilandi');
        return true;
      } catch (err: unknown) {
        error(getErrorMessage(err, "Hisobotni tahrirlab bo'lmadi (tasdiqlangan bo'lishi mumkin)."), 'Xatolik');
        return false;
      }
    },
    [user, businessId, writeAuditLog, success, error]
  );

  const reviewEmployeeReport = useCallback(
    async (
      reportId: string,
      status: ReportStatus,
      reviewComment = '',
      rejectionReason = ''
    ): Promise<boolean> => {
      if (!user || !businessId || !perms.canReviewReports) return false;
      const nowIso = new Date().toISOString();
      try {
        await updateDoc(doc(db, 'businesses', businessId, 'employeeReports', reportId), {
          status,
          reviewComment: reviewComment.trim().slice(0, 1000),
          rejectionReason: status === 'rad_etildi' ? rejectionReason.trim().slice(0, 1000) : '',
          reviewedByUid: user.uid,
          reviewedByName: actorName.slice(0, 120),
          reviewedAt: nowIso,
          updatedAt: nowIso,
        });
        await writeAuditLog(
          status === 'tasdiqlandi' ? 'report_approved' : status === 'rad_etildi' ? 'report_rejected' : 'report_reviewed',
          'report',
          reportId,
          { status }
        );
        success(
          status === 'tasdiqlandi'
            ? 'Hisobot tasdiqlandi.'
            : status === 'rad_etildi'
              ? 'Hisobot rad etildi.'
              : 'Hisobot holati yangilandi.',
          'Saqlandi'
        );
        return true;
      } catch (err: unknown) {
        error(getErrorMessage(err, "Hisobotni baholab bo'lmadi."), 'Xatolik');
        return false;
      }
    },
    [user, businessId, perms.canReviewReports, actorName, writeAuditLog, success, error]
  );

  const sendAnnouncement = useCallback(
    async (data: { title: string; message: string; target: string }): Promise<boolean> => {
      if (!user || !businessId || !perms.canSendAnnouncements) return false;
      if (!data.title.trim() || !data.message.trim()) {
        error('Sarlavha va xabar matnini kiriting.', 'Xatolik');
        return false;
      }
      const nowMs = Date.now();
      const createdAt = new Date(nowMs).toISOString();
      const expiresAt = new Date(nowMs + 4 * 60 * 60 * 1000).toISOString();
      try {
        const ref = await addDoc(collection(db, 'businesses', businessId, 'notifications'), {
          businessId,
          title: data.title.trim().slice(0, 160),
          message: data.message.trim().slice(0, 1200),
          target: data.target || 'all',
          senderUid: user.uid,
          senderName: actorName.slice(0, 120),
          senderRole: perms.isSuperAdmin ? 'super_admin' : 'boss',
          createdAt,
          expiresAt,
        });
        await writeAuditLog('announcement_sent', 'notification', ref.id, { target: data.target || 'all' });
        success("Xabar yuborildi (xodimlarga 4 soat davomida ko'rinadi).", 'Yuborildi');
        return true;
      } catch (err: unknown) {
        error(getErrorMessage(err, "Bildirishnomani yuborib bo'lmadi."), 'Xatolik');
        return false;
      }
    },
    [user, businessId, perms.canSendAnnouncements, perms.isSuperAdmin, actorName, writeAuditLog, success, error]
  );

  const importLegacyTransactions = useCallback(async (): Promise<number> => {
    if (!user || !businessId || !perms.isSuperAdmin) return 0;
    try {
      const legacySnap = await getDocs(collection(db, 'users', user.uid, 'transactions'));
      if (legacySnap.empty) {
        setLegacyCount(0);
        return 0;
      }
      let imported = 0;
      let skippedMissingMethod = 0;
      for (const docSnap of legacySnap.docs) {
        const d = docSnap.data();
        const amt = toIntUzs(d.amount);
        if (amt <= 0) continue;
        if (!isValidEntryPaymentMethod(d.paymentMethod)) {
          skippedMissingMethod += 1;
          continue;
        }
        const dateIso = normalizeDate(d.date);
        const idemKey = `legacy_${docSnap.id}`.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
        const res = await atomicCreateTransaction({
          businessId,
          actorUid: user.uid,
          actorName,
          actorRole: role,
          values: {
            type: d.type === 'expense' ? 'expense' : 'income',
            amount: amt,
            date: dateIso,
            category: String(d.category || (d.type === 'expense' ? 'Boshqa xarajatlar' : 'Boshqa kirim')).slice(0, 80),
            paymentMethod: d.paymentMethod,
            description: String(d.notes || d.description || 'Eski yozuvdan ko‘chirilgan').slice(0, 600),
          },
          idempotencyKey: idemKey,
        });
        if (!res.duplicate) imported += 1;
      }
      setLegacyCount(skippedMissingMethod);
      await writeAuditLog('legacy_imported', 'business', businessId, {
        count: imported,
        skippedMissingMethod,
      });
      if (skippedMissingMethod > 0) {
        success(
          `${imported} ta yozuv ko'chirildi. ${skippedMissingMethod} ta yozuvda to'lov turi ko'rsatilmagani uchun o'tkazib yuborildi.`,
          'Import yakunlandi'
        );
      } else {
        success(`${imported} ta eski yozuv ARTPRINT tizimiga ko'chirildi.`, 'Import yakunlandi');
      }
      return imported;
    } catch (err: unknown) {
      error(getErrorMessage(err, "Eski yozuvlarni ko'chirib bo'lmadi."), 'Xatolik');
      return 0;
    }
  }, [user, businessId, perms.isSuperAdmin, actorName, role, writeAuditLog, success, error]);

  const contextValue = useMemo<PosDataContextValue>(
    () => ({
      business,
      transactions,
      customers,
      members,
      reports,
      auditLogs,
      notifications,
      summary,
      ledgerAggregate,
      ledgerInitialized,
      ledgerReconciling,
      hasMoreTransactions,
      loadingMoreTransactions,
      dataLoading,
      summaryLoading,
      role,
      isSuperAdmin: perms.isSuperAdmin,
      isBoss: perms.isBoss,
      isEmployee: perms.isEmployee,
      isBossOrAdmin: perms.isBossOrAdmin,
      canViewFullFinance: perms.canViewFullFinance,
      canViewCustomers: perms.canViewCustomers,
      canManageUsers: perms.canManageUsers,
      canCreateBossOrAdmin: perms.canCreateBossOrAdmin,
      canManageSettings: perms.canManageSettings,
      canViewAuditLogs: perms.canViewAuditLogs,
      canAddIncome: perms.canAddIncome,
      canAddExpense: perms.canAddExpense,
      canAddTransfer: perms.canAddTransfer,
      canEditOrCancel: perms.canCancelTransaction,
      canEditTransaction: perms.canEditTransaction,
      canCancelTransaction: perms.canCancelTransaction,
      canManageCustomers: perms.canViewCustomers,
      canReviewReports: perms.canReviewReports,
      canSendAnnouncements: perms.canSendAnnouncements,
      maxExpenseLimit,
      legacyCount,
      writeAuditLog,
      loadMoreTransactions,
      fetchRangeTransactions,
      fetchDailySummaries,
      reconcileLedger,
      addTransaction,
      updateTransaction,
      cancelTransaction,
      addCustomer,
      updateCustomer,
      deleteCustomer,
      fetchCustomerHistory,
      fetchCustomerDebts,
      addCustomerDebt,
      cancelCustomerDebt,
      reconcileCustomer,
      updateBusinessSettings,
      createStaffUser,
      updateStaffMember,
      removeMember,
      submitEmployeeReport,
      updateEmployeeReport,
      reviewEmployeeReport,
      sendAnnouncement,
      importLegacyTransactions,
    }),
    [
      business,
      transactions,
      customers,
      members,
      reports,
      auditLogs,
      notifications,
      summary,
      ledgerAggregate,
      ledgerInitialized,
      ledgerReconciling,
      hasMoreTransactions,
      loadingMoreTransactions,
      dataLoading,
      summaryLoading,
      role,
      perms,
      maxExpenseLimit,
      legacyCount,
      writeAuditLog,
      loadMoreTransactions,
      fetchRangeTransactions,
      fetchDailySummaries,
      reconcileLedger,
      addTransaction,
      updateTransaction,
      cancelTransaction,
      addCustomer,
      updateCustomer,
      deleteCustomer,
      fetchCustomerHistory,
      fetchCustomerDebts,
      addCustomerDebt,
      cancelCustomerDebt,
      reconcileCustomer,
      updateBusinessSettings,
      createStaffUser,
      updateStaffMember,
      removeMember,
      submitEmployeeReport,
      updateEmployeeReport,
      reviewEmployeeReport,
      sendAnnouncement,
      importLegacyTransactions,
    ]
  );

  return <PosDataContext.Provider value={contextValue}>{children}</PosDataContext.Provider>;
}

export function usePosData() {
  const ctx = useContext(PosDataContext);
  if (!ctx) throw new Error('usePosData must be used within PosDataProvider');
  return ctx;
}
