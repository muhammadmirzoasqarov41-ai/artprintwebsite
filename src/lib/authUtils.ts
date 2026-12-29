import type { UserRole } from '@/types';

const INTERNAL_AUTH_DOMAIN = 'artprint.local';

export function normalizeUsername(input: string): string {
  return input.trim().toLowerCase();
}

export function isValidUsername(input: string): boolean {
  const u = normalizeUsername(input);
  return /^[a-z0-9._-]{3,32}$/.test(u);
}

/**
 * Deterministic mapping from unique username to internal Firebase Auth email.
 * Prevents unauthenticated username enumeration against Firestore.
 */
export function usernameToAuthEmail(input: string): string {
  const u = normalizeUsername(input);
  return `${u}@${INTERNAL_AUTH_DOMAIN}`;
}

export function isValidPassword(password: string): boolean {
  return password.length >= 8;
}

export function normalizeRole(raw: unknown, isOwner = false): UserRole {
  if (isOwner) return 'super_admin';
  if (raw === 'super_admin' || raw === 'admin') return 'super_admin';
  if (raw === 'boss' || raw === 'cashier') return 'boss';
  return 'employee';
}

export function getRolePermissions(role: UserRole, canAddFlag = false) {
  const isSuperAdmin = role === 'super_admin';
  const isBoss = role === 'boss';
  const isEmployee = role === 'employee';
  const isBossOrAdmin = isSuperAdmin || isBoss;

  return {
    isSuperAdmin,
    isBoss,
    isEmployee,
    isBossOrAdmin,
    // All active members see full transaction list, reports, and balances
    canViewFullFinance: true,
    // Customer directory, staff PII, settings, roles, and audit logs remain restricted
    canViewCustomers: isBossOrAdmin,
    canManageUsers: isBossOrAdmin,
    canCreateBossOrAdmin: isSuperAdmin,
    canManageSettings: isSuperAdmin,
    canViewAuditLogs: isSuperAdmin,
    canCancelTransaction: isBossOrAdmin || Boolean(canAddFlag),
    canEditTransaction: isBossOrAdmin || Boolean(canAddFlag),
    canAddIncome: isBossOrAdmin || Boolean(canAddFlag),
    canAddExpense: isBossOrAdmin || Boolean(canAddFlag),
    canAddTransfer: isBossOrAdmin,
    canReviewReports: isBossOrAdmin,
    canSendAnnouncements: isBossOrAdmin,
  };
}

export function mapAuthErrorUz(code?: string): string {
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
    case 'auth/invalid-email':
      return "Login yoki parol noto'g'ri.";
    case 'auth/too-many-requests':
      return "Juda ko'p muvaffaqiyatsiz urinish. Birozdan so'ng qayta urinib ko'ring.";
    case 'auth/user-disabled':
      return "Bu hisob vaqtincha bloklangan. Administrator bilan bog'laning.";
    case 'auth/email-already-in-use':
      return 'Bu foydalanuvchi nomi allaqachon band.';
    case 'auth/weak-password':
      return "Parol juda oddiy. Kamida 8 ta belgidan iborat kuchli parol tanlang.";
    case 'auth/requires-recent-login':
      return "Xavfsizlik uchun tizimdan chiqib, qayta kiring va yana urinib ko'ring.";
    default:
      return "Autentifikatsiya xatoligi yuz berdi. Qayta urinib ko'ring.";
  }
}
