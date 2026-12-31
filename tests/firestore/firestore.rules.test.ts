/**
 * ARTPRINT CRM — Firestore Security Rules Emulator Test Suite
 *
 * NOTE: Requires Java (OpenJDK 17+) and Firebase Firestore Emulator.
 * Run locally with:
 *   npx firebase emulators:exec --only firestore "npx vitest run --environment node tests/firestore/firestore.rules.test.ts"
 */

import fs from 'node:fs';
import path from 'node:path';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { doc, getDoc, getDocs, collection, setDoc, updateDoc, deleteDoc, runTransaction, Timestamp } from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';

const PROJECT_ID = 'artprint-crm-rules-test';
const BIZ_ID = 'owner_uid';
const OWNER_UID = 'owner_uid';
const BOSS_UID = 'boss_uid';
const LEGACY_BOSS_UID = 'legacy_boss_uid';
const LEGACY_ADMIN_UID = 'legacy_admin_uid';
const EMP_UID = 'emp_uid';
const EMP2_UID = 'emp2_uid';
const OUTSIDER_UID = 'outsider_uid';

let testEnv: RulesTestEnvironment;

beforeAll(async () => {
  const rules = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');
  testEnv = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: { rules },
  });
});

afterAll(async () => {
  await testEnv?.cleanup();
});

beforeEach(async () => {
  await testEnv.clearFirestore();
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    const now = '2026-12-25T10:00:00.000Z';

    await setDoc(doc(db, 'system', 'config'), {
      businessId: BIZ_ID,
      primaryAdminUid: OWNER_UID,
      initializedAt: now,
    });

    await setDoc(doc(db, 'businesses', BIZ_ID), {
      name: 'ARTPRINT',
      ownerId: OWNER_UID,
      openingCashBalance: 1_000_000,
      openingBankBalance: 2_000_000,
      createdAt: now,
      updatedAt: now,
    });

    await setDoc(doc(db, 'businesses', BIZ_ID, 'members', OWNER_UID), {
      uid: OWNER_UID,
      username: 'owner',
      displayName: 'Owner',
      role: 'super_admin',
      canAddTransactions: true,
      maxExpenseAmount: 0,
      active: true,
    });

    await setDoc(doc(db, 'businesses', BIZ_ID, 'members', LEGACY_ADMIN_UID), {
      uid: LEGACY_ADMIN_UID,
      username: 'legacyadmin',
      displayName: 'Legacy Admin',
      role: 'admin',
      canAddTransactions: true,
      maxExpenseAmount: 0,
      active: true,
    });

    await setDoc(doc(db, 'businesses', BIZ_ID, 'meta', 'ledger'), {
      schemaVersion: 1,
      businessId: BIZ_ID,
      totalIncome: 100_000,
      totalExpense: 0,
      cashIncome: 100_000,
      cashExpense: 0,
      cashTransferIn: 0,
      cashTransferOut: 0,
      bankIncome: 0,
      bankExpense: 0,
      bankTransferIn: 0,
      bankTransferOut: 0,
      confirmedCount: 1,
      cancelledCount: 0,
      totalCount: 1,
      updatedAt: now,
    });

    await setDoc(doc(db, 'businesses', BIZ_ID, 'members', BOSS_UID), {
      uid: BOSS_UID,
      username: 'boss',
      displayName: 'Boss',
      role: 'boss',
      canAddTransactions: true,
      maxExpenseAmount: 500_000,
      active: true,
    });

    await setDoc(doc(db, 'businesses', BIZ_ID, 'members', LEGACY_BOSS_UID), {
      uid: LEGACY_BOSS_UID,
      username: 'legacyboss',
      displayName: 'Legacy Boss',
      role: 'cashier',
      canAddTransactions: true,
      active: true,
    });

    await setDoc(doc(db, 'businesses', BIZ_ID, 'members', EMP_UID), {
      uid: EMP_UID,
      username: 'emp1',
      displayName: 'Employee 1',
      role: 'employee',
      canAddTransactions: true,
      maxExpenseAmount: 0,
      active: true,
    });

    await setDoc(doc(db, 'businesses', BIZ_ID, 'members', EMP2_UID), {
      uid: EMP2_UID,
      username: 'emp2',
      displayName: 'Employee 2',
      role: 'employee',
      canAddTransactions: false,
      maxExpenseAmount: 0,
      active: true,
    });

    await setDoc(doc(db, 'businesses', BIZ_ID, 'transactions', 'tx_emp1'), {
      txNumber: 'AP-261225-AAAAAA',
      businessId: BIZ_ID,
      type: 'income',
      status: 'confirmed',
      amount: 100_000,
      date: now,
      category: 'Banner',
      paymentMethod: 'cash',
      createdByUid: EMP_UID,
      createdByName: 'Employee 1',
      createdAt: now,
    });

    await setDoc(doc(db, 'businesses', BIZ_ID, 'transactions', 'tx_cancelled'), {
      txNumber: 'AP-261225-BBBBBB',
      businessId: BIZ_ID,
      type: 'income',
      status: 'cancelled',
      amount: 50_000,
      date: now,
      category: 'Banner',
      paymentMethod: 'cash',
      createdByUid: OWNER_UID,
      createdByName: 'Owner',
      createdAt: now,
    });

    await setDoc(doc(db, 'businesses', BIZ_ID, 'customers', 'cust_1'), {
      businessId: BIZ_ID,
      name: 'Mega Stroy',
      totalDebt: 300_000,
      totalPaid: 100_000,
      debtBalance: 200_000,
      debtEntryCount: 2,
      createdByUid: OWNER_UID,
      createdAt: now,
    });
  });
});

describe('ARTPRINT Firestore Security Rules', () => {
  it('blocks unauthenticated and outsider access everywhere', async () => {
    const anonDb = testEnv.unauthenticatedContext().firestore();
    const outDb = testEnv.authenticatedContext(OUTSIDER_UID).firestore();
    await assertFails(getDoc(doc(anonDb, 'businesses', BIZ_ID)));
    await assertFails(getDoc(doc(outDb, 'businesses', BIZ_ID)));
    await assertFails(getDocs(collection(outDb, 'businesses', BIZ_ID, 'transactions')));
  });

  it('protects employee PII: employees cannot list members collection', async () => {
    const empDb = testEnv.authenticatedContext(EMP_UID).firestore();
    const bossDb = testEnv.authenticatedContext(BOSS_UID).firestore();

    await assertSucceeds(getDoc(doc(empDb, 'businesses', BIZ_ID, 'members', EMP_UID)));
    await assertFails(getDoc(doc(empDb, 'businesses', BIZ_ID, 'members', EMP2_UID)));
    await assertFails(getDocs(collection(empDb, 'businesses', BIZ_ID, 'members')));
    await assertSucceeds(getDocs(collection(bossDb, 'businesses', BIZ_ID, 'members')));
  });

  it('enforces transaction scoping, expense limits, transfer restriction, and immutability', async () => {
    const now = '2026-12-25T11:00:00.000Z';
    const empDb = testEnv.authenticatedContext(EMP_UID).firestore();
    const emp2Db = testEnv.authenticatedContext(EMP2_UID).firestore();
    const bossDb = testEnv.authenticatedContext(BOSS_UID).firestore();
    const ownerDb = testEnv.authenticatedContext(OWNER_UID).firestore();

    // All active members (including Employee 1 & 2) can read full transaction dataset
    await assertSucceeds(getDocs(collection(empDb, 'businesses', BIZ_ID, 'transactions')));
    await assertSucceeds(getDocs(collection(emp2Db, 'businesses', BIZ_ID, 'transactions')));

    // Employee 1 can edit and cancel confirmed income/expense transactions (with active cash/card + uid attribution)
    await assertSucceeds(
      updateDoc(doc(empDb, 'businesses', BIZ_ID, 'transactions', 'tx_emp1'), {
        paymentMethod: 'card',
        updatedAt: now,
        updatedByUid: EMP_UID,
        updatedByName: 'Employee 1',
      })
    );
    // Reject editing paymentMethod to legacy 'bank'
    await assertFails(
      updateDoc(doc(empDb, 'businesses', BIZ_ID, 'transactions', 'tx_emp1'), {
        paymentMethod: 'bank',
        updatedAt: now,
        updatedByUid: EMP_UID,
        updatedByName: 'Employee 1',
      })
    );
    // Employee 2 (canAddTransactions: false) cannot edit or cancel
    await assertFails(
      updateDoc(doc(emp2Db, 'businesses', BIZ_ID, 'transactions', 'tx_emp1'), {
        amount: 99_000,
        updatedAt: now,
        updatedByUid: EMP2_UID,
        updatedByName: 'Employee 2',
      })
    );

    // Employee 1 cannot create transfer
    await assertFails(
      setDoc(doc(empDb, 'businesses', BIZ_ID, 'transactions', 'tx_tr'), {
        txNumber: 'AP-261225-TR0001',
        businessId: BIZ_ID,
        type: 'transfer',
        status: 'confirmed',
        amount: 50_000,
        date: now,
        category: "Ichki o'tkazma",
        paymentMethod: 'cash',
        toPaymentMethod: 'card',
        createdByUid: EMP_UID,
        createdByName: 'Employee 1',
        createdAt: now,
      })
    );

    // Creating income without paymentMethod or with legacy 'bank' MUST fail
    await assertFails(
      setDoc(doc(empDb, 'businesses', BIZ_ID, 'transactions', 'tx_no_pm'), {
        txNumber: 'AP-261225-NOPM01',
        businessId: BIZ_ID,
        type: 'income',
        status: 'confirmed',
        amount: 50_000,
        date: now,
        category: 'Banner',
        createdByUid: EMP_UID,
        createdByName: 'Employee 1',
        createdAt: now,
      })
    );
    await assertFails(
      setDoc(doc(ownerDb, 'businesses', BIZ_ID, 'transactions', 'tx_bank_new'), {
        txNumber: 'AP-261225-BANK01',
        businessId: BIZ_ID,
        type: 'income',
        status: 'confirmed',
        amount: 50_000,
        date: now,
        category: 'Banner',
        paymentMethod: 'bank',
        createdByUid: OWNER_UID,
        createdByName: 'Owner',
        createdAt: now,
      })
    );

    // Creating tx with invalid ISO date string MUST fail
    await assertFails(
      setDoc(doc(empDb, 'businesses', BIZ_ID, 'transactions', 'tx_bad_date'), {
        txNumber: 'AP-261225-BADDT1',
        businessId: BIZ_ID,
        type: 'income',
        status: 'confirmed',
        amount: 50_000,
        date: 'not-a-date',
        category: 'Banner',
        paymentMethod: 'cash',
        createdByUid: EMP_UID,
        createdByName: 'Employee 1',
        createdAt: now,
      })
    );

    // Cancelling without reason or with < 3 chars MUST fail
    await assertFails(
      updateDoc(doc(empDb, 'businesses', BIZ_ID, 'transactions', 'tx_emp1'), {
        status: 'cancelled',
        cancelledReason: 'ok',
        cancelledAt: now,
        cancelledByUid: EMP_UID,
        cancelledByName: 'Employee 1',
      })
    );
    await assertFails(
      updateDoc(doc(empDb, 'businesses', BIZ_ID, 'transactions', 'tx_emp1'), {
        status: 'cancelled',
        cancelledAt: now,
        cancelledByUid: EMP_UID,
        cancelledByName: 'Employee 1',
      })
    );

    // Employee 1 can cancel confirmed income/expense via soft-delete with valid reason (>=3 chars)
    await assertSucceeds(
      updateDoc(doc(empDb, 'businesses', BIZ_ID, 'transactions', 'tx_emp1'), {
        status: 'cancelled',
        cancelledReason: 'Test cancel',
        cancelledAt: now,
        cancelledByUid: EMP_UID,
        cancelledByName: 'Employee 1',
      })
    );

    // Employee 2 (canAddTransactions: false) cannot create income
    await assertFails(
      setDoc(doc(emp2Db, 'businesses', BIZ_ID, 'transactions', 'tx_emp2'), {
        txNumber: 'AP-261225-E20001',
        businessId: BIZ_ID,
        type: 'income',
        status: 'confirmed',
        amount: 50_000,
        date: now,
        category: 'Banner',
        paymentMethod: 'cash',
        createdByUid: EMP2_UID,
        createdByName: 'Employee 2',
        createdAt: now,
      })
    );

    // Boss expense limit enforced on create AND on edit (500,000 max)
    await assertFails(
      setDoc(doc(bossDb, 'businesses', BIZ_ID, 'transactions', 'tx_over'), {
        txNumber: 'AP-261225-OVER01',
        businessId: BIZ_ID,
        type: 'expense',
        status: 'confirmed',
        amount: 600_000,
        date: now,
        category: 'Siyoh',
        paymentMethod: 'cash',
        createdByUid: BOSS_UID,
        createdByName: 'Boss',
        createdAt: now,
      })
    );
    await assertSucceeds(
      setDoc(doc(bossDb, 'businesses', BIZ_ID, 'transactions', 'tx_boss_ok'), {
        txNumber: 'AP-261225-OK0001',
        businessId: BIZ_ID,
        type: 'expense',
        status: 'confirmed',
        amount: 200_000,
        date: now,
        category: 'Siyoh',
        paymentMethod: 'cash',
        createdByUid: BOSS_UID,
        createdByName: 'Boss',
        createdAt: now,
      })
    );
    await assertFails(
      updateDoc(doc(bossDb, 'businesses', BIZ_ID, 'transactions', 'tx_boss_ok'), {
        amount: 700_000,
        paymentMethod: 'cash',
        updatedAt: now,
        updatedByUid: BOSS_UID,
        updatedByName: 'Boss',
      })
    );
    await assertSucceeds(
      updateDoc(doc(bossDb, 'businesses', BIZ_ID, 'transactions', 'tx_boss_ok'), {
        amount: 450_000,
        paymentMethod: 'card',
        updatedAt: now,
        updatedByUid: BOSS_UID,
        updatedByName: 'Boss',
      })
    );

    // Cancelled tx is immutable even for Super Admin; delete always denied
    await assertFails(updateDoc(doc(ownerDb, 'businesses', BIZ_ID, 'transactions', 'tx_cancelled'), { amount: 1 }));
    await assertFails(deleteDoc(doc(ownerDb, 'businesses', BIZ_ID, 'transactions', 'tx_emp1')));
  });

  it('prevents deleting customers with non-zero debt, blocks employee debt access, and enforces cash/card on debt payments', async () => {
    const now = '2026-12-25T11:00:00.000Z';
    const ownerDb = testEnv.authenticatedContext(OWNER_UID).firestore();
    const bossDb = testEnv.authenticatedContext(BOSS_UID).firestore();
    const empDb = testEnv.authenticatedContext(EMP_UID).firestore();
    await assertFails(getDocs(collection(empDb, 'businesses', BIZ_ID, 'customers')));
    await assertFails(deleteDoc(doc(ownerDb, 'businesses', BIZ_ID, 'customers', 'cust_1')));

    // Debt payment without paymentMethod or with legacy 'bank' must fail
    await assertFails(
      setDoc(doc(bossDb, 'businesses', BIZ_ID, 'customers', 'cust_1', 'debtEntries', 'pay_missing'), {
        businessId: BIZ_ID,
        customerId: 'cust_1',
        type: 'payment',
        status: 'confirmed',
        amount: 50_000,
        date: now,
        createdByUid: BOSS_UID,
        createdByName: 'Boss',
        createdAt: now,
      })
    );
    await assertFails(
      setDoc(doc(bossDb, 'businesses', BIZ_ID, 'customers', 'cust_1', 'debtEntries', 'pay_bank'), {
        businessId: BIZ_ID,
        customerId: 'cust_1',
        type: 'payment',
        status: 'confirmed',
        amount: 50_000,
        paymentMethod: 'bank',
        date: now,
        createdByUid: BOSS_UID,
        createdByName: 'Boss',
        createdAt: now,
      })
    );
    await assertSucceeds(
      setDoc(doc(bossDb, 'businesses', BIZ_ID, 'customers', 'cust_1', 'debtEntries', 'pay_card'), {
        businessId: BIZ_ID,
        customerId: 'cust_1',
        type: 'payment',
        status: 'confirmed',
        amount: 50_000,
        paymentMethod: 'card',
        date: now,
        createdByUid: BOSS_UID,
        createdByName: 'Boss',
        createdAt: now,
      })
    );
    // Super Admin cannot cancel debt entry with short reason (< 3 chars) or spoofed uid
    await assertFails(
      updateDoc(doc(ownerDb, 'businesses', BIZ_ID, 'customers', 'cust_1', 'debtEntries', 'pay_card'), {
        status: 'cancelled',
        cancelledReason: 'x',
        cancelledAt: now,
        cancelledByUid: OWNER_UID,
        cancelledByName: 'Owner',
      })
    );
    await assertFails(
      updateDoc(doc(ownerDb, 'businesses', BIZ_ID, 'customers', 'cust_1', 'debtEntries', 'pay_card'), {
        status: 'cancelled',
        cancelledReason: 'Spoofed',
        cancelledAt: now,
        cancelledByUid: BOSS_UID,
        cancelledByName: 'Owner',
      })
    );
    await assertSucceeds(
      updateDoc(doc(ownerDb, 'businesses', BIZ_ID, 'customers', 'cust_1', 'debtEntries', 'pay_card'), {
        status: 'cancelled',
        cancelledReason: 'Noto‘g‘ri kiritildi',
        cancelledAt: now,
        cancelledByUid: OWNER_UID,
        cancelledByName: 'Owner',
      })
    );
  });

  it('supports legacy admin writing normalized super_admin audit logs and keeps audit logs immutable', async () => {
    const now = '2026-12-25T11:00:00.000Z';
    const legDb = testEnv.authenticatedContext(LEGACY_ADMIN_UID).firestore();
    await assertSucceeds(
      setDoc(doc(legDb, 'businesses', BIZ_ID, 'auditLogs', 'log_1'), {
        businessId: BIZ_ID,
        actorUid: LEGACY_ADMIN_UID,
        actorName: 'Legacy Admin',
        actorRole: 'super_admin',
        action: 'ledger_reconciled',
        createdAt: now,
      })
    );
    await assertFails(updateDoc(doc(legDb, 'businesses', BIZ_ID, 'auditLogs', 'log_1'), { action: 'tampered' }));
    await assertFails(deleteDoc(doc(legDb, 'businesses', BIZ_ID, 'auditLogs', 'log_1')));
  });

  it('prevents primary owner demotion or deactivation', async () => {
    const legDb = testEnv.authenticatedContext(LEGACY_ADMIN_UID).firestore();
    await assertFails(updateDoc(doc(legDb, 'businesses', BIZ_ID, 'members', OWNER_UID), { role: 'boss' }));
    await assertFails(updateDoc(doc(legDb, 'businesses', BIZ_ID, 'members', OWNER_UID), { active: false }));
  });

  it('allows atomic 5-collection transaction creation for super_admin, boss (including legacy missing maxExpenseAmount), and authorized employee; blocks unauthorized users and invalid payloads', async () => {
    const nowIso = '2026-12-29T11:30:00.123Z';
    const dayKey = '2026-12-29';

    async function runAtomicCreate(
      db: ReturnType<ReturnType<RulesTestEnvironment['authenticatedContext']>['firestore']>,
      opts: {
        uid: string;
        name: string;
        role: string;
        type: 'income' | 'expense';
        amount: number;
        paymentMethod?: string;
        idemKey: string;
        createdByUidOverride?: string;
        extraFields?: Record<string, unknown>;
      }
    ) {
      const idemRef = doc(db, 'businesses', BIZ_ID, 'idempotencyKeys', opts.idemKey);
      const ledgerRef = doc(db, 'businesses', BIZ_ID, 'meta', 'ledger');
      const txRef = doc(collection(db, 'businesses', BIZ_ID, 'transactions'));
      const auditRef = doc(collection(db, 'businesses', BIZ_ID, 'auditLogs'));
      const dailyRef = doc(db, 'businesses', BIZ_ID, 'dailySummaries', dayKey);

      const txPayload: Record<string, unknown> = {
        txNumber: 'AP-261229-A1B2C3',
        businessId: BIZ_ID,
        type: opts.type,
        status: 'confirmed',
        amount: opts.amount,
        date: nowIso,
        category: opts.type === 'income' ? 'Kirim' : 'Chiqim',
        description: 'Emulator atomic test',
        createdByUid: opts.createdByUidOverride ?? opts.uid,
        createdByName: opts.name,
        createdAt: nowIso,
        ...opts.extraFields,
      };
      if (opts.paymentMethod !== undefined) {
        txPayload.paymentMethod = opts.paymentMethod;
      }

      await runTransaction(db, async (txn) => {
        await txn.get(idemRef);
        const ledgerSnap = await txn.get(ledgerRef);
        const dailySnap = ledgerSnap.exists() ? await txn.get(dailyRef) : null;

        txn.set(txRef, txPayload);
        txn.set(idemRef, {
          key: opts.idemKey,
          businessId: BIZ_ID,
          transactionId: txRef.id,
          actorUid: opts.uid,
          operationType: 'transaction_create',
          createdAt: nowIso,
        });

        if (ledgerSnap.exists()) {
          const ld = ledgerSnap.data();
          const lastReconciled = ld.lastReconciledAt
            ? ld.lastReconciledAt instanceof Timestamp
              ? ld.lastReconciledAt.toDate().toISOString()
              : String(ld.lastReconciledAt)
            : undefined;
          txn.set(ledgerRef, {
            schemaVersion: 1,
            businessId: BIZ_ID,
            totalIncome: (ld.totalIncome || 0) + (opts.type === 'income' ? opts.amount : 0),
            totalExpense: (ld.totalExpense || 0) + (opts.type === 'expense' ? opts.amount : 0),
            cashIncome: (ld.cashIncome || 0) + (opts.type === 'income' && opts.paymentMethod === 'cash' ? opts.amount : 0),
            cashExpense: (ld.cashExpense || 0) + (opts.type === 'expense' && opts.paymentMethod === 'cash' ? opts.amount : 0),
            cashTransferIn: ld.cashTransferIn || 0,
            cashTransferOut: ld.cashTransferOut || 0,
            bankIncome: (ld.bankIncome || 0) + (opts.type === 'income' && opts.paymentMethod === 'card' ? opts.amount : 0),
            bankExpense: (ld.bankExpense || 0) + (opts.type === 'expense' && opts.paymentMethod === 'card' ? opts.amount : 0),
            bankTransferIn: ld.bankTransferIn || 0,
            bankTransferOut: ld.bankTransferOut || 0,
            unclassifiedIncome: ld.unclassifiedIncome || 0,
            unclassifiedExpense: ld.unclassifiedExpense || 0,
            missingPaymentMethodCount: ld.missingPaymentMethodCount || 0,
            confirmedCount: (ld.confirmedCount || 0) + 1,
            cancelledCount: ld.cancelledCount || 0,
            totalCount: (ld.totalCount || 0) + 1,
            updatedAt: nowIso,
            lastTxId: txRef.id,
            ...(lastReconciled ? { lastReconciledAt: lastReconciled } : {}),
          });

          const dd = dailySnap?.exists() ? dailySnap.data() : {};
          txn.set(dailyRef, {
            businessId: BIZ_ID,
            dateKey: dayKey,
            totalIncome: (dd.totalIncome || 0) + (opts.type === 'income' ? opts.amount : 0),
            totalExpense: (dd.totalExpense || 0) + (opts.type === 'expense' ? opts.amount : 0),
            cashIncome: (dd.cashIncome || 0) + (opts.type === 'income' && opts.paymentMethod === 'cash' ? opts.amount : 0),
            cashExpense: (dd.cashExpense || 0) + (opts.type === 'expense' && opts.paymentMethod === 'cash' ? opts.amount : 0),
            bankIncome: (dd.bankIncome || 0) + (opts.type === 'income' && opts.paymentMethod === 'card' ? opts.amount : 0),
            bankExpense: (dd.bankExpense || 0) + (opts.type === 'expense' && opts.paymentMethod === 'card' ? opts.amount : 0),
            cashTransferIn: dd.cashTransferIn || 0,
            cashTransferOut: dd.cashTransferOut || 0,
            bankTransferIn: dd.bankTransferIn || 0,
            bankTransferOut: dd.bankTransferOut || 0,
            unclassifiedIncome: dd.unclassifiedIncome || 0,
            unclassifiedExpense: dd.unclassifiedExpense || 0,
            missingPaymentMethodCount: dd.missingPaymentMethodCount || 0,
            confirmedCount: (dd.confirmedCount || 0) + 1,
            cancelledCount: dd.cancelledCount || 0,
            updatedAt: nowIso,
          });
        }

        txn.set(auditRef, {
          businessId: BIZ_ID,
          actorUid: opts.uid,
          actorName: opts.name,
          actorRole: opts.role,
          action: 'transaction_created',
          targetType: 'transaction',
          targetId: txRef.id,
          metadata: {
            txNumber: 'AP-261229-A1B2C3',
            type: opts.type,
            amount: opts.amount,
            paymentMethod: opts.paymentMethod ?? null,
            idempotencyKey: opts.idemKey,
          },
          createdAt: nowIso,
        });
      });
    }

    const ownerDb = testEnv.authenticatedContext(OWNER_UID).firestore();
    const bossDb = testEnv.authenticatedContext(BOSS_UID).firestore();
    const legBossDb = testEnv.authenticatedContext(LEGACY_BOSS_UID).firestore();
    const empDb = testEnv.authenticatedContext(EMP_UID).firestore();
    const emp2Db = testEnv.authenticatedContext(EMP2_UID).firestore();
    const anonDb = testEnv.unauthenticatedContext().firestore();

    // 1. super_admin creates income atomically
    await assertSucceeds(
      runAtomicCreate(ownerDb, {
        uid: OWNER_UID,
        name: 'Owner',
        role: 'super_admin',
        type: 'income',
        amount: 250_000,
        paymentMethod: 'cash',
        idemKey: 'tx_owner_inc_001',
      })
    );

    // 2. boss creates income & expense atomically (and legacy cashier missing maxExpenseAmount works too)
    await assertSucceeds(
      runAtomicCreate(bossDb, {
        uid: BOSS_UID,
        name: 'Boss',
        role: 'boss',
        type: 'income',
        amount: 150_000,
        paymentMethod: 'card',
        idemKey: 'tx_boss_inc_001',
      })
    );
    await assertSucceeds(
      runAtomicCreate(bossDb, {
        uid: BOSS_UID,
        name: 'Boss',
        role: 'boss',
        type: 'expense',
        amount: 120_000,
        paymentMethod: 'cash',
        idemKey: 'tx_boss_exp_001',
      })
    );
    await assertSucceeds(
      runAtomicCreate(legBossDb, {
        uid: LEGACY_BOSS_UID,
        name: 'Legacy Boss',
        role: 'boss',
        type: 'expense',
        amount: 80_000,
        paymentMethod: 'card',
        idemKey: 'tx_legboss_exp_001',
      })
    );

    // 3. employee (canAddTransactions=true) creates income & expense atomically
    await assertSucceeds(
      runAtomicCreate(empDb, {
        uid: EMP_UID,
        name: 'Employee 1',
        role: 'employee',
        type: 'income',
        amount: 90_000,
        paymentMethod: 'cash',
        idemKey: 'tx_emp_inc_001',
      })
    );
    await assertSucceeds(
      runAtomicCreate(empDb, {
        uid: EMP_UID,
        name: 'Employee 1',
        role: 'employee',
        type: 'expense',
        amount: 40_000,
        paymentMethod: 'card',
        idemKey: 'tx_emp_exp_001',
      })
    );

    // 3b. Legacy meta/ledger with Timestamp lastReconciledAt works once normalized to ISO string
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await updateDoc(doc(ctx.firestore(), 'businesses', BIZ_ID, 'meta', 'ledger'), {
        lastReconciledAt: Timestamp.fromDate(new Date('2026-12-20T00:00:00Z')),
      });
    });
    await assertSucceeds(
      runAtomicCreate(empDb, {
        uid: EMP_UID,
        name: 'Employee 1',
        role: 'employee',
        type: 'income',
        amount: 30_000,
        paymentMethod: 'cash',
        idemKey: 'tx_emp_inc_ts_001',
      })
    );

    // 4. employee (canAddTransactions=false) is denied on atomic create AND direct idempotencyKeys create
    await assertFails(
      runAtomicCreate(emp2Db, {
        uid: EMP2_UID,
        name: 'Employee 2',
        role: 'employee',
        type: 'income',
        amount: 50_000,
        paymentMethod: 'cash',
        idemKey: 'tx_emp2_inc_001',
      })
    );
    await assertFails(
      setDoc(doc(emp2Db, 'businesses', BIZ_ID, 'idempotencyKeys', 'tx_emp2_direct_001'), {
        key: 'tx_emp2_direct_001',
        businessId: BIZ_ID,
        transactionId: 'fake_tx',
        actorUid: EMP2_UID,
        operationType: 'transaction_create',
        createdAt: nowIso,
      })
    );

    // 5. unauthenticated user denied
    await assertFails(
      runAtomicCreate(anonDb, {
        uid: 'anon',
        name: 'Anon',
        role: 'employee',
        type: 'income',
        amount: 50_000,
        paymentMethod: 'cash',
        idemKey: 'tx_anon_001',
      })
    );

    // 6. missing or invalid paymentMethod denied
    await assertFails(
      runAtomicCreate(ownerDb, {
        uid: OWNER_UID,
        name: 'Owner',
        role: 'super_admin',
        type: 'income',
        amount: 50_000,
        idemKey: 'tx_no_pm_001',
      })
    );
    await assertFails(
      runAtomicCreate(ownerDb, {
        uid: OWNER_UID,
        name: 'Owner',
        role: 'super_admin',
        type: 'expense',
        amount: 50_000,
        paymentMethod: 'bank',
        idemKey: 'tx_bad_pm_001',
      })
    );

    // 7. unauthorized extra field or spoofed createdByUid denied
    await assertFails(
      runAtomicCreate(empDb, {
        uid: EMP_UID,
        name: 'Employee 1',
        role: 'employee',
        type: 'income',
        amount: 50_000,
        paymentMethod: 'cash',
        idemKey: 'tx_shadow_001',
        extraFields: { isAdmin: true },
      })
    );
    await assertFails(
      runAtomicCreate(empDb, {
        uid: EMP_UID,
        name: 'Employee 1',
        role: 'employee',
        type: 'income',
        amount: 50_000,
        paymentMethod: 'cash',
        idemKey: 'tx_spoof_001',
        createdByUidOverride: OWNER_UID,
      })
    );
  });

  it('allows owner without member record to edit/cancel confirmed tx safely and keeps legacy boss expense edit safe', async () => {
    const nowIso = '2026-12-29T12:00:00.000Z';
    const ownerOnlyBiz = 'owner_only_uid';
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, 'businesses', ownerOnlyBiz), {
        name: 'ARTPRINT',
        ownerId: ownerOnlyBiz,
        openingCashBalance: 0,
        openingBankBalance: 0,
        createdAt: nowIso,
        updatedAt: nowIso,
      });
      await setDoc(doc(db, 'businesses', ownerOnlyBiz, 'transactions', 'tx_own'), {
        txNumber: 'AP-261229-OWN001',
        businessId: ownerOnlyBiz,
        type: 'income',
        status: 'confirmed',
        amount: 100_000,
        date: nowIso,
        category: 'Kirim',
        paymentMethod: 'cash',
        createdByUid: ownerOnlyBiz,
        createdByName: 'Owner',
        createdAt: nowIso,
      });
    });

    const ownerOnlyDb = testEnv.authenticatedContext(ownerOnlyBiz).firestore();
    await assertSucceeds(
      updateDoc(doc(ownerOnlyDb, 'businesses', ownerOnlyBiz, 'transactions', 'tx_own'), {
        amount: 150_000,
        paymentMethod: 'card',
        updatedAt: nowIso,
        updatedByUid: ownerOnlyBiz,
        updatedByName: 'Owner',
      })
    );
    await assertSucceeds(
      updateDoc(doc(ownerOnlyDb, 'businesses', ownerOnlyBiz, 'transactions', 'tx_own'), {
        status: 'cancelled',
        cancelledReason: 'Sinov bekor qilish',
        cancelledAt: nowIso,
        cancelledByUid: ownerOnlyBiz,
        cancelledByName: 'Owner',
      })
    );

    // Legacy cashier (missing maxExpenseAmount) editing own confirmed expense
    const legBossDb = testEnv.authenticatedContext(LEGACY_BOSS_UID).firestore();
    await assertSucceeds(
      setDoc(doc(legBossDb, 'businesses', BIZ_ID, 'transactions', 'tx_leg_exp'), {
        txNumber: 'AP-261229-LEG001',
        businessId: BIZ_ID,
        type: 'expense',
        status: 'confirmed',
        amount: 100_000,
        date: nowIso,
        category: 'Chiqim',
        paymentMethod: 'cash',
        createdByUid: LEGACY_BOSS_UID,
        createdByName: 'Legacy Boss',
        createdAt: nowIso,
      })
    );
    await assertSucceeds(
      updateDoc(doc(legBossDb, 'businesses', BIZ_ID, 'transactions', 'tx_leg_exp'), {
        amount: 120_000,
        paymentMethod: 'card',
        updatedAt: nowIso,
        updatedByUid: LEGACY_BOSS_UID,
        updatedByName: 'Legacy Boss',
      })
    );
  });

  it('validates optional telegramUsername on customers and keeps customer create restricted to boss and super_admin', async () => {
    const nowIso = '2026-12-30T10:00:00.000Z';
    const bossDb = testEnv.authenticatedContext(BOSS_UID).firestore();
    const empDb = testEnv.authenticatedContext(EMP_UID).firestore();

    // Boss can create customer with valid normalized telegramUsername
    await assertSucceeds(
      setDoc(doc(bossDb, 'businesses', BIZ_ID, 'customers', 'cust_tg_ok'), {
        businessId: BIZ_ID,
        name: 'Art Print Client',
        phone: '+998 90 555 44 33',
        telegramUsername: 'artprint_client',
        note: '',
        totalDebt: 0,
        totalPaid: 0,
        debtBalance: 0,
        debtEntryCount: 0,
        createdByUid: BOSS_UID,
        createdAt: nowIso,
        updatedAt: nowIso,
      })
    );

    // Invalid telegramUsername (too short / bad chars) MUST fail
    await assertFails(
      setDoc(doc(bossDb, 'businesses', BIZ_ID, 'customers', 'cust_tg_bad'), {
        businessId: BIZ_ID,
        name: 'Bad TG Client',
        phone: '+998 90 555 44 22',
        telegramUsername: '@ab',
        createdByUid: BOSS_UID,
        createdAt: nowIso,
      })
    );

    // Boss can update telegramUsername on existing customer
    await assertSucceeds(
      updateDoc(doc(bossDb, 'businesses', BIZ_ID, 'customers', 'cust_tg_ok'), {
        telegramUsername: 'artprint_vip',
        updatedAt: nowIso,
      })
    );

    // Employee (even with canAddTransactions=true) CANNOT create customers
    await assertFails(
      setDoc(doc(empDb, 'businesses', BIZ_ID, 'customers', 'cust_emp_blocked'), {
        businessId: BIZ_ID,
        name: 'Blocked Client',
        phone: '+998 90 111 22 33',
        createdByUid: EMP_UID,
        createdAt: nowIso,
      })
    );
  });

  it('persists customer, income, and expense documents for authorized roles and enforces unauth/unauthorized blocks', async () => {
    const nowIso = '2026-12-30T11:00:00.000Z';
    const dayKey = '2026-12-30';
    const ownerDb = testEnv.authenticatedContext(OWNER_UID).firestore();
    const bossDb = testEnv.authenticatedContext(BOSS_UID).firestore();
    const empDb = testEnv.authenticatedContext(EMP_UID).firestore();
    const emp2Db = testEnv.authenticatedContext(EMP2_UID).firestore();
    const anonDb = testEnv.unauthenticatedContext().firestore();

    const makeCustomerPayload = (uid: string, name: string) => ({
      businessId: BIZ_ID,
      name,
      phone: '+998 90 222 33 44',
      telegramUsername: 'valid_user_1',
      note: 'Emulator verify',
      totalDebt: 0,
      totalPaid: 0,
      debtBalance: 0,
      debtEntryCount: 0,
      createdByUid: uid,
      createdAt: nowIso,
      updatedAt: nowIso,
    });

    const createAtomic = async (
      db: typeof ownerDb,
      uid: string,
      role: string,
      type: 'income' | 'expense',
      amount: number,
      idemKey: string,
      txId: string,
      auditId: string
    ) => {
      const txRef = doc(db, 'businesses', BIZ_ID, 'transactions', txId);
      const idemRef = doc(db, 'businesses', BIZ_ID, 'idempotencyKeys', idemKey);
      const ledgerRef = doc(db, 'businesses', BIZ_ID, 'meta', 'ledger');
      const dailyRef = doc(db, 'businesses', BIZ_ID, 'dailySummaries', dayKey);
      const auditRef = doc(db, 'businesses', BIZ_ID, 'auditLogs', auditId);

      await runTransaction(db, async (txn) => {
        await txn.get(idemRef);
        const lSnap = await txn.get(ledgerRef);
        const dSnap = await txn.get(dailyRef);
        const ld = lSnap.exists() ? lSnap.data() : {};
        const dd = dSnap.exists() ? dSnap.data() : {};

        txn.set(txRef, {
          txNumber: 'AP-261230-VERIFY',
          businessId: BIZ_ID,
          type,
          status: 'confirmed',
          amount,
          date: nowIso,
          category: type === 'income' ? 'Buyurtma' : 'Material',
          paymentMethod: type === 'income' ? 'cash' : 'card',
          ...(type === 'income' ? { customerId: 'cust_owner_verify', customerName: 'Owner Client' } : {}),
          description: 'Persistence check',
          createdByUid: uid,
          createdByName: role,
          createdAt: nowIso,
        });
        txn.set(idemRef, {
          key: idemKey,
          businessId: BIZ_ID,
          transactionId: txId,
          actorUid: uid,
          operationType: 'transaction_create',
          createdAt: nowIso,
        });
        txn.set(ledgerRef, {
          schemaVersion: 1,
          businessId: BIZ_ID,
          totalIncome: (ld.totalIncome || 0) + (type === 'income' ? amount : 0),
          totalExpense: (ld.totalExpense || 0) + (type === 'expense' ? amount : 0),
          cashIncome: (ld.cashIncome || 0) + (type === 'income' ? amount : 0),
          cashExpense: ld.cashExpense || 0,
          cashTransferIn: ld.cashTransferIn || 0,
          cashTransferOut: ld.cashTransferOut || 0,
          bankIncome: ld.bankIncome || 0,
          bankExpense: (ld.bankExpense || 0) + (type === 'expense' ? amount : 0),
          bankTransferIn: ld.bankTransferIn || 0,
          bankTransferOut: ld.bankTransferOut || 0,
          confirmedCount: (ld.confirmedCount || 0) + 1,
          cancelledCount: ld.cancelledCount || 0,
          totalCount: (ld.totalCount || 0) + 1,
          updatedAt: nowIso,
          lastTxId: txId,
        });
        txn.set(dailyRef, {
          businessId: BIZ_ID,
          dateKey: dayKey,
          totalIncome: (dd.totalIncome || 0) + (type === 'income' ? amount : 0),
          totalExpense: (dd.totalExpense || 0) + (type === 'expense' ? amount : 0),
          cashIncome: (dd.cashIncome || 0) + (type === 'income' ? amount : 0),
          cashExpense: dd.cashExpense || 0,
          bankIncome: dd.bankIncome || 0,
          bankExpense: (dd.bankExpense || 0) + (type === 'expense' ? amount : 0),
          cashTransferIn: dd.cashTransferIn || 0,
          cashTransferOut: dd.cashTransferOut || 0,
          bankTransferIn: dd.bankTransferIn || 0,
          bankTransferOut: dd.bankTransferOut || 0,
          confirmedCount: (dd.confirmedCount || 0) + 1,
          cancelledCount: dd.cancelledCount || 0,
          updatedAt: nowIso,
        });
        txn.set(auditRef, {
          businessId: BIZ_ID,
          actorUid: uid,
          actorName: role,
          actorRole: role,
          action: 'transaction_created',
          targetType: 'transaction',
          targetId: txId,
          metadata: { type, amount },
          createdAt: nowIso,
        });
      });
    };

    // 1. Super Admin creates customer, income, expense & persists all docs
    await assertSucceeds(setDoc(doc(ownerDb, 'businesses', BIZ_ID, 'customers', 'cust_owner_verify'), makeCustomerPayload(OWNER_UID, 'Owner Client')));
    await assertSucceeds(createAtomic(ownerDb, OWNER_UID, 'super_admin', 'income', 100_000, 'idem_own_inc', 'tx_own_inc', 'aud_own_inc'));
    await assertSucceeds(createAtomic(ownerDb, OWNER_UID, 'super_admin', 'expense', 40_000, 'idem_own_exp', 'tx_own_exp', 'aud_own_exp'));

    // 2. Boss creates customer, income, and expense within maxExpenseAmount
    await assertSucceeds(setDoc(doc(bossDb, 'businesses', BIZ_ID, 'customers', 'cust_boss_verify'), makeCustomerPayload(BOSS_UID, 'Boss Client')));
    await assertSucceeds(createAtomic(bossDb, BOSS_UID, 'boss', 'income', 200_000, 'idem_boss_inc', 'tx_boss_inc', 'aud_boss_inc'));
    await assertSucceeds(createAtomic(bossDb, BOSS_UID, 'boss', 'expense', 150_000, 'idem_boss_exp', 'tx_boss_exp', 'aud_boss_exp'));

    // 3. Authorized Employee creates income & expense (customer create remains blocked by RBAC)
    await assertFails(setDoc(doc(empDb, 'businesses', BIZ_ID, 'customers', 'cust_emp_verify'), makeCustomerPayload(EMP_UID, 'Emp Client')));
    await assertSucceeds(createAtomic(empDb, EMP_UID, 'employee', 'income', 50_000, 'idem_emp_inc', 'tx_emp_inc', 'aud_emp_inc'));
    await assertSucceeds(createAtomic(empDb, EMP_UID, 'employee', 'expense', 25_000, 'idem_emp_exp', 'tx_emp_exp', 'aud_emp_exp'));

    // 4. Unauthorized Employee blocked on customer, income, expense
    await assertFails(setDoc(doc(emp2Db, 'businesses', BIZ_ID, 'customers', 'cust_emp2_verify'), makeCustomerPayload(EMP2_UID, 'Emp2 Client')));
    await assertFails(createAtomic(emp2Db, EMP2_UID, 'employee', 'income', 10_000, 'idem_emp2_inc', 'tx_emp2_inc', 'aud_emp2_inc'));
    await assertFails(createAtomic(emp2Db, EMP2_UID, 'employee', 'expense', 10_000, 'idem_emp2_exp', 'tx_emp2_exp', 'aud_emp2_exp'));

    // 5. Unauthenticated blocked on customer, income, expense
    await assertFails(setDoc(doc(anonDb, 'businesses', BIZ_ID, 'customers', 'cust_anon_verify'), makeCustomerPayload('anon', 'Anon Client')));
    await assertFails(createAtomic(anonDb, 'anon', 'employee', 'income', 10_000, 'idem_anon_inc', 'tx_anon_inc', 'aud_anon_inc'));
    await assertFails(createAtomic(anonDb, 'anon', 'employee', 'expense', 10_000, 'idem_anon_exp', 'tx_anon_exp', 'aud_anon_exp'));

    // Verify all persisted records exist in Firestore with expected totals
    const custSnap = await getDoc(doc(ownerDb, 'businesses', BIZ_ID, 'customers', 'cust_boss_verify'));
    const txSnap = await getDoc(doc(ownerDb, 'businesses', BIZ_ID, 'transactions', 'tx_emp_inc'));
    const ledgerSnap = await getDoc(doc(ownerDb, 'businesses', BIZ_ID, 'meta', 'ledger'));
    const dailySnap = await getDoc(doc(ownerDb, 'businesses', BIZ_ID, 'dailySummaries', dayKey));
    const auditSnap = await getDoc(doc(ownerDb, 'businesses', BIZ_ID, 'auditLogs', 'aud_boss_exp'));

    if (!custSnap.exists() || custSnap.data()?.name !== 'Boss Client') {
      throw new Error('Boss customer was not persisted');
    }
    if (!txSnap.exists() || txSnap.data()?.customerId !== 'cust_owner_verify') {
      throw new Error('Authorized employee income transaction was not persisted');
    }
    if (!ledgerSnap.exists() || ledgerSnap.data()?.totalIncome !== 450_000 || ledgerSnap.data()?.totalExpense !== 215_000) {
      throw new Error(`Unexpected ledger aggregate: ${JSON.stringify(ledgerSnap.data())}`);
    }
    if (!dailySnap.exists() || dailySnap.data()?.confirmedCount !== 6) {
      throw new Error(`Unexpected daily summary: ${JSON.stringify(dailySnap.data())}`);
    }
    if (!auditSnap.exists() || auditSnap.data()?.actorUid !== BOSS_UID) {
      throw new Error('Audit log entry was not persisted');
    }
  });

  it('reproduces root-cause failure when legacy member lacks boolean active or has string maxExpenseAmount', async () => {
    const nowIso = '2026-12-30T11:30:00.000Z';
    const noActiveUid = 'legacy_no_active_boss';
    const strLimitUid = 'legacy_str_limit_boss';

    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, 'businesses', BIZ_ID, 'members', noActiveUid), {
        uid: noActiveUid,
        username: 'legacynoactive',
        displayName: 'Legacy No Active',
        role: 'boss',
        canAddTransactions: true,
        maxExpenseAmount: 500_000,
        // intentionally omitting `active: true`
      });
      await setDoc(doc(db, 'businesses', BIZ_ID, 'members', strLimitUid), {
        uid: strLimitUid,
        username: 'legacystrlimit',
        displayName: 'Legacy Str Limit',
        role: 'boss',
        canAddTransactions: true,
        maxExpenseAmount: '500000',
        active: true,
      });
    });

    const noActiveDb = testEnv.authenticatedContext(noActiveUid).firestore();
    const strLimitDb = testEnv.authenticatedContext(strLimitUid).firestore();

    // Missing active: true blocks ALL THREE operations (customer, income, expense)
    await assertFails(
      setDoc(doc(noActiveDb, 'businesses', BIZ_ID, 'customers', 'cust_no_active'), {
        businessId: BIZ_ID,
        name: 'Blocked Legacy Customer',
        createdByUid: noActiveUid,
        createdAt: nowIso,
      })
    );
    await assertFails(
      setDoc(doc(noActiveDb, 'businesses', BIZ_ID, 'transactions', 'tx_no_active_inc'), {
        txNumber: 'AP-261230-NOACT1',
        businessId: BIZ_ID,
        type: 'income',
        status: 'confirmed',
        amount: 50_000,
        date: nowIso,
        category: 'Banner',
        paymentMethod: 'cash',
        createdByUid: noActiveUid,
        createdByName: 'Legacy No Active',
        createdAt: nowIso,
      })
    );
    await assertFails(
      setDoc(doc(noActiveDb, 'businesses', BIZ_ID, 'transactions', 'tx_no_active_exp'), {
        txNumber: 'AP-261230-NOACT2',
        businessId: BIZ_ID,
        type: 'expense',
        status: 'confirmed',
        amount: 20_000,
        date: nowIso,
        category: 'Siyoh',
        paymentMethod: 'cash',
        createdByUid: noActiveUid,
        createdByName: 'Legacy No Active',
        createdAt: nowIso,
      })
    );

    // String maxExpenseAmount blocks boss expense while income still passes
    await assertSucceeds(
      setDoc(doc(strLimitDb, 'businesses', BIZ_ID, 'transactions', 'tx_str_lim_inc'), {
        txNumber: 'AP-261230-STRLM1',
        businessId: BIZ_ID,
        type: 'income',
        status: 'confirmed',
        amount: 50_000,
        date: nowIso,
        category: 'Banner',
        paymentMethod: 'cash',
        createdByUid: strLimitUid,
        createdByName: 'Legacy Str Limit',
        createdAt: nowIso,
      })
    );
    await assertFails(
      setDoc(doc(strLimitDb, 'businesses', BIZ_ID, 'transactions', 'tx_str_lim_exp'), {
        txNumber: 'AP-261230-STRLM2',
        businessId: BIZ_ID,
        type: 'expense',
        status: 'confirmed',
        amount: 20_000,
        date: nowIso,
        category: 'Siyoh',
        paymentMethod: 'cash',
        createdByUid: strLimitUid,
        createdByName: 'Legacy Str Limit',
        createdAt: nowIso,
      })
    );
  });

  it('covers super_admin edit/cancel, cross-business isolation, active:false, wrong businessId, duplicate idempotencyKey, optional telegramUsername, legacy missing paymentMethod cancel, and atomic rollback on rejected auditLogs', async () => {
    const nowIso = '2026-12-30T12:00:00.000Z';
    const OTHER_BIZ_ID = 'other_owner_uid';
    const INACTIVE_UID = 'inactive_boss_uid';

    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      // Separate business for cross-business isolation checks
      await setDoc(doc(db, 'businesses', OTHER_BIZ_ID), {
        name: 'Other Print',
        ownerId: OTHER_BIZ_ID,
        openingCashBalance: 0,
        openingBankBalance: 0,
        createdAt: nowIso,
        updatedAt: nowIso,
      });
      await setDoc(doc(db, 'businesses', OTHER_BIZ_ID, 'transactions', 'tx_other_1'), {
        txNumber: 'OP-261230-000001',
        businessId: OTHER_BIZ_ID,
        type: 'income',
        status: 'confirmed',
        amount: 50_000,
        date: nowIso,
        category: 'Print',
        paymentMethod: 'cash',
        createdByUid: OTHER_BIZ_ID,
        createdByName: 'Other Owner',
        createdAt: nowIso,
      });
      // Explicit active: false member
      await setDoc(doc(db, 'businesses', BIZ_ID, 'members', INACTIVE_UID), {
        uid: INACTIVE_UID,
        username: 'inactiveboss',
        displayName: 'Inactive Boss',
        role: 'boss',
        canAddTransactions: true,
        maxExpenseAmount: 500_000,
        active: false,
      });
      // Legacy confirmed tx WITHOUT paymentMethod
      await setDoc(doc(db, 'businesses', BIZ_ID, 'transactions', 'tx_legacy_no_pm'), {
        txNumber: 'AP-240101-LEGACY',
        businessId: BIZ_ID,
        type: 'income',
        status: 'confirmed',
        amount: 75_000,
        date: '2024-01-01T10:00:00.000Z',
        category: 'Banner',
        createdByUid: OWNER_UID,
        createdByName: 'Owner',
        createdAt: '2024-01-01T10:00:00.000Z',
      });
      // Pre-existing idempotency key
      await setDoc(doc(db, 'businesses', BIZ_ID, 'idempotencyKeys', 'idem_existing_1'), {
        key: 'idem_existing_1',
        businessId: BIZ_ID,
        transactionId: 'tx_emp1',
        actorUid: OWNER_UID,
        operationType: 'transaction_create',
        createdAt: nowIso,
      });
    });

    const ownerDb = testEnv.authenticatedContext(OWNER_UID).firestore();
    const empDb = testEnv.authenticatedContext(EMP_UID).firestore();
    const bossDb = testEnv.authenticatedContext(BOSS_UID).firestore();
    const inactiveDb = testEnv.authenticatedContext(INACTIVE_UID).firestore();

    // 1. super_admin edit & cancel confirmed tx
    await assertSucceeds(
      setDoc(doc(ownerDb, 'businesses', BIZ_ID, 'transactions', 'tx_sa_cycle'), {
        txNumber: 'AP-261230-SAC001',
        businessId: BIZ_ID,
        type: 'income',
        status: 'confirmed',
        amount: 100_000,
        date: nowIso,
        category: 'Banner',
        paymentMethod: 'cash',
        createdByUid: OWNER_UID,
        createdByName: 'Owner',
        createdAt: nowIso,
      })
    );
    await assertSucceeds(
      updateDoc(doc(ownerDb, 'businesses', BIZ_ID, 'transactions', 'tx_sa_cycle'), {
        amount: 125_000,
        paymentMethod: 'card',
        updatedAt: nowIso,
        updatedByUid: OWNER_UID,
        updatedByName: 'Owner',
      })
    );
    await assertSucceeds(
      updateDoc(doc(ownerDb, 'businesses', BIZ_ID, 'transactions', 'tx_sa_cycle'), {
        status: 'cancelled',
        cancelledReason: 'Super admin test cancel',
        cancelledAt: nowIso,
        cancelledByUid: OWNER_UID,
        cancelledByName: 'Owner',
      })
    );

    // 2. Cross-business isolation: members of BIZ_ID cannot read/write OTHER_BIZ_ID
    await assertFails(getDoc(doc(empDb, 'businesses', OTHER_BIZ_ID)));
    await assertFails(getDocs(collection(empDb, 'businesses', OTHER_BIZ_ID, 'transactions')));
    await assertFails(getDocs(collection(bossDb, 'businesses', OTHER_BIZ_ID, 'transactions')));
    await assertFails(
      setDoc(doc(bossDb, 'businesses', OTHER_BIZ_ID, 'transactions', 'tx_cross_write'), {
        txNumber: 'AP-261230-CROSS1',
        businessId: OTHER_BIZ_ID,
        type: 'income',
        status: 'confirmed',
        amount: 10_000,
        date: nowIso,
        category: 'Banner',
        paymentMethod: 'cash',
        createdByUid: BOSS_UID,
        createdByName: 'Boss',
        createdAt: nowIso,
      })
    );

    // 3. active: false member blocked on customer, income, expense
    await assertFails(
      setDoc(doc(inactiveDb, 'businesses', BIZ_ID, 'customers', 'cust_inactive'), {
        businessId: BIZ_ID,
        name: 'Blocked Inactive',
        phone: '+998 90 999 88 77',
        createdByUid: INACTIVE_UID,
        createdAt: nowIso,
      })
    );
    await assertFails(
      setDoc(doc(inactiveDb, 'businesses', BIZ_ID, 'transactions', 'tx_inactive_inc'), {
        txNumber: 'AP-261230-INACT1',
        businessId: BIZ_ID,
        type: 'income',
        status: 'confirmed',
        amount: 10_000,
        date: nowIso,
        category: 'Banner',
        paymentMethod: 'cash',
        createdByUid: INACTIVE_UID,
        createdByName: 'Inactive Boss',
        createdAt: nowIso,
      })
    );
    await assertFails(
      setDoc(doc(inactiveDb, 'businesses', BIZ_ID, 'transactions', 'tx_inactive_exp'), {
        txNumber: 'AP-261230-INACT2',
        businessId: BIZ_ID,
        type: 'expense',
        status: 'confirmed',
        amount: 10_000,
        date: nowIso,
        category: 'Siyoh',
        paymentMethod: 'cash',
        createdByUid: INACTIVE_UID,
        createdByName: 'Inactive Boss',
        createdAt: nowIso,
      })
    );

    // 4. Wrong businessId inside payload denied
    await assertFails(
      setDoc(doc(ownerDb, 'businesses', BIZ_ID, 'transactions', 'tx_wrong_biz'), {
        txNumber: 'AP-261230-WBIZ01',
        businessId: OTHER_BIZ_ID,
        type: 'income',
        status: 'confirmed',
        amount: 10_000,
        date: nowIso,
        category: 'Banner',
        paymentMethod: 'cash',
        createdByUid: OWNER_UID,
        createdByName: 'Owner',
        createdAt: nowIso,
      })
    );
    await assertFails(
      setDoc(doc(bossDb, 'businesses', BIZ_ID, 'customers', 'cust_wrong_biz'), {
        businessId: OTHER_BIZ_ID,
        name: 'Wrong Biz Client',
        phone: '+998 90 333 22 11',
        createdByUid: BOSS_UID,
        createdAt: nowIso,
      })
    );

    // 5. Duplicate idempotencyKey overwrite/update denied
    await assertFails(
      setDoc(doc(ownerDb, 'businesses', BIZ_ID, 'idempotencyKeys', 'idem_existing_1'), {
        key: 'idem_existing_1',
        businessId: BIZ_ID,
        transactionId: 'tx_tampered',
        actorUid: OWNER_UID,
        operationType: 'transaction_create',
        createdAt: nowIso,
      })
    );
    await assertFails(
      updateDoc(doc(ownerDb, 'businesses', BIZ_ID, 'idempotencyKeys', 'idem_existing_1'), {
        transactionId: 'tx_tampered',
      })
    );

    // 6. Customer without optional telegramUsername succeeds
    await assertSucceeds(
      setDoc(doc(bossDb, 'businesses', BIZ_ID, 'customers', 'cust_no_tg'), {
        businessId: BIZ_ID,
        name: 'No Telegram Client',
        phone: '+998 91 444 55 66',
        note: '',
        totalDebt: 0,
        totalPaid: 0,
        debtBalance: 0,
        debtEntryCount: 0,
        createdByUid: BOSS_UID,
        createdAt: nowIso,
        updatedAt: nowIso,
      })
    );

    // 7. Legacy tx missing paymentMethod can be cancelled while keeping paymentMethod absent/untouched
    await assertSucceeds(
      updateDoc(doc(ownerDb, 'businesses', BIZ_ID, 'transactions', 'tx_legacy_no_pm'), {
        status: 'cancelled',
        cancelledReason: 'Legacy cancel without pm',
        cancelledAt: nowIso,
        cancelledByUid: OWNER_UID,
        cancelledByName: 'Owner',
      })
    );
    const legSnap = await getDoc(doc(ownerDb, 'businesses', BIZ_ID, 'transactions', 'tx_legacy_no_pm'));
    if (!legSnap.exists() || 'paymentMethod' in (legSnap.data() || {})) {
      throw new Error('Legacy transaction paymentMethod should remain untouched on cancel');
    }

    // 8. Rejected auditLogs write inside runTransaction aborts atomically (NO orphan tx or idempotencyKey)
    const orphanTxRef = doc(bossDb, 'businesses', BIZ_ID, 'transactions', 'tx_atomic_abort');
    const orphanIdemRef = doc(bossDb, 'businesses', BIZ_ID, 'idempotencyKeys', 'idem_atomic_abort');
    const badAuditRef = doc(bossDb, 'businesses', BIZ_ID, 'auditLogs', 'aud_atomic_abort');

    await assertFails(
      runTransaction(bossDb, async (txn) => {
        await txn.get(orphanIdemRef);
        txn.set(orphanTxRef, {
          txNumber: 'AP-261230-ABORT1',
          businessId: BIZ_ID,
          type: 'income',
          status: 'confirmed',
          amount: 55_000,
          date: nowIso,
          category: 'Banner',
          paymentMethod: 'cash',
          createdByUid: BOSS_UID,
          createdByName: 'Boss',
          createdAt: nowIso,
        });
        txn.set(orphanIdemRef, {
          key: 'idem_atomic_abort',
          businessId: BIZ_ID,
          transactionId: 'tx_atomic_abort',
          actorUid: BOSS_UID,
          operationType: 'transaction_create',
          createdAt: nowIso,
        });
        // Intentionally spoof actorRole to 'super_admin' so auditLogs rule rejects the write
        txn.set(badAuditRef, {
          businessId: BIZ_ID,
          actorUid: BOSS_UID,
          actorName: 'Boss',
          actorRole: 'super_admin',
          action: 'transaction_created',
          targetType: 'transaction',
          targetId: 'tx_atomic_abort',
          createdAt: nowIso,
        });
      })
    );

    const [txCheck, idemCheck] = await Promise.all([
      getDoc(orphanTxRef),
      getDoc(orphanIdemRef),
    ]);
    if (txCheck.exists() || idemCheck.exists()) {
      throw new Error('Atomic rollback failed: orphan transaction or idempotencyKey persisted');
    }
  });

  it('allows transfer for super_admin and boss, blocks employee and same-account transfer', async () => {
    const nowIso = '2026-12-30T13:00:00.000Z';
    const ownerDb = testEnv.authenticatedContext(OWNER_UID).firestore();
    const bossDb = testEnv.authenticatedContext(BOSS_UID).firestore();
    const empDb = testEnv.authenticatedContext(EMP_UID).firestore();

    await assertSucceeds(
      setDoc(doc(ownerDb, 'businesses', BIZ_ID, 'transactions', 'tx_tr_owner'), {
        txNumber: 'AP-261230-TROWN1',
        businessId: BIZ_ID,
        type: 'transfer',
        status: 'confirmed',
        amount: 200_000,
        date: nowIso,
        category: "Ichki o'tkazma",
        paymentMethod: 'cash',
        toPaymentMethod: 'card',
        createdByUid: OWNER_UID,
        createdByName: 'Owner',
        createdAt: nowIso,
      })
    );
    await assertSucceeds(
      setDoc(doc(bossDb, 'businesses', BIZ_ID, 'transactions', 'tx_tr_boss'), {
        txNumber: 'AP-261230-TRBOS1',
        businessId: BIZ_ID,
        type: 'transfer',
        status: 'confirmed',
        amount: 100_000,
        date: nowIso,
        category: "Ichki o'tkazma",
        paymentMethod: 'card',
        toPaymentMethod: 'cash',
        createdByUid: BOSS_UID,
        createdByName: 'Boss',
        createdAt: nowIso,
      })
    );
    // Same account transfer MUST fail
    await assertFails(
      setDoc(doc(ownerDb, 'businesses', BIZ_ID, 'transactions', 'tx_tr_same'), {
        txNumber: 'AP-261230-TRSAM1',
        businessId: BIZ_ID,
        type: 'transfer',
        status: 'confirmed',
        amount: 50_000,
        date: nowIso,
        category: "Ichki o'tkazma",
        paymentMethod: 'cash',
        toPaymentMethod: 'cash',
        createdByUid: OWNER_UID,
        createdByName: 'Owner',
        createdAt: nowIso,
      })
    );
    // Employee CANNOT transfer
    await assertFails(
      setDoc(doc(empDb, 'businesses', BIZ_ID, 'transactions', 'tx_tr_emp'), {
        txNumber: 'AP-261230-TREMP1',
        businessId: BIZ_ID,
        type: 'transfer',
        status: 'confirmed',
        amount: 50_000,
        date: nowIso,
        category: "Ichki o'tkazma",
        paymentMethod: 'cash',
        toPaymentMethod: 'card',
        createdByUid: EMP_UID,
        createdByName: 'Employee 1',
        createdAt: nowIso,
      })
    );
  });

  it('prevents arbitrary customer debt tampering and enforces linked atomic debt add, pay, and cancel', async () => {
    const nowIso = '2026-12-30T13:30:00.000Z';
    const dayKey = '2026-12-30';
    const ownerDb = testEnv.authenticatedContext(OWNER_UID).firestore();
    const bossDb = testEnv.authenticatedContext(BOSS_UID).firestore();
    const empDb = testEnv.authenticatedContext(EMP_UID).firestore();

    // Seed an existing confirmed debt entry for replay check
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'businesses', BIZ_ID, 'customers', 'cust_1', 'debtEntries', 'entry_old_1'), {
        businessId: BIZ_ID,
        customerId: 'cust_1',
        type: 'debt',
        status: 'confirmed',
        amount: 300_000,
        date: nowIso,
        createdByUid: OWNER_UID,
        createdByName: 'Owner',
        createdAt: nowIso,
      });
    });

    // 1. Creating a customer with fabricated non-zero initial debt MUST fail
    await assertFails(
      setDoc(doc(bossDb, 'businesses', BIZ_ID, 'customers', 'cust_fake_debt'), {
        businessId: BIZ_ID,
        name: 'Fake Debt Client',
        phone: '+998 90 123 45 67',
        totalDebt: 500_000,
        totalPaid: 0,
        debtBalance: 500_000,
        debtEntryCount: 1,
        createdByUid: BOSS_UID,
        createdAt: nowIso,
      })
    );

    // 2. Boss arbitrary debt aggregate update WITHOUT linked debtEntry MUST fail
    await assertFails(
      updateDoc(doc(bossDb, 'businesses', BIZ_ID, 'customers', 'cust_1'), {
        totalDebt: 0,
        totalPaid: 0,
        debtBalance: 0,
        debtEntryCount: 0,
        updatedAt: nowIso,
      })
    );
    // Replaying an already-existing debtEntry MUST fail
    await assertFails(
      updateDoc(doc(bossDb, 'businesses', BIZ_ID, 'customers', 'cust_1'), {
        totalDebt: 600_000,
        totalPaid: 100_000,
        debtBalance: 500_000,
        debtEntryCount: 3,
        lastDebtEntryId: 'entry_old_1',
        updatedAt: nowIso,
      })
    );

    // 3. Boss atomic debt entry with WRONG arithmetic delta MUST fail
    await assertFails(
      runTransaction(bossDb, async (txn) => {
        const custRef = doc(bossDb, 'businesses', BIZ_ID, 'customers', 'cust_1');
        const entryRef = doc(bossDb, 'businesses', BIZ_ID, 'customers', 'cust_1', 'debtEntries', 'entry_bad_math');
        txn.set(entryRef, {
          businessId: BIZ_ID,
          customerId: 'cust_1',
          type: 'debt',
          status: 'confirmed',
          amount: 100_000,
          date: nowIso,
          createdByUid: BOSS_UID,
          createdByName: 'Boss',
          createdAt: nowIso,
        });
        txn.update(custRef, {
          totalDebt: 300_000, // wrong: should be 400_000
          totalPaid: 100_000,
          debtBalance: 200_000, // wrong: should be 300_000
          debtEntryCount: 3,
          lastDebtEntryId: 'entry_bad_math',
          updatedAt: nowIso,
        });
      })
    );

    // 4. Boss atomic DEBT ADD (matching delta) SUCCEEDS
    await assertSucceeds(
      runTransaction(bossDb, async (txn) => {
        const custRef = doc(bossDb, 'businesses', BIZ_ID, 'customers', 'cust_1');
        const entryRef = doc(bossDb, 'businesses', BIZ_ID, 'customers', 'cust_1', 'debtEntries', 'entry_debt_ok');
        const idemRef = doc(bossDb, 'businesses', BIZ_ID, 'idempotencyKeys', 'idem_debt_ok');
        const auditRef = doc(bossDb, 'businesses', BIZ_ID, 'auditLogs', 'aud_debt_ok');
        await txn.get(custRef);
        await txn.get(idemRef);
        txn.set(entryRef, {
          businessId: BIZ_ID,
          customerId: 'cust_1',
          type: 'debt',
          status: 'confirmed',
          amount: 100_000,
          date: nowIso,
          description: 'Yangi qarz',
          createdByUid: BOSS_UID,
          createdByName: 'Boss',
          createdAt: nowIso,
          idempotencyKey: 'idem_debt_ok',
        });
        txn.update(custRef, {
          totalDebt: 400_000,
          totalPaid: 100_000,
          debtBalance: 300_000,
          debtEntryCount: 3,
          lastDebtEntryId: 'entry_debt_ok',
          updatedAt: nowIso,
        });
        txn.set(idemRef, {
          key: 'idem_debt_ok',
          businessId: BIZ_ID,
          transactionId: 'entry_debt_ok',
          actorUid: BOSS_UID,
          operationType: 'customer_debt',
          createdAt: nowIso,
        });
        txn.set(auditRef, {
          businessId: BIZ_ID,
          actorUid: BOSS_UID,
          actorName: 'Boss',
          actorRole: 'boss',
          action: 'customer_debt_added',
          targetType: 'customer',
          targetId: 'cust_1',
          metadata: { entryId: 'entry_debt_ok', amount: 100_000 },
          createdAt: nowIso,
        });
      })
    );

    // 5. Boss atomic DEBT PAYMENT (with linked income tx + ledger + dailySummary + idempotency + auditLog) SUCCEEDS
    await assertSucceeds(
      runTransaction(bossDb, async (txn) => {
        const custRef = doc(bossDb, 'businesses', BIZ_ID, 'customers', 'cust_1');
        const entryRef = doc(bossDb, 'businesses', BIZ_ID, 'customers', 'cust_1', 'debtEntries', 'entry_pay_ok');
        const txRef = doc(bossDb, 'businesses', BIZ_ID, 'transactions', 'tx_debt_pay_ok');
        const ledgerRef = doc(bossDb, 'businesses', BIZ_ID, 'meta', 'ledger');
        const dailyRef = doc(bossDb, 'businesses', BIZ_ID, 'dailySummaries', dayKey);
        const idemRef = doc(bossDb, 'businesses', BIZ_ID, 'idempotencyKeys', 'idem_pay_ok');
        const auditRef = doc(bossDb, 'businesses', BIZ_ID, 'auditLogs', 'aud_pay_ok');

        const [custSnap, ledgerSnap, dailySnap] = await Promise.all([
          txn.get(custRef),
          txn.get(ledgerRef),
          txn.get(dailyRef),
        ]);
        await txn.get(idemRef);
        const ld = ledgerSnap.data() || {};
        const dd = dailySnap.exists() ? dailySnap.data() : {};
        const cd = custSnap.data() || {};

        txn.set(txRef, {
          txNumber: 'AP-261230-DPAY01',
          businessId: BIZ_ID,
          type: 'income',
          status: 'confirmed',
          amount: 150_000,
          date: nowIso,
          category: "Qarz to'lovi",
          paymentMethod: 'cash',
          customerId: 'cust_1',
          customerName: 'Mega Stroy',
          description: "Qarz to'lovi — Mega Stroy",
          createdByUid: BOSS_UID,
          createdByName: 'Boss',
          createdAt: nowIso,
        });
        txn.set(ledgerRef, {
          schemaVersion: 1,
          businessId: BIZ_ID,
          totalIncome: (ld.totalIncome || 0) + 150_000,
          totalExpense: ld.totalExpense || 0,
          cashIncome: (ld.cashIncome || 0) + 150_000,
          cashExpense: ld.cashExpense || 0,
          cashTransferIn: ld.cashTransferIn || 0,
          cashTransferOut: ld.cashTransferOut || 0,
          bankIncome: ld.bankIncome || 0,
          bankExpense: ld.bankExpense || 0,
          bankTransferIn: ld.bankTransferIn || 0,
          bankTransferOut: ld.bankTransferOut || 0,
          confirmedCount: (ld.confirmedCount || 0) + 1,
          cancelledCount: ld.cancelledCount || 0,
          totalCount: (ld.totalCount || 0) + 1,
          updatedAt: nowIso,
          lastTxId: 'tx_debt_pay_ok',
        });
        txn.set(dailyRef, {
          businessId: BIZ_ID,
          dateKey: dayKey,
          totalIncome: (dd.totalIncome || 0) + 150_000,
          totalExpense: dd.totalExpense || 0,
          cashIncome: (dd.cashIncome || 0) + 150_000,
          cashExpense: dd.cashExpense || 0,
          bankIncome: dd.bankIncome || 0,
          bankExpense: dd.bankExpense || 0,
          cashTransferIn: dd.cashTransferIn || 0,
          cashTransferOut: dd.cashTransferOut || 0,
          bankTransferIn: dd.bankTransferIn || 0,
          bankTransferOut: dd.bankTransferOut || 0,
          confirmedCount: (dd.confirmedCount || 0) + 1,
          cancelledCount: dd.cancelledCount || 0,
          updatedAt: nowIso,
        });
        txn.set(entryRef, {
          businessId: BIZ_ID,
          customerId: 'cust_1',
          type: 'payment',
          status: 'confirmed',
          amount: 150_000,
          paymentMethod: 'cash',
          linkedTransactionId: 'tx_debt_pay_ok',
          linkedTxNumber: 'AP-261230-DPAY01',
          date: nowIso,
          description: "Qarz to'lovi",
          createdByUid: BOSS_UID,
          createdByName: 'Boss',
          createdAt: nowIso,
          idempotencyKey: 'idem_pay_ok',
        });
        txn.update(custRef, {
          totalDebt: cd.totalDebt,
          totalPaid: cd.totalPaid + 150_000,
          debtBalance: cd.debtBalance - 150_000,
          debtEntryCount: cd.debtEntryCount + 1,
          lastDebtEntryId: 'entry_pay_ok',
          updatedAt: nowIso,
        });
        txn.set(idemRef, {
          key: 'idem_pay_ok',
          businessId: BIZ_ID,
          transactionId: 'entry_pay_ok',
          actorUid: BOSS_UID,
          operationType: 'customer_debt',
          createdAt: nowIso,
        });
        txn.set(auditRef, {
          businessId: BIZ_ID,
          actorUid: BOSS_UID,
          actorName: 'Boss',
          actorRole: 'boss',
          action: 'customer_payment_recorded',
          targetType: 'customer',
          targetId: 'cust_1',
          metadata: { entryId: 'entry_pay_ok', amount: 150_000 },
          createdAt: nowIso,
        });
      })
    );

    // 6. Employee CANNOT create debt entry
    await assertFails(
      setDoc(doc(empDb, 'businesses', BIZ_ID, 'customers', 'cust_1', 'debtEntries', 'entry_emp_bad'), {
        businessId: BIZ_ID,
        customerId: 'cust_1',
        type: 'debt',
        status: 'confirmed',
        amount: 10_000,
        date: nowIso,
        createdByUid: EMP_UID,
        createdByName: 'Employee 1',
        createdAt: nowIso,
      })
    );

    // 7. Boss CANNOT cancel debt entry; Super Admin CAN atomically cancel debt entry
    await assertFails(
      runTransaction(bossDb, async (txn) => {
        const custRef = doc(bossDb, 'businesses', BIZ_ID, 'customers', 'cust_1');
        const entryRef = doc(bossDb, 'businesses', BIZ_ID, 'customers', 'cust_1', 'debtEntries', 'entry_debt_ok');
        txn.update(entryRef, {
          status: 'cancelled',
          cancelledReason: 'Boss try cancel',
          cancelledAt: nowIso,
          cancelledByUid: BOSS_UID,
          cancelledByName: 'Boss',
        });
        txn.update(custRef, {
          totalDebt: 300_000,
          totalPaid: 250_000,
          debtBalance: 50_000,
          lastDebtEntryId: 'entry_debt_ok',
          updatedAt: nowIso,
        });
      })
    );
    await assertSucceeds(
      runTransaction(ownerDb, async (txn) => {
        const custRef = doc(ownerDb, 'businesses', BIZ_ID, 'customers', 'cust_1');
        const entryRef = doc(ownerDb, 'businesses', BIZ_ID, 'customers', 'cust_1', 'debtEntries', 'entry_debt_ok');
        const auditRef = doc(ownerDb, 'businesses', BIZ_ID, 'auditLogs', 'aud_debt_cancel');
        await txn.get(custRef);
        await txn.get(entryRef);
        txn.update(entryRef, {
          status: 'cancelled',
          cancelledReason: 'Super Admin bekor qildi',
          cancelledAt: nowIso,
          cancelledByUid: OWNER_UID,
          cancelledByName: 'Owner',
        });
        txn.update(custRef, {
          totalDebt: 300_000,
          totalPaid: 250_000,
          debtBalance: 50_000,
          lastDebtEntryId: 'entry_debt_ok',
          updatedAt: nowIso,
        });
        txn.set(auditRef, {
          businessId: BIZ_ID,
          actorUid: OWNER_UID,
          actorName: 'Owner',
          actorRole: 'super_admin',
          action: 'customer_debt_cancelled',
          targetType: 'customer',
          targetId: 'cust_1',
          metadata: { entryId: 'entry_debt_ok', reason: 'Super Admin bekor qildi' },
          createdAt: nowIso,
        });
      })
    );

    // 8. Boss profile-only update still succeeds
    await assertSucceeds(
      updateDoc(doc(bossDb, 'businesses', BIZ_ID, 'customers', 'cust_1'), {
        note: 'VIP mijoz',
        updatedAt: nowIso,
      })
    );
  });

  it('hardens first-time system/config bootstrap against hijacked businessId', async () => {
    await testEnv.clearFirestore();
    const nowIso = '2026-12-30T14:00:00.000Z';
    const firstUserDb = testEnv.authenticatedContext('first_owner_uid').firestore();

    // Mismatched businessId != request.auth.uid MUST fail
    await assertFails(
      setDoc(doc(firstUserDb, 'system', 'config'), {
        businessId: 'someone_else_biz',
        primaryAdminUid: 'first_owner_uid',
        initializedAt: nowIso,
      })
    );
    // Matching businessId == request.auth.uid and valid ISO date SUCCEEDS
    await assertSucceeds(
      setDoc(doc(firstUserDb, 'system', 'config'), {
        businessId: 'first_owner_uid',
        primaryAdminUid: 'first_owner_uid',
        initializedAt: nowIso,
      })
    );
    // Overwriting existing system/config MUST fail
    await assertFails(
      setDoc(doc(firstUserDb, 'system', 'config'), {
        businessId: 'first_owner_uid',
        primaryAdminUid: 'first_owner_uid',
        initializedAt: nowIso,
      })
    );
  });

  it('enforces isolation for employeeReports, notifications, and blocks member/user role escalation', async () => {
    const nowIso = '2026-12-30T14:30:00.000Z';
    const empDb = testEnv.authenticatedContext(EMP_UID).firestore();
    const emp2Db = testEnv.authenticatedContext(EMP2_UID).firestore();
    const bossDb = testEnv.authenticatedContext(BOSS_UID).firestore();

    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, 'users', EMP_UID), {
        businessId: BIZ_ID,
        username: 'emp1',
        displayName: 'Employee 1',
        role: 'employee',
        active: true,
        mustChangePassword: false,
        currency: 'UZS',
      });
      await setDoc(doc(db, 'businesses', BIZ_ID, 'employeeReports', 'rep_emp1'), {
        businessId: BIZ_ID,
        employeeUid: EMP_UID,
        employeeName: 'Employee 1',
        date: '2026-12-30',
        completedWork: 'Banner chop etildi',
        status: 'yangi',
        createdAt: nowIso,
      });
      await setDoc(doc(db, 'businesses', BIZ_ID, 'notifications', 'notif_emp2'), {
        businessId: BIZ_ID,
        title: 'Private Notice',
        message: 'Only for emp2',
        target: EMP2_UID,
        senderUid: BOSS_UID,
        senderName: 'Boss',
        senderRole: 'boss',
        createdAt: nowIso,
      });
    });

    // Employee 1 can read own report, CANNOT read Employee 2's notification, CANNOT approve own report or send announcement
    await assertSucceeds(getDoc(doc(empDb, 'businesses', BIZ_ID, 'employeeReports', 'rep_emp1')));
    await assertFails(getDoc(doc(emp2Db, 'businesses', BIZ_ID, 'employeeReports', 'rep_emp1')));
    await assertFails(getDoc(doc(empDb, 'businesses', BIZ_ID, 'notifications', 'notif_emp2')));
    await assertSucceeds(getDoc(doc(emp2Db, 'businesses', BIZ_ID, 'notifications', 'notif_emp2')));
    await assertFails(
      updateDoc(doc(empDb, 'businesses', BIZ_ID, 'employeeReports', 'rep_emp1'), {
        status: 'tasdiqlandi',
        reviewedByUid: EMP_UID,
        reviewedAt: nowIso,
      })
    );
    await assertSucceeds(
      updateDoc(doc(bossDb, 'businesses', BIZ_ID, 'employeeReports', 'rep_emp1'), {
        status: 'tasdiqlandi',
        reviewedByUid: BOSS_UID,
        reviewedByName: 'Boss',
        reviewedAt: nowIso,
        updatedAt: nowIso,
      })
    );
    await assertFails(
      setDoc(doc(empDb, 'businesses', BIZ_ID, 'notifications', 'notif_emp_spam'), {
        businessId: BIZ_ID,
        title: 'Spam',
        message: 'Unauthorized',
        target: 'all',
        senderUid: EMP_UID,
        createdAt: nowIso,
      })
    );

    // Self-escalation on users/{uid} and members/{uid} MUST fail
    await assertFails(updateDoc(doc(empDb, 'users', EMP_UID), { role: 'super_admin' }));
    await assertFails(updateDoc(doc(empDb, 'businesses', BIZ_ID, 'members', EMP_UID), { role: 'boss' }));
    await assertFails(updateDoc(doc(empDb, 'businesses', BIZ_ID, 'members', EMP2_UID), { canAddTransactions: true }));
    await assertFails(updateDoc(doc(bossDb, 'businesses', BIZ_ID, 'members', BOSS_UID), { maxExpenseAmount: 0 }));
    await assertFails(updateDoc(doc(bossDb, 'businesses', BIZ_ID, 'members', EMP_UID), { role: 'boss' }));
  });
});
