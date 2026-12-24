import { NextResponse } from 'next/server';
import {
  AuthorizationError,
  authenticateServerRequest,
} from '@/lib/server/authorization';
import { getServerFirebaseCapabilities } from '@/lib/server/firebaseAdmin';

/**
 * GET /api/platform/session
 *
 * Fail-closed server-side diagnostic & authorization check for Platform Admin routes.
 *  - Verifies Firebase ID token from Authorization: Bearer header (no client role trust).
 *  - Never exposes credentials, private keys, or tenant financial records.
 *  - Returns 401 when unauthenticated/invalid token.
 *  - Returns 503 when running on AI Studio Starter Tier (IAM unavailable for platformUsers lookup).
 */
export async function GET(request: Request) {
  const capabilities = getServerFirebaseCapabilities();

  try {
    const identity = await authenticateServerRequest(request, { checkRevoked: false });

    if (!capabilities.supportsServerFirestore) {
      return NextResponse.json(
        {
          authorized: false,
          authenticated: true,
          uid: identity.uid,
          code: 'IAM_UNAVAILABLE_ON_STARTER_TIER',
          message:
            'Firebase ID token verified, but server-side platform role lookup requires a Standard Firebase project with IAM enabled.',
          capabilities: {
            mode: capabilities.mode,
            supportsIdTokenVerification: capabilities.supportsIdTokenVerification,
            supportsRevocationChecks: capabilities.supportsRevocationChecks,
            supportsServerFirestore: capabilities.supportsServerFirestore,
            supportsAuthUserManagement: capabilities.supportsAuthUserManagement,
          },
        },
        { status: 503 }
      );
    }

    // Standard Firebase Admin Firestore lookup for platformUsers/{uid} is intentionally
    // wired in Phase 2 after ownership upgrade and IAM role assignment.
    return NextResponse.json(
      {
        authorized: false,
        authenticated: true,
        code: 'PLATFORM_ROLE_REQUIRED',
        message: 'Platform role authorization is not yet provisioned for this account.',
      },
      { status: 403 }
    );
  } catch (err: unknown) {
    if (err instanceof AuthorizationError) {
      return NextResponse.json(
        {
          authorized: false,
          authenticated: false,
          code: err.code,
          message: err.message,
        },
        { status: err.status }
      );
    }

    return NextResponse.json(
      {
        authorized: false,
        authenticated: false,
        code: 'UNAUTHENTICATED',
        message: 'Authentication check failed.',
      },
      { status: 401 }
    );
  }
}
