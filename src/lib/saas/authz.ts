import {
  hasBusinessPermission,
  hasPlatformPermission,
  isAccountActive,
  isBusinessOperational,
  type BusinessPermission,
  type PlatformPermission,
} from '@/lib/saas/roles';
import { canAccessModule, type SaasModuleKey } from '@/lib/saas/modules';
import {
  isSupportAccessGrantActive,
  type BusinessMembership,
  type PlatformUser,
  type SaasBusiness,
  type SupportAccessGrant,
} from '@/lib/saas/schemas';

export type AuthErrorCode =
  | 'UNAUTHENTICATED'
  | 'INVALID_TOKEN'
  | 'TOKEN_REVOKED'
  | 'IAM_UNAVAILABLE_ON_STARTER_TIER'
  | 'PLATFORM_ROLE_REQUIRED'
  | 'PLATFORM_ACCOUNT_NOT_ACTIVE'
  | 'PLATFORM_PERMISSION_DENIED'
  | 'SUPPORT_GRANT_REQUIRED'
  | 'BUSINESS_MEMBERSHIP_REQUIRED'
  | 'CROSS_TENANT_ACCESS_DENIED'
  | 'ACCOUNT_NOT_ACTIVE'
  | 'BUSINESS_NOT_ACTIVE'
  | 'PASSWORD_CHANGE_REQUIRED'
  | 'MODULE_DISABLED'
  | 'PERMISSION_DENIED';

export class AuthorizationError extends Error {
  public readonly status: 401 | 403 | 503;
  public readonly code: AuthErrorCode;

  constructor(status: 401 | 403 | 503, code: AuthErrorCode, message: string) {
    super(message);
    this.name = 'AuthorizationError';
    this.status = status;
    this.code = code;
  }
}

export interface VerifiedIdentity {
  uid: string;
  email?: string;
  emailVerified: boolean;
  authTime?: number;
}

export interface AuthorizedPlatformContext {
  uid: string;
  role: PlatformUser['role'];
  email: string;
  displayName: string;
}

export interface AuthorizedBusinessContext {
  uid: string;
  /** Always derived from verified membership, never from client input alone. */
  authorizedBusinessId: string;
  role: BusinessMembership['role'];
  membershipId: string;
  canAddTransactions: boolean;
  maxExpenseAmount: number;
}

export interface AuthorizedSupportFinanceContext {
  supportUid: string;
  businessId: string;
  grantId: string;
  expiresAt: string;
  auditRequired: true;
}

/**
 * Pure platform authorization evaluator.
 * Rejects unauthenticated callers, inactive accounts, missing platformUsers
 * records, and insufficient permissions. Never trusts client-supplied roles.
 */
export function evaluatePlatformAccess(params: {
  identity: VerifiedIdentity | null;
  platformUser: PlatformUser | null;
  requiredPermission: PlatformPermission;
}): AuthorizedPlatformContext {
  const { identity, platformUser, requiredPermission } = params;

  if (!identity) {
    throw new AuthorizationError(401, 'UNAUTHENTICATED', 'Authentication is required.');
  }
  if (!platformUser || platformUser.uid !== identity.uid) {
    throw new AuthorizationError(
      403,
      'PLATFORM_ROLE_REQUIRED',
      'Platform administrator access is required.'
    );
  }
  if (!isAccountActive(platformUser.status)) {
    throw new AuthorizationError(
      403,
      'PLATFORM_ACCOUNT_NOT_ACTIVE',
      'Platform account is suspended or blocked.'
    );
  }
  if (!hasPlatformPermission(platformUser.role, requiredPermission)) {
    throw new AuthorizationError(
      403,
      'PLATFORM_PERMISSION_DENIED',
      `Missing required platform permission: ${requiredPermission}`
    );
  }

  return {
    uid: platformUser.uid,
    role: platformUser.role,
    email: platformUser.email,
    displayName: platformUser.displayName,
  };
}

/**
 * Evaluates whether a platform_support user may inspect a tenant's financial
 * records. Requires an active, unexpired, matching-business SupportAccessGrant.
 * Always marks the returned context with auditRequired: true.
 */
export function evaluateSupportFinancialAccess(params: {
  identity: VerifiedIdentity | null;
  platformUser: PlatformUser | null;
  supportGrant: SupportAccessGrant | null;
  targetBusinessId: string;
  nowMs?: number;
}): AuthorizedSupportFinanceContext {
  const { identity, platformUser, supportGrant, targetBusinessId, nowMs = Date.now() } = params;

  const platformCtx = evaluatePlatformAccess({
    identity,
    platformUser,
    requiredPermission: 'platform:read_tenant_finance_with_grant',
  });

  if (!isSupportAccessGrantActive(supportGrant, targetBusinessId, platformCtx.uid, nowMs)) {
    throw new AuthorizationError(
      403,
      'SUPPORT_GRANT_REQUIRED',
      'Explicit, unexpired, audited support authorization is required to read tenant financial data.'
    );
  }

  return {
    supportUid: platformCtx.uid,
    businessId: targetBusinessId,
    grantId: supportGrant!.id,
    expiresAt: supportGrant!.expiresAt,
    auditRequired: true,
  };
}

/**
 * Pure tenant business authorization evaluator.
 * Always derives the authorized businessId from the verified membership record
 * and rejects cross-tenant requests, inactive accounts/businesses, disabled
 * modules, and uncompleted forced password changes for privileged operations.
 */
export function evaluateBusinessAccess(params: {
  identity: VerifiedIdentity | null;
  membership: BusinessMembership | null;
  business: SaasBusiness | null;
  requestedBusinessId?: string;
  requiredPermission?: BusinessPermission;
  requiredModule?: SaasModuleKey;
  allowDuringPasswordReset?: boolean;
}): AuthorizedBusinessContext {
  const {
    identity,
    membership,
    business,
    requestedBusinessId,
    requiredPermission,
    requiredModule,
    allowDuringPasswordReset = false,
  } = params;

  if (!identity) {
    throw new AuthorizationError(401, 'UNAUTHENTICATED', 'Authentication is required.');
  }
  if (!membership || membership.uid !== identity.uid) {
    throw new AuthorizationError(
      403,
      'BUSINESS_MEMBERSHIP_REQUIRED',
      'Verified business membership is required.'
    );
  }
  if (!isAccountActive(membership.status)) {
    throw new AuthorizationError(
      403,
      'ACCOUNT_NOT_ACTIVE',
      'Business member account is suspended or blocked.'
    );
  }
  if (requestedBusinessId && requestedBusinessId !== membership.businessId) {
    throw new AuthorizationError(
      403,
      'CROSS_TENANT_ACCESS_DENIED',
      'Cross-tenant access is forbidden.'
    );
  }
  if (!business || business.id !== membership.businessId) {
    throw new AuthorizationError(
      403,
      'BUSINESS_MEMBERSHIP_REQUIRED',
      'Authorized business workspace could not be verified.'
    );
  }
  if (!isBusinessOperational(business.status)) {
    throw new AuthorizationError(
      403,
      'BUSINESS_NOT_ACTIVE',
      'Business workspace is not currently active.'
    );
  }
  if (membership.mustChangePassword && !allowDuringPasswordReset) {
    throw new AuthorizationError(
      403,
      'PASSWORD_CHANGE_REQUIRED',
      'Password change must be completed before accessing protected operations.'
    );
  }
  if (requiredModule) {
    const moduleCheck = canAccessModule({
      role: membership.role,
      memberActive: isAccountActive(membership.status),
      businessStatus: business.status,
      selectedModules: business.selectedModules,
      moduleKey: requiredModule,
      canAddTransactions: membership.canAddTransactions,
    });
    if (!moduleCheck.allowed) {
      if (moduleCheck.reason === 'module_disabled') {
        throw new AuthorizationError(
          403,
          'MODULE_DISABLED',
          `Module "${requiredModule}" is disabled for this business.`
        );
      }
      throw new AuthorizationError(
        403,
        'PERMISSION_DENIED',
        `Access denied for module "${requiredModule}".`
      );
    }
  }
  if (
    requiredPermission &&
    !hasBusinessPermission(membership.role, requiredPermission, membership.canAddTransactions)
  ) {
    throw new AuthorizationError(
      403,
      'PERMISSION_DENIED',
      `Missing required business permission: ${requiredPermission}`
    );
  }

  return {
    uid: membership.uid,
    authorizedBusinessId: membership.businessId,
    role: membership.role,
    membershipId: membership.id,
    canAddTransactions: membership.canAddTransactions,
    maxExpenseAmount: membership.maxExpenseAmount,
  };
}
