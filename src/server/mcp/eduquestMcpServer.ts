import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import type { McpTokenScope, UserDTO } from '../../shared/types.ts';
import type { AdminService } from '../services/adminService.ts';
import type { CurriculumService } from '../services/curriculumService.ts';
import type { GamificationQueryService } from '../services/gamification/gamificationQueryService.ts';
import type { LearningService } from '../services/learningService.ts';
import type { QuestionService } from '../services/questionService.ts';
import type { UserRepository } from '../repositories/userRepository.ts';

export interface EduQuestMcpServices {
  userRepo: UserRepository;
  curriculumService: CurriculumService;
  learningService: LearningService;
  questionService: QuestionService;
  adminService: AdminService;
  gamificationQueryService: GamificationQueryService;
}

export interface EduQuestMcpAuthContext {
  user: UserDTO;
  scopes: McpTokenScope[];
}

function asJsonTextResult(data: unknown, isError = false) {
  return {
    content: [
      {
        type: 'text' as const,
        text: JSON.stringify(data, null, 2),
      },
    ],
    ...(isError ? { isError: true } : {}),
  };
}

export function createEduQuestMcpServer(
  services: EduQuestMcpServices,
  auth: EduQuestMcpAuthContext,
): McpServer {
  const { user, scopes } = auth;
  const canAuthor =
    (user.role === 'TEACHER' || user.role === 'ADMIN') && scopes.includes('author');

  const server = new McpServer({
    name: 'eduquest-mcp-server',
    version: '1.0.0',
  });

  // =========================================================================
  // RESOURCES (Read-only context for connected AI assistants)
  // =========================================================================

  server.registerResource(
    'eduquest-subjects-catalog',
    'eduquest://catalog/subjects',
    {
      title: 'Danh mục môn học EduQuest',
      description: 'Danh sách các môn khoa học đang xuất bản (Toán học, Vật lí, Hóa học, Sinh học).',
      mimeType: 'application/json',
    },
    async () => {
      const subjects = services.curriculumService.listSubjects();
      return {
        contents: [
          {
            uri: 'eduquest://catalog/subjects',
            mimeType: 'application/json',
            text: JSON.stringify(subjects, null, 2),
          },
        ],
      };
    },
  );

  server.registerResource(
    'eduquest-user-overview',
    'eduquest://user/overview',
    {
      title: 'Tổng quan học tập & Gamification cá nhân',
      description: 'Hồ sơ học viên, khóa học đã đăng ký, XP, Cấp độ, Chuỗi ngày, Tim và Xu.',
      mimeType: 'application/json',
    },
    async () => {
      const profile = services.userRepo.getProfileByUserId(user.id);
      const learning = services.learningService.getUserLearningOverview(user.id);
      const gamification = services.gamificationQueryService.getSummary(user.id);
      return {
        contents: [
          {
            uri: 'eduquest://user/overview',
            mimeType: 'application/json',
            text: JSON.stringify(
              {
                user: {
                  id: user.id,
                  role: user.role,
                  displayName: profile?.displayName ?? user.email,
                  gradeLevel: profile?.gradeLevel ?? 'Lớp 10',
                  learningGoal: profile?.learningGoal ?? '',
                },
                learning,
                gamification,
              },
              null,
              2,
            ),
          },
        ],
      };
    },
  );

  // =========================================================================
  // TOOLS (Learner & Curriculum Read Tools + Safe Learner Actions)
  // =========================================================================

  server.registerTool(
    'list_subjects',
    {
      title: 'Liệt kê các môn học',
      description:
        'Trả về danh sách các môn khoa học đã xuất bản trên EduQuest (Toán học, Vật lí, Hóa học, Sinh học) kèm số lượng khóa học.',
      annotations: { readOnlyHint: true },
    },
    async () => {
      const subjects = services.curriculumService.listSubjects();
      return asJsonTextResult({ subjects });
    },
  );

  server.registerTool(
    'list_courses',
    {
      title: 'Tìm kiếm khóa học',
      description:
        'Lọc và tìm kiếm các khóa học đã xuất bản theo môn học (subjectSlug), độ khó (difficulty) hoặc từ khóa (search), kèm trạng thái đăng ký của người dùng.',
      inputSchema: {
        subjectSlug: z
          .string()
          .trim()
          .optional()
          .describe('Slug môn học: toan-hoc, vat-li, hoa-hoc, sinh-hoc'),
        difficulty: z
          .enum(['HIGH_SCHOOL', 'ADVANCED', 'SPECIALIZED'])
          .optional()
          .describe('Mức độ khóa học'),
        search: z.string().trim().max(100).optional().describe('Từ khóa tìm kiếm'),
        limit: z.number().int().min(1).max(50).optional().default(20),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ subjectSlug, difficulty, search, limit }) => {
      const result = services.curriculumService.listCoursesPaginated(
        { subjectSlug, difficulty, search, page: 1, limit },
        user.id,
      );
      return asJsonTextResult(result);
    },
  );

  server.registerTool(
    'get_course_curriculum',
    {
      title: 'Xem cấu trúc & tiến độ khóa học',
      description:
        'Lấy chi tiết các chương (units), phân mục (sections), bài học (lessons), điều kiện tiên quyết và trạng thái mở khóa/thành thạo của người dùng trong khóa học.',
      inputSchema: {
        courseSlug: z.string().trim().min(1).max(120).describe('Slug của khóa học, ví dụ hoa-hoc-10-kntt'),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ courseSlug }) => {
      try {
        const detail = services.curriculumService.getCourseDetail(courseSlug, user.id);
        return asJsonTextResult({
          course: detail.course,
          subject: detail.subject,
          progressSummary: detail.progressSummary,
          continueLessonId: detail.continueLessonId,
          units: detail.units.map((u) => ({
            id: u.id,
            title: u.title,
            description: u.description,
            sortOrder: u.sortOrder,
            lessons: u.lessons.map((l) => ({
              id: l.id,
              slug: l.slug,
              title: l.title,
              summary: l.summary,
              lessonType: l.lessonType,
              estimatedMinutes: l.estimatedMinutes,
              learningStatus: l.learningStatus,
              completionPercent: l.completionPercent,
              isLocked: l.isLocked,
              unlockReason: l.unlockReason,
              interactiveQuestionCount: l.interactiveQuestionCount,
            })),
          })),
        });
      } catch (err) {
        return asJsonTextResult(
          { error: err instanceof Error ? err.message : 'Không tìm thấy khóa học.' },
          true,
        );
      }
    },
  );

  server.registerTool(
    'get_lesson_preview',
    {
      title: 'Xem mục tiêu và nội dung tổng quan bài học',
      description:
        'Lấy mục tiêu học tập, cấu trúc hoạt động và trạng thái sẵn sàng của một bài học (không tiết lộ đáp án câu hỏi).',
      inputSchema: {
        lessonId: z.string().trim().min(1).max(128).describe('ID của bài học'),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ lessonId }) => {
      try {
        const availability = services.curriculumService.getLessonAvailability(lessonId, user.id);
        const courseDetail = services.curriculumService.getCourseDetail(
          availability.courseSlug,
          user.id,
        );
        const lesson = courseDetail.units
          .flatMap((u) => u.lessons)
          .find((l) => l.id === lessonId);
        if (!lesson) {
          return asJsonTextResult({ error: 'Không tìm thấy bài học.' }, true);
        }
        return asJsonTextResult({
          lesson: {
            id: lesson.id,
            slug: lesson.slug,
            title: lesson.title,
            summary: lesson.summary,
            lessonType: lesson.lessonType,
            estimatedMinutes: lesson.estimatedMinutes,
            learningObjectives: lesson.learningObjectives,
            activityOutline: lesson.activityOutline,
            interactiveActivityCount: lesson.interactiveActivityCount,
            interactiveQuestionCount: lesson.interactiveQuestionCount,
          },
          availability,
        });
      } catch (err) {
        return asJsonTextResult(
          { error: err instanceof Error ? err.message : 'Không lấy được thông tin bài học.' },
          true,
        );
      }
    },
  );

  server.registerTool(
    'get_my_learning_progress',
    {
      title: 'Xem tiến độ & chỉ số Gamification cá nhân',
      description:
        'Trả về danh sách khóa học đã đăng ký, số bài hoàn thành, lần học gần đây cùng XP, Cấp độ, Chuỗi ngày (Streak), Tim và Xu của người dùng hiện tại.',
      annotations: { readOnlyHint: true },
    },
    async () => {
      const profile = services.userRepo.getProfileByUserId(user.id);
      const learning = services.learningService.getUserLearningOverview(user.id);
      const gamification = services.gamificationQueryService.getSummary(user.id);
      return asJsonTextResult({
        user: {
          id: user.id,
          role: user.role,
          displayName: profile?.displayName ?? user.email,
          gradeLevel: profile?.gradeLevel ?? 'Lớp 10',
          learningGoal: profile?.learningGoal ?? '',
        },
        learning,
        gamification,
      });
    },
  );

  server.registerTool(
    'get_my_achievements_and_shop',
    {
      title: 'Xem thành tích & cửa hàng phần thưởng',
      description:
        'Xem tiến độ mở khóa thành tích (các thành tích ẩn chưa mở sẽ được che chi tiết) và danh sách vật phẩm trong Cửa hàng Xu.',
      annotations: { readOnlyHint: true },
    },
    async () => {
      const hub = services.gamificationQueryService.getHubData(user.id);
      return asJsonTextResult({
        coinBalance: hub.summary.coinBalance,
        unlockedCount: hub.summary.unlockedAchievementCount,
        totalCount: hub.summary.totalAchievementCount,
        achievements: hub.achievements,
        shopItems: hub.shopItems,
      });
    },
  );

  server.registerTool(
    'enroll_in_course',
    {
      title: 'Ghi danh vào khóa học',
      description: 'Đăng ký tài khoản hiện tại vào một khóa học đã xuất bản trên EduQuest.',
      inputSchema: {
        courseId: z.string().trim().min(1).max(128).describe('ID khóa học cần ghi danh'),
      },
      annotations: { destructiveHint: false },
    },
    async ({ courseId }) => {
      try {
        const enrollment = services.learningService.enrollUserInCourse(user.id, courseId);
        return asJsonTextResult({ enrolled: true, enrollment });
      } catch (err) {
        return asJsonTextResult(
          { error: err instanceof Error ? err.message : 'Không thể ghi danh khóa học.' },
          true,
        );
      }
    },
  );

  // =========================================================================
  // AUTHORING TOOLS (Strictly restricted to TEACHER / ADMIN with 'author' scope)
  // =========================================================================

  if (canAuthor) {
    server.registerTool(
      'list_authoring_questions',
      {
        title: 'Tra cứu ngân hàng câu hỏi (Giáo viên/Admin)',
        description:
          'Tìm kiếm câu hỏi trong ngân hàng câu hỏi theo môn học, dạng câu hỏi, độ khó hoặc trạng thái xuất bản.',
        inputSchema: {
          subjectId: z.string().trim().optional(),
          questionType: z
            .enum([
              'MULTIPLE_CHOICE',
              'MULTIPLE_SELECT',
              'FILL_IN_THE_BLANK',
              'MATCHING_PAIRS',
              'ORDERING',
              'DRAG_AND_DROP',
              'NUMERICAL_CALCULATION',
              'EQUATION_COMPLETION',
              'IMAGE_BASED',
              'GRAPH_INTERPRETATION',
              'SCIENTIFIC_LABELING',
              'SHORT_WRITTEN_ANSWER',
            ])
            .optional(),
          publicationStatus: z.enum(['DRAFT', 'REVIEW', 'PUBLISHED', 'ARCHIVED']).optional(),
          search: z.string().trim().max(100).optional(),
          limit: z.number().int().min(1).max(50).optional().default(20),
        },
        annotations: { readOnlyHint: true },
      },
      async ({ subjectId, questionType, publicationStatus, search, limit }) => {
        if (user.role !== 'TEACHER' && user.role !== 'ADMIN') {
          return asJsonTextResult({ error: 'Không có quyền truy cập ngân hàng câu hỏi.' }, true);
        }
        const questions = services.questionService.listQuestions({
          subjectId,
          questionType,
          publicationStatus,
          search,
          page: 1,
          limit,
        });
        return asJsonTextResult(questions);
      },
    );

    server.registerTool(
      'create_draft_lesson',
      {
        title: 'Tạo bài học bản nháp (DRAFT)',
        description:
          'Tạo một bài học mới ở trạng thái DRAFT trong chương học có sẵn (không tự xuất bản; cần duyệt/xuất bản trong EduQuest).',
        inputSchema: {
          unitId: z.string().trim().min(1).max(128).describe('ID chương học chứa bài học mới'),
          slug: z
            .string()
            .trim()
            .regex(/^[a-z0-9-]+$/, 'Slug chỉ gồm chữ thường, số và dấu gạch ngang')
            .min(2)
            .max(120),
          title: z.string().trim().min(2).max(180),
          summary: z.string().trim().min(4).max(800),
          lessonType: z.enum(['CONCEPT', 'PRACTICE', 'LAB', 'CHECKPOINT', 'REVIEW']).default('CONCEPT'),
          estimatedMinutes: z.number().int().min(1).max(180).default(15),
          learningObjectives: z.array(z.string().trim().min(2).max(200)).max(8).optional().default([]),
          sortOrder: z.number().int().min(1).max(1000).default(99),
        },
        annotations: { destructiveHint: false },
      },
      async (args) => {
        if (user.role !== 'TEACHER' && user.role !== 'ADMIN') {
          return asJsonTextResult({ error: 'Chỉ Giáo viên hoặc Admin mới được soạn bài học.' }, true);
        }
        try {
          const lesson = services.adminService.createLesson(user.id, user.role, {
            unitId: args.unitId,
            slug: args.slug,
            title: args.title,
            summary: args.summary,
            lessonType: args.lessonType,
            estimatedMinutes: args.estimatedMinutes,
            learningObjectives: args.learningObjectives,
            sortOrder: args.sortOrder,
            publicationStatus: 'DRAFT',
            isPublished: false,
          });
          return asJsonTextResult({ created: true, lesson });
        } catch (err) {
          return asJsonTextResult(
            { error: err instanceof Error ? err.message : 'Không thể tạo bài học bản nháp.' },
            true,
          );
        }
      },
    );
  }

  // =========================================================================
  // PROMPTS (Reusable prompt templates for connected AI assistants)
  // =========================================================================

  server.registerPrompt(
    'explain_science_lesson',
    {
      title: 'Giải thích bài học khoa học EduQuest',
      description:
        'Hướng dẫn trợ lý AI giải thích khái niệm trọng tâm của một bài học dựa trên mục tiêu chương trình mà không tiết lộ đáp án trực tiếp.',
      argsSchema: {
        lessonId: z.string().trim().min(1).describe('ID bài học trên EduQuest'),
      },
    },
    async ({ lessonId }) => {
      let lessonContext = `Bài học ID: ${lessonId}`;
      try {
        const avail = services.curriculumService.getLessonAvailability(lessonId, user.id);
        const courseDetail = services.curriculumService.getCourseDetail(avail.courseSlug, user.id);
        const lesson = courseDetail.units.flatMap((u) => u.lessons).find((l) => l.id === lessonId);
        if (lesson) {
          lessonContext = [
            `Môn: ${courseDetail.subject.name} | Khóa học: ${courseDetail.course.title}`,
            `Bài học: ${lesson.title} (${lesson.estimatedMinutes} phút)`,
            `Tóm tắt: ${lesson.summary}`,
            `Mục tiêu: ${(lesson.learningObjectives ?? []).join('; ')}`,
          ].join('\n');
        }
      } catch {
        // Fallback to raw lessonId context
      }

      return {
        messages: [
          {
            role: 'user',
            content: {
              type: 'text',
              text: `Hãy đóng vai gia sư khoa học (Toán/Lý/Hóa/Sinh) giải thích dễ hiểu, trực quan theo phương pháp gợi mở cho học sinh Việt Nam dựa trên ngữ cảnh sau từ EduQuest (không giải hộ đáp án trắc nghiệm nếu học sinh đang làm bài):\n\n${lessonContext}`,
            },
          },
        ],
      };
    },
  );

  server.registerPrompt(
    'study_plan_advisor',
    {
      title: 'Lập kế hoạch học tập tuần từ tiến độ EduQuest',
      description:
        'Tạo lịch ôn tập cá nhân hóa dựa trên chuỗi học tập (Streak), khóa học đã ghi danh và mục tiêu hiện tại của học sinh.',
    },
    async () => {
      const profile = services.userRepo.getProfileByUserId(user.id);
      const learning = services.learningService.getUserLearningOverview(user.id);
      const summary = services.gamificationQueryService.getSummary(user.id);
      return {
        messages: [
          {
            role: 'user',
            content: {
              type: 'text',
              text: `Hãy lập kế hoạch học tập 7 ngày tiếp theo cho học viên "${profile?.displayName ?? user.email}" (${profile?.gradeLevel ?? 'Lớp 10'}).\nMục tiêu cá nhân: ${profile?.learningGoal || 'Chưa đặt mục tiêu cụ thể'}.\nChỉ số hiện tại: ${summary.totalXp} XP (Cấp ${summary.level.currentLevel} - ${summary.level.levelTitle}), Chuỗi ${summary.streak.currentStreak} ngày, ${summary.hearts.currentHearts}/${summary.hearts.maxHearts} tim.\nCác khóa học đã ghi danh: ${learning.enrollments.map((e) => `${e.course?.title ?? e.courseId} (${e.progressPercent ?? 0}%)`).join(', ') || 'Chưa ghi danh khóa học nào'}.`,
            },
          },
        ],
      };
    },
  );

  return server;
}
