import { z } from 'zod';

export const USER_ROLES = ['STUDENT', 'TEACHER', 'ADMIN'] as const;
export const COURSE_DIFFICULTIES = ['HIGH_SCHOOL', 'ADVANCED', 'SPECIALIZED'] as const;
export const THEME_PREFERENCES = ['light', 'dark', 'system'] as const;
export const ATTEMPT_STATUSES = ['STARTED', 'COMPLETED', 'ABANDONED'] as const;
export const PUBLICATION_STATUSES = ['DRAFT', 'REVIEW', 'PUBLISHED', 'ARCHIVED'] as const;
export const LEARNING_STATUSES = [
  'LOCKED',
  'AVAILABLE',
  'IN_PROGRESS',
  'COMPLETED',
  'MASTERED',
  'REVIEW_REQUIRED',
] as const;
export const REQUIRED_PROGRESS_STATUSES = ['COMPLETED', 'MASTERED'] as const;
export const LEARNING_PATH_NODE_TYPES = [
  'CORE_LESSON',
  'OPTIONAL_LESSON',
  'REVIEW_LESSON',
  'CHECKPOINT',
  'CHAPTER_ASSESSMENT',
  'ADVANCED_BRANCH',
] as const;
export const LEARNING_PATH_LANES = ['CORE', 'BRANCH_LEFT', 'BRANCH_RIGHT'] as const;
export const LEARNING_PATH_EDGE_TYPES = ['SEQUENCE', 'PREREQUISITE', 'BRANCH', 'REVIEW_LINK'] as const;

export const slugRegex = /^[a-z0-9-]+$/;
export const idRegex = /^[a-zA-Z0-9_-]+$/;

export const registerSchema = z.object({
  email: z.string().trim().email('Email không hợp lệ').min(3).max(254),
  password: z
    .string()
    .min(8, 'Mật khẩu phải có ít nhất 8 ký tự')
    .max(128, 'Mật khẩu tối đa 128 ký tự'),
  displayName: z
    .string()
    .trim()
    .min(2, 'Tên hiển thị phải có ít nhất 2 ký tự')
    .max(80, 'Tên hiển thị tối đa 80 ký tự'),
  gradeLevel: z.string().trim().min(1).max(32).optional().default('Lớp 10'),
});

export const loginSchema = z.object({
  email: z.string().trim().email('Email không hợp lệ').max(254),
  password: z.string().min(1, 'Vui lòng nhập mật khẩu').max(128),
});

export const googleAuthSchema = z.object({
  idToken: z.string().min(20, 'Token Google không hợp lệ'),
});

export const profileUpdateSchema = z.object({
  displayName: z
    .string()
    .trim()
    .min(2, 'Tên hiển thị phải có ít nhất 2 ký tự')
    .max(80, 'Tên hiển thị tối đa 80 ký tự'),
  gradeLevel: z.string().trim().min(1, 'Vui lòng chọn khối lớp').max(32),
  learningGoal: z.string().trim().max(200, 'Mục tiêu tối đa 200 ký tự').default(''),
  bio: z.string().trim().max(500, 'Giới thiệu tối đa 500 ký tự').default(''),
  preferredTheme: z.enum(THEME_PREFERENCES).default('light'),
});

export const enrollmentCreateSchema = z.object({
  courseId: z.string().uuid('Mã khóa học không hợp lệ'),
});

export const lessonAttemptSchema = z.object({
  status: z.enum(ATTEMPT_STATUSES),
  durationSeconds: z.number().int().min(0).max(86400).default(120),
});

export const adminRoleUpdateSchema = z.object({
  role: z.enum(USER_ROLES),
});

export const adminBootstrapClaimSchema = z.object({
  passcode: z.string().min(1).max(128).optional(),
});

const subjectThemeSchema = z
  .object({
    accentHex: z.string().trim().min(4).max(16).optional(),
    surfaceTint: z.string().trim().max(120).optional(),
    borderAccent: z.string().trim().max(120).optional(),
    textAccent: z.string().trim().max(120).optional(),
  })
  .optional();

export const adminSubjectCreateSchema = z.object({
  slug: z.string().trim().min(2).max(80).regex(slugRegex, 'Slug chỉ chứa chữ thường, số và dấu gạch ngang'),
  name: z.string().trim().min(2).max(80),
  code: z.string().trim().min(2).max(16),
  description: z.string().trim().min(4).max(600),
  accentColor: z.string().trim().min(4).max(16).default('#0891B2'),
  iconKey: z.string().trim().min(2).max(32).default('atom'),
  coverImageUrl: z.string().trim().max(300).nullable().optional(),
  themeConfig: subjectThemeSchema,
  sortOrder: z.number().int().min(0).max(1000).default(10),
  publicationStatus: z.enum(PUBLICATION_STATUSES).optional(),
  isPublished: z.boolean().optional().default(true),
});

export const adminSubjectUpdateSchema = adminSubjectCreateSchema.partial();

export const adminCourseCreateSchema = z.object({
  subjectId: z.string().uuid(),
  slug: z.string().trim().min(2).max(120).regex(slugRegex, 'Slug chỉ chứa chữ thường, số và dấu gạch ngang'),
  title: z.string().trim().min(2).max(160),
  description: z.string().trim().min(4).max(800),
  difficulty: z.enum(COURSE_DIFFICULTIES),
  gradeTag: z.string().trim().min(1).max(40),
  coverImageUrl: z.string().trim().max(300).nullable().optional(),
  estimatedMinutes: z.number().int().min(10).max(10000).optional().default(180),
  learningObjectives: z.array(z.string().trim().min(2).max(240)).max(12).optional().default([]),
  tags: z.array(z.string().trim().min(1).max(40)).max(10).optional().default([]),
  requirements: z
    .array(
      z.object({
        requiredCourseId: z.string().uuid().nullable().optional(),
        requirementText: z.string().trim().min(2).max(240),
      }),
    )
    .max(8)
    .optional(),
  sortOrder: z.number().int().min(0).max(1000).default(1),
  publicationStatus: z.enum(PUBLICATION_STATUSES).optional(),
  isPublished: z.boolean().optional().default(false),
  isDemoContent: z.boolean().default(true),
});

export const adminCourseUpdateSchema = adminCourseCreateSchema.partial();

export const adminUnitCreateSchema = z.object({
  courseId: z.string().uuid(),
  title: z.string().trim().min(2).max(180),
  description: z.string().trim().max(600).default(''),
  learningObjectives: z.array(z.string().trim().min(2).max(240)).max(10).optional().default([]),
  estimatedMinutes: z.number().int().min(5).max(5000).optional().default(60),
  sortOrder: z.number().int().min(0).max(1000).default(1),
  publicationStatus: z.enum(PUBLICATION_STATUSES).optional(),
  isPublished: z.boolean().optional().default(false),
});

export const adminUnitUpdateSchema = adminUnitCreateSchema.partial();

export const adminSectionCreateSchema = z.object({
  unitId: z.string().uuid(),
  title: z.string().trim().min(2).max(180),
  description: z.string().trim().max(600).default(''),
  sortOrder: z.number().int().min(0).max(1000).default(1),
  publicationStatus: z.enum(PUBLICATION_STATUSES).optional(),
  isPublished: z.boolean().optional().default(false),
});

export const adminSectionUpdateSchema = adminSectionCreateSchema.partial();

const activityOutlineItemSchema = z.object({
  id: z.string().trim().min(1).max(64).optional(),
  title: z.string().trim().min(2).max(140),
  activityType: z.enum(['WARMUP', 'CONCEPT', 'PRACTICE', 'SUMMARY']).default('CONCEPT'),
  estimatedMinutes: z.number().int().min(1).max(120).default(5),
  description: z.string().trim().max(300).default(''),
});

export const adminLessonCreateSchema = z.object({
  unitId: z.string().uuid(),
  sectionId: z.string().uuid().nullable().optional(),
  slug: z.string().trim().min(2).max(120).regex(slugRegex, 'Slug chỉ chứa chữ thường, số và dấu gạch ngang'),
  title: z.string().trim().min(2).max(180),
  summary: z.string().trim().max(800).default(''),
  lessonType: z.string().trim().min(2).max(32).default('CONCEPT'),
  estimatedMinutes: z.number().int().min(1).max(180).default(15),
  learningObjectives: z.array(z.string().trim().min(2).max(240)).max(10).optional().default([]),
  activityOutline: z.array(activityOutlineItemSchema).max(10).optional().default([]),
  isOptional: z.boolean().optional().default(false),
  isReview: z.boolean().optional().default(false),
  sortOrder: z.number().int().min(0).max(1000).default(1),
  publicationStatus: z.enum(PUBLICATION_STATUSES).optional(),
  isPublished: z.boolean().optional().default(false),
});

export const adminLessonUpdateSchema = adminLessonCreateSchema.partial();

export const adminReorderSchema = z.object({
  entityType: z.enum(['UNIT', 'SECTION', 'LESSON']),
  parentId: z.string().uuid(),
  orderedIds: z.array(z.string().uuid()).min(1).max(200),
});

export const adminLessonPrerequisiteSchema = z.object({
  prerequisiteLessonId: z.string().uuid(),
  requiredStatus: z.enum(REQUIRED_PROGRESS_STATUSES).default('COMPLETED'),
});

export const adminLearningPathCreateSchema = z.object({
  courseId: z.string().uuid(),
  title: z.string().trim().min(2).max(160),
  slug: z.string().trim().min(2).max(120).regex(slugRegex, 'Slug chỉ chứa chữ thường, số và dấu gạch ngang'),
  description: z.string().trim().max(600).default(''),
  isDefault: z.boolean().default(true),
  publicationStatus: z.enum(PUBLICATION_STATUSES).optional().default('DRAFT'),
});

export const adminLearningPathNodeCreateSchema = z.object({
  learningPathId: z.string().uuid(),
  lessonId: z.string().uuid().nullable().optional(),
  unitId: z.string().uuid().nullable().optional(),
  sectionId: z.string().uuid().nullable().optional(),
  nodeType: z.enum(LEARNING_PATH_NODE_TYPES).default('CORE_LESSON'),
  title: z.string().trim().min(2).max(180),
  description: z.string().trim().max(500).default(''),
  lane: z.enum(LEARNING_PATH_LANES).default('CORE'),
  tierIndex: z.number().int().min(0).max(1000).default(0),
  sortOrder: z.number().int().min(0).max(1000).default(1),
  isRequired: z.boolean().default(true),
  publicationStatus: z.enum(PUBLICATION_STATUSES).optional().default('PUBLISHED'),
});

export const adminLearningPathNodeUpdateSchema = adminLearningPathNodeCreateSchema.partial();

export const adminLearningPathEdgeCreateSchema = z.object({
  learningPathId: z.string().uuid(),
  sourceNodeId: z.string().uuid(),
  targetNodeId: z.string().uuid(),
  edgeType: z.enum(LEARNING_PATH_EDGE_TYPES).default('SEQUENCE'),
  minRequiredStatus: z.enum(REQUIRED_PROGRESS_STATUSES).default('COMPLETED'),
});

export const publicationTransitionSchema = z.object({
  entityType: z.enum(['SUBJECT', 'COURSE', 'UNIT', 'SECTION', 'LESSON', 'LEARNING_PATH']),
  entityId: z.string().uuid(),
  targetStatus: z.enum(PUBLICATION_STATUSES),
  changeNote: z.string().trim().max(300).optional().default(''),
});
