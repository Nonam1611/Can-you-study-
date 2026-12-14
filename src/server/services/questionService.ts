import { buildQuestionFeedback } from '../../shared/feedbackEngine.ts';
import { scoreQuestionOutcome } from '../../shared/scoringEngine.ts';
import type {
  FeedbackMode,
  GamificationEventOutcomeDTO,
  GradingRuleDTO,
  LessonActivityDTO,
  LessonActivityType,
  PublicationStatus,
  QuestionAnswerKey,
  QuestionContentPayload,
  QuestionDifficulty,
  QuestionDTO,
  QuestionExplanationDTO,
  QuestionType,
  QuestionVersionDTO,
  ScienceBlock,
  StudentAnswerPayload,
  UserRole,
} from '../../shared/types.ts';
import { validateQuestionConfigCompleteness } from '../../shared/validation.ts';
import { validateQuestionAnswer } from '../../shared/validationEngine.ts';
import { AppError } from '../middleware/errorHandler.ts';
import { CurriculumRepository } from '../repositories/curriculumRepository.ts';
import {
  QuestionRepository,
  type PendingManualReviewItemDTO,
} from '../repositories/questionRepository.ts';
import { SessionRepository } from '../repositories/sessionRepository.ts';
import type { GamificationEventProcessor } from './gamification/gamificationEventProcessor.ts';

export class QuestionService {
  private readonly questionRepo: QuestionRepository;
  private readonly curriculumRepo: CurriculumRepository;
  private readonly sessionRepo: SessionRepository;
  private readonly eventProcessor?: GamificationEventProcessor;

  constructor(
    questionRepo: QuestionRepository,
    curriculumRepo: CurriculumRepository,
    sessionRepo: SessionRepository,
    eventProcessor?: GamificationEventProcessor,
  ) {
    this.questionRepo = questionRepo;
    this.curriculumRepo = curriculumRepo;
    this.sessionRepo = sessionRepo;
    this.eventProcessor = eventProcessor;
  }

  private assertRoleCanSetStatus(role: UserRole, status: PublicationStatus): void {
    if (role === 'ADMIN') return;
    if (role === 'TEACHER' && (status === 'DRAFT' || status === 'REVIEW')) return;
    throw new AppError(
      403,
      'FORBIDDEN_PUBLICATION_ACTION',
      'Giáo viên chỉ có thể tạo/chỉnh sửa bản nháp hoặc gửi duyệt; Quản trị viên phụ trách xuất bản và lưu trữ.',
    );
  }

  listQuestions(filters: {
    subjectId?: string;
    questionType?: QuestionType;
    difficulty?: QuestionDifficulty;
    publicationStatus?: PublicationStatus;
    search?: string;
    page?: number;
    limit?: number;
  }) {
    return this.questionRepo.listQuestionsPaginated(filters);
  }

  getQuestionDetail(questionId: string): {
    question: QuestionDTO;
    versions: QuestionVersionDTO[];
  } {
    const question = this.questionRepo.findQuestionById(questionId, true);
    if (!question) {
      throw new AppError(404, 'QUESTION_NOT_FOUND', 'Không tìm thấy câu hỏi yêu cầu.');
    }
    const versions = this.questionRepo.listQuestionVersions(questionId);
    return { question, versions };
  }

  createQuestion(
    userId: string,
    role: UserRole,
    input: {
      subjectId: string;
      topic: string;
      difficulty: QuestionDifficulty;
      questionType: QuestionType;
      publicationStatus: PublicationStatus;
      tags: string[];
      content: QuestionContentPayload;
      answerKey: QuestionAnswerKey;
      gradingRule: GradingRuleDTO;
      explanation: QuestionExplanationDTO;
      changeNote: string;
    },
  ): QuestionDTO {
    this.assertRoleCanSetStatus(role, input.publicationStatus);

    const subject = this.curriculumRepo.findSubjectById(input.subjectId);
    if (!subject) {
      throw new AppError(404, 'SUBJECT_NOT_FOUND', 'Môn học không tồn tại.');
    }

    if (input.publicationStatus === 'PUBLISHED' || input.publicationStatus === 'REVIEW') {
      const schemaErrors = validateQuestionConfigCompleteness({
        questionType: input.questionType,
        content: input.content,
        answerKey: input.answerKey,
      });
      if (schemaErrors.length > 0) {
        throw new AppError(400, 'INVALID_QUESTION_SCHEMA', schemaErrors.join(' '), {
          errors: schemaErrors,
        });
      }
    }

    return this.questionRepo.createQuestion({
      ...input,
      createdByUserId: userId,
    });
  }

  updateQuestion(
    userId: string,
    role: UserRole,
    questionId: string,
    patch: Partial<{
      subjectId: string;
      topic: string;
      difficulty: QuestionDifficulty;
      questionType: QuestionType;
      publicationStatus: PublicationStatus;
      tags: string[];
      content: QuestionContentPayload;
      answerKey: QuestionAnswerKey;
      gradingRule: GradingRuleDTO;
      explanation: QuestionExplanationDTO;
      changeNote: string;
    }>,
  ): QuestionDTO {
    const existing = this.questionRepo.findQuestionById(questionId, true);
    if (!existing) {
      throw new AppError(404, 'QUESTION_NOT_FOUND', 'Không tìm thấy câu hỏi yêu cầu.');
    }

    if (patch.publicationStatus) {
      this.assertRoleCanSetStatus(role, patch.publicationStatus);
    }
    if (patch.subjectId) {
      const subject = this.curriculumRepo.findSubjectById(patch.subjectId);
      if (!subject) {
        throw new AppError(404, 'SUBJECT_NOT_FOUND', 'Môn học không tồn tại.');
      }
    }

    const nextType = patch.questionType ?? existing.questionType;
    const nextStatus = patch.publicationStatus ?? existing.publicationStatus;
    const nextContent = patch.content ?? existing.content;
    const nextKey = patch.answerKey ?? existing.answerKey ?? {};

    if (nextStatus === 'PUBLISHED' || nextStatus === 'REVIEW') {
      const schemaErrors = validateQuestionConfigCompleteness({
        questionType: nextType,
        content: nextContent,
        answerKey: nextKey,
      });
      if (schemaErrors.length > 0) {
        throw new AppError(400, 'INVALID_QUESTION_SCHEMA', schemaErrors.join(' '), {
          errors: schemaErrors,
        });
      }
    }

    return this.questionRepo.updateQuestion(questionId, {
      ...patch,
      changedByUserId: userId,
    })!;
  }

  transitionQuestionPublication(
    role: UserRole,
    questionId: string,
    targetStatus: PublicationStatus,
  ): QuestionDTO {
    this.assertRoleCanSetStatus(role, targetStatus);
    const existing = this.questionRepo.findQuestionById(questionId, true);
    if (!existing) {
      throw new AppError(404, 'QUESTION_NOT_FOUND', 'Không tìm thấy câu hỏi.');
    }
    if (targetStatus === 'PUBLISHED' || targetStatus === 'REVIEW') {
      const schemaErrors = validateQuestionConfigCompleteness({
        questionType: existing.questionType,
        content: existing.content,
        answerKey: existing.answerKey ?? {},
      });
      if (schemaErrors.length > 0) {
        throw new AppError(400, 'INVALID_QUESTION_SCHEMA', schemaErrors.join(' '), {
          errors: schemaErrors,
        });
      }
    }
    return this.questionRepo.transitionQuestionPublication(questionId, targetStatus)!;
  }

  previewQuestionValidation(questionId: string, sampleAnswer: StudentAnswerPayload) {
    const question = this.questionRepo.findQuestionById(questionId, true);
    if (!question) {
      throw new AppError(404, 'QUESTION_NOT_FOUND', 'Không tìm thấy câu hỏi.');
    }
    const outcome = validateQuestionAnswer(
      {
        questionType: question.questionType,
        content: question.content,
        answerKey: question.answerKey ?? {},
        gradingRule: question.gradingRule,
      },
      sampleAnswer,
    );
    const score = scoreQuestionOutcome(outcome, question.gradingRule);
    const feedback = buildQuestionFeedback(question.explanation, outcome, score);
    return { outcome, score, feedback };
  }

  // ============================================================================
  // LESSON ACTIVITIES & BINDINGS
  // ============================================================================

  listActivitiesForLessonAdmin(lessonId: string): LessonActivityDTO[] {
    const found = this.curriculumRepo.findLessonWithCourse(lessonId);
    if (!found) {
      throw new AppError(404, 'LESSON_NOT_FOUND', 'Không tìm thấy bài học.');
    }
    return this.questionRepo.listActivitiesForLesson(lessonId, {
      includeUnpublished: true,
      includeSecrets: true,
    });
  }

  createLessonActivity(
    role: UserRole,
    input: {
      lessonId: string;
      title: string;
      activityType: LessonActivityType;
      feedbackMode: FeedbackMode;
      instructions: ScienceBlock[];
      sortOrder: number;
      estimatedMinutes: number;
      publicationStatus: PublicationStatus;
    },
  ): LessonActivityDTO {
    this.assertRoleCanSetStatus(role, input.publicationStatus);
    const found = this.curriculumRepo.findLessonWithCourse(input.lessonId);
    if (!found) {
      throw new AppError(404, 'LESSON_NOT_FOUND', 'Không tìm thấy bài học.');
    }
    return this.questionRepo.createLessonActivity(input);
  }

  transitionActivityPublication(
    role: UserRole,
    activityId: string,
    targetStatus: PublicationStatus,
  ): LessonActivityDTO {
    this.assertRoleCanSetStatus(role, targetStatus);
    const existing = this.questionRepo.findActivityById(activityId, true);
    if (!existing) {
      throw new AppError(404, 'ACTIVITY_NOT_FOUND', 'Không tìm thấy hoạt động bài học.');
    }
    if (targetStatus === 'PUBLISHED' && (!existing.questions || existing.questions.length === 0)) {
      throw new AppError(
        400,
        'ACTIVITY_EMPTY',
        'Hoạt động cần có tối thiểu 1 câu hỏi trước khi xuất bản.',
      );
    }
    return this.questionRepo.transitionActivityPublication(activityId, targetStatus)!;
  }

  attachQuestionToActivity(
    activityId: string,
    input: {
      questionId: string;
      sortOrder?: number;
      weightOverride?: number | null;
      isRequired: boolean;
    },
  ): LessonActivityDTO {
    const activity = this.questionRepo.findActivityById(activityId, true);
    if (!activity) {
      throw new AppError(404, 'ACTIVITY_NOT_FOUND', 'Không tìm thấy hoạt động bài học.');
    }
    const question = this.questionRepo.findQuestionById(input.questionId, true);
    if (!question || !question.currentVersionId) {
      throw new AppError(404, 'QUESTION_NOT_FOUND', 'Không tìm thấy câu hỏi hợp lệ.');
    }
    if (question.publicationStatus === 'ARCHIVED') {
      throw new AppError(400, 'QUESTION_ARCHIVED', 'Không thể gắn câu hỏi đã lưu trữ vào bài học.');
    }
    this.questionRepo.attachQuestionToActivity({
      activityId,
      questionId: question.id,
      questionVersionId: question.currentVersionId,
      sortOrder: input.sortOrder,
      weightOverride: input.weightOverride,
      isRequired: input.isRequired,
    });
    return this.questionRepo.findActivityById(activityId, true)!;
  }

  removeQuestionFromActivity(activityQuestionId: string): void {
    const refs = this.questionRepo.countSessionReferencesForActivityQuestion(activityQuestionId);
    if (refs > 0) {
      throw new AppError(
        409,
        'QUESTION_IN_SESSION_HISTORY',
        'Không thể gỡ câu hỏi đã có học sinh làm bài trong phiên học. Hãy lưu trữ hoạt động và tạo phiên bản mới.',
      );
    }
    const deleted = this.questionRepo.removeQuestionFromActivity(activityQuestionId);
    if (!deleted) {
      throw new AppError(404, 'ACTIVITY_QUESTION_NOT_FOUND', 'Không tìm thấy liên kết câu hỏi.');
    }
  }

  // ============================================================================
  // TEACHER / ADMIN MANUAL GRADING QUEUE
  // ============================================================================

  listPendingManualReviews(): PendingManualReviewItemDTO[] {
    return this.questionRepo.listPendingManualReviews();
  }

  gradeManualReview(
    reviewerUserId: string,
    gradingResultId: string,
    input: { awardedScore: number; teacherComment: string },
  ) {
    const result = this.sessionRepo.applyManualGrade({
      gradingResultId,
      reviewerUserId,
      awardedScore: input.awardedScore,
      teacherComment: input.teacherComment,
    });
    if (!result) {
      throw new AppError(404, 'GRADING_RESULT_NOT_FOUND', 'Không tìm thấy bài làm cần chấm.');
    }

    let gamificationOutcome: GamificationEventOutcomeDTO | null = null;
    if (
      this.eventProcessor &&
      result.sessionResult &&
      !result.sessionResult.hasPendingManualReview &&
      result.sessionMeta
    ) {
      gamificationOutcome = this.eventProcessor.processSessionCompleted({
        userId: result.sessionMeta.userId,
        sessionId: result.sessionMeta.sessionId,
        lessonId: result.sessionMeta.lessonId,
        courseId: result.sessionMeta.courseId,
        accuracyRate: result.sessionResult.accuracyRate,
        achievedStatus: result.sessionResult.achievedLearningStatus,
        previousStatus: result.sessionMeta.previousStatus,
        isPracticeMode: result.sessionMeta.isPracticeMode,
        hasPendingManualReview: result.sessionResult.hasPendingManualReview,
      });
    }

    return {
      ...result,
      gamificationOutcome,
    };
  }
}
