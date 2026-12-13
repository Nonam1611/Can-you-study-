import crypto from 'node:crypto';
import type {
  CourseDifficulty,
  CourseDTO,
  LessonDTO,
  SubjectDTO,
  UnitWithLessonsDTO,
} from '../../shared/types.ts';
import type { EduQuestDatabase } from '../db/database.ts';

interface SubjectRow {
  id: string;
  slug: string;
  name: string;
  code: string;
  description: string;
  accent_color: string;
  icon_key: string;
  sort_order: number;
  is_published: number;
  course_count?: number;
  created_at: string;
  updated_at: string;
}

interface CourseRow {
  id: string;
  subject_id: string;
  subject_name?: string;
  subject_slug?: string;
  subject_code?: string;
  subject_accent_color?: string;
  slug: string;
  title: string;
  description: string;
  difficulty: CourseDifficulty;
  grade_tag: string;
  sort_order: number;
  is_published: number;
  is_demo_content: number;
  unit_count?: number;
  lesson_count?: number;
  created_at: string;
  updated_at: string;
}

interface UnitRow {
  id: string;
  course_id: string;
  title: string;
  description: string;
  sort_order: number;
  is_published: number;
  created_at: string;
  updated_at: string;
}

interface LessonRow {
  id: string;
  unit_id: string;
  slug: string;
  title: string;
  summary: string;
  lesson_type: string;
  estimated_minutes: number;
  sort_order: number;
  is_published: number;
  created_at: string;
  updated_at: string;
}

function mapSubject(row: SubjectRow): SubjectDTO {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    code: row.code,
    description: row.description,
    accentColor: row.accent_color,
    iconKey: row.icon_key,
    sortOrder: row.sort_order,
    isPublished: row.is_published === 1,
    courseCount: row.course_count ?? 0,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapCourse(row: CourseRow): CourseDTO {
  return {
    id: row.id,
    subjectId: row.subject_id,
    subjectName: row.subject_name,
    subjectSlug: row.subject_slug,
    subjectCode: row.subject_code,
    subjectAccentColor: row.subject_accent_color,
    slug: row.slug,
    title: row.title,
    description: row.description,
    difficulty: row.difficulty,
    gradeTag: row.grade_tag,
    sortOrder: row.sort_order,
    isPublished: row.is_published === 1,
    isDemoContent: row.is_demo_content === 1,
    unitCount: row.unit_count ?? 0,
    lessonCount: row.lesson_count ?? 0,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapLesson(row: LessonRow): LessonDTO {
  return {
    id: row.id,
    unitId: row.unit_id,
    slug: row.slug,
    title: row.title,
    summary: row.summary,
    lessonType: row.lesson_type,
    estimatedMinutes: row.estimated_minutes,
    sortOrder: row.sort_order,
    isPublished: row.is_published === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class CurriculumRepository {
  private readonly db: EduQuestDatabase;

  constructor(db: EduQuestDatabase) {
    this.db = db;
  }

  listSubjects(includeUnpublished = false): SubjectDTO[] {
    const whereClause = includeUnpublished ? '' : 'WHERE s.is_published = 1';
    const rows = this.db
      .prepare(`
        SELECT s.*,
          (SELECT COUNT(*) FROM courses c WHERE c.subject_id = s.id ${includeUnpublished ? '' : 'AND c.is_published = 1'}) AS course_count
        FROM subjects s
        ${whereClause}
        ORDER BY s.sort_order ASC, s.name ASC
      `)
      .all() as unknown as SubjectRow[];
    return rows.map(mapSubject);
  }

  findSubjectBySlug(slug: string, includeUnpublished = false): SubjectDTO | null {
    const row = this.db
      .prepare(`
        SELECT s.*,
          (SELECT COUNT(*) FROM courses c WHERE c.subject_id = s.id ${includeUnpublished ? '' : 'AND c.is_published = 1'}) AS course_count
        FROM subjects s
        WHERE s.slug = ? ${includeUnpublished ? '' : 'AND s.is_published = 1'}
      `)
      .get(slug) as SubjectRow | undefined;
    return row ? mapSubject(row) : null;
  }

  findSubjectById(id: string): SubjectDTO | null {
    const row = this.db
      .prepare('SELECT * FROM subjects WHERE id = ?')
      .get(id) as SubjectRow | undefined;
    return row ? mapSubject(row) : null;
  }

  listCourses(filters?: {
    subjectSlug?: string;
    difficulty?: CourseDifficulty;
    search?: string;
    includeUnpublished?: boolean;
  }): CourseDTO[] {
    const conditions: string[] = [];
    const params: unknown[] = [];

    if (!filters?.includeUnpublished) {
      conditions.push('c.is_published = 1', 's.is_published = 1');
    }
    if (filters?.subjectSlug) {
      conditions.push('s.slug = ?');
      params.push(filters.subjectSlug);
    }
    if (filters?.difficulty) {
      conditions.push('c.difficulty = ?');
      params.push(filters.difficulty);
    }
    if (filters?.search && filters.search.trim().length > 0) {
      conditions.push('(LOWER(c.title) LIKE LOWER(?) OR LOWER(c.description) LIKE LOWER(?))');
      const term = `%${filters.search.trim()}%`;
      params.push(term, term);
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const rows = this.db
      .prepare(`
        SELECT c.*,
          s.name AS subject_name,
          s.slug AS subject_slug,
          s.code AS subject_code,
          s.accent_color AS subject_accent_color,
          (SELECT COUNT(*) FROM units u WHERE u.course_id = c.id ${filters?.includeUnpublished ? '' : 'AND u.is_published = 1'}) AS unit_count,
          (SELECT COUNT(*) FROM lessons l INNER JOIN units u2 ON u2.id = l.unit_id WHERE u2.course_id = c.id ${filters?.includeUnpublished ? '' : 'AND u2.is_published = 1 AND l.is_published = 1'}) AS lesson_count
        FROM courses c
        INNER JOIN subjects s ON s.id = c.subject_id
        ${where}
        ORDER BY s.sort_order ASC, c.sort_order ASC, c.title ASC
      `)
      .all(...(params as string[])) as unknown as CourseRow[];

    return rows.map(mapCourse);
  }

  findCourseBySlug(slug: string, includeUnpublished = false): CourseDTO | null {
    const row = this.db
      .prepare(`
        SELECT c.*,
          s.name AS subject_name,
          s.slug AS subject_slug,
          s.code AS subject_code,
          s.accent_color AS subject_accent_color,
          (SELECT COUNT(*) FROM units u WHERE u.course_id = c.id ${includeUnpublished ? '' : 'AND u.is_published = 1'}) AS unit_count,
          (SELECT COUNT(*) FROM lessons l INNER JOIN units u2 ON u2.id = l.unit_id WHERE u2.course_id = c.id ${includeUnpublished ? '' : 'AND u2.is_published = 1 AND l.is_published = 1'}) AS lesson_count
        FROM courses c
        INNER JOIN subjects s ON s.id = c.subject_id
        WHERE c.slug = ? ${includeUnpublished ? '' : 'AND c.is_published = 1'}
      `)
      .get(slug) as CourseRow | undefined;
    return row ? mapCourse(row) : null;
  }

  findCourseById(id: string): CourseDTO | null {
    const row = this.db
      .prepare(`
        SELECT c.*,
          s.name AS subject_name,
          s.slug AS subject_slug,
          s.code AS subject_code,
          s.accent_color AS subject_accent_color
        FROM courses c
        INNER JOIN subjects s ON s.id = c.subject_id
        WHERE c.id = ?
      `)
      .get(id) as CourseRow | undefined;
    return row ? mapCourse(row) : null;
  }

  listUnitsWithLessons(courseId: string, includeUnpublished = false): UnitWithLessonsDTO[] {
    const unitRows = this.db
      .prepare(`
        SELECT * FROM units
        WHERE course_id = ? ${includeUnpublished ? '' : 'AND is_published = 1'}
        ORDER BY sort_order ASC, created_at ASC
      `)
      .all(courseId) as unknown as UnitRow[];

    const lessonRows = this.db
      .prepare(`
        SELECT l.* FROM lessons l
        INNER JOIN units u ON u.id = l.unit_id
        WHERE u.course_id = ? ${includeUnpublished ? '' : 'AND l.is_published = 1 AND u.is_published = 1'}
        ORDER BY l.sort_order ASC, l.created_at ASC
      `)
      .all(courseId) as unknown as LessonRow[];

    const lessonsByUnit = new Map<string, LessonDTO[]>();
    for (const lessonRow of lessonRows) {
      const list = lessonsByUnit.get(lessonRow.unit_id) ?? [];
      list.push(mapLesson(lessonRow));
      lessonsByUnit.set(lessonRow.unit_id, list);
    }

    return unitRows.map((u) => ({
      id: u.id,
      courseId: u.course_id,
      title: u.title,
      description: u.description,
      sortOrder: u.sort_order,
      isPublished: u.is_published === 1,
      lessons: lessonsByUnit.get(u.id) ?? [],
      createdAt: u.created_at,
      updatedAt: u.updated_at,
    }));
  }

  findLessonWithCourse(lessonId: string): { lesson: LessonDTO; courseId: string } | null {
    const row = this.db
      .prepare(`
        SELECT l.*, u.course_id AS course_id
        FROM lessons l
        INNER JOIN units u ON u.id = l.unit_id
        WHERE l.id = ?
      `)
      .get(lessonId) as (LessonRow & { course_id: string }) | undefined;
    if (!row) return null;
    return { lesson: mapLesson(row), courseId: row.course_id };
  }

  createSubject(input: {
    slug: string;
    name: string;
    code: string;
    description: string;
    accentColor: string;
    iconKey: string;
    sortOrder: number;
    isPublished: boolean;
  }): SubjectDTO {
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    this.db
      .prepare(`
        INSERT INTO subjects (id, slug, name, code, description, accent_color, icon_key, sort_order, is_published, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        id,
        input.slug,
        input.name,
        input.code.toUpperCase(),
        input.description,
        input.accentColor,
        input.iconKey,
        input.sortOrder,
        input.isPublished ? 1 : 0,
        now,
        now,
      );
    return this.findSubjectById(id)!;
  }

  updateSubject(
    id: string,
    patch: Partial<{
      slug: string;
      name: string;
      code: string;
      description: string;
      accentColor: string;
      iconKey: string;
      sortOrder: number;
      isPublished: boolean;
    }>,
  ): SubjectDTO | null {
    const current = this.findSubjectById(id);
    if (!current) return null;
    const now = new Date().toISOString();
    this.db
      .prepare(`
        UPDATE subjects
        SET slug = ?, name = ?, code = ?, description = ?, accent_color = ?, icon_key = ?, sort_order = ?, is_published = ?, updated_at = ?
        WHERE id = ?
      `)
      .run(
        patch.slug ?? current.slug,
        patch.name ?? current.name,
        (patch.code ?? current.code).toUpperCase(),
        patch.description ?? current.description,
        patch.accentColor ?? current.accentColor,
        patch.iconKey ?? current.iconKey,
        patch.sortOrder ?? current.sortOrder,
        (patch.isPublished ?? current.isPublished) ? 1 : 0,
        now,
        id,
      );
    return this.findSubjectById(id);
  }

  createCourse(input: {
    subjectId: string;
    slug: string;
    title: string;
    description: string;
    difficulty: CourseDifficulty;
    gradeTag: string;
    sortOrder: number;
    isPublished: boolean;
    isDemoContent: boolean;
  }): CourseDTO {
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    this.db
      .prepare(`
        INSERT INTO courses (id, subject_id, slug, title, description, difficulty, grade_tag, sort_order, is_published, is_demo_content, metadata_json, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '{}', ?, ?)
      `)
      .run(
        id,
        input.subjectId,
        input.slug,
        input.title,
        input.description,
        input.difficulty,
        input.gradeTag,
        input.sortOrder,
        input.isPublished ? 1 : 0,
        input.isDemoContent ? 1 : 0,
        now,
        now,
      );
    return this.findCourseById(id)!;
  }

  updateCourse(
    id: string,
    patch: Partial<{
      subjectId: string;
      slug: string;
      title: string;
      description: string;
      difficulty: CourseDifficulty;
      gradeTag: string;
      sortOrder: number;
      isPublished: boolean;
      isDemoContent: boolean;
    }>,
  ): CourseDTO | null {
    const current = this.findCourseById(id);
    if (!current) return null;
    const now = new Date().toISOString();
    this.db
      .prepare(`
        UPDATE courses
        SET subject_id = ?, slug = ?, title = ?, description = ?, difficulty = ?, grade_tag = ?, sort_order = ?, is_published = ?, is_demo_content = ?, updated_at = ?
        WHERE id = ?
      `)
      .run(
        patch.subjectId ?? current.subjectId,
        patch.slug ?? current.slug,
        patch.title ?? current.title,
        patch.description ?? current.description,
        patch.difficulty ?? current.difficulty,
        patch.gradeTag ?? current.gradeTag,
        patch.sortOrder ?? current.sortOrder,
        (patch.isPublished ?? current.isPublished) ? 1 : 0,
        (patch.isDemoContent ?? current.isDemoContent) ? 1 : 0,
        now,
        id,
      );
    return this.findCourseById(id);
  }

  createUnit(input: {
    courseId: string;
    title: string;
    description: string;
    sortOrder: number;
    isPublished: boolean;
  }): UnitWithLessonsDTO {
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    this.db
      .prepare(`
        INSERT INTO units (id, course_id, title, description, sort_order, is_published, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        id,
        input.courseId,
        input.title,
        input.description,
        input.sortOrder,
        input.isPublished ? 1 : 0,
        now,
        now,
      );
    const row = this.db.prepare('SELECT * FROM units WHERE id = ?').get(id) as unknown as UnitRow;
    return {
      id: row.id,
      courseId: row.course_id,
      title: row.title,
      description: row.description,
      sortOrder: row.sort_order,
      isPublished: row.is_published === 1,
      lessons: [],
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  updateUnit(
    id: string,
    patch: Partial<{
      courseId: string;
      title: string;
      description: string;
      sortOrder: number;
      isPublished: boolean;
    }>,
  ): UnitWithLessonsDTO | null {
    const current = this.db.prepare('SELECT * FROM units WHERE id = ?').get(id) as UnitRow | undefined;
    if (!current) return null;
    const now = new Date().toISOString();
    this.db
      .prepare(`
        UPDATE units
        SET course_id = ?, title = ?, description = ?, sort_order = ?, is_published = ?, updated_at = ?
        WHERE id = ?
      `)
      .run(
        patch.courseId ?? current.course_id,
        patch.title ?? current.title,
        patch.description ?? current.description,
        patch.sortOrder ?? current.sort_order,
        (patch.isPublished ?? current.is_published === 1) ? 1 : 0,
        now,
        id,
      );
    const row = this.db.prepare('SELECT * FROM units WHERE id = ?').get(id) as unknown as UnitRow;
    return {
      id: row.id,
      courseId: row.course_id,
      title: row.title,
      description: row.description,
      sortOrder: row.sort_order,
      isPublished: row.is_published === 1,
      lessons: [],
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  createLesson(input: {
    unitId: string;
    slug: string;
    title: string;
    summary: string;
    lessonType: string;
    estimatedMinutes: number;
    sortOrder: number;
    isPublished: boolean;
  }): LessonDTO {
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    this.db
      .prepare(`
        INSERT INTO lessons (id, unit_id, slug, title, summary, lesson_type, estimated_minutes, sort_order, is_published, extensible_config_json, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, '{}', ?, ?)
      `)
      .run(
        id,
        input.unitId,
        input.slug,
        input.title,
        input.summary,
        input.lessonType,
        input.estimatedMinutes,
        input.sortOrder,
        input.isPublished ? 1 : 0,
        now,
        now,
      );
    const row = this.db.prepare('SELECT * FROM lessons WHERE id = ?').get(id) as unknown as LessonRow;
    return mapLesson(row);
  }

  updateLesson(
    id: string,
    patch: Partial<{
      unitId: string;
      slug: string;
      title: string;
      summary: string;
      lessonType: string;
      estimatedMinutes: number;
      sortOrder: number;
      isPublished: boolean;
    }>,
  ): LessonDTO | null {
    const current = this.db.prepare('SELECT * FROM lessons WHERE id = ?').get(id) as LessonRow | undefined;
    if (!current) return null;
    const now = new Date().toISOString();
    this.db
      .prepare(`
        UPDATE lessons
        SET unit_id = ?, slug = ?, title = ?, summary = ?, lesson_type = ?, estimated_minutes = ?, sort_order = ?, is_published = ?, updated_at = ?
        WHERE id = ?
      `)
      .run(
        patch.unitId ?? current.unit_id,
        patch.slug ?? current.slug,
        patch.title ?? current.title,
        patch.summary ?? current.summary,
        patch.lessonType ?? current.lesson_type,
        patch.estimatedMinutes ?? current.estimated_minutes,
        patch.sortOrder ?? current.sort_order,
        (patch.isPublished ?? current.is_published === 1) ? 1 : 0,
        now,
        id,
      );
    const row = this.db.prepare('SELECT * FROM lessons WHERE id = ?').get(id) as unknown as LessonRow;
    return mapLesson(row);
  }
}
