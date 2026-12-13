export type UserRole = 'STUDENT' | 'TEACHER' | 'ADMIN';
export type CourseDifficulty = 'HIGH_SCHOOL' | 'ADVANCED' | 'SPECIALIZED';
export type EnrollmentStatus = 'ACTIVE' | 'COMPLETED' | 'DROPPED';
export type PublicationStatus = 'DRAFT' | 'REVIEW' | 'PUBLISHED' | 'ARCHIVED';
export type LearningStatus =
  | 'LOCKED'
  | 'AVAILABLE'
  | 'IN_PROGRESS'
  | 'COMPLETED'
  | 'MASTERED'
  | 'REVIEW_REQUIRED';
export type ProgressStatus = LearningStatus | 'NOT_STARTED';
export type RequiredProgressStatus = 'COMPLETED' | 'MASTERED';
export type AttemptStatus = 'STARTED' | 'COMPLETED' | 'ABANDONED';
export type ThemePreference = 'light' | 'dark' | 'system';

export type LearningPathNodeType =
  | 'CORE_LESSON'
  | 'OPTIONAL_LESSON'
  | 'REVIEW_LESSON'
  | 'CHECKPOINT'
  | 'CHAPTER_ASSESSMENT'
  | 'ADVANCED_BRANCH';

export type LearningPathLane = 'CORE' | 'BRANCH_LEFT' | 'BRANCH_RIGHT';
export type LearningPathEdgeType = 'SEQUENCE' | 'PREREQUISITE' | 'BRANCH' | 'REVIEW_LINK';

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

export interface SubjectThemeConfig {
  accentHex: string;
  surfaceTint: string;
  borderAccent: string;
  textAccent: string;
}

export interface SubjectDTO {
  id: string;
  slug: string;
  name: string;
  code: string;
  description: string;
  accentColor: string;
  iconKey: string;
  coverImageUrl: string | null;
  themeConfig: SubjectThemeConfig;
  sortOrder: number;
  publicationStatus: PublicationStatus;
  isPublished: boolean;
  courseCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface CourseTagDTO {
  id: string;
  courseId: string;
  tag: string;
  slug: string;
}

export interface CourseRequirementDTO {
  id: string;
  courseId: string;
  requiredCourseId: string | null;
  requiredCourseTitle?: string | null;
  requiredCourseSlug?: string | null;
  requirementText: string;
  sortOrder: number;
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
  coverImageUrl: string | null;
  estimatedMinutes: number;
  learningObjectives: string[];
  tags: CourseTagDTO[];
  requirements: CourseRequirementDTO[];
  sortOrder: number;
  publicationStatus: PublicationStatus;
  isPublished: boolean;
  isDemoContent: boolean;
  unitCount?: number;
  lessonCount?: number;
  completedLessonCount?: number;
  isEnrolled?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ActivityOutlineItem {
  id: string;
  title: string;
  activityType: 'WARMUP' | 'CONCEPT' | 'PRACTICE' | 'SUMMARY';
  estimatedMinutes: number;
  description: string;
}

export interface LessonDTO {
  id: string;
  unitId: string;
  sectionId: string | null;
  slug: string;
  title: string;
  summary: string;
  lessonType: string;
  estimatedMinutes: number;
  learningObjectives: string[];
  activityOutline: ActivityOutlineItem[];
  isOptional: boolean;
  isReview: boolean;
  sortOrder: number;
  publicationStatus: PublicationStatus;
  isPublished: boolean;
  progressStatus?: LearningStatus;
  learningStatus?: LearningStatus;
  completionPercent?: number;
  isLocked?: boolean;
  unlockReason?: string | null;
  prerequisiteLessonIds?: string[];
  missingPrerequisites?: Array<{ lessonId: string; title: string; requiredStatus: RequiredProgressStatus }>;
  createdAt: string;
  updatedAt: string;
}

export interface SectionWithLessonsDTO {
  id: string;
  unitId: string;
  title: string;
  description: string;
  sortOrder: number;
  publicationStatus: PublicationStatus;
  isPublished: boolean;
  lessons: LessonDTO[];
  createdAt: string;
  updatedAt: string;
}

export interface UnitWithLessonsDTO {
  id: string;
  courseId: string;
  title: string;
  description: string;
  learningObjectives: string[];
  estimatedMinutes: number;
  sortOrder: number;
  publicationStatus: PublicationStatus;
  isPublished: boolean;
  sections: SectionWithLessonsDTO[];
  lessons: LessonDTO[];
  createdAt: string;
  updatedAt: string;
}

export interface LearningPathDTO {
  id: string;
  courseId: string;
  title: string;
  slug: string;
  description: string;
  isDefault: boolean;
  publicationStatus: PublicationStatus;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface LearningPathNodeDTO {
  id: string;
  learningPathId: string;
  lessonId: string | null;
  unitId: string | null;
  sectionId: string | null;
  nodeType: LearningPathNodeType;
  title: string;
  description: string;
  lane: LearningPathLane;
  tierIndex: number;
  sortOrder: number;
  isRequired: boolean;
  publicationStatus: PublicationStatus;
  estimatedMinutes: number;
  learningObjectives: string[];
  activityOutline: ActivityOutlineItem[];
  learningStatus: LearningStatus;
  isLocked: boolean;
  unlockReason: string | null;
  prerequisiteNodeIds: string[];
  missingPrerequisites: Array<{
    nodeId: string;
    lessonId: string | null;
    title: string;
    requiredStatus: RequiredProgressStatus;
  }>;
  createdAt: string;
  updatedAt: string;
}

export interface LearningPathEdgeDTO {
  id: string;
  learningPathId: string;
  sourceNodeId: string;
  targetNodeId: string;
  edgeType: LearningPathEdgeType;
  minRequiredStatus: RequiredProgressStatus;
  createdAt: string;
  updatedAt: string;
}

export interface LessonPrerequisiteDTO {
  id: string;
  lessonId: string;
  prerequisiteLessonId: string;
  prerequisiteTitle?: string;
  requiredStatus: RequiredProgressStatus;
  createdAt: string;
  updatedAt: string;
}

export interface LearningPathValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
  hasCycle: boolean;
  cycleNodeIds: string[];
  topologicalOrder: string[];
}

export interface LearningPathGraphDTO {
  learningPath: LearningPathDTO;
  nodes: LearningPathNodeDTO[];
  edges: LearningPathEdgeDTO[];
  prerequisites: LessonPrerequisiteDTO[];
  validation: LearningPathValidationResult;
  nextRecommendedNodeId: string | null;
  nextRecommendedLessonId: string | null;
  progressSummary: {
    totalNodes: number;
    availableNodes: number;
    inProgressNodes: number;
    completedNodes: number;
    masteredNodes: number;
    lockedNodes: number;
    reviewRequiredNodes: number;
    completionPercent: number;
  };
}

export interface ContentVersionDTO {
  id: string;
  entityType: 'SUBJECT' | 'COURSE' | 'UNIT' | 'SECTION' | 'LESSON' | 'LEARNING_PATH';
  entityId: string;
  versionNumber: number;
  publicationStatus: PublicationStatus;
  changeNote: string;
  changedByUserId: string | null;
  snapshot: Record<string, unknown>;
  createdAt: string;
}

export interface CourseDetailDTO {
  course: CourseDTO;
  subject: SubjectDTO;
  units: UnitWithLessonsDTO[];
  learningPath: LearningPathGraphDTO | null;
  enrollment: EnrollmentDTO | null;
  progressSummary: {
    totalLessons: number;
    completedLessons: number;
    masteredLessons: number;
    inProgressLessons: number;
    availableLessons: number;
    lockedLessons: number;
    reviewRequiredLessons: number;
    completionPercent: number;
  };
  continueLessonId: string | null;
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
  courseId: string | null;
  learningPathId: string | null;
  lessonId: string;
  status: LearningStatus;
  completionPercent: number;
  startedAt: string | null;
  lastAccessedAt: string;
  completedAt: string | null;
  masteredAt: string | null;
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
  totalSections: number;
  totalLessons: number;
  totalLearningPaths: number;
  totalEnrollments: number;
  totalCompletedLessons: number;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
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
