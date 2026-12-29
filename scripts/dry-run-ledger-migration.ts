/**
 * ARTPRINT CRM — Offline Dry-Run Ledger Migration & Integrity Validator
 *
 * Strictly READ-ONLY: does NOT connect to Firebase or modify production data.
 *
 * Usage:
 *   npx tsx scripts/dry-run-ledger-migration.ts <path-to-exported-transactions.json>
 *
 * Expected JSON format:
 *   Array of PosTransaction objects OR { transactions: PosTransaction[], ledger?: LedgerAggregate }
 */

import fs from 'node:fs';
import path from 'node:path';
import {
  applyDailySummaryDelta,
  computeLedgerCountersFromTransactions,
  computeTransactionDelta,
  createEmptyDailySummary,
  isValidPaymentMethod,
  ledgerDeltaToDailyDelta,
  reconcileLedgerAggregate,
} from '../src/lib/accounting';
import { MAX_SAFE_UZS } from '../src/lib/currencyUtils';
import { toTashkentDateKey } from '../src/lib/dateUtils';
import type { DailySummary, LedgerAggregate, PosTransaction } from '../src/types';

interface ExportEnvelope {
  businessId?: string;
  transactions?: PosTransaction[];
  ledger?: Partial<LedgerAggregate> | null;
}

function main() {
  const arg = process.argv[2];
  if (!arg) {
    console.error("Foydalanish: npx tsx scripts/dry-run-ledger-migration.ts <transactions-export.json>");
    process.exit(1);
  }

  const resolved = path.resolve(process.cwd(), arg);
  if (!fs.existsSync(resolved)) {
    console.error(`Fayl topilmadi: ${resolved}`);
    process.exit(1);
  }

  const raw = JSON.parse(fs.readFileSync(resolved, 'utf8')) as PosTransaction[] | ExportEnvelope;
  const transactions = Array.isArray(raw) ? raw : raw.transactions ?? [];
  const existingLedger = Array.isArray(raw) ? null : raw.ledger ?? null;
  const businessId = Array.isArray(raw) ? transactions[0]?.businessId ?? 'artprint' : raw.businessId ?? 'artprint';

  console.log('=== ARTPRINT Dry-Run Balans Migratsiya Tekshiruvi (READ-ONLY) ===');
  console.log(`Tekshirilgan fayl: ${resolved}`);
  console.log(`Jami yozuvlar soni: ${transactions.length.toLocaleString('ru-RU')}`);

  const seenTxNumbers = new Map<string, string[]>();
  const invalidRecords: Array<{ id: string; reason: string }> = [];
  const missingMethodRecords: Array<{ id: string; reason: string }> = [];
  const validForAggregation: PosTransaction[] = [];
  const dailyMap = new Map<string, DailySummary>();
  const nowIso = new Date().toISOString();

  for (const tx of transactions) {
    if (!tx || typeof tx.id !== 'string') {
      invalidRecords.push({ id: '(missing)', reason: "ID mavjud emas" });
      continue;
    }

    // Duplicate txNumber check
    if (tx.txNumber) {
      const list = seenTxNumbers.get(tx.txNumber) ?? [];
      list.push(tx.id);
      seenTxNumbers.set(tx.txNumber, list);
    }

    // Strict integer amount validation
    if (
      typeof tx.amount !== 'number' ||
      !Number.isFinite(tx.amount) ||
      !Number.isInteger(tx.amount) ||
      tx.amount <= 0 ||
      tx.amount > MAX_SAFE_UZS
    ) {
      invalidRecords.push({ id: tx.id, reason: `Noto'g'ri summa: ${String(tx.amount)}` });
      continue;
    }

    if (
      tx.type === 'transfer' &&
      (!isValidPaymentMethod(tx.toPaymentMethod) || tx.toPaymentMethod === tx.paymentMethod)
    ) {
      invalidRecords.push({ id: tx.id, reason: `Noto'g'ri transfer toPaymentMethod` });
      continue;
    }

    if (!isValidPaymentMethod(tx.paymentMethod)) {
      missingMethodRecords.push({
        id: tx.id,
        reason: `Legacy/missing paymentMethod: ${String(tx.paymentMethod)}`,
      });
    }

    validForAggregation.push(tx);
    const dayKey = toTashkentDateKey(tx.date);
    const cur = dailyMap.get(dayKey) ?? createEmptyDailySummary(businessId, dayKey, nowIso);
    const delta = computeTransactionDelta(tx);
    dailyMap.set(dayKey, applyDailySummaryDelta(cur, ledgerDeltaToDailyDelta(delta), businessId, dayKey, nowIso));
  }

  const duplicates = Array.from(seenTxNumbers.entries()).filter(([, ids]) => ids.length > 1);
  const expectedCounters = computeLedgerCountersFromTransactions(validForAggregation);
  const reconciliation = reconcileLedgerAggregate(validForAggregation, existingLedger, nowIso);

  console.log('\n--- Hisoblangan Balans Ko‘rsatkichlari ---');
  console.log(`Tasdiqlangan: ${expectedCounters.confirmedCount.toLocaleString('ru-RU')} ta`);
  console.log(`Bekor qilingan: ${expectedCounters.cancelledCount.toLocaleString('ru-RU')} ta`);
  console.log(`Jami kirim: ${expectedCounters.totalIncome.toLocaleString('ru-RU')} so'm`);
  console.log(`Jami chiqim: ${expectedCounters.totalExpense.toLocaleString('ru-RU')} so'm`);
  console.log(`To'lov turi ko'rsatilmagan (eski): ${missingMethodRecords.length.toLocaleString('ru-RU')} ta`);
  console.log(`Kunlik yig'indilar (dailySummaries) soni: ${dailyMap.size.toLocaleString('ru-RU')} kun`);

  console.log('\n--- Sifat va Xatolik Tekshiruvi ---');
  console.log(`Noto'g'ri yozuvlar: ${invalidRecords.length}`);
  if (invalidRecords.length > 0) {
    console.log(invalidRecords.slice(0, 10));
  }

  console.log(`Takroriy txNumber lar: ${duplicates.length}`);
  if (duplicates.length > 0) {
    console.log(duplicates.slice(0, 10));
  }

  if (existingLedger) {
    console.log('\n--- Mavjud /meta/ledger bilan Solishtirish ---');
    console.log(`Natija: ${reconciliation.matches ? '100% MOS' : 'TAFOVUT MAVJUD'}`);
    if (!reconciliation.matches) {
      console.log(reconciliation.diffs);
    }
  } else {
    console.log('\nEslatma: JSON ichida mavjud /meta/ledger topilmadi (dastlabki ishga tushirish uchun normal).');
  }

  console.log('\n--- Rollback Rejasi ---');
  console.log("1. Dry-run tekshiruvi tugagach, Firebase Console/CLI orqali to'liq eksport oling.");
  console.log("2. Super Admin Sozlamalar -> 'Tarixdan ishga tushirish' orqali /meta/ledger yarating.");
  console.log("3. Muammo bo'lsa, /meta/ledger va /dailySummaries ni o'chirish asosiy /transactions yozuvlariga ta'sir qilmaydi.");

  if (invalidRecords.length > 0) {
    process.exitCode = 2;
  }
}

main();
