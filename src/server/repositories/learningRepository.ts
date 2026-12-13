import crypto from 'node:crypto';
import type {
  AdminOverviewDTO,
  AttemptStatus,
  EnrollmentDTO,
  EnrollmentStatus,
  LessonAttemptDTO,
  ProgressStatus,
  UserProgressDTO,
} from '../../shared/types.ts';
import type { EduQuestDatabase } from '../db/database.ts';

interface EnrollmentRow {
  id: string;
  user_id: string;
  course_id: string;
  status: EnrollmentStatus;
  enrolled_at: string;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

interface ProgressRow {
  id: string;
  user_id: string;
  lesson_id: string;
  status: ProgressStatus;
  completion_percent: number;
  last_accessed_at: string;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

interface AttemptRow {
  id: string;
  user_id: string;
  lesson_id: string;
  status: AttemptStatus;
  duration_seconds: number;
  started_at: string;
  finished_at: string | null;
  created_at: string;
  updated_at: string;
}

function mapEnrollment(row: EnrollmentRow): EnrollmentDTO {
  return {
    id: row.id,
    userId: row.user_id,
    courseId: row.course_id,
    status: row.status,
    enrolledAt: row.enrolled_at,
    completedAt: row.completed_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapProgress(row: ProgressRow): UserProgressDTO {
  return {
    id: row.id,
    userId: row.user_id,
    lessonId: row.lesson_id,
    status: row.status,
    completionPercent: row.completion_percent,
    lastAccessedAt: row.last_accessed_at,
    completedAt: row.completed_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapAttempt(row: AttemptRow): LessonAttemptDTO {
  return {
    id: row.id,
    userId: row.user_id,
    lessonId: row.lesson_id,
    status: row.status,
    durationSeconds: row.duration_seconds,
    startedAt: row.started_at,
    finishedAt: row.finished_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class LearningRepository {
  private readonly db: EduQuestDatabase;

  constructor(db: EduQuestDatabase) {
    this.db = db;
  }

  findEnrollment(userId: string, courseId: string): EnrollmentDTO | null {
    const row = this.db
      .prepare('SELECT * FROM enrollments WHERE user_id = ? AND course_id = ?')
      .get(userId, courseId) as EnrollmentRow | undefined;
    return row ? mapEnrollment(row) : null;
  }

  listEnrollmentsForUser(userId: string): EnrollmentDTO[] {
    const rows = this.db
      .prepare(`
        SELECT e.* FROM enrollments e
        INNER JOIN courses c ON c.id = e.course_id
        WHERE e.user_id = ?
        ORDER BY e.updated_at DESC
      `)
      .all(userId) as unknown as EnrollmentRow[];
    return rows.map(mapEnrollment);
  }

  createOrReactivateEnrollment(userId: string, courseId: string): EnrollmentDTO {
    const existing = this.findEnrollment(userId, courseId);
    const now = new Date().toISOString();
    if (existing) {
      if (existing.status === 'DROPPED') {
        this.db
          .prepare('UPDATE enrollments SET status = ?, updated_at = ? WHERE id = ?')
          .run('ACTIVE', now, existing.id);
      }
      return this.findEnrollment(userId, courseId)!;
    }

    const id = crypto.randomUUID();
    this.db
      .prepare(`
        INSERT INTO enrollments (id, user_id, course_id, status, enrolled_at, completed_at, created_at, updated_at)
        VALUES (?, ?, ?, 'ACTIVE', ?, NULL, ?, ?)
      `)
      .run(id, userId, courseId, now, now, now);
    return this.findEnrollment(userId, courseId)!;
  }

  listProgressForUser(userId: string): UserProgressDTO[] {
    const rows = this.db
      .prepare('SELECT * FROM user_progress WHERE user_id = ? ORDER BY updated_at DESC')
      .all(userId) as unknown as ProgressRow[];
    return rows.map(mapProgress);
  }

  listProgressForCourse(userId: string, courseId: string): UserProgressDTO[] {
    const rows = this.db
      .prepare(`
        SELECT p.* FROM user_progress p
        INNER JOIN lessons l ON l.id = p.lesson_id
        INNER JOIN units u ON u.id = l.unit_id
        WHERE p.user_id = ? AND u.course_id = ?
      `)
      .all(userId, courseId) as unknown as ProgressRow[];
    return rows.map(mapProgress);
  }

  recordAttemptAndUpdateProgress(input: {
    userId: string;
    lessonId: string;
    courseId: string;
    status: AttemptStatus;
    durationSeconds: number;
  }): { attempt: LessonAttemptDTO; progress: UserProgressDTO; enrollment: EnrollmentDTO } {
    const now = new Date().toISOString();
    const attemptId = crypto.randomUUID();
    const finishedAt = input.status === 'STARTED' ? null : now;

    this.db.exec('BEGIN');
    try {
      // Ensure enrollment exists for this course
      const enrollment = this.createOrReactivateEnrollment(input.userId, input.courseId);

      // Insert attempt record
      this.db
        .prepare(`
          INSERT INTO lesson_attempts (id, user_id, lesson_id, status, duration_seconds, score, started_at, finished_at, metadata_json, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, NULL, ?, ?, '{}', ?, ?)
        `)
        .run(
          attemptId,
          input.userId,
          input.lessonId,
          input.status,
          input.durationSeconds,
          now,
          finishedAt,
          now,
          now,
        );

      // Upsert user_progress
      const existingProgress = this.db
        .prepare('SELECT * FROM user_progress WHERE user_id = ? AND lesson_id = ?')
        .get(input.userId, input.lessonId) as ProgressRow | undefined;

      const nextStatus: ProgressStatus =
        input.status === 'COMPLETED'
          ? 'COMPLETED'
          : existingProgress?.status === 'COMPLETED'
            ? 'COMPLETED'
            : 'IN_PROGRESS';
      const nextPercent =
        nextStatus === 'COMPLETED'
          ? 100
          : Math.max(existingProgress?.completion_percent ?? 0, 50);
      const nextCompletedAt =
        nextStatus === 'COMPLETED'
          ? existingProgress?.completed_at ?? now
          : null;

      if (existingProgress) {
        this.db
          .prepare(`
            UPDATE user_progress
            SET status = ?, completion_percent = ?, last_accessed_at = ?, completed_at = ?, updated_at = ?
            WHERE id = ?
          `)
          .run(nextStatus, nextPercent, now, nextCompletedAt, now, existingProgress.id);
      } else {
        this.db
          .prepare(`
            INSERT INTO user_progress (id, user_id, lesson_id, status, completion_percent, last_accessed_at, completed_at, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
          `)
          .run(
            crypto.randomUUID(),
            input.userId,
            input.lessonId,
            nextStatus,
            nextPercent,
            now,
            nextCompletedAt,
            now,
            now,
          );
      }

      // Check if all published lessons in the course are completed
      const counts = this.db
        .prepare(`
          SELECT
            COUNT(l.id) AS total_lessons,
            SUM(CASE WHEN p.status = 'COMPLETED' THEN 1 ELSE 0 END) AS completed_lessons
          FROM lessons l
          INNER JOIN units u ON u.id = l.unit_id
          LEFT JOIN user_progress p ON p.lesson_id = l.id AND p.user_id = ?
          WHERE u.course_id = ? AND u.is_published = 1 AND l.is_published = 1
        `)
        .get(input.userId, input.courseId) as { total_lessons: number; completed_lessons: number | null };

      if (counts.total_lessons > 0 && (counts.completed_lessons ?? 0) >= counts.total_lessons) {
        this.db
          .prepare('UPDATE enrollments SET status = ?, completed_at = ?, updated_at = ? WHERE id = ?')
          .run('COMPLETED', now, now, enrollment.id);
      }

      this.db.exec('COMMIT');
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }

    const attemptRow = this.db
      .prepare('SELECT * FROM lesson_attempts WHERE id = ?')
      .get(attemptId) as unknown as AttemptRow;
    const progressRow = this.db
      .prepare('SELECT * FROM user_progress WHERE user_id = ? AND lesson_id = ?')
      .get(input.userId, input.lessonId) as unknown as ProgressRow;
    const updatedEnrollment = this.findEnrollment(input.userId, input.courseId)!;

    return {
      attempt: mapAttempt(attemptRow),
      progress: mapProgress(progressRow),
      enrollment: updatedEnrollment,
    };
  }

  getCourseCompletionCounts(userId: string, courseId: string): { total: number; completed: number } {
    const row = this.db
      .prepare(`
        SELECT
          COUNT(l.id) AS total,
          SUM(CASE WHEN p.status = 'COMPLETED' THEN 1 ELSE 0 END) AS completed
        FROM lessons l
        INNER JOIN units u ON u.id = l.unit_id
        LEFT JOIN user_progress p ON p.lesson_id = l.id AND p.user_id = ?
        WHERE u.course_id = ? AND u.is_published = 1 AND l.is_published = 1
      `)
      .get(userId, courseId) as { total: number; completed: number | null };
    return {
      total: row.total,
      completed: row.completed ?? 0,
    };
  }

  listRecentAttempts(userId: string, limitCount = 10): Array<LessonAttemptDTO & { lessonTitle: string; courseTitle: string; courseSlug: string }> {
    const rows = this.db
      .prepare(`
        SELECT a.*, l.title AS lesson_title, c.title AS course_title, c.slug AS course_slug
        FROM lesson_attempts a
        INNER JOIN lessons l ON l.id = a.lesson_id
        INNER JOIN units u ON u.id = l.unit_id
        INNER JOIN courses c ON c.id = u.course_id
        WHERE a.user_id = ?
        ORDER BY a.created_at DESC
        LIMIT ?
      `)
      .all(userId, limitCount) as unknown as Array<
        AttemptRow & { lesson_title: string; course_title: string; course_slug: string }
      >;
    return rows.map((r) => ({
      ...mapAttempt(r),
      lessonTitle: r.lesson_title,
      courseTitle: r.course_title,
      courseSlug: r.course_slug,
    }));
  }

  getAdminOverview(): AdminOverviewDTO {
    const row = this.db
      .prepare(`
        SELECT
          (SELECT COUNT(*) FROM users) AS total_users,
          (SELECT COUNT(*) FROM subjects) AS total_subjects,
          (SELECT COUNT(*) FROM courses) AS total_courses,
          (SELECT COUNT(*) FROM units) AS total_units,
          (SELECT COUNT(*) FROM lessons) AS total_lessons,
          (SELECT COUNT(*) FROM enrollments) AS total_enrollments,
          (SELECT COUNT(*) FROM user_progress WHERE status = 'COMPLETED') AS total_completed_lessons
      `)
      .get() as {
        total_users: number;
        total_subjects: number;
        total_courses: number;
        total_units: number;
        total_lessons: number;
        total_enrollments: number;
        total_completed_lessons: number;
      };
    return {
      totalUsers: row.total_users,
      totalSubjects: row.total_subjects,
      totalCourses: row.total_courses,
      totalUnits: row.total_units,
      totalLessons: row.total_lessons,
      totalEnrollments: row.total_enrollments,
      totalCompletedLessons: row.total_completed_lessons,
    };
  }
}
