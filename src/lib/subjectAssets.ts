import type {
  CourseDifficulty,
  LearningPathNodeType,
  LearningStatus,
  ProgressStatus,
  PublicationStatus,
  SubjectDTO,
  UserRole,
} from '../shared/types.ts';

export const HERO_LAB_IMAGE = '/src/assets/images/hero_eduquest_lab_1797173368416.jpg';

export interface SubjectVisualMeta {
  imageUrl: string;
  accentHex: string;
  surfaceTint: string;
  textAccent: string;
  borderAccent: string;
  shortTag: string;
}

export const SUBJECT_VISUALS: Record<string, SubjectVisualMeta> = {
  'hoa-hoc': {
    imageUrl: '/src/assets/images/subject_chemistry_1797173368805.jpg',
    accentHex: '#0891B2',
    surfaceTint: 'bg-cyan-50 dark:bg-cyan-950/40',
    textAccent: 'text-cyan-700 dark:text-cyan-300',
    borderAccent: 'border-cyan-200 dark:border-cyan-800/60',
    shortTag: 'Hóa học',
  },
  'toan-hoc': {
    imageUrl: '/src/assets/images/subject_math_1797173368454.jpg',
    accentHex: '#4F46E5',
    surfaceTint: 'bg-indigo-50 dark:bg-indigo-950/40',
    textAccent: 'text-indigo-700 dark:text-indigo-300',
    borderAccent: 'border-indigo-200 dark:border-indigo-800/60',
    shortTag: 'Toán học',
  },
  'vat-li': {
    imageUrl: '/src/assets/images/subject_physics_1797173369139.jpg',
    accentHex: '#D97706',
    surfaceTint: 'bg-amber-50 dark:bg-amber-950/40',
    textAccent: 'text-amber-700 dark:text-amber-300',
    borderAccent: 'border-amber-200 dark:border-amber-800/60',
    shortTag: 'Vật lí',
  },
  'sinh-hoc': {
    imageUrl: '/src/assets/images/subject_biology_1797173368502.jpg',
    accentHex: '#059669',
    surfaceTint: 'bg-emerald-50 dark:bg-emerald-950/40',
    textAccent: 'text-emerald-700 dark:text-emerald-300',
    borderAccent: 'border-emerald-200 dark:border-emerald-800/60',
    shortTag: 'Sinh học',
  },
};

export function getSubjectVisual(slug?: string): SubjectVisualMeta {
  if (slug && SUBJECT_VISUALS[slug]) {
    return SUBJECT_VISUALS[slug];
  }
  return {
    imageUrl: HERO_LAB_IMAGE,
    accentHex: '#0284C7',
    surfaceTint: 'bg-sky-50 dark:bg-sky-950/40',
    textAccent: 'text-sky-700 dark:text-sky-300',
    borderAccent: 'border-sky-200 dark:border-sky-800/60',
    shortTag: 'Khoa học',
  };
}

export function resolveSubjectVisual(subject?: SubjectDTO | null): SubjectVisualMeta {
  if (!subject) return getSubjectVisual();
  const fallback = getSubjectVisual(subject.slug);
  return {
    imageUrl: subject.coverImageUrl || fallback.imageUrl,
    accentHex: subject.themeConfig?.accentHex || subject.accentColor || fallback.accentHex,
    surfaceTint: subject.themeConfig?.surfaceTint || fallback.surfaceTint,
    textAccent: subject.themeConfig?.textAccent || fallback.textAccent,
    borderAccent: subject.themeConfig?.borderAccent || fallback.borderAccent,
    shortTag: subject.name || fallback.shortTag,
  };
}

export const DIFFICULTY_LABELS: Record<CourseDifficulty, string> = {
  HIGH_SCHOOL: 'THPT Cơ bản',
  ADVANCED: 'Nâng cao',
  SPECIALIZED: 'Chuyên sâu',
};

export const ROLE_LABELS: Record<UserRole, string> = {
  STUDENT: 'Học sinh',
  TEACHER: 'Giáo viên',
  ADMIN: 'Quản trị viên',
};

export const LEARNING_STATUS_LABELS: Record<LearningStatus, string> = {
  LOCKED: 'Đang khóa',
  AVAILABLE: 'Sẵn sàng học',
  IN_PROGRESS: 'Đang học',
  COMPLETED: 'Đã hoàn thành',
  MASTERED: 'Đã thành thạo',
  REVIEW_REQUIRED: 'Cần ôn tập',
};

export const PROGRESS_STATUS_LABELS: Record<ProgressStatus, string> = {
  ...LEARNING_STATUS_LABELS,
  NOT_STARTED: 'Chưa học',
};

export const PUBLICATION_STATUS_LABELS: Record<PublicationStatus, string> = {
  DRAFT: 'Bản nháp',
  REVIEW: 'Chờ duyệt',
  PUBLISHED: 'Đã xuất bản',
  ARCHIVED: 'Đã lưu trữ',
};

export const NODE_TYPE_LABELS: Record<LearningPathNodeType, string> = {
  CORE_LESSON: 'Bài học cốt lõi',
  OPTIONAL_LESSON: 'Bài học tự chọn',
  REVIEW_LESSON: 'Bài ôn tập',
  CHECKPOINT: 'Mốc kiểm tra',
  CHAPTER_ASSESSMENT: 'Đánh giá cuối chương',
  ADVANCED_BRANCH: 'Nhánh nâng cao',
};

export function formatMinutesLabel(minutes: number): string {
  if (minutes < 60) return `${minutes} phút`;
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return mins === 0 ? `${hours} giờ` : `${hours}g ${mins}p`;
}
