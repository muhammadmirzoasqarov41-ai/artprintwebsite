import type { BusinessRole, BusinessStatus } from '@/lib/saas/roles';

export const SAAS_MODULE_KEYS = [
  'dashboard',
  'income',
  'expenses',
  'transactions',
  'customers',
  'reports',
  'employee_reports',
  'users',
  'settings',
  'audit',
] as const;

export type SaasModuleKey = (typeof SAAS_MODULE_KEYS)[number];

export interface SaasModuleDefinition {
  key: SaasModuleKey;
  labelUz: string;
  descriptionUz: string;
  /** Core modules cannot be disabled so a business owner cannot lock themselves out. */
  core: boolean;
  defaultEnabled: boolean;
  allowedRoles: readonly BusinessRole[];
  /** Existing ArtPrint route prefixes guarded by this module. */
  routePrefixes: readonly string[];
  /** Optional extra flag required for business_employee role. */
  requiresCanAddTransactionsForEmployee?: boolean;
}

export const SAAS_MODULE_REGISTRY: Readonly<Record<SaasModuleKey, SaasModuleDefinition>> = {
  dashboard: {
    key: 'dashboard',
    labelUz: 'Boshqaruv paneli',
    descriptionUz: 'Asosiy kassa, balans va qisqa moliyaviy ko‘rsatkichlar.',
    core: true,
    defaultEnabled: true,
    allowedRoles: ['business_owner', 'business_admin', 'business_employee'],
    routePrefixes: ['/'],
  },
  income: {
    key: 'income',
    labelUz: 'Kirim',
    descriptionUz: 'Naqd, karta va bank orqali kirim tranzaksiyalarini kiritish.',
    core: false,
    defaultEnabled: true,
    allowedRoles: ['business_owner', 'business_admin', 'business_employee'],
    routePrefixes: ['/kirim'],
    requiresCanAddTransactionsForEmployee: true,
  },
  expenses: {
    key: 'expenses',
    labelUz: 'Chiqim',
    descriptionUz: 'Biznes xarajatlarini kiritish va limit nazorati.',
    core: false,
    defaultEnabled: true,
    allowedRoles: ['business_owner', 'business_admin', 'business_employee'],
    routePrefixes: ['/chiqim'],
    requiresCanAddTransactionsForEmployee: true,
  },
  transactions: {
    key: 'transactions',
    labelUz: 'Tranzaksiyalar',
    descriptionUz: 'Barcha kirim, chiqim va o‘tkazmalar tarixi hamda cheklar.',
    core: false,
    defaultEnabled: true,
    allowedRoles: ['business_owner', 'business_admin', 'business_employee'],
    routePrefixes: ['/tranzaksiyalar'],
  },
  customers: {
    key: 'customers',
    labelUz: 'Mijozlar',
    descriptionUz: 'Mijozlar bazasi va aloqa ma‘lumotlari.',
    core: false,
    defaultEnabled: true,
    allowedRoles: ['business_owner', 'business_admin'],
    routePrefixes: ['/mijozlar'],
  },
  reports: {
    key: 'reports',
    labelUz: 'Moliyaviy hisobotlar',
    descriptionUz: 'Davriy foyda/zarar tahlili, Excel va CSV eksport.',
    core: false,
    defaultEnabled: true,
    allowedRoles: ['business_owner', 'business_admin'],
    routePrefixes: ['/hisobotlar'],
  },
  employee_reports: {
    key: 'employee_reports',
    labelUz: 'Xodimlar hisobotlari',
    descriptionUz: 'Kunlik ish hisobotlari va rahbar tasdig‘i.',
    core: false,
    defaultEnabled: true,
    allowedRoles: ['business_owner', 'business_admin', 'business_employee'],
    routePrefixes: ['/ishchilar-hisobotlari'],
  },
  users: {
    key: 'users',
    labelUz: 'Foydalanuvchilar',
    descriptionUz: 'Xodimlar, rollar va ruxsatlarni boshqarish.',
    core: false,
    defaultEnabled: true,
    allowedRoles: ['business_owner', 'business_admin'],
    routePrefixes: ['/foydalanuvchilar'],
  },
  settings: {
    key: 'settings',
    labelUz: 'Sozlamalar',
    descriptionUz: 'Korxona profili, boshlang‘ich balans, toifalar va modullar.',
    core: true,
    defaultEnabled: true,
    allowedRoles: ['business_owner', 'business_admin', 'business_employee'],
    routePrefixes: ['/sozlamalar'],
  },
  audit: {
    key: 'audit',
    labelUz: 'Audit jurnali',
    descriptionUz: 'Tizimdagi moliyaviy va xavfsizlik amallari tarixi.',
    core: false,
    defaultEnabled: true,
    allowedRoles: ['business_owner'],
    routePrefixes: ['/audit'],
  },
};

export const CORE_MODULE_KEYS: readonly SaasModuleKey[] = SAAS_MODULE_KEYS.filter(
  (key) => SAAS_MODULE_REGISTRY[key].core
);

export function isKnownModuleKey(value: unknown): value is SaasModuleKey {
  return typeof value === 'string' && (SAAS_MODULE_KEYS as readonly string[]).includes(value);
}

/**
 * Normalizes a business's selected module list:
 *  - deduplicates
 *  - drops unknown keys
 *  - ensures core modules (dashboard, settings) remain enabled
 *
 * Disabling an optional module NEVER deletes existing business data.
 */
export function sanitizeSelectedModules(modules: readonly string[]): SaasModuleKey[] {
  const unique = new Set<SaasModuleKey>(CORE_MODULE_KEYS);
  for (const key of modules) {
    if (isKnownModuleKey(key)) {
      unique.add(key);
    }
  }
  return SAAS_MODULE_KEYS.filter((key) => unique.has(key));
}

export function isModuleEnabled(
  selectedModules: readonly string[],
  moduleKey: SaasModuleKey
): boolean {
  if (SAAS_MODULE_REGISTRY[moduleKey].core) return true;
  return selectedModules.includes(moduleKey);
}

export interface ModuleAccessCheckInput {
  role: BusinessRole;
  memberActive: boolean;
  businessStatus: BusinessStatus;
  selectedModules: readonly string[];
  moduleKey: SaasModuleKey;
  canAddTransactions?: boolean;
}

export type ModuleAccessResult =
  | { allowed: true }
  | {
      allowed: false;
      reason:
        | 'business_not_active'
        | 'member_not_active'
        | 'module_disabled'
        | 'role_not_permitted'
        | 'transaction_flag_required';
    };

export function canAccessModule(input: ModuleAccessCheckInput): ModuleAccessResult {
  if (input.businessStatus !== 'active') {
    return { allowed: false, reason: 'business_not_active' };
  }
  if (!input.memberActive) {
    return { allowed: false, reason: 'member_not_active' };
  }
  if (!isModuleEnabled(input.selectedModules, input.moduleKey)) {
    return { allowed: false, reason: 'module_disabled' };
  }
  const def = SAAS_MODULE_REGISTRY[input.moduleKey];
  if (!def.allowedRoles.includes(input.role)) {
    return { allowed: false, reason: 'role_not_permitted' };
  }
  if (
    input.role === 'business_employee' &&
    def.requiresCanAddTransactionsForEmployee &&
    !input.canAddTransactions
  ) {
    return { allowed: false, reason: 'transaction_flag_required' };
  }
  return { allowed: true };
}

export function resolveRouteModule(pathname: string): SaasModuleKey | null {
  const clean = pathname.split('?')[0] || '/';
  if (clean === '/') return 'dashboard';
  for (const key of SAAS_MODULE_KEYS) {
    if (key === 'dashboard') continue;
    const def = SAAS_MODULE_REGISTRY[key];
    if (def.routePrefixes.some((prefix) => clean === prefix || clean.startsWith(`${prefix}/`))) {
      return key;
    }
  }
  return null;
}

export function getDefaultEnabledModules(): SaasModuleKey[] {
  return SAAS_MODULE_KEYS.filter((key) => SAAS_MODULE_REGISTRY[key].defaultEnabled);
}
