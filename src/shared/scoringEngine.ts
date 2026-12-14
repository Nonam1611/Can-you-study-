import type {
  GradingRuleDTO,
  LearningStatus,
  ManualReviewStatus,
  P4RewardHookPayload,
} from './types.ts';
import type { ValidationOutcome } from './validationEngine.ts';

export interface QuestionScoreComputation {
  isCorrect: boolean;
  partialRatio: number;
  awardedScore: number;
  maxScore: number;
  manualReviewStatus: ManualReviewStatus;
}

export function scoreQuestionOutcome(
  outcome: ValidationOutcome,
  gradingRule: GradingRuleDTO,
  weightOverride?: number | null,
): QuestionScoreComputation {
  const effectiveWeight = weightOverride && weightOverride > 0 ? weightOverride : gradingRule.weight || 1;
  const maxScore = Number((gradingRule.maxScore * effectiveWeight).toFixed(2));

  if (outcome.requiresManualReview) {
    return {
      isCorrect: false,
      partialRatio: 0,
      awardedScore: 0,
      maxScore,
      manualReviewStatus: 'PENDING',
    };
  }

  const ratio = Math.max(0, Math.min(1, outcome.partialRatio));
  const awardedScore = Number((maxScore * ratio).toFixed(2));
  return {
    isCorrect: outcome.isCorrect,
    partialRatio: ratio,
    awardedScore,
    maxScore,
    manualReviewStatus: 'NONE',
  };
}

export function resolveLearningStatusFromAccuracy(
  accuracyRate: number,
  previousStatus?: LearningStatus | null,
): LearningStatus {
  let achieved: LearningStatus;
  if (accuracyRate >= 90) {
    achieved = 'MASTERED';
  } else if (accuracyRate >= 60) {
    achieved = 'COMPLETED';
  } else {
    achieved = 'REVIEW_REQUIRED';
  }

  // Never downgrade an already MASTERED or COMPLETED status on retake unless strictly needed;
  // allow upgrades (REVIEW_REQUIRED -> COMPLETED -> MASTERED).
  if (previousStatus === 'MASTERED') {
    return 'MASTERED';
  }
  if (previousStatus === 'COMPLETED' && achieved === 'REVIEW_REQUIRED') {
    return 'COMPLETED';
  }
  return achieved;
}

export interface SessionScoreItemInput {
  isAnswered: boolean;
  isCorrect: boolean;
  partialRatio: number;
  awardedScore: number;
  maxScore: number;
  manualReviewStatus: ManualReviewStatus;
}

export interface SessionScoreSummary {
  totalScore: number;
  maxScore: number;
  correctCount: number;
  partialCount: number;
  incorrectCount: number;
  unansweredCount: number;
  accuracyRate: number;
  hasPendingManualReview: boolean;
  achievedLearningStatus: LearningStatus;
  p4RewardPayload: P4RewardHookPayload;
}

export function summarizeSessionScores(input: {
  items: SessionScoreItemInput[];
  lessonId: string;
  courseId: string;
  sessionId: string;
  completionSeconds: number;
  previousLearningStatus?: LearningStatus | null;
}): SessionScoreSummary {
  let totalScore = 0;
  let maxScore = 0;
  let correctCount = 0;
  let partialCount = 0;
  let incorrectCount = 0;
  let unansweredCount = 0;
  let hasPendingManualReview = false;

  for (const item of input.items) {
    totalScore += item.awardedScore;
    maxScore += item.maxScore;
    if (item.manualReviewStatus === 'PENDING') {
      hasPendingManualReview = true;
    }

    if (!item.isAnswered) {
      unansweredCount += 1;
    } else if (item.isCorrect) {
      correctCount += 1;
    } else if (item.partialRatio > 0) {
      partialCount += 1;
    } else if (item.manualReviewStatus !== 'PENDING') {
      incorrectCount += 1;
    }
  }

  const roundedTotal = Number(totalScore.toFixed(2));
  const roundedMax = Number(maxScore.toFixed(2));
  const accuracyRate =
    roundedMax > 0 ? Math.round((roundedTotal / roundedMax) * 100) : 0;

  const achievedLearningStatus = resolveLearningStatusFromAccuracy(
    accuracyRate,
    input.previousLearningStatus,
  );

  const wasCompletedBefore =
    input.previousLearningStatus === 'COMPLETED' ||
    input.previousLearningStatus === 'MASTERED';
  const isNowCompleted =
    achievedLearningStatus === 'COMPLETED' || achievedLearningStatus === 'MASTERED';

  const p4RewardPayload: P4RewardHookPayload = {
    lessonId: input.lessonId,
    courseId: input.courseId,
    sessionId: input.sessionId,
    accuracyRate,
    completionSeconds: Math.max(0, Math.round(input.completionSeconds)),
    achievedStatus: achievedLearningStatus,
    isFirstCompletion: !wasCompletedBefore && isNowCompleted,
    mastered: achievedLearningStatus === 'MASTERED',
  };

  return {
    totalScore: roundedTotal,
    maxScore: roundedMax,
    correctCount,
    partialCount,
    incorrectCount,
    unansweredCount,
    accuracyRate,
    hasPendingManualReview,
    achievedLearningStatus,
    p4RewardPayload,
  };
}
