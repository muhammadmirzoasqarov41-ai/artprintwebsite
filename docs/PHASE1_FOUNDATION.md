# AnjurXKassa Phase 1 — Infrastructure & Migration Guide

## 1. Current Firebase Infrastructure Status
- **Project ID:** `gen-lang-client-0981338012`
- **Firestore Database ID:** `ai-studio-artprintwebsite-d63d8e08-29c0-43c2-8375-bba9ca2fc35f`
- **Ownership Tier:** Google-hosted **Starter Tier** (managed by AI Studio, no Cloud Billing account, no user-managed IAM).
- **What works today:**
  - Client-side Firebase SDK (`firebase`) + hardened `firestore.rules`.
  - Server-side ID token signature verification (`verifyIdToken(token, false)`) via `src/lib/server/firebaseAdmin.ts` (requires no IAM).
- **What requires upgrading to a Standard (user-owned) Firebase project:**
  - Server-side Firestore Admin SDK reads/writes (`platformUsers`, `subscriptions`, `subscriptionPayments`, `platformAuditLogs`).
  - Firebase Auth user management (`createUser`, `setCustomUserClaims`, `revokeRefreshTokens`, `getUser`).
  - Token revocation checking (`verifyIdToken(token, true)`).

## 2. Manual Steps to Upgrade to Standard Firebase (Before Phase 2)
1. Open the Google Cloud Console: https://console.cloud.google.com/welcome
2. Follow the Starter Tier upgrade ("grow out") guide: https://docs.cloud.google.com/docs/starter-tier
3. Attach a Cloud Billing account to `gen-lang-client-0981338012` (or create a fresh Standard Firebase project for production AnjurXKassa and migrate via export/import).
4. Grant the runtime service account **only** least-privilege IAM roles (never Owner/Editor):
   - `roles/datastore.user` (for server-side Firestore reads/writes)
   - `roles/firebaseauth.admin` (for user suspension, session revocation, and custom claims)
5. Set `FIREBASE_ADMIN_IAM_ENABLED=true` in server-only deployment environment variables (Vercel / Cloud Run). Never prefix with `NEXT_PUBLIC_`.

## 3. Running Firestore Rules Tests Locally (Java Required)
The container includes `/usr/local/bin/firebase` but does **not** include a Java runtime (`java: not found`). To execute rules tests locally:
```bash
# Ubuntu / Debian
sudo apt-get update && sudo apt-get install -y openjdk-17-jre-headless

# macOS
brew install openjdk@17

# Install rules testing helper and run emulator suite
npm install --save-dev @firebase/rules-unit-testing
firebase emulators:exec --only firestore "npx vitest run tests/firestore/firestore.rules.test.ts"
```

## 4. ArtPrint Dry-Run Migration (Read-Only)
Before any Phase 2 production migration:
```bash
npx tsx scripts/dry-run-artprint-migration.ts --input=/path/to/artprint-export.json
```
Verify:
- `errors` is empty (`[]`)
- `accountingReconciliation.reconciled === true`
- `accountingReconciliation.varianceUzs === 0`
- Running twice yields the exact same `idempotentChecksum`.

## 5. Git Rollback Baseline
- Baseline commit created before Phase 1 changes: `6277f2d` (`chore: Phase 0 baseline before AnjurXKassa Phase 1`).
- No remote push has been executed.
