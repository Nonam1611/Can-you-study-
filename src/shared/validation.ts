import { z } from 'zod';

export const USER_ROLES = ['STUDENT', 'TEACHER', 'ADMIN'] as const;
export const COURSE_DIFFICULTIES = ['HIGH_SCHOOL', 'ADVANCED', 'SPECIALIZED'] as const;
export const THEME_PREFERENCES = ['light', 'dark', 'system'] as const;
export const ATTEMPT_STATUSES = ['STARTED', 'COMPLETED', 'ABANDONED'] as const;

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

export const adminSubjectCreateSchema = z.object({
  slug: z.string().trim().min(2).max(80).regex(slugRegex, 'Slug chỉ chứa chữ thường, số và dấu gạch ngang'),
  name: z.string().trim().min(2).max(80),
  code: z.string().trim().min(2).max(16),
  description: z.string().trim().min(4).max(600),
  accentColor: z.string().trim().min(4).max(16).default('#0891B2'),
  iconKey: z.string().trim().min(2).max(32).default('atom'),
  sortOrder: z.number().int().min(0).max(1000).default(10),
  isPublished: z.boolean().default(true),
});

export const adminSubjectUpdateSchema = adminSubjectCreateSchema.partial();

export const adminCourseCreateSchema = z.object({
  subjectId: z.string().uuid(),
  slug: z.string().trim().min(2).max(120).regex(slugRegex, 'Slug chỉ chứa chữ thường, số và dấu gạch ngang'),
  title: z.string().trim().min(2).max(160),
  description: z.string().trim().min(4).max(800),
  difficulty: z.enum(COURSE_DIFFICULTIES),
  gradeTag: z.string().trim().min(1).max(40),
  sortOrder: z.number().int().min(0).max(1000).default(1),
  isPublished: z.boolean().default(true),
  isDemoContent: z.boolean().default(true),
});

export const adminCourseUpdateSchema = adminCourseCreateSchema.partial();

export const adminUnitCreateSchema = z.object({
  courseId: z.string().uuid(),
  title: z.string().trim().min(2).max(180),
  description: z.string().trim().max(600).default(''),
  sortOrder: z.number().int().min(0).max(1000).default(1),
  isPublished: z.boolean().default(true),
});

export const adminUnitUpdateSchema = adminUnitCreateSchema.partial();

export const adminLessonCreateSchema = z.object({
  unitId: z.string().uuid(),
  slug: z.string().trim().min(2).max(120).regex(slugRegex, 'Slug chỉ chứa chữ thường, số và dấu gạch ngang'),
  title: z.string().trim().min(2).max(180),
  summary: z.string().trim().max(800).default(''),
  lessonType: z.string().trim().min(2).max(32).default('CONCEPT'),
  estimatedMinutes: z.number().int().min(1).max(180).default(15),
  sortOrder: z.number().int().min(0).max(1000).default(1),
  isPublished: z.boolean().default(true),
});

export const adminLessonUpdateSchema = adminLessonCreateSchema.partial();
