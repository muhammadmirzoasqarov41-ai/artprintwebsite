import 'server-only';

import { getApp, getApps, initializeApp, type App } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import appletConfig from '../../../firebase-applet-config.json';
import { AuthorizationError, type VerifiedIdentity } from '@/lib/saas/authz';

export interface ServerFirebaseCapabilities {
  projectId: string;
  firestoreDatabaseId: string;
  mode: 'starter_tier_verify_only' | 'standard_iam_enabled';
  supportsIdTokenVerification: boolean;
  supportsRevocationChecks: boolean;
  supportsServerFirestore: boolean;
  supportsAuthUserManagement: boolean;
}

function getServerProjectId(): string {
  return (
    process.env.FIREBASE_PROJECT_ID?.trim() ||
    process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim() ||
    appletConfig.projectId
  );
}

function getServerDatabaseId(): string {
  return (
    process.env.FIREBASE_FIRESTORE_DATABASE_ID?.trim() ||
    process.env.NEXT_PUBLIC_FIREBASE_DATABASE_ID?.trim() ||
    appletConfig.firestoreDatabaseId
  );
}

/**
 * Explicit opt-in flag set ONLY after upgrading from AI Studio Starter Tier
 * to a user-owned Standard Firebase / Google Cloud project with IAM roles.
 */
function isIamEnabled(): boolean {
  return process.env.FIREBASE_ADMIN_IAM_ENABLED === 'true';
}

export function getServerFirebaseCapabilities(): ServerFirebaseCapabilities {
  const iamEnabled = isIamEnabled();
  return {
    projectId: getServerProjectId(),
    firestoreDatabaseId: getServerDatabaseId(),
    mode: iamEnabled ? 'standard_iam_enabled' : 'starter_tier_verify_only',
    supportsIdTokenVerification: true,
    supportsRevocationChecks: iamEnabled,
    supportsServerFirestore: iamEnabled,
    supportsAuthUserManagement: iamEnabled,
  };
}

/**
 * Initializes the Firebase Admin app strictly with projectId (no service-account
 * JSON keys, no client exposure, guarded against duplicate initialization).
 *
 * On AI Studio Starter Tier projects, only non-IAM operations (verifyIdToken
 * with checkRevoked=false) are permitted.
 */
function getFirebaseAdminApp(): App {
  if (getApps().length > 0) {
    return getApp();
  }
  return initializeApp({
    projectId: getServerProjectId(),
  });
}

/**
 * Fails closed whenever an operation requires IAM privileges on Starter Tier
 * (e.g., server-side Firestore reads/writes, revokeRefreshTokens, setCustomUserClaims).
 */
export function assertIamCapability(operationLabel: string): void {
  if (!isIamEnabled()) {
    throw new AuthorizationError(
      503,
      'IAM_UNAVAILABLE_ON_STARTER_TIER',
      `Operation "${operationLabel}" requires a user-owned Standard Firebase project with IAM enabled (FIREBASE_ADMIN_IAM_ENABLED=true).`
    );
  }
}

/**
 * Verifies a Firebase ID token server-side using the Firebase Admin SDK.
 *
 * - With `checkRevoked: false` (default): requires NO IAM and works on both
 *   Starter Tier and Standard Firebase projects.
 * - With `checkRevoked: true`: requires IAM (`roles/firebaseauth.viewer`) on a
 *   Standard Firebase project and fails closed otherwise.
 */
export async function verifyFirebaseIdToken(
  idToken: string,
  options: { checkRevoked?: boolean } = {}
): Promise<VerifiedIdentity> {
  const token = idToken.trim();
  if (!token) {
    throw new AuthorizationError(401, 'UNAUTHENTICATED', 'Missing Firebase ID token.');
  }

  const checkRevoked = Boolean(options.checkRevoked);
  if (checkRevoked) {
    assertIamCapability('verifyIdToken(checkRevoked=true)');
  }

  try {
    const auth = getAuth(getFirebaseAdminApp());
    const decoded = await auth.verifyIdToken(token, checkRevoked);
    return {
      uid: decoded.uid,
      email: typeof decoded.email === 'string' ? decoded.email : undefined,
      emailVerified: Boolean(decoded.email_verified),
      authTime: typeof decoded.auth_time === 'number' ? decoded.auth_time : undefined,
    };
  } catch (err: unknown) {
    if (err instanceof AuthorizationError) {
      throw err;
    }
    const code =
      typeof err === 'object' && err !== null && 'code' in err && typeof err.code === 'string'
        ? err.code
        : '';
    if (code === 'auth/id-token-revoked') {
      throw new AuthorizationError(401, 'TOKEN_REVOKED', 'Firebase ID token has been revoked.');
    }
    throw new AuthorizationError(401, 'INVALID_TOKEN', 'Invalid or expired Firebase ID token.');
  }
}
