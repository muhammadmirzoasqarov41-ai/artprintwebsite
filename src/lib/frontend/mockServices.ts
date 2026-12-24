import { sanitizeSelectedModules, type SaasModuleKey } from '@/lib/saas/modules';
import type { AccountStatus, BusinessStatus } from '@/lib/saas/roles';
import { MIN_MONTHLY_SUBSCRIPTION_UZS, type SubscriptionStatus } from '@/lib/saas/schemas';
import { createSlugPreview } from '@/lib/frontend/format';
import {
  BUSINESS_CASHFLOW_SERIES,
  BUSINESS_TRANSACTIONS_MOCK,
  DEMO_BUSINESS_ID,
  INITIAL_ANNOUNCEMENTS,
  INITIAL_BUSINESSES,
  INITIAL_PAYMENTS,
  INITIAL_PLATFORM_AUDIT,
  INITIAL_PLATFORM_SETTINGS,
  INITIAL_SUBSCRIPTIONS,
  INITIAL_USERS,
  PLATFORM_GROWTH_SERIES,
} from '@/lib/frontend/mockData';
import type {
  BusinessOwnerService,
  PlatformAdminService,
  SaasAuthPreviewService,
} from '@/lib/frontend/services';
import type {
  PreviewAnnouncement,
  PreviewAuditEvent,
  PreviewBusiness,
  PreviewManualPayment,
  PreviewPlatformSettings,
  PreviewSubscription,
  PreviewUser,
} from '@/lib/frontend/types';

function wait(ms = 140): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

// Shared in-memory frontend preview store (resets on full page reload).
let businessesStore: PreviewBusiness[] = clone(INITIAL_BUSINESSES);
let usersStore: PreviewUser[] = clone(INITIAL_USERS);
let subscriptionsStore: PreviewSubscription[] = clone(INITIAL_SUBSCRIPTIONS);
let paymentsStore: PreviewManualPayment[] = clone(INITIAL_PAYMENTS);
let auditStore: PreviewAuditEvent[] = clone(INITIAL_PLATFORM_AUDIT);
let settingsStore: PreviewPlatformSettings = clone(INITIAL_PLATFORM_SETTINGS);
let announcementsStore: PreviewAnnouncement[] = clone(INITIAL_ANNOUNCEMENTS);

function pushAudit(
  action: string,
  target: string,
  summaryUz: string,
  businessName?: string
): void {
  auditStore = [
    {
      id: `aud_${Date.now()}`,
      actorName: 'Anjur Platform Admin (Demo)',
      actorRole: 'platform_super_admin',
      action,
      target,
      businessName,
      summaryUz,
      createdAt: new Date().toISOString(),
    },
    ...auditStore,
  ];
}

export const mockPlatformService: PlatformAdminService = {
  isMockMode: true,

  async getOverviewStats() {
    await wait(90);
    const activeBusinesses = businessesStore.filter((b) => b.status === 'active').length;
    const activeSubscriptions = subscriptionsStore.filter((s) => s.status === 'active').length;
    const pendingSubscriptions = subscriptionsStore.filter(
      (s) => s.status === 'pending_activation' || s.status === 'past_due'
    ).length;
    const monthlyRecurringUzs = subscriptionsStore
      .filter((s) => s.status === 'active')
      .reduce((sum, s) => sum + s.monthlyPriceUzs, 0);
    const manualCollectedTotalUzs = paymentsStore.reduce((sum, p) => sum + p.amountUzs, 0);

    return {
      totalBusinesses: businessesStore.length,
      activeBusinesses,
      totalUsers: usersStore.length,
      activeSubscriptions,
      pendingSubscriptions,
      monthlyRecurringUzs,
      manualCollectedTotalUzs,
    };
  },

  async getGrowthSeries() {
    await wait(70);
    return clone(PLATFORM_GROWTH_SERIES);
  },

  async listBusinesses() {
    await wait(110);
    return clone(businessesStore);
  },

  async updateBusinessStatus(businessId: string, status: BusinessStatus) {
    await wait(180);
    const target = businessesStore.find((b) => b.id === businessId);
    if (!target) {
      throw new Error('Biznes topilmadi (demo store).');
    }
    const updated: PreviewBusiness = { ...target, status };
    businessesStore = businessesStore.map((b) => (b.id === businessId ? updated : b));
    pushAudit(
      'business_status_changed',
      updated.name,
      `Holat "${status}" ga o‘zgartirildi (simulyatsiya).`,
      updated.name
    );
    return {
      ok: true,
      data: clone(updated),
      simulated: true,
      messageUz: `${updated.name} holati yangilandi (namuna, backendga yozilmadi).`,
    };
  },

  async updateBusinessModules(businessId: string, selectedModules: SaasModuleKey[]) {
    await wait(160);
    const target = businessesStore.find((b) => b.id === businessId);
    if (!target) {
      throw new Error('Biznes topilmadi (demo store).');
    }
    const clean = sanitizeSelectedModules(selectedModules);
    const updated: PreviewBusiness = { ...target, selectedModules: clean };
    businessesStore = businessesStore.map((b) => (b.id === businessId ? updated : b));
    pushAudit(
      'business_modules_updated',
      updated.name,
      `Faol modullar soni: ${clean.length} (simulyatsiya).`,
      updated.name
    );
    return {
      ok: true,
      data: clone(updated),
      simulated: true,
      messageUz: `${updated.name} modullari yangilandi (namuna).`,
    };
  },

  async listUsers() {
    await wait(110);
    return clone(usersStore);
  },

  async updateUserStatus(userId: string, status: AccountStatus) {
    await wait(160);
    const target = usersStore.find((u) => u.id === userId);
    if (!target) throw new Error('Foydalanuvchi topilmadi (demo store).');
    const updated: PreviewUser = { ...target, status };
    usersStore = usersStore.map((u) => (u.id === userId ? updated : u));
    pushAudit(
      'user_status_changed',
      updated.username,
      `Foydalanuvchi holati "${status}" etib belgilandi (simulyatsiya).`,
      updated.businessName
    );
    return {
      ok: true,
      data: clone(updated),
      simulated: true,
      messageUz: `${updated.displayName} holati yangilandi (namuna).`,
    };
  },

  async requestPasswordResetPreview(userId: string) {
    await wait(200);
    const target = usersStore.find((u) => u.id === userId);
    if (!target) throw new Error('Foydalanuvchi topilmadi.');
    pushAudit(
      'password_reset_simulated',
      target.username,
      'Parolni tiklash havolasi simulyatsiya qilindi (haqiqiy xat yuborilmadi).',
      target.businessName
    );
    return {
      ok: true,
      data: { userId },
      simulated: true,
      messageUz: `${target.email} uchun parol tiklash so‘rovi simulyatsiya qilindi.`,
    };
  },

  async toggleForcePasswordChange(userId: string) {
    await wait(150);
    const target = usersStore.find((u) => u.id === userId);
    if (!target) throw new Error('Foydalanuvchi topilmadi.');
    const updated: PreviewUser = {
      ...target,
      mustChangePassword: !target.mustChangePassword,
    };
    usersStore = usersStore.map((u) => (u.id === userId ? updated : u));
    pushAudit(
      'force_password_change_toggled',
      target.username,
      `Keyingi kirishda parol almashtirish: ${updated.mustChangePassword ? 'Ha' : 'Yo‘q'} (namuna).`,
      target.businessName
    );
    return {
      ok: true,
      data: clone(updated),
      simulated: true,
      messageUz: updated.mustChangePassword
        ? 'Keyingi kirishda parolni yangilash talabi yoqildi (namuna).'
        : 'Parol yangilash talabi bekor qilindi (namuna).',
    };
  },

  async listSubscriptions() {
    await wait(110);
    return clone(subscriptionsStore);
  },

  async updateSubscriptionStatus(subscriptionId: string, status: SubscriptionStatus) {
    await wait(180);
    const target = subscriptionsStore.find((s) => s.id === subscriptionId);
    if (!target) throw new Error('Obuna topilmadi.');
    const updated: PreviewSubscription = { ...target, status };
    subscriptionsStore = subscriptionsStore.map((s) => (s.id === subscriptionId ? updated : s));
    businessesStore = businessesStore.map((b) =>
      b.id === target.businessId ? { ...b, subscriptionStatus: status } : b
    );
    pushAudit(
      'subscription_status_changed',
      target.businessName,
      `Obuna holati "${status}" ga o‘zgartirildi (simulyatsiya).`,
      target.businessName
    );
    return {
      ok: true,
      data: clone(updated),
      simulated: true,
      messageUz: `${target.businessName} obuna holati yangilandi (namuna).`,
    };
  },

  async listPayments() {
    await wait(100);
    return clone(paymentsStore);
  },

  async recordManualPayment(input) {
    await wait(220);
    const business = businessesStore.find((b) => b.id === input.businessId);
    const subscription = subscriptionsStore.find((s) => s.businessId === input.businessId);
    if (!business || !subscription) {
      throw new Error('Tanlangan biznes yoki obuna topilmadi.');
    }
    const safeAmount = Math.max(MIN_MONTHLY_SUBSCRIPTION_UZS, Math.round(input.amountUzs));
    const payment: PreviewManualPayment = {
      id: `pay_${Date.now()}`,
      businessId: business.id,
      businessName: business.name,
      subscriptionId: subscription.id,
      amountUzs: safeAmount,
      paymentMethod: input.paymentMethod,
      reference: input.reference.trim() || `DEMO-${Date.now().toString().slice(-6)}`,
      notes: input.notes.trim() || 'Qo‘lda kiritilgan namuna to‘lov',
      recordedBy: 'Anjur Platform Admin (Demo)',
      paidAt: input.paidAt || new Date().toISOString(),
    };
    paymentsStore = [payment, ...paymentsStore];
    subscriptionsStore = subscriptionsStore.map((s) =>
      s.id === subscription.id ? { ...s, lastPaymentAt: payment.paidAt, status: 'active' } : s
    );
    businessesStore = businessesStore.map((b) =>
      b.id === business.id ? { ...b, subscriptionStatus: 'active' } : b
    );
    pushAudit(
      'manual_payment_recorded',
      business.name,
      `Qo‘lda to‘lov simulyatsiya qilindi: ${safeAmount} so‘m.`,
      business.name
    );
    return {
      ok: true,
      data: clone(payment),
      simulated: true,
      messageUz: `${business.name} uchun qo‘lda to‘lov qo‘shildi (namuna, bazaga yozilmadi).`,
    };
  },

  async listAuditEvents() {
    await wait(80);
    return clone(auditStore);
  },

  async getSettings() {
    await wait(80);
    return clone(settingsStore);
  },

  async updateSettings(settings) {
    await wait(160);
    settingsStore = {
      ...clone(settings),
      minMonthlyPriceUzs: MIN_MONTHLY_SUBSCRIPTION_UZS,
    };
    pushAudit(
      'platform_settings_updated',
      settingsStore.platformName,
      'Platforma sozlamalari yangilandi (namuna).'
    );
    return {
      ok: true,
      data: clone(settingsStore),
      simulated: true,
      messageUz: 'Platforma sozlamalari saqlandi (namuna preview).',
    };
  },

  async listAnnouncements() {
    await wait(80);
    return clone(announcementsStore);
  },

  async createAnnouncement(title, body, audience) {
    await wait(160);
    const announcement: PreviewAnnouncement = {
      id: `ann_${Date.now()}`,
      title: title.trim(),
      body: body.trim(),
      audience,
      createdAt: new Date().toISOString(),
    };
    announcementsStore = [announcement, ...announcementsStore];
    pushAudit('announcement_created', announcement.title, 'E‘lon yaratildi (simulyatsiya).');
    return {
      ok: true,
      data: clone(announcement),
      simulated: true,
      messageUz: 'E‘lon preview ro‘yxatiga qo‘shildi (haqiqiy yuborish amalga oshmadi).',
    };
  },
};

export const mockBusinessService: BusinessOwnerService = {
  isMockMode: true,

  async getCurrentBusiness() {
    await wait(80);
    const found = businessesStore.find((b) => b.id === DEMO_BUSINESS_ID) ?? businessesStore[0];
    return clone(found);
  },

  async getOverviewStats() {
    await wait(90);
    const business = businessesStore.find((b) => b.id === DEMO_BUSINESS_ID) ?? businessesStore[0];
    const members = usersStore.filter(
      (u) => u.scope === 'business' && u.businessId === business.id && u.status === 'active'
    );
    const todayIncomeUzs = BUSINESS_TRANSACTIONS_MOCK.filter(
      (t) => t.type === 'income' && t.createdAt.startsWith('2026-12-24')
    ).reduce((sum, t) => sum + t.amountUzs, 0);
    const todayExpenseUzs = BUSINESS_TRANSACTIONS_MOCK.filter(
      (t) => t.type === 'expense' && t.createdAt.startsWith('2026-12-24')
    ).reduce((sum, t) => sum + t.amountUzs, 0);

    return {
      todayIncomeUzs,
      todayExpenseUzs,
      cashBalanceUzs: business.openingCashBalance + todayIncomeUzs,
      bankBalanceUzs: business.openingBankBalance - todayExpenseUzs,
      activeMemberCount: members.length,
      enabledModuleCount: business.selectedModules.length,
    };
  },

  async getCashflowSeries() {
    await wait(70);
    return clone(BUSINESS_CASHFLOW_SERIES);
  },

  async listRecentTransactions() {
    await wait(90);
    return clone(BUSINESS_TRANSACTIONS_MOCK);
  },

  async updateSelectedModules(modules) {
    await wait(160);
    const clean = sanitizeSelectedModules(modules);
    const target = businessesStore.find((b) => b.id === DEMO_BUSINESS_ID) ?? businessesStore[0];
    const updated: PreviewBusiness = { ...target, selectedModules: clean };
    businessesStore = businessesStore.map((b) => (b.id === updated.id ? updated : b));
    return {
      ok: true,
      data: clone(updated),
      simulated: true,
      messageUz:
        'Modullar yangilandi (namuna). O‘chirilgan modullarning mavjud ma‘lumotlari saqlanib qoladi.',
    };
  },

  async updateBusinessProfile(patch) {
    await wait(180);
    const target = businessesStore.find((b) => b.id === DEMO_BUSINESS_ID) ?? businessesStore[0];
    const updated: PreviewBusiness = {
      ...target,
      ...patch,
      openingCashBalance: Math.max(0, Math.round(patch.openingCashBalance)),
      openingBankBalance: Math.max(0, Math.round(patch.openingBankBalance)),
    };
    businessesStore = businessesStore.map((b) => (b.id === updated.id ? updated : b));
    return {
      ok: true,
      data: clone(updated),
      simulated: true,
      messageUz: 'Biznes sozlamalari saqlandi (namuna preview, backend ulanmagan).',
    };
  },

  async getSubscription() {
    await wait(90);
    const sub =
      subscriptionsStore.find((s) => s.businessId === DEMO_BUSINESS_ID) ?? subscriptionsStore[0];
    return clone(sub);
  },

  async listPayments() {
    await wait(90);
    return clone(paymentsStore.filter((p) => p.businessId === DEMO_BUSINESS_ID));
  },

  async listMembers() {
    await wait(90);
    return clone(usersStore.filter((u) => u.scope === 'business' && u.businessId === DEMO_BUSINESS_ID));
  },

  async addMember(input) {
    await wait(180);
    const business = businessesStore.find((b) => b.id === DEMO_BUSINESS_ID) ?? businessesStore[0];
    const created: PreviewUser = {
      id: `usr_${Date.now()}`,
      displayName: input.displayName.trim(),
      username: input.username.trim().toLowerCase(),
      email: input.email.trim(),
      phone: input.phone.trim(),
      scope: 'business',
      businessRole: input.businessRole,
      businessId: business.id,
      businessName: business.name,
      status: 'active',
      canAddTransactions: input.canAddTransactions,
      maxExpenseAmount: Math.max(0, Math.round(input.maxExpenseAmount)),
      mustChangePassword: true,
      lastActiveAt: new Date().toISOString(),
      createdAt: new Date().toISOString(),
    };
    usersStore = [created, ...usersStore];
    businessesStore = businessesStore.map((b) =>
      b.id === business.id ? { ...b, memberCount: b.memberCount + 1 } : b
    );
    return {
      ok: true,
      data: clone(created),
      simulated: true,
      messageUz: `${created.displayName} xodimlar ro‘yxatiga qo‘shildi (namuna, haqiqiy akkaunt yaratilmadi).`,
    };
  },

  async updateMember(userId, patch) {
    await wait(150);
    const target = usersStore.find((u) => u.id === userId);
    if (!target) throw new Error('Xodim topilmadi.');
    const updated: PreviewUser = { ...target, ...patch };
    usersStore = usersStore.map((u) => (u.id === userId ? updated : u));
    return {
      ok: true,
      data: clone(updated),
      simulated: true,
      messageUz: `${updated.displayName} ma‘lumotlari yangilandi (namuna).`,
    };
  },
};

export const mockAuthPreviewService: SaasAuthPreviewService = {
  isMockMode: true,

  async submitRegistrationPreview(draft) {
    await wait(320);
    const slug = createSlugPreview(draft.businessName);
    const referenceId = `DEMO-REG-${Math.floor(1000 + Math.random() * 9000)}`;
    return {
      ok: true,
      data: { referenceId, businessSlug: slug },
      simulated: true,
      messageUz:
        'Ro‘yxatdan o‘tish arizasi faqat frontend preview rejimida simulyatsiya qilindi.',
    };
  },

  async submitContactDemoRequest(request) {
    await wait(280);
    const referenceId = `DEMO-REQ-${Math.floor(1000 + Math.random() * 9000)}`;
    return {
      ok: true,
      data: { referenceId },
      simulated: true,
      messageUz: `${request.businessName || 'Sizning biznesingiz'} uchun murojaat simulyatsiya qilindi (${referenceId}).`,
    };
  },
};
