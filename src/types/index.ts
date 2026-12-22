export type UserRole = 'super_admin' | 'boss' | 'employee';

export type TransactionType = 'income' | 'expense' | 'transfer';

export type TransactionStatus = 'confirmed' | 'cancelled';

export type PaymentMethod = 'cash' | 'card' | 'bank';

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

export const PAYMENT_METHODS: ReadonlyArray<{
  value: PaymentMethod;
  label: string;
  accountGroup: 'cash' | 'bank';
}> = [
  { value: 'cash', label: 'Naqd pul', accountGroup: 'cash' },
  { value: 'card', label: 'Plastik karta', accountGroup: 'bank' },
  { value: 'bank', label: "Bank o'tkazmasi", accountGroup: 'bank' },
] as const;

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  cash: 'Naqd pul',
  card: 'Plastik karta',
  bank: "Bank o'tkazmasi",
};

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
  paymentMethod: PaymentMethod;
  toPaymentMethod?: PaymentMethod;
  customerId?: string;
  customerName?: string;
  description?: string;
  createdByUid: string;
  createdByName: string;
  createdAt: string;
  updatedAt?: string;
  updatedByName?: string;
  cancelledReason?: string;
  cancelledAt?: string;
  cancelledByName?: string;
}

export interface Customer {
  id: string;
  businessId: string;
  name: string;
  phone?: string;
  note?: string;
  createdByUid: string;
  createdAt: string;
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
