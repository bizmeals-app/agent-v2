# Security Specification — OpsPulse ERP (Phase 0 TDD)

## 1. Data Invariants
1. **Default Deny**: All unmatched paths in Firestore are denied for both reads and writes.
2. **Verified Identity**: All writes require `request.auth != null && request.auth.token.email_verified == true`.
3. **Trusted Admin RBAC**: Admin access is strictly verified via `/admins/{uid}` document existence OR the verified bootstrapped founder email (`bizmeals@gmail.com` with `email_verified == true`). Client-supplied roles or unverified emails are never trusted.
4. **No Self-Assigned Admin Escalation**: A non-admin creating their own `teamMembers/{uid}` via an onboarding invite can ONLY assign non-admin roles (`employee`, `freelancer`, `field_staff`) and must reference an existing open `onboardingInvites/{inviteId}` document. Users can never mutate their own `role` or `status`.
5. **PII Isolation**: `teamMembers` (email, WhatsApp phone) and `clients` (email, phone, LinkedIn, deal value) are strictly restricted — `clients` and `campaigns` are Admin-only; `teamMembers` is readable only by Admin or the owning `userId == request.auth.uid`.
6. **Relational Integrity**: Every `tasks/{taskId}` created must reference an existing `projects/{projectId}` document.
7. **Tiered Updates & Terminal Locking**: Assigned team members on `tasks` can only mutate `['status', 'workNotes', 'updatedAt']` while the existing status is not terminal (`completed`). Assigned team members on `projects` can only mutate `['sopSteps', 'updatedAt']` while the project status is not terminal (`completed`).
8. **Temporal & Volumetric Integrity**: Every `createdAt` on create and `updatedAt` on update must equal `request.time`. Every string has explicit `.size()` bounds and every document ID matches `^[a-zA-Z0-9_\-]+$` (<= 128 chars).

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unverified Admin Email Spoof**: Request with `email: "bizmeals@gmail.com"` and `email_verified: false` attempting to list `/clients`. -> `PERMISSION_DENIED`.
2. **Self-Assigned Admin Privilege Escalation**: Regular user creating `/teamMembers/{uid}` with `role: "admin"`. -> `PERMISSION_DENIED`.
3. **Shadow Field Injection on Task Create**: Creating a task with extra ghost field `isApproved: true`. -> `PERMISSION_DENIED`.
4. **PII Scraping via List**: Non-admin issuing `list` on `/teamMembers` without `userId == request.auth.uid`. -> `PERMISSION_DENIED`.
5. **Client CRM Leak**: Non-admin attempting `get` or `list` on `/clients`. -> `PERMISSION_DENIED`.
6. **Orphaned Task Creation**: Admin or user creating `/tasks/t1` with non-existent `projectId: "ghost_project"`. -> `PERMISSION_DENIED`.
7. **Terminal State Tampering**: Employee updating `/tasks/t1` when existing `status == "completed"`. -> `PERMISSION_DENIED`.
8. **Immutable Field Overwrite**: Employee updating `ownerId` or `createdAt` on `/tasks/t1`. -> `PERMISSION_DENIED`.
9. **Client Timestamp Forgery**: Creating a project with a client-supplied timestamp instead of `request.time`. -> `PERMISSION_DENIED`.
10. **ID Poisoning**: Writing to `/projects/` with an ID containing illegal characters (`../admin` or >128 chars). -> `PERMISSION_DENIED`.
11. **Value Poisoning on Allowed Key**: Employee updating `workNotes` on a task with a 50KB string (>1000 chars). -> `PERMISSION_DENIED`.
12. **Array Unbounded Exhaustion**: Creating a project with 100 items in `assignedUserIds` (>25 limit) or 50 items in `sopSteps` (>30 limit). -> `PERMISSION_DENIED`.
