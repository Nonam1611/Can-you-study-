import type { GradingResultDTO, QuestionExplanationDTO } from './types.ts';
import type { ValidationOutcome } from './validationEngine.ts';
import type { QuestionScoreComputation } from './scoringEngine.ts';

export function buildQuestionFeedback(
  explanation: QuestionExplanationDTO | undefined,
  outcome: ValidationOutcome,
  score: QuestionScoreComputation,
  teacherComment?: string | null,
): GradingResultDTO['feedback'] {
  const safeExp: QuestionExplanationDTO = explanation ?? {
    correctFeedback: 'Chính xác! Bạn đã nắm vững nguyên lý của câu hỏi này.',
    incorrectFeedback: 'Chưa chính xác. Hãy xem lại các bước phân tích khoa học bên dưới.',
    detailedSteps: [],
    scientificReference: '',
    relatedConcepts: [],
    reviewRecommendation: '',
  };

  let verdictLabel: string;
  if (score.manualReviewStatus === 'PENDING') {
    verdictLabel = 'Chờ giáo viên chấm';
  } else if (score.isCorrect) {
    verdictLabel = 'Chính xác';
  } else if (score.partialRatio > 0) {
    verdictLabel = `Đúng một phần (${Math.round(score.partialRatio * 100)}%)`;
  } else {
    verdictLabel = 'Chưa chính xác';
  }

  return {
    ...safeExp,
    correctFeedback: safeExp.correctFeedback,
    incorrectFeedback:
      outcome.diagnosticMessage && !score.isCorrect
        ? `${outcome.diagnosticMessage} ${safeExp.incorrectFeedback}`.trim()
        : safeExp.incorrectFeedback,
    verdictLabel,
    teacherComment: teacherComment ?? null,
  };
}
