import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  History,
  Lock,
  Plus,
  Trash2,
} from 'lucide-react';
import { GamificationAdminTab } from '../components/admin/GamificationAdminTab.tsx';
import { LearningPathBuilderTab } from '../components/admin/LearningPathBuilderTab.tsx';
import { QuestionBankTab } from '../components/admin/QuestionBankTab.tsx';
import { Button } from '../components/ui/button.tsx';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card.tsx';
import { Input, Label } from '../components/ui/input.tsx';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../components/ui/tabs.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { apiRequest, ApiClientError } from '../lib/api.ts';
import {
  DIFFICULTY_LABELS,
  PUBLICATION_STATUS_LABELS,
  ROLE_LABELS,
} from '../lib/subjectAssets.ts';
import type {
  AdminOverviewDTO,
  ContentVersionDTO,
  CourseDifficulty,
  CourseDTO,
  PaginationMeta,
  PublicationStatus,
  SubjectDTO,
  UnitWithLessonsDTO,
  UserDTO,
  UserProfileDTO,
  UserRole,
} from '../shared/types.ts';

interface AdminDashboardPageProps {
  navigate: (path: string) => void;
}

export function AdminDashboardPage({ navigate }: AdminDashboardPageProps) {
  const { user, loading: authLoading } = useAuth();
  const [overview, setOverview] = useState<AdminOverviewDTO | null>(null);
  const [subjects, setSubjects] = useState<SubjectDTO[]>([]);
  const [courses, setCourses] = useState<CourseDTO[]>([]);
  const [coursesPagination, setCoursesPagination] = useState<PaginationMeta>({
    page: 1,
    limit: 20,
    total: 0,
    totalPages: 1,
  });
  const [coursesPage, setCoursesPage] = useState(1);
  const [users, setUsers] = useState<Array<{ user: UserDTO; profile: UserProfileDTO }>>([]);
  const [selectedCourseId, setSelectedCourseId] = useState<string>('');
  const [courseUnits, setCourseUnits] = useState<UnitWithLessonsDTO[]>([]);
  const [versionsPanel, setVersionsPanel] = useState<{
    title: string;
    versions: ContentVersionDTO[];
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null,
  );

  // Subject creation (ADMIN only)
  const [newSubjName, setNewSubjName] = useState('');
  const [newSubjSlug, setNewSubjSlug] = useState('');
  const [newSubjCode, setNewSubjCode] = useState('');
  const [newSubjDesc, setNewSubjDesc] = useState('');
  const [newSubjAccent, setNewSubjAccent] = useState('#0284C7');
  const [newSubjIconKey, setNewSubjIconKey] = useState('compass');

  // Course creation
  const [newCourseSubjectId, setNewCourseSubjectId] = useState('');
  const [newCourseTitle, setNewCourseTitle] = useState('');
  const [newCourseSlug, setNewCourseSlug] = useState('');
  const [newCourseDesc, setNewCourseDesc] = useState('');
  const [newCourseDiff, setNewCourseDiff] = useState<CourseDifficulty>('HIGH_SCHOOL');
  const [newCourseGrade, setNewCourseGrade] = useState('Lớp 10');
  const [newCourseMinutes, setNewCourseMinutes] = useState(180);
  const [newCourseTags, setNewCourseTags] = useState('');
  const [newCourseObjectives, setNewCourseObjectives] = useState('');
  const [newCourseStatus, setNewCourseStatus] = useState<PublicationStatus>('DRAFT');

  // Unit & Section creation
  const [newUnitTitle, setNewUnitTitle] = useState('');
  const [newUnitOrder, setNewUnitOrder] = useState(1);
  const [newSectionUnitId, setNewSectionUnitId] = useState('');
  const [newSectionTitle, setNewSectionTitle] = useState('');

  // Lesson creation
  const [newLessonUnitId, setNewLessonUnitId] = useState('');
  const [newLessonSectionId, setNewLessonSectionId] = useState('');
  const [newLessonTitle, setNewLessonTitle] = useState('');
  const [newLessonSlug, setNewLessonSlug] = useState('');
  const [newLessonMinutes, setNewLessonMinutes] = useState(15);
  const [newLessonOptional, setNewLessonOptional] = useState(false);
  const [newLessonReview, setNewLessonReview] = useState(false);

  // Lesson Prerequisite creation
  const [prereqTargetLessonId, setPrereqTargetLessonId] = useState('');
  const [prereqRequiredLessonId, setPrereqRequiredLessonId] = useState('');

  const isAdmin = user?.role === 'ADMIN';
  const isStaff = user?.role === 'ADMIN' || user?.role === 'TEACHER';

  const loadData = useCallback(async () => {
    if (!isStaff) return;
    setLoading(true);
    try {
      const [ovRes, subjRes, courseRes] = await Promise.all([
        apiRequest<{ overview: AdminOverviewDTO }>('/api/admin/overview'),
        apiRequest<{ subjects: SubjectDTO[] }>('/api/admin/subjects'),
        apiRequest<{ courses: CourseDTO[]; pagination?: PaginationMeta }>(
          `/api/admin/courses?page=${coursesPage}&limit=20`,
        ),
      ]);
      setOverview(ovRes.overview);
      setSubjects(subjRes.subjects);
      setCourses(courseRes.courses);
      if (courseRes.pagination) setCoursesPagination(courseRes.pagination);

      if (!newCourseSubjectId && subjRes.subjects[0]) {
        setNewCourseSubjectId(subjRes.subjects[0].id);
      }
      if (!selectedCourseId && courseRes.courses[0]) {
        setSelectedCourseId(courseRes.courses[0].id);
      }

      if (isAdmin) {
        const usersRes = await apiRequest<{
          users: Array<{ user: UserDTO; profile: UserProfileDTO }>;
        }>('/api/admin/users');
        setUsers(usersRes.users);
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof ApiClientError ? err.message : 'Không thể tải dữ liệu quản trị.',
      });
    } finally {
      setLoading(false);
    }
  }, [isStaff, isAdmin, coursesPage, newCourseSubjectId, selectedCourseId]);

  const loadCourseStructure = useCallback(async () => {
    if (!isStaff || !selectedCourseId) return;
    try {
      const res = await apiRequest<{ units: UnitWithLessonsDTO[] }>(
        `/api/admin/courses/${selectedCourseId}/structure`,
      );
      setCourseUnits(res.units);
      setNewUnitOrder(res.units.length + 1);
      if (res.units[0]) {
        setNewLessonUnitId((prev) =>
          res.units.some((u) => u.id === prev) ? prev : res.units[0].id,
        );
        setNewSectionUnitId((prev) =>
          res.units.some((u) => u.id === prev) ? prev : res.units[0].id,
        );
      } else {
        setNewLessonUnitId('');
        setNewSectionUnitId('');
      }
      const flatLessons = res.units.flatMap((u) => u.lessons);
      if (flatLessons.length >= 2) {
        setPrereqRequiredLessonId((prev) => prev || flatLessons[0].id);
        setPrereqTargetLessonId((prev) => prev || flatLessons[1].id);
      }
    } catch {
      // ignore transient error
    }
  }, [isStaff, selectedCourseId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    void loadCourseStructure();
  }, [loadCourseStructure]);

  if (authLoading) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-10">
        <div className="h-64 animate-pulse rounded-xl bg-slate-200 dark:bg-slate-800" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-md space-y-4 px-4 py-16 text-center">
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
          Cần đăng nhập
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Vui lòng đăng nhập bằng tài khoản Giáo viên hoặc Quản trị viên để truy cập khu vực này.
        </p>
        <Button onClick={() => navigate('/login')}>Đăng nhập</Button>
      </div>
    );
  }

  if (!isStaff) {
    return (
      <div className="mx-auto max-w-lg space-y-4 px-4 py-16 text-center">
        <Lock className="mx-auto h-10 w-10 text-red-600 dark:text-red-400" />
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
          Không có quyền truy cập (403)
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Khu vực Quản trị chỉ dành cho tài khoản Giáo viên hoặc Quản trị viên. Tài khoản của bạn
          hiện có vai trò {ROLE_LABELS[user.role]}.
        </p>
        <Button variant="outline" onClick={() => navigate('/')}>
          Quay về Bảng điều khiển
        </Button>
      </div>
    );
  }

  const handleCreateSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      await apiRequest('/api/admin/subjects', {
        method: 'POST',
        body: JSON.stringify({
          name: newSubjName,
          slug: newSubjSlug,
          code: newSubjCode,
          description: newSubjDesc,
          accentColor: newSubjAccent,
          iconKey: newSubjIconKey,
          sortOrder: subjects.length + 1,
          publicationStatus: 'PUBLISHED',
          isPublished: true,
        }),
      });
      setNewSubjName('');
      setNewSubjSlug('');
      setNewSubjCode('');
      setNewSubjDesc('');
      setFeedback({ type: 'success', text: 'Đã thêm môn học mới vào hệ thống.' });
      await loadData();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof ApiClientError ? err.message : 'Không thể tạo môn học.',
      });
    }
  };

  const handleCreateCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      const tags = newCourseTags
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);
      const learningObjectives = newCourseObjectives
        .split('\n')
        .map((o) => o.trim())
        .filter(Boolean);

      await apiRequest('/api/admin/courses', {
        method: 'POST',
        body: JSON.stringify({
          subjectId: newCourseSubjectId,
          title: newCourseTitle,
          slug: newCourseSlug,
          description: newCourseDesc,
          difficulty: newCourseDiff,
          gradeTag: newCourseGrade,
          estimatedMinutes: Number(newCourseMinutes),
          tags,
          learningObjectives,
          sortOrder: courses.length + 1,
          publicationStatus: isAdmin ? newCourseStatus : newCourseStatus === 'REVIEW' ? 'REVIEW' : 'DRAFT',
          isPublished: isAdmin && newCourseStatus === 'PUBLISHED',
          isDemoContent: true,
        }),
      });
      setNewCourseTitle('');
      setNewCourseSlug('');
      setNewCourseDesc('');
      setNewCourseTags('');
      setNewCourseObjectives('');
      setFeedback({ type: 'success', text: 'Đã tạo khóa học mới.' });
      await loadData();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof ApiClientError ? err.message : 'Không thể tạo khóa học.',
      });
    }
  };

  const handleTransitionPublication = async (
    entityType: ContentVersionDTO['entityType'],
    entityId: string,
    targetStatus: PublicationStatus,
    label: string,
  ) => {
    setFeedback(null);
    try {
      await apiRequest('/api/admin/publication', {
        method: 'POST',
        body: JSON.stringify({
          entityType,
          entityId,
          targetStatus,
          changeNote: `Cập nhật trạng thái ${label} -> ${PUBLICATION_STATUS_LABELS[targetStatus]}`,
        }),
      });
      setFeedback({
        type: 'success',
        text: `Đã chuyển "${label}" sang trạng thái ${PUBLICATION_STATUS_LABELS[targetStatus]}.`,
      });
      await loadCourseStructure();
      await loadData();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof ApiClientError ? err.message : 'Không thể cập nhật trạng thái xuất bản.',
      });
    }
  };

  const handleViewVersions = async (
    entityType: ContentVersionDTO['entityType'],
    entityId: string,
    title: string,
  ) => {
    setFeedback(null);
    try {
      const res = await apiRequest<{ versions: ContentVersionDTO[] }>(
        `/api/admin/versions/${entityType}/${entityId}`,
      );
      setVersionsPanel({ title, versions: res.versions });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof ApiClientError ? err.message : 'Không thể tải lịch sử phiên bản.',
      });
    }
  };

  const handleCreateUnit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCourseId) return;
    setFeedback(null);
    try {
      await apiRequest('/api/admin/units', {
        method: 'POST',
        body: JSON.stringify({
          courseId: selectedCourseId,
          title: newUnitTitle,
          description: '',
          sortOrder: Number(newUnitOrder),
          publicationStatus: isAdmin ? 'PUBLISHED' : 'DRAFT',
          isPublished: isAdmin,
        }),
      });
      setNewUnitTitle('');
      setFeedback({ type: 'success', text: 'Đã thêm chương học mới.' });
      await loadCourseStructure();
      await loadData();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof ApiClientError ? err.message : 'Không thể thêm chương học.',
      });
    }
  };

  const handleCreateSection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSectionUnitId) return;
    setFeedback(null);
    try {
      const targetUnit = courseUnits.find((u) => u.id === newSectionUnitId);
      await apiRequest('/api/admin/sections', {
        method: 'POST',
        body: JSON.stringify({
          unitId: newSectionUnitId,
          title: newSectionTitle,
          description: '',
          sortOrder: (targetUnit?.sections.length ?? 0) + 1,
          publicationStatus: isAdmin ? 'PUBLISHED' : 'DRAFT',
          isPublished: isAdmin,
        }),
      });
      setNewSectionTitle('');
      setFeedback({ type: 'success', text: 'Đã thêm phân mục mới.' });
      await loadCourseStructure();
      await loadData();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof ApiClientError ? err.message : 'Không thể thêm phân mục.',
      });
    }
  };

  const handleCreateLesson = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newLessonUnitId) return;
    setFeedback(null);
    try {
      const targetUnit = courseUnits.find((u) => u.id === newLessonUnitId);
      const est = Number(newLessonMinutes);
      await apiRequest('/api/admin/lessons', {
        method: 'POST',
        body: JSON.stringify({
          unitId: newLessonUnitId,
          sectionId: newLessonSectionId || null,
          title: newLessonTitle,
          slug: newLessonSlug,
          summary: 'Bài học bổ sung từ Content Studio.',
          lessonType: newLessonReview ? 'REVIEW' : 'CONCEPT',
          estimatedMinutes: est,
          isOptional: newLessonOptional,
          isReview: newLessonReview,
          learningObjectives: [`Nắm vững nội dung trọng tâm của bài "${newLessonTitle}"`],
          activityOutline: [
            {
              id: 'warmup',
              title: 'Khởi động kiến thức',
              activityType: 'WARMUP',
              estimatedMinutes: Math.max(2, Math.round(est * 0.15)),
              description: 'Gợi mở câu hỏi thực tiễn liên quan đến bài học.',
            },
            {
              id: 'concept',
              title: 'Khám phá lý thuyết cốt lõi',
              activityType: 'CONCEPT',
              estimatedMinutes: Math.max(4, Math.round(est * 0.45)),
              description: 'Hệ thống hóa khái niệm và quy luật chính.',
            },
            {
              id: 'practice',
              title: 'Luyện tập vận dụng',
              activityType: 'PRACTICE',
              estimatedMinutes: Math.max(3, Math.round(est * 0.25)),
              description: 'Áp dụng vào bài tập minh họa.',
            },
            {
              id: 'summary',
              title: 'Tổng kết bài học',
              activityType: 'SUMMARY',
              estimatedMinutes: Math.max(2, Math.round(est * 0.15)),
              description: 'Ghi chú những điểm cần lưu ý.',
            },
          ],
          sortOrder: (targetUnit?.lessons.length ?? 0) + 1,
          publicationStatus: isAdmin ? 'PUBLISHED' : 'DRAFT',
          isPublished: isAdmin,
        }),
      });
      setNewLessonTitle('');
      setNewLessonSlug('');
      setNewLessonOptional(false);
      setNewLessonReview(false);
      setFeedback({ type: 'success', text: 'Đã thêm bài học mới.' });
      await loadCourseStructure();
      await loadData();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof ApiClientError ? err.message : 'Không thể thêm bài học.',
      });
    }
  };

  const handleReorder = async (
    entityType: 'UNIT' | 'SECTION' | 'LESSON',
    parentId: string,
    ids: string[],
    index: number,
    direction: -1 | 1,
  ) => {
    const swapIdx = index + direction;
    if (swapIdx < 0 || swapIdx >= ids.length) return;
    const next = [...ids];
    [next[index], next[swapIdx]] = [next[swapIdx], next[index]];
    setFeedback(null);
    try {
      await apiRequest('/api/admin/reorder', {
        method: 'POST',
        body: JSON.stringify({ entityType, parentId, orderedIds: next }),
      });
      await loadCourseStructure();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof ApiClientError ? err.message : 'Không thể sắp xếp lại thứ tự.',
      });
    }
  };

  const handleAddLessonPrereq = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prereqTargetLessonId || !prereqRequiredLessonId) return;
    setFeedback(null);
    try {
      await apiRequest(`/api/admin/lessons/${prereqTargetLessonId}/prerequisites`, {
        method: 'POST',
        body: JSON.stringify({
          prerequisiteLessonId: prereqRequiredLessonId,
          requiredStatus: 'COMPLETED',
        }),
      });
      setFeedback({ type: 'success', text: 'Đã gắn điều kiện tiên quyết cho bài học.' });
      await loadCourseStructure();
    } catch (err) {
      setFeedback({
        type: 'error',
        text:
          err instanceof ApiClientError
            ? err.message
            : 'Không thể gắn điều kiện tiên quyết.',
      });
    }
  };

  const handleRemoveLessonPrereq = async (lessonId: string, prerequisiteLessonId: string) => {
    setFeedback(null);
    try {
      await apiRequest(
        `/api/admin/lessons/${lessonId}/prerequisites/${prerequisiteLessonId}`,
        { method: 'DELETE' },
      );
      setFeedback({ type: 'success', text: 'Đã gỡ điều kiện tiên quyết.' });
      await loadCourseStructure();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof ApiClientError ? err.message : 'Không thể gỡ điều kiện tiên quyết.',
      });
    }
  };

  const handleUpdateRole = async (targetUserId: string, role: UserRole) => {
    setFeedback(null);
    try {
      await apiRequest(`/api/admin/users/${targetUserId}/role`, {
        method: 'PATCH',
        body: JSON.stringify({ role }),
      });
      setFeedback({ type: 'success', text: 'Đã cập nhật vai trò người dùng.' });
      await loadData();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof ApiClientError ? err.message : 'Không thể cập nhật vai trò.',
      });
    }
  };

  const selectedUnitForLesson = courseUnits.find((u) => u.id === newLessonUnitId);
  const flatCourseLessons = courseUnits.flatMap((u) => u.lessons);
  const lessonTitleById = new Map(flatCourseLessons.map((l) => [l.id, l.title]));

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-10 sm:px-6">
      <div>
        <p className="text-xs font-medium text-sky-700 dark:text-cyan-300">
          Content Management Studio · {ROLE_LABELS[user.role]}
        </p>
        <h1 className="font-display mt-1 text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
          Quản trị Học liệu &amp; Lộ trình
        </h1>
        <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
          {isAdmin
            ? 'Quản trị viên có toàn quyền tạo môn học, xuất bản/lưu trữ nội dung và phân quyền người dùng.'
            : 'Giáo viên có thể biên tập bản nháp (DRAFT), gửi duyệt (REVIEW) và thiết kế đồ thị lộ trình DAG.'}
        </p>
      </div>

      {feedback && (
        <div
          role="status"
          className={`rounded-lg border px-4 py-3 text-sm ${
            feedback.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-200'
              : 'border-red-200 bg-red-50 text-red-900 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-200'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Overview Stats */}
      {overview && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { label: 'Tổng tài khoản', value: overview.totalUsers },
            { label: 'Môn / Khóa học', value: `${overview.totalSubjects} / ${overview.totalCourses}` },
            {
              label: 'Chương / Phân mục / Bài',
              value: `${overview.totalUnits} / ${overview.totalSections} / ${overview.totalLessons}`,
            },
            {
              label: 'Lộ trình / Ghi danh / Xong',
              value: `${overview.totalLearningPaths} / ${overview.totalEnrollments} / ${overview.totalCompletedLessons}`,
            },
          ].map((stat) => (
            <Card key={stat.label}>
              <CardContent className="p-5">
                <p className="text-xs text-slate-500 dark:text-slate-400">{stat.label}</p>
                <p className="font-mono tabular-nums mt-2 text-2xl font-semibold text-slate-900 dark:text-white">
                  {stat.value}
                </p>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {loading ? (
        <div className="h-64 animate-pulse rounded-xl bg-slate-200 dark:bg-slate-800" />
      ) : (
        <Tabs defaultValue="courses">
          <TabsList className="flex-wrap">
            {isAdmin && <TabsTrigger value="subjects">Môn học</TabsTrigger>}
            <TabsTrigger value="courses">Khóa học</TabsTrigger>
            <TabsTrigger value="curriculum">Chương, Phân mục &amp; Bài</TabsTrigger>
            <TabsTrigger value="learning-path">Lộ trình Học tập (DAG)</TabsTrigger>
            <TabsTrigger value="questions">Câu hỏi &amp; Chấm bài</TabsTrigger>
            {isAdmin && <TabsTrigger value="gamification">Động lực &amp; Phần thưởng</TabsTrigger>}
            {isAdmin && <TabsTrigger value="users">Người dùng &amp; Phân quyền</TabsTrigger>}
          </TabsList>

          {/* Subjects Tab (ADMIN ONLY) */}
          {isAdmin && (
            <TabsContent value="subjects" className="space-y-6">
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Thêm Môn học mới</CardTitle>
                  <CardDescription>
                    Môn học mới hiển thị tự động trên hệ thống mà không cần sửa mã giao diện.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <form onSubmit={handleCreateSubject} className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="adm-sname">Tên môn học</Label>
                      <Input
                        id="adm-sname"
                        required
                        placeholder="Tin học Khoa học"
                        value={newSubjName}
                        onChange={(e) => setNewSubjName(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="adm-sslug">Slug</Label>
                      <Input
                        id="adm-sslug"
                        required
                        pattern="^[a-z0-9\-]+$"
                        placeholder="tin-hoc"
                        value={newSubjSlug}
                        onChange={(e) => setNewSubjSlug(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="adm-scode">Mã môn</Label>
                      <Input
                        id="adm-scode"
                        required
                        placeholder="INFO"
                        value={newSubjCode}
                        onChange={(e) => setNewSubjCode(e.target.value)}
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <Label htmlFor="adm-scolor">Màu chủ đạo</Label>
                        <Input
                          id="adm-scolor"
                          value={newSubjAccent}
                          onChange={(e) => setNewSubjAccent(e.target.value)}
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="adm-sicon">Biểu tượng</Label>
                        <select
                          id="adm-sicon"
                          value={newSubjIconKey}
                          onChange={(e) => setNewSubjIconKey(e.target.value)}
                          className="flex min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
                        >
                          <option value="compass">La bàn (compass)</option>
                          <option value="flask">Bình cầu (flask)</option>
                          <option value="sigma">Sigma (sigma)</option>
                          <option value="atom">Nguyên tử (atom)</option>
                          <option value="dna">ADN (dna)</option>
                          <option value="microscope">Kính hiển vi (microscope)</option>
                        </select>
                      </div>
                    </div>
                    <div className="space-y-1.5 sm:col-span-2">
                      <Label htmlFor="adm-sdesc">Mô tả</Label>
                      <Input
                        id="adm-sdesc"
                        required
                        placeholder="Mô tả phạm vi môn học..."
                        value={newSubjDesc}
                        onChange={(e) => setNewSubjDesc(e.target.value)}
                      />
                    </div>
                    <div className="sm:col-span-2 flex justify-end">
                      <Button type="submit" size="sm">
                        <Plus className="h-4 w-4" />
                        Tạo môn học
                      </Button>
                    </div>
                  </form>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Danh sách môn học ({subjects.length})</CardTitle>
                </CardHeader>
                <CardContent className="overflow-x-auto p-0">
                  <table className="w-full text-left text-sm">
                    <thead className="border-y border-slate-200 bg-slate-50 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-400">
                      <tr>
                        <th className="px-5 py-3 font-medium">Môn học</th>
                        <th className="px-4 py-3 font-medium">Mã / Slug</th>
                        <th className="px-4 py-3 font-medium">Trạng thái</th>
                        <th className="px-5 py-3 text-right font-medium">Thao tác</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {subjects.map((subj) => (
                        <tr key={subj.id}>
                          <td className="px-5 py-3 font-medium text-slate-900 dark:text-slate-100">
                            {subj.name}
                          </td>
                          <td className="px-4 py-3 font-mono text-xs text-slate-500">
                            {subj.code} · {subj.slug}
                          </td>
                          <td className="px-4 py-3 text-xs">
                            {PUBLICATION_STATUS_LABELS[subj.publicationStatus]}
                          </td>
                          <td className="px-5 py-3 text-right">
                            {subj.publicationStatus !== 'PUBLISHED' ? (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() =>
                                  void handleTransitionPublication(
                                    'SUBJECT',
                                    subj.id,
                                    'PUBLISHED',
                                    subj.name,
                                  )
                                }
                              >
                                Xuất bản
                              </Button>
                            ) : (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() =>
                                  void handleTransitionPublication(
                                    'SUBJECT',
                                    subj.id,
                                    'ARCHIVED',
                                    subj.name,
                                  )
                                }
                              >
                                Lưu trữ
                              </Button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </CardContent>
              </Card>
            </TabsContent>
          )}

          {/* Courses Tab */}
          <TabsContent value="courses" className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Tạo khóa học mới</CardTitle>
                <CardDescription>
                  {isAdmin
                    ? 'Quản trị viên có thể khởi tạo ở trạng thái Bản nháp, Chờ duyệt hoặc Xuất bản ngay.'
                    : 'Giáo viên khởi tạo khóa học ở trạng thái Bản nháp hoặc Chờ duyệt.'}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleCreateCourse} className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="adm-subj">Môn học</Label>
                    <select
                      id="adm-subj"
                      value={newCourseSubjectId}
                      onChange={(e) => setNewCourseSubjectId(e.target.value)}
                      className="flex min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
                    >
                      {subjects.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="adm-diff">Cấp độ</Label>
                    <select
                      id="adm-diff"
                      value={newCourseDiff}
                      onChange={(e) => setNewCourseDiff(e.target.value as CourseDifficulty)}
                      className="flex min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
                    >
                      <option value="HIGH_SCHOOL">THPT Cơ bản</option>
                      <option value="ADVANCED">Nâng cao</option>
                      <option value="SPECIALIZED">Chuyên sâu</option>
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="adm-ctitle">Tên khóa học</Label>
                    <Input
                      id="adm-ctitle"
                      required
                      placeholder="Hóa học Hữu cơ Thực hành"
                      value={newCourseTitle}
                      onChange={(e) => setNewCourseTitle(e.target.value)}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="adm-cslug">Slug URL</Label>
                    <Input
                      id="adm-cslug"
                      required
                      pattern="^[a-z0-9\-]+$"
                      placeholder="hoa-hoc-huu-co-thuc-hanh"
                      value={newCourseSlug}
                      onChange={(e) => setNewCourseSlug(e.target.value)}
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label htmlFor="adm-cgrade">Nhãn lớp</Label>
                      <Input
                        id="adm-cgrade"
                        required
                        value={newCourseGrade}
                        onChange={(e) => setNewCourseGrade(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="adm-cmin">Thời lượng (phút)</Label>
                      <Input
                        id="adm-cmin"
                        type="number"
                        min={10}
                        value={newCourseMinutes}
                        onChange={(e) => setNewCourseMinutes(Number(e.target.value))}
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="adm-cstatus">Trạng thái khởi tạo</Label>
                    <select
                      id="adm-cstatus"
                      value={newCourseStatus}
                      onChange={(e) => setNewCourseStatus(e.target.value as PublicationStatus)}
                      className="flex min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
                    >
                      <option value="DRAFT">Bản nháp (DRAFT)</option>
                      <option value="REVIEW">Chờ duyệt (REVIEW)</option>
                      {isAdmin && <option value="PUBLISHED">Xuất bản (PUBLISHED)</option>}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="adm-ctags">Thẻ phân loại (cách nhau dấu phẩy)</Label>
                    <Input
                      id="adm-ctags"
                      placeholder="Hóa học, THPT, Thực hành"
                      value={newCourseTags}
                      onChange={(e) => setNewCourseTags(e.target.value)}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="adm-cdesc">Mô tả ngắn</Label>
                    <Input
                      id="adm-cdesc"
                      required
                      placeholder="Mô tả mục tiêu khóa học..."
                      value={newCourseDesc}
                      onChange={(e) => setNewCourseDesc(e.target.value)}
                    />
                  </div>

                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="adm-cobj">Mục tiêu học tập (mỗi dòng 1 mục tiêu)</Label>
                    <textarea
                      id="adm-cobj"
                      rows={2}
                      placeholder="Hiểu bản chất liên kết hóa học&#10;Vận dụng giải bài tập thực nghiệm"
                      value={newCourseObjectives}
                      onChange={(e) => setNewCourseObjectives(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                    />
                  </div>

                  <div className="sm:col-span-2 flex justify-end">
                    <Button type="submit" size="sm">
                      <Plus className="h-4 w-4" />
                      Tạo khóa học
                    </Button>
                  </div>
                </form>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  Danh sách khóa học ({coursesPagination.total || courses.length})
                </CardTitle>
              </CardHeader>
              <CardContent className="overflow-x-auto p-0">
                <table className="w-full text-left text-sm">
                  <thead className="border-y border-slate-200 bg-slate-50 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-400">
                    <tr>
                      <th className="px-5 py-3 font-medium">Khóa học</th>
                      <th className="px-4 py-3 font-medium">Môn học</th>
                      <th className="px-4 py-3 font-medium">Cấp độ</th>
                      <th className="px-4 py-3 font-medium">Trạng thái</th>
                      <th className="px-5 py-3 text-right font-medium">Quy trình xuất bản</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {courses.map((course) => (
                      <tr key={course.id} className="hover:bg-slate-50 dark:hover:bg-slate-900/40">
                        <td className="px-5 py-3 font-medium text-slate-900 dark:text-slate-100">
                          {course.title}
                        </td>
                        <td className="px-4 py-3 text-slate-600 dark:text-slate-400">
                          {course.subjectName}
                        </td>
                        <td className="px-4 py-3 text-slate-600 dark:text-slate-400">
                          {DIFFICULTY_LABELS[course.difficulty]}
                        </td>
                        <td className="px-4 py-3 text-xs font-medium">
                          {PUBLICATION_STATUS_LABELS[course.publicationStatus]}
                        </td>
                        <td className="px-5 py-3 text-right">
                          <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                            {course.publicationStatus === 'DRAFT' && (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() =>
                                  void handleTransitionPublication(
                                    'COURSE',
                                    course.id,
                                    'REVIEW',
                                    course.title,
                                  )
                                }
                              >
                                Gửi duyệt
                              </Button>
                            )}
                            {course.publicationStatus === 'REVIEW' && (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() =>
                                  void handleTransitionPublication(
                                    'COURSE',
                                    course.id,
                                    'DRAFT',
                                    course.title,
                                  )
                                }
                              >
                                Về nháp
                              </Button>
                            )}
                            {isAdmin && course.publicationStatus !== 'PUBLISHED' && (
                              <Button
                                size="sm"
                                onClick={() =>
                                  void handleTransitionPublication(
                                    'COURSE',
                                    course.id,
                                    'PUBLISHED',
                                    course.title,
                                  )
                                }
                              >
                                Xuất bản
                              </Button>
                            )}
                            {isAdmin && course.publicationStatus === 'PUBLISHED' && (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() =>
                                  void handleTransitionPublication(
                                    'COURSE',
                                    course.id,
                                    'ARCHIVED',
                                    course.title,
                                  )
                                }
                              >
                                Lưu trữ
                              </Button>
                            )}
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() =>
                                void handleViewVersions('COURSE', course.id, course.title)
                              }
                            >
                              <History className="h-3.5 w-3.5" />
                              Lịch sử
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                {coursesPagination.totalPages > 1 && (
                  <div className="flex items-center justify-between border-t border-slate-200 px-5 py-3 text-xs text-slate-600 dark:border-slate-800 dark:text-slate-400">
                    <span className="font-mono tabular-nums">
                      Trang {coursesPagination.page}/{coursesPagination.totalPages}
                    </span>
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={coursesPage <= 1}
                        onClick={() => setCoursesPage((p) => Math.max(1, p - 1))}
                      >
                        <ChevronLeft className="h-4 w-4" />
                        Trước
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={coursesPage >= coursesPagination.totalPages}
                        onClick={() =>
                          setCoursesPage((p) => Math.min(coursesPagination.totalPages, p + 1))
                        }
                      >
                        Sau
                        <ChevronRight className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>

            {versionsPanel && (
              <Card>
                <CardHeader className="flex flex-row items-center justify-between">
                  <div>
                    <CardTitle className="text-base">
                      Lịch sử phiên bản: {versionsPanel.title}
                    </CardTitle>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setVersionsPanel(null)}
                  >
                    Đóng
                  </Button>
                </CardHeader>
                <CardContent className="divide-y divide-slate-100 p-0 dark:divide-slate-800">
                  {versionsPanel.versions.length === 0 ? (
                    <p className="px-6 py-4 text-xs text-slate-500">
                      Chưa có bản ghi phiên bản nào.
                    </p>
                  ) : (
                    versionsPanel.versions.map((ver) => (
                      <div key={ver.id} className="flex items-center justify-between px-6 py-3 text-xs">
                        <div>
                          <p className="font-semibold text-slate-900 dark:text-slate-100">
                            v{ver.versionNumber} · {PUBLICATION_STATUS_LABELS[ver.publicationStatus]}
                          </p>
                          <p className="text-slate-500 dark:text-slate-400">{ver.changeNote}</p>
                        </div>
                        <span className="font-mono tabular-nums text-slate-400">
                          {new Date(ver.createdAt).toLocaleString('vi-VN')}
                        </span>
                      </div>
                    ))
                  )}
                </CardContent>
              </Card>
            )}
          </TabsContent>

          {/* Curriculum Units, Sections, Lessons & Prerequisites Tab */}
          <TabsContent value="curriculum" className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  Biên tập Chương · Phân mục · Bài học &amp; Điều kiện tiên quyết
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-6">
                <select
                  aria-label="Chọn khóa học"
                  value={selectedCourseId}
                  onChange={(e) => setSelectedCourseId(e.target.value)}
                  className="flex min-h-10 w-full max-w-lg rounded-lg border border-slate-300 bg-white px-3.5 text-sm dark:border-slate-700 dark:bg-slate-950"
                >
                  {courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.subjectName} — {c.title}
                    </option>
                  ))}
                </select>

                <div className="grid gap-5 md:grid-cols-2">
                  <form
                    onSubmit={handleCreateUnit}
                    className="space-y-3 rounded-lg border border-slate-200 p-4 dark:border-slate-800"
                  >
                    <h3 className="font-display text-sm font-semibold">Thêm chương mới</h3>
                    <Input
                      required
                      placeholder="Tên chương (Ví dụ: Chương 9: Thực hành)"
                      value={newUnitTitle}
                      onChange={(e) => setNewUnitTitle(e.target.value)}
                    />
                    <div className="flex items-center gap-3">
                      <Input
                        type="number"
                        min={1}
                        className="w-24"
                        value={newUnitOrder}
                        onChange={(e) => setNewUnitOrder(Number(e.target.value))}
                      />
                      <Button type="submit" size="sm">
                        Thêm chương
                      </Button>
                    </div>
                  </form>

                  <form
                    onSubmit={handleCreateSection}
                    className="space-y-3 rounded-lg border border-slate-200 p-4 dark:border-slate-800"
                  >
                    <h3 className="font-display text-sm font-semibold">Thêm phân mục (Section)</h3>
                    <select
                      value={newSectionUnitId}
                      onChange={(e) => setNewSectionUnitId(e.target.value)}
                      className="flex min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
                    >
                      {courseUnits.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.title}
                        </option>
                      ))}
                    </select>
                    <div className="flex items-center gap-2">
                      <Input
                        required
                        placeholder="Tên phân mục (Ví dụ: Phần 3: Luyện tập nâng cao)"
                        value={newSectionTitle}
                        onChange={(e) => setNewSectionTitle(e.target.value)}
                      />
                      <Button type="submit" size="sm" disabled={!newSectionUnitId}>
                        Thêm mục
                      </Button>
                    </div>
                  </form>

                  <form
                    onSubmit={handleCreateLesson}
                    className="space-y-3 rounded-lg border border-slate-200 p-4 dark:border-slate-800"
                  >
                    <h3 className="font-display text-sm font-semibold">Thêm bài học mới</h3>
                    <div className="grid gap-2 sm:grid-cols-2">
                      <select
                        value={newLessonUnitId}
                        onChange={(e) => {
                          setNewLessonUnitId(e.target.value);
                          setNewLessonSectionId('');
                        }}
                        className="flex min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-950"
                      >
                        {courseUnits.map((u) => (
                          <option key={u.id} value={u.id}>
                            {u.title}
                          </option>
                        ))}
                      </select>
                      <select
                        value={newLessonSectionId}
                        onChange={(e) => setNewLessonSectionId(e.target.value)}
                        className="flex min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-950"
                      >
                        <option value="">-- Tự động gán phân mục --</option>
                        {(selectedUnitForLesson?.sections ?? []).map((sec) => (
                          <option key={sec.id} value={sec.id}>
                            {sec.title}
                          </option>
                        ))}
                      </select>
                    </div>
                    <Input
                      required
                      placeholder="Tên bài học"
                      value={newLessonTitle}
                      onChange={(e) => setNewLessonTitle(e.target.value)}
                    />
                    <div className="flex items-center gap-2">
                      <Input
                        required
                        pattern="^[a-z0-9\-]+$"
                        placeholder="slug-bai-hoc"
                        value={newLessonSlug}
                        onChange={(e) => setNewLessonSlug(e.target.value)}
                      />
                      <Input
                        type="number"
                        min={1}
                        max={180}
                        className="w-24"
                        value={newLessonMinutes}
                        onChange={(e) => setNewLessonMinutes(Number(e.target.value))}
                      />
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
                      <div className="flex items-center gap-4">
                        <label className="inline-flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={newLessonOptional}
                            onChange={(e) => setNewLessonOptional(e.target.checked)}
                          />
                          Tự chọn
                        </label>
                        <label className="inline-flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={newLessonReview}
                            onChange={(e) => setNewLessonReview(e.target.checked)}
                          />
                          Ôn tập
                        </label>
                      </div>
                      <Button type="submit" size="sm" disabled={!newLessonUnitId}>
                        Thêm bài
                      </Button>
                    </div>
                  </form>

                  <form
                    onSubmit={handleAddLessonPrereq}
                    className="space-y-3 rounded-lg border border-slate-200 p-4 dark:border-slate-800"
                  >
                    <h3 className="font-display text-sm font-semibold">
                      Gắn bài tiên quyết (Chống vòng lặp DAG)
                    </h3>
                    <div className="space-y-1">
                      <Label>Bài học cần hoàn thành trước</Label>
                      <select
                        value={prereqRequiredLessonId}
                        onChange={(e) => setPrereqRequiredLessonId(e.target.value)}
                        className="flex min-h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-950"
                      >
                        {flatCourseLessons.map((l) => (
                          <option key={l.id} value={l.id}>
                            {l.title}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1">
                      <Label>Bài học đích được mở khóa</Label>
                      <select
                        value={prereqTargetLessonId}
                        onChange={(e) => setPrereqTargetLessonId(e.target.value)}
                        className="flex min-h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-950"
                      >
                        {flatCourseLessons.map((l) => (
                          <option key={l.id} value={l.id}>
                            {l.title}
                          </option>
                        ))}
                      </select>
                    </div>
                    <Button type="submit" size="sm" disabled={flatCourseLessons.length < 2}>
                      Gắn tiên quyết
                    </Button>
                  </form>
                </div>

                {/* Hierarchical Unit -> Section -> Lesson list with reorder + status transitions */}
                <div className="space-y-4">
                  {courseUnits.map((unit, uIdx) => (
                    <div
                      key={unit.id}
                      className="rounded-lg border border-slate-200 p-4 dark:border-slate-800"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="font-medium text-slate-900 dark:text-white">
                            {unit.title}
                          </p>
                          <p className="text-xs text-slate-500">
                            {PUBLICATION_STATUS_LABELS[unit.publicationStatus]} ·{' '}
                            {unit.sections.length} phân mục · {unit.lessons.length} bài
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            aria-label="Chuyển chương lên"
                            disabled={uIdx === 0}
                            onClick={() =>
                              void handleReorder(
                                'UNIT',
                                selectedCourseId,
                                courseUnits.map((u) => u.id),
                                uIdx,
                                -1,
                              )
                            }
                            className="inline-flex h-8 w-8 items-center justify-center rounded border border-slate-200 text-slate-600 disabled:opacity-40 dark:border-slate-700 dark:text-slate-300 cursor-pointer"
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            aria-label="Chuyển chương xuống"
                            disabled={uIdx === courseUnits.length - 1}
                            onClick={() =>
                              void handleReorder(
                                'UNIT',
                                selectedCourseId,
                                courseUnits.map((u) => u.id),
                                uIdx,
                                1,
                              )
                            }
                            className="inline-flex h-8 w-8 items-center justify-center rounded border border-slate-200 text-slate-600 disabled:opacity-40 dark:border-slate-700 dark:text-slate-300 cursor-pointer"
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </button>
                          {isAdmin && unit.publicationStatus !== 'PUBLISHED' && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() =>
                                void handleTransitionPublication(
                                  'UNIT',
                                  unit.id,
                                  'PUBLISHED',
                                  unit.title,
                                )
                              }
                            >
                              Xuất bản
                            </Button>
                          )}
                        </div>
                      </div>

                      <div className="mt-3 space-y-2">
                        {unit.lessons.map((l, lIdx) => (
                          <div
                            key={l.id}
                            className="flex flex-col gap-2 rounded-md border border-slate-100 bg-slate-50/50 px-3 py-2 text-xs sm:flex-row sm:items-center sm:justify-between dark:border-slate-800 dark:bg-slate-900/40"
                          >
                            <div className="space-y-0.5">
                              <p className="font-medium text-slate-800 dark:text-slate-200">
                                {l.sortOrder}. {l.title} ({l.estimatedMinutes}p ·{' '}
                                {PUBLICATION_STATUS_LABELS[l.publicationStatus]})
                              </p>
                              {l.prerequisiteLessonIds && l.prerequisiteLessonIds.length > 0 && (
                                <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                                  <span>Tiên quyết:</span>
                                  {l.prerequisiteLessonIds.map((pid) => (
                                    <button
                                      key={pid}
                                      type="button"
                                      onClick={() => void handleRemoveLessonPrereq(l.id, pid)}
                                      className="inline-flex items-center gap-1 underline decoration-slate-300 hover:text-red-600 cursor-pointer"
                                    >
                                      {lessonTitleById.get(pid) ?? pid}
                                      <Trash2 className="h-3 w-3" />
                                    </button>
                                  ))}
                                </div>
                              )}
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                aria-label="Chuyển bài lên"
                                disabled={lIdx === 0}
                                onClick={() =>
                                  void handleReorder(
                                    'LESSON',
                                    unit.id,
                                    unit.lessons.map((item) => item.id),
                                    lIdx,
                                    -1,
                                  )
                                }
                                className="inline-flex h-7 w-7 items-center justify-center rounded border border-slate-200 text-slate-600 disabled:opacity-40 dark:border-slate-700 dark:text-slate-300 cursor-pointer"
                              >
                                <ArrowUp className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                aria-label="Chuyển bài xuống"
                                disabled={lIdx === unit.lessons.length - 1}
                                onClick={() =>
                                  void handleReorder(
                                    'LESSON',
                                    unit.id,
                                    unit.lessons.map((item) => item.id),
                                    lIdx,
                                    1,
                                  )
                                }
                                className="inline-flex h-7 w-7 items-center justify-center rounded border border-slate-200 text-slate-600 disabled:opacity-40 dark:border-slate-700 dark:text-slate-300 cursor-pointer"
                              >
                                <ArrowDown className="h-3 w-3" />
                              </button>
                              {l.publicationStatus === 'DRAFT' && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() =>
                                    void handleTransitionPublication(
                                      'LESSON',
                                      l.id,
                                      'REVIEW',
                                      l.title,
                                    )
                                  }
                                >
                                  Gửi duyệt
                                </Button>
                              )}
                              {isAdmin && l.publicationStatus !== 'PUBLISHED' && (
                                <Button
                                  size="sm"
                                  onClick={() =>
                                    void handleTransitionPublication(
                                      'LESSON',
                                      l.id,
                                      'PUBLISHED',
                                      l.title,
                                    )
                                  }
                                >
                                  Xuất bản
                                </Button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Learning Path Builder Tab */}
          <TabsContent value="learning-path">
            <LearningPathBuilderTab
              courses={courses}
              subjects={subjects}
              selectedCourseId={selectedCourseId}
              onSelectCourseId={setSelectedCourseId}
              isAdmin={isAdmin}
              onFeedback={setFeedback}
              onDataChanged={loadData}
            />
          </TabsContent>

          {/* Question Bank, Activities & Manual Grading Tab */}
          <TabsContent value="questions">
            <QuestionBankTab
              subjects={subjects}
              courses={courses}
              isAdmin={isAdmin}
              onFeedback={setFeedback}
              onDataChanged={loadData}
            />
          </TabsContent>

          {/* Users & RBAC Tab */}
          {isAdmin && (
            <TabsContent value="users">
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">
                    Quản lý người dùng &amp; phân quyền ({users.length})
                  </CardTitle>
                </CardHeader>
                <CardContent className="overflow-x-auto p-0">
                  <table className="w-full text-left text-sm">
                    <thead className="border-y border-slate-200 bg-slate-50 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-400">
                      <tr>
                        <th className="px-5 py-3 font-medium">Người dùng</th>
                        <th className="px-4 py-3 font-medium">Email</th>
                        <th className="px-4 py-3 font-medium">Khối lớp</th>
                        <th className="px-5 py-3 text-right font-medium">Vai trò</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {users.map(({ user: u, profile: p }) => (
                        <tr key={u.id} className="hover:bg-slate-50 dark:hover:bg-slate-900/40">
                          <td className="px-5 py-3 font-medium text-slate-900 dark:text-slate-100">
                            {p.displayName}
                          </td>
                          <td className="px-4 py-3 text-slate-600 dark:text-slate-400">
                            {u.email}
                          </td>
                          <td className="px-4 py-3 text-slate-600 dark:text-slate-400">
                            {p.gradeLevel}
                          </td>
                          <td className="px-5 py-3 text-right">
                            <select
                              aria-label={`Vai trò của ${p.displayName}`}
                              value={u.role}
                              disabled={u.id === user.id}
                              onChange={(e) =>
                                void handleUpdateRole(u.id, e.target.value as UserRole)
                              }
                              className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                            >
                              <option value="STUDENT">Học sinh (STUDENT)</option>
                              <option value="TEACHER">Giáo viên (TEACHER)</option>
                              <option value="ADMIN">Quản trị viên (ADMIN)</option>
                            </select>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </CardContent>
              </Card>
            </TabsContent>
          )}

          {isAdmin && (
            <TabsContent value="gamification">
              <GamificationAdminTab />
            </TabsContent>
          )}
        </Tabs>
      )}
    </div>
  );
}
