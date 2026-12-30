import { auth } from '@/lib/firebase';
import { getFirebaseClientConfig } from '@/lib/firebaseConfig';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  code: string | null;
  operationType: OperationType;
  path: string | null;
  databaseId: string;
  projectId: string;
  authInfo: {
    userId: string | null;
    isAnonymous: boolean | null;
  };
}

export interface FirestoreDiagnosticParams {
  operation: string;
  path: string | null;
  authUid?: string | null;
  businessId?: string | null;
  role?: string | null;
  error: unknown;
  atomicPaths?: string[];
}

export function getFirestoreErrorCode(error: unknown): string | null {
  if (error && typeof error === 'object' && 'code' in error) {
    const raw = (error as { code?: unknown }).code;
    if (typeof raw === 'string' && raw.length > 0) {
      return raw;
    }
  }
  return null;
}

export function buildFirestoreErrorInfo(
  error: unknown,
  operationType: OperationType,
  path: string | null
): FirestoreErrorInfo {
  const cfg = getFirebaseClientConfig();
  return {
    error: error instanceof Error ? error.message : String(error),
    code: getFirestoreErrorCode(error),
    databaseId: cfg.firestoreDatabaseId,
    projectId: cfg.projectId,
    authInfo: {
      userId: auth?.currentUser?.uid ?? null,
      isAnonymous: auth?.currentUser?.isAnonymous ?? null,
    },
    operationType,
    path,
  };
}

/**
 * Logs strictly non-PII Firestore diagnostics (no passwords, tokens, emails, phones, or customer data).
 * Active in non-production environments and for `permission-denied` failures in production.
 */
export function logFirestoreDiagnostic(params: FirestoreDiagnosticParams): void {
  const code = getFirestoreErrorCode(params.error);
  const isDebug = process.env.NODE_ENV !== 'production';
  if (!isDebug && code !== 'permission-denied') {
    return;
  }

  const cfg = getFirebaseClientConfig();
  const message =
    params.error instanceof Error ? params.error.message : String(params.error);

  const payload: Record<string, unknown> = {
    operation: params.operation,
    path: params.path,
    projectId: cfg.projectId,
    databaseId: cfg.firestoreDatabaseId,
    authUid: params.authUid ?? auth?.currentUser?.uid ?? null,
    businessId: params.businessId ?? null,
    role: params.role ?? null,
    code,
    message,
  };
  if (params.atomicPaths && params.atomicPaths.length > 0) {
    payload.atomicPaths = params.atomicPaths;
  }

  console.error('[ARTPRINT Firestore Diagnostic]', payload);
}

export interface FirestoreErrorDisplayContext {
  operation: string;
  path?: string | null;
  role?: string | null;
  businessId?: string | null;
  active?: boolean | null;
  hasMemberRecord?: boolean | null;
  canAddTransactions?: boolean | null;
  maxExpenseAmount?: number | null;
  amount?: number | null;
  paymentMethod?: string | null;
  txType?: string | null;
  atomicCollections?: string[];
}

function explainPermissionDeniedUz(context?: FirestoreErrorDisplayContext): string {
  const cfg = getFirebaseClientConfig();
  const specificReasons: string[] = [];

  if (context) {
    if (context.hasMemberRecord === false && context.role !== 'super_admin') {
      specificReasons.push("members/{uid} hujjati topilmadi (Rules active == true talab qiladi).");
    } else if (context.active === false) {
      specificReasons.push("Foydalanuvchi faol emas (members/{uid}.active != true).");
    }

    if (context.role === 'employee' && context.operation === 'customer_create') {
      specificReasons.push("Xodim (employee) rolida mijoz qo'shish taqiqlangan (faqat boss yoki super_admin).");
    } else if (context.role === 'employee' && context.txType === 'transfer') {
      specificReasons.push("Xodim (employee) rolida o'tkazma yaratish taqiqlangan.");
    } else if (context.role === 'employee' && context.canAddTransactions === false) {
      specificReasons.push("Xodimga tranzaksiya qo'shish ruxsati berilmagan (canAddTransactions = false).");
    }

    if (
      context.role === 'boss' &&
      context.txType === 'expense' &&
      typeof context.maxExpenseAmount === 'number' &&
      context.maxExpenseAmount > 0 &&
      typeof context.amount === 'number' &&
      context.amount > context.maxExpenseAmount
    ) {
      specificReasons.push(
        `Chiqim summasi boss limitidan (${context.maxExpenseAmount.toLocaleString('ru-RU')} so'm) oshib ketdi.`
      );
    }

    if (
      (context.operation === 'income_create' ||
        context.operation === 'expense_create' ||
        context.operation === 'transfer_create') &&
      context.paymentMethod &&
      context.paymentMethod !== 'cash' &&
      context.paymentMethod !== 'card'
    ) {
      specificReasons.push(
        `To'lov turi noto'g'ri ("${context.paymentMethod}"); faqat cash yoki card ruxsat etilgan.`
      );
    }
  }

  const primaryReason =
    specificReasons.length > 0
      ? specificReasons.join(' ')
      : "Firestore Rules yozuvni rad etdi (jonli Rules eskirgan yoki members/{uid} / maydonlar mos emas).";

  const details: string[] = [];
  if (context?.operation) details.push(`Amal: ${context.operation}`);
  if (context?.role) details.push(`Rol: ${context.role}`);
  details.push(`DB: ${cfg.firestoreDatabaseId}`);
  if (context?.path) details.push(`Path: ${context.path}`);
  if (context?.atomicCollections && context.atomicCollections.length > 0) {
    details.push(`Kolleksiyalar: ${context.atomicCollections.join(', ')}`);
  }

  return `Missing or insufficient permissions — ${primaryReason} [${details.join(' | ')}]`;
}

/**
 * Formats Firestore / network errors into concise Uzbek user-facing messages
 * while preserving existing Uzbek domain validation errors and surfacing
 * non-PII causes for `permission-denied`.
 */
export function formatFirestoreErrorUz(
  error: unknown,
  fallback: string,
  context?: FirestoreErrorDisplayContext
): string {
  const code = getFirestoreErrorCode(error);
  const rawMessage =
    error instanceof Error
      ? error.message
      : error && typeof error === 'object' && 'message' in error && typeof error.message === 'string'
        ? error.message
        : '';
  const lower = rawMessage.toLowerCase();

  if (
    code === 'permission-denied' ||
    lower.includes('missing or insufficient permissions') ||
    lower.includes('permission_denied')
  ) {
    return explainPermissionDeniedUz(context);
  }
  if (code === 'unauthenticated' || lower.includes('unauthenticated')) {
    return 'Tizimga kirish seansi tugagan. Iltimos, qaytadan kiring.';
  }
  if (
    code === 'unavailable' ||
    lower.includes('client is offline') ||
    lower.includes('failed to get document because the client is offline')
  ) {
    return "Server bilan aloqa yo'q. Internet ulanishini tekshirib, qayta urinib ko'ring.";
  }
  if (code === 'deadline-exceeded') {
    return "So'rov vaqti tugadi. Iltimos, qayta urinib ko'ring.";
  }
  if (code === 'failed-precondition' || lower.includes('requires an index')) {
    return "Ma'lumotlar bazasi sozlamasi talab qilinadi. Administrator bilan bog'laning.";
  }
  if (rawMessage && !rawMessage.startsWith('FirebaseError') && !lower.startsWith('firebase:')) {
    return rawMessage;
  }
  return fallback;
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo = buildFirestoreErrorInfo(error, operationType, path);
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}
