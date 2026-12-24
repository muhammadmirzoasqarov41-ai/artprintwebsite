import type {
  AccountStatus,
  BusinessRole,
  BusinessStatus,
  PlatformRole,
} from '@/lib/saas/roles';
import type { SaasModuleKey } from '@/lib/saas/modules';
import type { ManualPaymentMethod, SubscriptionStatus } from '@/lib/saas/schemas';

export interface PreviewActionResult<T> {
  ok: true;
  data: T;
  simulated: true;
  messageUz: string;
}

export interface PreviewBusiness {
  id: string;
  name: string;
  slug: string;
  category: string;
  city: string;
  ownerName: string;
  ownerEmail: string;
  phone: string;
  address: string;
  status: BusinessStatus;
  selectedModules: SaasModuleKey[];
  memberCount: number;
  subscriptionStatus: SubscriptionStatus;
  monthlyPriceUzs: number;
  periodEnd: string;
  openingCashBalance: number;
  openingBankBalance: number;
  receiptHeader: string;
  receiptFooter: string;
  createdAt: string;
  isFlagship?: boolean;
}

export interface PreviewUser {
  id: string;
  displayName: string;
  username: string;
  email: string;
  phone: string;
  scope: 'platform' | 'business';
  platformRole?: PlatformRole;
  businessRole?: BusinessRole;
  businessId?: string;
  businessName?: string;
  status: AccountStatus;
  canAddTransactions: boolean;
  maxExpenseAmount: number;
  mustChangePassword: boolean;
  lastActiveAt: string;
  createdAt: string;
}

export interface PreviewSubscription {
  id: string;
  businessId: string;
  businessName: string;
  planLabel: string;
  monthlyPriceUzs: number;
  status: SubscriptionStatus;
  currentPeriodStart: string;
  currentPeriodEnd: string;
  lastPaymentAt: string | null;
  notes?: string;
}

export interface PreviewManualPayment {
  id: string;
  businessId: string;
  businessName: string;
  subscriptionId: string;
  amountUzs: number;
  paymentMethod: ManualPaymentMethod;
  reference: string;
  notes: string;
  recordedBy: string;
  paidAt: string;
}

export interface PreviewAuditEvent {
  id: string;
  actorName: string;
  actorRole: string;
  action: string;
  target: string;
  businessName?: string;
  summaryUz: string;
  createdAt: string;
}

export interface PreviewBusinessTransaction {
  id: string;
  receiptNo: string;
  type: 'income' | 'expense' | 'transfer';
  category: string;
  method: 'Naqd' | 'Karta' | 'Bank';
  amountUzs: number;
  counterparty: string;
  recordedBy: string;
  createdAt: string;
}

export interface PreviewCashflowPoint {
  day: string;
  kirim: number;
  chiqim: number;
}

export interface PreviewPlatformGrowthPoint {
  month: string;
  bizneslar: number;
  obunalar: number;
}

export interface PreviewPlatformSettings {
  platformName: string;
  supportPhone: string;
  supportEmail: string;
  minMonthlyPriceUzs: number;
  maintenanceMode: boolean;
  allowNewRegistrations: boolean;
  defaultModules: SaasModuleKey[];
  availableModules: SaasModuleKey[];
}

export interface PreviewAnnouncement {
  id: string;
  title: string;
  body: string;
  audience: 'all' | 'active_businesses';
  createdAt: string;
}

export interface RegistrationDraft {
  ownerFullName: string;
  ownerPhone: string;
  ownerEmail: string;
  businessName: string;
  businessCategory: string;
  city: string;
  selectedModules: SaasModuleKey[];
}

export interface ContactDemoRequest {
  fullName: string;
  businessName: string;
  phone: string;
  message: string;
}

export interface NewBusinessMemberInput {
  displayName: string;
  username: string;
  email: string;
  phone: string;
  businessRole: BusinessRole;
  canAddTransactions: boolean;
  maxExpenseAmount: number;
}

export interface RecordManualPaymentInput {
  businessId: string;
  amountUzs: number;
  paymentMethod: ManualPaymentMethod;
  reference: string;
  notes: string;
  paidAt: string;
}

export interface PlatformOverviewStats {
  totalBusinesses: number;
  activeBusinesses: number;
  totalUsers: number;
  activeSubscriptions: number;
  pendingSubscriptions: number;
  monthlyRecurringUzs: number;
  manualCollectedTotalUzs: number;
}

export interface BusinessOverviewStats {
  todayIncomeUzs: number;
  todayExpenseUzs: number;
  cashBalanceUzs: number;
  bankBalanceUzs: number;
  activeMemberCount: number;
  enabledModuleCount: number;
}
