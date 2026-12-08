# Mold City Firestore Security Specification

## 1. Data Invariants
1. **Strict Ownership**: Every document in `/gameLogs/{gameId}` and `/cloudPings/{pingId}` must have `ownerUid == request.auth.uid`. Users can only read, list, create, or delete their own documents.
2. **Verified Identity**: All reads and writes require `request.auth != null && request.auth.token.email_verified == true`.
3. **Immutable Match Logs**: Once a `/gameLogs/{gameId}` document is created, updates are denied (`allow update: if false;`) to prevent tampering with terminal match outcomes (`winner`, `finished`, `reason`, `actions`).
4. **Strict Schema & No Shadow Fields**: `keys().hasAll(...)` and `keys().hasOnly(...)` reject any unexpected fields. All strings have explicit `.size()` bounds; all IDs match `^[a-zA-Z0-9_\-]+$` (`<= 128` chars); all arrays have explicit max bounds and first-element type checks when non-empty.
5. **Server Timestamps Only**: `uploadedAt` on `gameLogs` and `createdAt` on `cloudPings` must equal `request.time`.
6. **No Blanket List / No Client Delegation**: `/gameLogs` `allow list` explicitly checks `resource.data.ownerUid == request.auth.uid`; `/cloudPings` denies `list` completely.

## 2. The "Dirty Dozen" Adversarial Payloads (All MUST Return PERMISSION_DENIED)
1. **Unauthenticated Create**: Creating `/gameLogs/game-1` without `request.auth`.
2. **Unverified Email Spoof**: Creating or reading `/gameLogs/game-1` with `email_verified: false`.
3. **Identity Spoofing**: Creating `/gameLogs/game-1` where `ownerUid` is another user's UID (`"victim-uid"`).
4. **Shadow Field Injection**: Creating `/gameLogs/game-1` with an extra ghost field (`isAdmin: true`).
5. **Document ID Poisoning**: Creating `/gameLogs/invalid..id/with$chars` or a 200-char document ID.
6. **ID Mismatch**: Creating `/gameLogs/game-1` where `data.id == "game-2"`.
7. **Client Timestamp Forgery**: Creating `/gameLogs/game-1` with a client-supplied `uploadedAt` not equal to `request.time`.
8. **Post-Finish Mutation (Update-Gap)**: Attempting `update` on an existing `/gameLogs/game-1` to flip `winner` from `"rival"` to `"player"`.
9. **Cross-User Read**: Authenticated User B attempting `get` on User A's `/gameLogs/game-1`.
10. **Unfiltered List Scraping**: Authenticated User B issuing `list` on `/gameLogs` without `where('ownerUid', '==', uid)` (or querying User A's UID).
11. **Array Type Poisoning**: Creating `/gameLogs/game-1` with `turns: ["not-a-map"]` or `actions: [12345]`.
12. **Resource Exhaustion / Oversized String**: Creating `/cloudPings/ping-1` with a 500-char `buildVersion` string or listing `/cloudPings`.
