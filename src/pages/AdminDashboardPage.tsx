import React, { useCallback, useEffect, useState } from 'react';
import { Lock, Plus } from 'lucide-react';
import { Button } from '../components/ui/button.tsx';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card.tsx';
import { Input, Label } from '../components/ui/input.tsx';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../components/ui/tabs.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { apiRequest, ApiClientError } from '../lib/api.ts';
import { DIFFICULTY_LABELS, ROLE_LABELS } from '../lib/subjectAssets.ts';
import type {
  AdminOverviewDTO,
  CourseDifficulty,
  CourseDTO,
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
  const [users, setUsers] = useState<Array<{ user: UserDTO; profile: UserProfileDTO }>>([]);
  const [selectedCourseId, setSelectedCourseId] = useState<string>('');
  const [courseUnits, setCourseUnits] = useState<UnitWithLessonsDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null,
  );

  // Course creation state
  const [newCourseSubjectId, setNewCourseSubjectId] = useState('');
  const [newCourseTitle, setNewCourseTitle] = useState('');
  const [newCourseSlug, setNewCourseSlug] = useState('');
  const [newCourseDesc, setNewCourseDesc] = useState('');
  const [newCourseDiff, setNewCourseDiff] = useState<CourseDifficulty>('HIGH_SCHOOL');
  const [newCourseGrade, setNewCourseGrade] = useState('Lớp 10');

  // Unit creation state
  const [newUnitTitle, setNewUnitTitle] = useState('');
  const [newUnitOrder, setNewUnitOrder] = useState(1);

  // Lesson creation state
  const [newLessonUnitId, setNewLessonUnitId] = useState('');
  const [newLessonTitle, setNewLessonTitle] = useState('');
  const [newLessonSlug, setNewLessonSlug] = useState('');
  const [newLessonMinutes, setNewLessonMinutes] = useState(15);

  const isAdmin = user?.role === 'ADMIN';
  const isStaff = user?.role === 'ADMIN' || user?.role === 'TEACHER';

  const loadData = useCallback(async () => {
    if (!isStaff) return;
    setLoading(true);
    try {
      const [ovRes, subjRes, courseRes] = await Promise.all([
        apiRequest<{ overview: AdminOverviewDTO }>('/api/admin/overview'),
        apiRequest<{ subjects: SubjectDTO[] }>('/api/admin/subjects'),
        apiRequest<{ courses: CourseDTO[] }>('/api/admin/courses'),
      ]);
      setOverview(ovRes.overview);
      setSubjects(subjRes.subjects);
      setCourses(courseRes.courses);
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
  }, [isStaff, isAdmin, newCourseSubjectId, selectedCourseId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    if (!isStaff || !selectedCourseId) return;
    apiRequest<{ units: UnitWithLessonsDTO[] }>(
      `/api/admin/courses/${selectedCourseId}/structure`,
    )
      .then((res) => {
        setCourseUnits(res.units);
        setNewUnitOrder(res.units.length + 1);
        if (res.units[0]) {
          setNewLessonUnitId(res.units[0].id);
        } else {
          setNewLessonUnitId('');
        }
      })
      .catch(() => {});
  }, [isStaff, selectedCourseId]);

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

  const handleCreateCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      await apiRequest('/api/admin/courses', {
        method: 'POST',
        body: JSON.stringify({
          subjectId: newCourseSubjectId,
          title: newCourseTitle,
          slug: newCourseSlug,
          description: newCourseDesc,
          difficulty: newCourseDiff,
          gradeTag: newCourseGrade,
          sortOrder: courses.length + 1,
          isPublished: true,
          isDemoContent: true,
        }),
      });
      setNewCourseTitle('');
      setNewCourseSlug('');
      setNewCourseDesc('');
      setFeedback({ type: 'success', text: 'Đã tạo khóa học mới.' });
      await loadData();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof ApiClientError ? err.message : 'Không thể tạo khóa học.',
      });
    }
  };

  const handleToggleCoursePublish = async (course: CourseDTO) => {
    setFeedback(null);
    try {
      await apiRequest(`/api/admin/courses/${course.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isPublished: !course.isPublished }),
      });
      setFeedback({
        type: 'success',
        text: `Đã cập nhật trạng thái xuất bản cho "${course.title}".`,
      });
      await loadData();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof ApiClientError ? err.message : 'Không thể cập nhật khóa học.',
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
          isPublished: true,
        }),
      });
      setNewUnitTitle('');
      setFeedback({ type: 'success', text: 'Đã thêm chương học mới.' });
      const res = await apiRequest<{ units: UnitWithLessonsDTO[] }>(
        `/api/admin/courses/${selectedCourseId}/structure`,
      );
      setCourseUnits(res.units);
      setNewUnitOrder(res.units.length + 1);
      await loadData();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof ApiClientError ? err.message : 'Không thể thêm chương học.',
      });
    }
  };

  const handleCreateLesson = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newLessonUnitId) return;
    setFeedback(null);
    try {
      const targetUnit = courseUnits.find((u) => u.id === newLessonUnitId);
      await apiRequest('/api/admin/lessons', {
        method: 'POST',
        body: JSON.stringify({
          unitId: newLessonUnitId,
          title: newLessonTitle,
          slug: newLessonSlug,
          summary: 'Bài học bổ sung từ bảng quản trị.',
          lessonType: 'CONCEPT',
          estimatedMinutes: Number(newLessonMinutes),
          sortOrder: (targetUnit?.lessons.length ?? 0) + 1,
          isPublished: true,
        }),
      });
      setNewLessonTitle('');
      setNewLessonSlug('');
      setFeedback({ type: 'success', text: 'Đã thêm bài học mới.' });
      const res = await apiRequest<{ units: UnitWithLessonsDTO[] }>(
        `/api/admin/courses/${selectedCourseId}/structure`,
      );
      setCourseUnits(res.units);
      await loadData();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof ApiClientError ? err.message : 'Không thể thêm bài học.',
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

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-10 sm:px-6">
      <div>
        <p className="text-xs font-medium text-sky-700 dark:text-cyan-300">
          Quản trị Hệ thống · {ROLE_LABELS[user.role]}
        </p>
        <h1 className="font-display mt-1 text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
          Bảng điều khiển Quản trị
        </h1>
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
            { label: 'Môn học / Khóa học', value: `${overview.totalSubjects} / ${overview.totalCourses}` },
            { label: 'Chương / Bài học', value: `${overview.totalUnits} / ${overview.totalLessons}` },
            { label: 'Lượt ghi danh / Hoàn thành', value: `${overview.totalEnrollments} / ${overview.totalCompletedLessons}` },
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
          <TabsList>
            <TabsTrigger value="courses">Khóa học</TabsTrigger>
            <TabsTrigger value="curriculum">Chương &amp; Bài học</TabsTrigger>
            {isAdmin && <TabsTrigger value="users">Người dùng &amp; Phân quyền</TabsTrigger>}
          </TabsList>

          {/* Courses Tab */}
          <TabsContent value="courses" className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Tạo khóa học mới</CardTitle>
                <CardDescription>
                  Thêm khóa học vào một trong 4 môn Khoa học hiện có.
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
                    <Label htmlFor="adm-cdesc">Mô tả ngắn</Label>
                    <Input
                      id="adm-cdesc"
                      required
                      placeholder="Mô tả mục tiêu khóa học..."
                      value={newCourseDesc}
                      onChange={(e) => setNewCourseDesc(e.target.value)}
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
                <CardTitle className="text-base">Danh sách khóa học ({courses.length})</CardTitle>
              </CardHeader>
              <CardContent className="overflow-x-auto p-0">
                <table className="w-full text-left text-sm">
                  <thead className="border-y border-slate-200 bg-slate-50 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-400">
                    <tr>
                      <th className="px-5 py-3 font-medium">Khóa học</th>
                      <th className="px-4 py-3 font-medium">Môn học</th>
                      <th className="px-4 py-3 font-medium">Cấp độ</th>
                      <th className="px-4 py-3 font-medium">Trạng thái</th>
                      <th className="px-5 py-3 text-right font-medium">Thao tác</th>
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
                        <td className="px-4 py-3 text-xs">
                          {course.isPublished ? 'Đã xuất bản' : 'Bản nháp'}
                        </td>
                        <td className="px-5 py-3 text-right">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => void handleToggleCoursePublish(course)}
                          >
                            {course.isPublished ? 'Ẩn khóa học' : 'Xuất bản'}
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Curriculum Units & Lessons Tab */}
          <TabsContent value="curriculum" className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Chọn khóa học để biên tập chương &amp; bài</CardTitle>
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

                <div className="grid gap-6 md:grid-cols-2">
                  <form onSubmit={handleCreateUnit} className="space-y-3 rounded-lg border border-slate-200 p-4 dark:border-slate-800">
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

                  <form onSubmit={handleCreateLesson} className="space-y-3 rounded-lg border border-slate-200 p-4 dark:border-slate-800">
                    <h3 className="font-display text-sm font-semibold">Thêm bài học mới</h3>
                    <select
                      value={newLessonUnitId}
                      onChange={(e) => setNewLessonUnitId(e.target.value)}
                      className="flex min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
                    >
                      {courseUnits.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.title}
                        </option>
                      ))}
                    </select>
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
                      <Button type="submit" size="sm" disabled={!newLessonUnitId}>
                        Thêm bài
                      </Button>
                    </div>
                  </form>
                </div>

                <div className="space-y-3">
                  {courseUnits.map((unit) => (
                    <div
                      key={unit.id}
                      className="rounded-lg border border-slate-200 p-4 dark:border-slate-800"
                    >
                      <div className="flex items-center justify-between">
                        <p className="font-medium text-slate-900 dark:text-white">{unit.title}</p>
                        <span className="font-mono tabular-nums text-xs text-slate-500">
                          {unit.lessons.length} bài
                        </span>
                      </div>
                      <ul className="mt-2 space-y-1 text-xs text-slate-600 dark:text-slate-400">
                        {unit.lessons.map((l) => (
                          <li key={l.id}>
                            {l.sortOrder}. {l.title} ({l.estimatedMinutes} phút)
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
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
        </Tabs>
      )}
    </div>
  );
}
