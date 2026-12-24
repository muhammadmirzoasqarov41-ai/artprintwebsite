/**
 * Firestore Security Rules Emulator Test Suite (AnjurXKassa Phase 1)
 *
 * NOTE: Requires Java (JDK 11+) and `@firebase/rules-unit-testing` to run locally
 * against the Firebase Emulator Suite (`firebase.json`).
 *
 * NOT executed in the AI Studio container because `java` is not installed there.
 *
 * To run locally:
 *   1. Install OpenJDK 17+ (`brew install openjdk@17` or `sudo apt install openjdk-17-jre-headless`).
 *   2. Run: `npm install --save-dev @firebase/rules-unit-testing`
 *   3. Run: `firebase emulators:exec --only firestore "npx vitest run tests/firestore/firestore.rules.test.ts"`
 */

export const FIRESTORE_RULES_TEST_CASES = [
  'DENY unauthenticated read/write on /businesses/{id}, /customers, /transactions, /subscriptions, /platformUsers',
  'DENY cross-tenant read/write from biz-b owner against biz-a transactions, customers, members, registerClosings',
  'DENY client create/update/delete on /platformUsers/{uid}',
  'DENY client create/update/delete on /businessMemberships/{id}',
  'DENY client create/update/delete on /subscriptions/{businessId}',
  'DENY client create/update/delete on /subscriptionPayments/{paymentId}',
  'DENY client create/update/delete on /platformAuditLogs/{logId}',
  'DENY platform_support modifying or extending /supportAccessGrants/{grantId} expiresAt',
  'ALLOW business_owner creating active /supportAccessGrants with createdAt == request.time and expiresAt > request.time',
  'DENY business_owner setting business status to active/suspended (server-managed lifecycle)',
  'DENY updates or deletes on cancelled transactions and on /registerClosings/{closingId}',
  'DENY shadow fields on Business, Transaction, Member, SupportAccessGrant, RegisterClosing',
  'DENY transaction creation when required module (/modules/income or /modules/expenses) is disabled',
] as const;
