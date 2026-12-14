import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { serverConfig } from '../config.ts';

export type EduQuestDatabase = DatabaseSync;

export function openDatabase(dbPath: string = serverConfig.dbPath): EduQuestDatabase {
  if (dbPath !== ':memory:') {
    const dir = path.dirname(dbPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }

  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA foreign_keys = ON;');
  if (dbPath !== ':memory:') {
    db.exec('PRAGMA journal_mode = WAL;');
  }
  runMigrations(db);
  return db;
}

function getTableColumns(db: EduQuestDatabase, tableName: string): Set<string> {
  const rows = db.prepare(`PRAGMA table_info(${tableName})`).all() as Array<{ name: string }>;
  return new Set(rows.map((r) => r.name));
}

function addColumnIfMissing(
  db: EduQuestDatabase,
  tableName: string,
  columnName: string,
  columnSql: string,
): void {
  const cols = getTableColumns(db, tableName);
  if (!cols.has(columnName)) {
    db.exec(`ALTER TABLE ${tableName} ADD COLUMN ${columnName} ${columnSql};`);
  }
}

export function runMigrations(db: EduQuestDatabase): void {
  // Migration 1: Core P1 Schema
  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      applied_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT,
      firebase_uid TEXT UNIQUE,
      role TEXT NOT NULL CHECK (role IN ('STUDENT', 'TEACHER', 'ADMIN')),
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS user_profiles (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
      display_name TEXT NOT NULL,
      avatar_url TEXT,
      grade_level TEXT NOT NULL DEFAULT 'Lớp 10',
      learning_goal TEXT NOT NULL DEFAULT '',
      bio TEXT NOT NULL DEFAULT '',
      preferred_theme TEXT NOT NULL DEFAULT 'light' CHECK (preferred_theme IN ('light', 'dark', 'system')),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS subjects (
      id TEXT PRIMARY KEY,
      slug TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      code TEXT NOT NULL UNIQUE,
      description TEXT NOT NULL,
      accent_color TEXT NOT NULL,
      icon_key TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0,
      is_published INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS courses (
      id TEXT PRIMARY KEY,
      subject_id TEXT NOT NULL REFERENCES subjects(id) ON DELETE RESTRICT,
      slug TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      difficulty TEXT NOT NULL CHECK (difficulty IN ('HIGH_SCHOOL', 'ADVANCED', 'SPECIALIZED')),
      grade_tag TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0,
      is_published INTEGER NOT NULL DEFAULT 1,
      is_demo_content INTEGER NOT NULL DEFAULT 1,
      metadata_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS units (
      id TEXT PRIMARY KEY,
      course_id TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 0,
      is_published INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      UNIQUE (course_id, sort_order)
    );

    CREATE TABLE IF NOT EXISTS lessons (
      id TEXT PRIMARY KEY,
      unit_id TEXT NOT NULL REFERENCES units(id) ON DELETE CASCADE,
      slug TEXT NOT NULL,
      title TEXT NOT NULL,
      summary TEXT NOT NULL DEFAULT '',
      lesson_type TEXT NOT NULL DEFAULT 'CONCEPT',
      estimated_minutes INTEGER NOT NULL DEFAULT 15,
      sort_order INTEGER NOT NULL DEFAULT 0,
      is_published INTEGER NOT NULL DEFAULT 1,
      extensible_config_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      UNIQUE (unit_id, sort_order),
      UNIQUE (unit_id, slug)
    );

    CREATE TABLE IF NOT EXISTS enrollments (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      course_id TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
      status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'COMPLETED', 'DROPPED')),
      enrolled_at TEXT NOT NULL,
      completed_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      UNIQUE (user_id, course_id)
    );

    CREATE TABLE IF NOT EXISTS user_progress (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      lesson_id TEXT NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
      status TEXT NOT NULL DEFAULT 'NOT_STARTED' CHECK (status IN ('NOT_STARTED', 'IN_PROGRESS', 'COMPLETED')),
      completion_percent INTEGER NOT NULL DEFAULT 0 CHECK (completion_percent >= 0 AND completion_percent <= 100),
      last_accessed_at TEXT NOT NULL,
      completed_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      UNIQUE (user_id, lesson_id)
    );

    CREATE TABLE IF NOT EXISTS lesson_attempts (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      lesson_id TEXT NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
      status TEXT NOT NULL CHECK (status IN ('STARTED', 'COMPLETED', 'ABANDONED')),
      duration_seconds INTEGER NOT NULL DEFAULT 0,
      score REAL,
      started_at TEXT NOT NULL,
      finished_at TEXT,
      metadata_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
    CREATE INDEX IF NOT EXISTS idx_courses_subject_id ON courses(subject_id);
    CREATE INDEX IF NOT EXISTS idx_courses_difficulty ON courses(difficulty);
    CREATE INDEX IF NOT EXISTS idx_units_course_id ON units(course_id, sort_order);
    CREATE INDEX IF NOT EXISTS idx_lessons_unit_id ON lessons(unit_id, sort_order);
    CREATE INDEX IF NOT EXISTS idx_enrollments_user_id ON enrollments(user_id);
    CREATE INDEX IF NOT EXISTS idx_enrollments_course_id ON enrollments(course_id);
    CREATE INDEX IF NOT EXISTS idx_progress_user_id ON user_progress(user_id);
    CREATE INDEX IF NOT EXISTS idx_progress_lesson_id ON user_progress(lesson_id);
    CREATE INDEX IF NOT EXISTS idx_attempts_user_lesson ON lesson_attempts(user_id, lesson_id);

    INSERT OR IGNORE INTO schema_migrations (version, name, applied_at)
    VALUES (1, '001_eduquest_p1_core_schema', datetime('now'));
  `);

  // Migration 2: EduQuest P2 — Learning Path & Subject System
  const hasV2 = db
    .prepare('SELECT 1 AS applied FROM schema_migrations WHERE version = 2')
    .get() as { applied: number } | undefined;

  if (!hasV2) {
    db.exec('PRAGMA foreign_keys = OFF;');
    db.exec('BEGIN');
    try {
      // 1. Create Section & Course metadata tables first (referenced by lessons)
      db.exec(`
        CREATE TABLE IF NOT EXISTS sections (
          id TEXT PRIMARY KEY,
          unit_id TEXT NOT NULL REFERENCES units(id) ON DELETE CASCADE,
          title TEXT NOT NULL,
          description TEXT NOT NULL DEFAULT '',
          sort_order INTEGER NOT NULL DEFAULT 0,
          publication_status TEXT NOT NULL DEFAULT 'PUBLISHED' CHECK (publication_status IN ('DRAFT', 'REVIEW', 'PUBLISHED', 'ARCHIVED')),
          is_published INTEGER NOT NULL DEFAULT 1,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          UNIQUE (unit_id, sort_order)
        );

        CREATE TABLE IF NOT EXISTS course_tags (
          id TEXT PRIMARY KEY,
          course_id TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
          tag TEXT NOT NULL,
          slug TEXT NOT NULL,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          UNIQUE (course_id, slug)
        );

        CREATE TABLE IF NOT EXISTS course_requirements (
          id TEXT PRIMARY KEY,
          course_id TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
          required_course_id TEXT REFERENCES courses(id) ON DELETE SET NULL,
          requirement_text TEXT NOT NULL,
          sort_order INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS learning_paths (
          id TEXT PRIMARY KEY,
          course_id TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
          title TEXT NOT NULL,
          slug TEXT NOT NULL,
          description TEXT NOT NULL DEFAULT '',
          is_default INTEGER NOT NULL DEFAULT 1,
          publication_status TEXT NOT NULL DEFAULT 'PUBLISHED' CHECK (publication_status IN ('DRAFT', 'REVIEW', 'PUBLISHED', 'ARCHIVED')),
          version INTEGER NOT NULL DEFAULT 1,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          UNIQUE (course_id, slug)
        );

        CREATE TABLE IF NOT EXISTS learning_path_nodes (
          id TEXT PRIMARY KEY,
          learning_path_id TEXT NOT NULL REFERENCES learning_paths(id) ON DELETE CASCADE,
          lesson_id TEXT REFERENCES lessons(id) ON DELETE RESTRICT,
          unit_id TEXT REFERENCES units(id) ON DELETE SET NULL,
          section_id TEXT REFERENCES sections(id) ON DELETE SET NULL,
          node_type TEXT NOT NULL DEFAULT 'CORE_LESSON' CHECK (node_type IN ('CORE_LESSON', 'OPTIONAL_LESSON', 'REVIEW_LESSON', 'CHECKPOINT', 'CHAPTER_ASSESSMENT', 'ADVANCED_BRANCH')),
          title TEXT NOT NULL,
          description TEXT NOT NULL DEFAULT '',
          lane TEXT NOT NULL DEFAULT 'CORE' CHECK (lane IN ('CORE', 'BRANCH_LEFT', 'BRANCH_RIGHT')),
          tier_index INTEGER NOT NULL DEFAULT 0,
          sort_order INTEGER NOT NULL DEFAULT 0,
          is_required INTEGER NOT NULL DEFAULT 1,
          publication_status TEXT NOT NULL DEFAULT 'PUBLISHED' CHECK (publication_status IN ('DRAFT', 'REVIEW', 'PUBLISHED', 'ARCHIVED')),
          metadata_json TEXT NOT NULL DEFAULT '{}',
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS learning_path_edges (
          id TEXT PRIMARY KEY,
          learning_path_id TEXT NOT NULL REFERENCES learning_paths(id) ON DELETE CASCADE,
          source_node_id TEXT NOT NULL REFERENCES learning_path_nodes(id) ON DELETE CASCADE,
          target_node_id TEXT NOT NULL REFERENCES learning_path_nodes(id) ON DELETE CASCADE,
          edge_type TEXT NOT NULL DEFAULT 'SEQUENCE' CHECK (edge_type IN ('SEQUENCE', 'PREREQUISITE', 'BRANCH', 'REVIEW_LINK')),
          min_required_status TEXT NOT NULL DEFAULT 'COMPLETED' CHECK (min_required_status IN ('COMPLETED', 'MASTERED')),
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          CHECK (source_node_id != target_node_id),
          UNIQUE (learning_path_id, source_node_id, target_node_id)
        );

        CREATE TABLE IF NOT EXISTS lesson_prerequisites (
          id TEXT PRIMARY KEY,
          lesson_id TEXT NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
          prerequisite_lesson_id TEXT NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
          required_status TEXT NOT NULL DEFAULT 'COMPLETED' CHECK (required_status IN ('COMPLETED', 'MASTERED')),
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          CHECK (lesson_id != prerequisite_lesson_id),
          UNIQUE (lesson_id, prerequisite_lesson_id)
        );

        CREATE TABLE IF NOT EXISTS content_versions (
          id TEXT PRIMARY KEY,
          entity_type TEXT NOT NULL CHECK (entity_type IN ('SUBJECT', 'COURSE', 'UNIT', 'SECTION', 'LESSON', 'LEARNING_PATH')),
          entity_id TEXT NOT NULL,
          version_number INTEGER NOT NULL,
          publication_status TEXT NOT NULL CHECK (publication_status IN ('DRAFT', 'REVIEW', 'PUBLISHED', 'ARCHIVED')),
          snapshot_json TEXT NOT NULL,
          changed_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
          change_note TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL,
          UNIQUE (entity_type, entity_id, version_number)
        );
      `);

      // 2. Extend existing P1 tables idempotently
      addColumnIfMissing(db, 'subjects', 'cover_image_url', 'TEXT');
      addColumnIfMissing(db, 'subjects', 'theme_config_json', "TEXT NOT NULL DEFAULT '{}'");
      addColumnIfMissing(db, 'subjects', 'publication_status', "TEXT NOT NULL DEFAULT 'PUBLISHED'");

      addColumnIfMissing(db, 'courses', 'cover_image_url', 'TEXT');
      addColumnIfMissing(db, 'courses', 'estimated_minutes', 'INTEGER NOT NULL DEFAULT 180');
      addColumnIfMissing(db, 'courses', 'learning_objectives_json', "TEXT NOT NULL DEFAULT '[]'");
      addColumnIfMissing(db, 'courses', 'publication_status', "TEXT NOT NULL DEFAULT 'PUBLISHED'");

      addColumnIfMissing(db, 'units', 'learning_objectives_json', "TEXT NOT NULL DEFAULT '[]'");
      addColumnIfMissing(db, 'units', 'estimated_minutes', 'INTEGER NOT NULL DEFAULT 60');
      addColumnIfMissing(db, 'units', 'publication_status', "TEXT NOT NULL DEFAULT 'PUBLISHED'");

      addColumnIfMissing(db, 'lessons', 'section_id', 'TEXT REFERENCES sections(id) ON DELETE SET NULL');
      addColumnIfMissing(db, 'lessons', 'learning_objectives_json', "TEXT NOT NULL DEFAULT '[]'");
      addColumnIfMissing(db, 'lessons', 'activity_outline_json', "TEXT NOT NULL DEFAULT '[]'");
      addColumnIfMissing(db, 'lessons', 'is_optional', 'INTEGER NOT NULL DEFAULT 0');
      addColumnIfMissing(db, 'lessons', 'is_review', 'INTEGER NOT NULL DEFAULT 0');
      addColumnIfMissing(db, 'lessons', 'publication_status', "TEXT NOT NULL DEFAULT 'PUBLISHED'");

      // 3. Upgrade user_progress safely for 6-state Learning Status Engine while preserving all P1 rows
      const progressCols = getTableColumns(db, 'user_progress');
      if (!progressCols.has('learning_path_id') || !progressCols.has('mastered_at')) {
        db.exec(`
          CREATE TABLE user_progress_v2 (
            id TEXT PRIMARY KEY,
            user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            course_id TEXT REFERENCES courses(id) ON DELETE SET NULL,
            learning_path_id TEXT REFERENCES learning_paths(id) ON DELETE SET NULL,
            lesson_id TEXT NOT NULL REFERENCES lessons(id) ON DELETE RESTRICT,
            status TEXT NOT NULL DEFAULT 'AVAILABLE' CHECK (status IN ('LOCKED', 'AVAILABLE', 'IN_PROGRESS', 'COMPLETED', 'MASTERED', 'REVIEW_REQUIRED')),
            completion_percent INTEGER NOT NULL DEFAULT 0 CHECK (completion_percent >= 0 AND completion_percent <= 100),
            started_at TEXT,
            last_accessed_at TEXT NOT NULL,
            completed_at TEXT,
            mastered_at TEXT,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL,
            UNIQUE (user_id, lesson_id)
          );

          INSERT INTO user_progress_v2 (
            id, user_id, course_id, learning_path_id, lesson_id, status, completion_percent,
            started_at, last_accessed_at, completed_at, mastered_at, created_at, updated_at
          )
          SELECT
            p.id,
            p.user_id,
            (SELECT u.course_id FROM lessons l INNER JOIN units u ON u.id = l.unit_id WHERE l.id = p.lesson_id),
            NULL,
            p.lesson_id,
            CASE
              WHEN p.status = 'NOT_STARTED' THEN 'AVAILABLE'
              ELSE p.status
            END,
            p.completion_percent,
            CASE WHEN p.status IN ('IN_PROGRESS', 'COMPLETED') THEN p.created_at ELSE NULL END,
            p.last_accessed_at,
            p.completed_at,
            NULL,
            p.created_at,
            p.updated_at
          FROM user_progress p;

          DROP TABLE user_progress;
          ALTER TABLE user_progress_v2 RENAME TO user_progress;
        `);
      }

      // 4. Sync publication_status with P1 is_published on existing rows
      db.exec(`
        UPDATE subjects SET publication_status = CASE WHEN is_published = 1 THEN 'PUBLISHED' ELSE 'DRAFT' END;
        UPDATE courses SET publication_status = CASE WHEN is_published = 1 THEN 'PUBLISHED' ELSE 'DRAFT' END;
        UPDATE units SET publication_status = CASE WHEN is_published = 1 THEN 'PUBLISHED' ELSE 'DRAFT' END;
        UPDATE lessons SET publication_status = CASE WHEN is_published = 1 THEN 'PUBLISHED' ELSE 'DRAFT' END;
      `);

      // 5. Backfill default Section for any existing Unit without sections
      const unitsWithoutSections = db
        .prepare(`
          SELECT u.id, u.is_published, u.publication_status, u.created_at, u.updated_at
          FROM units u
          WHERE NOT EXISTS (SELECT 1 FROM sections s WHERE s.unit_id = u.id)
        `)
        .all() as Array<{
        id: string;
        is_published: number;
        publication_status: string;
        created_at: string;
        updated_at: string;
      }>;

      const insertSectionStmt = db.prepare(`
        INSERT INTO sections (id, unit_id, title, description, sort_order, publication_status, is_published, created_at, updated_at)
        VALUES (?, ?, 'Phần 1: Nội dung trọng tâm', 'Phân mục tổng hợp bài học chính trong chương.', 1, ?, ?, ?, ?)
      `);
      const attachLessonStmt = db.prepare(`
        UPDATE lessons SET section_id = ? WHERE unit_id = ? AND section_id IS NULL
      `);

      for (const u of unitsWithoutSections) {
        const sectionId = crypto.randomUUID();
        insertSectionStmt.run(
          sectionId,
          u.id,
          u.publication_status || 'PUBLISHED',
          u.is_published,
          u.created_at,
          u.updated_at,
        );
        attachLessonStmt.run(sectionId, u.id);
      }

      // 6. P2 Performance Indexes
      db.exec(`
        CREATE INDEX IF NOT EXISTS idx_sections_unit_id ON sections(unit_id, sort_order);
        CREATE INDEX IF NOT EXISTS idx_lessons_section_id ON lessons(section_id, sort_order);
        CREATE INDEX IF NOT EXISTS idx_course_tags_course_id ON course_tags(course_id);
        CREATE INDEX IF NOT EXISTS idx_course_requirements_course_id ON course_requirements(course_id, sort_order);
        CREATE INDEX IF NOT EXISTS idx_learning_paths_course_id ON learning_paths(course_id, is_default);
        CREATE INDEX IF NOT EXISTS idx_lp_nodes_path_tier ON learning_path_nodes(learning_path_id, tier_index, sort_order);
        CREATE INDEX IF NOT EXISTS idx_lp_nodes_lesson_id ON learning_path_nodes(lesson_id);
        CREATE INDEX IF NOT EXISTS idx_lp_edges_path ON learning_path_edges(learning_path_id);
        CREATE INDEX IF NOT EXISTS idx_lp_edges_source ON learning_path_edges(source_node_id);
        CREATE INDEX IF NOT EXISTS idx_lp_edges_target ON learning_path_edges(target_node_id);
        CREATE INDEX IF NOT EXISTS idx_lesson_prereq_lesson ON lesson_prerequisites(lesson_id);
        CREATE INDEX IF NOT EXISTS idx_lesson_prereq_req ON lesson_prerequisites(prerequisite_lesson_id);
        CREATE INDEX IF NOT EXISTS idx_content_versions_entity ON content_versions(entity_type, entity_id, version_number DESC);
        CREATE INDEX IF NOT EXISTS idx_progress_user_id ON user_progress(user_id);
        CREATE INDEX IF NOT EXISTS idx_progress_user_course ON user_progress(user_id, course_id);
        CREATE INDEX IF NOT EXISTS idx_progress_lesson_id ON user_progress(lesson_id);
        CREATE INDEX IF NOT EXISTS idx_subjects_pub_sort ON subjects(publication_status, sort_order);
        CREATE INDEX IF NOT EXISTS idx_courses_pub_sort ON courses(publication_status, sort_order);

        INSERT OR IGNORE INTO schema_migrations (version, name, applied_at)
        VALUES (2, '002_eduquest_p2_learning_path_and_subjects', datetime('now'));
      `);

      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    } finally {
      db.exec('PRAGMA foreign_keys = ON;');
    }
  }

  // Migration 3: EduQuest P3 — Interactive Lesson Engine
  const hasV3 = db
    .prepare('SELECT 1 AS applied FROM schema_migrations WHERE version = 3')
    .get() as { applied: number } | undefined;

  if (!hasV3) {
    db.exec('PRAGMA foreign_keys = OFF;');
    db.exec('BEGIN');
    try {
      db.exec(`
        CREATE TABLE IF NOT EXISTS questions (
          id TEXT PRIMARY KEY,
          subject_id TEXT NOT NULL REFERENCES subjects(id) ON DELETE RESTRICT,
          topic TEXT NOT NULL,
          difficulty TEXT NOT NULL CHECK (difficulty IN ('BASIC', 'APPLICATION', 'ADVANCED_APPLICATION', 'OLYMPIAD', 'SPECIALIZED')),
          question_type TEXT NOT NULL CHECK (question_type IN (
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
            'SHORT_WRITTEN_ANSWER'
          )),
          publication_status TEXT NOT NULL DEFAULT 'DRAFT' CHECK (publication_status IN ('DRAFT', 'REVIEW', 'PUBLISHED', 'ARCHIVED')),
          current_version INTEGER NOT NULL DEFAULT 1,
          current_version_id TEXT,
          tags_json TEXT NOT NULL DEFAULT '[]',
          created_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS question_versions (
          id TEXT PRIMARY KEY,
          question_id TEXT NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
          version_number INTEGER NOT NULL,
          publication_status TEXT NOT NULL CHECK (publication_status IN ('DRAFT', 'REVIEW', 'PUBLISHED', 'ARCHIVED')),
          content_json TEXT NOT NULL,
          answer_key_json TEXT NOT NULL,
          grading_rule_json TEXT NOT NULL,
          explanation_json TEXT NOT NULL,
          change_note TEXT NOT NULL DEFAULT '',
          changed_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
          created_at TEXT NOT NULL,
          UNIQUE (question_id, version_number)
        );

        CREATE TABLE IF NOT EXISTS question_options (
          id TEXT PRIMARY KEY,
          question_version_id TEXT NOT NULL REFERENCES question_versions(id) ON DELETE CASCADE,
          option_id TEXT NOT NULL,
          option_key TEXT NOT NULL,
          option_text TEXT NOT NULL,
          blocks_json TEXT NOT NULL DEFAULT '[]',
          is_correct INTEGER NOT NULL DEFAULT 0,
          sort_order INTEGER NOT NULL DEFAULT 0,
          UNIQUE (question_version_id, option_id)
        );

        CREATE TABLE IF NOT EXISTS grading_rules (
          id TEXT PRIMARY KEY,
          question_version_id TEXT NOT NULL UNIQUE REFERENCES question_versions(id) ON DELETE CASCADE,
          max_score REAL NOT NULL DEFAULT 10,
          weight REAL NOT NULL DEFAULT 1,
          partial_credit_enabled INTEGER NOT NULL DEFAULT 0,
          tolerance_abs REAL NOT NULL DEFAULT 0.01,
          tolerance_rel REAL NOT NULL DEFAULT 0.02,
          significant_figures INTEGER,
          unit_required INTEGER NOT NULL DEFAULT 0,
          accepted_unit TEXT,
          case_sensitive INTEGER NOT NULL DEFAULT 0,
          trim_whitespace INTEGER NOT NULL DEFAULT 1,
          rubric_criteria_json TEXT NOT NULL DEFAULT '[]',
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS lesson_activities (
          id TEXT PRIMARY KEY,
          lesson_id TEXT NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
          title TEXT NOT NULL,
          activity_type TEXT NOT NULL DEFAULT 'PRACTICE' CHECK (activity_type IN ('WARMUP', 'CONCEPT', 'PRACTICE', 'CHECKPOINT', 'SUMMARY')),
          feedback_mode TEXT NOT NULL DEFAULT 'IMMEDIATE' CHECK (feedback_mode IN ('IMMEDIATE', 'POST_SUBMIT')),
          instructions_json TEXT NOT NULL DEFAULT '[]',
          sort_order INTEGER NOT NULL DEFAULT 1,
          estimated_minutes INTEGER NOT NULL DEFAULT 10,
          publication_status TEXT NOT NULL DEFAULT 'PUBLISHED' CHECK (publication_status IN ('DRAFT', 'REVIEW', 'PUBLISHED', 'ARCHIVED')),
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS activity_questions (
          id TEXT PRIMARY KEY,
          activity_id TEXT NOT NULL REFERENCES lesson_activities(id) ON DELETE CASCADE,
          question_id TEXT NOT NULL REFERENCES questions(id) ON DELETE RESTRICT,
          question_version_id TEXT NOT NULL REFERENCES question_versions(id) ON DELETE RESTRICT,
          sort_order INTEGER NOT NULL DEFAULT 1,
          weight_override REAL,
          is_required INTEGER NOT NULL DEFAULT 1,
          created_at TEXT NOT NULL,
          UNIQUE (activity_id, sort_order)
        );

        CREATE TABLE IF NOT EXISTS lesson_sessions (
          id TEXT PRIMARY KEY,
          user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          lesson_id TEXT NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
          course_id TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
          attempt_number INTEGER NOT NULL DEFAULT 1,
          feedback_mode TEXT NOT NULL DEFAULT 'IMMEDIATE' CHECK (feedback_mode IN ('IMMEDIATE', 'POST_SUBMIT')),
          state TEXT NOT NULL DEFAULT 'IN_PROGRESS' CHECK (state IN ('CREATED', 'IN_PROGRESS', 'SUBMITTED', 'GRADED', 'COMPLETED', 'ABANDONED')),
          current_question_index INTEGER NOT NULL DEFAULT 0,
          idempotency_key TEXT UNIQUE,
          started_at TEXT NOT NULL,
          last_saved_at TEXT NOT NULL,
          submitted_at TEXT,
          completed_at TEXT,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS session_answers (
          id TEXT PRIMARY KEY,
          session_id TEXT NOT NULL REFERENCES lesson_sessions(id) ON DELETE CASCADE,
          activity_question_id TEXT NOT NULL REFERENCES activity_questions(id) ON DELETE RESTRICT,
          question_id TEXT NOT NULL REFERENCES questions(id) ON DELETE RESTRICT,
          question_version_id TEXT NOT NULL REFERENCES question_versions(id) ON DELETE RESTRICT,
          answer_json TEXT,
          is_answered INTEGER NOT NULL DEFAULT 0,
          answered_at TEXT,
          updated_at TEXT NOT NULL,
          UNIQUE (session_id, activity_question_id)
        );

        CREATE TABLE IF NOT EXISTS grading_results (
          id TEXT PRIMARY KEY,
          session_id TEXT NOT NULL REFERENCES lesson_sessions(id) ON DELETE CASCADE,
          session_answer_id TEXT NOT NULL REFERENCES session_answers(id) ON DELETE CASCADE,
          activity_question_id TEXT NOT NULL REFERENCES activity_questions(id) ON DELETE RESTRICT,
          question_id TEXT NOT NULL REFERENCES questions(id) ON DELETE RESTRICT,
          question_version_id TEXT NOT NULL REFERENCES question_versions(id) ON DELETE RESTRICT,
          is_correct INTEGER NOT NULL DEFAULT 0,
          partial_ratio REAL NOT NULL DEFAULT 0,
          awarded_score REAL NOT NULL DEFAULT 0,
          max_score REAL NOT NULL DEFAULT 10,
          manual_review_status TEXT NOT NULL DEFAULT 'NONE' CHECK (manual_review_status IN ('NONE', 'PENDING', 'GRADED')),
          diagnostic_code TEXT NOT NULL DEFAULT '',
          diagnostic_message TEXT NOT NULL DEFAULT '',
          feedback_json TEXT NOT NULL,
          teacher_comment TEXT,
          reviewed_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
          graded_at TEXT NOT NULL,
          UNIQUE (session_id, activity_question_id)
        );

        CREATE TABLE IF NOT EXISTS session_results (
          id TEXT PRIMARY KEY,
          session_id TEXT NOT NULL UNIQUE REFERENCES lesson_sessions(id) ON DELETE CASCADE,
          total_score REAL NOT NULL DEFAULT 0,
          max_score REAL NOT NULL DEFAULT 0,
          correct_count INTEGER NOT NULL DEFAULT 0,
          partial_count INTEGER NOT NULL DEFAULT 0,
          incorrect_count INTEGER NOT NULL DEFAULT 0,
          unanswered_count INTEGER NOT NULL DEFAULT 0,
          accuracy_rate REAL NOT NULL DEFAULT 0,
          completion_seconds INTEGER NOT NULL DEFAULT 0,
          has_pending_manual_review INTEGER NOT NULL DEFAULT 0,
          achieved_learning_status TEXT NOT NULL CHECK (achieved_learning_status IN ('LOCKED', 'AVAILABLE', 'IN_PROGRESS', 'COMPLETED', 'MASTERED', 'REVIEW_REQUIRED')),
          p4_reward_payload_json TEXT NOT NULL DEFAULT '{}',
          graded_at TEXT NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_questions_subject_type ON questions(subject_id, question_type, publication_status);
        CREATE INDEX IF NOT EXISTS idx_question_versions_qid ON question_versions(question_id, version_number DESC);
        CREATE INDEX IF NOT EXISTS idx_lesson_activities_lesson ON lesson_activities(lesson_id, sort_order);
        CREATE INDEX IF NOT EXISTS idx_activity_questions_act ON activity_questions(activity_id, sort_order);
        CREATE INDEX IF NOT EXISTS idx_lesson_sessions_user_lesson ON lesson_sessions(user_id, lesson_id, created_at DESC);
        CREATE INDEX IF NOT EXISTS idx_session_answers_session ON session_answers(session_id);
        CREATE INDEX IF NOT EXISTS idx_grading_results_session ON grading_results(session_id);
        CREATE INDEX IF NOT EXISTS idx_grading_results_manual ON grading_results(manual_review_status, graded_at DESC);
      `);

      addColumnIfMissing(db, 'lesson_attempts', 'session_id', 'TEXT');
      addColumnIfMissing(db, 'lesson_attempts', 'accuracy_rate', 'REAL');

      db.exec(`
        INSERT OR IGNORE INTO schema_migrations (version, name, applied_at)
        VALUES (3, '003_eduquest_p3_interactive_lesson_engine', datetime('now'));
      `);

      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    } finally {
      db.exec('PRAGMA foreign_keys = ON;');
    }
  }

  // Migration 4: EduQuest P4 — Gamification Engine
  const hasV4 = db
    .prepare('SELECT 1 AS applied FROM schema_migrations WHERE version = 4')
    .get() as { applied: number } | undefined;

  if (!hasV4) {
    db.exec('PRAGMA foreign_keys = OFF;');
    db.exec('BEGIN');
    try {
      db.exec(`
        CREATE TABLE IF NOT EXISTS gamification_policies (
          id TEXT PRIMARY KEY,
          base_lesson_xp INTEGER NOT NULL DEFAULT 30,
          first_completion_bonus_xp INTEGER NOT NULL DEFAULT 25,
          mastery_bonus_xp INTEGER NOT NULL DEFAULT 20,
          review_lesson_xp INTEGER NOT NULL DEFAULT 20,
          unit_completion_xp INTEGER NOT NULL DEFAULT 80,
          course_completion_xp INTEGER NOT NULL DEFAULT 250,
          checkpoint_bonus_xp INTEGER NOT NULL DEFAULT 30,
          difficulty_multipliers_json TEXT NOT NULL DEFAULT '{"HIGH_SCHOOL":1,"ADVANCED":1.25,"SPECIALIZED":1.5}',
          accuracy_bonus_threshold REAL NOT NULL DEFAULT 90,
          practice_mode_xp_multiplier REAL NOT NULL DEFAULT 0.4,
          base_lesson_coins INTEGER NOT NULL DEFAULT 10,
          mastery_bonus_coins INTEGER NOT NULL DEFAULT 10,
          unit_completion_coins INTEGER NOT NULL DEFAULT 25,
          course_completion_coins INTEGER NOT NULL DEFAULT 75,
          streak_milestone_coins INTEGER NOT NULL DEFAULT 15,
          max_hearts INTEGER NOT NULL DEFAULT 5,
          heart_regen_minutes INTEGER NOT NULL DEFAULT 30,
          hearts_enabled INTEGER NOT NULL DEFAULT 1,
          exempt_course_ids_json TEXT NOT NULL DEFAULT '[]',
          exempt_lesson_ids_json TEXT NOT NULL DEFAULT '[]',
          streak_grace_hours INTEGER NOT NULL DEFAULT 12,
          streak_daily_min_xp INTEGER NOT NULL DEFAULT 15,
          streak_freeze_max_inventory INTEGER NOT NULL DEFAULT 5,
          updated_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
          updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS level_configs (
          level INTEGER PRIMARY KEY CHECK (level >= 1),
          min_xp INTEGER NOT NULL UNIQUE CHECK (min_xp >= 0),
          title TEXT NOT NULL,
          badge_key TEXT NOT NULL,
          coin_bonus INTEGER NOT NULL DEFAULT 0 CHECK (coin_bonus >= 0),
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS user_gamification_profiles (
          user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
          total_xp INTEGER NOT NULL DEFAULT 0 CHECK (total_xp >= 0),
          current_level INTEGER NOT NULL DEFAULT 1 CHECK (current_level >= 1),
          coin_balance INTEGER NOT NULL DEFAULT 0 CHECK (coin_balance >= 0),
          timezone TEXT NOT NULL DEFAULT 'Asia/Ho_Chi_Minh',
          streak_freeze_count INTEGER NOT NULL DEFAULT 0 CHECK (streak_freeze_count >= 0),
          equipped_avatar_frame_id TEXT,
          equipped_badge_id TEXT,
          equipped_lesson_theme_id TEXT,
          leaderboard_opt_in INTEGER NOT NULL DEFAULT 1,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS xp_transactions (
          id TEXT PRIMARY KEY,
          user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          source_type TEXT NOT NULL,
          source_id TEXT NOT NULL,
          idempotency_key TEXT NOT NULL UNIQUE,
          amount INTEGER NOT NULL,
          balance_after INTEGER NOT NULL CHECK (balance_after >= 0),
          description TEXT NOT NULL,
          metadata_json TEXT NOT NULL DEFAULT '{}',
          created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS coin_transactions (
          id TEXT PRIMARY KEY,
          user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          tx_type TEXT NOT NULL CHECK (tx_type IN ('EARN', 'SPEND', 'REFUND', 'ADMIN_ADJUSTMENT')),
          source_type TEXT NOT NULL,
          source_id TEXT NOT NULL,
          idempotency_key TEXT NOT NULL UNIQUE,
          amount INTEGER NOT NULL,
          balance_after INTEGER NOT NULL CHECK (balance_after >= 0),
          description TEXT NOT NULL,
          metadata_json TEXT NOT NULL DEFAULT '{}',
          created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS heart_balances (
          user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
          current_hearts INTEGER NOT NULL DEFAULT 5 CHECK (current_hearts >= 0),
          max_hearts INTEGER NOT NULL DEFAULT 5 CHECK (max_hearts >= 1),
          last_regenerated_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS heart_transactions (
          id TEXT PRIMARY KEY,
          user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          tx_type TEXT NOT NULL CHECK (tx_type IN ('CONSUME', 'REGEN', 'REFILL', 'BONUS', 'ADMIN_ADJUSTMENT')),
          delta INTEGER NOT NULL,
          hearts_after INTEGER NOT NULL CHECK (hearts_after >= 0),
          reason TEXT NOT NULL,
          source_id TEXT,
          idempotency_key TEXT UNIQUE,
          created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS streak_records (
          user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
          current_streak INTEGER NOT NULL DEFAULT 0 CHECK (current_streak >= 0),
          longest_streak INTEGER NOT NULL DEFAULT 0 CHECK (longest_streak >= 0),
          last_active_local_date TEXT,
          last_qualified_at TEXT,
          grace_expires_at TEXT,
          updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS streak_activities (
          id TEXT PRIMARY KEY,
          user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          local_date TEXT NOT NULL,
          activity_status TEXT NOT NULL CHECK (activity_status IN ('ACTIVE', 'FROZEN')),
          xp_earned INTEGER NOT NULL DEFAULT 0,
          lessons_completed INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          UNIQUE (user_id, local_date)
        );

        CREATE TABLE IF NOT EXISTS achievements (
          id TEXT PRIMARY KEY,
          slug TEXT NOT NULL UNIQUE,
          title TEXT NOT NULL,
          description TEXT NOT NULL,
          category TEXT NOT NULL CHECK (category IN ('LEARNING', 'MASTERY', 'STREAK', 'EXPLORER', 'MILESTONE')),
          icon_key TEXT NOT NULL,
          criteria_type TEXT NOT NULL,
          criteria_target INTEGER NOT NULL DEFAULT 1 CHECK (criteria_target >= 1),
          criteria_meta_json TEXT NOT NULL DEFAULT '{}',
          reward_xp INTEGER NOT NULL DEFAULT 0 CHECK (reward_xp >= 0),
          reward_coins INTEGER NOT NULL DEFAULT 0 CHECK (reward_coins >= 0),
          is_hidden INTEGER NOT NULL DEFAULT 0,
          is_active INTEGER NOT NULL DEFAULT 1,
          sort_order INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS user_achievements (
          id TEXT PRIMARY KEY,
          user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          achievement_id TEXT NOT NULL REFERENCES achievements(id) ON DELETE RESTRICT,
          unlocked_at TEXT NOT NULL,
          snapshot_title TEXT NOT NULL,
          snapshot_description TEXT NOT NULL,
          snapshot_icon_key TEXT NOT NULL,
          reward_xp_granted INTEGER NOT NULL DEFAULT 0,
          reward_coins_granted INTEGER NOT NULL DEFAULT 0,
          UNIQUE (user_id, achievement_id)
        );

        CREATE TABLE IF NOT EXISTS achievement_progress (
          id TEXT PRIMARY KEY,
          user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          achievement_id TEXT NOT NULL REFERENCES achievements(id) ON DELETE CASCADE,
          current_value INTEGER NOT NULL DEFAULT 0,
          target_value INTEGER NOT NULL DEFAULT 1,
          updated_at TEXT NOT NULL,
          UNIQUE (user_id, achievement_id)
        );

        CREATE TABLE IF NOT EXISTS reward_items (
          id TEXT PRIMARY KEY,
          slug TEXT NOT NULL UNIQUE,
          title TEXT NOT NULL,
          description TEXT NOT NULL,
          item_type TEXT NOT NULL CHECK (item_type IN ('STREAK_FREEZE', 'HEART_REFILL', 'AVATAR_FRAME', 'PROFILE_BADGE', 'LESSON_THEME')),
          cost_coins INTEGER NOT NULL CHECK (cost_coins >= 0),
          icon_key TEXT NOT NULL,
          visual_config_json TEXT NOT NULL DEFAULT '{}',
          max_per_user INTEGER,
          cooldown_hours INTEGER NOT NULL DEFAULT 0,
          is_active INTEGER NOT NULL DEFAULT 1,
          sort_order INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS reward_redemptions (
          id TEXT PRIMARY KEY,
          user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          reward_item_id TEXT NOT NULL REFERENCES reward_items(id) ON DELETE RESTRICT,
          coin_cost INTEGER NOT NULL,
          quantity INTEGER NOT NULL DEFAULT 1,
          status TEXT NOT NULL DEFAULT 'COMPLETED' CHECK (status IN ('COMPLETED', 'CONSUMED', 'CANCELLED')),
          idempotency_key TEXT UNIQUE,
          redeemed_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS gamification_audit_logs (
          id TEXT PRIMARY KEY,
          actor_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
          action TEXT NOT NULL,
          entity_type TEXT NOT NULL,
          entity_id TEXT NOT NULL,
          details_json TEXT NOT NULL DEFAULT '{}',
          created_at TEXT NOT NULL
        );
      `);

      addColumnIfMissing(db, 'lesson_sessions', 'is_practice_mode', 'INTEGER NOT NULL DEFAULT 0');

      db.exec(`
        CREATE INDEX IF NOT EXISTS idx_xp_tx_user_created ON xp_transactions(user_id, created_at DESC);
        CREATE INDEX IF NOT EXISTS idx_coin_tx_user_created ON coin_transactions(user_id, created_at DESC);
        CREATE INDEX IF NOT EXISTS idx_heart_tx_user_created ON heart_transactions(user_id, created_at DESC);
        CREATE INDEX IF NOT EXISTS idx_streak_act_user_date ON streak_activities(user_id, local_date DESC);
        CREATE INDEX IF NOT EXISTS idx_user_achv_user_unlocked ON user_achievements(user_id, unlocked_at DESC);
        CREATE INDEX IF NOT EXISTS idx_reward_redemp_user ON reward_redemptions(user_id, reward_item_id, redeemed_at DESC);
        CREATE INDEX IF NOT EXISTS idx_gami_audit_created ON gamification_audit_logs(created_at DESC);

        INSERT OR IGNORE INTO schema_migrations (version, name, applied_at)
        VALUES (4, '004_eduquest_p4_gamification_engine', datetime('now'));
      `);

      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    } finally {
      db.exec('PRAGMA foreign_keys = ON;');
    }
  }

  // Migration 5: MCP Server Access Tokens
  const hasV5 = db
    .prepare('SELECT 1 AS applied FROM schema_migrations WHERE version = 5')
    .get() as { applied: number } | undefined;

  if (!hasV5) {
    db.exec('PRAGMA foreign_keys = OFF;');
    db.exec('BEGIN IMMEDIATE;');
    try {
      db.exec(`
        CREATE TABLE IF NOT EXISTS mcp_access_tokens (
          id TEXT PRIMARY KEY,
          user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          name TEXT NOT NULL,
          token_prefix TEXT NOT NULL,
          token_hash TEXT NOT NULL UNIQUE,
          scopes_json TEXT NOT NULL DEFAULT '["read"]',
          last_used_at TEXT,
          expires_at TEXT,
          revoked_at TEXT,
          created_at TEXT NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_mcp_tokens_user_created ON mcp_access_tokens(user_id, created_at DESC);
        CREATE INDEX IF NOT EXISTS idx_mcp_tokens_hash ON mcp_access_tokens(token_hash);

        INSERT OR IGNORE INTO schema_migrations (version, name, applied_at)
        VALUES (5, '005_eduquest_mcp_access_tokens', datetime('now'));
      `);

      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    } finally {
      db.exec('PRAGMA foreign_keys = ON;');
    }
  }
}
