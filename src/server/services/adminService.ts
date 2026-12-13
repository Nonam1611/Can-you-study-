import type {
  AdminOverviewDTO,
  ContentVersionDTO,
  CourseDifficulty,
  CourseDTO,
  LearningPathDTO,
  LearningPathEdgeDTO,
  LearningPathEdgeType,
  LearningPathGraphDTO,
  LearningPathLane,
  LearningPathNodeType,
  LearningPathValidationResult,
  LessonDTO,
  LessonPrerequisiteDTO,
  PaginationMeta,
  PublicationStatus,
  RequiredProgressStatus,
  SectionWithLessonsDTO,
  SubjectDTO,
  SubjectThemeConfig,
  UnitWithLessonsDTO,
  UserDTO,
  UserRole,
} from '../../shared/types.ts';
import { AppError } from '../middleware/errorHandler.ts';
import { CurriculumRepository } from '../repositories/curriculumRepository.ts';
import { LearningPathRepository } from '../repositories/learningPathRepository.ts';
import { LearningRepository } from '../repositories/learningRepository.ts';
import { UserRepository } from '../repositories/userRepository.ts';
import type { CurriculumCache } from './curriculumService.ts';
import {
  buildLearningPathGraph,
  evaluateLessonStates,
  validateLearningPathDAG,
  wouldEdgeCreateCycle,
} from './learningPathEngine.ts';

export class AdminService {
  private readonly userRepo: UserRepository;
  private readonly curriculumRepo: CurriculumRepository;
  private readonly learningRepo: LearningRepository;
  private readonly pathRepo: LearningPathRepository;
  private readonly cache?: CurriculumCache;

  constructor(
    userRepo: UserRepository,
    curriculumRepo: CurriculumRepository,
    learningRepo: LearningRepository,
    pathRepo: LearningPathRepository,
    cache?: CurriculumCache,
  ) {
    this.userRepo = userRepo;
    this.curriculumRepo = curriculumRepo;
    this.learningRepo = learningRepo;
    this.pathRepo = pathRepo;
    this.cache = cache;
  }

  private invalidateCache() {
    this.cache?.invalidateAll();
  }

  private assertPublicationPermission(
    actorRole: UserRole,
    targetStatus: PublicationStatus | undefined,
    isPublishedFlag: boolean | undefined,
  ) {
    const resolved: PublicationStatus | undefined =
      targetStatus ?? (isPublishedFlag === true ? 'PUBLISHED' : isPublishedFlag === false ? 'DRAFT' : undefined);

    if (actorRole === 'TEACHER' && (resolved === 'PUBLISHED' || resolved === 'ARCHIVED')) {
      throw new AppError(
        403,
        'PUBLISH_PERMISSION_DENIED',
        'Giáo viên chỉ có thể lưu Nháp hoặc gửi Chờ duyệt; Quản trị viên phụ trách Xuất bản và Lưu trữ.',
      );
    }
    return resolved;
  }

  getOverview(): AdminOverviewDTO {
    return this.learningRepo.getAdminOverview();
  }

  listUsers() {
    return this.userRepo.listAllUsersWithProfiles();
  }

  updateUserRole(actorUserId: string, targetUserId: string, nextRole: UserRole): UserDTO {
    const target = this.userRepo.findById(targetUserId);
    if (!target) {
      throw new AppError(404, 'USER_NOT_FOUND', 'Không tìm thấy tài khoản người dùng.');
    }
    if (actorUserId === targetUserId && nextRole !== 'ADMIN') {
      throw new AppError(
        400,
        'SELF_DEMOTION_BLOCKED',
        'Không thể tự hạ quyền quản trị viên của chính bạn.',
      );
    }
    return this.userRepo.updateUserRole(targetUserId, nextRole)!;
  }

  listAllSubjects(): SubjectDTO[] {
    return this.curriculumRepo.listSubjects(true);
  }

  createSubject(
    actorUserId: string,
    input: {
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
    },
  ): SubjectDTO {
    const subject = this.curriculumRepo.createSubject(input);
    this.curriculumRepo.recordContentVersion({
      entityType: 'SUBJECT',
      entityId: subject.id,
      publicationStatus: subject.publicationStatus,
      snapshot: subject as unknown as Record<string, unknown>,
      changedByUserId: actorUserId,
      changeNote: 'Tạo môn học mới',
    });
    this.invalidateCache();
    return subject;
  }

  updateSubject(
    actorUserId: string,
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
  ): SubjectDTO {
    const updated = this.curriculumRepo.updateSubject(id, patch);
    if (!updated) {
      throw new AppError(404, 'SUBJECT_NOT_FOUND', 'Không tìm thấy môn học.');
    }
    this.curriculumRepo.recordContentVersion({
      entityType: 'SUBJECT',
      entityId: updated.id,
      publicationStatus: updated.publicationStatus,
      snapshot: updated as unknown as Record<string, unknown>,
      changedByUserId: actorUserId,
      changeNote: 'Cập nhật thông tin môn học',
    });
    this.invalidateCache();
    return updated;
  }

  listAllCoursesPaginated(page = 1, limit = 50): { courses: CourseDTO[]; pagination: PaginationMeta } {
    return this.curriculumRepo.listCoursesPaginated({ includeUnpublished: true, page, limit });
  }

  listAllCourses(): CourseDTO[] {
    return this.curriculumRepo.listCourses({ includeUnpublished: true });
  }

  createCourse(
    actorUserId: string,
    actorRole: UserRole,
    input: {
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
    },
  ): CourseDTO {
    const subject = this.curriculumRepo.findSubjectById(input.subjectId);
    if (!subject) {
      throw new AppError(404, 'SUBJECT_NOT_FOUND', 'Môn học không tồn tại.');
    }

    // If a Teacher creates without explicit status, default to DRAFT instead of PUBLISHED
    const requestedStatus =
      input.publicationStatus ??
      (actorRole === 'TEACHER'
        ? 'DRAFT'
        : input.isPublished === false
          ? 'DRAFT'
          : 'PUBLISHED');

    this.assertPublicationPermission(actorRole, requestedStatus, undefined);

    const course = this.curriculumRepo.createCourse({
      ...input,
      publicationStatus: requestedStatus,
      isPublished: requestedStatus === 'PUBLISHED',
    });

    this.curriculumRepo.recordContentVersion({
      entityType: 'COURSE',
      entityId: course.id,
      publicationStatus: course.publicationStatus,
      snapshot: course as unknown as Record<string, unknown>,
      changedByUserId: actorUserId,
      changeNote: 'Tạo khóa học mới',
    });

    this.invalidateCache();
    return course;
  }

  updateCourse(
    actorUserId: string,
    actorRole: UserRole,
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
  ): CourseDTO {
    this.assertPublicationPermission(actorRole, patch.publicationStatus, patch.isPublished);

    const targetPub =
      patch.publicationStatus ??
      (patch.isPublished === true ? 'PUBLISHED' : patch.isPublished === false ? 'DRAFT' : undefined);

    if (targetPub === 'PUBLISHED') {
      const defaultPath = this.pathRepo.findDefaultPathForCourse(id, true);
      if (defaultPath && defaultPath.publicationStatus === 'PUBLISHED') {
        const validation = this.validateLearningPath(defaultPath.id, false);
        if (!validation.valid) {
          throw new AppError(
            400,
            'INVALID_LEARNING_PATH',
            `Không thể xuất bản khóa học vì lộ trình chưa hợp lệ: ${validation.errors[0]}`,
          );
        }
      }
    }

    const updated = this.curriculumRepo.updateCourse(id, patch);
    if (!updated) {
      throw new AppError(404, 'COURSE_NOT_FOUND', 'Không tìm thấy khóa học.');
    }

    this.curriculumRepo.recordContentVersion({
      entityType: 'COURSE',
      entityId: updated.id,
      publicationStatus: updated.publicationStatus,
      snapshot: updated as unknown as Record<string, unknown>,
      changedByUserId: actorUserId,
      changeNote: `Cập nhật khóa học (${updated.publicationStatus})`,
    });

    this.invalidateCache();
    return updated;
  }

  listCourseStructure(courseId: string): UnitWithLessonsDTO[] {
    const course = this.curriculumRepo.findCourseById(courseId);
    if (!course) {
      throw new AppError(404, 'COURSE_NOT_FOUND', 'Không tìm thấy khóa học.');
    }
    return this.curriculumRepo.listUnitsWithLessons(courseId, true);
  }

  createUnit(
    actorRole: UserRole,
    input: {
      courseId: string;
      title: string;
      description: string;
      learningObjectives?: string[];
      estimatedMinutes?: number;
      sortOrder: number;
      publicationStatus?: PublicationStatus;
      isPublished?: boolean;
    },
  ): UnitWithLessonsDTO {
    const course = this.curriculumRepo.findCourseById(input.courseId);
    if (!course) {
      throw new AppError(404, 'COURSE_NOT_FOUND', 'Khóa học không tồn tại.');
    }
    const requestedStatus =
      input.publicationStatus ??
      (actorRole === 'TEACHER'
        ? 'DRAFT'
        : input.isPublished === false
          ? 'DRAFT'
          : 'PUBLISHED');
    this.assertPublicationPermission(actorRole, requestedStatus, undefined);

    const unit = this.curriculumRepo.createUnit({
      ...input,
      publicationStatus: requestedStatus,
      isPublished: requestedStatus === 'PUBLISHED',
    });
    this.invalidateCache();
    return unit;
  }

  updateUnit(
    actorRole: UserRole,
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
  ): UnitWithLessonsDTO {
    this.assertPublicationPermission(actorRole, patch.publicationStatus, patch.isPublished);
    const updated = this.curriculumRepo.updateUnit(id, patch);
    if (!updated) {
      throw new AppError(404, 'UNIT_NOT_FOUND', 'Không tìm thấy chương học.');
    }
    this.invalidateCache();
    return updated;
  }

  createSection(
    actorRole: UserRole,
    input: {
      unitId: string;
      title: string;
      description: string;
      sortOrder: number;
      publicationStatus?: PublicationStatus;
      isPublished?: boolean;
    },
  ): SectionWithLessonsDTO {
    const unit = this.curriculumRepo.findUnitById(input.unitId);
    if (!unit) {
      throw new AppError(404, 'UNIT_NOT_FOUND', 'Không tìm thấy chương học.');
    }
    const requestedStatus =
      input.publicationStatus ??
      (actorRole === 'TEACHER'
        ? 'DRAFT'
        : input.isPublished === false
          ? 'DRAFT'
          : 'PUBLISHED');
    this.assertPublicationPermission(actorRole, requestedStatus, undefined);

    const section = this.curriculumRepo.createSection({
      ...input,
      publicationStatus: requestedStatus,
      isPublished: requestedStatus === 'PUBLISHED',
    });
    this.invalidateCache();
    return section;
  }

  updateSection(
    actorRole: UserRole,
    id: string,
    patch: Partial<{
      unitId: string;
      title: string;
      description: string;
      sortOrder: number;
      publicationStatus: PublicationStatus;
      isPublished: boolean;
    }>,
  ): SectionWithLessonsDTO {
    this.assertPublicationPermission(actorRole, patch.publicationStatus, patch.isPublished);
    const updated = this.curriculumRepo.updateSection(id, patch);
    if (!updated) {
      throw new AppError(404, 'SECTION_NOT_FOUND', 'Không tìm thấy phân mục.');
    }
    this.invalidateCache();
    return updated;
  }

  createLesson(
    actorUserId: string,
    actorRole: UserRole,
    input: {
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
    },
  ): LessonDTO {
    const unit = this.curriculumRepo.findUnitById(input.unitId);
    if (!unit) {
      throw new AppError(404, 'UNIT_NOT_FOUND', 'Chương học không tồn tại.');
    }
    if (input.sectionId) {
      const section = this.curriculumRepo.findSectionById(input.sectionId);
      if (!section || section.unit_id !== input.unitId) {
        throw new AppError(400, 'INVALID_SECTION', 'Phân mục không thuộc chương học đã chọn.');
      }
    }

    const requestedStatus =
      input.publicationStatus ??
      (actorRole === 'TEACHER'
        ? 'DRAFT'
        : input.isPublished === false
          ? 'DRAFT'
          : 'PUBLISHED');
    this.assertPublicationPermission(actorRole, requestedStatus, undefined);

    const lesson = this.curriculumRepo.createLesson({
      ...input,
      publicationStatus: requestedStatus,
      isPublished: requestedStatus === 'PUBLISHED',
    });

    this.curriculumRepo.recordContentVersion({
      entityType: 'LESSON',
      entityId: lesson.id,
      publicationStatus: lesson.publicationStatus,
      snapshot: lesson as unknown as Record<string, unknown>,
      changedByUserId: actorUserId,
      changeNote: 'Tạo bài học mới',
    });

    this.invalidateCache();
    return lesson;
  }

  updateLesson(
    actorUserId: string,
    actorRole: UserRole,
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
  ): LessonDTO {
    this.assertPublicationPermission(actorRole, patch.publicationStatus, patch.isPublished);
    const updated = this.curriculumRepo.updateLesson(id, patch);
    if (!updated) {
      throw new AppError(404, 'LESSON_NOT_FOUND', 'Không tìm thấy bài học.');
    }

    this.curriculumRepo.recordContentVersion({
      entityType: 'LESSON',
      entityId: updated.id,
      publicationStatus: updated.publicationStatus,
      snapshot: updated as unknown as Record<string, unknown>,
      changedByUserId: actorUserId,
      changeNote: `Cập nhật bài học (${updated.publicationStatus})`,
    });

    this.invalidateCache();
    return updated;
  }

  reorderCurriculumItems(input: {
    entityType: 'UNIT' | 'SECTION' | 'LESSON';
    parentId: string;
    orderedIds: string[];
  }) {
    this.curriculumRepo.reorderItems(input.entityType, input.parentId, input.orderedIds);
    this.invalidateCache();
  }

  addLessonPrerequisite(
    lessonId: string,
    prerequisiteLessonId: string,
    requiredStatus: RequiredProgressStatus,
  ): LessonPrerequisiteDTO {
    if (lessonId === prerequisiteLessonId) {
      throw new AppError(
        400,
        'CIRCULAR_DEPENDENCY',
        'Bài học không thể tự làm điều kiện tiên quyết của chính nó.',
      );
    }
    const targetInfo = this.curriculumRepo.findLessonWithCourse(lessonId);
    const prereqInfo = this.curriculumRepo.findLessonWithCourse(prerequisiteLessonId);
    if (!targetInfo || !prereqInfo) {
      throw new AppError(404, 'LESSON_NOT_FOUND', 'Không tìm thấy bài học để thiết lập tiên quyết.');
    }
    if (targetInfo.courseId !== prereqInfo.courseId) {
      throw new AppError(
        400,
        'CROSS_COURSE_PREREQUISITE',
        'Điều kiện tiên quyết cấp bài học phải thuộc cùng một khóa học.',
      );
    }

    const units = this.curriculumRepo.listUnitsWithLessons(targetInfo.courseId, true);
    const allLessonIds = units.flatMap((u) => u.lessons.map((l) => l.id));
    const existingPrereqs = this.pathRepo.listPrerequisitesForCourse(targetInfo.courseId);

    const hasCycle = wouldEdgeCreateCycle(
      allLessonIds,
      existingPrereqs.map((p) => ({
        sourceId: p.prerequisiteLessonId,
        targetId: p.lessonId,
      })),
      { sourceId: prerequisiteLessonId, targetId: lessonId },
    );

    if (hasCycle) {
      throw new AppError(
        400,
        'CIRCULAR_DEPENDENCY',
        'Không thể thêm điều kiện tiên quyết vì tạo ra vòng lặp phụ thuộc giữa các bài học.',
      );
    }

    const created = this.pathRepo.addLessonPrerequisite({
      lessonId,
      prerequisiteLessonId,
      requiredStatus,
    });
    this.invalidateCache();
    return created;
  }

  removeLessonPrerequisite(lessonId: string, prerequisiteLessonId: string): void {
    const removed = this.pathRepo.removeLessonPrerequisite(lessonId, prerequisiteLessonId);
    if (!removed) {
      throw new AppError(404, 'PREREQUISITE_NOT_FOUND', 'Không tìm thấy quan hệ tiên quyết.');
    }
    this.invalidateCache();
  }

  getCourseLearningPathForAdmin(courseId: string): LearningPathGraphDTO | null {
    const course = this.curriculumRepo.findCourseById(courseId);
    if (!course) {
      throw new AppError(404, 'COURSE_NOT_FOUND', 'Không tìm thấy khóa học.');
    }
    const lp = this.pathRepo.findDefaultPathForCourse(courseId, true);
    if (!lp) return null;

    const rawNodes = this.pathRepo.listNodesForPath(lp.id, true);
    const edges = this.pathRepo.listEdgesForPath(lp.id);
    const prerequisites = this.pathRepo.listPrerequisitesForCourse(courseId);
    const units = this.curriculumRepo.listUnitsWithLessons(courseId, true);
    const allLessons = units.flatMap((u) => u.lessons);

    const lessonStates = evaluateLessonStates({
      lessons: allLessons.map((l) => ({ id: l.id, title: l.title, isOptional: l.isOptional })),
      prerequisites,
      pathNodes: rawNodes.map((n) => ({ id: n.id, lessonId: n.lessonId, nodeType: n.nodeType })),
      pathEdges: edges,
      progressByLessonId: new Map(),
    });

    return buildLearningPathGraph({
      learningPath: lp,
      rawNodes,
      edges,
      prerequisites,
      lessonStates,
      requirePublishedLessons: false,
    });
  }

  createLearningPath(
    actorUserId: string,
    actorRole: UserRole,
    input: {
      courseId: string;
      title: string;
      slug: string;
      description: string;
      isDefault: boolean;
      publicationStatus: PublicationStatus;
    },
  ): LearningPathDTO {
    const course = this.curriculumRepo.findCourseById(input.courseId);
    if (!course) {
      throw new AppError(404, 'COURSE_NOT_FOUND', 'Khóa học không tồn tại.');
    }
    const status = actorRole === 'TEACHER' ? 'DRAFT' : input.publicationStatus;
    this.assertPublicationPermission(actorRole, status, undefined);

    const lp = this.pathRepo.createPath({ ...input, publicationStatus: status });
    this.curriculumRepo.recordContentVersion({
      entityType: 'LEARNING_PATH',
      entityId: lp.id,
      publicationStatus: lp.publicationStatus,
      snapshot: lp as unknown as Record<string, unknown>,
      changedByUserId: actorUserId,
      changeNote: 'Tạo lộ trình học tập mới',
    });
    this.invalidateCache();
    return lp;
  }

  createLearningPathNode(input: {
    learningPathId: string;
    lessonId?: string | null;
    unitId?: string | null;
    sectionId?: string | null;
    nodeType: LearningPathNodeType;
    title: string;
    description: string;
    lane: LearningPathLane;
    tierIndex: number;
    sortOrder: number;
    isRequired: boolean;
    publicationStatus: PublicationStatus;
  }) {
    const lp = this.pathRepo.findPathById(input.learningPathId);
    if (!lp) {
      throw new AppError(404, 'LEARNING_PATH_NOT_FOUND', 'Không tìm thấy lộ trình.');
    }
    if (input.lessonId) {
      const lessonInfo = this.curriculumRepo.findLessonWithCourse(input.lessonId);
      if (!lessonInfo || lessonInfo.courseId !== lp.courseId) {
        throw new AppError(400, 'INVALID_LESSON_REFERENCE', 'Bài học được gán không thuộc khóa học của lộ trình.');
      }
    }
    const created = this.pathRepo.createNode({
      ...input,
      lessonId: input.lessonId ?? null,
      unitId: input.unitId ?? null,
      sectionId: input.sectionId ?? null,
    });
    this.invalidateCache();
    return created;
  }

  createLearningPathEdge(input: {
    learningPathId: string;
    sourceNodeId: string;
    targetNodeId: string;
    edgeType: LearningPathEdgeType;
    minRequiredStatus: RequiredProgressStatus;
  }): LearningPathEdgeDTO {
    const lp = this.pathRepo.findPathById(input.learningPathId);
    if (!lp) {
      throw new AppError(404, 'LEARNING_PATH_NOT_FOUND', 'Không tìm thấy lộ trình.');
    }
    const nodes = this.pathRepo.listNodesForPath(lp.id, true);
    const nodeIds = new Set(nodes.map((n) => n.id));
    if (!nodeIds.has(input.sourceNodeId) || !nodeIds.has(input.targetNodeId)) {
      throw new AppError(400, 'INVALID_NODE_REFERENCE', 'Nút nguồn hoặc nút đích không thuộc lộ trình này.');
    }
    const existingEdges = this.pathRepo.listEdgesForPath(lp.id);
    const createsCycle = wouldEdgeCreateCycle(
      Array.from(nodeIds),
      existingEdges.map((e) => ({ sourceId: e.sourceNodeId, targetId: e.targetNodeId })),
      { sourceId: input.sourceNodeId, targetId: input.targetNodeId },
    );

    if (createsCycle) {
      throw new AppError(
        400,
        'CIRCULAR_DEPENDENCY',
        'Không thể tạo liên kết vì sẽ hình thành chu trình (phụ thuộc vòng) trong lộ trình học tập.',
      );
    }

    const edge = this.pathRepo.createEdge(input);
    this.invalidateCache();
    return edge;
  }

  deleteLearningPathEdge(edgeId: string): void {
    const ok = this.pathRepo.deleteEdge(edgeId);
    if (!ok) {
      throw new AppError(404, 'EDGE_NOT_FOUND', 'Không tìm thấy liên kết lộ trình.');
    }
    this.invalidateCache();
  }

  validateLearningPath(
    pathId: string,
    requirePublishedLessons = false,
  ): LearningPathValidationResult {
    const lp = this.pathRepo.findPathById(pathId);
    if (!lp) {
      throw new AppError(404, 'LEARNING_PATH_NOT_FOUND', 'Không tìm thấy lộ trình.');
    }
    const nodes = this.pathRepo.listNodesForPath(lp.id, true);
    const edges = this.pathRepo.listEdgesForPath(lp.id);
    return validateLearningPathDAG({
      nodes: nodes.map((n) => ({
        id: n.id,
        title: n.title,
        lessonId: n.lessonId,
        nodeType: n.nodeType,
        publicationStatus: n.publicationStatus,
        lessonPublicationStatus: n.lessonPublicationStatus,
      })),
      edges,
      requirePublishedLessons,
    });
  }

  transitionPublicationStatus(
    actorUserId: string,
    actorRole: UserRole,
    input: {
      entityType: ContentVersionDTO['entityType'];
      entityId: string;
      targetStatus: PublicationStatus;
      changeNote: string;
    },
  ) {
    this.assertPublicationPermission(actorRole, input.targetStatus, undefined);

    let snapshot: Record<string, unknown> | null = null;
    const isPub = input.targetStatus === 'PUBLISHED';

    if (input.entityType === 'SUBJECT') {
      const updated = this.curriculumRepo.updateSubject(input.entityId, {
        publicationStatus: input.targetStatus,
        isPublished: isPub,
      });
      if (!updated) throw new AppError(404, 'SUBJECT_NOT_FOUND', 'Không tìm thấy môn học.');
      snapshot = updated as unknown as Record<string, unknown>;
    } else if (input.entityType === 'COURSE') {
      if (isPub) {
        const units = this.curriculumRepo.listUnitsWithLessons(input.entityId, true);
        if (units.length === 0) {
          throw new AppError(
            400,
            'INVALID_COURSE_CONTENT',
            'Khóa học cần có ít nhất một chương học trước khi xuất bản.',
          );
        }
      }
      const updated = this.curriculumRepo.updateCourse(input.entityId, {
        publicationStatus: input.targetStatus,
        isPublished: isPub,
      });
      if (!updated) throw new AppError(404, 'COURSE_NOT_FOUND', 'Không tìm thấy khóa học.');
      snapshot = updated as unknown as Record<string, unknown>;
    } else if (input.entityType === 'UNIT') {
      const updated = this.curriculumRepo.updateUnit(input.entityId, {
        publicationStatus: input.targetStatus,
        isPublished: isPub,
      });
      if (!updated) throw new AppError(404, 'UNIT_NOT_FOUND', 'Không tìm thấy chương học.');
      snapshot = updated as unknown as Record<string, unknown>;
    } else if (input.entityType === 'SECTION') {
      const updated = this.curriculumRepo.updateSection(input.entityId, {
        publicationStatus: input.targetStatus,
        isPublished: isPub,
      });
      if (!updated) throw new AppError(404, 'SECTION_NOT_FOUND', 'Không tìm thấy phân mục.');
      snapshot = updated as unknown as Record<string, unknown>;
    } else if (input.entityType === 'LESSON') {
      const updated = this.curriculumRepo.updateLesson(input.entityId, {
        publicationStatus: input.targetStatus,
        isPublished: isPub,
      });
      if (!updated) throw new AppError(404, 'LESSON_NOT_FOUND', 'Không tìm thấy bài học.');
      snapshot = updated as unknown as Record<string, unknown>;
    } else if (input.entityType === 'LEARNING_PATH') {
      if (isPub) {
        const validation = this.validateLearningPath(input.entityId, true);
        if (!validation.valid) {
          throw new AppError(
            400,
            'INVALID_LEARNING_PATH',
            `Không thể xuất bản lộ trình: ${validation.errors.join(' ')}`,
            validation,
          );
        }
      }
      const updated = this.pathRepo.updatePathStatus(
        input.entityId,
        input.targetStatus,
        isPub,
      );
      if (!updated) throw new AppError(404, 'LEARNING_PATH_NOT_FOUND', 'Không tìm thấy lộ trình.');
      snapshot = updated as unknown as Record<string, unknown>;
    }

    const version = this.curriculumRepo.recordContentVersion({
      entityType: input.entityType,
      entityId: input.entityId,
      publicationStatus: input.targetStatus,
      snapshot: snapshot ?? {},
      changedByUserId: actorUserId,
      changeNote: input.changeNote || `Chuyển trạng thái sang ${input.targetStatus}`,
    });

    this.invalidateCache();
    return { entity: snapshot, version };
  }

  listContentVersions(entityType: ContentVersionDTO['entityType'], entityId: string) {
    return this.curriculumRepo.listContentVersions(entityType, entityId);
  }
}
