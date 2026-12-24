# AnjurXKassa — Approved SaaS Architecture & Security Baseline

> Status: **Phase 0 complete (Foundation & Hygiene)** — multi-tenant migration, Platform Super Admin UI, billing, and landing page are intentionally **not** implemented yet.

## Approved Business Decisions
- **Platform name:** AnjurXKassa
- **First tenant:** ArtPrint (existing POS data preserved during future migration)
- **Minimum monthly subscription price:** **100,000 UZS / month** (no additional prices invented)
- **Trial duration:** To be configured later in Platform Settings (not hardcoded)
- **Grace period duration:** To be configured later in Platform Settings (not hardcoded)
- **Modules:** Selected by business owner during registration; changeable later in Settings; disabling a module **never** deletes its data
- **Out of scope:** No Telegram bot, no AI assistant, no native mobile app
- **UI:** Mobile-first responsive website; final landing page source code will be integrated later (hooks reserved: `/`, `#features`, `#pricing`, `/login`, `/register`)

## Mandatory Security Corrections for Phases 1–7
These requirements govern every future phase:

1. **Zero plaintext passwords:** Never store, cache, log, or display plaintext user passwords in Firestore, browser storage, or audit logs.
2. **No administrator-generated temporary passwords in API responses:** Never return generated passwords in JSON responses. Use secure email-based password recovery links (`generatePasswordResetLink` / `sendPasswordResetEmail`) or single-use signed reset tokens delivered directly to the verified user channel with forced rotation on next sign-in.
3. **Strict role separation:** Platform roles (`platform_super_admin`, `platform_support_admin`) live in verified Custom Claims / `/platformUsers/{uid}` and are completely separate from Business roles (`business_owner`, `manager`, `employee`). A Business Owner **never** automatically becomes Platform Super Admin.
4. **Independent per-business membership validation:** Every API route and Firestore rule validates active membership strictly against the requested `businessId` — no fallback to any global singleton `/system/config` business ID.
5. **Server-side authorization for privileged operations & modules:** Disabled modules and restricted actions must be rejected on the server API and in `firestore.rules`, never relying on hidden UI alone.
6. **Time-based Firestore rules use `request.time`:** Subscription expiration, grace period windows, and announcement TTLs must compare against server `request.time` (Firestore `Timestamp`), never trusting client clocks.
7. **Stale-status-proof subscription enforcement:** Evaluate `request.time <= subscription.expiresAt` (or `graceEndsAt`) directly in rules and server guards so writes are blocked automatically on expiration even if the stored `status` string is stale.
8. **Revoked session enforcement:** Privileged server endpoints call `verifyIdToken(token, true)` (`checkRevoked: true`) so revoked refresh tokens are immediately rejected.
9. **Atomic and idempotent financial writes:** Financial mutations execute in Firestore transactions with client-supplied idempotency keys, atomic per-tenant `txNumber` counters, closed cash-register locks, and running `ledgerRollups` (eliminating the 1,000-tx client limit).
10. **Immutable financial audit history:** Transactions are cancelled/reversed (never deleted), and both tenant `auditLogs` and `platformAuditLogs` are strictly append-only.
11. **Strict support-access governance:** Platform Support Admin access to tenant financial data must require explicit, time-limited, read-only authorization tied to a support ticket/grant and logged immutably in `platformAuditLogs`.
12. **Write-only spreadsheet export:** CSV and Excel (`.xlsx` via `exceljs`) exports neutralize formula injection; untrusted spreadsheet imports are disallowed.

## Phase 1 Recommended Scope (Next Step — Requires User-Owned Standard Firebase Project)
1. Upgrade Firebase from Starter Tier to a user-owned Standard Google Cloud/Firebase project with Cloud Billing + least-privilege IAM.
2. Add `src/types/saas.ts` (`PlatformRole`, `BusinessRole`, `ModuleKey`, `Subscription`, `Plan`, `ManualPayment`, `CashRegisterClosing`, `SupportRequest`).
3. Add `src/lib/firebaseAdmin.ts` (ADC initialization, named database ID support) and `src/lib/serverAuth.ts` (`verifyIdToken(token, true)`, platform role, business membership, module gate, and `expiresAt`-aware subscription guards).
4. Replace the in-memory `login-guard` Map with a persistent distributed store (Upstash Redis or Admin-written Firestore limiter) failing closed or safely throttled.
5. Add `@firebase/rules-unit-testing` tests against the local Emulator Suite (`firebase.json`).
