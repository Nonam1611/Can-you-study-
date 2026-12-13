import type {
  AttemptStatus,
  EnrollmentDTO,
  LessonAttemptDTO,
  UserProgressDTO,
} from '../../shared/types.ts';
import { AppError } from '../middleware/errorHandler.ts';
import { CurriculumRepository } from '../repositories/curriculumRepository.ts';
import { LearningRepository } from '../repositories/learningRepository.ts';

export class LearningService {
  private readonly curriculumRepo: CurriculumRepository;
  private readonly learningRepo: LearningRepository;

  constructor(
    curriculumRepo: CurriculumRepository,
    learningRepo: LearningRepository,
  ) {
    this.curriculumRepo = curriculumRepo;
    this.learningRepo = learningRepo;
  }

  enrollUserInCourse(userId: string, courseId: string): EnrollmentDTO {
    const course = this.curriculumRepo.findCourseById(courseId);
    if (!course || !course.isPublished) {
      throw new AppError(404, 'COURSE_NOT_FOUND', 'Không tìm thấy khóa học hợp lệ để đăng ký.');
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
    const enrollments = this.learningRepo.listEnrollmentsForUser(userId);
    return enrollments
      .filter((e) => e.status !== 'DROPPED')
      .map((enrollment) => {
        const course = this.curriculumRepo.findCourseById(enrollment.courseId);
        const counts = this.learningRepo.getCourseCompletionCounts(userId, enrollment.courseId);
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

  getUserLearningOverview(userId: string) {
    const enrollments = this.listUserEnrollments(userId);
    const progress = this.learningRepo.listProgressForUser(userId);
    const recentAttempts = this.learningRepo.listRecentAttempts(userId, 10);

    const completedLessonsCount = progress.filter((p) => p.status === 'COMPLETED').length;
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
  } {
    const found = this.curriculumRepo.findLessonWithCourse(lessonId);
    if (!found || !found.lesson.isPublished) {
      throw new AppError(404, 'LESSON_NOT_FOUND', 'Không tìm thấy bài học hợp lệ.');
    }

    const course = this.curriculumRepo.findCourseById(found.courseId);
    if (!course || !course.isPublished) {
      throw new AppError(404, 'COURSE_NOT_FOUND', 'Khóa học của bài học này chưa được xuất bản.');
    }

    return this.learningRepo.recordAttemptAndUpdateProgress({
      userId,
      lessonId,
      courseId: found.courseId,
      status: input.status,
      durationSeconds: input.durationSeconds,
    });
  }
}
