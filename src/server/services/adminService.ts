import type {
  AdminOverviewDTO,
  CourseDifficulty,
  CourseDTO,
  LessonDTO,
  SubjectDTO,
  UnitWithLessonsDTO,
  UserDTO,
  UserRole,
} from '../../shared/types.ts';
import { AppError } from '../middleware/errorHandler.ts';
import { CurriculumRepository } from '../repositories/curriculumRepository.ts';
import { LearningRepository } from '../repositories/learningRepository.ts';
import { UserRepository } from '../repositories/userRepository.ts';

export class AdminService {
  private readonly userRepo: UserRepository;
  private readonly curriculumRepo: CurriculumRepository;
  private readonly learningRepo: LearningRepository;

  constructor(
    userRepo: UserRepository,
    curriculumRepo: CurriculumRepository,
    learningRepo: LearningRepository,
  ) {
    this.userRepo = userRepo;
    this.curriculumRepo = curriculumRepo;
    this.learningRepo = learningRepo;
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
    return this.curriculumRepo.createSubject(input);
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
  ): SubjectDTO {
    const updated = this.curriculumRepo.updateSubject(id, patch);
    if (!updated) {
      throw new AppError(404, 'SUBJECT_NOT_FOUND', 'Không tìm thấy môn học.');
    }
    return updated;
  }

  listAllCourses(): CourseDTO[] {
    return this.curriculumRepo.listCourses({ includeUnpublished: true });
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
    const subject = this.curriculumRepo.findSubjectById(input.subjectId);
    if (!subject) {
      throw new AppError(404, 'SUBJECT_NOT_FOUND', 'Môn học không tồn tại.');
    }
    return this.curriculumRepo.createCourse(input);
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
  ): CourseDTO {
    const updated = this.curriculumRepo.updateCourse(id, patch);
    if (!updated) {
      throw new AppError(404, 'COURSE_NOT_FOUND', 'Không tìm thấy khóa học.');
    }
    return updated;
  }

  listCourseStructure(courseId: string): UnitWithLessonsDTO[] {
    const course = this.curriculumRepo.findCourseById(courseId);
    if (!course) {
      throw new AppError(404, 'COURSE_NOT_FOUND', 'Không tìm thấy khóa học.');
    }
    return this.curriculumRepo.listUnitsWithLessons(courseId, true);
  }

  createUnit(input: {
    courseId: string;
    title: string;
    description: string;
    sortOrder: number;
    isPublished: boolean;
  }): UnitWithLessonsDTO {
    const course = this.curriculumRepo.findCourseById(input.courseId);
    if (!course) {
      throw new AppError(404, 'COURSE_NOT_FOUND', 'Khóa học không tồn tại.');
    }
    return this.curriculumRepo.createUnit(input);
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
  ): UnitWithLessonsDTO {
    const updated = this.curriculumRepo.updateUnit(id, patch);
    if (!updated) {
      throw new AppError(404, 'UNIT_NOT_FOUND', 'Không tìm thấy chương học.');
    }
    return updated;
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
    return this.curriculumRepo.createLesson(input);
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
  ): LessonDTO {
    const updated = this.curriculumRepo.updateLesson(id, patch);
    if (!updated) {
      throw new AppError(404, 'LESSON_NOT_FOUND', 'Không tìm thấy bài học.');
    }
    return updated;
  }
}
