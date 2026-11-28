# Careerra Security Specification (Phase 0: Payload-First Security TDD)

## 1. Data Invariants

1. **Global Default-Deny**: Any path not explicitly matched in `/databases/{database}/documents` is unconditionally denied (`allow read, write: if false`).
2. **Verified Identity**: All write operations require `request.auth != null` and `request.auth.token.email_verified == true`.
3. **Path Variable Hardening**: Every single-document operation (`get`, `create`, `update`, `delete`) enforces `isValidId(docId)` (`^[a-zA-Z0-9_\-]+$`, max 128 chars).
4. **PII Isolation (`/users/{userId}`)**: User documents contain `email` (PII). Reading (`get` or `list`) is strictly restricted to the document owner (`request.auth.uid == userId` / `resource.data.uid == request.auth.uid`) or a verified administrator.
5. **Anti-Privilege Escalation**: Non-admin users creating their own `/users/{userId}` document must set `role == 'student'` and cannot modify `role` during updates (`incoming().role == existing().role`). Only verified admins (`isAdmin()`) may grant or modify roles.
6. **Relational Existence (`exists()`)**:
   - Creating an `EventRegistration` in `/registrations/{registrationId}` requires that `/events/$(incoming().eventId)` exists and its `organizerId` matches `incoming().organizerId`.
   - Creating a `UserInteraction` in `/interactions/{interactionId}` requires that `/events/$(incoming().eventId)` exists.
7. **Temporal Integrity & Immutability**:
   - All `create` operations require `createdAt == request.time` (and `updatedAt == request.time` where applicable).
   - All `update` operations require `updatedAt == request.time` and preserve immutable fields (`uid`, `createdAt`, `eventId`, `organizerId`, `userId`, `registeredAt`).
8. **Terminal State Locking**:
   - In `/registrations/{registrationId}`, once `existing().status == 'cancelled'` or `existing().status == 'attended'`, non-admin users cannot mutate the registration further.
   - In `/events/{eventId}`, once `existing().moderationStatus == 'rejected'`, non-admin organizers cannot mutate the rejected event.
9. **Secure List Queries (Zero Client Delegation, Zero `get()` in `list`)**:
   - `/users`: `resource.data.uid == request.auth.uid || isBootstrappedAdmin()`
   - `/events`: `resource.data.moderationStatus == 'approved' || resource.data.organizerId == request.auth.uid || isBootstrappedAdmin()`
   - `/registrations`: `resource.data.userId == request.auth.uid || resource.data.organizerId == request.auth.uid || isBootstrappedAdmin()`
   - `/interactions`: `resource.data.userId == request.auth.uid || isBootstrappedAdmin()`

---

## 2. The "Dirty Dozen" Payloads

1. **Payload 1 (Self-Privilege Escalation on Create)**: Authenticated student creates `/users/user_1` with `"role": "admin"`. -> **PERMISSION_DENIED**
2. **Payload 2 (Shadow Field Injection on Event Create)**: Organizer creates `/events/evt_1` with required fields plus `"isFeatured": true`. -> **PERMISSION_DENIED**
3. **Payload 3 (Unverified Admin Email Spoof)**: Attacker with `email: "namitsvinode@gmail.com"` and `email_verified: false` attempts to update `/events/evt_1` moderationStatus. -> **PERMISSION_DENIED**
4. **Payload 4 (PII Cross-User Read)**: Authenticated user `user_2` attempts `get(/users/user_1)` to harvest `user_1`'s email. -> **PERMISSION_DENIED**
5. **Payload 5 (ID Poisoning Attack)**: User attempts `create` on `/events/invalid id with spaces and $pecial!` -> **PERMISSION_DENIED**
6. **Payload 6 (Denial-of-Wallet Oversized String)**: Organizer updates `/events/evt_1` with a 10,000-character `description` (limit 2500). -> **PERMISSION_DENIED**
7. **Payload 7 (Unbounded Array Overflow)**: User updates `/users/user_1` with 50 items in `skills` (limit 20). -> **PERMISSION_DENIED**
8. **Payload 8 (Orphaned Registration Creation)**: User creates `/registrations/reg_1` referencing a non-existent `eventId: "ghost_event_999"`. -> **PERMISSION_DENIED**
9. **Payload 9 (Terminal State Reversal)**: Student attempts to update `/registrations/reg_1` from `status: "cancelled"` back to `status: "registered"`. -> **PERMISSION_DENIED**
10. **Payload 10 (Forged Client Timestamp)**: User creates `/interactions/int_1` with a client-supplied past timestamp instead of `request.time`. -> **PERMISSION_DENIED**
11. **Payload 11 (Immutable Ownership Hijack)**: Organizer attempts to update `/events/evt_1` changing `organizerId` to another user's UID. -> **PERMISSION_DENIED**
12. **Payload 12 (Unscoped List Query Scraping)**: User `user_2` executes an unfiltered `list` query on `/registrations` to scrape all student registrations. -> **PERMISSION_DENIED**
