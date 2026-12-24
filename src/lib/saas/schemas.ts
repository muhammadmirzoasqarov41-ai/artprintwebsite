import { z } from 'zod';
import {
  ACCOUNT_STATUSES,
  BUSINESS_ROLES,
  BUSINESS_STATUSES,
  PLATFORM_ROLES,
} from '@/lib/saas/roles';
import { SAAS_MODULE_KEYS, sanitizeSelectedModules } from '@/lib/saas/modules';

/**
 * Approved minimum monthly SaaS subscription price in integer UZS.
 * Do NOT invent additional pricing tiers, trial durations, grace periods, or discounts.
 */
export const MIN_MONTHLY_SUBSCRIPTION_UZS = 100_000;

export const SUBSCRIPTION_STATUSES = [
  'pending_activation',
  'active',
  'past_due',
  'suspended',
  'cancelled',
] as const;
export type SubscriptionStatus = (typeof SUBSCRIPTION_STATUSES)[number];

export const MANUAL_PAYMENT_METHODS = [
  'manual_cash',
  'manual_bank',
  'manual_card',
] as const;
export type ManualPaymentMethod = (typeof MANUAL_PAYMENT_METHODS)[number];

export const DOCUMENT_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;
export const SLUG_RE = /^[a-z0-9](?:[a-z0-9-]{1,62}[a-z0-9])?$/;
export const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2}))?$/;

export const DocumentIdSchema = z.string().regex(DOCUMENT_ID_RE, 'Invalid document ID');
export const SlugSchema = z.string().regex(SLUG_RE, 'Invalid slug');
export const IsoDateTimeSchema = z.string().regex(ISO_DATE_RE, 'Invalid ISO date/time string');
export const NonNegativeIntUzsSchema = z.number().int().finite().min(0);
export const PositiveIntUzsSchema = z.number().int().finite().min(1);
export const ModuleKeySchema = z.enum(SAAS_MODULE_KEYS);

export const SaasBusinessSchema = z
  .object({
    id: DocumentIdSchema,
    name: z.string().trim().min(1).max(120),
    slug: SlugSchema,
    status: z.enum(BUSINESS_STATUSES),
    ownerId: DocumentIdSchema,
    selectedModules: z
      .array(ModuleKeySchema)
      .min(1)
      .max(SAAS_MODULE_KEYS.length)
      .transform((mods) => sanitizeSelectedModules(mods)),
    phone: z.string().max(40).optional(),
    address: z.string().max(240).optional(),
    openingCashBalance: NonNegativeIntUzsSchema.optional(),
    openingBankBalance: NonNegativeIntUzsSchema.optional(),
    createdAt: IsoDateTimeSchema,
    updatedAt: IsoDateTimeSchema,
  })
  .strict();
export type SaasBusiness = z.infer<typeof SaasBusinessSchema>;

export const BusinessMembershipSchema = z
  .object({
    id: DocumentIdSchema,
    businessId: DocumentIdSchema,
    uid: DocumentIdSchema,
    role: z.enum(BUSINESS_ROLES),
    status: z.enum(ACCOUNT_STATUSES),
    canAddTransactions: z.boolean(),
    maxExpenseAmount: NonNegativeIntUzsSchema,
    username: z.string().min(3).max(32).optional(),
    displayName: z.string().trim().min(1).max(100),
    email: z.string().max(160).optional(),
    phone: z.string().max(40).optional(),
    mustChangePassword: z.boolean(),
    createdAt: IsoDateTimeSchema,
    updatedAt: IsoDateTimeSchema,
    lastLoginAt: IsoDateTimeSchema.optional(),
  })
  .strict();
export type BusinessMembership = z.infer<typeof BusinessMembershipSchema>;

export const PlatformUserSchema = z
  .object({
    uid: DocumentIdSchema,
    role: z.enum(PLATFORM_ROLES),
    status: z.enum(ACCOUNT_STATUSES),
    email: z.string().max(160),
    displayName: z.string().trim().min(1).max(100),
    mfaEnabled: z.boolean().optional(),
    createdAt: IsoDateTimeSchema,
    updatedAt: IsoDateTimeSchema,
  })
  .strict();
export type PlatformUser = z.infer<typeof PlatformUserSchema>;

export const BusinessModuleConfigSchema = z
  .object({
    businessId: DocumentIdSchema,
    moduleKey: ModuleKeySchema,
    enabled: z.boolean(),
    updatedAt: IsoDateTimeSchema,
    updatedByUid: DocumentIdSchema,
  })
  .strict();
export type BusinessModuleConfig = z.infer<typeof BusinessModuleConfigSchema>;

export const SubscriptionSchema = z
  .object({
    businessId: DocumentIdSchema,
    planId: DocumentIdSchema,
    monthlyPriceUzs: z
      .number()
      .int('Monthly price must be an integer UZS amount')
      .finite()
      .min(
        MIN_MONTHLY_SUBSCRIPTION_UZS,
        `Minimum monthly subscription price is ${MIN_MONTHLY_SUBSCRIPTION_UZS} UZS`
      ),
    status: z.enum(SUBSCRIPTION_STATUSES),
    currentPeriodStart: IsoDateTimeSchema,
    currentPeriodEnd: IsoDateTimeSchema,
    createdAt: IsoDateTimeSchema,
    updatedAt: IsoDateTimeSchema,
  })
  .strict()
  .refine(
    (sub) => new Date(sub.currentPeriodEnd).getTime() > new Date(sub.currentPeriodStart).getTime(),
    {
      message: 'currentPeriodEnd must be after currentPeriodStart',
      path: ['currentPeriodEnd'],
    }
  );
export type Subscription = z.infer<typeof SubscriptionSchema>;

export const SubscriptionPaymentSchema = z
  .object({
    id: DocumentIdSchema,
    businessId: DocumentIdSchema,
    subscriptionId: DocumentIdSchema,
    amountUzs: PositiveIntUzsSchema,
    paymentMethod: z.enum(MANUAL_PAYMENT_METHODS),
    reference: z.string().max(120).optional(),
    notes: z.string().max(500).optional(),
    recordedByUid: DocumentIdSchema,
    paidAt: IsoDateTimeSchema,
    createdAt: IsoDateTimeSchema,
  })
  .strict();
export type SubscriptionPayment = z.infer<typeof SubscriptionPaymentSchema>;

export const SupportAccessGrantSchema = z
  .object({
    id: DocumentIdSchema,
    businessId: DocumentIdSchema,
    supportUid: DocumentIdSchema,
    grantedByOwnerUid: DocumentIdSchema,
    reason: z.string().trim().min(5).max(500),
    status: z.enum(['active', 'revoked']),
    expiresAt: IsoDateTimeSchema,
    createdAt: IsoDateTimeSchema,
    revokedAt: IsoDateTimeSchema.optional(),
  })
  .strict();
export type SupportAccessGrant = z.infer<typeof SupportAccessGrantSchema>;

export const PlatformAuditLogSchema = z
  .object({
    id: DocumentIdSchema,
    actorUid: DocumentIdSchema,
    actorRole: z.enum(PLATFORM_ROLES),
    action: z.string().trim().min(1).max(80),
    targetType: z.string().trim().min(1).max(60),
    targetId: DocumentIdSchema,
    businessId: DocumentIdSchema.optional(),
    metadata: z
      .record(z.string().max(64), z.union([z.string().max(240), z.number().finite(), z.boolean(), z.null()]))
      .optional(),
    createdAt: IsoDateTimeSchema,
  })
  .strict();
export type PlatformAuditLog = z.infer<typeof PlatformAuditLogSchema>;

export const RegisterClosingSchema = z
  .object({
    id: DocumentIdSchema,
    businessId: DocumentIdSchema,
    closingDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    openingCashBalance: NonNegativeIntUzsSchema,
    openingBankBalance: NonNegativeIntUzsSchema,
    expectedCashBalance: z.number().int().finite(),
    expectedBankBalance: z.number().int().finite(),
    countedCashBalance: NonNegativeIntUzsSchema,
    countedBankBalance: NonNegativeIntUzsSchema,
    cashVariance: z.number().int().finite(),
    bankVariance: z.number().int().finite(),
    transactionCount: z.number().int().finite().min(0),
    closedByUid: DocumentIdSchema,
    closedByName: z.string().trim().min(1).max(120),
    notes: z.string().max(600).optional(),
    status: z.literal('closed'),
    createdAt: IsoDateTimeSchema,
  })
  .strict();
export type RegisterClosing = z.infer<typeof RegisterClosingSchema>;

export const TransactionCounterSchema = z
  .object({
    businessId: DocumentIdSchema,
    dateKey: z.string().regex(/^\d{6}$/), // YYMMDD
    lastSequence: z.number().int().finite().min(0),
    updatedAt: IsoDateTimeSchema,
  })
  .strict();
export type TransactionCounter = z.infer<typeof TransactionCounterSchema>;

export const IdempotencyRecordSchema = z
  .object({
    key: DocumentIdSchema,
    businessId: DocumentIdSchema,
    transactionId: DocumentIdSchema,
    actorUid: DocumentIdSchema,
    createdAt: IsoDateTimeSchema,
  })
  .strict();
export type IdempotencyRecord = z.infer<typeof IdempotencyRecordSchema>;

export function isSupportAccessGrantActive(
  grant: SupportAccessGrant | null | undefined,
  businessId: string,
  supportUid: string,
  nowMs: number = Date.now()
): boolean {
  if (!grant) return false;
  if (grant.status !== 'active') return false;
  if (grant.businessId !== businessId) return false;
  if (grant.supportUid !== supportUid) return false;
  const expiresMs = new Date(grant.expiresAt).getTime();
  return Number.isFinite(expiresMs) && expiresMs > nowMs;
}
