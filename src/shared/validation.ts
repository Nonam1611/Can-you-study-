import { z } from 'zod';
import type { ScienceBlock } from './types.ts';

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
  entityType: z.enum([
    'SUBJECT',
    'COURSE',
    'UNIT',
    'SECTION',
    'LESSON',
    'LEARNING_PATH',
    'QUESTION',
    'LESSON_ACTIVITY',
  ]),
  entityId: z.string().uuid(),
  targetStatus: z.enum(PUBLICATION_STATUSES),
  changeNote: z.string().trim().max(300).optional().default(''),
});

// ============================================================================
// P3: INTERACTIVE LESSON ENGINE & QUESTION BANK SCHEMAS
// ============================================================================

export const P3_QUESTION_TYPES = [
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
] as const;

export const P3_QUESTION_DIFFICULTIES = [
  'BASIC',
  'APPLICATION',
  'ADVANCED_APPLICATION',
  'OLYMPIAD',
  'SPECIALIZED',
] as const;

export const P3_ACTIVITY_TYPES = [
  'WARMUP',
  'CONCEPT',
  'PRACTICE',
  'CHECKPOINT',
  'SUMMARY',
] as const;

export const P3_FEEDBACK_MODES = ['IMMEDIATE', 'POST_SUBMIT'] as const;

export const scienceDiagramSpecSchema = z.object({
  kind: z.enum([
    'COORDINATE_GRAPH',
    'CHEMISTRY_APPARATUS',
    'MOLECULAR_MODEL',
    'PHYSICS_VECTOR',
    'BIOLOGY_CELL',
    'BIOLOGY_PROCESS',
  ]),
  title: z.string().trim().min(1).max(160),
  caption: z.string().trim().max(300).optional(),
  xLabel: z.string().trim().max(60).optional(),
  yLabel: z.string().trim().max(60).optional(),
  xRange: z.tuple([z.number(), z.number()]).optional(),
  yRange: z.tuple([z.number(), z.number()]).optional(),
  series: z
    .array(
      z.object({
        id: z.string().trim().min(1).max(64),
        label: z.string().trim().min(1).max(80),
        color: z.string().trim().min(3).max(32),
        dashed: z.boolean().optional(),
        points: z.array(z.object({ x: z.number(), y: z.number() })).max(200),
      }),
    )
    .max(10)
    .optional(),
  hotspots: z
    .array(
      z.object({
        id: z.string().trim().min(1).max(64),
        label: z.string().trim().min(1).max(120),
        x: z.number().min(0).max(100),
        y: z.number().min(0).max(100),
        radius: z.number().min(1).max(30).optional(),
        hint: z.string().trim().max(160).optional(),
      }),
    )
    .max(24)
    .optional(),
  elements: z
    .array(
      z.object({
        shape: z.enum(['circle', 'rect', 'line', 'arrow', 'polygon', 'text']),
        x1: z.number().optional(),
        y1: z.number().optional(),
        x2: z.number().optional(),
        y2: z.number().optional(),
        r: z.number().optional(),
        w: z.number().optional(),
        h: z.number().optional(),
        points: z.string().max(400).optional(),
        label: z.string().max(120).optional(),
        color: z.string().max(32).optional(),
        fill: z.string().max(32).optional(),
        dashed: z.boolean().optional(),
      }),
    )
    .max(80)
    .optional(),
});

export const scienceBlockSchema: z.ZodType<ScienceBlock> = z.discriminatedUnion('type', [
  z.object({ type: z.literal('text'), text: z.string().max(4000) }),
  z.object({ type: z.literal('math'), latex: z.string().min(1).max(1000), display: z.boolean().optional() }),
  z.object({ type: z.literal('chemistry'), expression: z.string().min(1).max(1000), display: z.boolean().optional() }),
  z.object({
    type: z.literal('quantity'),
    symbol: z.string().max(32).optional(),
    value: z.string().min(1).max(80),
    unit: z.string().min(1).max(32),
  }),
  z.object({ type: z.literal('diagram'), diagram: scienceDiagramSpecSchema }),
]);

const optionItemSchema = z.object({
  id: z.string().trim().min(1).max(64),
  key: z.string().trim().min(1).max(12),
  text: z.string().trim().max(1000),
  blocks: z.array(scienceBlockSchema).max(12).default([]),
});

const labeledItemSchema = z.object({
  id: z.string().trim().min(1).max(64),
  text: z.string().trim().min(1).max(500),
  blocks: z.array(scienceBlockSchema).max(6).optional(),
});

export const questionContentSchema = z.object({
  promptBlocks: z.array(scienceBlockSchema).min(1, 'Câu hỏi cần tối thiểu 1 khối nội dung').max(20),
  options: z.array(optionItemSchema).max(12).optional(),
  blanksCount: z.number().int().min(1).max(12).optional(),
  blankPlaceholders: z.array(z.string().max(120)).max(12).optional(),
  leftItems: z.array(labeledItemSchema).max(12).optional(),
  rightItems: z.array(labeledItemSchema).max(12).optional(),
  orderItems: z.array(labeledItemSchema).max(12).optional(),
  dragItems: z.array(labeledItemSchema).max(16).optional(),
  dropZones: z
    .array(
      z.object({
        id: z.string().trim().min(1).max(64),
        title: z.string().trim().min(1).max(160),
        description: z.string().trim().max(300).optional(),
      }),
    )
    .max(8)
    .optional(),
  unitOptions: z.array(z.string().trim().min(1).max(32)).max(12).optional(),
  expectedUnitHint: z.string().trim().max(40).optional(),
  equationMode: z.enum(['MATH', 'CHEM']).optional(),
  equationPrefix: z.string().trim().max(160).optional(),
  equationSuffix: z.string().trim().max(160).optional(),
  diagram: scienceDiagramSpecSchema.optional(),
  graphAnswerMode: z.enum(['CHOICE', 'NUMERICAL', 'COORDINATE']).optional(),
  labelChoices: z.array(z.object({ id: z.string().min(1).max(64), text: z.string().min(1).max(160) })).max(20).optional(),
  maxLength: z.number().int().min(20).max(4000).optional(),
  placeholder: z.string().max(240).optional(),
});

export const questionAnswerKeySchema = z.object({
  correctOptionId: z.string().max(64).optional(),
  correctOptionIds: z.array(z.string().max(64)).max(12).optional(),
  blankAcceptedAnswers: z
    .array(
      z.object({
        blankIndex: z.number().int().min(0).max(12),
        accepted: z.array(z.string().min(1).max(200)).min(1).max(20),
        caseSensitive: z.boolean().optional(),
      }),
    )
    .max(12)
    .optional(),
  correctPairs: z.record(z.string(), z.string()).optional(),
  correctOrder: z.array(z.string().min(1).max(64)).max(12).optional(),
  correctPlacements: z.record(z.string(), z.string()).optional(),
  numerical: z
    .object({
      targetValue: z.number().finite(),
      acceptedUnit: z.string().max(32).optional(),
      unitRequired: z.boolean().optional(),
      toleranceAbs: z.number().min(0).max(1e9).optional(),
      toleranceRel: z.number().min(0).max(1).optional(),
      significantFigures: z.number().int().min(1).max(12).nullable().optional(),
    })
    .optional(),
  equation: z
    .object({
      mode: z.enum(['MATH', 'CHEM']),
      acceptedExpressions: z.array(z.string().min(1).max(400)).min(1).max(20),
      variables: z.array(z.string().min(1).max(16)).max(12).optional(),
      requireReducedStoichiometry: z.boolean().optional(),
    })
    .optional(),
  correctRegionIds: z.array(z.string().min(1).max(64)).max(12).optional(),
  graphNumerical: z
    .object({
      targetValue: z.number().finite(),
      toleranceAbs: z.number().min(0).max(1e9).optional(),
      acceptedUnit: z.string().max(32).optional(),
    })
    .optional(),
  graphCoordinate: z
    .object({
      x: z.number().finite(),
      y: z.number().finite(),
      tolerance: z.number().min(0).max(1e6),
    })
    .optional(),
  correctLabels: z.record(z.string(), z.string()).optional(),
  shortAnswer: z
    .object({
      acceptedAnswers: z.array(z.string().min(1).max(500)).max(20),
      requiredKeywords: z.array(z.string().min(1).max(120)).max(20).optional(),
      caseSensitive: z.boolean().optional(),
      manualReviewWhenNoMatch: z.boolean().optional(),
    })
    .optional(),
});

export const gradingRuleSchema = z.object({
  maxScore: z.number().min(1).max(1000).default(10),
  weight: z.number().min(0.1).max(20).default(1),
  partialCreditEnabled: z.boolean().default(false),
  toleranceAbs: z.number().min(0).max(1e6).default(0.01),
  toleranceRel: z.number().min(0).max(1).default(0.02),
  significantFigures: z.number().int().min(1).max(12).nullable().default(null),
  unitRequired: z.boolean().default(false),
  acceptedUnit: z.string().max(32).nullable().default(null),
  caseSensitive: z.boolean().default(false),
  trimWhitespace: z.boolean().default(true),
  rubricCriteria: z
    .array(
      z.object({
        id: z.string().min(1).max(64),
        label: z.string().min(1).max(200),
        points: z.number().min(0).max(100),
      }),
    )
    .max(10)
    .default([]),
});

export const questionExplanationSchema = z.object({
  correctFeedback: z.string().trim().min(1).max(600),
  incorrectFeedback: z.string().trim().min(1).max(600),
  detailedSteps: z.array(scienceBlockSchema).max(20).default([]),
  scientificReference: z.string().trim().max(300).default(''),
  relatedConcepts: z.array(z.string().trim().min(1).max(120)).max(12).default([]),
  reviewRecommendation: z.string().trim().max(400).default(''),
});

export const adminQuestionCreateSchema = z.object({
  subjectId: z.string().uuid(),
  topic: z.string().trim().min(2).max(160),
  difficulty: z.enum(P3_QUESTION_DIFFICULTIES).default('BASIC'),
  questionType: z.enum(P3_QUESTION_TYPES),
  publicationStatus: z.enum(PUBLICATION_STATUSES).default('DRAFT'),
  tags: z.array(z.string().trim().min(1).max(40)).max(12).default([]),
  content: questionContentSchema,
  answerKey: questionAnswerKeySchema,
  gradingRule: gradingRuleSchema,
  explanation: questionExplanationSchema,
  changeNote: z.string().trim().max(300).optional().default('Khởi tạo câu hỏi'),
});

export const adminQuestionUpdateSchema = adminQuestionCreateSchema.partial();

export const adminLessonActivityCreateSchema = z.object({
  lessonId: z.string().uuid(),
  title: z.string().trim().min(2).max(180),
  activityType: z.enum(P3_ACTIVITY_TYPES).default('PRACTICE'),
  feedbackMode: z.enum(P3_FEEDBACK_MODES).default('IMMEDIATE'),
  instructions: z.array(scienceBlockSchema).max(10).default([]),
  sortOrder: z.number().int().min(1).max(100).default(1),
  estimatedMinutes: z.number().int().min(1).max(180).default(10),
  publicationStatus: z.enum(PUBLICATION_STATUSES).default('DRAFT'),
});

export const adminActivityAttachQuestionSchema = z.object({
  questionId: z.string().uuid(),
  sortOrder: z.number().int().min(1).max(200).optional(),
  weightOverride: z.number().min(0.1).max(20).nullable().optional(),
  isRequired: z.boolean().default(true),
});

export const studentAnswerPayloadSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('MULTIPLE_CHOICE'), selectedOptionId: z.string().max(64) }),
  z.object({ type: z.literal('MULTIPLE_SELECT'), selectedOptionIds: z.array(z.string().max(64)).max(20) }),
  z.object({ type: z.literal('FILL_IN_THE_BLANK'), blanks: z.array(z.string().max(300)).max(16) }),
  z.object({ type: z.literal('MATCHING_PAIRS'), pairs: z.record(z.string(), z.string()) }),
  z.object({ type: z.literal('ORDERING'), orderedIds: z.array(z.string().max(64)).max(16) }),
  z.object({ type: z.literal('DRAG_AND_DROP'), placements: z.record(z.string(), z.string()) }),
  z.object({
    type: z.literal('NUMERICAL_CALCULATION'),
    rawValue: z.string().max(120),
    unit: z.string().max(32).optional(),
  }),
  z.object({ type: z.literal('EQUATION_COMPLETION'), expression: z.string().max(400) }),
  z.object({ type: z.literal('IMAGE_BASED'), selectedRegionIds: z.array(z.string().max(64)).max(16) }),
  z.object({
    type: z.literal('GRAPH_INTERPRETATION'),
    selectedOptionId: z.string().max(64).optional(),
    rawValue: z.string().max(120).optional(),
    coordinate: z.object({ x: z.number().finite(), y: z.number().finite() }).optional(),
  }),
  z.object({ type: z.literal('SCIENTIFIC_LABELING'), labels: z.record(z.string(), z.string()) }),
  z.object({ type: z.literal('SHORT_WRITTEN_ANSWER'), text: z.string().max(4000) }),
]);

export const sessionSaveAnswerSchema = z.object({
  activityQuestionId: z.string().uuid(),
  answer: studentAnswerPayloadSchema.nullable(),
  currentQuestionIndex: z.number().int().min(0).max(500).optional(),
});

export const sessionCheckQuestionSchema = z.object({
  activityQuestionId: z.string().uuid(),
  answer: studentAnswerPayloadSchema,
  idempotencyKey: z.string().trim().min(4).max(128).optional(),
});

export const sessionSubmitSchema = z.object({
  idempotencyKey: z.string().trim().min(4).max(128).optional(),
  completionSeconds: z.number().int().min(0).max(86400).optional(),
});

export const manualReviewGradeSchema = z.object({
  awardedScore: z.number().min(0).max(1000),
  teacherComment: z.string().trim().max(1000).default(''),
});

export function validateQuestionConfigCompleteness(input: {
  questionType: (typeof P3_QUESTION_TYPES)[number];
  content: z.infer<typeof questionContentSchema>;
  answerKey: z.infer<typeof questionAnswerKeySchema>;
}): string[] {
  const errors: string[] = [];
  const { questionType, content, answerKey } = input;

  switch (questionType) {
    case 'MULTIPLE_CHOICE':
      if (!content.options || content.options.length < 2) {
        errors.push('Trắc nghiệm cần tối thiểu 2 lựa chọn.');
      }
      if (
        !answerKey.correctOptionId ||
        !(content.options ?? []).some((o) => o.id === answerKey.correctOptionId)
      ) {
        errors.push('Đáp án đúng phải trùng với một lựa chọn hợp lệ.');
      }
      break;
    case 'MULTIPLE_SELECT':
      if (!content.options || content.options.length < 2) {
        errors.push('Chọn nhiều đáp án cần tối thiểu 2 lựa chọn.');
      }
      if (!answerKey.correctOptionIds || answerKey.correctOptionIds.length === 0) {
        errors.push('Cần chọn ít nhất 1 đáp án đúng.');
      }
      break;
    case 'FILL_IN_THE_BLANK':
      if (!answerKey.blankAcceptedAnswers || answerKey.blankAcceptedAnswers.length === 0) {
        errors.push('Điền vào chỗ trống cần ít nhất 1 cấu hình đáp án.');
      }
      break;
    case 'MATCHING_PAIRS':
      if (!content.leftItems?.length || !content.rightItems?.length) {
        errors.push('Ghép cặp cần danh sách cột trái và cột phải.');
      }
      if (!answerKey.correctPairs || Object.keys(answerKey.correctPairs).length === 0) {
        errors.push('Cần định nghĩa các cặp ghép đúng.');
      }
      break;
    case 'ORDERING':
      if (!content.orderItems || content.orderItems.length < 2) {
        errors.push('Sắp xếp thứ tự cần ít nhất 2 bước.');
      }
      if (!answerKey.correctOrder || answerKey.correctOrder.length !== (content.orderItems?.length ?? 0)) {
        errors.push('Thứ tự chuẩn phải bao gồm đầy đủ các phần tử.');
      }
      break;
    case 'DRAG_AND_DROP':
      if (!content.dragItems?.length || !content.dropZones?.length) {
        errors.push('Kéo thả cần thẻ kéo và vùng phân loại.');
      }
      if (!answerKey.correctPlacements || Object.keys(answerKey.correctPlacements).length === 0) {
        errors.push('Cần cấu hình đáp án đặt thẻ.');
      }
      break;
    case 'NUMERICAL_CALCULATION':
      if (!answerKey.numerical || !Number.isFinite(answerKey.numerical.targetValue)) {
        errors.push('Câu hỏi tính toán cần giá trị đáp số chuẩn.');
      }
      break;
    case 'EQUATION_COMPLETION':
      if (!answerKey.equation || answerKey.equation.acceptedExpressions.length === 0) {
        errors.push('Câu hỏi phương trình cần ít nhất 1 biểu thức/phương trình chuẩn.');
      }
      break;
    case 'IMAGE_BASED':
      if (!content.diagram || !content.diagram.hotspots?.length) {
        errors.push('Câu hỏi trên hình cần sơ đồ và các vùng chọn.');
      }
      if (!answerKey.correctRegionIds || answerKey.correctRegionIds.length === 0) {
        errors.push('Cần chỉ định vùng đúng trên hình.');
      }
      break;
    case 'GRAPH_INTERPRETATION':
      if (!content.diagram) {
        errors.push('Câu hỏi đồ thị cần dữ liệu sơ đồ tọa độ.');
      }
      break;
    case 'SCIENTIFIC_LABELING':
      if (!content.diagram?.hotspots?.length || !content.labelChoices?.length) {
        errors.push('Gắn nhãn cần các vị trí hotspot và danh sách nhãn.');
      }
      if (!answerKey.correctLabels || Object.keys(answerKey.correctLabels).length === 0) {
        errors.push('Cần đáp án gắn nhãn chuẩn.');
      }
      break;
    case 'SHORT_WRITTEN_ANSWER':
      if (!answerKey.shortAnswer) {
        errors.push('Câu hỏi trả lời ngắn cần cấu hình đáp án hoặc chế độ chấm tay.');
      }
      break;
  }

  return errors;
}

// ============================================================================
// P4: GAMIFICATION ENGINE VALIDATION SCHEMAS
// ============================================================================

export const P4_ACHIEVEMENT_CATEGORIES = [
  'LEARNING',
  'MASTERY',
  'STREAK',
  'EXPLORER',
  'MILESTONE',
] as const;

export const P4_ACHIEVEMENT_CRITERIA_TYPES = [
  'LESSONS_COMPLETED',
  'LESSONS_MASTERED',
  'STREAK_DAYS',
  'TOTAL_XP',
  'COURSES_COMPLETED',
  'SUBJECT_LESSONS_COMPLETED',
  'PERFECT_ACCURACY',
  'LEVEL_REACHED',
  'REWARDS_REDEEMED',
] as const;

export const P4_REWARD_ITEM_TYPES = [
  'STREAK_FREEZE',
  'HEART_REFILL',
  'AVATAR_FRAME',
  'PROFILE_BADGE',
  'LESSON_THEME',
] as const;

export const gamificationTimezoneSchema = z.object({
  timezone: z
    .string()
    .trim()
    .min(2)
    .max(64)
    .refine((tz) => {
      try {
        Intl.DateTimeFormat(undefined, { timeZone: tz });
        return true;
      } catch {
        return false;
      }
    }, 'Múi giờ IANA không hợp lệ'),
  leaderboardOptIn: z.boolean().optional(),
});

export const rewardRedeemSchema = z.object({
  idempotencyKey: z.string().trim().min(4).max(128).optional(),
  autoEquip: z.boolean().optional().default(true),
});

export const equipCosmeticSchema = z.object({
  itemType: z.enum(['AVATAR_FRAME', 'PROFILE_BADGE', 'LESSON_THEME']),
  itemId: z.string().uuid().nullable(),
});

export const adminGamificationPolicyUpdateSchema = z.object({
  baseLessonXp: z.number().int().min(1).max(1000).optional(),
  firstCompletionBonusXp: z.number().int().min(0).max(1000).optional(),
  masteryBonusXp: z.number().int().min(0).max(1000).optional(),
  reviewLessonXp: z.number().int().min(0).max(1000).optional(),
  unitCompletionXp: z.number().int().min(0).max(5000).optional(),
  courseCompletionXp: z.number().int().min(0).max(10000).optional(),
  checkpointBonusXp: z.number().int().min(0).max(2000).optional(),
  difficultyMultipliers: z
    .object({
      HIGH_SCHOOL: z.number().min(0.5).max(5),
      ADVANCED: z.number().min(0.5).max(5),
      SPECIALIZED: z.number().min(0.5).max(5),
    })
    .optional(),
  accuracyBonusThreshold: z.number().min(50).max(100).optional(),
  practiceModeXpMultiplier: z.number().min(0.1).max(1).optional(),
  baseLessonCoins: z.number().int().min(0).max(1000).optional(),
  masteryBonusCoins: z.number().int().min(0).max(1000).optional(),
  unitCompletionCoins: z.number().int().min(0).max(5000).optional(),
  courseCompletionCoins: z.number().int().min(0).max(10000).optional(),
  streakMilestoneCoins: z.number().int().min(0).max(1000).optional(),
  maxHearts: z.number().int().min(1).max(20).optional(),
  heartRegenMinutes: z.number().int().min(1).max(1440).optional(),
  heartsEnabled: z.boolean().optional(),
  exemptCourseIds: z.array(z.string().uuid()).max(200).optional(),
  exemptLessonIds: z.array(z.string().uuid()).max(500).optional(),
  streakGraceHours: z.number().int().min(0).max(24).optional(),
  streakDailyMinXp: z.number().int().min(1).max(500).optional(),
  streakFreezeMaxInventory: z.number().int().min(1).max(30).optional(),
});

export const adminLevelConfigsUpdateSchema = z.object({
  levels: z
    .array(
      z.object({
        level: z.number().int().min(1).max(200),
        minXp: z.number().int().min(0).max(10_000_000),
        title: z.string().trim().min(2).max(80),
        badgeKey: z.string().trim().min(2).max(40),
        coinBonus: z.number().int().min(0).max(5000).default(0),
      }),
    )
    .min(2)
    .max(100)
    .superRefine((levels, ctx) => {
      const sorted = [...levels].sort((a, b) => a.level - b.level);
      if (sorted[0].level !== 1 || sorted[0].minXp !== 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Cấp 1 phải bắt đầu tại 0 XP.',
        });
      }
      for (let i = 1; i < sorted.length; i += 1) {
        if (sorted[i].level !== sorted[i - 1].level + 1) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: 'Số cấp độ phải liên tiếp từ 1 trở lên.',
          });
        }
        if (sorted[i].minXp <= sorted[i - 1].minXp) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: `Mốc XP của Cấp ${sorted[i].level} phải lớn hơn Cấp ${sorted[i - 1].level}.`,
          });
        }
      }
    }),
});

export const adminAchievementCreateSchema = z.object({
  slug: z.string().trim().min(2).max(80).regex(slugRegex, 'Slug không hợp lệ'),
  title: z.string().trim().min(2).max(120),
  description: z.string().trim().min(4).max(300),
  category: z.enum(P4_ACHIEVEMENT_CATEGORIES),
  iconKey: z.string().trim().min(2).max(40).default('award'),
  criteriaType: z.enum(P4_ACHIEVEMENT_CRITERIA_TYPES),
  criteriaTarget: z.number().int().min(1).max(1_000_000),
  criteriaMeta: z.record(z.string(), z.unknown()).optional().default({}),
  rewardXp: z.number().int().min(0).max(5000).default(25),
  rewardCoins: z.number().int().min(0).max(5000).default(15),
  isHidden: z.boolean().default(false),
  isActive: z.boolean().default(true),
  sortOrder: z.number().int().min(0).max(1000).default(10),
});

export const adminAchievementUpdateSchema = adminAchievementCreateSchema.partial();

export const adminRewardItemCreateSchema = z.object({
  slug: z.string().trim().min(2).max(80).regex(slugRegex, 'Slug không hợp lệ'),
  title: z.string().trim().min(2).max(120),
  description: z.string().trim().min(4).max(300),
  itemType: z.enum(P4_REWARD_ITEM_TYPES),
  costCoins: z.number().int().min(0).max(100_000),
  iconKey: z.string().trim().min(2).max(40).default('sparkles'),
  visualConfig: z
    .object({
      ringClass: z.string().max(120).optional(),
      accentHex: z.string().max(24).optional(),
      surfaceClass: z.string().max(160).optional(),
      badgeText: z.string().max(40).optional(),
      patternLabel: z.string().max(60).optional(),
    })
    .optional()
    .default({}),
  maxPerUser: z.number().int().min(1).max(100).nullable().optional().default(null),
  cooldownHours: z.number().int().min(0).max(720).default(0),
  isActive: z.boolean().default(true),
  sortOrder: z.number().int().min(0).max(1000).default(10),
});

export const adminRewardItemUpdateSchema = adminRewardItemCreateSchema.partial();

// ============================================================================
// MCP ACCESS TOKEN VALIDATION SCHEMAS
// ============================================================================

export const MCP_TOKEN_SCOPES = ['read', 'author'] as const;

export const mcpTokenCreateSchema = z.object({
  name: z.string().trim().min(2, 'Tên kết nối cần tối thiểu 2 ký tự.').max(80),
  scopes: z.array(z.enum(MCP_TOKEN_SCOPES)).min(1).max(2).default(['read']),
  expiresInDays: z.number().int().min(1).max(365).nullable().optional().default(90),
});

