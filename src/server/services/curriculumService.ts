import type {
  CourseDetailDTO,
  CourseDifficulty,
  CourseDTO,
  LearningPathGraphDTO,
  LessonDTO,
  PaginationMeta,
  SubjectDTO,
  UnitWithLessonsDTO,
} from '../../shared/types.ts';
import { AppError } from '../middleware/errorHandler.ts';
import { CurriculumRepository } from '../repositories/curriculumRepository.ts';
import { LearningPathRepository } from '../repositories/learningPathRepository.ts';
import { LearningRepository } from '../repositories/learningRepository.ts';
import { QuestionRepository } from '../repositories/questionRepository.ts';
import {
  buildLearningPathGraph,
  evaluateLessonStates,
} from './learningPathEngine.ts';

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

export class CurriculumCache {
  private readonly store = new Map<string, CacheEntry<unknown>>();
  private readonly ttlMs: number;

  constructor(ttlMs = 30_000) {
    this.ttlMs = ttlMs;
  }

  get<T>(key: string): T | null {
    const entry = this.store.get(key);
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) {
      this.store.delete(key);
      return null;
    }
    return entry.value as T;
  }

  set<T>(key: string, value: T): void {
    this.store.set(key, {
      value,
      expiresAt: Date.now() + this.ttlMs,
    });
  }

  invalidateAll(): void {
    this.store.clear();
  }
}

export class CurriculumService {
  private readonly curriculumRepo: CurriculumRepository;
  private readonly learningRepo: LearningRepository;
  private readonly pathRepo: LearningPathRepository;
  private readonly questionRepo?: QuestionRepository;
  public readonly cache: CurriculumCache;

  constructor(
    curriculumRepo: CurriculumRepository,
    learningRepo: LearningRepository,
    pathRepo: LearningPathRepository,
    cache = new CurriculumCache(),
    questionRepo?: QuestionRepository,
  ) {
    this.curriculumRepo = curriculumRepo;
    this.learningRepo = learningRepo;
    this.pathRepo = pathRepo;
    this.cache = cache;
    this.questionRepo = questionRepo;
  }

  listSubjects(): SubjectDTO[] {
    const cached = this.cache.get<SubjectDTO[]>('subjects:public');
    if (cached) return cached;
    const subjects = this.curriculumRepo.listSubjects(false);
    this.cache.set('subjects:public', subjects);
    return subjects;
  }

  getSubjectDetail(slug: string): { subject: SubjectDTO; courses: CourseDTO[] } {
    const cacheKey = `subject:${slug}`;
    const cached = this.cache.get<{ subject: SubjectDTO; courses: CourseDTO[] }>(cacheKey);
    if (cached) return cached;

    const subject = this.curriculumRepo.findSubjectBySlug(slug, false);
    if (!subject) {
      throw new AppError(404, 'SUBJECT_NOT_FOUND', 'Không tìm thấy môn học yêu cầu.');
    }
    const courses = this.curriculumRepo.listCourses({ subjectSlug: slug, includeUnpublished: false });
    const result = { subject, courses };
    this.cache.set(cacheKey, result);
    return result;
  }

  listCoursesPaginated(
    filters: {
      subjectSlug?: string;
      difficulty?: CourseDifficulty;
      search?: string;
      tag?: string;
      page?: number;
      limit?: number;
    },
    userId?: string,
  ): { courses: CourseDTO[]; pagination: PaginationMeta } {
    const cacheKey = `courses:${JSON.stringify(filters)}`;
    let baseResult = this.cache.get<{ courses: CourseDTO[]; pagination: PaginationMeta }>(cacheKey);
    if (!baseResult) {
      baseResult = this.curriculumRepo.listCoursesPaginated({
        ...filters,
        includeUnpublished: false,
      });
      this.cache.set(cacheKey, baseResult);
    }

    if (!userId || baseResult.courses.length === 0) {
      return baseResult;
    }

    const enrollments = this.learningRepo.listEnrollmentsForUser(userId);
    const enrolledIds = new Set(
      enrollments.filter((e) => e.status !== 'DROPPED').map((e) => e.courseId),
    );
    const countsMap = this.learningRepo.getBatchCourseCompletionCounts(
      userId,
      baseResult.courses.map((c) => c.id),
    );

    return {
      pagination: baseResult.pagination,
      courses: baseResult.courses.map((course) => ({
        ...course,
        isEnrolled: enrolledIds.has(course.id),
        completedLessonCount: countsMap.get(course.id)?.completed ?? 0,
      })),
    };
  }

  listCourses(
    filters: { subjectSlug?: string; difficulty?: CourseDifficulty; search?: string; tag?: string },
    userId?: string,
  ): CourseDTO[] {
    return this.listCoursesPaginated({ ...filters, page: 1, limit: 100 }, userId).courses;
  }

  private getPublishedCourseBase(slug: string): {
    course: CourseDTO;
    subject: SubjectDTO;
    units: UnitWithLessonsDTO[];
    learningPath: ReturnType<LearningPathRepository['findDefaultPathForCourse']>;
    rawNodes: ReturnType<LearningPathRepository['listNodesForPath']>;
    edges: ReturnType<LearningPathRepository['listEdgesForPath']>;
    prerequisites: ReturnType<LearningPathRepository['listPrerequisitesForCourse']>;
  } {
    const cacheKey = `course-base:${slug}`;
    const cached = this.cache.get<ReturnType<CurriculumService['getPublishedCourseBase']>>(cacheKey);
    if (cached) return cached;

    const course = this.curriculumRepo.findCourseBySlug(slug, false);
    if (!course || course.publicationStatus !== 'PUBLISHED') {
      throw new AppError(404, 'COURSE_NOT_FOUND', 'Không tìm thấy khóa học yêu cầu.');
    }

    const subject = this.curriculumRepo.findSubjectById(course.subjectId);
    if (!subject || subject.publicationStatus !== 'PUBLISHED') {
      throw new AppError(404, 'SUBJECT_NOT_FOUND', 'Môn học của khóa học này chưa được xuất bản.');
    }

    const units = this.curriculumRepo.listUnitsWithLessons(course.id, false);
    const learningPath = this.pathRepo.findDefaultPathForCourse(course.id, false);
    const rawNodes = learningPath ? this.pathRepo.listNodesForPath(learningPath.id, false) : [];
    const edges = learningPath ? this.pathRepo.listEdgesForPath(learningPath.id) : [];
    const prerequisites = this.pathRepo.listPrerequisitesForCourse(course.id);

    const base = {
      course,
      subject,
      units,
      learningPath,
      rawNodes,
      edges,
      prerequisites,
    };
    this.cache.set(cacheKey, base);
    return base;
  }

  getCourseDetail(slug: string, userId?: string): CourseDetailDTO {
    const base = this.getPublishedCourseBase(slug);
    const { course, subject, units, learningPath, rawNodes, edges, prerequisites } = base;

    const enrollment = userId ? this.learningRepo.findEnrollment(userId, course.id) : null;
    const progressRows = userId ? this.learningRepo.listProgressForCourse(userId, course.id) : [];
    const progressByLesson = new Map(progressRows.map((p) => [p.lessonId, p]));

    const allLessons = units.flatMap((u) => u.lessons);
    const interactiveStats = this.questionRepo
      ? this.questionRepo.getInteractiveLessonStatsForCourse(allLessons.map((l) => l.id))
      : new Map<string, { activityCount: number; questionCount: number }>();

    const lessonStates = evaluateLessonStates({
      lessons: allLessons.map((l) => ({ id: l.id, title: l.title, isOptional: l.isOptional })),
      prerequisites,
      pathNodes: rawNodes.map((n) => ({ id: n.id, lessonId: n.lessonId, nodeType: n.nodeType })),
      pathEdges: edges,
      progressByLessonId: progressByLesson,
    });

    const pathGraph: LearningPathGraphDTO | null = learningPath
      ? buildLearningPathGraph({
          learningPath,
          rawNodes,
          edges,
          prerequisites,
          lessonStates,
          requirePublishedLessons: true,
        })
      : null;

    let totalLessons = 0;
    let completedLessons = 0;
    let masteredLessons = 0;
    let inProgressLessons = 0;
    let availableLessons = 0;
    let lockedLessons = 0;
    let reviewRequiredLessons = 0;

    const enrichLesson = (lesson: LessonDTO): LessonDTO => {
      const progress = progressByLesson.get(lesson.id);
      const state = lessonStates.get(lesson.id);
      const learningStatus = state?.learningStatus ?? 'AVAILABLE';
      const p3Stats = interactiveStats.get(lesson.id);

      return {
        ...lesson,
        progressStatus: learningStatus,
        learningStatus,
        completionPercent: progress?.completionPercent ?? (learningStatus === 'COMPLETED' || learningStatus === 'MASTERED' ? 100 : 0),
        isLocked: state?.isLocked ?? false,
        unlockReason: state?.unlockReason ?? null,
        prerequisiteLessonIds: state?.prerequisiteLessonIds ?? [],
        missingPrerequisites: state?.missingPrerequisites ?? [],
        interactiveActivityCount: p3Stats?.activityCount ?? 0,
        interactiveQuestionCount: p3Stats?.questionCount ?? 0,
      };
    };

    const enrichedUnits = units.map((unit) => {
      const enrichedLessons = unit.lessons.map((lesson) => {
        totalLessons += 1;
        const enriched = enrichLesson(lesson);
        switch (enriched.learningStatus) {
          case 'COMPLETED':
            completedLessons += 1;
            break;
          case 'MASTERED':
            masteredLessons += 1;
            completedLessons += 1;
            break;
          case 'IN_PROGRESS':
            inProgressLessons += 1;
            break;
          case 'REVIEW_REQUIRED':
            reviewRequiredLessons += 1;
            break;
          case 'LOCKED':
            lockedLessons += 1;
            break;
          default:
            availableLessons += 1;
            break;
        }
        return enriched;
      });

      const lessonById = new Map(enrichedLessons.map((l) => [l.id, l]));
      const enrichedSections = unit.sections.map((sec) => ({
        ...sec,
        lessons: sec.lessons.map((l) => lessonById.get(l.id) ?? enrichLesson(l)),
      }));

      return {
        ...unit,
        sections: enrichedSections,
        lessons: enrichedLessons,
      };
    });

    const completionPercent =
      totalLessons > 0 ? Math.round((completedLessons / totalLessons) * 100) : 0;

    const flatLessons = enrichedUnits.flatMap((u) => u.lessons);
    const continueLessonId =
      pathGraph?.nextRecommendedLessonId ??
      flatLessons.find((l) => l.learningStatus === 'IN_PROGRESS')?.id ??
      flatLessons.find((l) => l.learningStatus === 'REVIEW_REQUIRED')?.id ??
      flatLessons.find((l) => l.learningStatus === 'AVAILABLE')?.id ??
      null;

    return {
      course: {
        ...course,
        isEnrolled: Boolean(enrollment && enrollment.status !== 'DROPPED'),
        completedLessonCount: completedLessons,
      },
      subject,
      units: enrichedUnits,
      learningPath: pathGraph,
      enrollment,
      progressSummary: {
        totalLessons,
        completedLessons,
        masteredLessons,
        inProgressLessons,
        availableLessons,
        lockedLessons,
        reviewRequiredLessons,
        completionPercent,
      },
      continueLessonId,
    };
  }

  getCourseCurriculum(slug: string, userId?: string) {
    const detail = this.getCourseDetail(slug, userId);
    return {
      course: detail.course,
      units: detail.units,
      progressSummary: detail.progressSummary,
    };
  }

  getCourseLearningPath(slug: string, userId?: string): LearningPathGraphDTO {
    const detail = this.getCourseDetail(slug, userId);
    if (!detail.learningPath) {
      throw new AppError(404, 'LEARNING_PATH_NOT_FOUND', 'Khóa học này chưa có lộ trình học tập được xuất bản.');
    }
    return detail.learningPath;
  }

  getLessonAvailability(lessonId: string, userId?: string) {
    const found = this.curriculumRepo.findLessonWithCourse(lessonId);
    if (!found || found.lesson.publicationStatus !== 'PUBLISHED') {
      throw new AppError(404, 'LESSON_NOT_FOUND', 'Không tìm thấy bài học hợp lệ.');
    }
    if (
      found.unitPublicationStatus !== 'PUBLISHED' ||
      (found.sectionPublicationStatus && found.sectionPublicationStatus !== 'PUBLISHED')
    ) {
      throw new AppError(404, 'LESSON_NOT_FOUND', 'Bài học này hiện chưa được xuất bản.');
    }

    const course = this.curriculumRepo.findCourseById(found.courseId);
    if (!course || course.publicationStatus !== 'PUBLISHED') {
      throw new AppError(404, 'COURSE_NOT_FOUND', 'Khóa học chứa bài học này chưa được xuất bản.');
    }
    const subject = this.curriculumRepo.findSubjectById(course.subjectId);
    if (!subject || subject.publicationStatus !== 'PUBLISHED') {
      throw new AppError(404, 'SUBJECT_NOT_FOUND', 'Môn học chứa bài học này chưa được xuất bản.');
    }

    const units = this.curriculumRepo.listUnitsWithLessons(course.id, false);
    const allLessons = units.flatMap((u) => u.lessons);
    const learningPath = this.pathRepo.findDefaultPathForCourse(course.id, false);
    const rawNodes = learningPath ? this.pathRepo.listNodesForPath(learningPath.id, false) : [];
    const edges = learningPath ? this.pathRepo.listEdgesForPath(learningPath.id) : [];
    const prerequisites = this.pathRepo.listPrerequisitesForCourse(course.id);

    const progressRows = userId ? this.learningRepo.listProgressForCourse(userId, course.id) : [];
    const progressByLesson = new Map(progressRows.map((p) => [p.lessonId, p]));

    const states = evaluateLessonStates({
      lessons: allLessons.map((l) => ({ id: l.id, title: l.title, isOptional: l.isOptional })),
      prerequisites,
      pathNodes: rawNodes.map((n) => ({ id: n.id, lessonId: n.lessonId, nodeType: n.nodeType })),
      pathEdges: edges,
      progressByLessonId: progressByLesson,
    });

    const state = states.get(lessonId);
    const progress = progressByLesson.get(lessonId) ?? null;

    return {
      lessonId,
      courseId: course.id,
      courseSlug: course.slug,
      learningStatus: state?.learningStatus ?? 'AVAILABLE',
      isLocked: state?.isLocked ?? false,
      unlockReason: state?.unlockReason ?? null,
      missingPrerequisites: state?.missingPrerequisites ?? [],
      progress,
    };
  }
}
