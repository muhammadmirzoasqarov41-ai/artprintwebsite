"use client";

import React, { createContext, useContext, useEffect, useMemo, useState, useCallback } from 'react';
import {
  collection,
  doc,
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
  type UpdateData,
} from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useAuth } from '@/contexts/AuthContext';
import { useAlert } from '@/contexts/AlertContext';
import { buildFirestoreErrorInfo, OperationType } from '@/lib/firestoreErrors';
import { toIntUzs } from '@/lib/currencyUtils';
import { computeAccountingSummary, generateTxNumber } from '@/lib/accounting';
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
  type EmployeeReport,
  type PaymentMethod,
  type PosTransaction,
  type ReportStatus,
  type TransactionFormValues,
  type TransactionType,
  type UserRole,
} from '@/types';

function getErrorCode(err: unknown): string | undefined {
  if (typeof err === 'object' && err !== null && 'code' in err && typeof err.code === 'string') {
    return err.code;
  }
  return undefined;
}

function getErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message) return err.message;
  if (typeof err === 'object' && err !== null && 'message' in err && typeof err.message === 'string' && err.message) {
    return err.message;
  }
  return fallback;
}

type NewTransactionPayload = {
  txNumber: string;
  businessId: string;
  type: TransactionType;
  status: 'confirmed';
  amount: number;
  date: string;
  category: string;
  paymentMethod: PaymentMethod;
  toPaymentMethod?: PaymentMethod;
  customerId?: string;
  customerName?: string;
  description: string;
  createdByUid: string;
  createdByName: string;
  createdAt: string;
};

type TransactionUpdateFields = {
  type?: TransactionType;
  amount?: number;
  date?: string;
  category?: string;
  paymentMethod?: PaymentMethod;
  toPaymentMethod?: PaymentMethod;
  customerId?: string;
  customerName?: string;
  description?: string;
  updatedAt?: string;
  updatedByName?: string;
};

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

interface PosDataContextValue {
  business: Business | null;
  transactions: PosTransaction[];
  customers: Customer[];
  members: BusinessMember[];
  reports: EmployeeReport[];
  auditLogs: AuditLog[];
  notifications: AppNotification[];
  summary: AccountingSummary;
  dataLoading: boolean;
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
  addTransaction: (values: TransactionFormValues) => Promise<PosTransaction | null>;
  updateTransaction: (txId: string, values: Partial<TransactionFormValues>) => Promise<boolean>;
  cancelTransaction: (txId: string, reason: string) => Promise<boolean>;
  addCustomer: (data: { name: string; phone?: string; note?: string }) => Promise<Customer | null>;
  updateCustomer: (id: string, data: { name: string; phone?: string; note?: string }) => Promise<boolean>;
  deleteCustomer: (id: string) => Promise<boolean>;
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

export function PosDataProvider({ children }: { children: React.ReactNode }) {
  const { user, businessId, role, memberRecord, authReady, loading: authLoading } = useAuth();
  const { success, error } = useAlert();

  const [business, setBusiness] = useState<Business | null>(null);
  const [transactions, setTransactions] = useState<PosTransaction[]>([]);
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
      } catch {
        // Non-blocking audit log
      }
    },
    [user, businessId, actorName, role]
  );

  useEffect(() => {
    if (!authReady || authLoading) return;
    if (!user || !businessId) {
      setBusiness(null);
      setTransactions([]);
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
          console.error('Business listener error:', JSON.stringify(buildFirestoreErrorInfo(err, OperationType.GET, `businesses/${businessId}`)));
        }
      )
    );

    // 2. Transactions (Boss/Super Admin see all; Employee queries strictly OWN records!)
    const txCol = collection(db, 'businesses', businessId, 'transactions');
    const txQuery = perms.isBossOrAdmin
      ? query(txCol, orderBy('date', 'desc'), limit(1000))
      : query(txCol, where('createdByUid', '==', user.uid), limit(250));

    unsubs.push(
      onSnapshot(
        txQuery,
        (snap) => {
          const list: PosTransaction[] = [];
          snap.forEach((docSnap) => {
            const d = docSnap.data();
            list.push({
              id: docSnap.id,
              txNumber: d.txNumber || docSnap.id.slice(0, 10).toUpperCase(),
              businessId: d.businessId || businessId,
              type: d.type === 'expense' || d.type === 'transfer' ? d.type : 'income',
              status: d.status === 'cancelled' ? 'cancelled' : 'confirmed',
              amount: toIntUzs(d.amount),
              date: normalizeDate(d.date),
              category: d.category || 'Boshqa',
              paymentMethod: d.paymentMethod === 'card' || d.paymentMethod === 'bank' ? d.paymentMethod : 'cash',
              toPaymentMethod:
                d.toPaymentMethod === 'cash' || d.toPaymentMethod === 'card' || d.toPaymentMethod === 'bank'
                  ? d.toPaymentMethod
                  : undefined,
              customerId: d.customerId || undefined,
              customerName: d.customerName || undefined,
              description: d.description || '',
              createdByUid: d.createdByUid || '',
              createdByName: d.createdByName || 'Xodim',
              createdAt: normalizeDate(d.createdAt),
              updatedAt: d.updatedAt ? normalizeDate(d.updatedAt) : undefined,
              updatedByName: d.updatedByName || undefined,
              cancelledReason: d.cancelledReason || undefined,
              cancelledAt: d.cancelledAt ? normalizeDate(d.cancelledAt) : undefined,
              cancelledByName: d.cancelledByName || undefined,
            });
          });
          list.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
          setTransactions(list);
          if (!txLoaded) {
            txLoaded = true;
            setDataLoading(false);
          }
        },
        (err) => {
          console.error('Transactions listener error:', JSON.stringify(buildFirestoreErrorInfo(err, OperationType.LIST, `businesses/${businessId}/transactions`)));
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
                note: d.note || '',
                createdByUid: d.createdByUid || '',
                createdAt: normalizeDate(d.createdAt),
              });
            });
            list.sort((a, b) => a.name.localeCompare(b.name));
            setCustomers(list);
          },
          () => {}
        )
      );
    } else {
      setCustomers([]);
    }

    // 4. Members list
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
  }, [user, businessId, perms.isBossOrAdmin, perms.canViewCustomers, perms.canViewAuditLogs, perms.isSuperAdmin, authReady, authLoading]);

  const maxExpenseLimit = perms.isBoss ? toIntUzs(memberRecord?.maxExpenseAmount ?? 0) : 0;

  const summary = useMemo(
    () =>
      computeAccountingSummary(
        transactions,
        business?.openingCashBalance ?? 0,
        business?.openingBankBalance ?? 0
      ),
    [transactions, business?.openingCashBalance, business?.openingBankBalance]
  );

  const addTransaction = useCallback(
    async (values: TransactionFormValues): Promise<PosTransaction | null> => {
      if (!user || !businessId) return null;
      const amount = toIntUzs(values.amount);
      if (amount <= 0) {
        error("Summa musbat butun son bo'lishi kerak.", 'Xatolik');
        return null;
      }
      if (values.type === 'expense' && perms.isBoss && maxExpenseLimit > 0 && amount > maxExpenseLimit) {
        error(`Bir martalik chiqim limiti: ${maxExpenseLimit.toLocaleString('ru-RU')} so'm.`, 'Ruxsat cheklangan');
        return null;
      }
      if (values.type === 'transfer' && (!values.toPaymentMethod || values.toPaymentMethod === values.paymentMethod)) {
        error("Jo'natuvchi va qabul qiluvchi hisob har xil bo'lishi kerak.", 'Xatolik');
        return null;
      }

      const nowIso = new Date().toISOString();
      const txNumber = generateTxNumber(new Date(values.date));
      const payload: NewTransactionPayload = {
        txNumber,
        businessId,
        type: values.type,
        status: 'confirmed',
        amount,
        date: values.date,
        category: values.category.trim().slice(0, 80) || (values.type === 'transfer' ? "Ichki o'tkazma" : 'Boshqa'),
        paymentMethod: values.paymentMethod,
        description: (values.description || '').trim().slice(0, 600),
        createdByUid: user.uid,
        createdByName: actorName.slice(0, 120),
        createdAt: nowIso,
      };
      if (values.type === 'transfer' && values.toPaymentMethod) payload.toPaymentMethod = values.toPaymentMethod;
      if (values.customerId) payload.customerId = values.customerId.slice(0, 128);
      if (values.customerName) payload.customerName = values.customerName.trim().slice(0, 140);

      try {
        const ref = await addDoc(collection(db, 'businesses', businessId, 'transactions'), payload);
        void writeAuditLog('transaction_created', 'transaction', ref.id, {
          txNumber,
          type: values.type,
          amount,
        });
        const label = values.type === 'income' ? 'Kirim' : values.type === 'expense' ? 'Chiqim' : "O'tkazma";
        success(`${label} muvaffaqiyatli saqlandi (${txNumber}).`, 'Saqlandi');
        return { id: ref.id, ...payload };
      } catch (err: unknown) {
        error(getErrorMessage(err, "Tranzaksiyani saqlab bo'lmadi."), 'Xatolik');
        return null;
      }
    },
    [user, businessId, perms.isBoss, maxExpenseLimit, actorName, writeAuditLog, success, error]
  );

  const updateTransaction = useCallback(
    async (txId: string, values: Partial<TransactionFormValues>): Promise<boolean> => {
      if (!user || !businessId || !perms.canEditTransaction) {
        error("Sizda tranzaksiyani tahrirlash huquqi yo'q.", "Ruxsat yo'q");
        return false;
      }

      const updates: UpdateData<TransactionUpdateFields> = {
        updatedAt: new Date().toISOString(),
        updatedByName: actorName.slice(0, 120),
      };
      if (perms.isSuperAdmin && values.type) updates.type = values.type;
      if (values.amount !== undefined) {
        const intAmt = toIntUzs(values.amount);
        if (intAmt <= 0) {
          error("Summa musbat butun son bo'lishi kerak.", 'Xatolik');
          return false;
        }
        updates.amount = intAmt;
      }
      if (values.date) updates.date = values.date;
      if (values.category !== undefined) updates.category = values.category.trim().slice(0, 80);
      if (values.paymentMethod) updates.paymentMethod = values.paymentMethod;
      if (perms.isSuperAdmin && values.toPaymentMethod) updates.toPaymentMethod = values.toPaymentMethod;
      if (values.customerId !== undefined) updates.customerId = values.customerId.slice(0, 128);
      if (values.customerName !== undefined) updates.customerName = values.customerName.trim().slice(0, 140);
      if (values.description !== undefined) updates.description = values.description.trim().slice(0, 600);

      try {
        await updateDoc(doc(db, 'businesses', businessId, 'transactions', txId), updates);
        void writeAuditLog('transaction_updated', 'transaction', txId, {
          amount: typeof updates.amount === 'number' ? updates.amount : null,
        });
        success("Tranzaksiya yangilandi va balanslar qayta hisoblandi.", 'Yangilandi');
        return true;
      } catch (err: unknown) {
        error(getErrorMessage(err, "Tranzaksiyani yangilab bo'lmadi."), 'Xatolik');
        return false;
      }
    },
    [user, businessId, perms.canEditTransaction, perms.isSuperAdmin, actorName, writeAuditLog, success, error]
  );

  const cancelTransaction = useCallback(
    async (txId: string, reason: string): Promise<boolean> => {
      if (!user || !businessId || !perms.canCancelTransaction) {
        error("Faqat Super Admin tranzaksiyani bekor qilishi mumkin.", "Ruxsat yo'q");
        return false;
      }
      const cleanReason = reason.trim().slice(0, 300) || 'Super Admin tomonidan bekor qilindi';
      try {
        await updateDoc(doc(db, 'businesses', businessId, 'transactions', txId), {
          status: 'cancelled',
          cancelledReason: cleanReason,
          cancelledAt: new Date().toISOString(),
          cancelledByName: actorName.slice(0, 120),
        });
        void writeAuditLog('transaction_cancelled', 'transaction', txId, { reason: cleanReason });
        success("Tranzaksiya bekor qilindi. Balans va foyda qayta hisoblandi.", 'Bekor qilindi');
        return true;
      } catch (err: unknown) {
        error(getErrorMessage(err, "Bekor qilib bo'lmadi."), 'Xatolik');
        return false;
      }
    },
    [user, businessId, perms.canCancelTransaction, actorName, writeAuditLog, success, error]
  );

  const addCustomer = useCallback(
    async (data: { name: string; phone?: string; note?: string }): Promise<Customer | null> => {
      if (!user || !businessId || !perms.canViewCustomers) return null;
      const cleanName = data.name.trim().slice(0, 140);
      if (!cleanName) {
        error('Mijoz ismini kiriting.', 'Xatolik');
        return null;
      }
      const payload = {
        businessId,
        name: cleanName,
        phone: (data.phone || '').trim().slice(0, 40),
        note: (data.note || '').trim().slice(0, 500),
        createdByUid: user.uid,
        createdAt: new Date().toISOString(),
      };
      try {
        const ref = await addDoc(collection(db, 'businesses', businessId, 'customers'), payload);
        await writeAuditLog('customer_created', 'customer', ref.id, { name: cleanName });
        success(`${cleanName} mijozlar bazasiga qo'shildi.`, 'Saqlandi');
        return { id: ref.id, ...payload };
      } catch (err: unknown) {
        error(getErrorMessage(err, "Mijozni qo'shib bo'lmadi."), 'Xatolik');
        return null;
      }
    },
    [user, businessId, perms.canViewCustomers, writeAuditLog, success, error]
  );

  const updateCustomer = useCallback(
    async (id: string, data: { name: string; phone?: string; note?: string }): Promise<boolean> => {
      if (!user || !businessId || !perms.canViewCustomers) return false;
      try {
        await updateDoc(doc(db, 'businesses', businessId, 'customers', id), {
          name: data.name.trim().slice(0, 140),
          phone: (data.phone || '').trim().slice(0, 40),
          note: (data.note || '').trim().slice(0, 500),
        });
        await writeAuditLog('customer_updated', 'customer', id, { name: data.name.trim() });
        success("Mijoz ma'lumotlari yangilandi.", 'Yangilandi');
        return true;
      } catch (err: unknown) {
        error(getErrorMessage(err, "Mijozni yangilab bo'lmadi."), 'Xatolik');
        return false;
      }
    },
    [user, businessId, perms.canViewCustomers, writeAuditLog, success, error]
  );

  const deleteCustomer = useCallback(
    async (id: string): Promise<boolean> => {
      if (!user || !businessId || !perms.isSuperAdmin) return false;
      try {
        await deleteDoc(doc(db, 'businesses', businessId, 'customers', id));
        await writeAuditLog('customer_deleted', 'customer', id);
        success("Mijoz o'chirildi.", "O'chirildi");
        return true;
      } catch (err: unknown) {
        error(getErrorMessage(err, "Mijozni o'chirib bo'lmadi."), 'Xatolik');
        return false;
      }
    },
    [user, businessId, perms.isSuperAdmin, writeAuditLog, success, error]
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
      if (data.openingCashBalance !== undefined)
        payload.openingCashBalance = Math.max(0, toIntUzs(data.openingCashBalance));
      if (data.openingBankBalance !== undefined)
        payload.openingBankBalance = Math.max(0, toIntUzs(data.openingBankBalance));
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
        // Verify uniqueness in Firestore before creating Auth user
        const usernameRef = doc(db, 'businesses', businessId, 'usernames', cleanUsername);
        const existingSnap = await getDoc(usernameRef);
        if (existingSnap.exists()) {
          error('Bu foydalanuvchi nomi allaqachon band.', 'Xatolik');
          return false;
        }

        // Provision real Firebase Auth account using isolated secondary app (never logs out admin/boss)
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
          maxExpenseAmount: input.role === 'boss' ? Math.max(0, toIntUzs(input.maxExpenseAmount)) : 0,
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
      if (target.uid === business?.ownerId && (data.role && data.role !== 'super_admin' || data.active === false)) {
        error("Asosiy Super Admin hisobini o'zgartirib yoki bloklab bo'lmaydi.", "Ruxsat yo'q");
        return false;
      }
      if (perms.isBoss && target.role !== 'employee') {
        error("Boss faqat Xodim hisoblarini boshqara oladi.", "Ruxsat yo'q");
        return false;
      }
      if (perms.isBoss && data.role && data.role !== 'employee') {
        error("Boss foydalanuvchi rolini oshira olmaydi.", "Ruxsat yo'q");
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
        memberUpdates.maxExpenseAmount = Math.max(0, toIntUzs(data.maxExpenseAmount));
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
        error("Sarlavha va xabar matnini kiriting.", 'Xatolik');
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
      for (const docSnap of legacySnap.docs) {
        const d = docSnap.data();
        const amt = toIntUzs(d.amount);
        if (amt <= 0) continue;
        const dateIso = normalizeDate(d.date);
        await addDoc(collection(db, 'businesses', businessId, 'transactions'), {
          txNumber: generateTxNumber(new Date(dateIso)),
          businessId,
          type: d.type === 'expense' ? 'expense' : 'income',
          status: 'confirmed',
          amount: amt,
          date: dateIso,
          category: String(d.category || (d.type === 'expense' ? 'Boshqa xarajatlar' : 'Boshqa kirim')).slice(0, 80),
          paymentMethod: 'cash',
          description: String(d.notes || d.description || 'Eski yozuvdan ko‘chirilgan').slice(0, 600),
          createdByUid: user.uid,
          createdByName: actorName.slice(0, 120),
          createdAt: new Date().toISOString(),
        });
        imported += 1;
      }
      setLegacyCount(0);
      await writeAuditLog('legacy_imported', 'business', businessId, { count: imported });
      success(`${imported} ta eski yozuv ARTPRINT tizimiga ko'chirildi.`, 'Import yakunlandi');
      return imported;
    } catch (err: unknown) {
      error(getErrorMessage(err, "Eski yozuvlarni ko'chirib bo'lmadi."), 'Xatolik');
      return 0;
    }
  }, [user, businessId, perms.isSuperAdmin, actorName, writeAuditLog, success, error]);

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
      dataLoading,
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
      addTransaction,
      updateTransaction,
      cancelTransaction,
      addCustomer,
      updateCustomer,
      deleteCustomer,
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
      dataLoading,
      role,
      perms,
      maxExpenseLimit,
      legacyCount,
      writeAuditLog,
      addTransaction,
      updateTransaction,
      cancelTransaction,
      addCustomer,
      updateCustomer,
      deleteCustomer,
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

  return (
    <PosDataContext.Provider value={contextValue}>
      {children}
    </PosDataContext.Provider>
  );
}

export function usePosData() {
  const ctx = useContext(PosDataContext);
  if (!ctx) throw new Error('usePosData must be used within PosDataProvider');
  return ctx;
}
