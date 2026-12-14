import crypto from 'node:crypto';
import { summarizeSessionScores } from '../../shared/scoringEngine.ts';
import type {
  FeedbackMode,
  GradingResultDTO,
  LearningStatus,
  LessonSessionDTO,
  ManualReviewStatus,
  P4RewardHookPayload,
  SessionAnswerDTO,
  SessionResultDTO,
  SessionState,
  StudentAnswerPayload,
} from '../../shared/types.ts';
import type { EduQuestDatabase } from '../db/database.ts';

interface LessonSessionRow {
  id: string;
  user_id: string;
  lesson_id: string;
  course_id: string;
  attempt_number: number;
  feedback_mode: FeedbackMode;
  state: SessionState;
  is_practice_mode?: number;
  current_question_index: number;
  idempotency_key: string | null;
  started_at: string;
  last_saved_at: string;
  submitted_at: string | null;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

interface SessionAnswerRow {
  id: string;
  session_id: string;
  activity_question_id: string;
  question_id: string;
  question_version_id: string;
  answer_json: string | null;
  is_answered: number;
  answered_at: string | null;
  updated_at: string;
}

interface GradingResultRow {
  id: string;
  session_id: string;
  session_answer_id: string;
  activity_question_id: string;
  question_id: string;
  question_version_id: string;
  is_correct: number;
  partial_ratio: number;
  awarded_score: number;
  max_score: number;
  manual_review_status: ManualReviewStatus;
  diagnostic_code: string;
  diagnostic_message: string;
  feedback_json: string;
  teacher_comment: string | null;
  reviewed_by_user_id: string | null;
  graded_at: string;
}

interface SessionResultRow {
  id: string;
  session_id: string;
  total_score: number;
  max_score: number;
  correct_count: number;
  partial_count: number;
  incorrect_count: number;
  unanswered_count: number;
  accuracy_rate: number;
  completion_seconds: number;
  has_pending_manual_review: number;
  achieved_learning_status: LearningStatus;
  p4_reward_payload_json: string;
  graded_at: string;
}

function safeJsonParse<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function mapSession(row: LessonSessionRow): LessonSessionDTO {
  return {
    id: row.id,
    userId: row.user_id,
    lessonId: row.lesson_id,
    courseId: row.course_id,
    attemptNumber: row.attempt_number,
    feedbackMode: row.feedback_mode,
    state: row.state,
    isPracticeMode: (row.is_practice_mode ?? 0) === 1,
    currentQuestionIndex: row.current_question_index,
    startedAt: row.started_at,
    lastSavedAt: row.last_saved_at,
    submittedAt: row.submitted_at,
    completedAt: row.completed_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapAnswer(row: SessionAnswerRow): SessionAnswerDTO {
  return {
    id: row.id,
    sessionId: row.session_id,
    activityQuestionId: row.activity_question_id,
    questionId: row.question_id,
    questionVersionId: row.question_version_id,
    answer: safeJsonParse<StudentAnswerPayload | null>(row.answer_json, null),
    isAnswered: row.is_answered === 1,
    answeredAt: row.answered_at,
    updatedAt: row.updated_at,
  };
}

function mapGradingResult(row: GradingResultRow): GradingResultDTO {
  const feedback = safeJsonParse<GradingResultDTO['feedback']>(row.feedback_json, {
    correctFeedback: '',
    incorrectFeedback: '',
    detailedSteps: [],
    scientificReference: '',
    relatedConcepts: [],
    reviewRecommendation: '',
    verdictLabel: '',
    teacherComment: row.teacher_comment,
  });
  return {
    id: row.id,
    sessionId: row.session_id,
    sessionAnswerId: row.session_answer_id,
    activityQuestionId: row.activity_question_id,
    questionId: row.question_id,
    questionVersionId: row.question_version_id,
    isCorrect: row.is_correct === 1,
    partialRatio: row.partial_ratio,
    awardedScore: row.awarded_score,
    maxScore: row.max_score,
    manualReviewStatus: row.manual_review_status,
    diagnosticCode: row.diagnostic_code,
    diagnosticMessage: row.diagnostic_message,
    feedback: {
      ...feedback,
      teacherComment: row.teacher_comment ?? feedback.teacherComment ?? null,
    },
    gradedAt: row.graded_at,
  };
}

function mapSessionResult(row: SessionResultRow): SessionResultDTO {
  return {
    id: row.id,
    sessionId: row.session_id,
    totalScore: row.total_score,
    maxScore: row.max_score,
    correctCount: row.correct_count,
    partialCount: row.partial_count,
    incorrectCount: row.incorrect_count,
    unansweredCount: row.unanswered_count,
    accuracyRate: row.accuracy_rate,
    completionSeconds: row.completion_seconds,
    hasPendingManualReview: row.has_pending_manual_review === 1,
    achievedLearningStatus: row.achieved_learning_status,
    p4RewardPayload: safeJsonParse<P4RewardHookPayload>(row.p4_reward_payload_json, {
      lessonId: '',
      courseId: '',
      sessionId: row.session_id,
      accuracyRate: row.accuracy_rate,
      completionSeconds: row.completion_seconds,
      achievedStatus: row.achieved_learning_status,
      isFirstCompletion: false,
      mastered: row.achieved_learning_status === 'MASTERED',
    }),
    gradedAt: row.graded_at,
  };
}

export class SessionRepository {
  private readonly db: EduQuestDatabase;

  constructor(db: EduQuestDatabase) {
    this.db = db;
  }

  findSessionById(sessionId: string): LessonSessionDTO | null {
    const row = this.db
      .prepare('SELECT * FROM lesson_sessions WHERE id = ?')
      .get(sessionId) as LessonSessionRow | undefined;
    return row ? mapSession(row) : null;
  }

  findActiveSession(userId: string, lessonId: string): LessonSessionDTO | null {
    const row = this.db
      .prepare(`
        SELECT * FROM lesson_sessions
        WHERE user_id = ? AND lesson_id = ? AND state IN ('CREATED', 'IN_PROGRESS')
        ORDER BY created_at DESC
        LIMIT 1
      `)
      .get(userId, lessonId) as LessonSessionRow | undefined;
    return row ? mapSession(row) : null;
  }

  findSessionByIdempotencyKey(idempotencyKey: string): LessonSessionDTO | null {
    const row = this.db
      .prepare('SELECT * FROM lesson_sessions WHERE idempotency_key = ?')
      .get(idempotencyKey) as LessonSessionRow | undefined;
    return row ? mapSession(row) : null;
  }

  listSessionsForLesson(userId: string, lessonId: string): LessonSessionDTO[] {
    const rows = this.db
      .prepare(`
        SELECT * FROM lesson_sessions
        WHERE user_id = ? AND lesson_id = ?
        ORDER BY attempt_number DESC
      `)
      .all(userId, lessonId) as unknown as LessonSessionRow[];
    return rows.map(mapSession);
  }

  createSessionWithQuestions(input: {
    userId: string;
    lessonId: string;
    courseId: string;
    feedbackMode: FeedbackMode;
    isPracticeMode?: boolean;
    questions: Array<{
      activityQuestionId: string;
      questionId: string;
      questionVersionId: string;
    }>;
    learningPathId?: string | null;
  }): LessonSessionDTO {
    const now = new Date().toISOString();
    const sessionId = crypto.randomUUID();

    this.db.exec('BEGIN');
    try {
      const attemptRow = this.db
        .prepare('SELECT COALESCE(MAX(attempt_number), 0) AS max_att FROM lesson_sessions WHERE user_id = ? AND lesson_id = ?')
        .get(input.userId, input.lessonId) as { max_att: number };
      const attemptNumber = attemptRow.max_att + 1;

      this.db
        .prepare(`
          INSERT INTO lesson_sessions (
            id, user_id, lesson_id, course_id, attempt_number, feedback_mode, state,
            is_practice_mode, current_question_index, idempotency_key, started_at, last_saved_at,
            submitted_at, completed_at, created_at, updated_at
          )
          VALUES (?, ?, ?, ?, ?, ?, 'IN_PROGRESS', ?, 0, NULL, ?, ?, NULL, NULL, ?, ?)
        `)
        .run(
          sessionId,
          input.userId,
          input.lessonId,
          input.courseId,
          attemptNumber,
          input.feedbackMode,
          input.isPracticeMode ? 1 : 0,
          now,
          now,
          now,
          now,
        );

      const insertAns = this.db.prepare(`
        INSERT INTO session_answers (
          id, session_id, activity_question_id, question_id, question_version_id,
          answer_json, is_answered, answered_at, updated_at
        )
        VALUES (?, ?, ?, ?, ?, NULL, 0, NULL, ?)
      `);
      for (const q of input.questions) {
        insertAns.run(
          crypto.randomUUID(),
          sessionId,
          q.activityQuestionId,
          q.questionId,
          q.questionVersionId,
          now,
        );
      }

      // Mark user_progress as IN_PROGRESS if not already COMPLETED/MASTERED/REVIEW_REQUIRED
      const existingProgress = this.db
        .prepare('SELECT id, status FROM user_progress WHERE user_id = ? AND lesson_id = ?')
        .get(input.userId, input.lessonId) as { id: string; status: LearningStatus } | undefined;
      if (!existingProgress) {
        this.db
          .prepare(`
            INSERT INTO user_progress (
              id, user_id, course_id, learning_path_id, lesson_id, status, completion_percent,
              started_at, last_accessed_at, completed_at, mastered_at, created_at, updated_at
            )
            VALUES (?, ?, ?, ?, ?, 'IN_PROGRESS', 15, ?, ?, NULL, NULL, ?, ?)
          `)
          .run(
            crypto.randomUUID(),
            input.userId,
            input.courseId,
            input.learningPathId ?? null,
            input.lessonId,
            now,
            now,
            now,
            now,
          );
      } else if (existingProgress.status === 'AVAILABLE' || existingProgress.status === 'LOCKED') {
        this.db
          .prepare(`
            UPDATE user_progress
            SET status = 'IN_PROGRESS',
                completion_percent = MAX(completion_percent, 15),
                started_at = COALESCE(started_at, ?),
                last_accessed_at = ?,
                updated_at = ?
            WHERE id = ?
          `)
          .run(now, now, now, existingProgress.id);
      } else {
        this.db
          .prepare('UPDATE user_progress SET last_accessed_at = ?, updated_at = ? WHERE id = ?')
          .run(now, now, existingProgress.id);
      }

      this.db.exec('COMMIT');
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }

    return this.findSessionById(sessionId)!;
  }

  listSessionAnswers(sessionId: string): SessionAnswerDTO[] {
    const rows = this.db
      .prepare('SELECT * FROM session_answers WHERE session_id = ?')
      .all(sessionId) as unknown as SessionAnswerRow[];
    return rows.map(mapAnswer);
  }

  listGradingResults(sessionId: string): GradingResultDTO[] {
    const rows = this.db
      .prepare('SELECT * FROM grading_results WHERE session_id = ?')
      .all(sessionId) as unknown as GradingResultRow[];
    return rows.map(mapGradingResult);
  }

  findSessionResult(sessionId: string): SessionResultDTO | null {
    const row = this.db
      .prepare('SELECT * FROM session_results WHERE session_id = ?')
      .get(sessionId) as SessionResultRow | undefined;
    return row ? mapSessionResult(row) : null;
  }

  upsertSessionAnswer(input: {
    sessionId: string;
    activityQuestionId: string;
    questionId: string;
    questionVersionId: string;
    answer: StudentAnswerPayload | null;
    currentQuestionIndex?: number;
  }): SessionAnswerDTO {
    const now = new Date().toISOString();
    const isAnswered = input.answer !== null ? 1 : 0;
    const answerJson = input.answer !== null ? JSON.stringify(input.answer) : null;

    this.db.exec('BEGIN');
    try {
      const existing = this.db
        .prepare('SELECT id FROM session_answers WHERE session_id = ? AND activity_question_id = ?')
        .get(input.sessionId, input.activityQuestionId) as { id: string } | undefined;

      if (existing) {
        this.db
          .prepare(`
            UPDATE session_answers
            SET answer_json = ?,
                is_answered = ?,
                answered_at = CASE WHEN ? = 1 THEN ? ELSE answered_at END,
                updated_at = ?
            WHERE id = ?
          `)
          .run(answerJson, isAnswered, isAnswered, now, now, existing.id);
      } else {
        this.db
          .prepare(`
            INSERT INTO session_answers (
              id, session_id, activity_question_id, question_id, question_version_id,
              answer_json, is_answered, answered_at, updated_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
          `)
          .run(
            crypto.randomUUID(),
            input.sessionId,
            input.activityQuestionId,
            input.questionId,
            input.questionVersionId,
            answerJson,
            isAnswered,
            isAnswered ? now : null,
            now,
          );
      }

      if (input.currentQuestionIndex !== undefined) {
        this.db
          .prepare(`
            UPDATE lesson_sessions
            SET current_question_index = ?, last_saved_at = ?, updated_at = ?
            WHERE id = ?
          `)
          .run(input.currentQuestionIndex, now, now, input.sessionId);
      } else {
        this.db
          .prepare('UPDATE lesson_sessions SET last_saved_at = ?, updated_at = ? WHERE id = ?')
          .run(now, now, input.sessionId);
      }

      this.db.exec('COMMIT');
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }

    const row = this.db
      .prepare('SELECT * FROM session_answers WHERE session_id = ? AND activity_question_id = ?')
      .get(input.sessionId, input.activityQuestionId) as unknown as SessionAnswerRow;
    return mapAnswer(row);
  }

  saveSingleQuestionGrading(input: {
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
    feedback: GradingResultDTO['feedback'];
  }): GradingResultDTO {
    const now = new Date().toISOString();
    const existing = this.db
      .prepare('SELECT id FROM grading_results WHERE session_id = ? AND activity_question_id = ?')
      .get(input.sessionId, input.activityQuestionId) as { id: string } | undefined;

    if (existing) {
      this.db
        .prepare(`
          UPDATE grading_results
          SET session_answer_id = ?,
              is_correct = ?,
              partial_ratio = ?,
              awarded_score = ?,
              max_score = ?,
              manual_review_status = ?,
              diagnostic_code = ?,
              diagnostic_message = ?,
              feedback_json = ?,
              graded_at = ?
          WHERE id = ?
        `)
        .run(
          input.sessionAnswerId,
          input.isCorrect ? 1 : 0,
          input.partialRatio,
          input.awardedScore,
          input.maxScore,
          input.manualReviewStatus,
          input.diagnosticCode,
          input.diagnosticMessage,
          JSON.stringify(input.feedback),
          now,
          existing.id,
        );
    } else {
      this.db
        .prepare(`
          INSERT INTO grading_results (
            id, session_id, session_answer_id, activity_question_id, question_id, question_version_id,
            is_correct, partial_ratio, awarded_score, max_score, manual_review_status,
            diagnostic_code, diagnostic_message, feedback_json, teacher_comment, reviewed_by_user_id, graded_at
          )
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, ?)
        `)
        .run(
          crypto.randomUUID(),
          input.sessionId,
          input.sessionAnswerId,
          input.activityQuestionId,
          input.questionId,
          input.questionVersionId,
          input.isCorrect ? 1 : 0,
          input.partialRatio,
          input.awardedScore,
          input.maxScore,
          input.manualReviewStatus,
          input.diagnosticCode,
          input.diagnosticMessage,
          JSON.stringify(input.feedback),
          now,
        );
    }

    const row = this.db
      .prepare('SELECT * FROM grading_results WHERE session_id = ? AND activity_question_id = ?')
      .get(input.sessionId, input.activityQuestionId) as unknown as GradingResultRow;
    return mapGradingResult(row);
  }

  getPreviousLessonStatus(userId: string, lessonId: string): LearningStatus | null {
    const row = this.db
      .prepare('SELECT status FROM user_progress WHERE user_id = ? AND lesson_id = ?')
      .get(userId, lessonId) as { status: LearningStatus } | undefined;
    return row?.status ?? null;
  }

  finalizeSessionTransaction(input: {
    sessionId: string;
    userId: string;
    lessonId: string;
    courseId: string;
    learningPathId?: string | null;
    idempotencyKey?: string;
    completionSeconds: number;
    gradedItems: Array<{
      sessionAnswerId: string;
      activityQuestionId: string;
      questionId: string;
      questionVersionId: string;
      isAnswered: boolean;
      isCorrect: boolean;
      partialRatio: number;
      awardedScore: number;
      maxScore: number;
      manualReviewStatus: ManualReviewStatus;
      diagnosticCode: string;
      diagnosticMessage: string;
      feedback: GradingResultDTO['feedback'];
    }>;
    summary: {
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
    };
  }): { session: LessonSessionDTO; result: SessionResultDTO; gradingResults: GradingResultDTO[] } {
    const now = new Date().toISOString();

    this.db.exec('BEGIN');
    try {
      // Idempotent guard inside transaction
      const currentSession = this.db
        .prepare('SELECT * FROM lesson_sessions WHERE id = ?')
        .get(input.sessionId) as LessonSessionRow | undefined;

      if (currentSession && currentSession.state === 'COMPLETED') {
        const existingResult = this.findSessionResult(input.sessionId);
        if (existingResult) {
          this.db.exec('COMMIT');
          return {
            session: mapSession(currentSession),
            result: existingResult,
            gradingResults: this.listGradingResults(input.sessionId),
          };
        }
      }

      for (const item of input.gradedItems) {
        this.saveSingleQuestionGrading({
          sessionId: input.sessionId,
          sessionAnswerId: item.sessionAnswerId,
          activityQuestionId: item.activityQuestionId,
          questionId: item.questionId,
          questionVersionId: item.questionVersionId,
          isCorrect: item.isCorrect,
          partialRatio: item.partialRatio,
          awardedScore: item.awardedScore,
          maxScore: item.maxScore,
          manualReviewStatus: item.manualReviewStatus,
          diagnosticCode: item.diagnosticCode,
          diagnosticMessage: item.diagnosticMessage,
          feedback: item.feedback,
        });
      }

      this.db
        .prepare(`
          INSERT OR REPLACE INTO session_results (
            id, session_id, total_score, max_score, correct_count, partial_count,
            incorrect_count, unanswered_count, accuracy_rate, completion_seconds,
            has_pending_manual_review, achieved_learning_status, p4_reward_payload_json, graded_at
          )
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `)
        .run(
          crypto.randomUUID(),
          input.sessionId,
          input.summary.totalScore,
          input.summary.maxScore,
          input.summary.correctCount,
          input.summary.partialCount,
          input.summary.incorrectCount,
          input.summary.unansweredCount,
          input.summary.accuracyRate,
          input.completionSeconds,
          input.summary.hasPendingManualReview ? 1 : 0,
          input.summary.achievedLearningStatus,
          JSON.stringify(input.summary.p4RewardPayload),
          now,
        );

      this.db
        .prepare(`
          UPDATE lesson_sessions
          SET state = 'COMPLETED',
              idempotency_key = COALESCE(idempotency_key, ?),
              submitted_at = COALESCE(submitted_at, ?),
              completed_at = ?,
              last_saved_at = ?,
              updated_at = ?
          WHERE id = ?
        `)
        .run(input.idempotencyKey ?? null, now, now, now, now, input.sessionId);

      // ProgressAdapter: sync P2 user_progress, lesson_attempts & enrollments
      this.syncP2ProgressFromSession({
        userId: input.userId,
        lessonId: input.lessonId,
        courseId: input.courseId,
        learningPathId: input.learningPathId ?? null,
        sessionId: input.sessionId,
        accuracyRate: input.summary.accuracyRate,
        completionSeconds: input.completionSeconds,
        achievedStatus: input.summary.achievedLearningStatus,
        now,
      });

      this.db.exec('COMMIT');
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }

    return {
      session: this.findSessionById(input.sessionId)!,
      result: this.findSessionResult(input.sessionId)!,
      gradingResults: this.listGradingResults(input.sessionId),
    };
  }

  private syncP2ProgressFromSession(input: {
    userId: string;
    lessonId: string;
    courseId: string;
    learningPathId: string | null;
    sessionId: string;
    accuracyRate: number;
    completionSeconds: number;
    achievedStatus: LearningStatus;
    now: string;
  }): void {
    // Ensure enrollment exists or reactivates
    const existingEnroll = this.db
      .prepare('SELECT id, status FROM enrollments WHERE user_id = ? AND course_id = ?')
      .get(input.userId, input.courseId) as { id: string; status: string } | undefined;
    let enrollmentId = existingEnroll?.id;
    if (!existingEnroll) {
      enrollmentId = crypto.randomUUID();
      this.db
        .prepare(`
          INSERT INTO enrollments (id, user_id, course_id, status, enrolled_at, completed_at, created_at, updated_at)
          VALUES (?, ?, ?, 'ACTIVE', ?, NULL, ?, ?)
        `)
        .run(enrollmentId, input.userId, input.courseId, input.now, input.now, input.now);
    } else if (existingEnroll.status === 'DROPPED') {
      this.db
        .prepare("UPDATE enrollments SET status = 'ACTIVE', updated_at = ? WHERE id = ?")
        .run(input.now, existingEnroll.id);
    }

    const isCompletedOrMastered =
      input.achievedStatus === 'COMPLETED' || input.achievedStatus === 'MASTERED';

    this.db
      .prepare(`
        INSERT INTO lesson_attempts (
          id, user_id, lesson_id, status, duration_seconds, score,
          started_at, finished_at, metadata_json, session_id, accuracy_rate, created_at, updated_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        crypto.randomUUID(),
        input.userId,
        input.lessonId,
        isCompletedOrMastered ? 'COMPLETED' : 'STARTED',
        input.completionSeconds,
        input.accuracyRate,
        input.now,
        input.now,
        JSON.stringify({ sessionId: input.sessionId, accuracyRate: input.accuracyRate }),
        input.sessionId,
        input.accuracyRate,
        input.now,
        input.now,
      );

    const existingProg = this.db
      .prepare('SELECT * FROM user_progress WHERE user_id = ? AND lesson_id = ?')
      .get(input.userId, input.lessonId) as
      | {
          id: string;
          status: LearningStatus;
          completion_percent: number;
          completed_at: string | null;
          mastered_at: string | null;
        }
      | undefined;

    const nextPct = isCompletedOrMastered
      ? 100
      : Math.max(existingProg?.completion_percent ?? 0, Math.min(95, Math.round(input.accuracyRate)));

    if (existingProg) {
      const completedAt = isCompletedOrMastered
        ? existingProg.completed_at ?? input.now
        : existingProg.completed_at;
      const masteredAt =
        input.achievedStatus === 'MASTERED'
          ? existingProg.mastered_at ?? input.now
          : existingProg.mastered_at;

      this.db
        .prepare(`
          UPDATE user_progress
          SET course_id = COALESCE(course_id, ?),
              learning_path_id = COALESCE(learning_path_id, ?),
              status = ?,
              completion_percent = ?,
              started_at = COALESCE(started_at, ?),
              last_accessed_at = ?,
              completed_at = ?,
              mastered_at = ?,
              updated_at = ?
          WHERE id = ?
        `)
        .run(
          input.courseId,
          input.learningPathId,
          input.achievedStatus,
          nextPct,
          input.now,
          input.now,
          completedAt,
          masteredAt,
          input.now,
          existingProg.id,
        );
    } else {
      this.db
        .prepare(`
          INSERT INTO user_progress (
            id, user_id, course_id, learning_path_id, lesson_id, status, completion_percent,
            started_at, last_accessed_at, completed_at, mastered_at, created_at, updated_at
          )
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `)
        .run(
          crypto.randomUUID(),
          input.userId,
          input.courseId,
          input.learningPathId,
          input.lessonId,
          input.achievedStatus,
          nextPct,
          input.now,
          input.now,
          isCompletedOrMastered ? input.now : null,
          input.achievedStatus === 'MASTERED' ? input.now : null,
          input.now,
          input.now,
        );
    }

    const counts = this.db
      .prepare(`
        SELECT
          COUNT(l.id) AS total_lessons,
          SUM(CASE WHEN p.status IN ('COMPLETED', 'MASTERED') THEN 1 ELSE 0 END) AS completed_lessons
        FROM lessons l
        INNER JOIN units u ON u.id = l.unit_id
        LEFT JOIN user_progress p ON p.lesson_id = l.id AND p.user_id = ?
        WHERE u.course_id = ? AND u.publication_status = 'PUBLISHED' AND l.publication_status = 'PUBLISHED' AND l.is_optional = 0
      `)
      .get(input.userId, input.courseId) as {
      total_lessons: number;
      completed_lessons: number | null;
    };

    if (enrollmentId && counts.total_lessons > 0 && (counts.completed_lessons ?? 0) >= counts.total_lessons) {
      this.db
        .prepare("UPDATE enrollments SET status = 'COMPLETED', completed_at = COALESCE(completed_at, ?), updated_at = ? WHERE id = ?")
        .run(input.now, input.now, enrollmentId);
    }
  }

  applyManualGrade(input: {
    gradingResultId: string;
    reviewerUserId: string;
    awardedScore: number;
    teacherComment: string;
  }): {
    gradingResult: GradingResultDTO;
    sessionResult: SessionResultDTO | null;
    sessionMeta: {
      sessionId: string;
      userId: string;
      lessonId: string;
      courseId: string;
      isPracticeMode: boolean;
      previousStatus: LearningStatus | null;
    };
  } | null {
    const row = this.db
      .prepare('SELECT * FROM grading_results WHERE id = ?')
      .get(input.gradingResultId) as GradingResultRow | undefined;
    if (!row) return null;

    const sessionRow = this.db
      .prepare('SELECT * FROM lesson_sessions WHERE id = ?')
      .get(row.session_id) as LessonSessionRow | undefined;
    if (!sessionRow) return null;

    const now = new Date().toISOString();
    const clampedScore = Math.max(0, Math.min(row.max_score, input.awardedScore));
    const partialRatio = row.max_score > 0 ? Number((clampedScore / row.max_score).toFixed(4)) : 0;
    const isCorrect = partialRatio >= 0.6;
    const existingFeedback = safeJsonParse<GradingResultDTO['feedback']>(row.feedback_json, {
      correctFeedback: '',
      incorrectFeedback: '',
      detailedSteps: [],
      scientificReference: '',
      relatedConcepts: [],
      reviewRecommendation: '',
      verdictLabel: '',
    });

    const nextFeedback: GradingResultDTO['feedback'] = {
      ...existingFeedback,
      verdictLabel: isCorrect ? 'Đã chấm: Đạt' : partialRatio > 0 ? 'Đã chấm: Đạt một phần' : 'Đã chấm: Chưa đạt',
      teacherComment: input.teacherComment || null,
    };

    let prevStatusBeforeGrade: LearningStatus | null = null;

    this.db.exec('BEGIN');
    try {
      this.db
        .prepare(`
          UPDATE grading_results
          SET is_correct = ?,
              partial_ratio = ?,
              awarded_score = ?,
              manual_review_status = 'GRADED',
              diagnostic_code = 'MANUALLY_GRADED',
              diagnostic_message = ?,
              feedback_json = ?,
              teacher_comment = ?,
              reviewed_by_user_id = ?,
              graded_at = ?
          WHERE id = ?
        `)
        .run(
          isCorrect ? 1 : 0,
          partialRatio,
          clampedScore,
          input.teacherComment || 'Giáo viên đã hoàn tất chấm bài.',
          JSON.stringify(nextFeedback),
          input.teacherComment || null,
          input.reviewerUserId,
          now,
          row.id,
        );

      const allAnswers = this.listSessionAnswers(sessionRow.id);
      const ansByAq = new Map(allAnswers.map((a) => [a.activityQuestionId, a]));
      const allGrading = this.listGradingResults(sessionRow.id);

      const existingSessionRes = this.findSessionResult(sessionRow.id);
      if (existingSessionRes) {
        const prevStatus = this.getPreviousLessonStatus(sessionRow.user_id, sessionRow.lesson_id);
        prevStatusBeforeGrade = prevStatus;
        const summary = summarizeSessionScores({
          items: allGrading.map((g) => ({
            isAnswered: ansByAq.get(g.activityQuestionId)?.isAnswered ?? true,
            isCorrect: g.isCorrect,
            partialRatio: g.partialRatio,
            awardedScore: g.awardedScore,
            maxScore: g.maxScore,
            manualReviewStatus: g.manualReviewStatus,
          })),
          lessonId: sessionRow.lesson_id,
          courseId: sessionRow.course_id,
          sessionId: sessionRow.id,
          completionSeconds: existingSessionRes.completionSeconds,
          previousLearningStatus: prevStatus,
        });

        this.db
          .prepare(`
            UPDATE session_results
            SET total_score = ?,
                max_score = ?,
                correct_count = ?,
                partial_count = ?,
                incorrect_count = ?,
                unanswered_count = ?,
                accuracy_rate = ?,
                has_pending_manual_review = ?,
                achieved_learning_status = ?,
                p4_reward_payload_json = ?,
                graded_at = ?
            WHERE session_id = ?
          `)
          .run(
            summary.totalScore,
            summary.maxScore,
            summary.correctCount,
            summary.partialCount,
            summary.incorrectCount,
            summary.unansweredCount,
            summary.accuracyRate,
            summary.hasPendingManualReview ? 1 : 0,
            summary.achievedLearningStatus,
            JSON.stringify(summary.p4RewardPayload),
            now,
            sessionRow.id,
          );

        this.syncP2ProgressFromSession({
          userId: sessionRow.user_id,
          lessonId: sessionRow.lesson_id,
          courseId: sessionRow.course_id,
          learningPathId: null,
          sessionId: sessionRow.id,
          accuracyRate: summary.accuracyRate,
          completionSeconds: existingSessionRes.completionSeconds,
          achievedStatus: summary.achievedLearningStatus,
          now,
        });
      }

      this.db.exec('COMMIT');
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }

    const updatedGrading = this.db
      .prepare('SELECT * FROM grading_results WHERE id = ?')
      .get(row.id) as unknown as GradingResultRow;

    return {
      gradingResult: mapGradingResult(updatedGrading),
      sessionResult: this.findSessionResult(sessionRow.id),
      sessionMeta: {
        sessionId: sessionRow.id,
        userId: sessionRow.user_id,
        lessonId: sessionRow.lesson_id,
        courseId: sessionRow.course_id,
        isPracticeMode: sessionRow.is_practice_mode === 1,
        previousStatus: prevStatusBeforeGrade,
      },
    };
  }
}
