import type { AccountStatus, BusinessStatus } from '@/lib/saas/roles';
import type { SaasModuleKey } from '@/lib/saas/modules';
import type { SubscriptionStatus } from '@/lib/saas/schemas';
import type {
  BusinessOverviewStats,
  ContactDemoRequest,
  NewBusinessMemberInput,
  PlatformOverviewStats,
  PreviewActionResult,
  PreviewAnnouncement,
  PreviewAuditEvent,
  PreviewBusiness,
  PreviewBusinessTransaction,
  PreviewCashflowPoint,
  PreviewManualPayment,
  PreviewPlatformGrowthPoint,
  PreviewPlatformSettings,
  PreviewSubscription,
  PreviewUser,
  RecordManualPaymentInput,
  RegistrationDraft,
} from '@/lib/frontend/types';

/**
 * Isolated frontend service interfaces for AnjurXKassa.
 *
 * OpenCode backend integration note:
 * Replace the mock implementations in `mockServices.ts` with real API/server
 * clients implementing these exact contracts — UI components do not import
 * Firebase or backend SDKs directly.
 */
export interface PlatformAdminService {
  readonly isMockMode: boolean;
  getOverviewStats(): Promise<PlatformOverviewStats>;
  getGrowthSeries(): Promise<PreviewPlatformGrowthPoint[]>;
  listBusinesses(): Promise<PreviewBusiness[]>;
  updateBusinessStatus(
    businessId: string,
    status: BusinessStatus
  ): Promise<PreviewActionResult<PreviewBusiness>>;
  updateBusinessModules(
    businessId: string,
    selectedModules: SaasModuleKey[]
  ): Promise<PreviewActionResult<PreviewBusiness>>;
  listUsers(): Promise<PreviewUser[]>;
  updateUserStatus(
    userId: string,
    status: AccountStatus
  ): Promise<PreviewActionResult<PreviewUser>>;
  requestPasswordResetPreview(userId: string): Promise<PreviewActionResult<{ userId: string }>>;
  toggleForcePasswordChange(userId: string): Promise<PreviewActionResult<PreviewUser>>;
  listSubscriptions(): Promise<PreviewSubscription[]>;
  updateSubscriptionStatus(
    subscriptionId: string,
    status: SubscriptionStatus
  ): Promise<PreviewActionResult<PreviewSubscription>>;
  listPayments(): Promise<PreviewManualPayment[]>;
  recordManualPayment(
    input: RecordManualPaymentInput
  ): Promise<PreviewActionResult<PreviewManualPayment>>;
  listAuditEvents(): Promise<PreviewAuditEvent[]>;
  getSettings(): Promise<PreviewPlatformSettings>;
  updateSettings(
    settings: PreviewPlatformSettings
  ): Promise<PreviewActionResult<PreviewPlatformSettings>>;
  listAnnouncements(): Promise<PreviewAnnouncement[]>;
  createAnnouncement(
    title: string,
    body: string,
    audience: PreviewAnnouncement['audience']
  ): Promise<PreviewActionResult<PreviewAnnouncement>>;
}

export interface BusinessOwnerService {
  readonly isMockMode: boolean;
  getCurrentBusiness(): Promise<PreviewBusiness>;
  getOverviewStats(): Promise<BusinessOverviewStats>;
  getCashflowSeries(): Promise<PreviewCashflowPoint[]>;
  listRecentTransactions(): Promise<PreviewBusinessTransaction[]>;
  updateSelectedModules(
    modules: SaasModuleKey[]
  ): Promise<PreviewActionResult<PreviewBusiness>>;
  updateBusinessProfile(patch: {
    name: string;
    category: string;
    city: string;
    phone: string;
    address: string;
    openingCashBalance: number;
    openingBankBalance: number;
    receiptHeader: string;
    receiptFooter: string;
  }): Promise<PreviewActionResult<PreviewBusiness>>;
  getSubscription(): Promise<PreviewSubscription>;
  listPayments(): Promise<PreviewManualPayment[]>;
  listMembers(): Promise<PreviewUser[]>;
  addMember(input: NewBusinessMemberInput): Promise<PreviewActionResult<PreviewUser>>;
  updateMember(
    userId: string,
    patch: Partial<
      Pick<
        PreviewUser,
        'displayName' | 'phone' | 'businessRole' | 'status' | 'canAddTransactions' | 'maxExpenseAmount' | 'mustChangePassword'
      >
    >
  ): Promise<PreviewActionResult<PreviewUser>>;
}

export interface SaasAuthPreviewService {
  readonly isMockMode: boolean;
  submitRegistrationPreview(
    draft: RegistrationDraft
  ): Promise<PreviewActionResult<{ referenceId: string; businessSlug: string }>>;
  submitContactDemoRequest(
    request: ContactDemoRequest
  ): Promise<PreviewActionResult<{ referenceId: string }>>;
}
