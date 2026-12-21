# Security Specification & Payload-First TDD

## 1. Data Invariants
1. **PII Isolation**: User email addresses are stored exclusively inside `/users/{userId}` which is readable and writable only by the verified owner (`request.auth.uid == userId`). Even admins do NOT read `/users/{userId}` emails.
2. **RBAC Admin Hierarchy**: Root owner is `sanytopchix@gmail.com` with `request.auth.token.email_verified == true`. Delegated administrators are stored in `/admins/{userId}`. Only the root owner can grant or revoke `/admins/{userId}`.
3. **Suspension Enforcement**: `/banned_users/{userId}` blocks non-admin writes to `/leaderboard`, `/users`, `/friendships`, `/tournaments`, and `/tournaments/{id}/participants`. Administrators cannot ban themselves.
4. **Immutable Fields & Server Time**: `uid`, `email`, `creatorUid`, `requesterUid`, `recipientUid`, `users`, and `createdAt` are immutable after creation; `createdAt`, `joinedAt`, and `updatedAt` must equal `request.time`.
5. **Atomic Profile/Leaderboard Sync**: Updating `displayName`, `elo`, or `puzzleRating` on `/users/{userId}` requires atomic `writeBatch` synchronization with `/leaderboard/{userId}` enforced via `getAfter(...)`.
6. **Strict Schema, Bounds & Rating Integrity**: Every string has `.size()` bounds, IDs match `^[a-zA-Z0-9_\-]+$`, `rankTitle` matches `elo` tier, non-admin single-update rating changes are bounded to `±200`, `wins`/`losses`/`draws`/`puzzlesSolved` are monotonic non-decreasing (`<= +5`), and shadow fields are rejected via `keys().hasOnly(...)`.
7. **Admin Overrides**: Verified admins can update `displayName`/`elo`/`rankTitle`/`puzzleRating`/`isPublic` on `/leaderboard/{userId}`, update/reopen/delete `/tournaments/{tournamentId}`, remove participants from `/tournaments/{tournamentId}/participants/{userId}`, manage `/announcements/{announcementId}`, ban/unban `/banned_users/{userId}`, and append immutable `/admin_logs/{logId}` entries.

## 2. Adversarial Attack Payloads (All Must Fail with PERMISSION_DENIED)
1. **Unverified Admin Email Spoof**: Token `{ email: "sanytopchix@gmail.com", email_verified: false }` accessing `/admin_logs` -> Rejected by `isVerifiedUser()`.
2. **Self-Promotion to Admin**: Regular player creating `/admins/{ownUid}` -> Rejected by `isBootstrapAdmin()`.
3. **Delegated Admin Escalation**: Delegated admin deleting or creating another `/admins/{uid}` -> Rejected by `isBootstrapAdmin()`.
4. **Banned Player Creating Tournament / Joining / Friend Request**: User present in `/banned_users/{uid}` writing to `/tournaments`, `/participants`, or `/friendships` -> Rejected by `isNotBanned()`.
5. **Non-Admin Creating Announcement or Audit Log**: Regular player writing `/announcements/a1` or `/admin_logs/l1` -> Rejected by `isAdmin()`.
6. **Tampering Audit Log**: Even root admin updating or deleting `/admin_logs/l1` -> Rejected by `allow update, delete: if false`.
7. **Self-Ban**: Admin creating `/banned_users/{ownUid}` -> Rejected by `userId != request.auth.uid`.
8. **Admin Reading Private Email**: Admin reading `/users/{otherUid}` -> Rejected by `isOwner(userId)`.
9. **Non-Admin Reading Ban List / Admin List**: Regular user listing `/banned_users` or `/admins` -> Rejected by `isAdmin()`.
10. **Shadow Field on Admin Collections**: Adding `super: true` to `/announcements/a1` or `/banned_users/u1` -> Rejected by `keys().hasOnly(...)`.
11. **Forged Admin Log Actor**: Admin creating `/admin_logs/l1` with `actorUid: "other_uid"` -> Rejected by `data.actorUid == request.auth.uid`.
12. **Forged Rank Title / Out-of-Bounds ELO**: Setting `elo: 1200, rankTitle: "Гроссмейстер"` -> Rejected by `isRankMatchingElo(...)`.
