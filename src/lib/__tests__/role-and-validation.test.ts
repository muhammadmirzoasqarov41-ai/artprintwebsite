import ExcelJS from 'exceljs';
import { describe, expect, it } from 'vitest';
import { compareLedgerCounters, createEmptyLedgerCounters } from '@/lib/accounting';
import { getRolePermissions, normalizeRole } from '@/lib/authUtils';
import {
  EXPECTED_FIREBASE_PROJECT_ID,
  EXPECTED_FIRESTORE_DATABASE_ID,
  validateFirestoreDatabaseConfig,
  type FirebaseClientConfig,
} from '@/lib/firebaseConfig';
import { formatFirestoreErrorUz } from '@/lib/firestoreErrors';
import {
  createLoginGuardBackend,
  LoginGuardStore,
  UpstashRedisLoginGuard,
} from '@/lib/loginGuard';

describe('role normalization and permissions matrix', () => {
  it('normalizes legacy admin -> super_admin and cashier -> boss', () => {
    expect(normalizeRole('admin')).toBe('super_admin');
    expect(normalizeRole('cashier')).toBe('boss');
    expect(normalizeRole('super_admin')).toBe('super_admin');
    expect(normalizeRole('boss')).toBe('boss');
    expect(normalizeRole('employee')).toBe('employee');
    expect(normalizeRole('unknown', true)).toBe('super_admin');
    expect(normalizeRole('unknown', false)).toBe('employee');
  });

  it('enforces strict least-privilege permissions per role', () => {
    const admin = getRolePermissions('super_admin', false);
    expect(admin.canCancelTransaction).toBe(true);
    expect(admin.canManageSettings).toBe(true);
    expect(admin.canViewAuditLogs).toBe(true);
    expect(admin.canCreateBossOrAdmin).toBe(true);

    const boss = getRolePermissions('boss', true);
    expect(boss.canViewFullFinance).toBe(true);
    expect(boss.canEditTransaction).toBe(true);
    expect(boss.canCancelTransaction).toBe(true);
    expect(boss.canManageSettings).toBe(false);
    expect(boss.canViewAuditLogs).toBe(false);
    expect(boss.canCreateBossOrAdmin).toBe(false);

    const empLocked = getRolePermissions('employee', false);
    expect(empLocked.canViewFullFinance).toBe(true);
    expect(empLocked.canViewCustomers).toBe(false);
    expect(empLocked.canManageUsers).toBe(false);
    expect(empLocked.canManageSettings).toBe(false);
    expect(empLocked.canViewAuditLogs).toBe(false);
    expect(empLocked.canAddIncome).toBe(false);
    expect(empLocked.canAddExpense).toBe(false);
    expect(empLocked.canAddTransfer).toBe(false);
    expect(empLocked.canEditTransaction).toBe(false);
    expect(empLocked.canCancelTransaction).toBe(false);

    const empAllowed = getRolePermissions('employee', true);
    expect(empAllowed.canViewFullFinance).toBe(true);
    expect(empAllowed.canAddIncome).toBe(true);
    expect(empAllowed.canAddExpense).toBe(true);
    expect(empAllowed.canEditTransaction).toBe(true);
    expect(empAllowed.canCancelTransaction).toBe(true);
    expect(empAllowed.canAddTransfer).toBe(false);
    expect(empAllowed.canViewCustomers).toBe(false);
    expect(empAllowed.canManageUsers).toBe(false);
    expect(empAllowed.canManageSettings).toBe(false);
    expect(empAllowed.canViewAuditLogs).toBe(false);
  });
});

describe('LoginGuardStore (spoof-resistant dual-layer rate limiting)', () => {
  it('blocks a single IP+username after 5 failed attempts and resets after window expires', () => {
    const store = new LoginGuardStore();
    const base = 1_700_000_000_000;

    for (let i = 0; i < 4; i += 1) {
      const res = store.evaluate('fail', 'boss1', '1.2.3.4', base + i * 1000);
      expect(res.allowed).toBe(true);
      expect(res.status).toBe(200);
    }

    const blocked = store.evaluate('fail', 'boss1', '1.2.3.4', base + 5000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.status).toBe(429);

    const checkWhileBlocked = store.evaluate('check', 'boss1', '1.2.3.4', base + 60_000);
    expect(checkWhileBlocked.allowed).toBe(false);
    expect(checkWhileBlocked.status).toBe(429);

    // After 16 minutes, lockout expires cleanly
    const afterExpiry = store.evaluate('check', 'boss1', '1.2.3.4', base + 16 * 60_000);
    expect(afterExpiry.allowed).toBe(true);
    expect(afterExpiry.status).toBe(200);
  });

  it('blocks spoofed X-Forwarded-For brute-force attacks using global per-username lockout', () => {
    const store = new LoginGuardStore({ maxAttemptsPerIpUser: 5, maxAttemptsPerUser: 12 });
    const base = 1_700_000_000_000;

    // Attacker rotates IP on every single attempt!
    for (let i = 0; i < 11; i += 1) {
      const res = store.evaluate('fail', 'admin', `10.0.0.${i + 1}`, base + i * 100);
      expect(res.allowed).toBe(true);
    }

    // 12th attempt triggers global lockout even from a brand-new IP
    const blocked = store.evaluate('fail', 'admin', '10.0.0.99', base + 2000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.status).toBe(429);

    // Reset from one IP must NOT unlock global brute-force lockout
    store.evaluate('reset', 'admin', '10.0.0.100', base + 3000);
    const stillBlocked = store.evaluate('check', 'admin', '10.0.0.101', base + 4000);
    expect(stillBlocked.allowed).toBe(false);
    expect(stillBlocked.status).toBe(429);
  });
});

describe('createLoginGuardBackend & UpstashRedisLoginGuard', () => {
  it('falls back explicitly to in_memory when env vars are missing or non-https', () => {
    expect(createLoginGuardBackend({}).mode).toBe('in_memory');
    expect(
      createLoginGuardBackend({
        UPSTASH_REDIS_REST_URL: 'http://insecure.local',
        UPSTASH_REDIS_REST_TOKEN: 'tok',
      }).mode
    ).toBe('in_memory');
    expect(
      createLoginGuardBackend({
        UPSTASH_REDIS_REST_URL: 'https://example.upstash.io',
        UPSTASH_REDIS_REST_TOKEN: 'tok',
      }).mode
    ).toBe('upstash_redis');
  });

  it('enforces dual-layer lockouts via Upstash REST pipeline and preserves global lockout on reset', async () => {
    const kv = new Map<string, string | number>();
    const ttls = new Map<string, number>();

    const mockFetch: typeof fetch = async (_url, init) => {
      const commands = JSON.parse(String(init?.body ?? '[]')) as Array<Array<string | number>>;
      const results = commands.map((cmd) => {
        const op = String(cmd[0]).toUpperCase();
        if (op === 'GET') {
          return { result: kv.get(String(cmd[1])) ?? null };
        }
        if (op === 'PTTL') {
          return { result: ttls.get(String(cmd[1])) ?? -2 };
        }
        if (op === 'INCR') {
          const key = String(cmd[1]);
          const next = Number(kv.get(key) ?? 0) + 1;
          kv.set(key, next);
          return { result: next };
        }
        if (op === 'PEXPIRE') {
          ttls.set(String(cmd[1]), Number(cmd[2]));
          return { result: 1 };
        }
        if (op === 'SET') {
          kv.set(String(cmd[1]), String(cmd[2]));
          if (cmd[3] === 'PX') ttls.set(String(cmd[1]), Number(cmd[4]));
          return { result: 'OK' };
        }
        if (op === 'DEL') {
          let removed = 0;
          for (let i = 1; i < cmd.length; i += 1) {
            const k = String(cmd[i]);
            if (kv.delete(k) || ttls.delete(k)) removed += 1;
          }
          return { result: removed };
        }
        return { error: `Unsupported op: ${op}` };
      });
      return new Response(JSON.stringify(results), { status: 200 });
    };

    const guard = new UpstashRedisLoginGuard({
      restUrl: 'https://fake.upstash.io',
      restToken: 'secret-token',
      config: { maxAttemptsPerIpUser: 2, maxAttemptsPerUser: 3, blockMs: 600_000, windowMs: 600_000 },
      fetchImpl: mockFetch,
    });

    expect((await guard.evaluate('fail', 'user1', '1.1.1.1')).allowed).toBe(true);
    const ipLocked = await guard.evaluate('fail', 'user1', '1.1.1.1');
    expect(ipLocked.allowed).toBe(false);
    expect(ipLocked.status).toBe(429);

    // 3rd failure from another IP triggers global lockout
    const globalLocked = await guard.evaluate('fail', 'user1', '2.2.2.2');
    expect(globalLocked.allowed).toBe(false);
    expect(globalLocked.status).toBe(429);

    // Reset from a different IP must not clear the global username block
    await guard.evaluate('reset', 'user1', '3.3.3.3');
    const stillBlocked = await guard.evaluate('check', 'user1', '3.3.3.3');
    expect(stillBlocked.allowed).toBe(false);
    expect(stillBlocked.status).toBe(429);
  });

  it('degrades safely to in-memory fallback when Redis throws', async () => {
    const failingFetch: typeof fetch = async () => {
      throw new Error('network down');
    };
    const guard = new UpstashRedisLoginGuard({
      restUrl: 'https://fake.upstash.io',
      restToken: 'secret-token',
      config: { maxAttemptsPerIpUser: 1, maxAttemptsPerUser: 5 },
      fetchImpl: failingFetch,
    });
    const blocked = await guard.evaluate('fail', 'boss', '9.9.9.9');
    expect(blocked.allowed).toBe(false);
    expect(blocked.status).toBe(429);
  });
});

describe('compareLedgerCounters (streaming reconciliation)', () => {
  it('returns matches=true when expected and stored counters match exactly', () => {
    const expected = { ...createEmptyLedgerCounters(), totalIncome: 500_000, cashIncome: 500_000, confirmedCount: 2, totalCount: 2 };
    const result = compareLedgerCounters(expected, { ...expected }, 2, '2026-12-29T00:00:00.000Z');
    expect(result.matches).toBe(true);
    expect(result.diffs).toHaveLength(0);
    expect(result.transactionCount).toBe(2);
  });

  it('reports exact signed diffs when counters drift', () => {
    const expected = { ...createEmptyLedgerCounters(), totalIncome: 500_000, cashIncome: 500_000, confirmedCount: 2, totalCount: 2 };
    const stored = { ...createEmptyLedgerCounters(), totalIncome: 400_000, cashIncome: 400_000, confirmedCount: 1, totalCount: 1 };
    const result = compareLedgerCounters(expected, stored, 2, '2026-12-29T00:00:00.000Z');
    expect(result.matches).toBe(false);
    expect(result.diffs.find((d) => d.field === 'totalIncome')?.delta).toBe(100_000);
    expect(result.diffs.find((d) => d.field === 'confirmedCount')?.delta).toBe(1);
  });
});

describe('ExcelJS compatibility with security overrides', () => {
  it('writes and reads back an xlsx workbook accurately', async () => {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('Hisobot');
    ws.addRow(['Tranzaksiya', 'Summa']);
    ws.addRow(['AP-261229-TEST', 1_250_000]);
    const buf = await wb.xlsx.writeBuffer();

    const wb2 = new ExcelJS.Workbook();
    await wb2.xlsx.load(buf);
    const readVal = wb2.getWorksheet('Hisobot')?.getCell('B2').value;
    expect(readVal).toBe(1_250_000);
  });
});

describe('validateFirestoreDatabaseConfig', () => {
  const baseCfg: FirebaseClientConfig = {
    projectId: EXPECTED_FIREBASE_PROJECT_ID,
    appId: '1:123:web:abc',
    apiKey: 'fake-key',
    authDomain: 'example.firebaseapp.com',
    firestoreDatabaseId: EXPECTED_FIRESTORE_DATABASE_ID,
    storageBucket: 'example.appspot.com',
    messagingSenderId: '123456',
  };

  it('accepts the exact named Firestore database for production project', () => {
    expect(() => validateFirestoreDatabaseConfig(baseCfg)).not.toThrow();
  });

  it('rejects empty, default, or (default) database IDs', () => {
    expect(() => validateFirestoreDatabaseConfig({ ...baseCfg, firestoreDatabaseId: '' })).toThrow(/default/i);
    expect(() => validateFirestoreDatabaseConfig({ ...baseCfg, firestoreDatabaseId: '(default)' })).toThrow(/default/i);
    expect(() => validateFirestoreDatabaseConfig({ ...baseCfg, firestoreDatabaseId: 'default' })).toThrow(/default/i);
  });

  it('rejects mismatched named database ID for the production project', () => {
    expect(() =>
      validateFirestoreDatabaseConfig({ ...baseCfg, firestoreDatabaseId: 'wrong-database-id' })
    ).toThrow(/mos emas/i);
  });

  it('allows a separate staging project with its own named database ID', () => {
    expect(() =>
      validateFirestoreDatabaseConfig({
        ...baseCfg,
        projectId: 'artprint-staging-project',
        firestoreDatabaseId: 'artprint-staging-db',
      })
    ).not.toThrow();
  });
});

describe('formatFirestoreErrorUz', () => {
  it('maps permission-denied to explicit cause and non-PII diagnostic context', () => {
    const genericMsg = formatFirestoreErrorUz(
      { code: 'permission-denied', message: 'Missing or insufficient permissions.' },
      'Fallback',
      {
        operation: 'income_create',
        role: 'boss',
        path: 'businesses/biz_1/transactions',
        active: true,
        hasMemberRecord: true,
        atomicCollections: ['transactions', 'idempotencyKeys', 'meta/ledger', 'dailySummaries', 'auditLogs'],
      }
    );
    expect(genericMsg).toContain('Missing or insufficient permissions');
    expect(genericMsg).toContain('income_create');
    expect(genericMsg).toContain('boss');
    expect(genericMsg).toContain(EXPECTED_FIRESTORE_DATABASE_ID);
    expect(genericMsg).toContain('idempotencyKeys');

    expect(
      formatFirestoreErrorUz(new Error('FirebaseError: Missing or insufficient permissions.'), 'Fallback', {
        operation: 'customer_create',
        role: 'employee',
        active: true,
        hasMemberRecord: true,
      })
    ).toMatch(/employee.*mijoz qo'shish taqiqlangan/i);

    expect(
      formatFirestoreErrorUz({ code: 'permission-denied' }, 'Fallback', {
        operation: 'expense_create',
        role: 'boss',
        active: true,
        hasMemberRecord: true,
        maxExpenseAmount: 500_000,
        amount: 600_000,
        txType: 'expense',
      })
    ).toMatch(/limitidan/i);

    expect(
      formatFirestoreErrorUz({ code: 'permission-denied' }, 'Fallback', {
        operation: 'income_create',
        role: 'employee',
        active: false,
        hasMemberRecord: true,
      })
    ).toMatch(/active != true/i);

    expect(
      formatFirestoreErrorUz({ code: 'unauthenticated', message: 'Unauthenticated' }, 'Fallback')
    ).toMatch(/seansi tugagan/i);
    expect(
      formatFirestoreErrorUz({ code: 'unavailable', message: 'client is offline' }, 'Fallback')
    ).toMatch(/aloqa yo'q/i);
  });

  it('preserves Uzbek domain errors and hides raw FirebaseError prefixes', () => {
    expect(
      formatFirestoreErrorUz(new Error("Summa musbat butun son bo'lishi kerak."), 'Fallback')
    ).toBe("Summa musbat butun son bo'lishi kerak.");
    expect(
      formatFirestoreErrorUz(new Error('FirebaseError: Internal failure'), 'Standart xatolik')
    ).toBe('Standart xatolik');
  });
});
