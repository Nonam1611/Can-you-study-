import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import express from 'express';
import {
  adminAchievementCreateSchema,
  adminAchievementUpdateSchema,
  adminActivityAttachQuestionSchema,
  adminBootstrapClaimSchema,
  adminCourseCreateSchema,
  adminCourseUpdateSchema,
  adminGamificationPolicyUpdateSchema,
  adminLearningPathCreateSchema,
  adminLearningPathEdgeCreateSchema,
  adminLearningPathNodeCreateSchema,
  adminLessonActivityCreateSchema,
  adminLessonCreateSchema,
  adminLessonPrerequisiteSchema,
  adminLessonUpdateSchema,
  adminLevelConfigsUpdateSchema,
  adminQuestionCreateSchema,
  adminQuestionUpdateSchema,
  adminReorderSchema,
  adminRewardItemCreateSchema,
  adminRewardItemUpdateSchema,
  adminRoleUpdateSchema,
  adminSectionCreateSchema,
  adminSectionUpdateSchema,
  adminSubjectCreateSchema,
  adminSubjectUpdateSchema,
  adminUnitCreateSchema,
  adminUnitUpdateSchema,
  COURSE_DIFFICULTIES,
  enrollmentCreateSchema,
  equipCosmeticSchema,
  gamificationTimezoneSchema,
  googleAuthSchema,
  lessonAttemptSchema,
  loginSchema,
  manualReviewGradeSchema,
  mcpTokenCreateSchema,
  P3_QUESTION_DIFFICULTIES,
  P3_QUESTION_TYPES,
  profileUpdateSchema,
  PUBLICATION_STATUSES,
  publicationTransitionSchema,
  registerSchema,
  rewardRedeemSchema,
  sessionCheckQuestionSchema,
  sessionSaveAnswerSchema,
  sessionSubmitSchema,
  studentAnswerPayloadSchema,
} from '../shared/validation.ts';
import type {
  ContentVersionDTO,
  CourseDifficulty,
  PublicationStatus,
  QuestionDifficulty,
  QuestionType,
} from '../shared/types.ts';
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
import { GamificationRepository } from './repositories/gamificationRepository.ts';
import { LearningPathRepository } from './repositories/learningPathRepository.ts';
import { LearningRepository } from './repositories/learningRepository.ts';
import { QuestionRepository } from './repositories/questionRepository.ts';
import { McpTokenRepository } from './repositories/mcpTokenRepository.ts';
import { SessionRepository } from './repositories/sessionRepository.ts';
import { stripSecret, UserRepository } from './repositories/userRepository.ts';
import { AdminService } from './services/adminService.ts';
import { AuthService, verifySessionToken } from './services/authService.ts';
import { createEduQuestMcpServer } from './mcp/eduquestMcpServer.ts';
import { CurriculumCache, CurriculumService } from './services/curriculumService.ts';
import { AchievementService } from './services/gamification/achievementService.ts';
import { CoinService } from './services/gamification/coinService.ts';
import { GamificationEventProcessor } from './services/gamification/gamificationEventProcessor.ts';
import { GamificationQueryService } from './services/gamification/gamificationQueryService.ts';
import { HeartService } from './services/gamification/heartService.ts';
import { LevelService } from './services/gamification/levelService.ts';
import { RewardService } from './services/gamification/rewardService.ts';
import { StreakService } from './services/gamification/streakService.ts';
import { XPService } from './services/gamification/xpService.ts';
import { LearningService } from './services/learningService.ts';
import { LessonSessionService } from './services/lessonSessionService.ts';
import { QuestionService } from './services/questionService.ts';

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
  const questionRepo = new QuestionRepository(db);
  const mcpTokenRepo = new McpTokenRepository(db, userRepo);
  const sessionRepo = new SessionRepository(db);
  const gamificationRepo = new GamificationRepository(db);
  const curriculumCache = new CurriculumCache(30_000);

  const xpService = new XPService(gamificationRepo);
  const levelService = new LevelService(gamificationRepo);
  const coinService = new CoinService(gamificationRepo);
  const heartService = new HeartService(gamificationRepo);
  const streakService = new StreakService(gamificationRepo);
  const achievementService = new AchievementService(gamificationRepo);
  const rewardService = new RewardService(gamificationRepo, coinService, heartService);
  const gamificationEventProcessor = new GamificationEventProcessor({
    repo: gamificationRepo,
    xpService,
    levelService,
    streakService,
    heartService,
    coinService,
    achievementService,
  });
  const gamificationQueryService = new GamificationQueryService({
    repo: gamificationRepo,
    levelService,
    streakService,
    heartService,
    achievementService,
    rewardService,
  });

  const authService = new AuthService(userRepo, firebaseVerifier);
  const curriculumService = new CurriculumService(
    curriculumRepo,
    learningRepo,
    pathRepo,
    curriculumCache,
    questionRepo,
  );
  const learningService = new LearningService(
    curriculumRepo,
    learningRepo,
    pathRepo,
    gamificationEventProcessor,
  );
  const adminService = new AdminService(
    userRepo,
    curriculumRepo,
    learningRepo,
    pathRepo,
    curriculumCache,
  );
  const questionService = new QuestionService(
    questionRepo,
    curriculumRepo,
    sessionRepo,
    gamificationEventProcessor,
  );
  const lessonSessionService = new LessonSessionService(
    curriculumRepo,
    learningRepo,
    pathRepo,
    questionRepo,
    sessionRepo,
    {
      repo: gamificationRepo,
      heartService,
      rewardService,
      eventProcessor: gamificationEventProcessor,
    },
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

  const interactiveSubmitRateLimiter = createRateLimiter({
    windowMs: 60 * 1000,
    maxRequests: 120,
    keyPrefix: 'p3-session',
  });

  const shopRedeemRateLimiter = createRateLimiter({
    windowMs: 60 * 1000,
    maxRequests: 30,
    keyPrefix: 'p4-shop',
  });

  const mcpRateLimiter = createRateLimiter({
    windowMs: 60 * 1000,
    maxRequests: 120,
    keyPrefix: 'mcp',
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
        if (input.entityType === 'QUESTION') {
          const question = questionService.transitionQuestionPublication(
            req.authUser!.role,
            input.entityId,
            input.targetStatus,
          );
          curriculumCache.invalidateAll();
          res.json({ ok: true, data: { question } });
          return;
        }
        if (input.entityType === 'LESSON_ACTIVITY') {
          const activity = questionService.transitionActivityPublication(
            req.authUser!.role,
            input.entityId,
            input.targetStatus,
          );
          curriculumCache.invalidateAll();
          res.json({ ok: true, data: { activity } });
          return;
        }
        const result = adminService.transitionPublicationStatus(
          req.authUser!.id,
          req.authUser!.role,
          {
            ...input,
            entityType: input.entityType,
          },
        );
        curriculumCache.invalidateAll();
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

  // =========================================================================
  // P3: INTERACTIVE LESSON PLAYER SESSION ROUTES (Student Authenticated)
  // =========================================================================

  app.post(
    '/api/lessons/:lessonId/sessions',
    requireAuth,
    interactiveSubmitRateLimiter,
    (req: AuthRequest, res, next) => {
      try {
        const forceNew = Boolean(req.body?.forceNew);
        const player = lessonSessionService.startOrResumeSession(
          req.authUser!.id,
          req.params.lessonId,
          { forceNew },
        );
        res.status(201).json({ ok: true, data: player });
      } catch (err) {
        next(err);
      }
    },
  );

  app.get('/api/lessons/:lessonId/sessions', requireAuth, (req: AuthRequest, res, next) => {
    try {
      const sessions = lessonSessionService.listUserSessionsForLesson(
        req.authUser!.id,
        req.params.lessonId,
      );
      res.json({ ok: true, data: { sessions } });
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/sessions/:sessionId', requireAuth, (req: AuthRequest, res, next) => {
    try {
      const player = lessonSessionService.getSessionPlayer(
        req.authUser!.id,
        req.params.sessionId,
      );
      res.json({ ok: true, data: player });
    } catch (err) {
      next(err);
    }
  });

  app.patch(
    '/api/sessions/:sessionId/answer',
    requireAuth,
    interactiveSubmitRateLimiter,
    (req: AuthRequest, res, next) => {
      try {
        const input = sessionSaveAnswerSchema.parse(req.body);
        const saved = lessonSessionService.saveAnswer(
          req.authUser!.id,
          req.params.sessionId,
          input,
        );
        res.json({ ok: true, data: saved });
      } catch (err) {
        next(err);
      }
    },
  );

  app.post(
    '/api/sessions/:sessionId/check',
    requireAuth,
    interactiveSubmitRateLimiter,
    (req: AuthRequest, res, next) => {
      try {
        const input = sessionCheckQuestionSchema.parse(req.body);
        const graded = lessonSessionService.checkSingleQuestion(
          req.authUser!.id,
          req.params.sessionId,
          input,
        );
        res.json({ ok: true, data: graded });
      } catch (err) {
        next(err);
      }
    },
  );

  app.post(
    '/api/sessions/:sessionId/submit',
    requireAuth,
    interactiveSubmitRateLimiter,
    (req: AuthRequest, res, next) => {
      try {
        const input = sessionSubmitSchema.parse(req.body ?? {});
        const completedPlayer = lessonSessionService.submitSession(
          req.authUser!.id,
          req.params.sessionId,
          input,
        );
        res.json({ ok: true, data: completedPlayer });
      } catch (err) {
        next(err);
      }
    },
  );

  // =========================================================================
  // P3: QUESTION BANK CMS, ACTIVITIES & MANUAL REVIEW (TEACHER / ADMIN)
  // =========================================================================

  app.get(
    '/api/admin/questions',
    requireAuth,
    requireRole(['ADMIN', 'TEACHER']),
    (req, res, next) => {
      try {
        const subjectId =
          typeof req.query.subjectId === 'string' && req.query.subjectId.trim()
            ? req.query.subjectId.trim()
            : undefined;
        const questionTypeRaw =
          typeof req.query.questionType === 'string' && req.query.questionType.trim()
            ? req.query.questionType.trim()
            : undefined;
        const difficultyRaw =
          typeof req.query.difficulty === 'string' && req.query.difficulty.trim()
            ? req.query.difficulty.trim()
            : undefined;
        const statusRaw =
          typeof req.query.publicationStatus === 'string' && req.query.publicationStatus.trim()
            ? req.query.publicationStatus.trim()
            : undefined;
        const search = typeof req.query.search === 'string' ? req.query.search : undefined;
        const page = req.query.page ? Math.max(1, Number(req.query.page) || 1) : 1;
        const limit = req.query.limit ? Math.min(100, Math.max(1, Number(req.query.limit) || 25)) : 25;

        let questionType: QuestionType | undefined;
        if (questionTypeRaw) {
          if (!P3_QUESTION_TYPES.includes(questionTypeRaw as QuestionType)) {
            throw new AppError(400, 'INVALID_QUESTION_TYPE', 'Loại câu hỏi không hợp lệ.');
          }
          questionType = questionTypeRaw as QuestionType;
        }
        let difficulty: QuestionDifficulty | undefined;
        if (difficultyRaw) {
          if (!P3_QUESTION_DIFFICULTIES.includes(difficultyRaw as QuestionDifficulty)) {
            throw new AppError(400, 'INVALID_DIFFICULTY', 'Mức độ câu hỏi không hợp lệ.');
          }
          difficulty = difficultyRaw as QuestionDifficulty;
        }
        let publicationStatus: PublicationStatus | undefined;
        if (statusRaw) {
          if (!PUBLICATION_STATUSES.includes(statusRaw as PublicationStatus)) {
            throw new AppError(400, 'INVALID_STATUS', 'Trạng thái xuất bản không hợp lệ.');
          }
          publicationStatus = statusRaw as PublicationStatus;
        }

        const result = questionService.listQuestions({
          subjectId,
          questionType,
          difficulty,
          publicationStatus,
          search,
          page,
          limit,
        });
        res.json({ ok: true, data: result });
      } catch (err) {
        next(err);
      }
    },
  );

  app.get(
    '/api/admin/questions/:id',
    requireAuth,
    requireRole(['ADMIN', 'TEACHER']),
    (req, res, next) => {
      try {
        const detail = questionService.getQuestionDetail(req.params.id);
        res.json({ ok: true, data: detail });
      } catch (err) {
        next(err);
      }
    },
  );

  app.post(
    '/api/admin/questions',
    requireAuth,
    requireRole(['ADMIN', 'TEACHER']),
    (req: AuthRequest, res, next) => {
      try {
        const input = adminQuestionCreateSchema.parse(req.body);
        const question = questionService.createQuestion(
          req.authUser!.id,
          req.authUser!.role,
          input,
        );
        res.status(201).json({ ok: true, data: { question } });
      } catch (err) {
        next(err);
      }
    },
  );

  app.patch(
    '/api/admin/questions/:id',
    requireAuth,
    requireRole(['ADMIN', 'TEACHER']),
    (req: AuthRequest, res, next) => {
      try {
        const patch = adminQuestionUpdateSchema.parse(req.body);
        const question = questionService.updateQuestion(
          req.authUser!.id,
          req.authUser!.role,
          req.params.id,
          patch,
        );
        curriculumCache.invalidateAll();
        res.json({ ok: true, data: { question } });
      } catch (err) {
        next(err);
      }
    },
  );

  app.post(
    '/api/admin/questions/:id/publication',
    requireAuth,
    requireRole(['ADMIN', 'TEACHER']),
    (req: AuthRequest, res, next) => {
      try {
        const targetStatus = req.body?.targetStatus as PublicationStatus;
        if (!PUBLICATION_STATUSES.includes(targetStatus)) {
          throw new AppError(400, 'INVALID_STATUS', 'Trạng thái xuất bản không hợp lệ.');
        }
        const question = questionService.transitionQuestionPublication(
          req.authUser!.role,
          req.params.id,
          targetStatus,
        );
        curriculumCache.invalidateAll();
        res.json({ ok: true, data: { question } });
      } catch (err) {
        next(err);
      }
    },
  );

  app.post(
    '/api/admin/questions/:id/preview-validate',
    requireAuth,
    requireRole(['ADMIN', 'TEACHER']),
    (req, res, next) => {
      try {
        const sampleAnswer = studentAnswerPayloadSchema.parse(req.body?.answer);
        const preview = questionService.previewQuestionValidation(req.params.id, sampleAnswer);
        res.json({ ok: true, data: preview });
      } catch (err) {
        next(err);
      }
    },
  );

  app.get(
    '/api/admin/lessons/:lessonId/activities',
    requireAuth,
    requireRole(['ADMIN', 'TEACHER']),
    (req, res, next) => {
      try {
        const activities = questionService.listActivitiesForLessonAdmin(req.params.lessonId);
        res.json({ ok: true, data: { activities } });
      } catch (err) {
        next(err);
      }
    },
  );

  app.post(
    '/api/admin/lesson-activities',
    requireAuth,
    requireRole(['ADMIN', 'TEACHER']),
    (req: AuthRequest, res, next) => {
      try {
        const input = adminLessonActivityCreateSchema.parse(req.body);
        const activity = questionService.createLessonActivity(req.authUser!.role, input);
        curriculumCache.invalidateAll();
        res.status(201).json({ ok: true, data: { activity } });
      } catch (err) {
        next(err);
      }
    },
  );

  app.post(
    '/api/admin/lesson-activities/:activityId/publication',
    requireAuth,
    requireRole(['ADMIN', 'TEACHER']),
    (req: AuthRequest, res, next) => {
      try {
        const targetStatus = req.body?.targetStatus as PublicationStatus;
        if (!PUBLICATION_STATUSES.includes(targetStatus)) {
          throw new AppError(400, 'INVALID_STATUS', 'Trạng thái xuất bản không hợp lệ.');
        }
        const activity = questionService.transitionActivityPublication(
          req.authUser!.role,
          req.params.activityId,
          targetStatus,
        );
        curriculumCache.invalidateAll();
        res.json({ ok: true, data: { activity } });
      } catch (err) {
        next(err);
      }
    },
  );

  app.post(
    '/api/admin/lesson-activities/:activityId/questions',
    requireAuth,
    requireRole(['ADMIN', 'TEACHER']),
    (req, res, next) => {
      try {
        const input = adminActivityAttachQuestionSchema.parse(req.body);
        const activity = questionService.attachQuestionToActivity(req.params.activityId, input);
        curriculumCache.invalidateAll();
        res.status(201).json({ ok: true, data: { activity } });
      } catch (err) {
        next(err);
      }
    },
  );

  app.delete(
    '/api/admin/activity-questions/:activityQuestionId',
    requireAuth,
    requireRole(['ADMIN', 'TEACHER']),
    (req, res, next) => {
      try {
        questionService.removeQuestionFromActivity(req.params.activityQuestionId);
        curriculumCache.invalidateAll();
        res.json({ ok: true, data: { removed: true } });
      } catch (err) {
        next(err);
      }
    },
  );

  app.get(
    '/api/admin/manual-reviews',
    requireAuth,
    requireRole(['ADMIN', 'TEACHER']),
    (_req, res) => {
      const reviews = questionService.listPendingManualReviews();
      res.json({ ok: true, data: { reviews } });
    },
  );

  app.post(
    '/api/admin/manual-reviews/:gradingResultId',
    requireAuth,
    requireRole(['ADMIN', 'TEACHER']),
    (req: AuthRequest, res, next) => {
      try {
        const input = manualReviewGradeSchema.parse(req.body);
        const result = questionService.gradeManualReview(
          req.authUser!.id,
          req.params.gradingResultId,
          input,
        );
        res.json({ ok: true, data: result });
      } catch (err) {
        next(err);
      }
    },
  );

  // =========================================================================
  // P4: GAMIFICATION ENGINE STUDENT ROUTES
  // =========================================================================

  app.get('/api/gamification/summary', requireAuth, (req: AuthRequest, res, next) => {
    try {
      const summary = gamificationQueryService.getSummary(req.authUser!.id);
      res.json({ ok: true, data: { summary } });
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/gamification/hub', requireAuth, (req: AuthRequest, res, next) => {
    try {
      const hub = gamificationQueryService.getHubData(req.authUser!.id);
      res.json({ ok: true, data: hub });
    } catch (err) {
      next(err);
    }
  });

  app.patch('/api/gamification/preferences', requireAuth, (req: AuthRequest, res, next) => {
    try {
      const input = gamificationTimezoneSchema.parse(req.body);
      const summary = gamificationQueryService.updatePreferences(req.authUser!.id, input);
      res.json({ ok: true, data: { summary } });
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/gamification/achievements', requireAuth, (req: AuthRequest, res, next) => {
    try {
      const achievements = achievementService.listForUser(req.authUser!.id);
      res.json({ ok: true, data: { achievements } });
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/gamification/shop', requireAuth, (req: AuthRequest, res, next) => {
    try {
      const profile = gamificationRepo.getUserProfile(req.authUser!.id);
      const items = rewardService.listShopForUser(req.authUser!.id);
      const redemptions = gamificationRepo.listUserRedemptions(req.authUser!.id);
      const equipped = rewardService.getEquippedLoadout(req.authUser!.id);
      res.json({
        ok: true,
        data: {
          items,
          redemptions,
          coinBalance: profile.coin_balance,
          streakFreezeCount: profile.streak_freeze_count,
          equipped,
        },
      });
    } catch (err) {
      next(err);
    }
  });

  app.post(
    '/api/gamification/shop/:itemId/redeem',
    requireAuth,
    shopRedeemRateLimiter,
    (req: AuthRequest, res, next) => {
      try {
        const input = rewardRedeemSchema.parse(req.body ?? {});
        const result = rewardService.redeemItem(req.authUser!.id, req.params.itemId, input);
        res.status(201).json({ ok: true, data: result });
      } catch (err) {
        next(err);
      }
    },
  );

  app.post('/api/gamification/cosmetics/equip', requireAuth, (req: AuthRequest, res, next) => {
    try {
      const input = equipCosmeticSchema.parse(req.body);
      const equipped = rewardService.equipCosmetic(req.authUser!.id, input);
      res.json({ ok: true, data: { equipped } });
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/gamification/leaderboard-snapshot', requireAuth, (req: AuthRequest, res, next) => {
    try {
      const snapshot = gamificationQueryService.getLeaderboardExtensionSnapshot(req.authUser!.id);
      res.json({ ok: true, data: { snapshot } });
    } catch (err) {
      next(err);
    }
  });

  // =========================================================================
  // P4: ADMIN-ONLY GAMIFICATION ECONOMY & RULE CONSOLE (NOT TEACHER)
  // =========================================================================

  app.get(
    '/api/admin/gamification',
    requireAuth,
    requireRole(['ADMIN']),
    (_req, res, next) => {
      try {
        const config = gamificationQueryService.getAdminGamificationConfig();
        res.json({ ok: true, data: config });
      } catch (err) {
        next(err);
      }
    },
  );

  app.patch(
    '/api/admin/gamification/policy',
    requireAuth,
    requireRole(['ADMIN']),
    (req: AuthRequest, res, next) => {
      try {
        const patch = adminGamificationPolicyUpdateSchema.parse(req.body);
        const policy = gamificationQueryService.updateAdminPolicy(req.authUser!.id, patch);
        res.json({ ok: true, data: { policy } });
      } catch (err) {
        next(err);
      }
    },
  );

  app.put(
    '/api/admin/gamification/levels',
    requireAuth,
    requireRole(['ADMIN']),
    (req: AuthRequest, res, next) => {
      try {
        const input = adminLevelConfigsUpdateSchema.parse(req.body);
        const levels = gamificationQueryService.updateAdminLevels(req.authUser!.id, input.levels);
        res.json({ ok: true, data: { levels } });
      } catch (err) {
        next(err);
      }
    },
  );

  app.post(
    '/api/admin/gamification/achievements',
    requireAuth,
    requireRole(['ADMIN']),
    (req: AuthRequest, res, next) => {
      try {
        const input = adminAchievementCreateSchema.parse(req.body);
        const achievement = gamificationQueryService.createAdminAchievement(
          req.authUser!.id,
          input,
        );
        res.status(201).json({ ok: true, data: { achievement } });
      } catch (err) {
        next(err);
      }
    },
  );

  app.patch(
    '/api/admin/gamification/achievements/:id',
    requireAuth,
    requireRole(['ADMIN']),
    (req: AuthRequest, res, next) => {
      try {
        const patch = adminAchievementUpdateSchema.parse(req.body);
        const achievement = gamificationQueryService.updateAdminAchievement(
          req.authUser!.id,
          req.params.id,
          patch,
        );
        res.json({ ok: true, data: { achievement } });
      } catch (err) {
        next(err);
      }
    },
  );

  app.post(
    '/api/admin/gamification/reward-items',
    requireAuth,
    requireRole(['ADMIN']),
    (req: AuthRequest, res, next) => {
      try {
        const input = adminRewardItemCreateSchema.parse(req.body);
        const rewardItem = gamificationQueryService.createAdminRewardItem(req.authUser!.id, input);
        res.status(201).json({ ok: true, data: { rewardItem } });
      } catch (err) {
        next(err);
      }
    },
  );

  app.patch(
    '/api/admin/gamification/reward-items/:id',
    requireAuth,
    requireRole(['ADMIN']),
    (req: AuthRequest, res, next) => {
      try {
        const patch = adminRewardItemUpdateSchema.parse(req.body);
        const rewardItem = gamificationQueryService.updateAdminRewardItem(
          req.authUser!.id,
          req.params.id,
          patch,
        );
        res.json({ ok: true, data: { rewardItem } });
      } catch (err) {
        next(err);
      }
    },
  );

  // =========================================================================
  // MCP ACCESS TOKEN MANAGEMENT & STREAMABLE HTTP MCP SERVER
  // =========================================================================

  app.get('/api/mcp/tokens', requireAuth, (req: AuthRequest, res, next) => {
    try {
      const tokens = mcpTokenRepo.listByUserId(req.authUser!.id);
      res.json({
        ok: true,
        data: {
          tokens,
          endpointPath: '/api/mcp',
        },
      });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/mcp/tokens', requireAuth, (req: AuthRequest, res, next) => {
    try {
      const input = mcpTokenCreateSchema.parse(req.body);
      const user = req.authUser!;
      if (input.scopes.includes('author') && user.role !== 'TEACHER' && user.role !== 'ADMIN') {
        throw new AppError(
          403,
          'FORBIDDEN',
          'Chỉ Giáo viên hoặc Quản trị viên mới được cấp quyền soạn thảo nội dung qua MCP.',
        );
      }
      const created = mcpTokenRepo.createToken({
        userId: user.id,
        name: input.name,
        scopes: input.scopes,
        expiresInDays: input.expiresInDays ?? null,
      });
      res.status(201).json({ ok: true, data: created });
    } catch (err) {
      next(err);
    }
  });

  app.delete('/api/mcp/tokens/:id', requireAuth, (req: AuthRequest, res, next) => {
    try {
      const revoked = mcpTokenRepo.revokeToken(req.params.id, req.authUser!.id);
      if (!revoked) {
        throw new AppError(404, 'TOKEN_NOT_FOUND', 'Không tìm thấy token MCP hoặc token đã bị thu hồi.');
      }
      res.json({ ok: true, data: { revoked: true } });
    } catch (err) {
      next(err);
    }
  });

  app.all('/api/mcp', mcpRateLimiter, async (req, res) => {
    const authHeader = req.headers.authorization;
    const rawBearer =
      authHeader && authHeader.startsWith('Bearer ')
        ? authHeader.slice('Bearer '.length).trim()
        : '';

    let authContext: {
      user: ReturnType<typeof stripSecret>;
      scopes: Array<'read' | 'author'>;
    } | null = null;

    if (rawBearer.startsWith('eq_mcp_')) {
      const verified = mcpTokenRepo.verifyRawToken(rawBearer);
      if (verified) {
        authContext = { user: verified.user, scopes: verified.scopes };
      }
    } else if (rawBearer) {
      const sessionPayload = verifySessionToken(rawBearer);
      if (sessionPayload) {
        const userRow = userRepo.findById(sessionPayload.sub);
        if (userRow && userRow.isActive) {
          authContext = {
            user: stripSecret(userRow),
            scopes:
              userRow.role === 'TEACHER' || userRow.role === 'ADMIN'
                ? ['read', 'author']
                : ['read'],
          };
        }
      }
    }

    if (!authContext) {
      res.setHeader('WWW-Authenticate', 'Bearer realm="EduQuest MCP"');
      res.status(401).json({
        jsonrpc: '2.0',
        error: {
          code: -32001,
          message: 'Unauthorized: Valid EduQuest MCP Bearer token is required.',
        },
        id: null,
      });
      return;
    }

    if (req.method === 'GET' && !req.headers.accept?.includes('text/event-stream')) {
      res.json({
        name: 'eduquest-mcp-server',
        version: '1.0.0',
        transport: 'streamable-http',
        endpoint: '/api/mcp',
        authenticatedRole: authContext.user.role,
        scopes: authContext.scopes,
      });
      return;
    }

    const mcpServer = createEduQuestMcpServer(
      {
        userRepo,
        curriculumService,
        learningService,
        questionService,
        adminService,
        gamificationQueryService,
      },
      authContext,
    );

    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      enableJsonResponse: true,
    });

    res.on('close', () => {
      void transport.close().catch(() => {});
      void mcpServer.close().catch(() => {});
    });

    try {
      await mcpServer.connect(transport);
      await transport.handleRequest(req, res, req.body);
    } catch {
      if (!res.headersSent) {
        res.status(500).json({
          jsonrpc: '2.0',
          error: {
            code: -32603,
            message: 'Internal MCP server error',
          },
          id: null,
        });
      }
    }
  });

  app.use('/api', (_req, _res, next) => {
    next(new AppError(404, 'NOT_FOUND', 'Đường dẫn API không tồn tại.'));
  });

  app.use(errorHandler);
  return app;
}
