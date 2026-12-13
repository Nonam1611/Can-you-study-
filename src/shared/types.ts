export type UserRole = 'STUDENT' | 'TEACHER' | 'ADMIN';
export type CourseDifficulty = 'HIGH_SCHOOL' | 'ADVANCED' | 'SPECIALIZED';
export type EnrollmentStatus = 'ACTIVE' | 'COMPLETED' | 'DROPPED';
export type ProgressStatus = 'NOT_STARTED' | 'IN_PROGRESS' | 'COMPLETED';
export type AttemptStatus = 'STARTED' | 'COMPLETED' | 'ABANDONED';
export type ThemePreference = 'light' | 'dark' | 'system';

export interface UserDTO {
  id: string;
  email: string;
  role: UserRole;
  authProvider: 'EMAIL' | 'GOOGLE' | 'HYBRID';
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface UserProfileDTO {
  id: string;
  userId: string;
  displayName: string;
  avatarUrl: string | null;
  gradeLevel: string;
  learningGoal: string;
  bio: string;
  preferredTheme: ThemePreference;
  createdAt: string;
  updatedAt: string;
}

export interface AuthenticatedUserDTO {
  user: UserDTO;
  profile: UserProfileDTO;
}

export interface SubjectDTO {
  id: string;
  slug: string;
  name: string;
  code: string;
  description: string;
  accentColor: string;
  iconKey: string;
  sortOrder: number;
  isPublished: boolean;
  courseCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface CourseDTO {
  id: string;
  subjectId: string;
  subjectName?: string;
  subjectSlug?: string;
  subjectCode?: string;
  subjectAccentColor?: string;
  slug: string;
  title: string;
  description: string;
  difficulty: CourseDifficulty;
  gradeTag: string;
  sortOrder: number;
  isPublished: boolean;
  isDemoContent: boolean;
  unitCount?: number;
  lessonCount?: number;
  completedLessonCount?: number;
  isEnrolled?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface LessonDTO {
  id: string;
  unitId: string;
  slug: string;
  title: string;
  summary: string;
  lessonType: string;
  estimatedMinutes: number;
  sortOrder: number;
  isPublished: boolean;
  progressStatus?: ProgressStatus;
  completionPercent?: number;
  createdAt: string;
  updatedAt: string;
}

export interface UnitWithLessonsDTO {
  id: string;
  courseId: string;
  title: string;
  description: string;
  sortOrder: number;
  isPublished: boolean;
  lessons: LessonDTO[];
  createdAt: string;
  updatedAt: string;
}

export interface CourseDetailDTO {
  course: CourseDTO;
  subject: SubjectDTO;
  units: UnitWithLessonsDTO[];
  enrollment: EnrollmentDTO | null;
  progressSummary: {
    totalLessons: number;
    completedLessons: number;
    inProgressLessons: number;
    completionPercent: number;
  };
}

export interface EnrollmentDTO {
  id: string;
  userId: string;
  courseId: string;
  status: EnrollmentStatus;
  enrolledAt: string;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
  course?: CourseDTO;
  progressPercent?: number;
  completedLessonCount?: number;
  totalLessonCount?: number;
}

export interface UserProgressDTO {
  id: string;
  userId: string;
  lessonId: string;
  status: ProgressStatus;
  completionPercent: number;
  lastAccessedAt: string;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface LessonAttemptDTO {
  id: string;
  userId: string;
  lessonId: string;
  status: AttemptStatus;
  durationSeconds: number;
  startedAt: string;
  finishedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AdminOverviewDTO {
  totalUsers: number;
  totalSubjects: number;
  totalCourses: number;
  totalUnits: number;
  totalLessons: number;
  totalEnrollments: number;
  totalCompletedLessons: number;
}

export interface ApiSuccess<T> {
  ok: true;
  data: T;
}

export interface ApiFailure {
  ok: false;
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}

export type ApiResponse<T> = ApiSuccess<T> | ApiFailure;
