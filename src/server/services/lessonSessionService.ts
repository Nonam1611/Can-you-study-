import { buildQuestionFeedback } from '../../shared/feedbackEngine.ts';
import { scoreQuestionOutcome, summarizeSessionScores } from '../../shared/scoringEngine.ts';
import type {
  FeedbackMode,
  GamificationEventOutcomeDTO,
  GradingResultDTO,
  HeartStateDTO,
  InteractiveLessonPlayerDTO,
  InteractiveSessionQuestionItem,
  LessonActivityDTO,
  LessonSessionDTO,
  StudentAnswerPayload,
} from '../../shared/types.ts';
import { validateQuestionAnswer } from '../../shared/validationEngine.ts';
import { AppError } from '../middleware/errorHandler.ts';
import { CurriculumRepository } from '../repositories/curriculumRepository.ts';
import { GamificationRepository } from '../repositories/gamificationRepository.ts';
import { LearningPathRepository } from '../repositories/learningPathRepository.ts';
import { LearningRepository } from '../repositories/learningRepository.ts';
import {
  QuestionRepository,
  stripAnswerKeyFromQuestion,
} from '../repositories/questionRepository.ts';
import { SessionRepository } from '../repositories/sessionRepository.ts';
import { GamificationEventProcessor } from './gamification/gamificationEventProcessor.ts';
import { HeartService } from './gamification/heartService.ts';
import { RewardService } from './gamification/rewardService.ts';
import { evaluateLessonStates } from './learningPathEngine.ts';

export interface LessonSessionGamificationDeps {
  repo: GamificationRepository;
  heartService: HeartService;
  rewardService: RewardService;
  eventProcessor: GamificationEventProcessor;
}

export class LessonSessionService {
  private readonly curriculumRepo: CurriculumRepository;
  private readonly learningRepo: LearningRepository;
  private readonly pathRepo: LearningPathRepository;
  private readonly questionRepo: QuestionRepository;
  private readonly sessionRepo: SessionRepository;
  private readonly gamification?: LessonSessionGamificationDeps;

  constructor(
    curriculumRepo: CurriculumRepository,
    learningRepo: LearningRepository,
    pathRepo: LearningPathRepository,
    questionRepo: QuestionRepository,
    sessionRepo: SessionRepository,
    gamification?: LessonSessionGamificationDeps,
  ) {
    this.curriculumRepo = curriculumRepo;
    this.learningRepo = learningRepo;
    this.pathRepo = pathRepo;
    this.questionRepo = questionRepo;
    this.sessionRepo = sessionRepo;
    this.gamification = gamification;
  }

  private assertLessonUnlocked(userId: string, lessonId: string) {
    const found = this.curriculumRepo.findLessonWithCourse(lessonId);
    if (!found || found.lesson.publicationStatus !== 'PUBLISHED') {
      throw new AppError(404, 'LESSON_NOT_FOUND', 'Không tìm thấy bài học hợp lệ.');
    }
    if (
      found.unitPublicationStatus !== 'PUBLISHED' ||
      (found.sectionPublicationStatus && found.sectionPublicationStatus !== 'PUBLISHED')
    ) {
      throw new AppError(404, 'LESSON_NOT_FOUND', 'Chương hoặc phân mục chứa bài học này chưa được xuất bản.');
    }

    const course = this.curriculumRepo.findCourseById(found.courseId);
    if (!course || course.publicationStatus !== 'PUBLISHED') {
      throw new AppError(404, 'COURSE_NOT_FOUND', 'Khóa học chứa bài học này chưa được xuất bản.');
    }

    const subject = this.curriculumRepo.findSubjectById(course.subjectId);
    if (!subject || subject.publicationStatus !== 'PUBLISHED') {
      throw new AppError(404, 'SUBJECT_NOT_FOUND', 'Môn học của khóa học này chưa được xuất bản.');
    }

    const units = this.curriculumRepo.listUnitsWithLessons(course.id, false);
    const allLessons = units.flatMap((u) => u.lessons);
    const learningPath = this.pathRepo.findDefaultPathForCourse(course.id, false);
    const rawNodes = learningPath ? this.pathRepo.listNodesForPath(learningPath.id, false) : [];
    const edges = learningPath ? this.pathRepo.listEdgesForPath(learningPath.id) : [];
    const prerequisites = this.pathRepo.listPrerequisitesForCourse(course.id);

    const progressRows = this.learningRepo.listProgressForCourse(userId, course.id);
    const progressByLesson = new Map(progressRows.map((p) => [p.lessonId, p]));

    const states = evaluateLessonStates({
      lessons: allLessons.map((l) => ({ id: l.id, title: l.title, isOptional: l.isOptional })),
      prerequisites,
      pathNodes: rawNodes.map((n) => ({ id: n.id, lessonId: n.lessonId, nodeType: n.nodeType })),
      pathEdges: edges,
      progressByLessonId: progressByLesson,
    });

    const lessonState = states.get(lessonId);
    if (lessonState?.isLocked) {
      throw new AppError(
        403,
        'LESSON_LOCKED',
        lessonState.unlockReason ?? 'Bài học này hiện đang bị khóa bởi điều kiện tiên quyết.',
        { missingPrerequisites: lessonState.missingPrerequisites },
      );
    }

    return {
      lesson: found.lesson,
      course,
      subject,
      learningPathId: learningPath?.id ?? null,
    };
  }

  startOrResumeSession(
    userId: string,
    lessonId: string,
    options: { forceNew?: boolean } = {},
  ): InteractiveLessonPlayerDTO {
    const { course, learningPathId } = this.assertLessonUnlocked(userId, lessonId);

    const publishedActivities = this.questionRepo.listActivitiesForLesson(lessonId, {
      includeUnpublished: false,
      includeSecrets: false,
    });

    const flatQuestions = publishedActivities.flatMap((act) =>
      (act.questions ?? []).map((q) => ({
        activity: act,
        aq: q,
      })),
    );

    if (flatQuestions.length === 0) {
      throw new AppError(
        404,
        'NO_INTERACTIVE_QUESTIONS',
        'Bài học này chưa có câu hỏi tương tác được xuất bản.',
      );
    }

    if (!options.forceNew) {
      const existingActive = this.sessionRepo.findActiveSession(userId, lessonId);
      if (existingActive) {
        return this.getSessionPlayer(userId, existingActive.id);
      }
    }

    const hasCheckpoint = publishedActivities.some(
      (a) => a.activityType === 'CHECKPOINT' || a.feedbackMode === 'POST_SUBMIT',
    );
    const feedbackMode: FeedbackMode = hasCheckpoint ? 'POST_SUBMIT' : 'IMMEDIATE';

    let startInPracticeMode = false;
    if (this.gamification) {
      const policy = this.gamification.repo.getPolicy();
      const lessonCtx = this.gamification.repo.getLessonContext(lessonId);
      const exempt = this.gamification.heartService.isLessonHeartExempt({
        policy,
        courseId: course.id,
        lessonId,
        isReview: lessonCtx?.isReview ?? false,
      });
      if (!exempt) {
        const heartState = this.gamification.heartService.reconcileAndGetHeartState(userId);
        if (heartState.currentHearts <= 0) {
          startInPracticeMode = true;
        }
      }
    }

    const created = this.sessionRepo.createSessionWithQuestions({
      userId,
      lessonId,
      courseId: course.id,
      feedbackMode,
      isPracticeMode: startInPracticeMode,
      learningPathId,
      questions: flatQuestions.map((entry) => ({
        activityQuestionId: entry.aq.activityQuestionId,
        questionId: entry.aq.questionId,
        questionVersionId: entry.aq.questionVersionId,
      })),
    });

    return this.getSessionPlayer(userId, created.id);
  }

  listUserSessionsForLesson(userId: string, lessonId: string): LessonSessionDTO[] {
    this.assertLessonUnlocked(userId, lessonId);
    return this.sessionRepo.listSessionsForLesson(userId, lessonId);
  }

  getSessionPlayer(
    userId: string,
    sessionId: string,
    lastOutcome: GamificationEventOutcomeDTO | null = null,
  ): InteractiveLessonPlayerDTO {
    const session = this.sessionRepo.findSessionById(sessionId);
    if (!session) {
      throw new AppError(404, 'SESSION_NOT_FOUND', 'Không tìm thấy phiên học.');
    }
    if (session.userId !== userId) {
      throw new AppError(403, 'FORBIDDEN_SESSION', 'Bạn không có quyền truy cập phiên học này.');
    }

    const found = this.curriculumRepo.findLessonWithCourse(session.lessonId);
    if (!found) {
      throw new AppError(404, 'LESSON_NOT_FOUND', 'Không tìm thấy bài học.');
    }
    const course = this.curriculumRepo.findCourseById(session.courseId);
    if (!course) {
      throw new AppError(404, 'COURSE_NOT_FOUND', 'Không tìm thấy khóa học.');
    }
    const subject = this.curriculumRepo.findSubjectById(course.subjectId);
    if (!subject) {
      throw new AppError(404, 'SUBJECT_NOT_FOUND', 'Không tìm thấy môn học.');
    }

    const activities = this.questionRepo
      .listActivitiesForLesson(session.lessonId, {
        includeUnpublished: false,
        includeSecrets: false,
      })
      .map((act) => ({
        ...act,
        questions: (act.questions ?? []).map((q) => ({
          ...q,
          question: stripAnswerKeyFromQuestion(q.question),
        })),
      }));

    const answers = this.sessionRepo.listSessionAnswers(sessionId);
    const answersByAq = new Map(answers.map((a) => [a.activityQuestionId, a]));

    const gradingResults = this.sessionRepo.listGradingResults(sessionId);
    const gradingByAq = new Map(gradingResults.map((g) => [g.activityQuestionId, g]));

    const revealGrading =
      session.state === 'COMPLETED' ||
      session.state === 'GRADED' ||
      session.feedbackMode === 'IMMEDIATE';

    const items: InteractiveSessionQuestionItem[] = [];
    const activityById = new Map<string, LessonActivityDTO>();
    for (const act of activities) {
      activityById.set(act.id, act);
      for (const aq of act.questions ?? []) {
        const saved = answersByAq.get(aq.activityQuestionId);
        // If session was created against an older pinned QuestionVersion, hydrate that exact snapshot cleanly
        let questionDto = stripAnswerKeyFromQuestion(aq.question);
        if (saved && saved.questionVersionId !== aq.questionVersionId) {
          const pinned = this.questionRepo.findQuestionVersionById(saved.questionVersionId);
          if (pinned) {
            questionDto = {
              ...questionDto,
              currentVersion: pinned.versionNumber,
              currentVersionId: pinned.id,
              content: pinned.content,
              gradingRule: pinned.gradingRule,
              answerKey: undefined,
              explanation: undefined,
            };
          }
        }

        const gradingResult = revealGrading ? gradingByAq.get(aq.activityQuestionId) ?? null : null;
        items.push({
          activityQuestionId: aq.activityQuestionId,
          activityId: act.id,
          activityTitle: act.title,
          activityType: act.activityType,
          sortOrder: aq.sortOrder,
          weight: aq.weightOverride ?? questionDto.gradingRule.weight ?? 1,
          isRequired: aq.isRequired,
          question: questionDto,
          savedAnswer: saved?.answer ?? null,
          gradingResult,
        });
      }
    }

    const result =
      session.state === 'COMPLETED' || session.state === 'GRADED'
        ? this.sessionRepo.findSessionResult(sessionId)
        : null;

    let gamificationData: InteractiveLessonPlayerDTO['gamification'];
    if (this.gamification) {
      const policy = this.gamification.repo.getPolicy();
      const lessonCtx = this.gamification.repo.getLessonContext(session.lessonId);
      const heartsExempt = this.gamification.heartService.isLessonHeartExempt({
        policy,
        courseId: session.courseId,
        lessonId: session.lessonId,
        isReview: lessonCtx?.isReview ?? false,
      });
      const hearts = this.gamification.heartService.reconcileAndGetHeartState(userId);
      const loadout = this.gamification.rewardService.getEquippedLoadout(userId);
      gamificationData = {
        hearts,
        practiceModeActive:
          !heartsExempt && (Boolean(session.isPracticeMode) || hearts.currentHearts <= 0),
        heartsExempt,
        practiceXpMultiplier: policy.practiceModeXpMultiplier,
        equippedLessonTheme: loadout.lessonTheme,
        lastOutcome,
      };
    }

    return {
      session,
      lesson: found.lesson,
      course: { id: course.id, slug: course.slug, title: course.title },
      subject,
      activities,
      items,
      result,
      gamification: gamificationData,
    };
  }

  saveAnswer(
    userId: string,
    sessionId: string,
    input: {
      activityQuestionId: string;
      answer: StudentAnswerPayload | null;
      currentQuestionIndex?: number;
    },
  ) {
    const session = this.sessionRepo.findSessionById(sessionId);
    if (!session) {
      throw new AppError(404, 'SESSION_NOT_FOUND', 'Không tìm thấy phiên học.');
    }
    if (session.userId !== userId) {
      throw new AppError(403, 'FORBIDDEN_SESSION', 'Bạn không có quyền lưu bài vào phiên học này.');
    }
    if (session.state !== 'IN_PROGRESS' && session.state !== 'CREATED') {
      throw new AppError(409, 'SESSION_ALREADY_COMPLETED', 'Phiên học đã nộp bài, không thể sửa đáp án.');
    }

    const answers = this.sessionRepo.listSessionAnswers(sessionId);
    const targetRow = answers.find((a) => a.activityQuestionId === input.activityQuestionId);
    if (!targetRow) {
      throw new AppError(
        404,
        'SESSION_QUESTION_NOT_FOUND',
        'Câu hỏi không nằm trong danh sách của phiên học này.',
      );
    }

    const version = this.questionRepo.findQuestionVersionById(targetRow.questionVersionId);
    if (!version) {
      throw new AppError(404, 'QUESTION_VERSION_NOT_FOUND', 'Không tìm thấy phiên bản câu hỏi.');
    }
    if (input.answer && input.answer.type !== version.questionType) {
      throw new AppError(
        400,
        'ANSWER_TYPE_MISMATCH',
        `Câu trả lời phải có định dạng ${version.questionType}.`,
      );
    }

    const saved = this.sessionRepo.upsertSessionAnswer({
      sessionId,
      activityQuestionId: input.activityQuestionId,
      questionId: targetRow.questionId,
      questionVersionId: targetRow.questionVersionId,
      answer: input.answer,
      currentQuestionIndex: input.currentQuestionIndex,
    });

    return {
      answer: saved,
      lastSavedAt: saved.updatedAt,
    };
  }

  checkSingleQuestion(
    userId: string,
    sessionId: string,
    input: {
      activityQuestionId: string;
      answer: StudentAnswerPayload;
    },
  ): {
    gradingResult: GradingResultDTO;
    heartUpdate?: {
      heartDeducted: boolean;
      switchedToPracticeMode: boolean;
      hearts: HeartStateDTO;
    };
  } {
    const session = this.sessionRepo.findSessionById(sessionId);
    if (!session) {
      throw new AppError(404, 'SESSION_NOT_FOUND', 'Không tìm thấy phiên học.');
    }
    if (session.userId !== userId) {
      throw new AppError(403, 'FORBIDDEN_SESSION', 'Bạn không có quyền truy cập phiên học này.');
    }
    if (session.state !== 'IN_PROGRESS' && session.state !== 'CREATED') {
      throw new AppError(409, 'SESSION_ALREADY_COMPLETED', 'Phiên học đã hoàn tất.');
    }
    if (session.feedbackMode !== 'IMMEDIATE') {
      throw new AppError(
        400,
        'IMMEDIATE_FEEDBACK_DISABLED',
        'Bài kiểm tra/mốc đánh giá chỉ trả kết quả và giải thích sau khi nộp toàn bộ bài.',
      );
    }

    const answers = this.sessionRepo.listSessionAnswers(sessionId);
    const targetRow = answers.find((a) => a.activityQuestionId === input.activityQuestionId);
    if (!targetRow) {
      throw new AppError(404, 'SESSION_QUESTION_NOT_FOUND', 'Câu hỏi không thuộc phiên học.');
    }

    const version = this.questionRepo.findQuestionVersionById(targetRow.questionVersionId);
    if (!version) {
      throw new AppError(404, 'QUESTION_VERSION_NOT_FOUND', 'Không tìm thấy phiên bản câu hỏi.');
    }

    const activities = this.questionRepo.listActivitiesForLesson(session.lessonId, {
      includeUnpublished: true,
      includeSecrets: false,
    });
    const matchedAq = activities
      .flatMap((a) => a.questions ?? [])
      .find((aq) => aq.activityQuestionId === input.activityQuestionId);

    const outcome = validateQuestionAnswer(
      {
        questionType: version.questionType,
        content: version.content,
        answerKey: version.answerKey ?? {},
        gradingRule: version.gradingRule,
      },
      input.answer,
    );

    if (!outcome.validInput && outcome.diagnosticCode !== 'EMPTY_ANSWER') {
      throw new AppError(400, outcome.diagnosticCode, outcome.diagnosticMessage);
    }

    const saved = this.sessionRepo.upsertSessionAnswer({
      sessionId,
      activityQuestionId: input.activityQuestionId,
      questionId: targetRow.questionId,
      questionVersionId: targetRow.questionVersionId,
      answer: input.answer,
    });

    const score = scoreQuestionOutcome(
      outcome,
      version.gradingRule,
      matchedAq?.weightOverride ?? null,
    );
    const feedback = buildQuestionFeedback(version.explanation, outcome, score);

    const gradingResult = this.sessionRepo.saveSingleQuestionGrading({
      sessionId,
      sessionAnswerId: saved.id,
      activityQuestionId: input.activityQuestionId,
      questionId: targetRow.questionId,
      questionVersionId: targetRow.questionVersionId,
      isCorrect: score.isCorrect,
      partialRatio: score.partialRatio,
      awardedScore: score.awardedScore,
      maxScore: score.maxScore,
      manualReviewStatus: score.manualReviewStatus,
      diagnosticCode: outcome.diagnosticCode,
      diagnosticMessage: outcome.diagnosticMessage,
      feedback,
    });

    let heartUpdate:
      | {
          heartDeducted: boolean;
          switchedToPracticeMode: boolean;
          hearts: HeartStateDTO;
        }
      | undefined;

    if (this.gamification) {
      if (!score.isCorrect && score.manualReviewStatus !== 'PENDING') {
        const res = this.gamification.eventProcessor.processWrongAnswerCheck({
          userId,
          sessionId,
          activityQuestionId: input.activityQuestionId,
          lessonId: session.lessonId,
          courseId: session.courseId,
          sessionInPracticeMode: Boolean(session.isPracticeMode),
        });
        heartUpdate = {
          heartDeducted: res.heartDeducted,
          switchedToPracticeMode: res.switchedToPracticeMode,
          hearts: res.heartState,
        };
      } else {
        const currentHearts = this.gamification.heartService.reconcileAndGetHeartState(userId);
        heartUpdate = {
          heartDeducted: false,
          switchedToPracticeMode: false,
          hearts: currentHearts,
        };
      }
    }

    return { gradingResult, heartUpdate };
  }

  submitSession(
    userId: string,
    sessionId: string,
    input: { idempotencyKey?: string; completionSeconds?: number },
  ): InteractiveLessonPlayerDTO {
    if (input.idempotencyKey) {
      const idempotentSession = this.sessionRepo.findSessionByIdempotencyKey(input.idempotencyKey);
      if (idempotentSession) {
        if (idempotentSession.userId !== userId) {
          throw new AppError(403, 'FORBIDDEN_SESSION', 'Khóa chống trùng lặp không hợp lệ.');
        }
        return this.getSessionPlayer(userId, idempotentSession.id);
      }
    }

    const session = this.sessionRepo.findSessionById(sessionId);
    if (!session) {
      throw new AppError(404, 'SESSION_NOT_FOUND', 'Không tìm thấy phiên học.');
    }
    if (session.userId !== userId) {
      throw new AppError(403, 'FORBIDDEN_SESSION', 'Bạn không có quyền nộp phiên học này.');
    }

    if (session.state === 'COMPLETED' || session.state === 'GRADED') {
      return this.getSessionPlayer(userId, sessionId);
    }

    const answers = this.sessionRepo.listSessionAnswers(sessionId);
    if (answers.length === 0) {
      throw new AppError(400, 'EMPTY_SESSION', 'Phiên học chưa có câu hỏi nào.');
    }

    const activities = this.questionRepo.listActivitiesForLesson(session.lessonId, {
      includeUnpublished: true,
      includeSecrets: false,
    });
    const weightByAq = new Map<string, number | null>();
    for (const act of activities) {
      for (const aq of act.questions ?? []) {
        weightByAq.set(aq.activityQuestionId, aq.weightOverride);
      }
    }

    const learningPath = this.pathRepo.findDefaultPathForCourse(session.courseId, false);
    const prevStatus = this.sessionRepo.getPreviousLessonStatus(userId, session.lessonId);

    const elapsedFromStart = Math.max(
      1,
      Math.round((Date.now() - new Date(session.startedAt).getTime()) / 1000),
    );
    const completionSeconds =
      input.completionSeconds !== undefined ? input.completionSeconds : elapsedFromStart;

    const gradedItems = answers.map((ans) => {
      const version = this.questionRepo.findQuestionVersionById(ans.questionVersionId);
      if (!version) {
        throw new AppError(500, 'QUESTION_VERSION_MISSING', 'Thiếu dữ liệu phiên bản câu hỏi.');
      }
      const outcome = validateQuestionAnswer(
        {
          questionType: version.questionType,
          content: version.content,
          answerKey: version.answerKey ?? {},
          gradingRule: version.gradingRule,
        },
        ans.answer,
      );
      const score = scoreQuestionOutcome(
        outcome,
        version.gradingRule,
        weightByAq.get(ans.activityQuestionId) ?? null,
      );
      const feedback = buildQuestionFeedback(version.explanation, outcome, score);

      return {
        sessionAnswerId: ans.id,
        activityQuestionId: ans.activityQuestionId,
        questionId: ans.questionId,
        questionVersionId: ans.questionVersionId,
        isAnswered: ans.isAnswered,
        isCorrect: score.isCorrect,
        partialRatio: score.partialRatio,
        awardedScore: score.awardedScore,
        maxScore: score.maxScore,
        manualReviewStatus: score.manualReviewStatus,
        diagnosticCode: outcome.diagnosticCode,
        diagnosticMessage: outcome.diagnosticMessage,
        feedback,
      };
    });

    const summary = summarizeSessionScores({
      items: gradedItems.map((g) => ({
        isAnswered: g.isAnswered,
        isCorrect: g.isCorrect,
        partialRatio: g.partialRatio,
        awardedScore: g.awardedScore,
        maxScore: g.maxScore,
        manualReviewStatus: g.manualReviewStatus,
      })),
      lessonId: session.lessonId,
      courseId: session.courseId,
      sessionId,
      completionSeconds,
      previousLearningStatus: prevStatus,
    });

    this.sessionRepo.finalizeSessionTransaction({
      sessionId,
      userId,
      lessonId: session.lessonId,
      courseId: session.courseId,
      learningPathId: learningPath?.id ?? null,
      idempotencyKey: input.idempotencyKey,
      completionSeconds,
      gradedItems,
      summary,
    });

    let outcome: GamificationEventOutcomeDTO | null = null;
    if (this.gamification) {
      const updatedSession = this.sessionRepo.findSessionById(sessionId);
      outcome = this.gamification.eventProcessor.processSessionCompleted({
        userId,
        sessionId,
        lessonId: session.lessonId,
        courseId: session.courseId,
        accuracyRate: summary.accuracyRate,
        achievedStatus: summary.achievedLearningStatus,
        previousStatus: prevStatus,
        isPracticeMode: Boolean(updatedSession?.isPracticeMode),
        hasPendingManualReview: summary.hasPendingManualReview,
      });
    }

    return this.getSessionPlayer(userId, sessionId, outcome);
  }
}
