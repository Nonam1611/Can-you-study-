import type {
  AttemptStatus,
  EnrollmentDTO,
  GamificationEventOutcomeDTO,
  LessonAttemptDTO,
  UserProgressDTO,
} from '../../shared/types.ts';
import { AppError } from '../middleware/errorHandler.ts';
import { CurriculumRepository } from '../repositories/curriculumRepository.ts';
import { LearningPathRepository } from '../repositories/learningPathRepository.ts';
import { LearningRepository } from '../repositories/learningRepository.ts';
import type { GamificationEventProcessor } from './gamification/gamificationEventProcessor.ts';
import { evaluateLessonStates } from './learningPathEngine.ts';

export class LearningService {
  private readonly curriculumRepo: CurriculumRepository;
  private readonly learningRepo: LearningRepository;
  private readonly pathRepo: LearningPathRepository;
  private readonly eventProcessor?: GamificationEventProcessor;

  constructor(
    curriculumRepo: CurriculumRepository,
    learningRepo: LearningRepository,
    pathRepo: LearningPathRepository,
    eventProcessor?: GamificationEventProcessor,
  ) {
    this.curriculumRepo = curriculumRepo;
    this.learningRepo = learningRepo;
    this.pathRepo = pathRepo;
    this.eventProcessor = eventProcessor;
  }

  enrollUserInCourse(userId: string, courseId: string): EnrollmentDTO {
    const course = this.curriculumRepo.findCourseById(courseId);
    if (!course || course.publicationStatus !== 'PUBLISHED') {
      throw new AppError(404, 'COURSE_NOT_FOUND', 'Không tìm thấy khóa học hợp lệ để đăng ký.');
    }
    const subject = this.curriculumRepo.findSubjectById(course.subjectId);
    if (!subject || subject.publicationStatus !== 'PUBLISHED') {
      throw new AppError(404, 'SUBJECT_NOT_FOUND', 'Môn học của khóa học này chưa được xuất bản.');
    }

    const existing = this.learningRepo.findEnrollment(userId, courseId);
    if (existing && existing.status !== 'DROPPED') {
      throw new AppError(409, 'DUPLICATE_ENROLLMENT', 'Bạn đã đăng ký khóa học này rồi.');
    }

    const enrollment = this.learningRepo.createOrReactivateEnrollment(userId, courseId);
    const counts = this.learningRepo.getCourseCompletionCounts(userId, courseId);
    return {
      ...enrollment,
      course,
      completedLessonCount: counts.completed,
      totalLessonCount: counts.total,
      progressPercent: counts.total > 0 ? Math.round((counts.completed / counts.total) * 100) : 0,
    };
  }

  listUserEnrollments(userId: string): EnrollmentDTO[] {
    const enrollments = this.learningRepo
      .listEnrollmentsForUser(userId)
      .filter((e) => e.status !== 'DROPPED');
    if (enrollments.length === 0) return [];

    const courseIds = enrollments.map((e) => e.courseId);
    const countsMap = this.learningRepo.getBatchCourseCompletionCounts(userId, courseIds);

    return enrollments.map((enrollment) => {
      const course = this.curriculumRepo.findCourseById(enrollment.courseId);
      const counts = countsMap.get(enrollment.courseId) ?? { total: 0, completed: 0 };
      return {
        ...enrollment,
        course: course ?? undefined,
        completedLessonCount: counts.completed,
        totalLessonCount: counts.total,
        progressPercent:
          counts.total > 0 ? Math.round((counts.completed / counts.total) * 100) : 0,
      };
    });
  }

  getUserCourseProgress(userId: string, courseId: string) {
    const course = this.curriculumRepo.findCourseById(courseId);
    if (!course || course.publicationStatus !== 'PUBLISHED') {
      throw new AppError(404, 'COURSE_NOT_FOUND', 'Không tìm thấy khóa học.');
    }
    const enrollment = this.learningRepo.findEnrollment(userId, courseId);
    const progress = this.learningRepo.listProgressForCourse(userId, courseId);
    const counts = this.learningRepo.getCourseCompletionCounts(userId, courseId);

    return {
      courseId,
      enrollment,
      progress,
      summary: {
        totalLessons: counts.total,
        completedLessons: counts.completed,
        completionPercent: counts.total > 0 ? Math.round((counts.completed / counts.total) * 100) : 0,
      },
    };
  }

  getUserLearningOverview(userId: string) {
    const enrollments = this.listUserEnrollments(userId);
    const progress = this.learningRepo.listProgressForUser(userId);
    const recentAttempts = this.learningRepo.listRecentAttempts(userId, 10);

    const completedLessonsCount = progress.filter(
      (p) => p.status === 'COMPLETED' || p.status === 'MASTERED',
    ).length;
    const inProgressLessonsCount = progress.filter((p) => p.status === 'IN_PROGRESS').length;

    return {
      enrollments,
      completedLessonsCount,
      inProgressLessonsCount,
      recentAttempts,
    };
  }

  recordLessonAttempt(
    userId: string,
    lessonId: string,
    input: { status: AttemptStatus; durationSeconds: number },
  ): {
    attempt: LessonAttemptDTO;
    progress: UserProgressDTO;
    enrollment: EnrollmentDTO;
    gamificationOutcome?: GamificationEventOutcomeDTO | null;
  } {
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
      throw new AppError(404, 'COURSE_NOT_FOUND', 'Khóa học của bài học này chưa được xuất bản.');
    }

    const subject = this.curriculumRepo.findSubjectById(course.subjectId);
    if (!subject || subject.publicationStatus !== 'PUBLISHED') {
      throw new AppError(404, 'SUBJECT_NOT_FOUND', 'Môn học của khóa học này chưa được xuất bản.');
    }

    // Server-side prerequisite & unlock validation (never trust client availability state)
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
        lessonState.unlockReason ?? 'Bài học này hiện đang bị khóa do chưa hoàn thành bài tiên quyết.',
        { missingPrerequisites: lessonState.missingPrerequisites },
      );
    }

    const previousStatus = progressByLesson.get(lessonId)?.status ?? null;
    const result = this.learningRepo.recordAttemptAndUpdateProgress({
      userId,
      lessonId,
      courseId: found.courseId,
      learningPathId: learningPath?.id ?? null,
      status: input.status,
      durationSeconds: input.durationSeconds,
    });

    let gamificationOutcome: GamificationEventOutcomeDTO | null = null;
    if (this.eventProcessor && input.status === 'COMPLETED') {
      gamificationOutcome = this.eventProcessor.processSimpleAttemptCompleted({
        userId,
        lessonId,
        courseId: found.courseId,
        attemptId: result.attempt.id,
        previousStatus,
      });
    }

    return {
      ...result,
      gamificationOutcome,
    };
  }
}
