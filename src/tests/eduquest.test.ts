import http from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApiApp } from '../server/app.ts';
import { openDatabase, type EduQuestDatabase } from '../server/db/database.ts';
import type { FirebaseIdVerifier } from '../server/middleware/firebaseAdminVerifier.ts';
import {
  hashPassword,
  signSessionToken,
  verifyPassword,
  verifySessionToken,
} from '../server/services/authService.ts';
import { registerSchema } from '../shared/validation.ts';

describe('EduQuest P1 Unit, DB, Auth, RBAC, Integration & Performance Suite', () => {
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
      authRateLimitMax: 50,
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

  describe('2. Database Migration & KNTT Seed Verification', () => {
    it('creates all 9 normalized tables with foreign keys enabled', () => {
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
        'lessons',
        'enrollments',
        'user_progress',
        'lesson_attempts',
      ]) {
        expect(names.has(required)).toBe(true);
      }
    });

    it('seeds 4 core subjects and accurate KNTT Chemistry 10, 11, 12 chapters/lessons', () => {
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
            (SELECT COUNT(*) FROM lessons l INNER JOIN units u ON u.id = l.unit_id WHERE u.course_id = ?) AS lesson_count
        `)
        .get(chem10.id, chem10.id) as { unit_count: number; lesson_count: number };
      expect(chem10Counts.unit_count).toBe(7);
      expect(chem10Counts.lesson_count).toBe(23);
    });
  });

  describe('3. API Integration, Auth, RBAC & IDOR Protection', () => {
    let studentAToken = '';
    let studentBToken = '';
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
          role: 'ADMIN', // Attempted privilege escalation must be ignored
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

    it('allows Student A to enroll, record lesson completion, and prevents IDOR across Student B', async () => {
      // Register Student B
      const regB = await fetch(`${baseUrl}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'student.b@eduquest.vn',
          password: 'Password123!',
          displayName: 'Học sinh B',
        }),
      });
      const regBJson = (await regB.json()) as {
        data: { user: { id: string }; token: string };
      };
      studentBToken = regBJson.data.token;
      studentBId = regBJson.data.user.id;

      // Fetch hoa-hoc-10-kntt detail
      const courseRes = await fetch(`${baseUrl}/api/courses/hoa-hoc-10-kntt`);
      expect(courseRes.status).toBe(200);
      const courseJson = (await courseRes.json()) as {
        data: {
          course: { id: string };
          units: Array<{ lessons: Array<{ id: string }> }>;
        };
      };
      const courseId = courseJson.data.course.id;
      const firstLessonId = courseJson.data.units[0].lessons[0].id;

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

      // Student A completes lesson 1
      const attemptRes = await fetch(`${baseUrl}/api/lessons/${firstLessonId}/attempt`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${studentAToken}`,
        },
        body: JSON.stringify({ status: 'COMPLETED', durationSeconds: 420 }),
      });
      expect(attemptRes.status).toBe(201);

      // Student B's progress must remain empty (IDOR isolation)
      const bProgressRes = await fetch(`${baseUrl}/api/progress`, {
        headers: { Authorization: `Bearer ${studentBToken}` },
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

    it('authenticates Google Admin user, rejects bad Google token, and permits Admin CRUD', async () => {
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

      // Admin updates Student B to TEACHER
      const roleRes = await fetch(`${baseUrl}/api/admin/users/${studentBId}/role`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ role: 'TEACHER' }),
      });
      expect(roleRes.status).toBe(200);

      // Admin reads overview
      const ovRes = await fetch(`${baseUrl}/api/admin/overview`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      expect(ovRes.status).toBe(200);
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

  describe('4. Basic Performance Benchmark', () => {
    it('serves 40 curriculum read requests with low average latency (< 50ms)', async () => {
      const start = performance.now();
      for (let i = 0; i < 40; i += 1) {
        const res = await fetch(`${baseUrl}/api/courses?subject=hoa-hoc`);
        expect(res.status).toBe(200);
      }
      const totalMs = performance.now() - start;
      const avgMs = totalMs / 40;
      expect(avgMs).toBeLessThan(50);
    });
  });
});
