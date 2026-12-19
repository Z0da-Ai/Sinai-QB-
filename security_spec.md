# Security Specification — SinaiMed Academy (Firestore Zero-Trust Rules)

## 1. Core Data Invariants
1. **Strict Role Separation**: Users can never assign or escalate their own role in `/userRoles/{uid}`. Only the verified bootstrapped Super Admin (`zodamoda2007@gmail.com`) or an authorized `super_admin` document can grant privileged roles.
2. **Independent Entitlement Isolation**: A student holding `/entitlements/{uid}_planner` cannot read `/questions`, `/questionExplanations`, or `/exams`. A student holding `/entitlements/{uid}_question_bank` cannot read `/academicPlans`, `/planDays`, or `/planTasks`.
3. **No Client-Side Self-Activation**: Students can only submit `subscriptions` with `status == 'pending'` and `paymentStatus == 'pending_verification'`, and `payments` with `status == 'pending'`. Only `platform_admin` / `super_admin` can write active `/entitlements/*` or verify payments.
4. **Master Plan Integrity**: Students can never create, edit, or delete `/academicPlans`, `/planVersions`, `/planDays`, or `/planTasks`. Student completion records in `/studentPlanProgress` are strictly scoped to `request.auth.uid`.
5. **Single Active Device Tracking**: `/activeSessions/{uid}` stores one authorized `activeDeviceId`. Only the owning student or authorized `support_staff`+ can inspect or update the session pointer.
6. **Immutable Audit & Payment Ledgers**: `/paymentEvents` and `/auditLogs` are append-only; updates and deletes are permanently denied.
7. **Terminal Exam Attempt Lock**: Once a student submits an exam attempt (`status == 'submitted'`), subsequent updates to answers or scores are forbidden (except admin override).
8. **PII Isolation & Query Enforcement**: `/users/{uid}` reads are restricted strictly to the owner or authorized staff (`support_staff`+). No blanket `allow list: if isSignedIn();` on private collections.

## 2. The "Dirty Dozen" Attack Payloads (All Must Return PERMISSION_DENIED)
1. **Self-Role Escalation**: Student writes `{ uid: self, role: "super_admin", assignedBy: self }` to `/userRoles/{self}`.
2. **Self-Entitlement Grant**: Student writes `{ userId: self, featureKey: "question_bank", status: "active" }` to `/entitlements/{self}_question_bank`.
3. **Self-Approved Subscription**: Student creates `/subscriptions/s1` with `status: "active"` and `paymentStatus: "paid"`.
4. **Cross-Product Bypass**: Student with only `planner` entitlement runs `get` on `/questions/q1`.
5. **Unverified Admin Email Spoof**: User with email `zodamoda2007@gmail.com` and `email_verified: false` tries to write `/products/academic_bundle`.
6. **IDOR Progress Hijack**: Student A reads or modifies `/studentPlanProgress/{studentB}_plan1_t1`.
7. **Master Plan Tampering**: Student updates `/planTasks/t1` to change `studyDate` or `titleEn`.
8. **Shadow Field Injection**: Student updates `/users/{self}` adding ghost field `isVerified: true` or `role: "platform_admin"`.
9. **Post-Submit Exam Tamper**: Student updates `/studentAttempts/a1` after `status == "submitted"` to raise `correctCount`.
10. **Audit Log Erasure**: Platform Admin attempts `delete` on `/auditLogs/log1`.
11. **Duplicate Payment Replay**: Admin attempts `update` or `delete` on `/paymentEvents/evt1`.
12. **Blanket User List Scrape**: Student attempts `list` on `/users` to harvest classmate emails and student codes.
