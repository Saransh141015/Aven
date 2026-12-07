# Firestore Security Specification

## Data Invariants
1. Every document under `/users/{userId}` and `/users/{userId}/accounts/{accountId}` is strictly private to the authenticated, email-verified user whose `request.auth.uid == userId`.
2. Every registered account under `/users/{userId}/accounts/{accountId}` requires a parent `/users/{userId}` document (`exists(...)` on `create` or `existsAfter(...)` for atomic first-time workspace + account bootstrap) owned by `request.auth.uid`.
3. Every ID (`userId`, `accountId`, `ownerId`, `activeAccountId`) matches `^[a-zA-Z0-9_-]+$` and is bounded to `<= 128` characters.
4. `ownerId` and `createdAt` are immutable after creation; `createdAt == request.time` on create and `updatedAt == request.time` on create and update.
5. `affectedKeys().hasOnly(...)` strictly restricts update payloads and rejects unknown or shadow fields.

## Dirty Dozen Payloads (Must Return PERMISSION_DENIED)
1. Unauthenticated read or write on `/users/uid1/accounts/acc1`.
2. Unverified email user (`email_verified: false`) attempting create/update/delete on `/users/uid1/accounts/acc1`.
3. Cross-user `get` on `/users/uid2` or `/users/uid2/accounts/acc1` while signed in as `uid1`.
4. Cross-user `list` on `/users/uid2/accounts` while signed in as `uid1`.
5. Spoofed `ownerId` (`ownerId: "uid2"`) when `uid1` creates `/users/uid1/accounts/acc1`.
6. Shadow field (`isAdmin: true`) injected on create or update on `/users/uid1/accounts/acc1`.
7. Oversized `name` (> 80 chars) or empty `name` (`""`) on create or update.
8. Invalid `avatarColor` (`"red"` instead of `^#[0-9a-fA-F]{6}$`).
9. Malformed `accountId` path (`"acc/../../evil"` or > 128 chars) on create/get/update/delete.
10. Client-forged `createdAt` or `updatedAt` timestamp not equal to `request.time`.
11. Attempting to mutate immutable `ownerId` or `createdAt` during an update.
12. Creating `/users/uid1/accounts/acc1` without parent `/users/uid1` existing (nor being created atomically in the same batch).
