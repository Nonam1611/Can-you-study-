import crypto from 'node:crypto';
import type {
  ActivityOutlineItem,
  ContentVersionDTO,
  CourseDifficulty,
  CourseDTO,
  CourseRequirementDTO,
  CourseTagDTO,
  LessonDTO,
  PaginationMeta,
  PublicationStatus,
  SectionWithLessonsDTO,
  SubjectDTO,
  SubjectThemeConfig,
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
  cover_image_url: string | null;
  theme_config_json: string;
  sort_order: number;
  publication_status: PublicationStatus;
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
  cover_image_url: string | null;
  estimated_minutes: number;
  learning_objectives_json: string;
  sort_order: number;
  publication_status: PublicationStatus;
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
  learning_objectives_json: string;
  estimated_minutes: number;
  sort_order: number;
  publication_status: PublicationStatus;
  is_published: number;
  created_at: string;
  updated_at: string;
}

interface SectionRow {
  id: string;
  unit_id: string;
  title: string;
  description: string;
  sort_order: number;
  publication_status: PublicationStatus;
  is_published: number;
  created_at: string;
  updated_at: string;
}

interface LessonRow {
  id: string;
  unit_id: string;
  section_id: string | null;
  slug: string;
  title: string;
  summary: string;
  lesson_type: string;
  estimated_minutes: number;
  learning_objectives_json: string;
  activity_outline_json: string;
  is_optional: number;
  is_review: number;
  sort_order: number;
  publication_status: PublicationStatus;
  is_published: number;
  created_at: string;
  updated_at: string;
}

interface CourseTagRow {
  id: string;
  course_id: string;
  tag: string;
  slug: string;
}

interface CourseRequirementRow {
  id: string;
  course_id: string;
  required_course_id: string | null;
  required_course_title?: string | null;
  required_course_slug?: string | null;
  requirement_text: string;
  sort_order: number;
}

interface ContentVersionRow {
  id: string;
  entity_type: ContentVersionDTO['entityType'];
  entity_id: string;
  version_number: number;
  publication_status: PublicationStatus;
  snapshot_json: string;
  changed_by_user_id: string | null;
  change_note: string;
  created_at: string;
}

function safeJsonParse<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function resolvePublicationStatus(
  publicationStatus?: PublicationStatus,
  isPublished?: boolean,
): { status: PublicationStatus; isPublishedInt: number } {
  if (publicationStatus) {
    return {
      status: publicationStatus,
      isPublishedInt: publicationStatus === 'PUBLISHED' ? 1 : 0,
    };
  }
  const pub = isPublished ?? true;
  return {
    status: pub ? 'PUBLISHED' : 'DRAFT',
    isPublishedInt: pub ? 1 : 0,
  };
}

function toTagSlug(tag: string): string {
  const slug = tag
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || 'tag';
}

function mapSubject(row: SubjectRow): SubjectDTO {
  const parsedTheme = safeJsonParse<Partial<SubjectThemeConfig>>(row.theme_config_json, {});
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    code: row.code,
    description: row.description,
    accentColor: row.accent_color,
    iconKey: row.icon_key,
    coverImageUrl: row.cover_image_url,
    themeConfig: {
      accentHex: parsedTheme.accentHex ?? row.accent_color,
      surfaceTint: parsedTheme.surfaceTint ?? 'bg-sky-50 dark:bg-sky-950/40',
      borderAccent: parsedTheme.borderAccent ?? 'border-sky-200 dark:border-sky-800/60',
      textAccent: parsedTheme.textAccent ?? 'text-sky-700 dark:text-sky-300',
    },
    sortOrder: row.sort_order,
    publicationStatus: row.publication_status ?? (row.is_published === 1 ? 'PUBLISHED' : 'DRAFT'),
    isPublished: row.publication_status === 'PUBLISHED' && row.is_published === 1,
    courseCount: row.course_count ?? 0,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapCourse(
  row: CourseRow,
  tags: CourseTagDTO[] = [],
  requirements: CourseRequirementDTO[] = [],
): CourseDTO {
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
    coverImageUrl: row.cover_image_url,
    estimatedMinutes: row.estimated_minutes ?? 180,
    learningObjectives: safeJsonParse<string[]>(row.learning_objectives_json, []),
    tags,
    requirements,
    sortOrder: row.sort_order,
    publicationStatus: row.publication_status ?? (row.is_published === 1 ? 'PUBLISHED' : 'DRAFT'),
    isPublished: row.publication_status === 'PUBLISHED' && row.is_published === 1,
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
    sectionId: row.section_id ?? null,
    slug: row.slug,
    title: row.title,
    summary: row.summary,
    lessonType: row.lesson_type,
    estimatedMinutes: row.estimated_minutes,
    learningObjectives: safeJsonParse<string[]>(row.learning_objectives_json, []),
    activityOutline: safeJsonParse<ActivityOutlineItem[]>(row.activity_outline_json, []),
    isOptional: row.is_optional === 1,
    isReview: row.is_review === 1,
    sortOrder: row.sort_order,
    publicationStatus: row.publication_status ?? (row.is_published === 1 ? 'PUBLISHED' : 'DRAFT'),
    isPublished: row.publication_status === 'PUBLISHED' && row.is_published === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class CurriculumRepository {
  private readonly db: EduQuestDatabase;

  constructor(db: EduQuestDatabase) {
    this.db = db;
  }

  private loadTagsAndRequirementsForCourses(courseIds: string[]): {
    tagsByCourse: Map<string, CourseTagDTO[]>;
    reqsByCourse: Map<string, CourseRequirementDTO[]>;
  } {
    const tagsByCourse = new Map<string, CourseTagDTO[]>();
    const reqsByCourse = new Map<string, CourseRequirementDTO[]>();
    if (courseIds.length === 0) return { tagsByCourse, reqsByCourse };

    const placeholders = courseIds.map(() => '?').join(', ');
    const tagRows = this.db
      .prepare(`SELECT id, course_id, tag, slug FROM course_tags WHERE course_id IN (${placeholders}) ORDER BY tag ASC`)
      .all(...courseIds) as unknown as CourseTagRow[];

    for (const row of tagRows) {
      const list = tagsByCourse.get(row.course_id) ?? [];
      list.push({ id: row.id, courseId: row.course_id, tag: row.tag, slug: row.slug });
      tagsByCourse.set(row.course_id, list);
    }

    const reqRows = this.db
      .prepare(`
        SELECT r.*, rc.title AS required_course_title, rc.slug AS required_course_slug
        FROM course_requirements r
        LEFT JOIN courses rc ON rc.id = r.required_course_id
        WHERE r.course_id IN (${placeholders})
        ORDER BY r.sort_order ASC
      `)
      .all(...courseIds) as unknown as CourseRequirementRow[];

    for (const row of reqRows) {
      const list = reqsByCourse.get(row.course_id) ?? [];
      list.push({
        id: row.id,
        courseId: row.course_id,
        requiredCourseId: row.required_course_id,
        requiredCourseTitle: row.required_course_title ?? null,
        requiredCourseSlug: row.required_course_slug ?? null,
        requirementText: row.requirement_text,
        sortOrder: row.sort_order,
      });
      reqsByCourse.set(row.course_id, list);
    }

    return { tagsByCourse, reqsByCourse };
  }

  listSubjects(includeUnpublished = false): SubjectDTO[] {
    const whereClause = includeUnpublished ? '' : "WHERE s.publication_status = 'PUBLISHED'";
    const rows = this.db
      .prepare(`
        SELECT s.*,
          (SELECT COUNT(*) FROM courses c WHERE c.subject_id = s.id ${includeUnpublished ? '' : "AND c.publication_status = 'PUBLISHED'"}) AS course_count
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
          (SELECT COUNT(*) FROM courses c WHERE c.subject_id = s.id ${includeUnpublished ? '' : "AND c.publication_status = 'PUBLISHED'"}) AS course_count
        FROM subjects s
        WHERE s.slug = ? ${includeUnpublished ? '' : "AND s.publication_status = 'PUBLISHED'"}
      `)
      .get(slug) as SubjectRow | undefined;
    return row ? mapSubject(row) : null;
  }

  findSubjectById(id: string): SubjectDTO | null {
    const row = this.db
      .prepare(`
        SELECT s.*,
          (SELECT COUNT(*) FROM courses c WHERE c.subject_id = s.id AND c.publication_status = 'PUBLISHED') AS course_count
        FROM subjects s
        WHERE s.id = ?
      `)
      .get(id) as SubjectRow | undefined;
    return row ? mapSubject(row) : null;
  }

  listCoursesPaginated(filters?: {
    subjectSlug?: string;
    difficulty?: CourseDifficulty;
    search?: string;
    tag?: string;
    includeUnpublished?: boolean;
    page?: number;
    limit?: number;
  }): { courses: CourseDTO[]; pagination: PaginationMeta } {
    const conditions: string[] = [];
    const params: string[] = [];

    if (!filters?.includeUnpublished) {
      conditions.push("c.publication_status = 'PUBLISHED'", "s.publication_status = 'PUBLISHED'");
    }
    if (filters?.subjectSlug) {
      conditions.push('s.slug = ?');
      params.push(filters.subjectSlug);
    }
    if (filters?.difficulty) {
      conditions.push('c.difficulty = ?');
      params.push(filters.difficulty);
    }
    if (filters?.tag) {
      conditions.push(
        'EXISTS (SELECT 1 FROM course_tags ct WHERE ct.course_id = c.id AND ct.slug = ?)',
      );
      params.push(filters.tag);
    }
    if (filters?.search && filters.search.trim().length > 0) {
      conditions.push('(LOWER(c.title) LIKE LOWER(?) OR LOWER(c.description) LIKE LOWER(?))');
      const term = `%${filters.search.trim()}%`;
      params.push(term, term);
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const countRow = this.db
      .prepare(`
        SELECT COUNT(*) AS total
        FROM courses c
        INNER JOIN subjects s ON s.id = c.subject_id
        ${where}
      `)
      .get(...params) as { total: number };

    const limit = Math.min(100, Math.max(1, filters?.limit ?? 50));
    const page = Math.max(1, filters?.page ?? 1);
    const offset = (page - 1) * limit;

    const rows = this.db
      .prepare(`
        SELECT c.*,
          s.name AS subject_name,
          s.slug AS subject_slug,
          s.code AS subject_code,
          s.accent_color AS subject_accent_color,
          (SELECT COUNT(*) FROM units u WHERE u.course_id = c.id ${filters?.includeUnpublished ? '' : "AND u.publication_status = 'PUBLISHED'"}) AS unit_count,
          (SELECT COUNT(*) FROM lessons l INNER JOIN units u2 ON u2.id = l.unit_id WHERE u2.course_id = c.id ${filters?.includeUnpublished ? '' : "AND u2.publication_status = 'PUBLISHED' AND l.publication_status = 'PUBLISHED'"}) AS lesson_count
        FROM courses c
        INNER JOIN subjects s ON s.id = c.subject_id
        ${where}
        ORDER BY s.sort_order ASC, c.sort_order ASC, c.title ASC
        LIMIT ? OFFSET ?
      `)
      .all(...params, limit, offset) as unknown as CourseRow[];

    const { tagsByCourse, reqsByCourse } = this.loadTagsAndRequirementsForCourses(
      rows.map((r) => r.id),
    );

    return {
      courses: rows.map((r) =>
        mapCourse(r, tagsByCourse.get(r.id) ?? [], reqsByCourse.get(r.id) ?? []),
      ),
      pagination: {
        page,
        limit,
        total: countRow.total,
        totalPages: Math.max(1, Math.ceil(countRow.total / limit)),
      },
    };
  }

  listCourses(filters?: {
    subjectSlug?: string;
    difficulty?: CourseDifficulty;
    search?: string;
    tag?: string;
    includeUnpublished?: boolean;
  }): CourseDTO[] {
    return this.listCoursesPaginated({ ...filters, page: 1, limit: 100 }).courses;
  }

  findCourseBySlug(slug: string, includeUnpublished = false): CourseDTO | null {
    const row = this.db
      .prepare(`
        SELECT c.*,
          s.name AS subject_name,
          s.slug AS subject_slug,
          s.code AS subject_code,
          s.accent_color AS subject_accent_color,
          (SELECT COUNT(*) FROM units u WHERE u.course_id = c.id ${includeUnpublished ? '' : "AND u.publication_status = 'PUBLISHED'"}) AS unit_count,
          (SELECT COUNT(*) FROM lessons l INNER JOIN units u2 ON u2.id = l.unit_id WHERE u2.course_id = c.id ${includeUnpublished ? '' : "AND u2.publication_status = 'PUBLISHED' AND l.publication_status = 'PUBLISHED'"}) AS lesson_count
        FROM courses c
        INNER JOIN subjects s ON s.id = c.subject_id
        WHERE c.slug = ? ${includeUnpublished ? '' : "AND c.publication_status = 'PUBLISHED' AND s.publication_status = 'PUBLISHED'"}
      `)
      .get(slug) as CourseRow | undefined;
    if (!row) return null;
    const { tagsByCourse, reqsByCourse } = this.loadTagsAndRequirementsForCourses([row.id]);
    return mapCourse(row, tagsByCourse.get(row.id) ?? [], reqsByCourse.get(row.id) ?? []);
  }

  findCourseById(id: string): CourseDTO | null {
    const row = this.db
      .prepare(`
        SELECT c.*,
          s.name AS subject_name,
          s.slug AS subject_slug,
          s.code AS subject_code,
          s.accent_color AS subject_accent_color,
          (SELECT COUNT(*) FROM units u WHERE u.course_id = c.id) AS unit_count,
          (SELECT COUNT(*) FROM lessons l INNER JOIN units u2 ON u2.id = l.unit_id WHERE u2.course_id = c.id) AS lesson_count
        FROM courses c
        INNER JOIN subjects s ON s.id = c.subject_id
        WHERE c.id = ?
      `)
      .get(id) as CourseRow | undefined;
    if (!row) return null;
    const { tagsByCourse, reqsByCourse } = this.loadTagsAndRequirementsForCourses([row.id]);
    return mapCourse(row, tagsByCourse.get(row.id) ?? [], reqsByCourse.get(row.id) ?? []);
  }

  listUnitsWithLessons(courseId: string, includeUnpublished = false): UnitWithLessonsDTO[] {
    const unitRows = this.db
      .prepare(`
        SELECT * FROM units
        WHERE course_id = ? ${includeUnpublished ? '' : "AND publication_status = 'PUBLISHED'"}
        ORDER BY sort_order ASC, created_at ASC
      `)
      .all(courseId) as unknown as UnitRow[];

    const sectionRows = this.db
      .prepare(`
        SELECT sec.* FROM sections sec
        INNER JOIN units u ON u.id = sec.unit_id
        WHERE u.course_id = ? ${includeUnpublished ? '' : "AND sec.publication_status = 'PUBLISHED' AND u.publication_status = 'PUBLISHED'"}
        ORDER BY sec.sort_order ASC, sec.created_at ASC
      `)
      .all(courseId) as unknown as SectionRow[];

    const lessonRows = this.db
      .prepare(`
        SELECT l.* FROM lessons l
        INNER JOIN units u ON u.id = l.unit_id
        LEFT JOIN sections sec ON sec.id = l.section_id
        WHERE u.course_id = ?
          ${includeUnpublished ? '' : "AND l.publication_status = 'PUBLISHED' AND u.publication_status = 'PUBLISHED' AND (l.section_id IS NULL OR sec.publication_status = 'PUBLISHED')"}
        ORDER BY l.sort_order ASC, l.created_at ASC
      `)
      .all(courseId) as unknown as LessonRow[];

    const lessonsByUnit = new Map<string, LessonDTO[]>();
    const lessonsBySection = new Map<string, LessonDTO[]>();

    for (const lessonRow of lessonRows) {
      const dto = mapLesson(lessonRow);
      const uList = lessonsByUnit.get(lessonRow.unit_id) ?? [];
      uList.push(dto);
      lessonsByUnit.set(lessonRow.unit_id, uList);

      if (lessonRow.section_id) {
        const sList = lessonsBySection.get(lessonRow.section_id) ?? [];
        sList.push(dto);
        lessonsBySection.set(lessonRow.section_id, sList);
      }
    }

    const sectionsByUnit = new Map<string, SectionWithLessonsDTO[]>();
    for (const secRow of sectionRows) {
      const list = sectionsByUnit.get(secRow.unit_id) ?? [];
      list.push({
        id: secRow.id,
        unitId: secRow.unit_id,
        title: secRow.title,
        description: secRow.description,
        sortOrder: secRow.sort_order,
        publicationStatus: secRow.publication_status ?? (secRow.is_published === 1 ? 'PUBLISHED' : 'DRAFT'),
        isPublished: secRow.publication_status === 'PUBLISHED' && secRow.is_published === 1,
        lessons: lessonsBySection.get(secRow.id) ?? [],
        createdAt: secRow.created_at,
        updatedAt: secRow.updated_at,
      });
      sectionsByUnit.set(secRow.unit_id, list);
    }

    return unitRows.map((u) => ({
      id: u.id,
      courseId: u.course_id,
      title: u.title,
      description: u.description,
      learningObjectives: safeJsonParse<string[]>(u.learning_objectives_json, []),
      estimatedMinutes: u.estimated_minutes ?? 60,
      sortOrder: u.sort_order,
      publicationStatus: u.publication_status ?? (u.is_published === 1 ? 'PUBLISHED' : 'DRAFT'),
      isPublished: u.publication_status === 'PUBLISHED' && u.is_published === 1,
      sections: sectionsByUnit.get(u.id) ?? [],
      lessons: lessonsByUnit.get(u.id) ?? [],
      createdAt: u.created_at,
      updatedAt: u.updated_at,
    }));
  }

  findUnitById(id: string): UnitRow | null {
    const row = this.db.prepare('SELECT * FROM units WHERE id = ?').get(id) as UnitRow | undefined;
    return row ?? null;
  }

  findSectionById(id: string): SectionRow | null {
    const row = this.db.prepare('SELECT * FROM sections WHERE id = ?').get(id) as SectionRow | undefined;
    return row ?? null;
  }

  findLessonById(id: string): LessonDTO | null {
    const row = this.db.prepare('SELECT * FROM lessons WHERE id = ?').get(id) as LessonRow | undefined;
    return row ? mapLesson(row) : null;
  }

  findLessonWithCourse(lessonId: string): {
    lesson: LessonDTO;
    courseId: string;
    unitPublicationStatus: PublicationStatus;
    sectionPublicationStatus: PublicationStatus | null;
  } | null {
    const row = this.db
      .prepare(`
        SELECT l.*, u.course_id AS course_id, u.publication_status AS unit_pub, sec.publication_status AS sec_pub
        FROM lessons l
        INNER JOIN units u ON u.id = l.unit_id
        LEFT JOIN sections sec ON sec.id = l.section_id
        WHERE l.id = ?
      `)
      .get(lessonId) as
      | (LessonRow & {
          course_id: string;
          unit_pub: PublicationStatus;
          sec_pub: PublicationStatus | null;
        })
      | undefined;
    if (!row) return null;
    return {
      lesson: mapLesson(row),
      courseId: row.course_id,
      unitPublicationStatus: row.unit_pub,
      sectionPublicationStatus: row.sec_pub,
    };
  }

  createSubject(input: {
    slug: string;
    name: string;
    code: string;
    description: string;
    accentColor: string;
    iconKey: string;
    coverImageUrl?: string | null;
    themeConfig?: Partial<SubjectThemeConfig>;
    sortOrder: number;
    publicationStatus?: PublicationStatus;
    isPublished?: boolean;
  }): SubjectDTO {
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const pub = resolvePublicationStatus(input.publicationStatus, input.isPublished);
    const themeJson = JSON.stringify({
      accentHex: input.themeConfig?.accentHex ?? input.accentColor,
      surfaceTint: input.themeConfig?.surfaceTint ?? 'bg-sky-50 dark:bg-sky-950/40',
      borderAccent: input.themeConfig?.borderAccent ?? 'border-sky-200 dark:border-sky-800/60',
      textAccent: input.themeConfig?.textAccent ?? 'text-sky-700 dark:text-sky-300',
    });

    this.db
      .prepare(`
        INSERT INTO subjects (id, slug, name, code, description, accent_color, icon_key, cover_image_url, theme_config_json, sort_order, publication_status, is_published, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        id,
        input.slug,
        input.name,
        input.code.toUpperCase(),
        input.description,
        input.accentColor,
        input.iconKey,
        input.coverImageUrl ?? null,
        themeJson,
        input.sortOrder,
        pub.status,
        pub.isPublishedInt,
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
      coverImageUrl: string | null;
      themeConfig: Partial<SubjectThemeConfig>;
      sortOrder: number;
      publicationStatus: PublicationStatus;
      isPublished: boolean;
    }>,
  ): SubjectDTO | null {
    const current = this.findSubjectById(id);
    if (!current) return null;
    const now = new Date().toISOString();
    const pub =
      patch.publicationStatus !== undefined || patch.isPublished !== undefined
        ? resolvePublicationStatus(patch.publicationStatus, patch.isPublished)
        : { status: current.publicationStatus, isPublishedInt: current.isPublished ? 1 : 0 };
    const nextTheme = {
      ...current.themeConfig,
      ...(patch.themeConfig ?? {}),
      accentHex: patch.themeConfig?.accentHex ?? patch.accentColor ?? current.themeConfig.accentHex,
    };

    this.db
      .prepare(`
        UPDATE subjects
        SET slug = ?, name = ?, code = ?, description = ?, accent_color = ?, icon_key = ?, cover_image_url = ?, theme_config_json = ?, sort_order = ?, publication_status = ?, is_published = ?, updated_at = ?
        WHERE id = ?
      `)
      .run(
        patch.slug ?? current.slug,
        patch.name ?? current.name,
        (patch.code ?? current.code).toUpperCase(),
        patch.description ?? current.description,
        patch.accentColor ?? current.accentColor,
        patch.iconKey ?? current.iconKey,
        patch.coverImageUrl !== undefined ? patch.coverImageUrl : current.coverImageUrl,
        JSON.stringify(nextTheme),
        patch.sortOrder ?? current.sortOrder,
        pub.status,
        pub.isPublishedInt,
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
    coverImageUrl?: string | null;
    estimatedMinutes?: number;
    learningObjectives?: string[];
    tags?: string[];
    requirements?: Array<{ requiredCourseId?: string | null; requirementText: string }>;
    sortOrder: number;
    publicationStatus?: PublicationStatus;
    isPublished?: boolean;
    isDemoContent: boolean;
  }): CourseDTO {
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const pub = resolvePublicationStatus(input.publicationStatus, input.isPublished);

    this.db.exec('BEGIN');
    try {
      this.db
        .prepare(`
          INSERT INTO courses (
            id, subject_id, slug, title, description, difficulty, grade_tag, cover_image_url,
            estimated_minutes, learning_objectives_json, sort_order, publication_status, is_published,
            is_demo_content, metadata_json, created_at, updated_at
          )
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '{}', ?, ?)
        `)
        .run(
          id,
          input.subjectId,
          input.slug,
          input.title,
          input.description,
          input.difficulty,
          input.gradeTag,
          input.coverImageUrl ?? null,
          input.estimatedMinutes ?? 180,
          JSON.stringify(input.learningObjectives ?? []),
          input.sortOrder,
          pub.status,
          pub.isPublishedInt,
          input.isDemoContent ? 1 : 0,
          now,
          now,
        );

      if (input.tags?.length) {
        const insertTag = this.db.prepare(
          'INSERT OR IGNORE INTO course_tags (id, course_id, tag, slug, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)',
        );
        for (const tag of input.tags) {
          insertTag.run(crypto.randomUUID(), id, tag, toTagSlug(tag), now, now);
        }
      }

      if (input.requirements?.length) {
        const insertReq = this.db.prepare(
          'INSERT INTO course_requirements (id, course_id, required_course_id, requirement_text, sort_order, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
        );
        input.requirements.forEach((req, idx) => {
          insertReq.run(
            crypto.randomUUID(),
            id,
            req.requiredCourseId ?? null,
            req.requirementText,
            idx + 1,
            now,
            now,
          );
        });
      }

      this.db.exec('COMMIT');
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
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
      coverImageUrl: string | null;
      estimatedMinutes: number;
      learningObjectives: string[];
      tags: string[];
      requirements: Array<{ requiredCourseId?: string | null; requirementText: string }>;
      sortOrder: number;
      publicationStatus: PublicationStatus;
      isPublished: boolean;
      isDemoContent: boolean;
    }>,
  ): CourseDTO | null {
    const current = this.findCourseById(id);
    if (!current) return null;
    const now = new Date().toISOString();
    const pub =
      patch.publicationStatus !== undefined || patch.isPublished !== undefined
        ? resolvePublicationStatus(patch.publicationStatus, patch.isPublished)
        : { status: current.publicationStatus, isPublishedInt: current.isPublished ? 1 : 0 };

    this.db.exec('BEGIN');
    try {
      this.db
        .prepare(`
          UPDATE courses
          SET subject_id = ?, slug = ?, title = ?, description = ?, difficulty = ?, grade_tag = ?,
              cover_image_url = ?, estimated_minutes = ?, learning_objectives_json = ?,
              sort_order = ?, publication_status = ?, is_published = ?, is_demo_content = ?, updated_at = ?
          WHERE id = ?
        `)
        .run(
          patch.subjectId ?? current.subjectId,
          patch.slug ?? current.slug,
          patch.title ?? current.title,
          patch.description ?? current.description,
          patch.difficulty ?? current.difficulty,
          patch.gradeTag ?? current.gradeTag,
          patch.coverImageUrl !== undefined ? patch.coverImageUrl : current.coverImageUrl,
          patch.estimatedMinutes ?? current.estimatedMinutes,
          JSON.stringify(patch.learningObjectives ?? current.learningObjectives),
          patch.sortOrder ?? current.sortOrder,
          pub.status,
          pub.isPublishedInt,
          (patch.isDemoContent ?? current.isDemoContent) ? 1 : 0,
          now,
          id,
        );

      if (patch.tags !== undefined) {
        this.db.prepare('DELETE FROM course_tags WHERE course_id = ?').run(id);
        const insertTag = this.db.prepare(
          'INSERT OR IGNORE INTO course_tags (id, course_id, tag, slug, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)',
        );
        for (const tag of patch.tags) {
          insertTag.run(crypto.randomUUID(), id, tag, toTagSlug(tag), now, now);
        }
      }

      if (patch.requirements !== undefined) {
        this.db.prepare('DELETE FROM course_requirements WHERE course_id = ?').run(id);
        const insertReq = this.db.prepare(
          'INSERT INTO course_requirements (id, course_id, required_course_id, requirement_text, sort_order, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
        );
        patch.requirements.forEach((req, idx) => {
          insertReq.run(
            crypto.randomUUID(),
            id,
            req.requiredCourseId ?? null,
            req.requirementText,
            idx + 1,
            now,
            now,
          );
        });
      }

      this.db.exec('COMMIT');
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
    return this.findCourseById(id);
  }

  createUnit(input: {
    courseId: string;
    title: string;
    description: string;
    learningObjectives?: string[];
    estimatedMinutes?: number;
    sortOrder: number;
    publicationStatus?: PublicationStatus;
    isPublished?: boolean;
  }): UnitWithLessonsDTO {
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const pub = resolvePublicationStatus(input.publicationStatus, input.isPublished);
    this.db
      .prepare(`
        INSERT INTO units (id, course_id, title, description, learning_objectives_json, estimated_minutes, sort_order, publication_status, is_published, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        id,
        input.courseId,
        input.title,
        input.description,
        JSON.stringify(input.learningObjectives ?? []),
        input.estimatedMinutes ?? 60,
        input.sortOrder,
        pub.status,
        pub.isPublishedInt,
        now,
        now,
      );
    const row = this.db.prepare('SELECT * FROM units WHERE id = ?').get(id) as unknown as UnitRow;
    return {
      id: row.id,
      courseId: row.course_id,
      title: row.title,
      description: row.description,
      learningObjectives: safeJsonParse<string[]>(row.learning_objectives_json, []),
      estimatedMinutes: row.estimated_minutes,
      sortOrder: row.sort_order,
      publicationStatus: row.publication_status,
      isPublished: row.publication_status === 'PUBLISHED',
      sections: [],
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
      learningObjectives: string[];
      estimatedMinutes: number;
      sortOrder: number;
      publicationStatus: PublicationStatus;
      isPublished: boolean;
    }>,
  ): UnitWithLessonsDTO | null {
    const current = this.db.prepare('SELECT * FROM units WHERE id = ?').get(id) as UnitRow | undefined;
    if (!current) return null;
    const now = new Date().toISOString();
    const pub =
      patch.publicationStatus !== undefined || patch.isPublished !== undefined
        ? resolvePublicationStatus(patch.publicationStatus, patch.isPublished)
        : { status: current.publication_status, isPublishedInt: current.is_published };

    this.db
      .prepare(`
        UPDATE units
        SET course_id = ?, title = ?, description = ?, learning_objectives_json = ?, estimated_minutes = ?, sort_order = ?, publication_status = ?, is_published = ?, updated_at = ?
        WHERE id = ?
      `)
      .run(
        patch.courseId ?? current.course_id,
        patch.title ?? current.title,
        patch.description ?? current.description,
        patch.learningObjectives
          ? JSON.stringify(patch.learningObjectives)
          : current.learning_objectives_json,
        patch.estimatedMinutes ?? current.estimated_minutes,
        patch.sortOrder ?? current.sort_order,
        pub.status,
        pub.isPublishedInt,
        now,
        id,
      );
    const row = this.db.prepare('SELECT * FROM units WHERE id = ?').get(id) as unknown as UnitRow;
    return {
      id: row.id,
      courseId: row.course_id,
      title: row.title,
      description: row.description,
      learningObjectives: safeJsonParse<string[]>(row.learning_objectives_json, []),
      estimatedMinutes: row.estimated_minutes,
      sortOrder: row.sort_order,
      publicationStatus: row.publication_status,
      isPublished: row.publication_status === 'PUBLISHED',
      sections: [],
      lessons: [],
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  createSection(input: {
    unitId: string;
    title: string;
    description: string;
    sortOrder: number;
    publicationStatus?: PublicationStatus;
    isPublished?: boolean;
  }): SectionWithLessonsDTO {
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const pub = resolvePublicationStatus(input.publicationStatus, input.isPublished);
    this.db
      .prepare(`
        INSERT INTO sections (id, unit_id, title, description, sort_order, publication_status, is_published, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        id,
        input.unitId,
        input.title,
        input.description,
        input.sortOrder,
        pub.status,
        pub.isPublishedInt,
        now,
        now,
      );
    const row = this.db.prepare('SELECT * FROM sections WHERE id = ?').get(id) as unknown as SectionRow;
    return {
      id: row.id,
      unitId: row.unit_id,
      title: row.title,
      description: row.description,
      sortOrder: row.sort_order,
      publicationStatus: row.publication_status,
      isPublished: row.publication_status === 'PUBLISHED',
      lessons: [],
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  updateSection(
    id: string,
    patch: Partial<{
      unitId: string;
      title: string;
      description: string;
      sortOrder: number;
      publicationStatus: PublicationStatus;
      isPublished: boolean;
    }>,
  ): SectionWithLessonsDTO | null {
    const current = this.db.prepare('SELECT * FROM sections WHERE id = ?').get(id) as SectionRow | undefined;
    if (!current) return null;
    const now = new Date().toISOString();
    const pub =
      patch.publicationStatus !== undefined || patch.isPublished !== undefined
        ? resolvePublicationStatus(patch.publicationStatus, patch.isPublished)
        : { status: current.publication_status, isPublishedInt: current.is_published };
    this.db
      .prepare(`
        UPDATE sections
        SET unit_id = ?, title = ?, description = ?, sort_order = ?, publication_status = ?, is_published = ?, updated_at = ?
        WHERE id = ?
      `)
      .run(
        patch.unitId ?? current.unit_id,
        patch.title ?? current.title,
        patch.description ?? current.description,
        patch.sortOrder ?? current.sort_order,
        pub.status,
        pub.isPublishedInt,
        now,
        id,
      );
    const row = this.db.prepare('SELECT * FROM sections WHERE id = ?').get(id) as unknown as SectionRow;
    return {
      id: row.id,
      unitId: row.unit_id,
      title: row.title,
      description: row.description,
      sortOrder: row.sort_order,
      publicationStatus: row.publication_status,
      isPublished: row.publication_status === 'PUBLISHED',
      lessons: [],
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  createLesson(input: {
    unitId: string;
    sectionId?: string | null;
    slug: string;
    title: string;
    summary: string;
    lessonType: string;
    estimatedMinutes: number;
    learningObjectives?: string[];
    activityOutline?: Array<{
      id?: string;
      title: string;
      activityType: 'WARMUP' | 'CONCEPT' | 'PRACTICE' | 'SUMMARY';
      estimatedMinutes: number;
      description: string;
    }>;
    isOptional?: boolean;
    isReview?: boolean;
    sortOrder: number;
    publicationStatus?: PublicationStatus;
    isPublished?: boolean;
  }): LessonDTO {
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const pub = resolvePublicationStatus(input.publicationStatus, input.isPublished);
    const outline: ActivityOutlineItem[] = (input.activityOutline ?? []).map((item, idx) => ({
      id: item.id ?? `act-${idx + 1}`,
      title: item.title,
      activityType: item.activityType,
      estimatedMinutes: item.estimatedMinutes,
      description: item.description,
    }));

    this.db
      .prepare(`
        INSERT INTO lessons (
          id, unit_id, section_id, slug, title, summary, lesson_type, estimated_minutes,
          learning_objectives_json, activity_outline_json, is_optional, is_review,
          sort_order, publication_status, is_published, extensible_config_json, created_at, updated_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '{}', ?, ?)
      `)
      .run(
        id,
        input.unitId,
        input.sectionId ?? null,
        input.slug,
        input.title,
        input.summary,
        input.lessonType,
        input.estimatedMinutes,
        JSON.stringify(input.learningObjectives ?? []),
        JSON.stringify(outline),
        input.isOptional ? 1 : 0,
        input.isReview ? 1 : 0,
        input.sortOrder,
        pub.status,
        pub.isPublishedInt,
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
      sectionId: string | null;
      slug: string;
      title: string;
      summary: string;
      lessonType: string;
      estimatedMinutes: number;
      learningObjectives: string[];
      activityOutline: Array<{
        id?: string;
        title: string;
        activityType: 'WARMUP' | 'CONCEPT' | 'PRACTICE' | 'SUMMARY';
        estimatedMinutes: number;
        description: string;
      }>;
      isOptional: boolean;
      isReview: boolean;
      sortOrder: number;
      publicationStatus: PublicationStatus;
      isPublished: boolean;
    }>,
  ): LessonDTO | null {
    const current = this.db.prepare('SELECT * FROM lessons WHERE id = ?').get(id) as LessonRow | undefined;
    if (!current) return null;
    const now = new Date().toISOString();
    const pub =
      patch.publicationStatus !== undefined || patch.isPublished !== undefined
        ? resolvePublicationStatus(patch.publicationStatus, patch.isPublished)
        : { status: current.publication_status, isPublishedInt: current.is_published };

    const nextOutline =
      patch.activityOutline !== undefined
        ? JSON.stringify(
            patch.activityOutline.map((item, idx) => ({
              id: item.id ?? `act-${idx + 1}`,
              title: item.title,
              activityType: item.activityType,
              estimatedMinutes: item.estimatedMinutes,
              description: item.description,
            })),
          )
        : current.activity_outline_json;

    this.db
      .prepare(`
        UPDATE lessons
        SET unit_id = ?, section_id = ?, slug = ?, title = ?, summary = ?, lesson_type = ?,
            estimated_minutes = ?, learning_objectives_json = ?, activity_outline_json = ?,
            is_optional = ?, is_review = ?, sort_order = ?, publication_status = ?, is_published = ?, updated_at = ?
        WHERE id = ?
      `)
      .run(
        patch.unitId ?? current.unit_id,
        patch.sectionId !== undefined ? patch.sectionId : current.section_id,
        patch.slug ?? current.slug,
        patch.title ?? current.title,
        patch.summary ?? current.summary,
        patch.lessonType ?? current.lesson_type,
        patch.estimatedMinutes ?? current.estimated_minutes,
        patch.learningObjectives
          ? JSON.stringify(patch.learningObjectives)
          : current.learning_objectives_json,
        nextOutline,
        patch.isOptional !== undefined ? (patch.isOptional ? 1 : 0) : current.is_optional,
        patch.isReview !== undefined ? (patch.isReview ? 1 : 0) : current.is_review,
        patch.sortOrder ?? current.sort_order,
        pub.status,
        pub.isPublishedInt,
        now,
        id,
      );
    const row = this.db.prepare('SELECT * FROM lessons WHERE id = ?').get(id) as unknown as LessonRow;
    return mapLesson(row);
  }

  reorderItems(
    entityType: 'UNIT' | 'SECTION' | 'LESSON',
    parentId: string,
    orderedIds: string[],
  ): void {
    const table =
      entityType === 'UNIT' ? 'units' : entityType === 'SECTION' ? 'sections' : 'lessons';
    const parentCol =
      entityType === 'UNIT' ? 'course_id' : 'unit_id';
    const now = new Date().toISOString();

    this.db.exec('BEGIN');
    try {
      // Shift to negative values first to avoid UNIQUE (parent_id, sort_order) collisions
      orderedIds.forEach((id, idx) => {
        this.db
          .prepare(`UPDATE ${table} SET sort_order = ? WHERE id = ? AND ${parentCol} = ?`)
          .run(-(idx + 10000), id, parentId);
      });
      orderedIds.forEach((id, idx) => {
        this.db
          .prepare(`UPDATE ${table} SET sort_order = ?, updated_at = ? WHERE id = ? AND ${parentCol} = ?`)
          .run(idx + 1, now, id, parentId);
      });
      this.db.exec('COMMIT');
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
  }

  recordContentVersion(input: {
    entityType: ContentVersionDTO['entityType'];
    entityId: string;
    publicationStatus: PublicationStatus;
    snapshot: Record<string, unknown>;
    changedByUserId: string | null;
    changeNote: string;
  }): ContentVersionDTO {
    const row = this.db
      .prepare(
        'SELECT COALESCE(MAX(version_number), 0) AS max_ver FROM content_versions WHERE entity_type = ? AND entity_id = ?',
      )
      .get(input.entityType, input.entityId) as { max_ver: number };
    const versionNumber = row.max_ver + 1;
    const id = crypto.randomUUID();
    const now = new Date().toISOString();

    this.db
      .prepare(`
        INSERT INTO content_versions (id, entity_type, entity_id, version_number, publication_status, snapshot_json, changed_by_user_id, change_note, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        id,
        input.entityType,
        input.entityId,
        versionNumber,
        input.publicationStatus,
        JSON.stringify(input.snapshot),
        input.changedByUserId,
        input.changeNote,
        now,
      );

    return {
      id,
      entityType: input.entityType,
      entityId: input.entityId,
      versionNumber,
      publicationStatus: input.publicationStatus,
      snapshot: input.snapshot,
      changedByUserId: input.changedByUserId,
      changeNote: input.changeNote,
      createdAt: now,
    };
  }

  listContentVersions(
    entityType: ContentVersionDTO['entityType'],
    entityId: string,
  ): ContentVersionDTO[] {
    const rows = this.db
      .prepare(
        'SELECT * FROM content_versions WHERE entity_type = ? AND entity_id = ? ORDER BY version_number DESC LIMIT 20',
      )
      .all(entityType, entityId) as unknown as ContentVersionRow[];
    return rows.map((r) => ({
      id: r.id,
      entityType: r.entity_type,
      entityId: r.entity_id,
      versionNumber: r.version_number,
      publicationStatus: r.publication_status,
      snapshot: safeJsonParse<Record<string, unknown>>(r.snapshot_json, {}),
      changedByUserId: r.changed_by_user_id,
      changeNote: r.change_note,
      createdAt: r.created_at,
    }));
  }
}
