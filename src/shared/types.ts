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
  interactiveActivityCount?: number;
  interactiveQuestionCount?: number;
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

// ============================================================================
// P3: INTERACTIVE LESSON ENGINE TYPES
// ============================================================================

export type QuestionType =
  | 'MULTIPLE_CHOICE'
  | 'MULTIPLE_SELECT'
  | 'FILL_IN_THE_BLANK'
  | 'MATCHING_PAIRS'
  | 'ORDERING'
  | 'DRAG_AND_DROP'
  | 'NUMERICAL_CALCULATION'
  | 'EQUATION_COMPLETION'
  | 'IMAGE_BASED'
  | 'GRAPH_INTERPRETATION'
  | 'SCIENTIFIC_LABELING'
  | 'SHORT_WRITTEN_ANSWER';

export type QuestionDifficulty =
  | 'BASIC'
  | 'APPLICATION'
  | 'ADVANCED_APPLICATION'
  | 'OLYMPIAD'
  | 'SPECIALIZED';

export type LessonActivityType = 'WARMUP' | 'CONCEPT' | 'PRACTICE' | 'CHECKPOINT' | 'SUMMARY';
export type FeedbackMode = 'IMMEDIATE' | 'POST_SUBMIT';

export type SessionState =
  | 'CREATED'
  | 'IN_PROGRESS'
  | 'SUBMITTED'
  | 'GRADED'
  | 'COMPLETED'
  | 'ABANDONED';

export type ManualReviewStatus = 'NONE' | 'PENDING' | 'GRADED';

export interface ScienceCoordinateSeries {
  id: string;
  label: string;
  color: string;
  dashed?: boolean;
  points: Array<{ x: number; y: number }>;
}

export interface ScienceDiagramHotspot {
  id: string;
  label: string;
  x: number; // 0..100 SVG viewBox percentage
  y: number; // 0..100 SVG viewBox percentage
  radius?: number;
  hint?: string;
}

export interface ScienceDiagramSpec {
  kind:
    | 'COORDINATE_GRAPH'
    | 'CHEMISTRY_APPARATUS'
    | 'MOLECULAR_MODEL'
    | 'PHYSICS_VECTOR'
    | 'BIOLOGY_CELL'
    | 'BIOLOGY_PROCESS';
  title: string;
  caption?: string;
  xLabel?: string;
  yLabel?: string;
  xRange?: [number, number];
  yRange?: [number, number];
  series?: ScienceCoordinateSeries[];
  hotspots?: ScienceDiagramHotspot[];
  elements?: Array<{
    shape: 'circle' | 'rect' | 'line' | 'arrow' | 'polygon' | 'text';
    x1?: number;
    y1?: number;
    x2?: number;
    y2?: number;
    r?: number;
    w?: number;
    h?: number;
    points?: string;
    label?: string;
    color?: string;
    fill?: string;
    dashed?: boolean;
  }>;
}

export type ScienceBlock =
  | { type: 'text'; text: string }
  | { type: 'math'; latex: string; display?: boolean }
  | { type: 'chemistry'; expression: string; display?: boolean }
  | { type: 'quantity'; symbol?: string; value: string; unit: string }
  | { type: 'diagram'; diagram: ScienceDiagramSpec };

export interface QuestionOptionItem {
  id: string;
  key: string;
  blocks: ScienceBlock[];
  text: string;
}

export interface QuestionContentPayload {
  promptBlocks: ScienceBlock[];
  options?: QuestionOptionItem[];
  // FILL_IN_THE_BLANK
  blanksCount?: number;
  blankPlaceholders?: string[];
  // MATCHING_PAIRS
  leftItems?: Array<{ id: string; text: string; blocks?: ScienceBlock[] }>;
  rightItems?: Array<{ id: string; text: string; blocks?: ScienceBlock[] }>;
  // ORDERING
  orderItems?: Array<{ id: string; text: string; blocks?: ScienceBlock[] }>;
  // DRAG_AND_DROP
  dragItems?: Array<{ id: string; text: string; blocks?: ScienceBlock[] }>;
  dropZones?: Array<{ id: string; title: string; description?: string }>;
  // NUMERICAL_CALCULATION
  unitOptions?: string[];
  expectedUnitHint?: string;
  // EQUATION_COMPLETION
  equationMode?: 'MATH' | 'CHEM';
  equationPrefix?: string;
  equationSuffix?: string;
  // IMAGE_BASED / GRAPH_INTERPRETATION / SCIENTIFIC_LABELING
  diagram?: ScienceDiagramSpec;
  graphAnswerMode?: 'CHOICE' | 'NUMERICAL' | 'COORDINATE';
  labelChoices?: Array<{ id: string; text: string }>;
  // SHORT_WRITTEN_ANSWER
  maxLength?: number;
  placeholder?: string;
}

export interface QuestionAnswerKey {
  correctOptionId?: string;
  correctOptionIds?: string[];
  blankAcceptedAnswers?: Array<{
    blankIndex: number;
    accepted: string[];
    caseSensitive?: boolean;
  }>;
  correctPairs?: Record<string, string>; // leftId -> rightId
  correctOrder?: string[];
  correctPlacements?: Record<string, string>; // itemId -> zoneId
  numerical?: {
    targetValue: number;
    acceptedUnit?: string;
    unitRequired?: boolean;
    toleranceAbs?: number;
    toleranceRel?: number;
    significantFigures?: number | null;
  };
  equation?: {
    mode: 'MATH' | 'CHEM';
    acceptedExpressions: string[];
    variables?: string[];
    requireReducedStoichiometry?: boolean;
  };
  correctRegionIds?: string[];
  graphNumerical?: {
    targetValue: number;
    toleranceAbs?: number;
    acceptedUnit?: string;
  };
  graphCoordinate?: {
    x: number;
    y: number;
    tolerance: number;
  };
  correctLabels?: Record<string, string>; // hotspotId -> labelId
  shortAnswer?: {
    acceptedAnswers: string[];
    requiredKeywords?: string[];
    caseSensitive?: boolean;
    manualReviewWhenNoMatch?: boolean;
  };
}

export type StudentAnswerPayload =
  | { type: 'MULTIPLE_CHOICE'; selectedOptionId: string }
  | { type: 'MULTIPLE_SELECT'; selectedOptionIds: string[] }
  | { type: 'FILL_IN_THE_BLANK'; blanks: string[] }
  | { type: 'MATCHING_PAIRS'; pairs: Record<string, string> }
  | { type: 'ORDERING'; orderedIds: string[] }
  | { type: 'DRAG_AND_DROP'; placements: Record<string, string> }
  | { type: 'NUMERICAL_CALCULATION'; rawValue: string; unit?: string }
  | { type: 'EQUATION_COMPLETION'; expression: string }
  | { type: 'IMAGE_BASED'; selectedRegionIds: string[] }
  | {
      type: 'GRAPH_INTERPRETATION';
      selectedOptionId?: string;
      rawValue?: string;
      coordinate?: { x: number; y: number };
    }
  | { type: 'SCIENTIFIC_LABELING'; labels: Record<string, string> }
  | { type: 'SHORT_WRITTEN_ANSWER'; text: string };

export interface GradingRuleDTO {
  maxScore: number;
  weight: number;
  partialCreditEnabled: boolean;
  toleranceAbs: number;
  toleranceRel: number;
  significantFigures: number | null;
  unitRequired: boolean;
  acceptedUnit: string | null;
  caseSensitive: boolean;
  trimWhitespace: boolean;
  rubricCriteria: Array<{ id: string; label: string; points: number }>;
}

export interface QuestionExplanationDTO {
  correctFeedback: string;
  incorrectFeedback: string;
  detailedSteps: ScienceBlock[];
  scientificReference: string;
  relatedConcepts: string[];
  reviewRecommendation: string;
}

export interface QuestionDTO {
  id: string;
  subjectId: string;
  subjectName?: string;
  subjectSlug?: string;
  topic: string;
  difficulty: QuestionDifficulty;
  questionType: QuestionType;
  publicationStatus: PublicationStatus;
  currentVersion: number;
  currentVersionId: string;
  tags: string[];
  content: QuestionContentPayload;
  gradingRule: GradingRuleDTO;
  // Omitted in student-facing endpoints until authorized grading reveals explanation
  answerKey?: QuestionAnswerKey;
  explanation?: QuestionExplanationDTO;
  createdByUserId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface QuestionVersionDTO {
  id: string;
  questionId: string;
  versionNumber: number;
  publicationStatus: PublicationStatus;
  content: QuestionContentPayload;
  answerKey?: QuestionAnswerKey;
  gradingRule: GradingRuleDTO;
  explanation?: QuestionExplanationDTO;
  changeNote: string;
  changedByUserId: string | null;
  createdAt: string;
}

export interface LessonActivityDTO {
  id: string;
  lessonId: string;
  title: string;
  activityType: LessonActivityType;
  feedbackMode: FeedbackMode;
  instructions: ScienceBlock[];
  sortOrder: number;
  estimatedMinutes: number;
  publicationStatus: PublicationStatus;
  questions?: Array<{
    activityQuestionId: string;
    questionId: string;
    questionVersionId: string;
    sortOrder: number;
    weightOverride: number | null;
    isRequired: boolean;
    question: QuestionDTO;
  }>;
  createdAt: string;
  updatedAt: string;
}

export interface LessonSessionDTO {
  id: string;
  userId: string;
  lessonId: string;
  courseId: string;
  attemptNumber: number;
  feedbackMode: FeedbackMode;
  state: SessionState;
  isPracticeMode?: boolean;
  currentQuestionIndex: number;
  startedAt: string;
  lastSavedAt: string;
  submittedAt: string | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SessionAnswerDTO {
  id: string;
  sessionId: string;
  activityQuestionId: string;
  questionId: string;
  questionVersionId: string;
  answer: StudentAnswerPayload | null;
  isAnswered: boolean;
  answeredAt: string | null;
  updatedAt: string;
}

export interface GradingResultDTO {
  id: string;
  sessionId: string;
  sessionAnswerId: string;
  activityQuestionId: string;
  questionId: string;
  questionVersionId: string;
  isCorrect: boolean;
  partialRatio: number;
  awardedScore: number;
  maxScore: number;
  manualReviewStatus: ManualReviewStatus;
  diagnosticCode: string;
  diagnosticMessage: string;
  feedback: QuestionExplanationDTO & {
    verdictLabel: string;
    teacherComment?: string | null;
  };
  gradedAt: string;
}

export interface P4RewardHookPayload {
  lessonId: string;
  courseId: string;
  sessionId: string;
  accuracyRate: number;
  completionSeconds: number;
  achievedStatus: LearningStatus;
  isFirstCompletion: boolean;
  mastered: boolean;
}

export interface SessionResultDTO {
  id: string;
  sessionId: string;
  totalScore: number;
  maxScore: number;
  correctCount: number;
  partialCount: number;
  incorrectCount: number;
  unansweredCount: number;
  accuracyRate: number;
  completionSeconds: number;
  hasPendingManualReview: boolean;
  achievedLearningStatus: LearningStatus;
  p4RewardPayload: P4RewardHookPayload;
  gradedAt: string;
}

export interface InteractiveSessionQuestionItem {
  activityQuestionId: string;
  activityId: string;
  activityTitle: string;
  activityType: LessonActivityType;
  sortOrder: number;
  weight: number;
  isRequired: boolean;
  question: QuestionDTO;
  savedAnswer: StudentAnswerPayload | null;
  gradingResult: GradingResultDTO | null;
}

export interface InteractiveLessonPlayerDTO {
  session: LessonSessionDTO;
  lesson: LessonDTO;
  course: { id: string; slug: string; title: string };
  subject: SubjectDTO;
  activities: LessonActivityDTO[];
  items: InteractiveSessionQuestionItem[];
  result: SessionResultDTO | null;
  gamification?: {
    hearts: HeartStateDTO;
    practiceModeActive: boolean;
    heartsExempt: boolean;
    practiceXpMultiplier: number;
    equippedLessonTheme: EquippedCosmeticDTO | null;
    lastOutcome?: GamificationEventOutcomeDTO | null;
  };
}

// ============================================================================
// P4: GAMIFICATION ENGINE TYPES
// ============================================================================

export type AchievementCategory = 'LEARNING' | 'MASTERY' | 'STREAK' | 'EXPLORER' | 'MILESTONE';
export type AchievementCriteriaType =
  | 'LESSONS_COMPLETED'
  | 'LESSONS_MASTERED'
  | 'STREAK_DAYS'
  | 'TOTAL_XP'
  | 'COURSES_COMPLETED'
  | 'SUBJECT_LESSONS_COMPLETED'
  | 'PERFECT_ACCURACY'
  | 'LEVEL_REACHED'
  | 'REWARDS_REDEEMED';

export type RewardItemType =
  | 'STREAK_FREEZE'
  | 'HEART_REFILL'
  | 'AVATAR_FRAME'
  | 'PROFILE_BADGE'
  | 'LESSON_THEME';

export type CoinTransactionType = 'EARN' | 'SPEND' | 'REFUND' | 'ADMIN_ADJUSTMENT';
export type HeartTransactionType = 'CONSUME' | 'REGEN' | 'REFILL' | 'BONUS' | 'ADMIN_ADJUSTMENT';

export interface GamificationPolicyDTO {
  id: string;
  baseLessonXp: number;
  firstCompletionBonusXp: number;
  masteryBonusXp: number;
  reviewLessonXp: number;
  unitCompletionXp: number;
  courseCompletionXp: number;
  checkpointBonusXp: number;
  difficultyMultipliers: Record<CourseDifficulty, number>;
  accuracyBonusThreshold: number;
  practiceModeXpMultiplier: number;
  baseLessonCoins: number;
  masteryBonusCoins: number;
  unitCompletionCoins: number;
  courseCompletionCoins: number;
  streakMilestoneCoins: number;
  maxHearts: number;
  heartRegenMinutes: number;
  heartsEnabled: boolean;
  exemptCourseIds: string[];
  exemptLessonIds: string[];
  streakGraceHours: number;
  streakDailyMinXp: number;
  streakFreezeMaxInventory: number;
  updatedByUserId: string | null;
  updatedAt: string;
}

export interface LevelConfigDTO {
  level: number;
  minXp: number;
  title: string;
  badgeKey: string;
  coinBonus: number;
  createdAt: string;
  updatedAt: string;
}

export interface LevelProgressDTO {
  currentLevel: number;
  levelTitle: string;
  badgeKey: string;
  totalXp: number;
  currentLevelMinXp: number;
  nextLevel: number | null;
  nextLevelMinXp: number | null;
  xpIntoLevel: number;
  xpToNextLevel: number;
  progressPercent: number;
}

export interface HeartStateDTO {
  currentHearts: number;
  maxHearts: number;
  heartsEnabled: boolean;
  isPracticeMode: boolean;
  lastRegeneratedAt: string;
  nextRegenAt: string | null;
  secondsUntilNextHeart: number | null;
  regenIntervalMinutes: number;
}

export interface StreakActivityDTO {
  localDate: string;
  activityStatus: 'ACTIVE' | 'FROZEN';
  xpEarned: number;
  lessonsCompleted: number;
}

export interface StreakStateDTO {
  currentStreak: number;
  longestStreak: number;
  timezone: string;
  lastActiveLocalDate: string | null;
  lastQualifiedAt: string | null;
  graceExpiresAt: string | null;
  activeToday: boolean;
  inGraceWindow: boolean;
  streakFreezeCount: number;
  streakFreezeMaxInventory: number;
  recentActivities: StreakActivityDTO[];
}

export interface XPTransactionDTO {
  id: string;
  userId: string;
  sourceType: string;
  sourceId: string;
  amount: number;
  balanceAfter: number;
  description: string;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface CoinTransactionDTO {
  id: string;
  userId: string;
  txType: CoinTransactionType;
  sourceType: string;
  sourceId: string;
  amount: number;
  balanceAfter: number;
  description: string;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface HeartTransactionDTO {
  id: string;
  userId: string;
  txType: HeartTransactionType;
  delta: number;
  heartsAfter: number;
  reason: string;
  sourceId: string | null;
  createdAt: string;
}

export interface AchievementDTO {
  id: string;
  slug: string;
  title: string;
  description: string;
  category: AchievementCategory;
  iconKey: string;
  criteriaType: AchievementCriteriaType;
  criteriaTarget: number;
  criteriaMeta: Record<string, unknown>;
  rewardXp: number;
  rewardCoins: number;
  isHidden: boolean;
  isActive: boolean;
  sortOrder: number;
  unlocked: boolean;
  unlockedAt: string | null;
  currentProgress: number;
  progressPercent: number;
}

export interface CosmeticVisualConfig {
  ringClass?: string;
  accentHex?: string;
  surfaceClass?: string;
  badgeText?: string;
  patternLabel?: string;
}

export interface RewardItemDTO {
  id: string;
  slug: string;
  title: string;
  description: string;
  itemType: RewardItemType;
  costCoins: number;
  iconKey: string;
  visualConfig: CosmeticVisualConfig;
  maxPerUser: number | null;
  cooldownHours: number;
  isActive: boolean;
  sortOrder: number;
  ownedCount: number;
  isOwned: boolean;
  isEquipped: boolean;
  canPurchase: boolean;
  purchaseBlockReason: string | null;
}

export interface EquippedCosmeticDTO {
  itemId: string;
  slug: string;
  title: string;
  itemType: 'AVATAR_FRAME' | 'PROFILE_BADGE' | 'LESSON_THEME';
  iconKey: string;
  visualConfig: CosmeticVisualConfig;
}

export interface EquippedCosmeticsLoadoutDTO {
  avatarFrame: EquippedCosmeticDTO | null;
  profileBadge: EquippedCosmeticDTO | null;
  lessonTheme: EquippedCosmeticDTO | null;
}

export interface RewardRedemptionDTO {
  id: string;
  rewardItemId: string;
  itemTitle: string;
  itemType: RewardItemType;
  coinCost: number;
  quantity: number;
  status: 'COMPLETED' | 'CONSUMED' | 'CANCELLED';
  redeemedAt: string;
}

export interface GamificationEventOutcomeDTO {
  xpEarned: number;
  xpBreakdown: Array<{ label: string; amount: number }>;
  coinsEarned: number;
  coinBreakdown: Array<{ label: string; amount: number }>;
  leveledUp: boolean;
  previousLevel: number;
  newLevel: number;
  newLevelTitle: string;
  levelUpBonusCoins: number;
  streakIncremented: boolean;
  streakFreezeUsed: boolean;
  currentStreak: number;
  practiceModeReducedXp: boolean;
  unlockedAchievements: Array<{
    id: string;
    title: string;
    description: string;
    iconKey: string;
    rewardXp: number;
    rewardCoins: number;
  }>;
  unitCompletedBonusCount: number;
  courseCompletedBonus: boolean;
}

export interface GamificationSummaryDTO {
  userId: string;
  totalXp: number;
  coinBalance: number;
  timezone: string;
  leaderboardOptIn: boolean;
  level: LevelProgressDTO;
  streak: StreakStateDTO;
  hearts: HeartStateDTO;
  equipped: EquippedCosmeticsLoadoutDTO;
  unlockedAchievementCount: number;
  totalAchievementCount: number;
  recentUnlockedAchievements: AchievementDTO[];
  ownedCosmetics: EquippedCosmeticDTO[];
}

export interface GamificationHubDTO {
  summary: GamificationSummaryDTO;
  achievements: AchievementDTO[];
  shopItems: RewardItemDTO[];
  redemptions: RewardRedemptionDTO[];
  xpTransactions: XPTransactionDTO[];
  coinTransactions: CoinTransactionDTO[];
  heartTransactions: HeartTransactionDTO[];
}

export interface LeaderboardExtensionSnapshotDTO {
  userId: string;
  displayName: string;
  optIn: boolean;
  totalXp: number;
  weeklyXp: number;
  currentLevel: number;
  levelTitle: string;
  currentStreak: number;
  equippedAvatarFrameKey: string | null;
  equippedBadgeKey: string | null;
}

export interface GamificationAuditLogDTO {
  id: string;
  actorUserId: string | null;
  actorDisplayName: string | null;
  action: string;
  entityType: string;
  entityId: string;
  details: Record<string, unknown>;
  createdAt: string;
}

// ============================================================================
// MCP SERVER ACCESS TYPES
// ============================================================================

export type McpTokenScope = 'read' | 'author';

export interface McpAccessTokenDTO {
  id: string;
  name: string;
  tokenPrefix: string;
  scopes: McpTokenScope[];
  lastUsedAt: string | null;
  expiresAt: string | null;
  revokedAt: string | null;
  createdAt: string;
}

export interface McpCreatedTokenResultDTO {
  token: McpAccessTokenDTO;
  rawToken: string;
}

