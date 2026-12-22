# ARTPRINT — Migration Guide to a Standard User-Owned Firebase Project

This application currently runs on a **Google AI Studio-managed Starter Tier Firebase project** (`gen-lang-client-0981338012`, Firestore database `ai-studio-artprintwebsite-d63d8e08-29c0-43c2-8375-bba9ca2fc35f`).

## What Works Securely Right Now (Starter Tier)
- **Zero plaintext passwords** in Firestore or frontend source code.
- **Firebase Authentication** with deterministic username-to-email mapping (`<username>@artprint.local`) so unauthenticated clients cannot enumerate usernames from Firestore.
- **Zero-trust `firestore.rules`** enforcing the 3-role RBAC model (`super_admin`, `boss`, `employee`), immutable `/system/config`, unique `/businesses/{businessId}/usernames/{username}`, append-only `auditLogs`, role-scoped `transactions` & `employeeReports`, immutable approved reports for employees, and Boss restriction to managing `employee` accounts only.
- **Isolated secondary Firebase App** (`src/lib/provisioning.ts`) so Super Admin/Boss can provision staff Firebase Auth accounts without ending their own session.
- **Immediate client-side deactivation sign-out** via live `onSnapshot` listener on `/businesses/{businessId}/members/{uid}`.
- **Forced first-login password change** (`mustChangePassword: true`) blocking all application UI until updated.
- **Server-side brute-force rate limiter** (`/api/auth/login-guard`).

## Limitations on Starter Tier (Why Migrate Later)
Because you do not control Google Cloud IAM or service accounts on the AI Studio Starter Tier project, these capabilities are unavailable until migration:
1. **Firebase Admin SDK (`firebase-admin`)** — server-side user creation, forced password reset for other users, and deleting Auth accounts cleanly.
2. **Custom Claims (`setCustomUserClaims`)** — cryptographic role claims embedded inside signed Firebase ID tokens instead of Firestore role lookups.
3. **Server-side refresh token revocation (`revokeRefreshTokens`)** — instant invalidation of stolen refresh tokens before natural expiry.
4. **Multi-instance persistent rate limiting** — replacing the in-memory limiter map in `/api/auth/login-guard` with Redis, Cloud Firestore Admin counter, or Firebase App Check.
5. **Firebase Cloud Functions** — trusted server triggers for audit log integrity, username changes without client re-auth, and scheduled backups.

## Step-by-Step Migration to Your Own Standard Firebase Project

### 1. Create a Standard Firebase Project
1. Open [Firebase Console](https://console.firebase.google.com/) and create a project you own.
2. Upgrade to **Blaze** (required for Cloud Functions) or stay on Spark for Auth + Firestore only.
3. Enable **Authentication → Sign-in method → Email/Password**.
4. Create a **Firestore Database** in your preferred region (e.g., `asia-southeast1` or `europe-west3`).
5. Register a Web App and copy its client `firebaseConfig`.

### 2. Grant Least-Privilege Service Account Roles (IAM)
For your server/backend runtime (outside AI Studio Starter Tier), create a dedicated service account with:
- `roles/datastore.user` (Firestore read/write)
- `roles/firebaseauth.admin` (manage users, reset passwords, set Custom Claims, revoke tokens)

Store the credentials in secret environment variables (`FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY` — see `.env.example`). **Never** commit JSON keys to Git or expose them in `NEXT_PUBLIC_*` vars.

### 3. Deploy Firestore Security Rules & Indexes
```bash
firebase login
firebase use <YOUR_STANDARD_PROJECT_ID>
firebase deploy --only firestore:rules
```
Keep all rules from `/firestore.rules`, and after enabling Custom Claims, simplify `currentMemberRole()` to read `request.auth.token.role` first for zero extra Firestore reads per request.

### 4. Bootstrap Initial Super Admin via Admin SDK
Run a one-time trusted script locally or inside a protected setup Cloud Function:
- Create `admin@artprint.local` via `admin.auth().createUser({ email, password, displayName: 'Super Admin' })` (only if not found).
- Set `await admin.auth().setCustomUserClaims(uid, { role: 'super_admin', businessId: uid })`.
- Write `/system/config`, `/businesses/{uid}`, `/users/{uid}`, `/businesses/{uid}/members/{uid}`, and `/businesses/{uid}/usernames/admin` with `mustChangePassword: true`.

### 5. Replace Client-Side Privileged Operations with Trusted Backend Routes / Cloud Functions
- **Create staff user**: move `provisionStaffAuthAccount()` from `src/lib/provisioning.ts` to a verified `POST /api/admin/users` endpoint using `admin.auth().createUser()` + `setCustomUserClaims()`.
- **Admin password reset**: add `POST /api/admin/users/:uid/reset-password` using `admin.auth().updateUser(uid, { password })` + setting `mustChangePassword: true`.
- **Deactivate user**: call `admin.auth().updateUser(uid, { disabled: true })` AND `admin.auth().revokeRefreshTokens(uid)`.
- **Audit logs**: write critical audit entries directly from Admin SDK routes / Cloud Functions so even compromised clients cannot suppress logs.

### 6. Enable Firebase App Check & Persistent Rate Limiting
- Enable **Firebase App Check** (reCAPTCHA Enterprise) to block automated abuse against Auth & Firestore endpoints.
- Replace the in-memory `attempts` map in `/src/app/api/auth/login-guard/route.ts` with Upstash Redis or a server-only Firestore collection written via Admin SDK.

### 7. Migrate Existing Data
Export Firestore collections from the Starter Tier project (if any live records exist) and import them into the Standard project, keeping exact document IDs under `/businesses/{businessId}/...`, then update `firebase-applet-config.json` / environment variables and verify login with every role (`super_admin`, `boss`, `employee`).
