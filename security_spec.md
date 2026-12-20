# Security Specification (Inggrisku)

## 1. Data Invariants
- A `UserProfile` document at `/users/{userId}` can only be read, created, or updated by the verified authenticated user whose `request.auth.uid == userId`.
- A `DailyProgress` document at `/users/{userId}/dailyProgress/{dateId}` requires the parent `/users/{userId}` document to exist, `dateId` to match `YYYY-MM-DD`, `ownerId == request.auth.uid == userId`, and all seconds/scores within safe bounds (`0..86400` and `0..100`).
- A `StudySession` document at `/users/{userId}/sessions/{sessionId}` is append-only (no update/delete by client), requires the parent `/users/{userId}` document to exist, and `ownerId == request.auth.uid == userId`.
- Timestamps (`createdAt`, `updatedAt`) must match `request.time`; `createdAt`, `uid`, `ownerId`, and `date` are immutable after creation.

## 2. Dirty Dozen Payloads (Expected: PERMISSION_DENIED)
1. Unauthenticated read of `/users/u1/dailyProgress/2026-12-19`.
2. User `u2` reading `/users/u1`.
3. User `u1` creating `/users/u1` with ghost field `{ isAdmin: true }`.
4. User `u1` creating `/users/u1` with `uid: "u2"` (identity spoofing).
5. User `u1` updating `/users/u1` with `email_verified: false`.
6. User `u1` updating `/users/u1` to mutate immutable `createdAt`.
7. User `u1` creating `/users/u1/dailyProgress/invalid-id` (bad date ID).
8. User `u1` writing `/users/u1/dailyProgress/2026-12-19` with `speakingSeconds: 99999999`.
9. User `u1` writing `/users/u1/dailyProgress/2026-12-19` with `speakingScore: 250`.
10. User `u1` writing `/users/u1/dailyProgress/2026-12-19` with `devicesUsed` array of 100 items.
11. User `u1` updating `/users/u1/sessions/s1` (violates append-only invariant).
12. User `u1` creating `/users/u1/sessions/s1` with `skill: "hacking"` (invalid enum).
