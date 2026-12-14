import http from 'node:http';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CourseOutlineView } from '../components/CourseOutlineView.tsx';
import { LearningPathMap } from '../components/LearningPathMap.tsx';
import { LessonDetailDrawer } from '../components/LessonDetailDrawer.tsx';
import { FeedbackPanel } from '../components/player/FeedbackPanel.tsx';
import { QuestionRenderer } from '../components/player/QuestionRenderer.tsx';
import { ScienceContentRenderer } from '../components/science/ScienceContentRenderer.tsx';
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
import { buildQuestionFeedback } from '../shared/feedbackEngine.ts';
import { DEFAULT_GRADING_RULE } from '../shared/questionRegistry.ts';
import {
  resolveLearningStatusFromAccuracy,
  scoreQuestionOutcome,
  summarizeSessionScores,
} from '../shared/scoringEngine.ts';
import type {
  CourseDetailDTO,
  InteractiveLessonPlayerDTO,
  QuestionContentPayload,
} from '../shared/types.ts';
import { validateQuestionAnswer } from '../shared/validationEngine.ts';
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

  // =========================================================================
  // 5. P3 INTERACTIVE LESSON ENGINE, SCIENTIFIC VALIDATION & SECURITY
  // =========================================================================
  describe('5. P3 Interactive Lesson Engine — Scientific Validation, Sessions, Security & Versioning', () => {
    it('validates all 12 question types deterministically with scientific rules and zero-eval math/chemistry parsing', () => {
      // 1. MULTIPLE_CHOICE
      const mc = validateQuestionAnswer(
        {
          questionType: 'MULTIPLE_CHOICE',
          content: {
            promptBlocks: [{ type: 'text', text: 'Chọn A' }],
            options: [
              { id: 'a', key: 'A', text: 'A', blocks: [] },
              { id: 'b', key: 'B', text: 'B', blocks: [] },
            ],
          },
          answerKey: { correctOptionId: 'a' },
          gradingRule: DEFAULT_GRADING_RULE,
        },
        { type: 'MULTIPLE_CHOICE', selectedOptionId: 'a' },
      );
      expect(mc.isCorrect).toBe(true);
      expect(mc.partialRatio).toBe(1);

      // 2. MULTIPLE_SELECT (partial credit)
      const msPartial = validateQuestionAnswer(
        {
          questionType: 'MULTIPLE_SELECT',
          content: {
            promptBlocks: [{ type: 'text', text: 'Chọn nhiều' }],
            options: [
              { id: '1', key: 'A', text: '1', blocks: [] },
              { id: '2', key: 'B', text: '2', blocks: [] },
              { id: '3', key: 'C', text: '3', blocks: [] },
            ],
          },
          answerKey: { correctOptionIds: ['1', '2'] },
          gradingRule: { ...DEFAULT_GRADING_RULE, partialCreditEnabled: true },
        },
        { type: 'MULTIPLE_SELECT', selectedOptionIds: ['1'] },
      );
      expect(msPartial.isCorrect).toBe(false);
      expect(msPartial.partialRatio).toBe(0.5);

      // 3. FILL_IN_THE_BLANK (normalization & case sensitivity)
      const fib = validateQuestionAnswer(
        {
          questionType: 'FILL_IN_THE_BLANK',
          content: { promptBlocks: [{ type: 'text', text: 'Điền' }], blanksCount: 2 },
          answerKey: {
            blankAcceptedAnswers: [
              { blankIndex: 0, accepted: ['proton'], caseSensitive: false },
              { blankIndex: 1, accepted: ['neutron'], caseSensitive: false },
            ],
          },
          gradingRule: { ...DEFAULT_GRADING_RULE, partialCreditEnabled: true },
        },
        { type: 'FILL_IN_THE_BLANK', blanks: ['  PROTON ', 'electron'] },
      );
      expect(fib.isCorrect).toBe(false);
      expect(fib.partialRatio).toBe(0.5);

      // 4. MATCHING_PAIRS
      const match = validateQuestionAnswer(
        {
          questionType: 'MATCHING_PAIRS',
          content: {
            promptBlocks: [{ type: 'text', text: 'Ghép' }],
            leftItems: [
              { id: 'l1', text: 'H' },
              { id: 'l2', text: 'O' },
            ],
            rightItems: [
              { id: 'r1', text: '1' },
              { id: 'r2', text: '16' },
            ],
          },
          answerKey: { correctPairs: { l1: 'r1', l2: 'r2' } },
          gradingRule: DEFAULT_GRADING_RULE,
        },
        { type: 'MATCHING_PAIRS', pairs: { l1: 'r1', l2: 'r2' } },
      );
      expect(match.isCorrect).toBe(true);

      // 5. ORDERING
      const order = validateQuestionAnswer(
        {
          questionType: 'ORDERING',
          content: {
            promptBlocks: [{ type: 'text', text: 'Sắp xếp' }],
            orderItems: [
              { id: 's1', text: '1s' },
              { id: 's2', text: '2s' },
              { id: 's3', text: '2p' },
            ],
          },
          answerKey: { correctOrder: ['s1', 's2', 's3'] },
          gradingRule: DEFAULT_GRADING_RULE,
        },
        { type: 'ORDERING', orderedIds: ['s1', 's2', 's3'] },
      );
      expect(order.isCorrect).toBe(true);

      // 6. DRAG_AND_DROP
      const dnd = validateQuestionAnswer(
        {
          questionType: 'DRAG_AND_DROP',
          content: {
            promptBlocks: [{ type: 'text', text: 'Phân loại' }],
            dragItems: [
              { id: 'na', text: 'Na' },
              { id: 'cl', text: 'Cl' },
            ],
            dropZones: [
              { id: 'k', title: 'Kim loại' },
              { id: 'p', title: 'Phi kim' },
            ],
          },
          answerKey: { correctPlacements: { na: 'k', cl: 'p' } },
          gradingRule: DEFAULT_GRADING_RULE,
        },
        { type: 'DRAG_AND_DROP', placements: { na: 'k', cl: 'p' } },
      );
      expect(dnd.isCorrect).toBe(true);

      // 7. NUMERICAL_CALCULATION (unit conversion + sigfigs)
      const numUnit = validateQuestionAnswer(
        {
          questionType: 'NUMERICAL_CALCULATION',
          content: { promptBlocks: [{ type: 'text', text: 'Tính điện áp' }] },
          answerKey: {
            numerical: {
              targetValue: 1.1,
              acceptedUnit: 'V',
              unitRequired: true,
              toleranceAbs: 0.02,
              significantFigures: 2,
            },
          },
          gradingRule: { ...DEFAULT_GRADING_RULE, partialCreditEnabled: true },
        },
        { type: 'NUMERICAL_CALCULATION', rawValue: '1100', unit: 'mV' },
      );
      expect(numUnit.isCorrect).toBe(true);

      const numSigMismatch = validateQuestionAnswer(
        {
          questionType: 'NUMERICAL_CALCULATION',
          content: { promptBlocks: [{ type: 'text', text: 'Tính điện áp' }] },
          answerKey: {
            numerical: {
              targetValue: 1.1,
              acceptedUnit: 'V',
              unitRequired: true,
              toleranceAbs: 0.02,
              significantFigures: 3,
            },
          },
          gradingRule: { ...DEFAULT_GRADING_RULE, partialCreditEnabled: true },
        },
        { type: 'NUMERICAL_CALCULATION', rawValue: '1.1', unit: 'V' },
      );
      expect(numSigMismatch.isCorrect).toBe(false);
      expect(numSigMismatch.partialRatio).toBeGreaterThan(0);

      // 8a. EQUATION_COMPLETION (Mathematical AST equivalence without eval)
      const mathEq = validateQuestionAnswer(
        {
          questionType: 'EQUATION_COMPLETION',
          content: { promptBlocks: [{ type: 'text', text: 'Rút gọn' }], equationMode: 'MATH' },
          answerKey: {
            equation: {
              mode: 'MATH',
              acceptedExpressions: ['3*x^2 - 6*x'],
              variables: ['x'],
            },
          },
          gradingRule: DEFAULT_GRADING_RULE,
        },
        { type: 'EQUATION_COMPLETION', expression: '3*x*(x - 2)' },
      );
      expect(mathEq.isCorrect).toBe(true);

      const unsafeMath = validateQuestionAnswer(
        {
          questionType: 'EQUATION_COMPLETION',
          content: { promptBlocks: [{ type: 'text', text: 'Biểu thức' }], equationMode: 'MATH' },
          answerKey: {
            equation: {
              mode: 'MATH',
              acceptedExpressions: ['2*x'],
              variables: ['x'],
            },
          },
          gradingRule: DEFAULT_GRADING_RULE,
        },
        { type: 'EQUATION_COMPLETION', expression: 'process.exit(1)' },
      );
      expect(unsafeMath.isCorrect).toBe(false);

      // 8b. EQUATION_COMPLETION (Chemical stoichiometry + reduced check)
      const chemOk = validateQuestionAnswer(
        {
          questionType: 'EQUATION_COMPLETION',
          content: { promptBlocks: [{ type: 'text', text: 'Cân bằng' }], equationMode: 'CHEM' },
          answerKey: {
            equation: {
              mode: 'CHEM',
              acceptedExpressions: ['Cu + 4HNO3 -> Cu(NO3)2 + 2NO2 + 2H2O'],
              requireReducedStoichiometry: true,
            },
          },
          gradingRule: DEFAULT_GRADING_RULE,
        },
        { type: 'EQUATION_COMPLETION', expression: 'Cu + 4HNO3 -> Cu(NO3)2 + 2NO2 + 2H2O' },
      );
      expect(chemOk.isCorrect).toBe(true);

      const chemUnreduced = validateQuestionAnswer(
        {
          questionType: 'EQUATION_COMPLETION',
          content: { promptBlocks: [{ type: 'text', text: 'Cân bằng' }], equationMode: 'CHEM' },
          answerKey: {
            equation: {
              mode: 'CHEM',
              acceptedExpressions: ['Cu + 4HNO3 -> Cu(NO3)2 + 2NO2 + 2H2O'],
              requireReducedStoichiometry: true,
            },
          },
          gradingRule: { ...DEFAULT_GRADING_RULE, partialCreditEnabled: true },
        },
        { type: 'EQUATION_COMPLETION', expression: '2Cu + 8HNO3 -> 2Cu(NO3)2 + 4NO2 + 4H2O' },
      );
      expect(chemUnreduced.isCorrect).toBe(false);
      expect(chemUnreduced.partialRatio).toBe(0);
      expect(chemUnreduced.diagnosticCode).toBe('COEFFICIENTS_NOT_REDUCED');

      // 9. IMAGE_BASED
      const img = validateQuestionAnswer(
        {
          questionType: 'IMAGE_BASED',
          content: {
            promptBlocks: [{ type: 'text', text: 'Chọn vùng' }],
            diagram: { kind: 'CHEMISTRY_APPARATUS', title: 'Lab', hotspots: [] },
          },
          answerKey: { correctRegionIds: ['hs-1'] },
          gradingRule: DEFAULT_GRADING_RULE,
        },
        { type: 'IMAGE_BASED', selectedRegionIds: ['hs-1'] },
      );
      expect(img.isCorrect).toBe(true);

      // 10. GRAPH_INTERPRETATION (coordinate)
      const graph = validateQuestionAnswer(
        {
          questionType: 'GRAPH_INTERPRETATION',
          content: {
            promptBlocks: [{ type: 'text', text: 'Đỉnh đồ thị' }],
            graphAnswerMode: 'COORDINATE',
            diagram: {
              kind: 'COORDINATE_GRAPH',
              title: 'G',
              xRange: [-5, 5],
              yRange: [-5, 5],
            },
          },
          answerKey: { graphCoordinate: { x: 2, y: 4, tolerance: 0.5 } },
          gradingRule: DEFAULT_GRADING_RULE,
        },
        { type: 'GRAPH_INTERPRETATION', coordinate: { x: 2.2, y: 4.1 } },
      );
      expect(graph.isCorrect).toBe(true);

      // 11. SCIENTIFIC_LABELING
      const lbl = validateQuestionAnswer(
        {
          questionType: 'SCIENTIFIC_LABELING',
          content: {
            promptBlocks: [{ type: 'text', text: 'Gắn nhãn' }],
            diagram: { kind: 'BIOLOGY_CELL', title: 'Cell', hotspots: [] },
            labelChoices: [
              { id: 'l1', text: 'Nhân' },
              { id: 'l2', text: 'Ti thể' },
            ],
          },
          answerKey: { correctLabels: { z1: 'l1', z2: 'l2' } },
          gradingRule: DEFAULT_GRADING_RULE,
        },
        { type: 'SCIENTIFIC_LABELING', labels: { z1: 'l1', z2: 'l2' } },
      );
      expect(lbl.isCorrect).toBe(true);

      // 12. SHORT_WRITTEN_ANSWER (keyword rubric + manual review routing)
      const shortAuto = validateQuestionAnswer(
        {
          questionType: 'SHORT_WRITTEN_ANSWER',
          content: { promptBlocks: [{ type: 'text', text: 'Giải thích' }], maxLength: 400 },
          answerKey: {
            shortAnswer: {
              acceptedAnswers: [],
              requiredKeywords: ['nhiệt phân', 'nước vôi trong'],
              manualReviewWhenNoMatch: true,
            },
          },
          gradingRule: DEFAULT_GRADING_RULE,
        },
        {
          type: 'SHORT_WRITTEN_ANSWER',
          text: 'Nung nóng xảy ra phản ứng nhiệt phân tạo khí làm đục nước vôi trong.',
        },
      );
      expect(shortAuto.isCorrect).toBe(true);

      const shortManual = validateQuestionAnswer(
        {
          questionType: 'SHORT_WRITTEN_ANSWER',
          content: { promptBlocks: [{ type: 'text', text: 'Tự luận' }], maxLength: 500 },
          answerKey: {
            shortAnswer: {
              acceptedAnswers: [],
              requiredKeywords: ['năng lượng hoạt hóa'],
              manualReviewWhenNoMatch: true,
            },
          },
          gradingRule: DEFAULT_GRADING_RULE,
        },
        {
          type: 'SHORT_WRITTEN_ANSWER',
          text: 'Giải thích cơ chế phản ứng theo thuyết va chạm hiệu quả.',
        },
      );
      expect(shortManual.requiresManualReview).toBe(true);

      // ScoringEngine thresholds & P4 reward hook payload
      expect(resolveLearningStatusFromAccuracy(92)).toBe('MASTERED');
      expect(resolveLearningStatusFromAccuracy(75)).toBe('COMPLETED');
      expect(resolveLearningStatusFromAccuracy(40)).toBe('REVIEW_REQUIRED');
      const scored = scoreQuestionOutcome(mc, DEFAULT_GRADING_RULE);
      expect(scored.awardedScore).toBe(10);
      const summary = summarizeSessionScores({
        lessonId: 'l-1',
        courseId: 'c-1',
        sessionId: 's-1',
        completionSeconds: 60,
        items: [
          {
            isAnswered: true,
            isCorrect: true,
            partialRatio: 1,
            awardedScore: 9,
            maxScore: 10,
            manualReviewStatus: 'NONE',
          },
          {
            isAnswered: true,
            isCorrect: true,
            partialRatio: 1,
            awardedScore: 9,
            maxScore: 10,
            manualReviewStatus: 'NONE',
          },
        ],
      });
      expect(summary.accuracyRate).toBe(90);
      expect(summary.achievedLearningStatus).toBe('MASTERED');
      expect(summary.p4RewardPayload.mastered).toBe(true);
    });

    it('seeds all 12 question types across all 4 subjects and isolates answer keys during active sessions', async () => {
      const typeRows = db
        .prepare('SELECT DISTINCT question_type FROM questions')
        .all() as Array<{ question_type: string }>;
      expect(typeRows.length).toBe(12);

      // Register fresh P3 student
      const regP3 = await fetch(`${baseUrl}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'student.p3@eduquest.vn',
          password: 'Password123!',
          displayName: 'Học sinh P3',
        }),
      });
      expect(regP3.status).toBe(201);
      const { token: studentP3Token } = ((await regP3.json()) as {
        data: { token: string };
      }).data;

      // Register second student for cross-user IDOR isolation test
      const regIntruder = await fetch(`${baseUrl}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'intruder.p3@eduquest.vn',
          password: 'Password123!',
          displayName: 'Intruder P3',
        }),
      });
      const { token: intruderToken } = ((await regIntruder.json()) as {
        data: { token: string };
      }).data;

      // Course detail exposes interactive question counts
      const courseRes = await fetch(`${baseUrl}/api/courses/hoa-hoc-10-kntt`);
      const courseDetail = ((await courseRes.json()) as { data: CourseDetailDTO }).data;
      const lesson1 = courseDetail.units[0].lessons[0];
      const lesson2 = courseDetail.units[0].lessons[1];
      expect(lesson1.interactiveQuestionCount ?? 0).toBeGreaterThanOrEqual(4);

      // Locked lesson 2 cannot start interactive session (403 LESSON_LOCKED)
      const lockedStart = await fetch(`${baseUrl}/api/lessons/${lesson2.id}/sessions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${studentP3Token}`,
        },
        body: JSON.stringify({}),
      });
      expect(lockedStart.status).toBe(403);

      // Enroll studentP3 and start Lesson 1 session
      await fetch(`${baseUrl}/api/enrollments`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${studentP3Token}`,
        },
        body: JSON.stringify({ courseId: courseDetail.course.id }),
      });

      const startRes = await fetch(`${baseUrl}/api/lessons/${lesson1.id}/sessions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${studentP3Token}`,
        },
        body: JSON.stringify({}),
      });
      expect(startRes.status).toBe(201);
      const startPayload = await startRes.text();
      // Security assertion: answer keys & explanations must NOT leak before grading!
      expect(startPayload).not.toContain('"answerKey"');
      expect(startPayload).not.toContain('"correctOptionId"');
      expect(startPayload).not.toContain('"explanation"');

      const player = JSON.parse(startPayload).data as InteractiveLessonPlayerDTO;
      expect(player.items.length).toBeGreaterThanOrEqual(4);

      // Cross-user IDOR: Intruder cannot read studentP3's session
      const idorGet = await fetch(`${baseUrl}/api/sessions/${player.session.id}`, {
        headers: { Authorization: `Bearer ${intruderToken}` },
      });
      expect(idorGet.status).toBe(403);

      // Autosave & Resume preserves draft answers
      const item1 = player.items[0];
      const sampleAns = { type: 'MULTIPLE_CHOICE' as const, selectedOptionId: 'opt-b' };
      const saveRes = await fetch(`${baseUrl}/api/sessions/${player.session.id}/answer`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${studentP3Token}`,
        },
        body: JSON.stringify({
          activityQuestionId: item1.activityQuestionId,
          answer: sampleAns,
          currentQuestionIndex: 1,
        }),
      });
      expect(saveRes.status).toBe(200);

      const resumeRes = await fetch(`${baseUrl}/api/lessons/${lesson1.id}/sessions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${studentP3Token}`,
        },
        body: JSON.stringify({}),
      });
      const resumed = (await resumeRes.json()).data as InteractiveLessonPlayerDTO;
      expect(resumed.session.id).toBe(player.session.id);
      expect(resumed.items[0].savedAnswer).toEqual(sampleAns);

      // Immediate check on practice question returns grading feedback
      const checkRes = await fetch(`${baseUrl}/api/sessions/${player.session.id}/check`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${studentP3Token}`,
        },
        body: JSON.stringify({
          activityQuestionId: item1.activityQuestionId,
          answer: sampleAns,
        }),
      });
      expect(checkRes.status).toBe(200);

      // Submit session with partial/unanswered items (<60% -> REVIEW_REQUIRED) + idempotent replay
      const idempotencyKey = 'submit-key-lesson1-attempt1';
      const submitFail1 = await fetch(`${baseUrl}/api/sessions/${player.session.id}/submit`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${studentP3Token}`,
        },
        body: JSON.stringify({
          idempotencyKey,
          completionSeconds: 95,
        }),
      });
      expect(submitFail1.status).toBe(200);
      const sub1 = (await submitFail1.json()).data as InteractiveLessonPlayerDTO;
      expect(sub1.result).not.toBeNull();
      expect(sub1.result!.accuracyRate).toBeLessThan(60);
      expect(sub1.result!.achievedLearningStatus).toBe('REVIEW_REQUIRED');

      // Duplicate submission with same idempotencyKey returns identical result without double counting
      const submitReplay = await fetch(`${baseUrl}/api/sessions/${player.session.id}/submit`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${studentP3Token}`,
        },
        body: JSON.stringify({ idempotencyKey, completionSeconds: 95 }),
      });
      expect(submitReplay.status).toBe(200);
      const subReplay = (await submitReplay.json()).data as InteractiveLessonPlayerDTO;
      expect(subReplay.result!.id).toBe(sub1.result!.id);
    });

    it('enforces immutable QuestionVersion isolation, Admin/Teacher RBAC, and manual review re-scoring', async () => {
      const adminGoogle = await fetch(`${baseUrl}/api/auth/google`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken: 'valid-owner-google-token-1234567890' }),
      });
      const adminToken = ((await adminGoogle.json()) as { data: { token: string } }).data.token;

      const regTeacher = await fetch(`${baseUrl}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'teacher.p3.cms@eduquest.vn',
          password: 'Password123!',
          displayName: 'Giáo viên P3',
        }),
      });
      const regTeacherJson = (await regTeacher.json()) as {
        data: { user: { id: string }; token: string };
      };
      const teacherToken = regTeacherJson.data.token;
      await fetch(`${baseUrl}/api/admin/users/${regTeacherJson.data.user.id}/role`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ role: 'TEACHER' }),
      });

      const subjRow = db
        .prepare("SELECT id FROM subjects WHERE slug = 'hoa-hoc'")
        .get() as { id: string };

      // Teacher creates a draft question
      const createQRes = await fetch(`${baseUrl}/api/admin/questions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${teacherToken}`,
        },
        body: JSON.stringify({
          subjectId: subjRow.id,
          topic: 'Khối lượng mol H2O',
          difficulty: 'BASIC',
          questionType: 'MULTIPLE_CHOICE',
          publicationStatus: 'DRAFT',
          tags: ['version-test'],
          content: {
            promptBlocks: [{ type: 'text', text: 'Khối lượng mol của H2O bằng bao nhiêu?' }],
            options: [
              { id: 'v1-a', key: 'A', text: '18 g/mol', blocks: [] },
              { id: 'v1-b', key: 'B', text: '16 g/mol', blocks: [] },
            ],
          },
          answerKey: { correctOptionId: 'v1-a' },
          gradingRule: DEFAULT_GRADING_RULE,
          explanation: {
            correctFeedback: 'H2O = 2*1 + 16 = 18 g/mol.',
            incorrectFeedback: 'Tính lại tổng nguyên tử khối.',
            detailedSteps: [],
            scientificReference: '',
            relatedConcepts: [],
            reviewRecommendation: '',
          },
          changeNote: 'Phiên bản đầu',
        }),
      });
      expect(createQRes.status).toBe(201);
      const { question: createdQ } = ((await createQRes.json()) as {
        data: { question: { id: string; currentVersionId: string } };
      }).data;

      // Teacher CANNOT publish question (403)
      const teacherPubFail = await fetch(
        `${baseUrl}/api/admin/questions/${createdQ.id}/publication`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${teacherToken}`,
          },
          body: JSON.stringify({ targetStatus: 'PUBLISHED' }),
        },
      );
      expect(teacherPubFail.status).toBe(403);

      // Admin CAN publish question
      const adminPubOk = await fetch(
        `${baseUrl}/api/admin/questions/${createdQ.id}/publication`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${adminToken}`,
          },
          body: JSON.stringify({ targetStatus: 'PUBLISHED' }),
        },
      );
      expect(adminPubOk.status).toBe(200);

      // Create a second manual-review question on mathLesson
      const mathLesson = db
        .prepare(
          `SELECT l.id FROM lessons l
           INNER JOIN units u ON u.id = l.unit_id
           INNER JOIN courses c ON c.id = u.course_id
           WHERE c.slug = 'toan-thpt-nen-tang' ORDER BY u.sort_order ASC, l.sort_order ASC LIMIT 1`,
        )
        .get() as { id: string };

      const manualQRes = await fetch(`${baseUrl}/api/admin/questions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          subjectId: subjRow.id,
          topic: 'Mệnh đề đảo',
          difficulty: 'APPLICATION',
          questionType: 'SHORT_WRITTEN_ANSWER',
          publicationStatus: 'PUBLISHED',
          tags: ['manual-review'],
          content: {
            promptBlocks: [{ type: 'text', text: 'Giải thích ý nghĩa hình học của mệnh đề đảo.' }],
            maxLength: 500,
          },
          answerKey: {
            shortAnswer: {
              acceptedAnswers: [],
              requiredKeywords: ['từ khóa không có trong bài'],
              manualReviewWhenNoMatch: true,
            },
          },
          gradingRule: DEFAULT_GRADING_RULE,
          explanation: {
            correctFeedback: 'Lập luận chặt chẽ.',
            incorrectFeedback: 'Cần nêu rõ điều kiện cần và đủ.',
            detailedSteps: [],
            scientificReference: '',
            relatedConcepts: [],
            reviewRecommendation: '',
          },
          changeNote: 'Tạo câu tự luận chấm tay',
        }),
      });
      const { question: manualQ } = ((await manualQRes.json()) as {
        data: { question: { id: string } };
      }).data;

      // Create POST_SUBMIT checkpoint activity on mathLesson
      const actRes = await fetch(`${baseUrl}/api/admin/lesson-activities`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          lessonId: mathLesson.id,
          title: 'Kiểm thử phiên bản & chấm tự luận',
          activityType: 'CHECKPOINT',
          feedbackMode: 'POST_SUBMIT',
          instructions: [],
          sortOrder: 9,
          estimatedMinutes: 10,
          publicationStatus: 'PUBLISHED',
        }),
      });
      expect(actRes.status).toBe(201);
      const { activity: customAct } = ((await actRes.json()) as {
        data: { activity: { id: string } };
      }).data;

      await fetch(`${baseUrl}/api/admin/lesson-activities/${customAct.id}/questions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ questionId: createdQ.id, sortOrder: 1, isRequired: true }),
      });
      await fetch(`${baseUrl}/api/admin/lesson-activities/${customAct.id}/questions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ questionId: manualQ.id, sortOrder: 2, isRequired: true }),
      });

      // Student starts session pinned to v1 of createdQ (replace existing mathLesson activities in session via forceNew)
      const regStu = await fetch(`${baseUrl}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'student.version@eduquest.vn',
          password: 'Password123!',
          displayName: 'Học sinh Version',
        }),
      });
      const stuToken = ((await regStu.json()) as { data: { token: string } }).data.token;

      const sRes = await fetch(`${baseUrl}/api/lessons/${mathLesson.id}/sessions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${stuToken}`,
        },
        body: JSON.stringify({ forceNew: true }),
      });
      const vPlayer = (await sRes.json()).data as InteractiveLessonPlayerDTO;

      // Update createdQ to v2 (changing correct answer to v1-b) WHILE session is active
      await fetch(`${baseUrl}/api/admin/questions/${createdQ.id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          answerKey: { correctOptionId: 'v1-b' },
          changeNote: 'Đổi đáp án v2',
        }),
      });

      const v1Item = vPlayer.items.find((it) => it.question.id === createdQ.id)!;
      const manItem = vPlayer.items.find((it) => it.question.id === manualQ.id)!;
      expect(v1Item).toBeDefined();
      expect(manItem).toBeDefined();

      // Save v1's correct answer ('v1-a') and manual essay answer
      await fetch(`${baseUrl}/api/sessions/${vPlayer.session.id}/answer`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${stuToken}`,
        },
        body: JSON.stringify({
          activityQuestionId: v1Item.activityQuestionId,
          answer: { type: 'MULTIPLE_CHOICE', selectedOptionId: 'v1-a' },
        }),
      });
      await fetch(`${baseUrl}/api/sessions/${vPlayer.session.id}/answer`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${stuToken}`,
        },
        body: JSON.stringify({
          activityQuestionId: manItem.activityQuestionId,
          answer: {
            type: 'SHORT_WRITTEN_ANSWER',
            text: 'Mệnh đề đảo đảo ngược giả thiết và kết luận của mệnh đề ban đầu.',
          },
        }),
      });

      const vSubmitRes = await fetch(`${baseUrl}/api/sessions/${vPlayer.session.id}/submit`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${stuToken}`,
        },
        body: JSON.stringify({
          idempotencyKey: 'version-isolation-test',
          completionSeconds: 120,
        }),
      });
      const vSubmitted = (await vSubmitRes.json()).data as InteractiveLessonPlayerDTO;
      const v1Outcome = vSubmitted.items.find(
        (it) => it.activityQuestionId === v1Item.activityQuestionId,
      )!.gradingResult!;
      // Graded strictly against pinned v1 even though question is now v2!
      expect(v1Outcome.isCorrect).toBe(true);
      expect(vSubmitted.result!.hasPendingManualReview).toBe(true);

      // Teacher fetches manual review queue and grades the short written answer with full 10 points
      const qQueueRes = await fetch(`${baseUrl}/api/admin/manual-reviews`, {
        headers: { Authorization: `Bearer ${teacherToken}` },
      });
      const { reviews } = ((await qQueueRes.json()) as {
        data: { reviews: Array<{ gradingResultId: string; sessionId: string }> };
      }).data;
      const targetRev = reviews.find((r) => r.sessionId === vPlayer.session.id);
      expect(targetRev).toBeDefined();

      const gradeRes = await fetch(
        `${baseUrl}/api/admin/manual-reviews/${targetRev!.gradingResultId}`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${teacherToken}`,
          },
          body: JSON.stringify({
            awardedScore: 10,
            teacherComment: 'Lập luận chặt chẽ, đạt điểm tối đa.',
          }),
        },
      );
      expect(gradeRes.status).toBe(200);
      const graded = ((await gradeRes.json()) as {
        data: {
          gradingResult: { manualReviewStatus: string; awardedScore: number };
          sessionResult: { hasPendingManualReview: boolean };
        };
      }).data;
      expect(graded.gradingResult.manualReviewStatus).toBe('GRADED');
      expect(graded.gradingResult.awardedScore).toBe(10);
      expect(graded.sessionResult.hasPendingManualReview).toBe(false);
    });

    it('renders ScienceContentRenderer, QuestionRenderer, and FeedbackPanel safely via SSR', () => {
      const scienceHtml = renderToStaticMarkup(
        React.createElement(ScienceContentRenderer, {
          blocks: [
            { type: 'text', text: 'Cân bằng nhiệt động học:' },
            { type: 'math', latex: 'E = mc^2', display: true },
            { type: 'chemistry', expression: '2H2 + O2 -> 2H2O' },
            { type: 'quantity', symbol: 'P', value: '101.3', unit: 'kPa' },
          ],
        }),
      );
      expect(scienceHtml).toContain('katex');
      expect(scienceHtml).toContain('101.3');
      expect(scienceHtml).toContain('kPa');

      const sampleOutcome = validateQuestionAnswer(
        {
          questionType: 'NUMERICAL_CALCULATION',
          content: { promptBlocks: [{ type: 'text', text: 'Tính' }] },
          answerKey: { numerical: { targetValue: 10 } },
          gradingRule: DEFAULT_GRADING_RULE,
        },
        { type: 'NUMERICAL_CALCULATION', rawValue: '10' },
      );
      const sampleScore = scoreQuestionOutcome(sampleOutcome, DEFAULT_GRADING_RULE);
      const feedbackHtml = renderToStaticMarkup(
        React.createElement(FeedbackPanel, {
          result: {
            id: 'gr-1',
            sessionId: 's-1',
            sessionAnswerId: 'sa-1',
            activityQuestionId: 'aq-1',
            questionId: 'q-1',
            questionVersionId: 'qv-1',
            isCorrect: true,
            partialRatio: 1,
            awardedScore: 10,
            maxScore: 10,
            manualReviewStatus: 'NONE',
            diagnosticCode: sampleOutcome.diagnosticCode,
            diagnosticMessage: sampleOutcome.diagnosticMessage,
            feedback: buildQuestionFeedback(
              {
                correctFeedback: 'Chính xác tuyệt đối!',
                incorrectFeedback: 'Chưa chính xác.',
                detailedSteps: [{ type: 'text', text: 'Áp dụng công thức chuẩn xác.' }],
                scientificReference: 'SGK KNTT',
                relatedConcepts: [],
                reviewRecommendation: '',
              },
              sampleOutcome,
              sampleScore,
            ),
            gradedAt: new Date().toISOString(),
          },
        }),
      );
      expect(feedbackHtml).toContain('Chính xác tuyệt đối!');

      const mcQuestionHtml = renderToStaticMarkup(
        React.createElement(QuestionRenderer, {
          questionNumber: 1,
          totalQuestions: 5,
          question: {
            id: 'q-ssr',
            subjectId: 'sub-1',
            topic: 'Cấu tạo nguyên tử',
            difficulty: 'BASIC',
            questionType: 'MULTIPLE_CHOICE',
            publicationStatus: 'PUBLISHED',
            currentVersion: 1,
            currentVersionId: 'qv-ssr',
            tags: [],
            content: {
              promptBlocks: [
                { type: 'text', text: 'Hạt mang điện tích dương trong hạt nhân là gì?' },
              ],
              options: [
                { id: 'p', key: 'A', text: 'Proton', blocks: [] },
                { id: 'n', key: 'B', text: 'Neutron', blocks: [] },
              ],
            } as QuestionContentPayload,
            gradingRule: DEFAULT_GRADING_RULE,
            createdByUserId: null,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          },
          value: null,
          onChange: () => {},
        }),
      );
      expect(mcQuestionHtml).toContain('Proton');
      expect(mcQuestionHtml).toContain('Neutron');
    });
  });
});

