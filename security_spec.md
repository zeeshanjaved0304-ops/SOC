# Security Specification — IUB Security Operation Center (SOC)

## 1. Data Invariants
1. **Owner & Identity Integrity**: Every persisted document in `incidents`, `portNotes`, `alertRules`, and `maintenanceWindows` MUST bind `ownerId == request.auth.uid` on create and keep `ownerId` immutable on update.
2. **Verified Authentication**: All writes and admin checks require `request.auth != null && request.auth.token.email_verified == true`.
3. **Strict PII Isolation**: Operator `users/{userId}` documents contain `email` and may only be read/written by the owning user or a verified SOC admin.
4. **No Self-Assigned Admin Privilege**: Users creating their profile cannot set `role` to `'admin'`; only `'operator'` or `'viewer'` is permitted on self-registration. Admin membership is controlled via `admins/{userId}` or verified bootstrapped admin email (`zeeshan.javed0304@gmail.com`).
5. **Terminal State Locking**: Once an `Incident` reaches `status == 'resolved'` or a `MaintenanceWindow` reaches `status == 'completed'`, non-admin updates are denied.
6. **Temporal Integrity**: `createdAt` and `updatedAt` must equal `request.time` on creation; `updatedAt` must equal `request.time` on update; `createdAt` is immutable.
7. **Secure List Queries**: Every `allow list` rule evaluates `resource.data` against `request.auth.uid` (or `isAdmin()`), never delegating filtering to the client.

## 2. Adversarial Payloads ("Dirty Dozen")
1. Unauthenticated write to `/incidents/inc-1` -> DENIED
2. Spoofed `ownerId` (`other-uid`) when creating `/incidents/inc-2` -> DENIED
3. Shadow/ghost field `isAdmin: true` injected on `/incidents/inc-3` create -> DENIED
4. Unverified admin email spoof (`email: zeeshan.javed0304@gmail.com`, `email_verified: false`) -> DENIED
5. Poisoned document ID (`a`.repeat(200) or spaces/slashes) -> DENIED
6. Oversized `description` (> 1000 chars) on `/incidents/inc-4` -> DENIED
7. Invalid `severity` enum (`"extreme"`) on `/incidents/inc-5` -> DENIED
8. Non-admin updating an already `resolved` incident -> DENIED
9. Updating `createdAt` or `ownerId` after creation -> DENIED
10. Cross-user `get` on `/users/{otherUserId}` containing email PII -> DENIED
11. Self-registering `/users/{uid}` with `role: "admin"` -> DENIED
12. Creating `/alertRules/r-1` with negative or string `threshold` -> DENIED
