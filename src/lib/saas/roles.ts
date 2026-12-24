import type { UserRole as LegacyUserRole } from '@/types';

/**
 * Target AnjurXKassa SaaS role taxonomy.
 * Platform roles are strictly separated from tenant business roles.
 */
export const PLATFORM_ROLES = ['platform_super_admin', 'platform_support'] as const;
export type PlatformRole = (typeof PLATFORM_ROLES)[number];

export const BUSINESS_ROLES = [
  'business_owner',
  'business_admin',
  'business_employee',
] as const;
export type BusinessRole = (typeof BUSINESS_ROLES)[number];

export const ACCOUNT_STATUSES = ['active', 'suspended', 'blocked'] as const;
export type AccountStatus = (typeof ACCOUNT_STATUSES)[number];

export const BUSINESS_STATUSES = ['active', 'suspended', 'blocked', 'pending_setup'] as const;
export type BusinessStatus = (typeof BUSINESS_STATUSES)[number];

export const PLATFORM_ROLE_LABELS: Record<PlatformRole, string> = {
  platform_super_admin: 'Platforma Super Admin',
  platform_support: 'Platforma Support',
};

export const BUSINESS_ROLE_LABELS: Record<BusinessRole, string> = {
  business_owner: 'Biznes egasi',
  business_admin: 'Biznes admin',
  business_employee: 'Xodim',
};

export type PlatformPermission =
  | 'platform:view_shell'
  | 'platform:view_businesses'
  | 'platform:manage_businesses'
  | 'platform:view_users'
  | 'platform:manage_users'
  | 'platform:view_subscriptions'
  | 'platform:manage_subscriptions'
  | 'platform:manage_settings'
  | 'platform:view_audit_logs'
  | 'platform:read_tenant_finance_with_grant';

export type BusinessPermission =
  | 'business:read'
  | 'business:manage_settings'
  | 'business:manage_modules'
  | 'business:manage_members'
  | 'business:manage_admins'
  | 'business:grant_support_access'
  | 'finance:view_all'
  | 'finance:add_income'
  | 'finance:add_expense'
  | 'finance:add_transfer'
  | 'finance:edit_confirmed_transaction'
  | 'finance:cancel_transaction'
  | 'finance:close_register'
  | 'customers:manage'
  | 'reports:review'
  | 'audit:view';

/**
 * Platform role permissions.
 *
 * CRITICAL SECURITY INVARIANT:
 * Neither platform_super_admin nor platform_support receives unrestricted
 * access to tenant financial records. Tenant finance reads require an explicit,
 * time-limited, non-revoked, audited SupportAccessGrant issued by the business owner.
 */
export const PLATFORM_ROLE_PERMISSIONS: Readonly<
  Record<PlatformRole, Readonly<Record<PlatformPermission, boolean>>>
> = {
  platform_super_admin: {
    'platform:view_shell': true,
    'platform:view_businesses': true,
    'platform:manage_businesses': true,
    'platform:view_users': true,
    'platform:manage_users': true,
    'platform:view_subscriptions': true,
    'platform:manage_subscriptions': true,
    'platform:manage_settings': true,
    'platform:view_audit_logs': true,
    'platform:read_tenant_finance_with_grant': false,
  },
  platform_support: {
    'platform:view_shell': true,
    'platform:view_businesses': true,
    'platform:manage_businesses': false,
    'platform:view_users': true,
    'platform:manage_users': false,
    'platform:view_subscriptions': true,
    'platform:manage_subscriptions': false,
    'platform:manage_settings': false,
    'platform:view_audit_logs': false,
    'platform:read_tenant_finance_with_grant': true,
  },
};

export function hasPlatformPermission(
  role: PlatformRole,
  permission: PlatformPermission
): boolean {
  return Boolean(PLATFORM_ROLE_PERMISSIONS[role]?.[permission]);
}

export function getBusinessRolePermissions(
  role: BusinessRole,
  canAddTransactionsFlag = false
): Record<BusinessPermission, boolean> {
  const isOwner = role === 'business_owner';
  const isAdmin = role === 'business_admin';
  const isOwnerOrAdmin = isOwner || isAdmin;

  return {
    'business:read': true,
    'business:manage_settings': isOwner,
    'business:manage_modules': isOwner,
    'business:manage_members': isOwnerOrAdmin,
    'business:manage_admins': isOwner,
    'business:grant_support_access': isOwner,
    'finance:view_all': isOwnerOrAdmin,
    'finance:add_income': isOwnerOrAdmin || Boolean(canAddTransactionsFlag),
    'finance:add_expense': isOwnerOrAdmin || Boolean(canAddTransactionsFlag),
    'finance:add_transfer': isOwnerOrAdmin,
    'finance:edit_confirmed_transaction': isOwnerOrAdmin,
    'finance:cancel_transaction': isOwner,
    'finance:close_register': isOwnerOrAdmin,
    'customers:manage': isOwnerOrAdmin,
    'reports:review': isOwnerOrAdmin,
    'audit:view': isOwner,
  };
}

export function hasBusinessPermission(
  role: BusinessRole,
  permission: BusinessPermission,
  canAddTransactionsFlag = false
): boolean {
  return Boolean(getBusinessRolePermissions(role, canAddTransactionsFlag)[permission]);
}

/**
 * Deterministic mapping from legacy ArtPrint POS roles to AnjurXKassa business roles.
 * Never grants platform roles automatically.
 */
export function mapLegacyRoleToBusinessRole(
  rawRole: unknown,
  isBusinessOwner = false
): BusinessRole {
  if (isBusinessOwner) return 'business_owner';
  if (rawRole === 'super_admin' || rawRole === 'admin' || rawRole === 'business_owner') {
    return 'business_owner';
  }
  if (rawRole === 'boss' || rawRole === 'cashier' || rawRole === 'business_admin') {
    return 'business_admin';
  }
  return 'business_employee';
}

export function mapBusinessRoleToLegacyRole(role: BusinessRole): LegacyUserRole {
  if (role === 'business_owner') return 'super_admin';
  if (role === 'business_admin') return 'boss';
  return 'employee';
}

export function isPlatformRole(value: unknown): value is PlatformRole {
  return typeof value === 'string' && (PLATFORM_ROLES as readonly string[]).includes(value);
}

export function isBusinessRole(value: unknown): value is BusinessRole {
  return typeof value === 'string' && (BUSINESS_ROLES as readonly string[]).includes(value);
}

export function isAccountActive(status: AccountStatus): boolean {
  return status === 'active';
}

export function isBusinessOperational(status: BusinessStatus): boolean {
  return status === 'active';
}
