import 'server-only';

import { cookies } from 'next/headers';
import {
  AuthorizationError,
  evaluateBusinessAccess,
  evaluatePlatformAccess,
  evaluateSupportFinancialAccess,
  type VerifiedIdentity,
} from '@/lib/saas/authz';
import {
  getServerFirebaseCapabilities,
  verifyFirebaseIdToken,
  type ServerFirebaseCapabilities,
} from '@/lib/server/firebaseAdmin';

export {
  AuthorizationError,
  evaluateBusinessAccess,
  evaluatePlatformAccess,
  evaluateSupportFinancialAccess,
};

export function extractBearerToken(request: Request): string | null {
  const header = request.headers.get('authorization') || request.headers.get('Authorization');
  if (!header) return null;
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  const token = match?.[1]?.trim();
  return token && token.length > 0 ? token : null;
}

export function getAuthSessionCookieName(): string {
  return process.env.AUTH_SESSION_COOKIE_NAME?.trim() || '__session';
}

export async function authenticateServerRequest(
  request: Request,
  options: { checkRevoked?: boolean } = {}
): Promise<VerifiedIdentity> {
  const bearer = extractBearerToken(request);
  if (!bearer) {
    throw new AuthorizationError(
      401,
      'UNAUTHENTICATED',
      'Authorization: Bearer <Firebase ID Token> header is required.'
    );
  }
  return verifyFirebaseIdToken(bearer, options);
}

export type PlatformRouteSessionStatus =
  | {
      allowed: false;
      reason: 'unauthenticated' | 'invalid_token' | 'iam_required' | 'forbidden';
      message: string;
      capabilities: ServerFirebaseCapabilities;
    }
  | {
      allowed: true;
      identity: VerifiedIdentity;
      capabilities: ServerFirebaseCapabilities;
    };

/**
 * Fail-closed server-side session gate for `/platform/**` App Router shells.
 *
 * NOTE: On AI Studio Starter Tier (where Admin SDK Firestore reads are unavailable),
 * even a cryptographically valid Firebase ID token CANNOT yet be verified against
 * the authoritative `platformUsers/{uid}` document server-side, so this helper
 * deliberately returns `allowed: false, reason: 'iam_required'` instead of
 * trusting client claims or falling back to permissive access.
 */
export async function getPlatformRouteSessionStatus(): Promise<PlatformRouteSessionStatus> {
  const capabilities = getServerFirebaseCapabilities();
  const cookieStore = await cookies();
  const cookieName = getAuthSessionCookieName();
  const sessionToken = cookieStore.get(cookieName)?.value?.trim();

  if (!sessionToken) {
    return {
      allowed: false,
      reason: 'unauthenticated',
      message:
        'Platforma boshqaruv bo‘limiga kirish uchun server tomonidan tasdiqlangan seans talab qilinadi.',
      capabilities,
    };
  }

  try {
    await verifyFirebaseIdToken(sessionToken, { checkRevoked: false });
  } catch {
    return {
      allowed: false,
      reason: 'invalid_token',
      message: 'Seans tokeni yaroqsiz yoki muddati tugagan.',
      capabilities,
    };
  }

  if (!capabilities.supportsServerFirestore) {
    return {
      allowed: false,
      reason: 'iam_required',
      message:
        'Platforma rollarini (platformUsers) server tomonida tekshirish uchun Standard Firebase (IAM) loyihasi talab qilinadi.',
      capabilities,
    };
  }

  // Standard Firebase path (Phase 2): look up platformUsers/{identity.uid} via Admin Firestore
  // and verify status === 'active' and role in ['platform_super_admin', 'platform_support'].
  return {
    allowed: false,
    reason: 'forbidden',
    message:
      'Platforma rollarini tekshirish endpointi Phase 2 bosqichida Standard Firebase IAM bilan faollashtiriladi.',
    capabilities,
  };
}
