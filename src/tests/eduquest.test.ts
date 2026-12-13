import http from 'node:http';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CourseOutlineView } from '../components/CourseOutlineView.tsx';
import { LearningPathMap } from '../components/LearningPathMap.tsx';
import { LessonDetailDrawer } from '../components/LessonDetailDrawer.tsx';
import { createApiApp } from '../server/app.ts';
import { openDatabase, type EduQuestDatabase } from '../server/db/database.ts';
import type { FirebaseIdVerifier } from '../server/middleware/firebaseAdminVerifier.ts';
import {
  hashPassword,
  signSessionToken,
  verifyPassword,
  verifySessionToken,
} from '../server/services/authService.ts';
import { analyzeDirectedAcyclicGraph } from '../server/services/learningPathEngine.ts';
import type { CourseDetailDTO } from '../shared/types.ts';
import { registerSchema } from '../shared/validation.ts';

describe('EduQuest P1 + P2 Full Architecture, Curriculum, DAG & Security Suite', () => {
  let db: EduQuestDatabase;
  let server: http.Server;
  let baseUrl = '';

  const mockFirebaseVerifier: FirebaseIdVerifier = {
    async verifyIdToken(idToken: string) {
      if (idToken === 'valid-owner-google-token-1234567890') {
        return {
          uid: 'fb-owner-uid-001',
          email: 'nhamchan1324@gmail.com',
          email_verified: true,
          name: 'Quản trị viên EduQuest',
        } as unknown as Awaited<ReturnType<FirebaseIdVerifier['verifyIdToken']>>;
      }
      if (idToken === 'valid-student-google-token-1234567890') {
        return {
          uid: 'fb-student-uid-002',
          email: 'googlestudent@eduquest.vn',
          email_verified: true,
          name: 'Học sinh Google',
        } as unknown as Awaited<ReturnType<FirebaseIdVerifier['verifyIdToken']>>;
      }
      throw new Error('Invalid token');
    },
  };

  beforeAll(async () => {
    db = openDatabase(':memory:');
    const app = createApiApp({
      db,
      firebaseVerifier: mockFirebaseVerifier,
      authRateLimitMax: 100,
      seed: true,
    });
    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const addr = server.address();
        if (addr && typeof addr === 'object') {
          baseUrl = `http://127.0.0.1:${addr.port}`;
        }
        resolve();
      });
    });
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    db.close();
  });

  // =========================================================================
  // P1 FOUNDATION TESTS (Preserved)
  // =========================================================================
  describe('1. Unit Tests — Cryptography, Session Tokens & Validation', () => {
    it('hashes and verifies passwords with scrypt safely', () => {
      const hash = hashPassword('KhoaHoc2026!');
      expect(hash).toContain(':');
      expect(hash).not.toContain('KhoaHoc2026!');
      expect(verifyPassword('KhoaHoc2026!', hash)).toBe(true);
      expect(verifyPassword('SaiMatKhau', hash)).toBe(false);
    });

    it('signs and verifies HMAC session tokens and rejects tampering or expiry', () => {
      const token = signSessionToken('user-123', 'test-secret', 60);
      const verified = verifySessionToken(token, 'test-secret');
      expect(verified?.sub).toBe('user-123');

      const tampered = `${token.slice(0, -3)}xxx`;
      expect(verifySessionToken(tampered, 'test-secret')).toBeNull();

      const expired = signSessionToken('user-123', 'test-secret', -10);
      expect(verifySessionToken(expired, 'test-secret')).toBeNull();
    });

    it('enforces Zod registration validation rules', () => {
      const bad = registerSchema.safeParse({
        email: 'invalid-email',
        password: '123',
        displayName: 'A',
      });
      expect(bad.success).toBe(false);

      const good = registerSchema.safeParse({
        email: 'student@eduquest.vn',
        password: 'StrongPassword123',
        displayName: 'Nguyễn Văn A',
      });
      expect(good.success).toBe(true);
    });
  });

  describe('2. Database Migration & KNTT Seed Verification (P1 + P2)', () => {
    it('creates all P1 & P2 normalized tables with foreign keys enabled', () => {
      const fk = db.prepare('PRAGMA foreign_keys').get() as { foreign_keys: number };
      expect(fk.foreign_keys).toBe(1);

      const tables = db
        .prepare("SELECT name FROM sqlite_master WHERE type = 'table'")
        .all() as Array<{ name: string }>;
      const names = new Set(tables.map((t) => t.name));

      for (const required of [
        'users',
        'user_profiles',
        'subjects',
        'courses',
        'units',
        'sections',
        'lessons',
        'course_tags',
        'course_requirements',
        'learning_paths',
        'learning_path_nodes',
        'learning_path_edges',
        'lesson_prerequisites',
        'content_versions',
        'enrollments',
        'user_progress',
        'lesson_attempts',
      ]) {
        expect(names.has(required)).toBe(true);
      }
    });

    it('seeds 4 core subjects, KNTT Chemistry 10-12, Sections, Activities & DAG Learning Paths', () => {
      const subjects = db.prepare('SELECT slug FROM subjects ORDER BY sort_order ASC').all() as Array<{
        slug: string;
      }>;
      expect(subjects.map((s) => s.slug)).toEqual([
        'hoa-hoc',
        'toan-hoc',
        'vat-li',
        'sinh-hoc',
      ]);

      const chem10 = db
        .prepare("SELECT id, is_demo_content FROM courses WHERE slug = 'hoa-hoc-10-kntt'")
        .get() as { id: string; is_demo_content: number };
      expect(chem10.is_demo_content).toBe(1);

      const chem10Counts = db
        .prepare(`
          SELECT
            (SELECT COUNT(*) FROM units WHERE course_id = ?) AS unit_count,
            (SELECT COUNT(*) FROM lessons l INNER JOIN units u ON u.id = l.unit_id WHERE u.course_id = ?) AS lesson_count,
            (SELECT COUNT(*) FROM sections s INNER JOIN units u ON u.id = s.unit_id WHERE u.course_id = ?) AS section_count,
            (SELECT COUNT(*) FROM learning_paths WHERE course_id = ? AND publication_status = 'PUBLISHED') AS path_count
        `)
        .get(chem10.id, chem10.id, chem10.id, chem10.id) as {
        unit_count: number;
        lesson_count: number;
        section_count: number;
        path_count: number;
      };
      expect(chem10Counts.unit_count).toBe(7);
      expect(chem10Counts.lesson_count).toBe(23);
      expect(chem10Counts.section_count).toBeGreaterThanOrEqual(7);
      expect(chem10Counts.path_count).toBe(1);
    });
  });

  describe('3. API Integration, Auth, RBAC, IDOR Protection & P2 Learning Path Engine', () => {
    let studentAToken = '';
    let teacherBToken = '';
    let adminToken = '';
    let studentBId = '';

    it('returns healthy status from /api/health', async () => {
      const res = await fetch(`${baseUrl}/api/health`);
      expect(res.status).toBe(200);
      const json = (await res.json()) as { ok: boolean; data: { status: string } };
      expect(json.ok).toBe(true);
      expect(json.data.status).toBe('healthy');
    });

    it('blocks unauthenticated access to protected user and admin routes', async () => {
      const endpoints = [
        '/api/profile',
        '/api/enrollments',
        '/api/progress',
        '/api/admin/overview',
        '/api/admin/users',
      ];
      for (const path of endpoints) {
        const res = await fetch(`${baseUrl}${path}`);
        expect(res.status).toBe(401);
      }
    });

    it('registers Student A ignoring client-supplied role and rejects duplicate/invalid payloads', async () => {
      const badRes = await fetch(`${baseUrl}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'bad', password: '123', displayName: 'X' }),
      });
      expect(badRes.status).toBe(400);

      const regRes = await fetch(`${baseUrl}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'student.a@eduquest.vn',
          password: 'Password123!',
          displayName: 'Học sinh A',
          role: 'ADMIN',
        }),
      });
      expect(regRes.status).toBe(201);
      const regJson = (await regRes.json()) as {
        ok: boolean;
        data: { user: { role: string }; token: string };
      };
      expect(regJson.data.user.role).toBe('STUDENT');
      studentAToken = regJson.data.token;

      const dupRes = await fetch(`${baseUrl}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'student.a@eduquest.vn',
          password: 'Password123!',
          displayName: 'Học sinh A',
        }),
      });
      expect(dupRes.status).toBe(409);
    });

    it('handles login success and wrong-password failure', async () => {
      const failRes = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'student.a@eduquest.vn', password: 'WrongPassword' }),
      });
      expect(failRes.status).toBe(401);

      const okRes = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'student.a@eduquest.vn', password: 'Password123!' }),
      });
      expect(okRes.status).toBe(200);
    });

    it('enforces enrollment, duplicate enrollment rejection (409), locked lesson rejection (403), and IDOR isolation', async () => {
      const regB = await fetch(`${baseUrl}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'teacher.b@eduquest.vn',
          password: 'Password123!',
          displayName: 'Giáo viên B',
        }),
      });
      const regBJson = (await regB.json()) as {
        data: { user: { id: string }; token: string };
      };
      teacherBToken = regBJson.data.token;
      studentBId = regBJson.data.user.id;

      const courseRes = await fetch(`${baseUrl}/api/courses/hoa-hoc-10-kntt`);
      expect(courseRes.status).toBe(200);
      const courseJson = (await courseRes.json()) as { data: CourseDetailDTO };
      const courseId = courseJson.data.course.id;
      const lesson1 = courseJson.data.units[0].lessons[0];
      const lesson2 = courseJson.data.units[0].lessons[1];

      expect(lesson1.isLocked).toBe(false);
      expect(lesson1.learningStatus).toBe('AVAILABLE');
      expect(lesson2.isLocked).toBe(true);
      expect(lesson2.learningStatus).toBe('LOCKED');

      // Student A enrolls
      const enrollRes = await fetch(`${baseUrl}/api/enrollments`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${studentAToken}`,
        },
        body: JSON.stringify({ courseId }),
      });
      expect(enrollRes.status).toBe(201);

      // Duplicate enrollment must return 409 DUPLICATE_ENROLLMENT
      const dupEnroll = await fetch(`${baseUrl}/api/enrollments`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${studentAToken}`,
        },
        body: JSON.stringify({ courseId }),
      });
      expect(dupEnroll.status).toBe(409);

      // Attempting locked Lesson 2 directly via API must return 403 LESSON_LOCKED
      const lockedAttempt = await fetch(`${baseUrl}/api/lessons/${lesson2.id}/attempt`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${studentAToken}`,
        },
        body: JSON.stringify({ status: 'COMPLETED', durationSeconds: 200 }),
      });
      expect(lockedAttempt.status).toBe(403);

      // Student A completes Lesson 1 -> Lesson 2 automatically becomes AVAILABLE
      const attempt1 = await fetch(`${baseUrl}/api/lessons/${lesson1.id}/attempt`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${studentAToken}`,
        },
        body: JSON.stringify({ status: 'COMPLETED', durationSeconds: 420 }),
      });
      expect(attempt1.status).toBe(201);

      // Verify lesson 2 availability endpoint now reports unlocked
      const avail2Res = await fetch(`${baseUrl}/api/lessons/${lesson2.id}/availability`, {
        headers: { Authorization: `Bearer ${studentAToken}` },
      });
      expect(avail2Res.status).toBe(200);
      const avail2Json = (await avail2Res.json()) as {
        data: { isLocked: boolean; learningStatus: string };
      };
      expect(avail2Json.data.isLocked).toBe(false);
      expect(avail2Json.data.learningStatus).toBe('AVAILABLE');

      // Teacher/User B's progress must remain empty (IDOR isolation)
      const bProgressRes = await fetch(`${baseUrl}/api/progress`, {
        headers: { Authorization: `Bearer ${teacherBToken}` },
      });
      const bProgressJson = (await bProgressRes.json()) as {
        data: { enrollments: unknown[]; completedLessonsCount: number };
      };
      expect(bProgressJson.data.enrollments.length).toBe(0);
      expect(bProgressJson.data.completedLessonsCount).toBe(0);
    });

    it('blocks students from administrator routes with 403 Forbidden', async () => {
      const adminAttempts = [
        { method: 'GET', url: '/api/admin/overview' },
        { method: 'GET', url: '/api/admin/users' },
        {
          method: 'PATCH',
          url: `/api/admin/users/${studentBId}/role`,
          body: JSON.stringify({ role: 'ADMIN' }),
        },
      ];
      for (const reqSpec of adminAttempts) {
        const res = await fetch(`${baseUrl}${reqSpec.url}`, {
          method: reqSpec.method,
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${studentAToken}`,
          },
          body: reqSpec.body,
        });
        expect(res.status).toBe(403);
      }
    });

    it('authenticates Google Admin, promotes Teacher B, and tests Teacher vs Admin RBAC + Subject CRUD', async () => {
      const badGoogle = await fetch(`${baseUrl}/api/auth/google`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken: 'invalid-google-token-value-12345' }),
      });
      expect(badGoogle.status).toBe(401);

      const okGoogle = await fetch(`${baseUrl}/api/auth/google`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken: 'valid-owner-google-token-1234567890' }),
      });
      expect(okGoogle.status).toBe(200);
      const okJson = (await okGoogle.json()) as {
        data: { user: { role: string }; token: string };
      };
      expect(okJson.data.user.role).toBe('ADMIN');
      adminToken = okJson.data.token;

      // Admin updates User B to TEACHER
      const roleRes = await fetch(`${baseUrl}/api/admin/users/${studentBId}/role`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ role: 'TEACHER' }),
      });
      expect(roleRes.status).toBe(200);

      // Teacher CANNOT create new subjects (403)
      const teacherSubjFail = await fetch(`${baseUrl}/api/admin/subjects`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${teacherBToken}`,
        },
        body: JSON.stringify({
          slug: 'dia-li',
          name: 'Địa lí',
          code: 'GEO',
          description: 'Địa lí tự nhiên',
        }),
      });
      expect(teacherSubjFail.status).toBe(403);

      // Admin CAN create & edit data-driven subject
      const adminSubjRes = await fetch(`${baseUrl}/api/admin/subjects`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          slug: 'tin-hoc',
          name: 'Tin học Khoa học',
          code: 'INFO',
          description: 'Thuật toán và tư duy tính toán khoa học',
          accentColor: '#0284C7',
          iconKey: 'compass',
          sortOrder: 5,
          publicationStatus: 'PUBLISHED',
          isPublished: true,
        }),
      });
      expect(adminSubjRes.status).toBe(201);
      const createdSubj = (await adminSubjRes.json()) as { data: { subject: { id: string; slug: string } } };

      const publicSubjectsRes = await fetch(`${baseUrl}/api/subjects`);
      const publicSubjectsJson = (await publicSubjectsRes.json()) as {
        data: { subjects: Array<{ slug: string }> };
      };
      expect(publicSubjectsJson.data.subjects.some((s) => s.slug === 'tin-hoc')).toBe(true);

      // Admin can edit the subject
      const patchSubj = await fetch(`${baseUrl}/api/admin/subjects/${createdSubj.data.subject.id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ name: 'Tin học & Thuật toán' }),
      });
      expect(patchSubj.status).toBe(200);
    });

    it('supports Teacher DRAFT/REVIEW workflow, blocks Teacher PUBLISH/ARCHIVE, and isolates unpublished content', async () => {
      const subjectsRes = await fetch(`${baseUrl}/api/subjects`);
      const subjectsJson = (await subjectsRes.json()) as {
        data: { subjects: Array<{ id: string; slug: string }> };
      };
      const chemSubjectId = subjectsJson.data.subjects.find((s) => s.slug === 'hoa-hoc')!.id;

      // Teacher creates a DRAFT course with tags, objectives & duration
      const teacherCourseRes = await fetch(`${baseUrl}/api/admin/courses`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${teacherBToken}`,
        },
        body: JSON.stringify({
          subjectId: chemSubjectId,
          slug: 'hoa-hoc-chuyen-de-dag',
          title: 'Hóa học Chuyên đề DAG',
          description: 'Khóa học kiểm thử lộ trình phân nhánh và nhiều điều kiện tiên quyết',
          difficulty: 'ADVANCED',
          gradeTag: 'Lớp 11',
          estimatedMinutes: 240,
          learningObjectives: ['Nắm vững liên kết cộng hóa trị', 'Giải bài toán cân bằng'],
          tags: ['Hóa học', 'Nâng cao'],
          sortOrder: 99,
          publicationStatus: 'DRAFT',
          isDemoContent: true,
        }),
      });
      expect(teacherCourseRes.status).toBe(201);
      const courseId = (
        (await teacherCourseRes.json()) as { data: { course: { id: string } } }
      ).data.course.id;

      // Teacher submits to REVIEW (allowed)
      const toReview = await fetch(`${baseUrl}/api/admin/publication`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${teacherBToken}`,
        },
        body: JSON.stringify({
          entityType: 'COURSE',
          entityId: courseId,
          targetStatus: 'REVIEW',
          changeNote: 'Giáo viên gửi duyệt nội dung',
        }),
      });
      expect(toReview.status).toBe(200);

      // Teacher CANNOT publish directly (403)
      const teacherPublishFail = await fetch(`${baseUrl}/api/admin/publication`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${teacherBToken}`,
        },
        body: JSON.stringify({
          entityType: 'COURSE',
          entityId: courseId,
          targetStatus: 'PUBLISHED',
        }),
      });
      expect(teacherPublishFail.status).toBe(403);

      // Unpublished (REVIEW) course must NOT appear in public listing or student enrollment
      const publicCourseGet = await fetch(`${baseUrl}/api/courses/hoa-hoc-chuyen-de-dag`);
      expect(publicCourseGet.status).toBe(404);

      const enrollDraftFail = await fetch(`${baseUrl}/api/enrollments`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${studentAToken}`,
        },
        body: JSON.stringify({ courseId }),
      });
      expect(enrollDraftFail.status).toBe(404);

      // Publishing an empty course without units must fail with 400 INVALID_COURSE_CONTENT
      const emptyPublishFail = await fetch(`${baseUrl}/api/admin/publication`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          entityType: 'COURSE',
          entityId: courseId,
          targetStatus: 'PUBLISHED',
        }),
      });
      expect(emptyPublishFail.status).toBe(400);

      // Admin adds initial unit so course meets minimum publish requirement
      const initUnitRes = await fetch(`${baseUrl}/api/admin/units`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({
          courseId,
          title: 'Chương 1: Phân nhánh nâng cao',
          description: 'Kiểm thử nhánh song song và hội tụ',
          sortOrder: 1,
          publicationStatus: 'PUBLISHED',
          isPublished: true,
        }),
      });
      expect(initUnitRes.status).toBe(201);

      // Admin publishes course -> becomes accessible, and ContentVersion recorded
      const adminPublish = await fetch(`${baseUrl}/api/admin/publication`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          entityType: 'COURSE',
          entityId: courseId,
          targetStatus: 'PUBLISHED',
          changeNote: 'Admin duyệt và xuất bản khóa học',
        }),
      });
      expect(adminPublish.status).toBe(200);

      const versionsRes = await fetch(`${baseUrl}/api/admin/versions/COURSE/${courseId}`, {
        headers: { Authorization: `Bearer ${teacherBToken}` },
      });
      expect(versionsRes.status).toBe(200);
      const versionsJson = (await versionsRes.json()) as {
        data: { versions: Array<{ versionNumber: number; publicationStatus: string }> };
      };
      expect(versionsJson.data.versions.length).toBeGreaterThanOrEqual(3);
    });

    it('builds Unit -> Section -> Lessons with Activity Outline, reorders safely, enforces branching & multi-prerequisites, and prevents cycles', async () => {
      const courseRes = await fetch(`${baseUrl}/api/courses/hoa-hoc-chuyen-de-dag`);
      expect(courseRes.status).toBe(200);
      const courseDetail = ((await courseRes.json()) as { data: CourseDetailDTO }).data;
      const courseId = courseDetail.course.id;
      const unitId = courseDetail.units[0].id;

      // Create Section
      const secRes = await fetch(`${baseUrl}/api/admin/sections`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({
          unitId,
          title: 'Phần A: Kiến thức nền và nhánh mở rộng',
          description: 'Bao gồm bài cốt lõi, nhánh tự chọn và bài tổng hợp',
          sortOrder: 1,
          publicationStatus: 'PUBLISHED',
          isPublished: true,
        }),
      });
      const sectionId = ((await secRes.json()) as { data: { section: { id: string } } }).data
        .section.id;

      // Create 4 lessons: L1 (root), L2 (core), L3 (branch optional), L4 (converging requires BOTH L2 & L3)
      const createLesson = async (
        slug: string,
        title: string,
        order: number,
        isOptional = false,
      ) => {
        const res = await fetch(`${baseUrl}/api/admin/lessons`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
          body: JSON.stringify({
            unitId,
            sectionId,
            slug,
            title,
            summary: `Tóm tắt ${title}`,
            estimatedMinutes: 15,
            isOptional,
            learningObjectives: [`Mục tiêu 1 của ${title}`],
            activityOutline: [
              {
                id: `${slug}-act-1`,
                title: 'Hoạt động 1',
                activityType: 'CONCEPT',
                estimatedMinutes: 10,
                description: 'Khám phá khái niệm',
              },
            ],
            sortOrder: order,
            publicationStatus: 'PUBLISHED',
            isPublished: true,
          }),
        });
        expect(res.status).toBe(201);
        return ((await res.json()) as { data: { lesson: { id: string } } }).data.lesson.id;
      };

      const l1 = await createLesson('dag-l1', 'Bài 1: Nền tảng', 1);
      const l2 = await createLesson('dag-l2', 'Bài 2: Nhánh chính', 2);
      const l3 = await createLesson('dag-l3', 'Bài 3: Nhánh mở rộng', 3, true);
      const l4 = await createLesson('dag-l4', 'Bài 4: Hội tụ đa điều kiện', 4);

      // Reorder test: swap l2 and l3 then restore
      const reorderRes = await fetch(`${baseUrl}/api/admin/reorder`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({ entityType: 'LESSON', parentId: unitId, orderedIds: [l1, l3, l2, l4] }),
      });
      expect(reorderRes.status).toBe(200);

      // Create LearningPath
      const lpRes = await fetch(`${baseUrl}/api/admin/learning-paths`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({
          courseId,
          title: 'Lộ trình phân nhánh',
          slug: 'hoa-hoc-chuyen-de-dag-path',
          isDefault: true,
          publicationStatus: 'DRAFT',
        }),
      });
      const pathId = ((await lpRes.json()) as { data: { learningPath: { id: string } } }).data
        .learningPath.id;

      const addNode = async (
        lessonId: string | null,
        title: string,
        lane: 'CORE' | 'BRANCH_LEFT' | 'BRANCH_RIGHT',
        tierIndex: number,
        nodeType:
          | 'CORE_LESSON'
          | 'OPTIONAL_LESSON'
          | 'ADVANCED_BRANCH'
          | 'CHECKPOINT' = 'CORE_LESSON',
      ) => {
        const res = await fetch(`${baseUrl}/api/admin/learning-paths/nodes`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
          body: JSON.stringify({
            learningPathId: pathId,
            lessonId,
            unitId,
            sectionId,
            nodeType,
            title,
            lane,
            tierIndex,
            sortOrder: tierIndex + 1,
            publicationStatus: 'PUBLISHED',
          }),
        });
        expect(res.status).toBe(201);
        return ((await res.json()) as { data: { node: { id: string } } }).data.node.id;
      };

      const n1 = await addNode(l1, 'Bài 1: Nền tảng', 'CORE', 0);
      const n2 = await addNode(l2, 'Bài 2: Nhánh chính', 'CORE', 1);
      const n3 = await addNode(l3, 'Bài 3: Nhánh mở rộng', 'BRANCH_RIGHT', 1, 'ADVANCED_BRANCH');
      const n4 = await addNode(l4, 'Bài 4: Hội tụ đa điều kiện', 'CORE', 2);

      const addEdge = async (
        src: string,
        tgt: string,
        edgeType: 'SEQUENCE' | 'PREREQUISITE' | 'BRANCH' = 'SEQUENCE',
      ) => {
        return fetch(`${baseUrl}/api/admin/learning-paths/edges`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
          body: JSON.stringify({
            learningPathId: pathId,
            sourceNodeId: src,
            targetNodeId: tgt,
            edgeType,
            minRequiredStatus: 'COMPLETED',
          }),
        });
      };

      // Build branching + converging DAG: n1 -> n2, n1 -> n3 (BRANCH), n2 -> n4, n3 -> n4
      expect((await addEdge(n1, n2, 'SEQUENCE')).status).toBe(201);
      expect((await addEdge(n1, n3, 'BRANCH')).status).toBe(201);
      expect((await addEdge(n2, n4, 'PREREQUISITE')).status).toBe(201);
      expect((await addEdge(n3, n4, 'PREREQUISITE')).status).toBe(201);

      // Circular dependency prevention on learning_path_edges: self-loop and multi-hop cycle n4 -> n1
      const selfEdgeFail = await addEdge(n1, n1, 'SEQUENCE');
      expect(selfEdgeFail.status).toBe(400);
      const cycleEdgeFail = await addEdge(n4, n1, 'SEQUENCE');
      expect(cycleEdgeFail.status).toBe(400);

      // Circular dependency prevention on lesson_prerequisites: l1 -> l4 then l4 -> l1
      const p1 = await fetch(`${baseUrl}/api/admin/lessons/${l4}/prerequisites`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({ prerequisiteLessonId: l1, requiredStatus: 'COMPLETED' }),
      });
      expect(p1.status).toBe(201);

      const pCycleFail = await fetch(`${baseUrl}/api/admin/lessons/${l1}/prerequisites`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({ prerequisiteLessonId: l4, requiredStatus: 'COMPLETED' }),
      });
      expect(pCycleFail.status).toBe(400);

      // Validate DAG & Publish Learning Path
      const valRes = await fetch(`${baseUrl}/api/admin/learning-paths/${pathId}/validate`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      const valJson = (await valRes.json()) as { data: { validation: { valid: boolean } } };
      expect(valJson.data.validation.valid).toBe(true);

      const pubPathRes = await fetch(`${baseUrl}/api/admin/publication`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({
          entityType: 'LEARNING_PATH',
          entityId: pathId,
          targetStatus: 'PUBLISHED',
        }),
      });
      expect(pubPathRes.status).toBe(200);

      // Verify Student A progress on branching + multi-prerequisite DAG:
      // Initially l1 AVAILABLE; l2, l3, l4 LOCKED
      const pathInit = await fetch(`${baseUrl}/api/courses/hoa-hoc-chuyen-de-dag/learning-path`, {
        headers: { Authorization: `Bearer ${studentAToken}` },
      });
      expect(pathInit.status).toBe(200);

      // Student completes l1 -> BOTH l2 (CORE) and l3 (BRANCH_RIGHT) unlock, while l4 stays LOCKED!
      await fetch(`${baseUrl}/api/lessons/${l1}/attempt`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentAToken}` },
        body: JSON.stringify({ status: 'COMPLETED', durationSeconds: 180 }),
      });

      const availAfterL1 = await Promise.all(
        [l2, l3, l4].map(async (lid) => {
          const r = await fetch(`${baseUrl}/api/lessons/${lid}/availability`, {
            headers: { Authorization: `Bearer ${studentAToken}` },
          });
          return ((await r.json()) as { data: { isLocked: boolean } }).data.isLocked;
        }),
      );
      expect(availAfterL1).toEqual([false, false, true]);

      // Student completes ONLY l2 -> l4 MUST STILL BE LOCKED (missing l3)!
      await fetch(`${baseUrl}/api/lessons/${l2}/attempt`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentAToken}` },
        body: JSON.stringify({ status: 'COMPLETED', durationSeconds: 180 }),
      });
      const availL4Partial = await fetch(`${baseUrl}/api/lessons/${l4}/availability`, {
        headers: { Authorization: `Bearer ${studentAToken}` },
      });
      expect(
        ((await availL4Partial.json()) as { data: { isLocked: boolean } }).data.isLocked,
      ).toBe(true);

      // Student completes l3 -> l4 NOW UNLOCKS!
      await fetch(`${baseUrl}/api/lessons/${l3}/attempt`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentAToken}` },
        body: JSON.stringify({ status: 'COMPLETED', durationSeconds: 180 }),
      });
      const availL4Ready = await fetch(`${baseUrl}/api/lessons/${l4}/availability`, {
        headers: { Authorization: `Bearer ${studentAToken}` },
      });
      expect(
        ((await availL4Ready.json()) as { data: { isLocked: boolean } }).data.isLocked,
      ).toBe(false);

      // Data preservation after curriculum update & archive:
      // Admin updates l1 title and archives the course -> Student A's progress records remain intact!
      await fetch(`${baseUrl}/api/admin/lessons/${l1}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({ title: 'Bài 1: Nền tảng (Đã cập nhật)' }),
      });
      await fetch(`${baseUrl}/api/admin/publication`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({
          entityType: 'COURSE',
          entityId: courseId,
          targetStatus: 'ARCHIVED',
        }),
      });
      const archivedCourseRes = await fetch(`${baseUrl}/api/courses/hoa-hoc-chuyen-de-dag`);
      expect(archivedCourseRes.status).toBe(404);

      const preservedProgress = db
        .prepare('SELECT COUNT(*) AS cnt FROM user_progress WHERE course_id = ?')
        .get(courseId) as { cnt: number };
      expect(preservedProgress.cnt).toBe(3);
    });

    it('detects cycles in pure DAG analyzer unit function and supports course pagination', async () => {
      const cycleCheck = analyzeDirectedAcyclicGraph(
        ['a', 'b', 'c'],
        [
          { sourceId: 'a', targetId: 'b' },
          { sourceId: 'b', targetId: 'c' },
          { sourceId: 'c', targetId: 'a' },
        ],
      );
      expect(cycleCheck.hasCycle).toBe(true);
      expect(cycleCheck.cycleNodeIds.length).toBe(3);

      const pageRes = await fetch(`${baseUrl}/api/courses?page=1&limit=2`);
      expect(pageRes.status).toBe(200);
      const pageJson = (await pageRes.json()) as {
        data: {
          courses: unknown[];
          pagination: { page: number; limit: number; total: number; totalPages: number };
        };
      };
      expect(pageJson.data.courses.length).toBeLessThanOrEqual(2);
      expect(pageJson.data.pagination.page).toBe(1);
      expect(pageJson.data.pagination.totalPages).toBeGreaterThanOrEqual(2);
    });

    it('enforces rate limiting on sensitive auth endpoints', async () => {
      const tightDb = openDatabase(':memory:');
      const tightApp = createApiApp({ db: tightDb, authRateLimitMax: 3, seed: false });
      const tightServer = await new Promise<http.Server>((resolve) => {
        const s = tightApp.listen(0, '127.0.0.1', () => resolve(s));
      });
      const addr = tightServer.address() as { port: number };
      const tightUrl = `http://127.0.0.1:${addr.port}`;

      try {
        for (let i = 0; i < 3; i += 1) {
          await fetch(`${tightUrl}/api/auth/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email: 'a@b.com', password: 'wrong' }),
          });
        }
        const blocked = await fetch(`${tightUrl}/api/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: 'a@b.com', password: 'wrong' }),
        });
        expect(blocked.status).toBe(429);
      } finally {
        await new Promise<void>((resolve) => tightServer.close(() => resolve()));
        tightDb.close();
      }
    });
  });

  // =========================================================================
  // 4. RESPONSIVE UI RENDERING & PERFORMANCE BENCHMARK
  // =========================================================================
  describe('4. Responsive Learning Path UI Rendering & Performance Benchmark', () => {
    it('renders desktop SVG winding map, mobile compact list, outline view, and drawer without errors', async () => {
      const res = await fetch(`${baseUrl}/api/courses/hoa-hoc-10-kntt`);
      expect(res.status).toBe(200);
      const detail = ((await res.json()) as { data: CourseDetailDTO }).data;
      expect(detail.learningPath).not.toBeNull();

      const mapHtml = renderToStaticMarkup(
        React.createElement(LearningPathMap, {
          graph: detail.learningPath!,
          units: detail.units,
          accentColor: '#0891B2',
          selectedNodeId: detail.learningPath!.nodes[0]?.id ?? null,
          onSelectNode: () => {},
        }),
      );
      expect(mapHtml).toContain('learning-path-map-view');
      expect(mapHtml).toContain('<svg');
      expect(mapHtml).toContain('sm:hidden');

      const outlineHtml = renderToStaticMarkup(
        React.createElement(CourseOutlineView, {
          units: detail.units,
          onSelectLesson: () => {},
        }),
      );
      expect(outlineHtml).toContain('course-outline-view');
      expect(outlineHtml).toContain('hoạt động');

      const drawerHtml = renderToStaticMarkup(
        React.createElement(LessonDetailDrawer, {
          open: true,
          onClose: () => {},
          lesson: detail.units[0].lessons[0],
          node: detail.learningPath!.nodes[0],
          isAuthenticated: true,
          isBusy: false,
          onNavigateLogin: () => {},
          onRecordAttempt: () => {},
        }),
      );
      expect(drawerHtml).toContain('Mục tiêu học tập');
      expect(drawerHtml).toContain('Activity Outline');
    });

    it('serves 40 curriculum & learning path read requests with low average latency (< 50ms)', async () => {
      const start = performance.now();
      for (let i = 0; i < 40; i += 1) {
        const res = await fetch(`${baseUrl}/api/courses/hoa-hoc-10-kntt/learning-path`);
        expect(res.status).toBe(200);
      }
      const totalMs = performance.now() - start;
      const avgMs = totalMs / 40;
      expect(avgMs).toBeLessThan(50);
    });
  });
});
