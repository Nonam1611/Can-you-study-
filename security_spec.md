# EduQuest Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. Every document write enforces `request.auth != null` and `request.auth.token.email_verified == true`.
2. Users cannot self-assign `role: "ADMIN"` or `"TEACHER"` during registration (`create` must lock `role == "STUDENT"` unless `isAdmin()`).
3. PII (`email`, `bio`, `learningGoal`) is isolated in `/users/{userId}/private/info` and readable/writable only by `isOwner(userId)` or `isAdmin()`.
4. `enrollments`, `user_progress`, and `lesson_attempts` require `incoming().userId == request.auth.uid` on create/update and restrict `get`/`list` to `resource.data.userId == request.auth.uid || isAdmin()`.
5. Curriculum entities (`courses`, `units`, `lessons`) require valid parent references (`exists()`) and only allow writes by verified `isAdmin()`.
6. All string fields enforce bounded `.size()` limits, valid IDs match `^[a-zA-Z0-9_\-]+$`, and timestamps equal `request.time`.

## 2. Adversarial "Dirty Dozen" Payloads
1. Unauthenticated read on `/users/u1/private/info` -> `PERMISSION_DENIED`.
2. Unverified email (`email_verified: false`) attempting admin check or write -> `PERMISSION_DENIED`.
3. Student attempting to create `/users/u1` with `role: "ADMIN"` -> `PERMISSION_DENIED`.
4. Student attempting a Shadow Update on `/users/u1` adding `isVerified: true` -> `PERMISSION_DENIED`.
5. Non-owner reading `/users/u2/private/info` -> `PERMISSION_DENIED`.
6. Student attempting `list` on `/enrollments` without `userId == request.auth.uid` -> `PERMISSION_DENIED`.
7. Student attempting to create `/enrollments/e1` with `userId: "victim-uid"` -> `PERMISSION_DENIED`.
8. Student attempting to create `/courses/c1` -> `PERMISSION_DENIED`.
9. User attempting to inject a 1MB string into `displayName` or `bio` -> `PERMISSION_DENIED`.
10. User attempting to overwrite immutable `createdAt` or `uid` on `/users/u1` -> `PERMISSION_DENIED`.
11. User attempting to create `/enrollments/e1` referencing non-existent `courseId` -> `PERMISSION_DENIED`.
12. User attempting to modify completed `/lesson_attempts/a1` after `status == "COMPLETED"` -> `PERMISSION_DENIED`.
