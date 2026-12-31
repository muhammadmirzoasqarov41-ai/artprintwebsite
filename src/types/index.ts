export type UserRole = 'super_admin' | 'boss' | 'employee';

export type TransactionType = 'income' | 'expense' | 'transfer';

export type TransactionStatus = 'confirmed' | 'cancelled';

export type PaymentMethod = 'cash' | 'card' | 'bank';

export type EntryPaymentMethod = 'cash' | 'card';

export type ReportStatus = 'yangi' | 'korib_chiqilmoqda' | 'tasdiqlandi' | 'rad_etildi';

export const DEFAULT_INCOME_CATEGORIES = [
  'Banner reklama',
  'Vizitka',
  'Vinil',
  'Stiker',
  'Fotobosma',
  'Dizayn xizmati',
  'Boshqa xizmatlar',
  'Boshqa kirim',
] as const;

export const DEFAULT_EXPENSE_CATEGORIES = [
  'Banner materiali',
  'Siyoh',
  'Vinil',
  "Qog'oz",
  'Laminatsiya',
  'Elektr energiyasi',
  'Internet',
  'Ijara',
  'Ish haqi',
  'Reklama',
  'Transport',
  'Uskunalar',
  'Boshqa xarajatlar',
] as const;

/** Allowed payment methods for all new and edited income/expense records */
export const ENTRY_PAYMENT_METHODS: ReadonlyArray<{
  value: EntryPaymentMethod;
  label: string;
  accountGroup: 'cash' | 'bank';
}> = [
  { value: 'cash', label: 'Naqd pul', accountGroup: 'cash' },
  { value: 'card', label: 'Karta', accountGroup: 'bank' },
] as const;

export const PAYMENT_METHODS: ReadonlyArray<{
  value: PaymentMethod;
  label: string;
  accountGroup: 'cash' | 'bank';
}> = [
  { value: 'cash', label: 'Naqd pul', accountGroup: 'cash' },
  { value: 'card', label: 'Karta', accountGroup: 'bank' },
  { value: 'bank', label: "Bank o'tkazmasi (eski)", accountGroup: 'bank' },
] as const;

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  cash: 'Naqd pul',
  card: 'Karta',
  bank: "Bank o'tkazmasi (eski)",
};

export const MISSING_PAYMENT_METHOD_LABEL = "Ko'rsatilmagan (eski)";

export function formatPaymentMethodLabel(method?: PaymentMethod | null): string {
  if (!method) return MISSING_PAYMENT_METHOD_LABEL;
  return PAYMENT_METHOD_LABELS[method] || MISSING_PAYMENT_METHOD_LABEL;
}

export const ROLE_LABELS: Record<UserRole, string> = {
  super_admin: 'Super Admin',
  boss: 'Boss',
  employee: 'Xodim',
};

export const TRANSACTION_TYPE_LABELS: Record<TransactionType, string> = {
  income: 'Kirim',
  expense: 'Chiqim',
  transfer: "O'tkazma",
};

export const REPORT_STATUS_LABELS: Record<ReportStatus, string> = {
  yangi: 'Yangi',
  korib_chiqilmoqda: "Ko'rib chiqilmoqda",
  tasdiqlandi: 'Tasdiqlandi',
  rad_etildi: 'Rad etildi',
};

export interface Business {
  id: string;
  name: string;
  ownerId: string;
  phone?: string;
  address?: string;
  openingCashBalance: number;
  openingBankBalance: number;
  incomeCategories: string[];
  expenseCategories: string[];
  createdAt?: string;
  updatedAt?: string;
}

export interface BusinessMember {
  id: string;
  uid: string;
  username?: string;
  email: string;
  displayName: string;
  phone?: string;
  role: UserRole;
  canAddTransactions: boolean;
  maxExpenseAmount: number; // integer UZS; 0 = unlimited
  active: boolean;
  mustChangePassword?: boolean;
  createdAt?: string;
  lastLoginAt?: string;
}

export interface PosTransaction {
  id: string;
  txNumber: string;
  businessId: string;
  type: TransactionType;
  status: TransactionStatus;
  amount: number; // integer UZS > 0
  date: string; // ISO string
  category: string;
  /** Undefined when a legacy Firestore record has no valid paymentMethod */
  paymentMethod?: PaymentMethod;
  /** True when paymentMethod was missing or invalid in Firestore (never auto-defaulted) */
  paymentMethodMissing?: boolean;
  toPaymentMethod?: PaymentMethod;
  customerId?: string;
  customerName?: string;
  description?: string;
  createdByUid: string;
  createdByName: string;
  createdAt: string;
  updatedAt?: string;
  updatedByUid?: string;
  updatedByName?: string;
  cancelledReason?: string;
  cancelledAt?: string;
  cancelledByUid?: string;
  cancelledByName?: string;
}

export interface Customer {
  id: string;
  businessId: string;
  name: string;
  phone?: string;
  telegramUsername?: string;
  note?: string;
  createdByUid: string;
  createdAt: string;
  /** Optional atomic debt aggregates (legacy customers default to 0) */
  totalDebt?: number;
  totalPaid?: number;
  debtBalance?: number;
  debtEntryCount?: number;
  lastDebtEntryId?: string;
  updatedAt?: string;
}

export type CustomerDebtEntryType = 'debt' | 'payment' | 'adjustment';

export interface CustomerDebtEntry {
  id: string;
  businessId: string;
  customerId: string;
  type: CustomerDebtEntryType;
  status: TransactionStatus;
  amount: number; // integer UZS > 0 (signed delta handled by type; for adjustment, adjustmentDirection decides sign)
  adjustmentDirection?: 'increase' | 'decrease';
  paymentMethod?: PaymentMethod;
  linkedTransactionId?: string;
  linkedTxNumber?: string;
  date: string; // ISO string
  description?: string;
  createdByUid: string;
  createdByName: string;
  createdAt: string;
  cancelledReason?: string;
  cancelledAt?: string;
  cancelledByUid?: string;
  cancelledByName?: string;
  idempotencyKey?: string;
}

export interface CustomerDebtSummary {
  totalDebt: number;
  totalPaid: number;
  adjustmentsIncrease: number;
  adjustmentsDecrease: number;
  debtBalance: number;
  confirmedCount: number;
  cancelledCount: number;
}

export interface LedgerCounters {
  totalIncome: number;
  totalExpense: number;
  cashIncome: number;
  cashExpense: number;
  cashTransferIn: number;
  cashTransferOut: number;
  bankIncome: number;
  bankExpense: number;
  bankTransferIn: number;
  bankTransferOut: number;
  unclassifiedIncome?: number;
  unclassifiedExpense?: number;
  missingPaymentMethodCount?: number;
  confirmedCount: number;
  cancelledCount: number;
  totalCount: number;
}

export interface LedgerAggregate extends LedgerCounters {
  schemaVersion: number;
  businessId: string;
  updatedAt: string;
  lastTxId?: string;
  lastReconciledAt?: string;
}

export interface DailySummary {
  businessId: string;
  dateKey: string; // YYYY-MM-DD (Asia/Tashkent)
  totalIncome: number;
  totalExpense: number;
  cashIncome: number;
  cashExpense: number;
  bankIncome: number;
  bankExpense: number;
  cashTransferIn: number;
  cashTransferOut: number;
  bankTransferIn: number;
  bankTransferOut: number;
  unclassifiedIncome?: number;
  unclassifiedExpense?: number;
  missingPaymentMethodCount?: number;
  confirmedCount: number;
  cancelledCount: number;
  updatedAt: string;
}

export interface ReconciliationDiff {
  field: keyof LedgerCounters;
  expected: number;
  actual: number;
  delta: number;
}

export interface ReconciliationResult {
  matches: boolean;
  transactionCount: number;
  expected: LedgerCounters;
  actual: LedgerCounters;
  diffs: ReconciliationDiff[];
  checkedAt: string;
}

export interface EmployeeReport {
  id: string;
  businessId: string;
  employeeUid: string;
  employeeName: string;
  date: string; // YYYY-MM-DD (Asia/Tashkent)
  completedWork: string;
  dailyTasks?: string;
  note?: string;
  extraInfo?: string;
  status: ReportStatus;
  reviewComment?: string;
  rejectionReason?: string;
  reviewedByUid?: string;
  reviewedByName?: string;
  reviewedAt?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface AuditLog {
  id: string;
  businessId: string;
  actorUid: string;
  actorName?: string;
  actorRole: UserRole;
  action: string;
  targetType?: string;
  targetId?: string;
  metadata?: Record<string, string | number | boolean | null>;
  createdAt: string;
}

export interface AppNotification {
  id: string;
  businessId: string;
  title: string;
  message: string;
  target: string; // 'all' or specific member UID
  senderUid: string;
  senderName?: string;
  senderRole?: 'super_admin' | 'boss';
  createdAt: string;
  expiresAt?: string; // ISO timestamp (createdAt + 4 hours)
}

export interface UserPreferences {
  businessId: string;
  username?: string;
  displayName?: string;
  email?: string;
  phone?: string;
  role: UserRole;
  active: boolean;
  mustChangePassword: boolean;
  currency: 'UZS';
  profileImageBase64?: string | null;
  createdAt?: string;
  lastLoginAt?: string;
}

export interface TransactionFormValues {
  type: TransactionType;
  amount: number;
  date: string;
  category: string;
  paymentMethod: PaymentMethod;
  toPaymentMethod?: PaymentMethod;
  customerId?: string;
  customerName?: string;
  description?: string;
}

export interface AccountingSummary {
  totalIncome: number;
  totalExpense: number;
  netProfit: number;
  openingCashBalance: number;
  openingBankBalance: number;
  cashIncome: number;
  cashExpense: number;
  cashTransferIn: number;
  cashTransferOut: number;
  cashBalance: number;
  bankIncome: number;
  bankExpense: number;
  bankTransferIn: number;
  bankTransferOut: number;
  bankBalance: number;
  totalBalance: number;
  unclassifiedIncome: number;
  unclassifiedExpense: number;
  missingPaymentMethodCount: number;
  confirmedCount: number;
  cancelledCount: number;
}

export interface PeriodComparison {
  currentIncome: number;
  previousIncome: number;
  incomeDeltaPct: number | null;
  currentExpense: number;
  previousExpense: number;
  expenseDeltaPct: number | null;
  currentProfit: number;
  previousProfit: number;
  profitDeltaPct: number | null;
}
