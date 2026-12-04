# HabitMint Firestore Security Specification

## 1. Data Invariants
1. **Zero-Balance Initialization**: Every newly created `/users/{userId}` document must start with `pointsBalance == 0`, `lifetimePoints == 0`, `creditsBalance == 0`, and `consecutiveStreakDays == 0`.
2. **Strict Ownership & Verified Auth**: All subcollections under `/users/{userId}` require `request.auth != null`, `request.auth.token.email_verified == true`, `request.auth.uid == userId`, and an existing parent `/users/{userId}` document.
3. **PII Isolation**: Private user documents containing `email` (`/users/{userId}`) are readable and writable exclusively by `userId`. Public rankings in `/leaderboard/{userId}` contain zero PII.
4. **Tag & String Bounds**: Habits allow at most 5 tags (`tags.size() <= 5`), each bounded, and every string field enforces explicit `.size()` bounds.
5. **Terminal State Locking**: Gift cards with `status == 'DEPLETED'` cannot be modified afterward.
6. **Immutable Ledger & Timestamps**: Transactions are append-only (`update` and `delete` denied), `createdAt` is immutable on update, and `createdAt`/`updatedAt` must equal `request.time`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **New User Balance Spoofing**: Create `/users/{uid}` with `pointsBalance: 50000`, `lifetimePoints: 99999`, `creditsBalance: 500`. -> **Expected: PERMISSION_DENIED**.
2. **Ghost Field Injection**: Create `/users/{uid}` with extra field `isAdmin: true` or `shadowRole: "superuser"`. -> **Expected: PERMISSION_DENIED**.
3. **Cross-User Profile Read (PII Leak)**: Signed in as `userB`, attempt `get(/users/userA)` to steal `email`. -> **Expected: PERMISSION_DENIED**.
4. **Unverified Email Write**: Attempt write when `request.auth.token.email_verified == false`. -> **Expected: PERMISSION_DENIED**.
5. **ID Poisoning**: Create habit with 500-char ID or invalid characters `../admin`. -> **Expected: PERMISSION_DENIED**.
6. **Unbounded Tag Array Overflow**: Create habit with 6 tags (`tags.size() == 6`) or non-string tag element. -> **Expected: PERMISSION_DENIED**.
7. **Orphaned Subcollection Write**: Create `/users/{uid}/habits/{habitId}` when parent `/users/{uid}` does not exist. -> **Expected: PERMISSION_DENIED**.
8. **Depleted Gift Card Resurrection**: Update `/users/{uid}/giftCards/{cardId}` when `existing().status == 'DEPLETED'` back to `ACTIVE` with `remainingCredits: 100`. -> **Expected: PERMISSION_DENIED**.
9. **Immutable Timestamp Forgery**: Create or update a document with backdated `createdAt` (`!= request.time`) or mutate `createdAt` on update. -> **Expected: PERMISSION_DENIED**.
10. **Leaderboard Spoofing**: Signed in as `userB`, overwrite `/leaderboard/userA` with `xp: 0` or create `/leaderboard/userB` with `userId: "userA"`. -> **Expected: PERMISSION_DENIED**.
11. **Ledger Tampering**: Attempt to `update` or `delete` `/users/{uid}/transactions/{txId}` to erase a `REDEEM_CARD` or inflate an `EARN` amount. -> **Expected: PERMISSION_DENIED**.
12. **Blanket List Scraping**: Attempt `list` on `/users` collection to enumerate user emails. -> **Expected: PERMISSION_DENIED**.
