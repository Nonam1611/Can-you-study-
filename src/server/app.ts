import express from 'express';
import {
  adminBootstrapClaimSchema,
  adminCourseCreateSchema,
  adminCourseUpdateSchema,
  adminLearningPathCreateSchema,
  adminLearningPathEdgeCreateSchema,
  adminLearningPathNodeCreateSchema,
  adminLessonCreateSchema,
  adminLessonPrerequisiteSchema,
  adminLessonUpdateSchema,
  adminReorderSchema,
  adminRoleUpdateSchema,
  adminSectionCreateSchema,
  adminSectionUpdateSchema,
  adminSubjectCreateSchema,
  adminSubjectUpdateSchema,
  adminUnitCreateSchema,
  adminUnitUpdateSchema,
  COURSE_DIFFICULTIES,
  enrollmentCreateSchema,
  googleAuthSchema,
  lessonAttemptSchema,
  loginSchema,
  profileUpdateSchema,
  publicationTransitionSchema,
  registerSchema,
} from '../shared/validation.ts';
import type { ContentVersionDTO, CourseDifficulty } from '../shared/types.ts';
import type { EduQuestDatabase } from './db/database.ts';
import { seedCurriculumIfEmpty } from './db/seed.ts';
import {
  clearSessionCookie,
  createAuthMiddleware,
  setSessionCookie,
  type AuthRequest,
} from './middleware/authMiddleware.ts';
import { AppError, errorHandler } from './middleware/errorHandler.ts';
import {
  defaultFirebaseVerifier,
  type FirebaseIdVerifier,
} from './middleware/firebaseAdminVerifier.ts';
import { createRateLimiter } from './middleware/rateLimiter.ts';
import { CurriculumRepository } from './repositories/curriculumRepository.ts';
import { LearningPathRepository } from './repositories/learningPathRepository.ts';
import { LearningRepository } from './repositories/learningRepository.ts';
import { UserRepository } from './repositories/userRepository.ts';
import { AdminService } from './services/adminService.ts';
import { AuthService } from './services/authService.ts';
import { CurriculumCache, CurriculumService } from './services/curriculumService.ts';
import { LearningService } from './services/learningService.ts';

export interface CreateAppOptions {
  db: EduQuestDatabase;
  firebaseVerifier?: FirebaseIdVerifier;
  authRateLimitMax?: number;
  seed?: boolean;
}

export function createApiApp(options: CreateAppOptions) {
  const { db, firebaseVerifier = defaultFirebaseVerifier, authRateLimitMax = 30, seed = true } =
    options;

  if (seed) {
    seedCurriculumIfEmpty(db);
  }

  const userRepo = new UserRepository(db);
  const curriculumRepo = new CurriculumRepository(db);
  const learningRepo = new LearningRepository(db);
  const pathRepo = new LearningPathRepository(db);
  const curriculumCache = new CurriculumCache(30_000);

  const authService = new AuthService(userRepo, firebaseVerifier);
  const curriculumService = new CurriculumService(
    curriculumRepo,
    learningRepo,
    pathRepo,
    curriculumCache,
  );
  const learningService = new LearningService(curriculumRepo, learningRepo, pathRepo);
  const adminService = new AdminService(
    userRepo,
    curriculumRepo,
    learningRepo,
    pathRepo,
    curriculumCache,
  );

  const { authenticateOptional, requireAuth, requireRole } = createAuthMiddleware(userRepo);

  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '512kb' }));
  app.use(authenticateOptional);

  const authRateLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    maxRequests: authRateLimitMax,
    keyPrefix: 'auth',
  });

  // Health check
  app.get('/api/health', (_req, res) => {
    const dbCheck = db.prepare('SELECT 1 AS ok').get() as { ok: number };
    res.json({
      ok: true,
      data: {
        status: dbCheck.ok === 1 ? 'healthy' : 'degraded',
        timestamp: new Date().toISOString(),
      },
    });
  });

  // Auth routes
  app.post('/api/auth/register', authRateLimiter, (req, res, next) => {
    try {
      const input = registerSchema.parse(req.body);
      const { session, token } = authService.registerWithEmail(input);
      setSessionCookie(req, res, token);
      res.status(201).json({
        ok: true,
        data: {
          ...session,
          token,
          canClaimAdmin: authService.canClaimAdmin(session.user.id),
        },
      });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/auth/login', authRateLimiter, (req, res, next) => {
    try {
      const input = loginSchema.parse(req.body);
      const { session, token } = authService.loginWithEmail(input);
      setSessionCookie(req, res, token);
      res.json({
        ok: true,
        data: {
          ...session,
          token,
          canClaimAdmin: authService.canClaimAdmin(session.user.id),
        },
      });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/auth/google', authRateLimiter, async (req, res, next) => {
    try {
      const { idToken } = googleAuthSchema.parse(req.body);
      const { session, token } = await authService.loginWithGoogle(idToken);
      setSessionCookie(req, res, token);
      res.json({
        ok: true,
        data: {
          ...session,
          token,
          canClaimAdmin: authService.canClaimAdmin(session.user.id),
        },
      });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/auth/logout', (req, res) => {
    clearSessionCookie(req, res);
    res.json({ ok: true, data: { loggedOut: true } });
  });

  app.get('/api/auth/me', (req: AuthRequest, res) => {
    if (!req.authUser) {
      res.status(401).json({
        ok: false,
        error: { code: 'UNAUTHORIZED', message: 'Chưa đăng nhập.' },
      });
      return;
    }
    const session = authService.getAuthenticatedUser(req.authUser.id);
    if (!session) {
      res.status(401).json({
        ok: false,
        error: { code: 'UNAUTHORIZED', message: 'Phiên đăng nhập không còn hợp lệ.' },
      });
      return;
    }
    res.json({
      ok: true,
      data: {
        ...session,
        canClaimAdmin: authService.canClaimAdmin(session.user.id),
      },
    });
  });

  app.post('/api/auth/claim-admin', requireAuth, authRateLimiter, (req: AuthRequest, res, next) => {
    try {
      const { passcode } = adminBootstrapClaimSchema.parse(req.body ?? {});
      const updatedUser = authService.claimInitialAdmin(req.authUser!.id, passcode);
      res.json({ ok: true, data: { user: updatedUser } });
    } catch (err) {
      next(err);
    }
  });

  // Profile routes
  app.get('/api/profile', requireAuth, (req: AuthRequest, res, next) => {
    try {
      const session = authService.getAuthenticatedUser(req.authUser!.id);
      if (!session) {
        throw new AppError(404, 'PROFILE_NOT_FOUND', 'Không tìm thấy hồ sơ.');
      }
      res.json({
        ok: true,
        data: {
          ...session,
          canClaimAdmin: authService.canClaimAdmin(session.user.id),
        },
      });
    } catch (err) {
      next(err);
    }
  });

  app.patch('/api/profile', requireAuth, (req: AuthRequest, res, next) => {
    try {
      const patch = profileUpdateSchema.parse(req.body);
      const profile = authService.updateOwnProfile(req.authUser!.id, patch);
      res.json({ ok: true, data: { profile } });
    } catch (err) {
      next(err);
    }
  });

  // Public Subject, Course & Learning Path routes
  app.get('/api/subjects', (_req, res) => {
    const subjects = curriculumService.listSubjects();
    res.json({ ok: true, data: { subjects } });
  });

  app.get('/api/subjects/:slug', (req, res, next) => {
    try {
      const detail = curriculumService.getSubjectDetail(req.params.slug);
      res.json({ ok: true, data: detail });
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/courses', (req: AuthRequest, res, next) => {
    try {
      const subjectSlug =
        typeof req.query.subject === 'string' && req.query.subject.trim()
          ? req.query.subject.trim()
          : undefined;
      const difficultyRaw =
        typeof req.query.difficulty === 'string' && req.query.difficulty.trim()
          ? req.query.difficulty.trim()
          : undefined;
      const tag =
        typeof req.query.tag === 'string' && req.query.tag.trim()
          ? req.query.tag.trim()
          : undefined;
      const page = req.query.page ? Math.max(1, Number(req.query.page) || 1) : 1;
      const limit = req.query.limit ? Math.min(100, Math.max(1, Number(req.query.limit) || 50)) : 50;

      let difficulty: CourseDifficulty | undefined;
      if (difficultyRaw) {
        if (!COURSE_DIFFICULTIES.includes(difficultyRaw as CourseDifficulty)) {
          throw new AppError(400, 'INVALID_DIFFICULTY', 'Cấp độ khóa học không hợp lệ.');
        }
        difficulty = difficultyRaw as CourseDifficulty;
      }

      const search = typeof req.query.search === 'string' ? req.query.search : undefined;
      const result = curriculumService.listCoursesPaginated(
        { subjectSlug, difficulty, search, tag, page, limit },
        req.authUser?.id,
      );
      res.json({ ok: true, data: result });
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/courses/:slug', (req: AuthRequest, res, next) => {
    try {
      const detail = curriculumService.getCourseDetail(req.params.slug, req.authUser?.id);
      res.json({ ok: true, data: detail });
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/courses/:slug/curriculum', (req: AuthRequest, res, next) => {
    try {
      const data = curriculumService.getCourseCurriculum(req.params.slug, req.authUser?.id);
      res.json({ ok: true, data });
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/courses/:slug/learning-path', (req: AuthRequest, res, next) => {
    try {
      const learningPath = curriculumService.getCourseLearningPath(
        req.params.slug,
        req.authUser?.id,
      );
      res.json({ ok: true, data: { learningPath } });
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/lessons/:lessonId/availability', (req: AuthRequest, res, next) => {
    try {
      const availability = curriculumService.getLessonAvailability(
        req.params.lessonId,
        req.authUser?.id,
      );
      res.json({ ok: true, data: availability });
    } catch (err) {
      next(err);
    }
  });

  // Enrollment & Learning Progress routes
  app.get('/api/enrollments', requireAuth, (req: AuthRequest, res) => {
    const enrollments = learningService.listUserEnrollments(req.authUser!.id);
    res.json({ ok: true, data: { enrollments } });
  });

  app.post('/api/enrollments', requireAuth, (req: AuthRequest, res, next) => {
    try {
      const { courseId } = enrollmentCreateSchema.parse(req.body);
      const enrollment = learningService.enrollUserInCourse(req.authUser!.id, courseId);
      res.status(201).json({ ok: true, data: { enrollment } });
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/progress', requireAuth, (req: AuthRequest, res) => {
    const overview = learningService.getUserLearningOverview(req.authUser!.id);
    res.json({ ok: true, data: overview });
  });

  app.get('/api/progress/courses/:courseId', requireAuth, (req: AuthRequest, res, next) => {
    try {
      const data = learningService.getUserCourseProgress(req.authUser!.id, req.params.courseId);
      res.json({ ok: true, data });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/lessons/:lessonId/attempt', requireAuth, (req: AuthRequest, res, next) => {
    try {
      const payload = lessonAttemptSchema.parse(req.body);
      const result = learningService.recordLessonAttempt(
        req.authUser!.id,
        req.params.lessonId,
        payload,
      );
      res.status(201).json({ ok: true, data: result });
    } catch (err) {
      next(err);
    }
  });

  // Admin & Teacher RBAC routes
  app.get(
    '/api/admin/overview',
    requireAuth,
    requireRole(['ADMIN', 'TEACHER']),
    (_req, res) => {
      res.json({ ok: true, data: { overview: adminService.getOverview() } });
    },
  );

  app.get(
    '/api/admin/users',
    requireAuth,
    requireRole(['ADMIN']),
    (_req, res) => {
      res.json({ ok: true, data: { users: adminService.listUsers() } });
    },
  );

  app.patch(
    '/api/admin/users/:id/role',
    requireAuth,
    requireRole(['ADMIN']),
    (req: AuthRequest, res, next) => {
      try {
        const { role } = adminRoleUpdateSchema.parse(req.body);
        const user = adminService.updateUserRole(req.authUser!.id, req.params.id, role);
        res.json({ ok: true, data: { user } });
      } catch (err) {
        next(err);
      }
    },
  );

  app.get(
    '/api/admin/subjects',
    requireAuth,
    requireRole(['ADMIN', 'TEACHER']),
    (_req, res) => {
      res.json({ ok: true, data: { subjects: adminService.listAllSubjects() } });
    },
  );

  app.post(
    '/api/admin/subjects',
    requireAuth,
    requireRole(['ADMIN']),
    (req: AuthRequest, res, next) => {
      try {
        const input = adminSubjectCreateSchema.parse(req.body);
        const subject = adminService.createSubject(req.authUser!.id, input);
        res.status(201).json({ ok: true, data: { subject } });
      } catch (err) {
        next(err);
      }
    },
  );

  app.patch(
    '/api/admin/subjects/:id',
    requireAuth,
    requireRole(['ADMIN']),
    (req: AuthRequest, res, next) => {
      try {
        const patch = adminSubjectUpdateSchema.parse(req.body);
        const subject = adminService.updateSubject(req.authUser!.id, req.params.id, patch);
        res.json({ ok: true, data: { subject } });
      } catch (err) {
        next(err);
      }
    },
  );

  app.get(
    '/api/admin/courses',
    requireAuth,
    requireRole(['ADMIN', 'TEACHER']),
    (req, res) => {
      const page = req.query.page ? Math.max(1, Number(req.query.page) || 1) : 1;
      const limit = req.query.limit ? Math.min(100, Math.max(1, Number(req.query.limit) || 50)) : 50;
      const result = adminService.listAllCoursesPaginated(page, limit);
      res.json({ ok: true, data: result });
    },
  );

  app.post(
    '/api/admin/courses',
    requireAuth,
    requireRole(['ADMIN', 'TEACHER']),
    (req: AuthRequest, res, next) => {
      try {
        const input = adminCourseCreateSchema.parse(req.body);
        const course = adminService.createCourse(
          req.authUser!.id,
          req.authUser!.role,
          input,
        );
        res.status(201).json({ ok: true, data: { course } });
      } catch (err) {
        next(err);
      }
    },
  );

  app.patch(
    '/api/admin/courses/:id',
    requireAuth,
    requireRole(['ADMIN', 'TEACHER']),
    (req: AuthRequest, res, next) => {
      try {
        const patch = adminCourseUpdateSchema.parse(req.body);
        const course = adminService.updateCourse(
          req.authUser!.id,
          req.authUser!.role,
          req.params.id,
          patch,
        );
        res.json({ ok: true, data: { course } });
      } catch (err) {
        next(err);
      }
    },
  );

  app.get(
    '/api/admin/courses/:courseId/structure',
    requireAuth,
    requireRole(['ADMIN', 'TEACHER']),
    (req, res, next) => {
      try {
        const units = adminService.listCourseStructure(req.params.courseId);
        res.json({ ok: true, data: { units } });
      } catch (err) {
        next(err);
      }
    },
  );

  app.post(
    '/api/admin/units',
    requireAuth,
    requireRole(['ADMIN', 'TEACHER']),
    (req: AuthRequest, res, next) => {
      try {
        const input = adminUnitCreateSchema.parse(req.body);
        const unit = adminService.createUnit(req.authUser!.role, input);
        res.status(201).json({ ok: true, data: { unit } });
      } catch (err) {
        next(err);
      }
    },
  );

  app.patch(
    '/api/admin/units/:id',
    requireAuth,
    requireRole(['ADMIN', 'TEACHER']),
    (req: AuthRequest, res, next) => {
      try {
        const patch = adminUnitUpdateSchema.parse(req.body);
        const unit = adminService.updateUnit(req.authUser!.role, req.params.id, patch);
        res.json({ ok: true, data: { unit } });
      } catch (err) {
        next(err);
      }
    },
  );

  app.post(
    '/api/admin/sections',
    requireAuth,
    requireRole(['ADMIN', 'TEACHER']),
    (req: AuthRequest, res, next) => {
      try {
        const input = adminSectionCreateSchema.parse(req.body);
        const section = adminService.createSection(req.authUser!.role, input);
        res.status(201).json({ ok: true, data: { section } });
      } catch (err) {
        next(err);
      }
    },
  );

  app.patch(
    '/api/admin/sections/:id',
    requireAuth,
    requireRole(['ADMIN', 'TEACHER']),
    (req: AuthRequest, res, next) => {
      try {
        const patch = adminSectionUpdateSchema.parse(req.body);
        const section = adminService.updateSection(req.authUser!.role, req.params.id, patch);
        res.json({ ok: true, data: { section } });
      } catch (err) {
        next(err);
      }
    },
  );

  app.post(
    '/api/admin/lessons',
    requireAuth,
    requireRole(['ADMIN', 'TEACHER']),
    (req: AuthRequest, res, next) => {
      try {
        const input = adminLessonCreateSchema.parse(req.body);
        const lesson = adminService.createLesson(
          req.authUser!.id,
          req.authUser!.role,
          input,
        );
        res.status(201).json({ ok: true, data: { lesson } });
      } catch (err) {
        next(err);
      }
    },
  );

  app.patch(
    '/api/admin/lessons/:id',
    requireAuth,
    requireRole(['ADMIN', 'TEACHER']),
    (req: AuthRequest, res, next) => {
      try {
        const patch = adminLessonUpdateSchema.parse(req.body);
        const lesson = adminService.updateLesson(
          req.authUser!.id,
          req.authUser!.role,
          req.params.id,
          patch,
        );
        res.json({ ok: true, data: { lesson } });
      } catch (err) {
        next(err);
      }
    },
  );

  app.post(
    '/api/admin/reorder',
    requireAuth,
    requireRole(['ADMIN', 'TEACHER']),
    (req, res, next) => {
      try {
        const input = adminReorderSchema.parse(req.body);
        adminService.reorderCurriculumItems(input);
        res.json({ ok: true, data: { reordered: true } });
      } catch (err) {
        next(err);
      }
    },
  );

  // Lesson prerequisites (with DAG cycle rejection)
  app.post(
    '/api/admin/lessons/:lessonId/prerequisites',
    requireAuth,
    requireRole(['ADMIN', 'TEACHER']),
    (req, res, next) => {
      try {
        const input = adminLessonPrerequisiteSchema.parse(req.body);
        const prerequisite = adminService.addLessonPrerequisite(
          req.params.lessonId,
          input.prerequisiteLessonId,
          input.requiredStatus,
        );
        res.status(201).json({ ok: true, data: { prerequisite } });
      } catch (err) {
        next(err);
      }
    },
  );

  app.delete(
    '/api/admin/lessons/:lessonId/prerequisites/:prerequisiteLessonId',
    requireAuth,
    requireRole(['ADMIN', 'TEACHER']),
    (req, res, next) => {
      try {
        adminService.removeLessonPrerequisite(
          req.params.lessonId,
          req.params.prerequisiteLessonId,
        );
        res.json({ ok: true, data: { removed: true } });
      } catch (err) {
        next(err);
      }
    },
  );

  // Learning Path management & DAG validation
  app.get(
    '/api/admin/courses/:courseId/learning-path',
    requireAuth,
    requireRole(['ADMIN', 'TEACHER']),
    (req, res, next) => {
      try {
        const learningPath = adminService.getCourseLearningPathForAdmin(req.params.courseId);
        res.json({ ok: true, data: { learningPath } });
      } catch (err) {
        next(err);
      }
    },
  );

  app.post(
    '/api/admin/learning-paths',
    requireAuth,
    requireRole(['ADMIN', 'TEACHER']),
    (req: AuthRequest, res, next) => {
      try {
        const input = adminLearningPathCreateSchema.parse(req.body);
        const learningPath = adminService.createLearningPath(
          req.authUser!.id,
          req.authUser!.role,
          input,
        );
        res.status(201).json({ ok: true, data: { learningPath } });
      } catch (err) {
        next(err);
      }
    },
  );

  app.post(
    '/api/admin/learning-paths/:pathId/validate',
    requireAuth,
    requireRole(['ADMIN', 'TEACHER']),
    (req, res, next) => {
      try {
        const validation = adminService.validateLearningPath(req.params.pathId, false);
        res.json({ ok: true, data: { validation } });
      } catch (err) {
        next(err);
      }
    },
  );

  app.post(
    '/api/admin/learning-paths/nodes',
    requireAuth,
    requireRole(['ADMIN', 'TEACHER']),
    (req, res, next) => {
      try {
        const input = adminLearningPathNodeCreateSchema.parse(req.body);
        const node = adminService.createLearningPathNode(input);
        res.status(201).json({ ok: true, data: { node } });
      } catch (err) {
        next(err);
      }
    },
  );

  app.post(
    '/api/admin/learning-paths/edges',
    requireAuth,
    requireRole(['ADMIN', 'TEACHER']),
    (req, res, next) => {
      try {
        const input = adminLearningPathEdgeCreateSchema.parse(req.body);
        const edge = adminService.createLearningPathEdge(input);
        res.status(201).json({ ok: true, data: { edge } });
      } catch (err) {
        next(err);
      }
    },
  );

  app.delete(
    '/api/admin/learning-paths/edges/:edgeId',
    requireAuth,
    requireRole(['ADMIN', 'TEACHER']),
    (req, res, next) => {
      try {
        adminService.deleteLearningPathEdge(req.params.edgeId);
        res.json({ ok: true, data: { removed: true } });
      } catch (err) {
        next(err);
      }
    },
  );

  // Publication workflow & ContentVersion history
  app.post(
    '/api/admin/publication',
    requireAuth,
    requireRole(['ADMIN', 'TEACHER']),
    (req: AuthRequest, res, next) => {
      try {
        const input = publicationTransitionSchema.parse(req.body);
        const result = adminService.transitionPublicationStatus(
          req.authUser!.id,
          req.authUser!.role,
          input,
        );
        res.json({ ok: true, data: result });
      } catch (err) {
        next(err);
      }
    },
  );

  app.get(
    '/api/admin/versions/:entityType/:entityId',
    requireAuth,
    requireRole(['ADMIN', 'TEACHER']),
    (req, res, next) => {
      try {
        const entityType = req.params.entityType as ContentVersionDTO['entityType'];
        if (
          !['SUBJECT', 'COURSE', 'UNIT', 'SECTION', 'LESSON', 'LEARNING_PATH'].includes(
            entityType,
          )
        ) {
          throw new AppError(400, 'INVALID_ENTITY_TYPE', 'Loại thực thể không hợp lệ.');
        }
        const versions = adminService.listContentVersions(entityType, req.params.entityId);
        res.json({ ok: true, data: { versions } });
      } catch (err) {
        next(err);
      }
    },
  );

  app.use('/api', (_req, _res, next) => {
    next(new AppError(404, 'NOT_FOUND', 'Đường dẫn API không tồn tại.'));
  });

  app.use(errorHandler);
  return app;
}
