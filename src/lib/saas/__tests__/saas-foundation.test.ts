import { describe, expect, it } from 'vitest';
import {
  AuthorizationError,
  evaluateBusinessAccess,
  evaluatePlatformAccess,
  evaluateSupportFinancialAccess,
  type VerifiedIdentity,
} from '@/lib/saas/authz';
import {
  buildIdempotencyKey,
  computeRegisterClosingSnapshot,
  computeTransactionBalanceDelta,
  formatSequentialTxNumber,
  isDuplicateIdempotencyKey,
  validateTransactionStatusTransition,
} from '@/lib/saas/financialIntegrity';
import { runArtprintMigrationDryRun } from '@/lib/saas/migration';
import {
  canAccessModule,
  getDefaultEnabledModules,
  resolveRouteModule,
  sanitizeSelectedModules,
} from '@/lib/saas/modules';
import {
  hasBusinessPermission,
  hasPlatformPermission,
  mapLegacyRoleToBusinessRole,
} from '@/lib/saas/roles';
import {
  MIN_MONTHLY_SUBSCRIPTION_UZS,
  RegisterClosingSchema,
  SaasBusinessSchema,
  SubscriptionPaymentSchema,
  SubscriptionSchema,
  type BusinessMembership,
  type PlatformUser,
  type SaasBusiness,
  type SupportAccessGrant,
} from '@/lib/saas/schemas';
import type { PosTransaction } from '@/types';

const NOW_ISO = '2026-12-24T10:00:00.000Z';
const FUTURE_ISO = '2026-12-24T12:00:00.000Z';
const PAST_ISO = '2026-12-24T08:00:00.000Z';
const NOW_MS = new Date(NOW_ISO).getTime();

const ownerIdentity: VerifiedIdentity = {
  uid: 'owner-1',
  email: 'owner@artprint.local',
  emailVerified: true,
};

const employeeIdentity: VerifiedIdentity = {
  uid: 'emp-1',
  email: 'emp@artprint.local',
  emailVerified: true,
};

const supportIdentity: VerifiedIdentity = {
  uid: 'support-1',
  email: 'support@anjurxkassa.uz',
  emailVerified: true,
};

const superPlatformIdentity: VerifiedIdentity = {
  uid: 'plat-admin-1',
  email: 'admin@anjurxkassa.uz',
  emailVerified: true,
};

const activeBusiness: SaasBusiness = {
  id: 'biz-artprint',
  name: 'ARTPRINT',
  slug: 'artprint',
  status: 'active',
  ownerId: 'owner-1',
  selectedModules: getDefaultEnabledModules(),
  openingCashBalance: 500_000,
  openingBankBalance: 1_000_000,
  createdAt: PAST_ISO,
  updatedAt: NOW_ISO,
};

const ownerMembership: BusinessMembership = {
  id: 'biz-artprint_owner-1',
  businessId: 'biz-artprint',
  uid: 'owner-1',
  role: 'business_owner',
  status: 'active',
  canAddTransactions: true,
  maxExpenseAmount: 0,
  displayName: 'Owner',
  mustChangePassword: false,
  createdAt: PAST_ISO,
  updatedAt: NOW_ISO,
};

const employeeMembership: BusinessMembership = {
  id: 'biz-artprint_emp-1',
  businessId: 'biz-artprint',
  uid: 'emp-1',
  role: 'business_employee',
  status: 'active',
  canAddTransactions: false,
  maxExpenseAmount: 0,
  displayName: 'Employee',
  mustChangePassword: false,
  createdAt: PAST_ISO,
  updatedAt: NOW_ISO,
};

const platformSuperAdmin: PlatformUser = {
  uid: 'plat-admin-1',
  role: 'platform_super_admin',
  status: 'active',
  email: 'admin@anjurxkassa.uz',
  displayName: 'Platform Owner',
  createdAt: PAST_ISO,
  updatedAt: NOW_ISO,
};

const platformSupport: PlatformUser = {
  uid: 'support-1',
  role: 'platform_support',
  status: 'active',
  email: 'support@anjurxkassa.uz',
  displayName: 'Support Agent',
  createdAt: PAST_ISO,
  updatedAt: NOW_ISO,
};

const sampleTransactions: PosTransaction[] = [
  {
    id: 'tx-1',
    txNumber: 'AP-261224-0001',
    businessId: 'biz-artprint',
    type: 'income',
    status: 'confirmed',
    amount: 300_000,
    date: NOW_ISO,
    category: 'Banner reklama',
    paymentMethod: 'cash',
    createdByUid: 'owner-1',
    createdByName: 'Owner',
    createdAt: NOW_ISO,
  },
  {
    id: 'tx-2',
    txNumber: 'AP-261224-0002',
    businessId: 'biz-artprint',
    type: 'expense',
    status: 'confirmed',
    amount: 100_000,
    date: NOW_ISO,
    category: 'Siyoh',
    paymentMethod: 'bank',
    createdByUid: 'owner-1',
    createdByName: 'Owner',
    createdAt: NOW_ISO,
  },
  {
    id: 'tx-3',
    txNumber: 'AP-261224-0003',
    businessId: 'biz-artprint',
    type: 'transfer',
    status: 'confirmed',
    amount: 200_000,
    date: NOW_ISO,
    category: "Ichki o'tkazma",
    paymentMethod: 'cash',
    toPaymentMethod: 'card',
    createdByUid: 'owner-1',
    createdByName: 'Owner',
    createdAt: NOW_ISO,
  },
  {
    id: 'tx-4',
    txNumber: 'AP-261224-0004',
    businessId: 'biz-artprint',
    type: 'income',
    status: 'cancelled',
    amount: 999_000,
    date: NOW_ISO,
    category: 'Vizitka',
    paymentMethod: 'cash',
    createdByUid: 'owner-1',
    createdByName: 'Owner',
    createdAt: NOW_ISO,
  },
];

describe('AnjurXKassa Phase 1 — Role Separation & Platform Authz', () => {
  it('separates platform roles and denies unrestricted tenant finance access', () => {
    expect(hasPlatformPermission('platform_super_admin', 'platform:manage_subscriptions')).toBe(true);
    expect(hasPlatformPermission('platform_super_admin', 'platform:read_tenant_finance_with_grant')).toBe(false);
    expect(hasPlatformPermission('platform_support', 'platform:manage_subscriptions')).toBe(false);
    expect(hasPlatformPermission('platform_support', 'platform:manage_businesses')).toBe(false);
    expect(hasPlatformPermission('platform_support', 'platform:read_tenant_finance_with_grant')).toBe(true);
  });

  it('rejects unauthenticated and non-platform users from platform routes', () => {
    expect(() =>
      evaluatePlatformAccess({
        identity: null,
        platformUser: null,
        requiredPermission: 'platform:view_shell',
      })
    ).toThrow(AuthorizationError);

    expect(() =>
      evaluatePlatformAccess({
        identity: ownerIdentity,
        platformUser: null,
        requiredPermission: 'platform:view_shell',
      })
    ).toThrow(/Platform administrator access is required/);

    expect(() =>
      evaluatePlatformAccess({
        identity: supportIdentity,
        platformUser: { ...platformSupport, status: 'suspended' },
        requiredPermission: 'platform:view_shell',
      })
    ).toThrow(/suspended or blocked/);

    expect(() =>
      evaluatePlatformAccess({
        identity: supportIdentity,
        platformUser: platformSupport,
        requiredPermission: 'platform:manage_settings',
      })
    ).toThrow(/Missing required platform permission/);

    const ok = evaluatePlatformAccess({
      identity: superPlatformIdentity,
      platformUser: platformSuperAdmin,
      requiredPermission: 'platform:manage_businesses',
    });
    expect(ok.role).toBe('platform_super_admin');
  });

  it('requires active, unexpired, matching-business support grant for finance reads', () => {
    const validGrant: SupportAccessGrant = {
      id: 'grant-1',
      businessId: 'biz-artprint',
      supportUid: 'support-1',
      grantedByOwnerUid: 'owner-1',
      reason: 'Customer requested reconciliation check',
      status: 'active',
      createdAt: PAST_ISO,
      expiresAt: FUTURE_ISO,
    };

    const allowed = evaluateSupportFinancialAccess({
      identity: supportIdentity,
      platformUser: platformSupport,
      supportGrant: validGrant,
      targetBusinessId: 'biz-artprint',
      nowMs: NOW_MS,
    });
    expect(allowed.auditRequired).toBe(true);
    expect(allowed.grantId).toBe('grant-1');

    // Expired grant denied
    expect(() =>
      evaluateSupportFinancialAccess({
        identity: supportIdentity,
        platformUser: platformSupport,
        supportGrant: { ...validGrant, expiresAt: PAST_ISO },
        targetBusinessId: 'biz-artprint',
        nowMs: NOW_MS,
      })
    ).toThrow(/support authorization/);

    // Revoked grant denied
    expect(() =>
      evaluateSupportFinancialAccess({
        identity: supportIdentity,
        platformUser: platformSupport,
        supportGrant: { ...validGrant, status: 'revoked', revokedAt: NOW_ISO },
        targetBusinessId: 'biz-artprint',
        nowMs: NOW_MS,
      })
    ).toThrow(/support authorization/);

    // Wrong businessId denied
    expect(() =>
      evaluateSupportFinancialAccess({
        identity: supportIdentity,
        platformUser: platformSupport,
        supportGrant: validGrant,
        targetBusinessId: 'biz-other-tenant',
        nowMs: NOW_MS,
      })
    ).toThrow(/support authorization/);
  });

  it('maps legacy ArtPrint roles cleanly without granting platform roles', () => {
    expect(mapLegacyRoleToBusinessRole('super_admin')).toBe('business_owner');
    expect(mapLegacyRoleToBusinessRole('boss')).toBe('business_admin');
    expect(mapLegacyRoleToBusinessRole('employee')).toBe('business_employee');
    expect(mapLegacyRoleToBusinessRole('employee', true)).toBe('business_owner');
    expect(hasBusinessPermission('business_admin', 'finance:cancel_transaction')).toBe(false);
    expect(hasBusinessPermission('business_owner', 'finance:cancel_transaction')).toBe(true);
  });
});

describe('AnjurXKassa Phase 1 — Tenant Isolation, Suspension & Modules', () => {
  it('blocks cross-tenant businessId spoofing and unauthorized employee actions', () => {
    expect(() =>
      evaluateBusinessAccess({
        identity: ownerIdentity,
        membership: ownerMembership,
        business: activeBusiness,
        requestedBusinessId: 'biz-victim-tenant',
      })
    ).toThrow(/Cross-tenant access is forbidden/);

    expect(() =>
      evaluateBusinessAccess({
        identity: employeeIdentity,
        membership: employeeMembership,
        business: activeBusiness,
        requiredPermission: 'finance:cancel_transaction',
      })
    ).toThrow(/Missing required business permission/);
  });

  it('blocks suspended members, suspended businesses, and uncompleted forced password changes', () => {
    expect(() =>
      evaluateBusinessAccess({
        identity: ownerIdentity,
        membership: { ...ownerMembership, status: 'suspended' },
        business: activeBusiness,
      })
    ).toThrow(/suspended or blocked/);

    expect(() =>
      evaluateBusinessAccess({
        identity: ownerIdentity,
        membership: ownerMembership,
        business: { ...activeBusiness, status: 'suspended' },
      })
    ).toThrow(/not currently active/);

    expect(() =>
      evaluateBusinessAccess({
        identity: ownerIdentity,
        membership: { ...ownerMembership, mustChangePassword: true },
        business: activeBusiness,
        requiredPermission: 'finance:cancel_transaction',
      })
    ).toThrow(/Password change must be completed/);
  });

  it('enforces module enable/disable state while keeping core modules enabled', () => {
    const sanitized = sanitizeSelectedModules(['unknown_mod', 'income', 'income']);
    expect(sanitized).toEqual(['dashboard', 'income', 'settings']);

    const disabledCustomersBiz: SaasBusiness = {
      ...activeBusiness,
      selectedModules: sanitized,
    };

    expect(() =>
      evaluateBusinessAccess({
        identity: ownerIdentity,
        membership: ownerMembership,
        business: disabledCustomersBiz,
        requiredModule: 'customers',
      })
    ).toThrow(/disabled for this business/);

    const empDenied = canAccessModule({
      role: 'business_employee',
      memberActive: true,
      businessStatus: 'active',
      selectedModules: sanitized,
      moduleKey: 'income',
      canAddTransactions: false,
    });
    expect(empDenied).toEqual({ allowed: false, reason: 'transaction_flag_required' });

    expect(resolveRouteModule('/foydalanuvchilar')).toBe('users');
    expect(resolveRouteModule('/mijozlar/123')).toBe('customers');
    expect(resolveRouteModule('/')).toBe('dashboard');
    expect(employeeMembership.canAddTransactions).toBe(false);
  });
});

describe('AnjurXKassa Phase 1 — Subscription & Business Schema Validation', () => {
  it('enforces minimum 100,000 UZS integer monthly subscription price and rejects shadow keys', () => {
    expect(MIN_MONTHLY_SUBSCRIPTION_UZS).toBe(100_000);

    const validSub = SubscriptionSchema.safeParse({
      businessId: 'biz-artprint',
      planId: 'base-monthly',
      monthlyPriceUzs: 100_000,
      status: 'active',
      currentPeriodStart: '2026-12-01T00:00:00.000Z',
      currentPeriodEnd: '2027-01-01T00:00:00.000Z',
      createdAt: NOW_ISO,
      updatedAt: NOW_ISO,
    });
    expect(validSub.success).toBe(true);

    const belowMin = SubscriptionSchema.safeParse({
      businessId: 'biz-artprint',
      planId: 'base-monthly',
      monthlyPriceUzs: 99_999,
      status: 'active',
      currentPeriodStart: '2026-12-01T00:00:00.000Z',
      currentPeriodEnd: '2027-01-01T00:00:00.000Z',
      createdAt: NOW_ISO,
      updatedAt: NOW_ISO,
    });
    expect(belowMin.success).toBe(false);

    const fractional = SubscriptionSchema.safeParse({
      businessId: 'biz-artprint',
      planId: 'base-monthly',
      monthlyPriceUzs: 100_000.5,
      status: 'active',
      currentPeriodStart: '2026-12-01T00:00:00.000Z',
      currentPeriodEnd: '2027-01-01T00:00:00.000Z',
      createdAt: NOW_ISO,
      updatedAt: NOW_ISO,
    });
    expect(fractional.success).toBe(false);

    const shadowBusiness = SaasBusinessSchema.safeParse({
      ...activeBusiness,
      isPlatformAdmin: true,
    });
    expect(shadowBusiness.success).toBe(false);

    const validPayment = SubscriptionPaymentSchema.safeParse({
      id: 'pay-1',
      businessId: 'biz-artprint',
      subscriptionId: 'biz-artprint',
      amountUzs: 100_000,
      paymentMethod: 'manual_cash',
      recordedByUid: 'plat-admin-1',
      paidAt: NOW_ISO,
      createdAt: NOW_ISO,
    });
    expect(validPayment.success).toBe(true);
  });
});

describe('AnjurXKassa Phase 1 — Financial Integrity & Dry-Run Migration', () => {
  it('generates tenant-scoped idempotency keys and sequential tx numbers', () => {
    const key1 = buildIdempotencyKey({
      businessId: 'biz-artprint',
      actorUid: 'owner-1',
      clientRequestId: 'req-001',
    });
    const keyOtherTenant = buildIdempotencyKey({
      businessId: 'biz-other',
      actorUid: 'owner-1',
      clientRequestId: 'req-001',
    });
    expect(key1).not.toBe(keyOtherTenant);
    expect(isDuplicateIdempotencyKey(new Set([key1]), key1)).toBe(true);
    expect(isDuplicateIdempotencyKey(new Set([key1]), keyOtherTenant)).toBe(false);

    expect(formatSequentialTxNumber('ap', '261224', 1)).toBe('AP-261224-0001');
    expect(formatSequentialTxNumber('artprint', '261224', 42)).toBe('ARTPRI-261224-0042');
  });

  it('computes exact atomic balance deltas and enforces immutable cancelled/closed states', () => {
    expect(computeTransactionBalanceDelta(sampleTransactions[0])).toEqual({
      cashDelta: 300_000,
      bankDelta: 0,
    });
    expect(computeTransactionBalanceDelta(sampleTransactions[2])).toEqual({
      cashDelta: -200_000,
      bankDelta: 200_000,
    });
    expect(computeTransactionBalanceDelta(sampleTransactions[3])).toEqual({
      cashDelta: 0,
      bankDelta: 0,
    });

    expect(
      validateTransactionStatusTransition({
        currentStatus: 'cancelled',
        nextStatus: 'confirmed',
        actorRole: 'business_owner',
      }).allowed
    ).toBe(false);

    expect(
      validateTransactionStatusTransition({
        currentStatus: 'confirmed',
        nextStatus: 'cancelled',
        actorRole: 'business_admin',
      }).allowed
    ).toBe(false);

    expect(
      validateTransactionStatusTransition({
        currentStatus: 'confirmed',
        nextStatus: 'confirmed',
        actorRole: 'business_owner',
        isRegisterClosedForDate: true,
      }).allowed
    ).toBe(false);
  });

  it('creates valid immutable register closing snapshots excluding cancelled and transfers from profit', () => {
    const closing = computeRegisterClosingSnapshot({
      id: 'close-2026-12-24',
      businessId: 'biz-artprint',
      closingDate: '2026-12-24',
      openingCashBalance: 500_000,
      openingBankBalance: 1_000_000,
      transactions: sampleTransactions,
      countedCashBalance: 600_000,
      countedBankBalance: 1_090_000,
      closedByUid: 'owner-1',
      closedByName: 'Owner',
      createdAt: NOW_ISO,
    });

    expect(RegisterClosingSchema.safeParse(closing).success).toBe(true);
    // Cash: 500k + 300k income - 200k transfer out = 600k (cancelled 999k ignored)
    expect(closing.expectedCashBalance).toBe(600_000);
    // Bank: 1,000k - 100k expense + 200k transfer in = 1,100k
    expect(closing.expectedBankBalance).toBe(1_100_000);
    expect(closing.cashVariance).toBe(0);
    expect(closing.bankVariance).toBe(-10_000);
    expect(closing.transactionCount).toBe(3);
  });

  it('produces identical, reconciled dry-run migration reports across repeated runs', () => {
    const snapshot = {
      business: {
        id: 'biz-artprint',
        name: 'ARTPRINT',
        ownerId: 'owner-1',
        openingCashBalance: 500_000,
        openingBankBalance: 1_000_000,
        incomeCategories: ['Banner reklama'],
        expenseCategories: ['Siyoh'],
      },
      members: [
        {
          id: 'owner-1',
          uid: 'owner-1',
          username: 'admin',
          email: 'admin@artprint.local',
          displayName: 'Admin',
          role: 'super_admin' as const,
          canAddTransactions: true,
          maxExpenseAmount: 0,
          active: true,
        },
        {
          id: 'emp-1',
          uid: 'emp-1',
          username: 'cashier',
          email: 'cashier@artprint.local',
          displayName: 'Cashier',
          role: 'boss' as const,
          canAddTransactions: true,
          maxExpenseAmount: 200_000,
          active: true,
        },
      ],
      transactions: [...sampleTransactions, sampleTransactions[0]], // includes duplicate for idempotency test
      customers: [
        {
          id: 'cust-1',
          businessId: 'biz-artprint',
          name: 'Test Client',
          createdByUid: 'owner-1',
          createdAt: NOW_ISO,
        },
      ],
    };

    const run1 = runArtprintMigrationDryRun(snapshot, NOW_ISO);
    const run2 = runArtprintMigrationDryRun(snapshot, NOW_ISO);

    expect(run1.mode).toBe('dry_run_only');
    expect(run1.accountingReconciliation.reconciled).toBe(false);
    expect(run1.errors).toHaveLength(1);
    expect(run1.counts.skippedDuplicateTransactions).toBe(1);
    expect(run1.counts.mappedTransactions).toBe(4);
    expect(run1.roleMappings.map((r) => r.targetRole)).toEqual([
      'business_admin',
      'business_owner',
    ]);
    // Duplicate raw input vs deduplicated mapped output intentionally flags variance != 0
    expect(run1.idempotentChecksum).toBe(run2.idempotentChecksum);

    const cleanSnapshot = {
      ...snapshot,
      transactions: sampleTransactions,
    };
    const cleanRun = runArtprintMigrationDryRun(cleanSnapshot, NOW_ISO);
    expect(cleanRun.accountingReconciliation.reconciled).toBe(true);
    expect(cleanRun.accountingReconciliation.varianceUzs).toBe(0);
    expect(cleanRun.errors).toEqual([]);
  });
});
