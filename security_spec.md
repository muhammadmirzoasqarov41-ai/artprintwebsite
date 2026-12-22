# Security Specification — SpendSense

## Data Invariants
1. All user preferences (`/users/{userId}`) and transactions (`/users/{userId}/transactions/{transactionId}`) are strictly private to the authenticated owner (`request.auth.uid == userId`).
2. Listing `/users` is denied to prevent cross-user enumeration.
3. Document IDs (`userId`, `transactionId`) must match `^[a-zA-Z0-9_\-]+$` and be <= 128 chars.
4. Transaction amounts must be positive numbers; `type` must be `'income'` or `'expense'`.
5. String fields enforce explicit length caps aligned with `firebase-blueprint.json` (`category <= 64`, `date <= 40`, `notes <= 1000`, `description <= 500`, `profileImageBase64 <= 1048487`).
6. No undeclared shadow fields are permitted on either collection (`hasOnly`).

## Threat Cases Blocked
1. Cross-user read/list/write/delete on `/users/{otherUid}` or `/users/{otherUid}/transactions/*`.
2. Unauthenticated reads or writes anywhere in the database.
3. Listing `/users`.
4. Injecting shadow fields such as `isAdmin: true` or `role: 'admin'`.
5. Spoofing `userId` on transaction create or mutating `userId` to another user on update.
6. Negative/zero/string `amount` values.
7. Invalid transaction `type` values.
8. Oversized `notes`, `description`, `category`, or `profileImageBase64` payloads.
9. Invalid currency codes outside the supported ISO 4217 allowlist.
10. Oversized `budgets` maps (> 20 keys).
11. Poisoned document IDs containing invalid characters or > 128 characters.
12. Access to any undeclared collection (blocked by default-deny catch-all).
