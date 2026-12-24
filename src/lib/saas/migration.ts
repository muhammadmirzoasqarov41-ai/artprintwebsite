import { computeAccountingSummary } from '@/lib/accounting';
import { toIntUzs } from '@/lib/currencyUtils';
import { getDefaultEnabledModules } from '@/lib/saas/modules';
import { mapLegacyRoleToBusinessRole, type BusinessRole } from '@/lib/saas/roles';
import type { BusinessMembership, SaasBusiness } from '@/lib/saas/schemas';
import type { Business, BusinessMember, Customer, PosTransaction } from '@/types';

/**
 * Input snapshot matching a read-only export of the legacy ArtPrint Firestore tenant.
 * This utility NEVER connects to or writes to production Firebase.
 */
export interface LegacyArtprintSnapshot {
  business: Business;
  members: BusinessMember[];
  transactions: PosTransaction[];
  customers: Customer[];
}

export interface MigrationRoleMappingEntry {
  uid: string;
  username?: string;
  legacyRole: BusinessMember['role'];
  targetRole: BusinessRole;
  active: boolean;
}

export interface MigrationDryRunReport {
  mode: 'dry_run_only';
  executedAt: string;
  businessId: string;
  idempotentChecksum: string;
  counts: {
    legacyMembers: number;
    mappedMemberships: number;
    legacyTransactions: number;
    mappedTransactions: number;
    skippedDuplicateTransactions: number;
    legacyCustomers: number;
    mappedCustomers: number;
  };
  roleMappings: MigrationRoleMappingEntry[];
  accountingReconciliation: {
    legacyTotalIncome: number;
    mappedTotalIncome: number;
    legacyTotalExpense: number;
    mappedTotalExpense: number;
    legacyNetProfit: number;
    mappedNetProfit: number;
    legacyCashBalance: number;
    mappedCashBalance: number;
    legacyBankBalance: number;
    mappedBankBalance: number;
    varianceUzs: number;
    reconciled: boolean;
  };
  mappedBusiness: SaasBusiness;
  mappedMemberships: BusinessMembership[];
  warnings: string[];
  errors: string[];
  backupAndRollbackChecklist: string[];
}

function stableHash(input: string): string {
  // Deterministic FNV-1a 32-bit hex digest for dry-run idempotency verification
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

function normalizeSlug(name: string): string {
  const cleaned = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 62);
  return cleaned.length >= 3 ? cleaned : 'artprint';
}

/**
 * Pure, side-effect-free dry-run migration planner for ArtPrint (Tenant #1 in AnjurXKassa).
 * Calling it repeatedly on the same snapshot yields identical mapped outputs and checksums.
 */
export function runArtprintMigrationDryRun(
  snapshot: LegacyArtprintSnapshot,
  executedAt: string = '2026-12-24T00:00:00.000Z'
): MigrationDryRunReport {
  const warnings: string[] = [];
  const errors: string[] = [];

  const businessId = snapshot.business.id;
  if (!businessId) {
    errors.push('Legacy business document is missing an ID.');
  }

  const openingCash = Math.max(0, toIntUzs(snapshot.business.openingCashBalance));
  const openingBank = Math.max(0, toIntUzs(snapshot.business.openingBankBalance));

  const mappedBusiness: SaasBusiness = {
    id: businessId,
    name: snapshot.business.name.trim() || 'ARTPRINT',
    slug: normalizeSlug(snapshot.business.name || 'artprint'),
    status: 'active',
    ownerId: snapshot.business.ownerId,
    selectedModules: getDefaultEnabledModules(),
    phone: snapshot.business.phone || '',
    address: snapshot.business.address || '',
    openingCashBalance: openingCash,
    openingBankBalance: openingBank,
    createdAt: snapshot.business.createdAt || executedAt,
    updatedAt: snapshot.business.updatedAt || executedAt,
  };

  // Deduplicate members deterministically by UID
  const seenMemberUids = new Set<string>();
  const mappedMemberships: BusinessMembership[] = [];
  const roleMappings: MigrationRoleMappingEntry[] = [];

  const sortedMembers = [...snapshot.members].sort((a, b) => a.uid.localeCompare(b.uid));
  for (const member of sortedMembers) {
    if (seenMemberUids.has(member.uid)) {
      warnings.push(`Duplicate member UID skipped: ${member.uid}`);
      continue;
    }
    seenMemberUids.add(member.uid);

    const isOwner = member.uid === snapshot.business.ownerId;
    const targetRole = mapLegacyRoleToBusinessRole(member.role, isOwner);

    mappedMemberships.push({
      id: `${businessId}_${member.uid}`,
      businessId,
      uid: member.uid,
      role: targetRole,
      status: member.active ? 'active' : 'suspended',
      canAddTransactions: targetRole === 'business_employee' ? Boolean(member.canAddTransactions) : true,
      maxExpenseAmount: Math.max(0, toIntUzs(member.maxExpenseAmount)),
      username: member.username,
      displayName: member.displayName.trim() || member.username || member.uid,
      email: member.email,
      phone: member.phone,
      mustChangePassword: Boolean(member.mustChangePassword),
      createdAt: member.createdAt || executedAt,
      updatedAt: member.lastLoginAt || member.createdAt || executedAt,
      lastLoginAt: member.lastLoginAt,
    });

    roleMappings.push({
      uid: member.uid,
      username: member.username,
      legacyRole: member.role,
      targetRole,
      active: member.active,
    });
  }

  // Deduplicate transactions by id (idempotent) and verify integer UZS amounts
  const seenTxIds = new Set<string>();
  const mappedTransactions: PosTransaction[] = [];
  let skippedDuplicateTransactions = 0;

  const sortedTransactions = [...snapshot.transactions].sort((a, b) => a.id.localeCompare(b.id));
  for (const tx of sortedTransactions) {
    if (seenTxIds.has(tx.id)) {
      skippedDuplicateTransactions += 1;
      warnings.push(`Duplicate transaction ID skipped: ${tx.id}`);
      continue;
    }
    seenTxIds.add(tx.id);

    const rawAmount = Number(tx.amount);
    const intAmount = toIntUzs(rawAmount);
    if (!Number.isInteger(rawAmount)) {
      warnings.push(`Transaction ${tx.id} had non-integer amount (${rawAmount}), rounded to ${intAmount} UZS.`);
    }
    if (tx.businessId && tx.businessId !== businessId) {
      errors.push(`Cross-tenant transaction detected: ${tx.id} belongs to ${tx.businessId}, expected ${businessId}.`);
    }

    mappedTransactions.push({
      ...tx,
      businessId,
      amount: intAmount,
    });
  }

  const seenCustomerIds = new Set<string>();
  const mappedCustomers: Customer[] = [];
  for (const customer of [...snapshot.customers].sort((a, b) => a.id.localeCompare(b.id))) {
    if (seenCustomerIds.has(customer.id)) {
      warnings.push(`Duplicate customer ID skipped: ${customer.id}`);
      continue;
    }
    seenCustomerIds.add(customer.id);
    if (customer.businessId && customer.businessId !== businessId) {
      errors.push(`Cross-tenant customer detected: ${customer.id} belongs to ${customer.businessId}.`);
    }
    mappedCustomers.push({
      ...customer,
      businessId,
    });
  }

  const legacySummary = computeAccountingSummary(snapshot.transactions, openingCash, openingBank);
  const mappedSummary = computeAccountingSummary(mappedTransactions, openingCash, openingBank);

  const varianceUzs =
    Math.abs(legacySummary.totalIncome - mappedSummary.totalIncome) +
    Math.abs(legacySummary.totalExpense - mappedSummary.totalExpense) +
    Math.abs(legacySummary.netProfit - mappedSummary.netProfit) +
    Math.abs(legacySummary.cashBalance - mappedSummary.cashBalance) +
    Math.abs(legacySummary.bankBalance - mappedSummary.bankBalance);

  if (varianceUzs !== 0) {
    errors.push(`Accounting reconciliation mismatch detected: variance = ${varianceUzs} UZS.`);
  }

  const checksumSource = JSON.stringify({
    business: mappedBusiness,
    memberships: mappedMemberships.map((m) => ({
      id: m.id,
      role: m.role,
      status: m.status,
      canAddTransactions: m.canAddTransactions,
      maxExpenseAmount: m.maxExpenseAmount,
    })),
    txCount: mappedTransactions.length,
    txIds: mappedTransactions.map((t) => `${t.id}:${t.amount}:${t.status}`),
    customerIds: mappedCustomers.map((c) => c.id),
    totals: {
      income: mappedSummary.totalIncome,
      expense: mappedSummary.totalExpense,
      cash: mappedSummary.cashBalance,
      bank: mappedSummary.bankBalance,
    },
  });

  return {
    mode: 'dry_run_only',
    executedAt,
    businessId,
    idempotentChecksum: stableHash(checksumSource),
    counts: {
      legacyMembers: snapshot.members.length,
      mappedMemberships: mappedMemberships.length,
      legacyTransactions: snapshot.transactions.length,
      mappedTransactions: mappedTransactions.length,
      skippedDuplicateTransactions,
      legacyCustomers: snapshot.customers.length,
      mappedCustomers: mappedCustomers.length,
    },
    roleMappings,
    accountingReconciliation: {
      legacyTotalIncome: legacySummary.totalIncome,
      mappedTotalIncome: mappedSummary.totalIncome,
      legacyTotalExpense: legacySummary.totalExpense,
      mappedTotalExpense: mappedSummary.totalExpense,
      legacyNetProfit: legacySummary.netProfit,
      mappedNetProfit: mappedSummary.netProfit,
      legacyCashBalance: legacySummary.cashBalance,
      mappedCashBalance: mappedSummary.cashBalance,
      legacyBankBalance: legacySummary.bankBalance,
      mappedBankBalance: mappedSummary.bankBalance,
      varianceUzs,
      reconciled: varianceUzs === 0,
    },
    mappedBusiness,
    mappedMemberships,
    warnings,
    errors,
    backupAndRollbackChecklist: [
      '1. Export full Firestore database backup (gcloud firestore export gs://<backup-bucket>/<timestamp>) before any production write.',
      '2. Verify ArtPrint dry-run report shows errors.length === 0 and accountingReconciliation.varianceUzs === 0.',
      '3. Run migration inside a staging clone first and re-run twice to confirm identical idempotentChecksum.',
      '4. Preserve legacy businesses/{businessId}/members documents unchanged during dual-read cutover window.',
      '5. Rollback plan: revert client deployment to Git tag phase-0-baseline, restore Firestore rules, and if needed restore from export snapshot.',
    ],
  };
}
