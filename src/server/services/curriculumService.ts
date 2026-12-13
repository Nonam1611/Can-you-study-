import type {
  CourseDetailDTO,
  CourseDifficulty,
  CourseDTO,
  SubjectDTO,
} from '../../shared/types.ts';
import { AppError } from '../middleware/errorHandler.ts';
import { CurriculumRepository } from '../repositories/curriculumRepository.ts';
import { LearningRepository } from '../repositories/learningRepository.ts';

export class CurriculumService {
  private readonly curriculumRepo: CurriculumRepository;
  private readonly learningRepo: LearningRepository;

  constructor(
    curriculumRepo: CurriculumRepository,
    learningRepo: LearningRepository,
  ) {
    this.curriculumRepo = curriculumRepo;
    this.learningRepo = learningRepo;
  }

  listSubjects(): SubjectDTO[] {
    return this.curriculumRepo.listSubjects(false);
  }

  getSubjectDetail(slug: string): { subject: SubjectDTO; courses: CourseDTO[] } {
    const subject = this.curriculumRepo.findSubjectBySlug(slug, false);
    if (!subject) {
      throw new AppError(404, 'SUBJECT_NOT_FOUND', 'Không tìm thấy môn học yêu cầu.');
    }
    const courses = this.curriculumRepo.listCourses({ subjectSlug: slug, includeUnpublished: false });
    return { subject, courses };
  }

  listCourses(
    filters: { subjectSlug?: string; difficulty?: CourseDifficulty; search?: string },
    userId?: string,
  ): CourseDTO[] {
    const courses = this.curriculumRepo.listCourses({ ...filters, includeUnpublished: false });
    if (!userId) return courses;

    const enrollments = this.learningRepo.listEnrollmentsForUser(userId);
    const enrolledIds = new Set(
      enrollments.filter((e) => e.status !== 'DROPPED').map((e) => e.courseId),
    );

    return courses.map((course) => {
      const counts = this.learningRepo.getCourseCompletionCounts(userId, course.id);
      return {
        ...course,
        isEnrolled: enrolledIds.has(course.id),
        completedLessonCount: counts.completed,
      };
    });
  }

  getCourseDetail(slug: string, userId?: string): CourseDetailDTO {
    const course = this.curriculumRepo.findCourseBySlug(slug, false);
    if (!course) {
      throw new AppError(404, 'COURSE_NOT_FOUND', 'Không tìm thấy khóa học yêu cầu.');
    }

    const subject = this.curriculumRepo.findSubjectById(course.subjectId);
    if (!subject || !subject.isPublished) {
      throw new AppError(404, 'SUBJECT_NOT_FOUND', 'Môn học của khóa học này chưa được xuất bản.');
    }

    const units = this.curriculumRepo.listUnitsWithLessons(course.id, false);
    const enrollment = userId ? this.learningRepo.findEnrollment(userId, course.id) : null;
    const progressRows = userId ? this.learningRepo.listProgressForCourse(userId, course.id) : [];
    const progressByLesson = new Map(progressRows.map((p) => [p.lessonId, p]));

    let totalLessons = 0;
    let completedLessons = 0;
    let inProgressLessons = 0;

    const enrichedUnits = units.map((unit) => ({
      ...unit,
      lessons: unit.lessons.map((lesson) => {
        totalLessons += 1;
        const progress = progressByLesson.get(lesson.id);
        if (progress?.status === 'COMPLETED') completedLessons += 1;
        else if (progress?.status === 'IN_PROGRESS') inProgressLessons += 1;
        return {
          ...lesson,
          progressStatus: progress?.status ?? 'NOT_STARTED',
          completionPercent: progress?.completionPercent ?? 0,
        };
      }),
    }));

    const completionPercent =
      totalLessons > 0 ? Math.round((completedLessons / totalLessons) * 100) : 0;

    return {
      course: {
        ...course,
        isEnrolled: Boolean(enrollment && enrollment.status !== 'DROPPED'),
        completedLessonCount: completedLessons,
      },
      subject,
      units: enrichedUnits,
      enrollment,
      progressSummary: {
        totalLessons,
        completedLessons,
        inProgressLessons,
        completionPercent,
      },
    };
  }
}
