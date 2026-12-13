import crypto from 'node:crypto';
import type {
  ActivityOutlineItem,
  LearningPathDTO,
  LearningPathEdgeDTO,
  LearningPathEdgeType,
  LearningPathLane,
  LearningPathNodeType,
  LessonPrerequisiteDTO,
  PublicationStatus,
  RequiredProgressStatus,
} from '../../shared/types.ts';
import type { EduQuestDatabase } from '../db/database.ts';

interface LearningPathRow {
  id: string;
  course_id: string;
  title: string;
  slug: string;
  description: string;
  is_default: number;
  publication_status: PublicationStatus;
  version: number;
  created_at: string;
  updated_at: string;
}

interface LearningPathNodeRow {
  id: string;
  learning_path_id: string;
  lesson_id: string | null;
  unit_id: string | null;
  section_id: string | null;
  node_type: LearningPathNodeType;
  title: string;
  description: string;
  lane: LearningPathLane;
  tier_index: number;
  sort_order: number;
  is_required: number;
  publication_status: PublicationStatus;
  estimated_minutes: number | null;
  learning_objectives_json: string | null;
  activity_outline_json: string | null;
  lesson_publication_status: PublicationStatus | null;
  created_at: string;
  updated_at: string;
}

interface LearningPathEdgeRow {
  id: string;
  learning_path_id: string;
  source_node_id: string;
  target_node_id: string;
  edge_type: LearningPathEdgeType;
  min_required_status: RequiredProgressStatus;
  created_at: string;
  updated_at: string;
}

interface LessonPrerequisiteRow {
  id: string;
  lesson_id: string;
  prerequisite_lesson_id: string;
  prerequisite_title?: string;
  required_status: RequiredProgressStatus;
  created_at: string;
  updated_at: string;
}

function safeParseJson<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function mapPath(row: LearningPathRow): LearningPathDTO {
  return {
    id: row.id,
    courseId: row.course_id,
    title: row.title,
    slug: row.slug,
    description: row.description,
    isDefault: row.is_default === 1,
    publicationStatus: row.publication_status,
    version: row.version,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapEdge(row: LearningPathEdgeRow): LearningPathEdgeDTO {
  return {
    id: row.id,
    learningPathId: row.learning_path_id,
    sourceNodeId: row.source_node_id,
    targetNodeId: row.target_node_id,
    edgeType: row.edge_type,
    minRequiredStatus: row.min_required_status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapPrereq(row: LessonPrerequisiteRow): LessonPrerequisiteDTO {
  return {
    id: row.id,
    lessonId: row.lesson_id,
    prerequisiteLessonId: row.prerequisite_lesson_id,
    prerequisiteTitle: row.prerequisite_title,
    requiredStatus: row.required_status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class LearningPathRepository {
  private readonly db: EduQuestDatabase;

  constructor(db: EduQuestDatabase) {
    this.db = db;
  }

  findDefaultPathForCourse(
    courseId: string,
    includeUnpublished = false,
  ): LearningPathDTO | null {
    const row = this.db
      .prepare(`
        SELECT * FROM learning_paths
        WHERE course_id = ? ${includeUnpublished ? '' : "AND publication_status = 'PUBLISHED'"}
        ORDER BY is_default DESC, created_at ASC
        LIMIT 1
      `)
      .get(courseId) as LearningPathRow | undefined;
    return row ? mapPath(row) : null;
  }

  findPathById(pathId: string): LearningPathDTO | null {
    const row = this.db
      .prepare('SELECT * FROM learning_paths WHERE id = ?')
      .get(pathId) as LearningPathRow | undefined;
    return row ? mapPath(row) : null;
  }

  listNodesForPath(pathId: string, includeUnpublished = false) {
    const rows = this.db
      .prepare(`
        SELECT n.*,
          l.estimated_minutes AS estimated_minutes,
          l.learning_objectives_json AS learning_objectives_json,
          l.activity_outline_json AS activity_outline_json,
          l.publication_status AS lesson_publication_status
        FROM learning_path_nodes n
        LEFT JOIN lessons l ON l.id = n.lesson_id
        WHERE n.learning_path_id = ?
          ${includeUnpublished ? '' : "AND n.publication_status = 'PUBLISHED' AND (n.lesson_id IS NULL OR l.publication_status = 'PUBLISHED')"}
        ORDER BY n.tier_index ASC, n.sort_order ASC, n.created_at ASC
      `)
      .all(pathId) as unknown as LearningPathNodeRow[];

    return rows.map((row) => ({
      id: row.id,
      learningPathId: row.learning_path_id,
      lessonId: row.lesson_id,
      unitId: row.unit_id,
      sectionId: row.section_id,
      nodeType: row.node_type,
      title: row.title,
      description: row.description,
      lane: row.lane,
      tierIndex: row.tier_index,
      sortOrder: row.sort_order,
      isRequired: row.is_required === 1,
      publicationStatus: row.publication_status,
      estimatedMinutes: row.estimated_minutes ?? 10,
      learningObjectives: safeParseJson<string[]>(row.learning_objectives_json, []),
      activityOutline: safeParseJson<ActivityOutlineItem[]>(row.activity_outline_json, []),
      lessonPublicationStatus: row.lesson_publication_status,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }));
  }

  listEdgesForPath(pathId: string): LearningPathEdgeDTO[] {
    const rows = this.db
      .prepare('SELECT * FROM learning_path_edges WHERE learning_path_id = ? ORDER BY created_at ASC')
      .all(pathId) as unknown as LearningPathEdgeRow[];
    return rows.map(mapEdge);
  }

  listPrerequisitesForCourse(courseId: string): LessonPrerequisiteDTO[] {
    const rows = this.db
      .prepare(`
        SELECT lp.*, req.title AS prerequisite_title
        FROM lesson_prerequisites lp
        INNER JOIN lessons l ON l.id = lp.lesson_id
        INNER JOIN units u ON u.id = l.unit_id
        INNER JOIN lessons req ON req.id = lp.prerequisite_lesson_id
        WHERE u.course_id = ?
        ORDER BY lp.created_at ASC
      `)
      .all(courseId) as unknown as LessonPrerequisiteRow[];
    return rows.map(mapPrereq);
  }

  listPrerequisitesForLesson(lessonId: string): LessonPrerequisiteDTO[] {
    const rows = this.db
      .prepare(`
        SELECT lp.*, req.title AS prerequisite_title
        FROM lesson_prerequisites lp
        INNER JOIN lessons req ON req.id = lp.prerequisite_lesson_id
        WHERE lp.lesson_id = ?
        ORDER BY lp.created_at ASC
      `)
      .all(lessonId) as unknown as LessonPrerequisiteRow[];
    return rows.map(mapPrereq);
  }

  createPath(input: {
    courseId: string;
    title: string;
    slug: string;
    description: string;
    isDefault: boolean;
    publicationStatus: PublicationStatus;
  }): LearningPathDTO {
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    if (input.isDefault) {
      this.db
        .prepare('UPDATE learning_paths SET is_default = 0 WHERE course_id = ?')
        .run(input.courseId);
    }
    this.db
      .prepare(`
        INSERT INTO learning_paths (id, course_id, title, slug, description, is_default, publication_status, version, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
      `)
      .run(
        id,
        input.courseId,
        input.title,
        input.slug,
        input.description,
        input.isDefault ? 1 : 0,
        input.publicationStatus,
        now,
        now,
      );
    return this.findPathById(id)!;
  }

  updatePathStatus(
    pathId: string,
    publicationStatus: PublicationStatus,
    incrementVersion = false,
  ): LearningPathDTO | null {
    const current = this.findPathById(pathId);
    if (!current) return null;
    const now = new Date().toISOString();
    const nextVersion = incrementVersion ? current.version + 1 : current.version;
    this.db
      .prepare(
        'UPDATE learning_paths SET publication_status = ?, version = ?, updated_at = ? WHERE id = ?',
      )
      .run(publicationStatus, nextVersion, now, pathId);
    return this.findPathById(pathId);
  }

  findNodeById(nodeId: string) {
    return this.db
      .prepare('SELECT * FROM learning_path_nodes WHERE id = ?')
      .get(nodeId) as LearningPathNodeRow | undefined;
  }

  createNode(input: {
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
  }) {
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    this.db
      .prepare(`
        INSERT INTO learning_path_nodes (
          id, learning_path_id, lesson_id, unit_id, section_id, node_type, title, description,
          lane, tier_index, sort_order, is_required, publication_status, metadata_json, created_at, updated_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '{}', ?, ?)
      `)
      .run(
        id,
        input.learningPathId,
        input.lessonId,
        input.unitId,
        input.sectionId,
        input.nodeType,
        input.title,
        input.description,
        input.lane,
        input.tierIndex,
        input.sortOrder,
        input.isRequired ? 1 : 0,
        input.publicationStatus,
        now,
        now,
      );
    return this.listNodesForPath(input.learningPathId, true).find((n) => n.id === id)!;
  }

  createEdge(input: {
    learningPathId: string;
    sourceNodeId: string;
    targetNodeId: string;
    edgeType: LearningPathEdgeType;
    minRequiredStatus: RequiredProgressStatus;
  }): LearningPathEdgeDTO {
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    this.db
      .prepare(`
        INSERT INTO learning_path_edges (id, learning_path_id, source_node_id, target_node_id, edge_type, min_required_status, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        id,
        input.learningPathId,
        input.sourceNodeId,
        input.targetNodeId,
        input.edgeType,
        input.minRequiredStatus,
        now,
        now,
      );
    const row = this.db
      .prepare('SELECT * FROM learning_path_edges WHERE id = ?')
      .get(id) as unknown as LearningPathEdgeRow;
    return mapEdge(row);
  }

  deleteEdge(edgeId: string): boolean {
    const result = this.db.prepare('DELETE FROM learning_path_edges WHERE id = ?').run(edgeId);
    return Number(result.changes) > 0;
  }

  deleteNode(nodeId: string): boolean {
    const result = this.db.prepare('DELETE FROM learning_path_nodes WHERE id = ?').run(nodeId);
    return Number(result.changes) > 0;
  }

  addLessonPrerequisite(input: {
    lessonId: string;
    prerequisiteLessonId: string;
    requiredStatus: RequiredProgressStatus;
  }): LessonPrerequisiteDTO {
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    this.db
      .prepare(`
        INSERT INTO lesson_prerequisites (id, lesson_id, prerequisite_lesson_id, required_status, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?)
        ON CONFLICT (lesson_id, prerequisite_lesson_id) DO UPDATE SET
          required_status = excluded.required_status,
          updated_at = excluded.updated_at
      `)
      .run(id, input.lessonId, input.prerequisiteLessonId, input.requiredStatus, now, now);

    const row = this.db
      .prepare(`
        SELECT lp.*, req.title AS prerequisite_title
        FROM lesson_prerequisites lp
        INNER JOIN lessons req ON req.id = lp.prerequisite_lesson_id
        WHERE lp.lesson_id = ? AND lp.prerequisite_lesson_id = ?
      `)
      .get(input.lessonId, input.prerequisiteLessonId) as unknown as LessonPrerequisiteRow;
    return mapPrereq(row);
  }

  removeLessonPrerequisite(lessonId: string, prerequisiteLessonId: string): boolean {
    const result = this.db
      .prepare(
        'DELETE FROM lesson_prerequisites WHERE lesson_id = ? AND prerequisite_lesson_id = ?',
      )
      .run(lessonId, prerequisiteLessonId);
    return Number(result.changes) > 0;
  }
}
