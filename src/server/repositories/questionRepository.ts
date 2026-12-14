import crypto from 'node:crypto';
import { DEFAULT_GRADING_RULE } from '../../shared/questionRegistry.ts';
import type {
  FeedbackMode,
  GradingRuleDTO,
  LessonActivityDTO,
  LessonActivityType,
  ManualReviewStatus,
  PaginationMeta,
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
} from '../../shared/types.ts';
import type { EduQuestDatabase } from '../db/database.ts';

interface QuestionRow {
  id: string;
  subject_id: string;
  subject_name?: string;
  subject_slug?: string;
  topic: string;
  difficulty: QuestionDifficulty;
  question_type: QuestionType;
  publication_status: PublicationStatus;
  current_version: number;
  current_version_id: string | null;
  tags_json: string;
  created_by_user_id: string | null;
  created_at: string;
  updated_at: string;
  // Joined from current version
  v_id?: string;
  v_version_number?: number;
  v_publication_status?: PublicationStatus;
  v_content_json?: string;
  v_answer_key_json?: string;
  v_grading_rule_json?: string;
  v_explanation_json?: string;
}

interface QuestionVersionRow {
  id: string;
  question_id: string;
  version_number: number;
  publication_status: PublicationStatus;
  content_json: string;
  answer_key_json: string;
  grading_rule_json: string;
  explanation_json: string;
  change_note: string;
  changed_by_user_id: string | null;
  created_at: string;
}

interface LessonActivityRow {
  id: string;
  lesson_id: string;
  title: string;
  activity_type: LessonActivityType;
  feedback_mode: FeedbackMode;
  instructions_json: string;
  sort_order: number;
  estimated_minutes: number;
  publication_status: PublicationStatus;
  created_at: string;
  updated_at: string;
}

interface ActivityQuestionJoinRow {
  aq_id: string;
  aq_activity_id: string;
  aq_question_id: string;
  aq_question_version_id: string;
  aq_sort_order: number;
  aq_weight_override: number | null;
  aq_is_required: number;
  q_subject_id: string;
  q_topic: string;
  q_difficulty: QuestionDifficulty;
  q_question_type: QuestionType;
  q_publication_status: PublicationStatus;
  q_current_version: number;
  q_tags_json: string;
  q_created_by_user_id: string | null;
  q_created_at: string;
  q_updated_at: string;
  qv_version_number: number;
  qv_content_json: string;
  qv_answer_key_json: string;
  qv_grading_rule_json: string;
  qv_explanation_json: string;
}

export interface PendingManualReviewItemDTO {
  gradingResultId: string;
  sessionId: string;
  lessonId: string;
  lessonTitle: string;
  studentId: string;
  studentName: string;
  studentEmail: string;
  questionId: string;
  questionTopic: string;
  promptBlocks: ScienceBlock[];
  studentAnswerText: string;
  acceptedAnswers: string[];
  requiredKeywords: string[];
  maxScore: number;
  rubricCriteria: GradingRuleDTO['rubricCriteria'];
  manualReviewStatus: ManualReviewStatus;
  gradedAt: string;
}

function safeJsonParse<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function stripAnswerKeyFromQuestion(q: QuestionDTO): QuestionDTO {
  return {
    ...q,
    answerKey: undefined,
    explanation: undefined,
  };
}

export class QuestionRepository {
  private readonly db: EduQuestDatabase;

  constructor(db: EduQuestDatabase) {
    this.db = db;
  }

  private mapQuestionRow(row: QuestionRow, includeSecrets: boolean): QuestionDTO {
    const content = safeJsonParse<QuestionContentPayload>(row.v_content_json, {
      promptBlocks: [],
    });
    const gradingRule = safeJsonParse<GradingRuleDTO>(
      row.v_grading_rule_json,
      DEFAULT_GRADING_RULE,
    );
    const answerKey = includeSecrets
      ? safeJsonParse<QuestionAnswerKey>(row.v_answer_key_json, {})
      : undefined;
    const explanation = includeSecrets
      ? safeJsonParse<QuestionExplanationDTO>(row.v_explanation_json, {
          correctFeedback: '',
          incorrectFeedback: '',
          detailedSteps: [],
          scientificReference: '',
          relatedConcepts: [],
          reviewRecommendation: '',
        })
      : undefined;

    return {
      id: row.id,
      subjectId: row.subject_id,
      subjectName: row.subject_name,
      subjectSlug: row.subject_slug,
      topic: row.topic,
      difficulty: row.difficulty,
      questionType: row.question_type,
      publicationStatus: row.publication_status,
      currentVersion: row.current_version,
      currentVersionId: row.current_version_id ?? row.v_id ?? '',
      tags: safeJsonParse<string[]>(row.tags_json, []),
      content,
      gradingRule,
      answerKey,
      explanation,
      createdByUserId: row.created_by_user_id,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  private insertVersionRecords(input: {
    versionId: string;
    questionId: string;
    versionNumber: number;
    publicationStatus: PublicationStatus;
    questionType: QuestionType;
    content: QuestionContentPayload;
    answerKey: QuestionAnswerKey;
    gradingRule: GradingRuleDTO;
    explanation: QuestionExplanationDTO;
    changeNote: string;
    changedByUserId: string | null;
    now: string;
  }): void {
    this.db
      .prepare(`
        INSERT INTO question_versions (
          id, question_id, version_number, publication_status,
          content_json, answer_key_json, grading_rule_json, explanation_json,
          change_note, changed_by_user_id, created_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        input.versionId,
        input.questionId,
        input.versionNumber,
        input.publicationStatus,
        JSON.stringify(input.content),
        JSON.stringify(input.answerKey),
        JSON.stringify(input.gradingRule),
        JSON.stringify(input.explanation),
        input.changeNote,
        input.changedByUserId,
        input.now,
      );

    // Relational grading_rules row
    this.db
      .prepare(`
        INSERT INTO grading_rules (
          id, question_version_id, max_score, weight, partial_credit_enabled,
          tolerance_abs, tolerance_rel, significant_figures, unit_required, accepted_unit,
          case_sensitive, trim_whitespace, rubric_criteria_json, created_at, updated_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        crypto.randomUUID(),
        input.versionId,
        input.gradingRule.maxScore,
        input.gradingRule.weight,
        input.gradingRule.partialCreditEnabled ? 1 : 0,
        input.gradingRule.toleranceAbs,
        input.gradingRule.toleranceRel,
        input.gradingRule.significantFigures,
        input.gradingRule.unitRequired ? 1 : 0,
        input.gradingRule.acceptedUnit,
        input.gradingRule.caseSensitive ? 1 : 0,
        input.gradingRule.trimWhitespace ? 1 : 0,
        JSON.stringify(input.gradingRule.rubricCriteria ?? []),
        input.now,
        input.now,
      );

    // Relational question_options rows when options exist
    const options = input.content.options ?? [];
    if (options.length > 0) {
      const correctSet = new Set<string>();
      if (input.answerKey.correctOptionId) {
        correctSet.add(input.answerKey.correctOptionId);
      }
      for (const cid of input.answerKey.correctOptionIds ?? []) {
        correctSet.add(cid);
      }
      const insertOpt = this.db.prepare(`
        INSERT INTO question_options (
          id, question_version_id, option_id, option_key, option_text, blocks_json, is_correct, sort_order
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `);
      options.forEach((opt, idx) => {
        insertOpt.run(
          crypto.randomUUID(),
          input.versionId,
          opt.id,
          opt.key,
          opt.text,
          JSON.stringify(opt.blocks ?? []),
          correctSet.has(opt.id) ? 1 : 0,
          idx + 1,
        );
      });
    }
  }

  createQuestion(input: {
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
    createdByUserId: string | null;
  }): QuestionDTO {
    const questionId = crypto.randomUUID();
    const versionId = crypto.randomUUID();
    const now = new Date().toISOString();

    this.db.exec('BEGIN');
    try {
      this.db
        .prepare(`
          INSERT INTO questions (
            id, subject_id, topic, difficulty, question_type,
            publication_status, current_version, current_version_id,
            tags_json, created_by_user_id, created_at, updated_at
          )
          VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?)
        `)
        .run(
          questionId,
          input.subjectId,
          input.topic,
          input.difficulty,
          input.questionType,
          input.publicationStatus,
          versionId,
          JSON.stringify(input.tags),
          input.createdByUserId,
          now,
          now,
        );

      this.insertVersionRecords({
        versionId,
        questionId,
        versionNumber: 1,
        publicationStatus: input.publicationStatus,
        questionType: input.questionType,
        content: input.content,
        answerKey: input.answerKey,
        gradingRule: input.gradingRule,
        explanation: input.explanation,
        changeNote: input.changeNote || 'Khởi tạo câu hỏi',
        changedByUserId: input.createdByUserId,
        now,
      });

      this.db.exec('COMMIT');
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }

    return this.findQuestionById(questionId, true)!;
  }

  updateQuestion(
    questionId: string,
    patch: {
      subjectId?: string;
      topic?: string;
      difficulty?: QuestionDifficulty;
      questionType?: QuestionType;
      publicationStatus?: PublicationStatus;
      tags?: string[];
      content?: QuestionContentPayload;
      answerKey?: QuestionAnswerKey;
      gradingRule?: GradingRuleDTO;
      explanation?: QuestionExplanationDTO;
      changeNote?: string;
      changedByUserId: string | null;
    },
  ): QuestionDTO | null {
    const existing = this.findQuestionById(questionId, true);
    if (!existing) return null;

    const nextVersion = existing.currentVersion + 1;
    const nextVersionId = crypto.randomUUID();
    const now = new Date().toISOString();

    const mergedType = patch.questionType ?? existing.questionType;
    const mergedStatus = patch.publicationStatus ?? existing.publicationStatus;
    const mergedContent = patch.content ?? existing.content;
    const mergedAnswerKey = patch.answerKey ?? existing.answerKey ?? {};
    const mergedRule = patch.gradingRule ?? existing.gradingRule;
    const mergedExplanation = patch.explanation ?? existing.explanation ?? {
      correctFeedback: 'Chính xác.',
      incorrectFeedback: 'Chưa chính xác.',
      detailedSteps: [],
      scientificReference: '',
      relatedConcepts: [],
      reviewRecommendation: '',
    };

    this.db.exec('BEGIN');
    try {
      this.insertVersionRecords({
        versionId: nextVersionId,
        questionId,
        versionNumber: nextVersion,
        publicationStatus: mergedStatus,
        questionType: mergedType,
        content: mergedContent,
        answerKey: mergedAnswerKey,
        gradingRule: mergedRule,
        explanation: mergedExplanation,
        changeNote: patch.changeNote ?? `Cập nhật phiên bản ${nextVersion}`,
        changedByUserId: patch.changedByUserId,
        now,
      });

      this.db
        .prepare(`
          UPDATE questions
          SET subject_id = ?,
              topic = ?,
              difficulty = ?,
              question_type = ?,
              publication_status = ?,
              current_version = ?,
              current_version_id = ?,
              tags_json = ?,
              updated_at = ?
          WHERE id = ?
        `)
        .run(
          patch.subjectId ?? existing.subjectId,
          patch.topic ?? existing.topic,
          patch.difficulty ?? existing.difficulty,
          mergedType,
          mergedStatus,
          nextVersion,
          nextVersionId,
          JSON.stringify(patch.tags ?? existing.tags),
          now,
          questionId,
        );

      this.db.exec('COMMIT');
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }

    return this.findQuestionById(questionId, true);
  }

  transitionQuestionPublication(
    questionId: string,
    targetStatus: PublicationStatus,
  ): QuestionDTO | null {
    const existing = this.findQuestionById(questionId, true);
    if (!existing) return null;
    const now = new Date().toISOString();
    this.db.exec('BEGIN');
    try {
      this.db
        .prepare('UPDATE questions SET publication_status = ?, updated_at = ? WHERE id = ?')
        .run(targetStatus, now, questionId);
      if (existing.currentVersionId) {
        this.db
          .prepare('UPDATE question_versions SET publication_status = ? WHERE id = ?')
          .run(targetStatus, existing.currentVersionId);
      }
      this.db.exec('COMMIT');
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
    return this.findQuestionById(questionId, true);
  }

  findQuestionById(questionId: string, includeSecrets = true): QuestionDTO | null {
    const row = this.db
      .prepare(`
        SELECT
          q.*,
          s.name AS subject_name,
          s.slug AS subject_slug,
          qv.id AS v_id,
          qv.version_number AS v_version_number,
          qv.publication_status AS v_publication_status,
          qv.content_json AS v_content_json,
          qv.answer_key_json AS v_answer_key_json,
          qv.grading_rule_json AS v_grading_rule_json,
          qv.explanation_json AS v_explanation_json
        FROM questions q
        INNER JOIN subjects s ON s.id = q.subject_id
        LEFT JOIN question_versions qv ON qv.id = q.current_version_id
        WHERE q.id = ?
      `)
      .get(questionId) as QuestionRow | undefined;
    return row ? this.mapQuestionRow(row, includeSecrets) : null;
  }

  findQuestionVersionById(versionId: string): (QuestionVersionDTO & { questionType: QuestionType }) | null {
    const row = this.db
      .prepare(`
        SELECT qv.*, q.question_type
        FROM question_versions qv
        INNER JOIN questions q ON q.id = qv.question_id
        WHERE qv.id = ?
      `)
      .get(versionId) as (QuestionVersionRow & { question_type: QuestionType }) | undefined;
    if (!row) return null;
    return {
      id: row.id,
      questionId: row.question_id,
      questionType: row.question_type,
      versionNumber: row.version_number,
      publicationStatus: row.publication_status,
      content: safeJsonParse<QuestionContentPayload>(row.content_json, { promptBlocks: [] }),
      answerKey: safeJsonParse<QuestionAnswerKey>(row.answer_key_json, {}),
      gradingRule: safeJsonParse<GradingRuleDTO>(row.grading_rule_json, DEFAULT_GRADING_RULE),
      explanation: safeJsonParse<QuestionExplanationDTO>(row.explanation_json, {
        correctFeedback: '',
        incorrectFeedback: '',
        detailedSteps: [],
        scientificReference: '',
        relatedConcepts: [],
        reviewRecommendation: '',
      }),
      changeNote: row.change_note,
      changedByUserId: row.changed_by_user_id,
      createdAt: row.created_at,
    };
  }

  listQuestionVersions(questionId: string): QuestionVersionDTO[] {
    const rows = this.db
      .prepare('SELECT * FROM question_versions WHERE question_id = ? ORDER BY version_number DESC')
      .all(questionId) as unknown as QuestionVersionRow[];
    return rows.map((row) => ({
      id: row.id,
      questionId: row.question_id,
      versionNumber: row.version_number,
      publicationStatus: row.publication_status,
      content: safeJsonParse<QuestionContentPayload>(row.content_json, { promptBlocks: [] }),
      answerKey: safeJsonParse<QuestionAnswerKey>(row.answer_key_json, {}),
      gradingRule: safeJsonParse<GradingRuleDTO>(row.grading_rule_json, DEFAULT_GRADING_RULE),
      explanation: safeJsonParse<QuestionExplanationDTO>(row.explanation_json, {
        correctFeedback: '',
        incorrectFeedback: '',
        detailedSteps: [],
        scientificReference: '',
        relatedConcepts: [],
        reviewRecommendation: '',
      }),
      changeNote: row.change_note,
      changedByUserId: row.changed_by_user_id,
      createdAt: row.created_at,
    }));
  }

  listQuestionsPaginated(filters: {
    subjectId?: string;
    questionType?: QuestionType;
    difficulty?: QuestionDifficulty;
    publicationStatus?: PublicationStatus;
    search?: string;
    page?: number;
    limit?: number;
  }): { questions: QuestionDTO[]; pagination: PaginationMeta } {
    const page = Math.max(1, filters.page ?? 1);
    const limit = Math.min(100, Math.max(1, filters.limit ?? 25));
    const offset = (page - 1) * limit;

    const conditions: string[] = ['1=1'];
    const params: Array<string | number> = [];

    if (filters.subjectId) {
      conditions.push('q.subject_id = ?');
      params.push(filters.subjectId);
    }
    if (filters.questionType) {
      conditions.push('q.question_type = ?');
      params.push(filters.questionType);
    }
    if (filters.difficulty) {
      conditions.push('q.difficulty = ?');
      params.push(filters.difficulty);
    }
    if (filters.publicationStatus) {
      conditions.push('q.publication_status = ?');
      params.push(filters.publicationStatus);
    }
    if (filters.search?.trim()) {
      conditions.push('(LOWER(q.topic) LIKE ? OR LOWER(qv.content_json) LIKE ?)');
      const pat = `%${filters.search.trim().toLowerCase()}%`;
      params.push(pat, pat);
    }

    const whereSql = conditions.join(' AND ');
    const countRow = this.db
      .prepare(`
        SELECT COUNT(*) AS total
        FROM questions q
        LEFT JOIN question_versions qv ON qv.id = q.current_version_id
        WHERE ${whereSql}
      `)
      .get(...params) as { total: number };

    const rows = this.db
      .prepare(`
        SELECT
          q.*,
          s.name AS subject_name,
          s.slug AS subject_slug,
          qv.id AS v_id,
          qv.version_number AS v_version_number,
          qv.publication_status AS v_publication_status,
          qv.content_json AS v_content_json,
          qv.answer_key_json AS v_answer_key_json,
          qv.grading_rule_json AS v_grading_rule_json,
          qv.explanation_json AS v_explanation_json
        FROM questions q
        INNER JOIN subjects s ON s.id = q.subject_id
        LEFT JOIN question_versions qv ON qv.id = q.current_version_id
        WHERE ${whereSql}
        ORDER BY q.updated_at DESC
        LIMIT ? OFFSET ?
      `)
      .all(...params, limit, offset) as unknown as QuestionRow[];

    const total = countRow.total;
    return {
      questions: rows.map((r) => this.mapQuestionRow(r, true)),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }

  // ============================================================================
  // LESSON ACTIVITIES & BOUND QUESTIONS
  // ============================================================================

  createLessonActivity(input: {
    lessonId: string;
    title: string;
    activityType: LessonActivityType;
    feedbackMode: FeedbackMode;
    instructions: ScienceBlock[];
    sortOrder: number;
    estimatedMinutes: number;
    publicationStatus: PublicationStatus;
  }): LessonActivityDTO {
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    this.db
      .prepare(`
        INSERT INTO lesson_activities (
          id, lesson_id, title, activity_type, feedback_mode,
          instructions_json, sort_order, estimated_minutes, publication_status, created_at, updated_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        id,
        input.lessonId,
        input.title,
        input.activityType,
        input.feedbackMode,
        JSON.stringify(input.instructions ?? []),
        input.sortOrder,
        input.estimatedMinutes,
        input.publicationStatus,
        now,
        now,
      );
    return this.findActivityById(id, true)!;
  }

  findActivityById(activityId: string, includeSecrets = true): LessonActivityDTO | null {
    const row = this.db
      .prepare('SELECT * FROM lesson_activities WHERE id = ?')
      .get(activityId) as LessonActivityRow | undefined;
    if (!row) return null;
    const questionsMap = this.getQuestionsForActivities([row.id], includeSecrets);
    return {
      id: row.id,
      lessonId: row.lesson_id,
      title: row.title,
      activityType: row.activity_type,
      feedbackMode: row.feedback_mode,
      instructions: safeJsonParse<ScienceBlock[]>(row.instructions_json, []),
      sortOrder: row.sort_order,
      estimatedMinutes: row.estimated_minutes,
      publicationStatus: row.publication_status,
      questions: questionsMap.get(row.id) ?? [],
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  transitionActivityPublication(
    activityId: string,
    targetStatus: PublicationStatus,
  ): LessonActivityDTO | null {
    const existing = this.findActivityById(activityId, true);
    if (!existing) return null;
    const now = new Date().toISOString();
    this.db
      .prepare('UPDATE lesson_activities SET publication_status = ?, updated_at = ? WHERE id = ?')
      .run(targetStatus, now, activityId);
    return this.findActivityById(activityId, true);
  }

  listActivitiesForLesson(
    lessonId: string,
    options: { includeUnpublished?: boolean; includeSecrets?: boolean } = {},
  ): LessonActivityDTO[] {
    const { includeUnpublished = false, includeSecrets = false } = options;
    const rows = this.db
      .prepare(`
        SELECT * FROM lesson_activities
        WHERE lesson_id = ?
        ${includeUnpublished ? '' : "AND publication_status = 'PUBLISHED'"}
        ORDER BY sort_order ASC, created_at ASC
      `)
      .all(lessonId) as unknown as LessonActivityRow[];

    if (rows.length === 0) return [];
    const questionsMap = this.getQuestionsForActivities(
      rows.map((r) => r.id),
      includeSecrets,
    );

    return rows.map((row) => ({
      id: row.id,
      lessonId: row.lesson_id,
      title: row.title,
      activityType: row.activity_type,
      feedbackMode: row.feedback_mode,
      instructions: safeJsonParse<ScienceBlock[]>(row.instructions_json, []),
      sortOrder: row.sort_order,
      estimatedMinutes: row.estimated_minutes,
      publicationStatus: row.publication_status,
      questions: questionsMap.get(row.id) ?? [],
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }));
  }

  private getQuestionsForActivities(
    activityIds: string[],
    includeSecrets: boolean,
  ): Map<string, NonNullable<LessonActivityDTO['questions']>> {
    const result = new Map<string, NonNullable<LessonActivityDTO['questions']>>();
    if (activityIds.length === 0) return result;
    const placeholders = activityIds.map(() => '?').join(', ');

    const rows = this.db
      .prepare(`
        SELECT
          aq.id AS aq_id,
          aq.activity_id AS aq_activity_id,
          aq.question_id AS aq_question_id,
          aq.question_version_id AS aq_question_version_id,
          aq.sort_order AS aq_sort_order,
          aq.weight_override AS aq_weight_override,
          aq.is_required AS aq_is_required,
          q.subject_id AS q_subject_id,
          q.topic AS q_topic,
          q.difficulty AS q_difficulty,
          q.question_type AS q_question_type,
          q.publication_status AS q_publication_status,
          q.current_version AS q_current_version,
          q.tags_json AS q_tags_json,
          q.created_by_user_id AS q_created_by_user_id,
          q.created_at AS q_created_at,
          q.updated_at AS q_updated_at,
          qv.version_number AS qv_version_number,
          qv.content_json AS qv_content_json,
          qv.answer_key_json AS qv_answer_key_json,
          qv.grading_rule_json AS qv_grading_rule_json,
          qv.explanation_json AS qv_explanation_json
        FROM activity_questions aq
        INNER JOIN questions q ON q.id = aq.question_id
        INNER JOIN question_versions qv ON qv.id = aq.question_version_id
        WHERE aq.activity_id IN (${placeholders})
        ORDER BY aq.sort_order ASC
      `)
      .all(...activityIds) as unknown as ActivityQuestionJoinRow[];

    for (const r of rows) {
      const list = result.get(r.aq_activity_id) ?? [];
      const content = safeJsonParse<QuestionContentPayload>(r.qv_content_json, {
        promptBlocks: [],
      });
      const gradingRule = safeJsonParse<GradingRuleDTO>(
        r.qv_grading_rule_json,
        DEFAULT_GRADING_RULE,
      );
      const question: QuestionDTO = {
        id: r.aq_question_id,
        subjectId: r.q_subject_id,
        topic: r.q_topic,
        difficulty: r.q_difficulty,
        questionType: r.q_question_type,
        publicationStatus: r.q_publication_status,
        currentVersion: r.qv_version_number,
        currentVersionId: r.aq_question_version_id,
        tags: safeJsonParse<string[]>(r.q_tags_json, []),
        content,
        gradingRule,
        answerKey: includeSecrets
          ? safeJsonParse<QuestionAnswerKey>(r.qv_answer_key_json, {})
          : undefined,
        explanation: includeSecrets
          ? safeJsonParse<QuestionExplanationDTO>(r.qv_explanation_json, {
              correctFeedback: '',
              incorrectFeedback: '',
              detailedSteps: [],
              scientificReference: '',
              relatedConcepts: [],
              reviewRecommendation: '',
            })
          : undefined,
        createdByUserId: r.q_created_by_user_id,
        createdAt: r.q_created_at,
        updatedAt: r.q_updated_at,
      };
      list.push({
        activityQuestionId: r.aq_id,
        questionId: r.aq_question_id,
        questionVersionId: r.aq_question_version_id,
        sortOrder: r.aq_sort_order,
        weightOverride: r.aq_weight_override,
        isRequired: r.aq_is_required === 1,
        question,
      });
      result.set(r.aq_activity_id, list);
    }

    return result;
  }

  attachQuestionToActivity(input: {
    activityId: string;
    questionId: string;
    questionVersionId: string;
    sortOrder?: number;
    weightOverride?: number | null;
    isRequired: boolean;
  }): { activityQuestionId: string; sortOrder: number } {
    const maxRow = this.db
      .prepare('SELECT COALESCE(MAX(sort_order), 0) AS max_order FROM activity_questions WHERE activity_id = ?')
      .get(input.activityId) as { max_order: number };
    const sortOrder = input.sortOrder ?? maxRow.max_order + 1;
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    this.db
      .prepare(`
        INSERT INTO activity_questions (
          id, activity_id, question_id, question_version_id, sort_order, weight_override, is_required, created_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        id,
        input.activityId,
        input.questionId,
        input.questionVersionId,
        sortOrder,
        input.weightOverride ?? null,
        input.isRequired ? 1 : 0,
        now,
      );
    return { activityQuestionId: id, sortOrder };
  }

  countSessionReferencesForActivityQuestion(activityQuestionId: string): number {
    const row = this.db
      .prepare('SELECT COUNT(*) AS cnt FROM session_answers WHERE activity_question_id = ?')
      .get(activityQuestionId) as { cnt: number };
    return row.cnt;
  }

  removeQuestionFromActivity(activityQuestionId: string): boolean {
    const info = this.db
      .prepare('DELETE FROM activity_questions WHERE id = ?')
      .run(activityQuestionId);
    return Number(info.changes) > 0;
  }

  getInteractiveLessonStatsForCourse(lessonIds: string[]): Map<string, { activityCount: number; questionCount: number }> {
    const out = new Map<string, { activityCount: number; questionCount: number }>();
    if (lessonIds.length === 0) return out;
    const placeholders = lessonIds.map(() => '?').join(', ');
    const rows = this.db
      .prepare(`
        SELECT
          la.lesson_id,
          COUNT(DISTINCT la.id) AS activity_count,
          COUNT(aq.id) AS question_count
        FROM lesson_activities la
        LEFT JOIN activity_questions aq ON aq.activity_id = la.id
        WHERE la.lesson_id IN (${placeholders})
          AND la.publication_status = 'PUBLISHED'
        GROUP BY la.lesson_id
      `)
      .all(...lessonIds) as unknown as Array<{
      lesson_id: string;
      activity_count: number;
      question_count: number;
    }>;

    for (const r of rows) {
      out.set(r.lesson_id, {
        activityCount: r.activity_count,
        questionCount: r.question_count,
      });
    }
    return out;
  }

  listPendingManualReviews(): PendingManualReviewItemDTO[] {
    const rows = this.db
      .prepare(`
        SELECT
          gr.id AS grading_result_id,
          gr.session_id,
          ls.lesson_id,
          l.title AS lesson_title,
          ls.user_id AS student_id,
          COALESCE(up.display_name, u.email) AS student_name,
          u.email AS student_email,
          gr.question_id,
          q.topic AS question_topic,
          qv.content_json,
          qv.answer_key_json,
          qv.grading_rule_json,
          sa.answer_json,
          gr.max_score,
          gr.manual_review_status,
          gr.graded_at
        FROM grading_results gr
        INNER JOIN lesson_sessions ls ON ls.id = gr.session_id
        INNER JOIN lessons l ON l.id = ls.lesson_id
        INNER JOIN users u ON u.id = ls.user_id
        LEFT JOIN user_profiles up ON up.user_id = u.id
        INNER JOIN questions q ON q.id = gr.question_id
        INNER JOIN question_versions qv ON qv.id = gr.question_version_id
        INNER JOIN session_answers sa ON sa.id = gr.session_answer_id
        WHERE gr.manual_review_status = 'PENDING'
        ORDER BY gr.graded_at ASC
        LIMIT 100
      `)
      .all() as unknown as Array<{
      grading_result_id: string;
      session_id: string;
      lesson_id: string;
      lesson_title: string;
      student_id: string;
      student_name: string;
      student_email: string;
      question_id: string;
      question_topic: string;
      content_json: string;
      answer_key_json: string;
      grading_rule_json: string;
      answer_json: string | null;
      max_score: number;
      manual_review_status: ManualReviewStatus;
      graded_at: string;
    }>;

    return rows.map((r) => {
      const content = safeJsonParse<QuestionContentPayload>(r.content_json, { promptBlocks: [] });
      const answerKey = safeJsonParse<QuestionAnswerKey>(r.answer_key_json, {});
      const gradingRule = safeJsonParse<GradingRuleDTO>(r.grading_rule_json, DEFAULT_GRADING_RULE);
      const ans = safeJsonParse<StudentAnswerPayload | null>(r.answer_json, null);
      const studentAnswerText =
        ans && ans.type === 'SHORT_WRITTEN_ANSWER' ? ans.text : JSON.stringify(ans ?? '');

      return {
        gradingResultId: r.grading_result_id,
        sessionId: r.session_id,
        lessonId: r.lesson_id,
        lessonTitle: r.lesson_title,
        studentId: r.student_id,
        studentName: r.student_name,
        studentEmail: r.student_email,
        questionId: r.question_id,
        questionTopic: r.question_topic,
        promptBlocks: content.promptBlocks,
        studentAnswerText,
        acceptedAnswers: answerKey.shortAnswer?.acceptedAnswers ?? [],
        requiredKeywords: answerKey.shortAnswer?.requiredKeywords ?? [],
        maxScore: r.max_score,
        rubricCriteria: gradingRule.rubricCriteria ?? [],
        manualReviewStatus: r.manual_review_status,
        gradedAt: r.graded_at,
      };
    });
  }
}
