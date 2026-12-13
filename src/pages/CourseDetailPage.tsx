import React, { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, CheckCircle2, Circle, Clock, PlayCircle } from 'lucide-react';
import { Button } from '../components/ui/button.tsx';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { apiRequest, ApiClientError } from '../lib/api.ts';
import { syncEnrollmentSnapshot, syncLearningSnapshot } from '../lib/firebase.ts';
import { DIFFICULTY_LABELS, PROGRESS_STATUS_LABELS } from '../lib/subjectAssets.ts';
import type {
  CourseDetailDTO,
  EnrollmentDTO,
  LessonAttemptDTO,
  UserProgressDTO,
} from '../shared/types.ts';

interface CourseDetailPageProps {
  slug: string;
  navigate: (path: string) => void;
}

export function CourseDetailPage({ slug, navigate }: CourseDetailPageProps) {
  const { user } = useAuth();
  const [detail, setDetail] = useState<CourseDetailDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [actionLessonId, setActionLessonId] = useState<string | null>(null);
  const [enrolling, setEnrolling] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null,
  );

  const loadCourse = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiRequest<CourseDetailDTO>(`/api/courses/${slug}`);
      setDetail(data);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof ApiClientError ? err.message : 'Không thể tải khóa học.',
      });
    } finally {
      setLoading(false);
    }
  }, [slug]);

  useEffect(() => {
    void loadCourse();
  }, [loadCourse]);

  const handleEnroll = async () => {
    if (!detail) return;
    if (!user) {
      navigate('/login');
      return;
    }
    setEnrolling(true);
    setFeedback(null);
    try {
      const res = await apiRequest<{ enrollment: EnrollmentDTO }>('/api/enrollments', {
        method: 'POST',
        body: JSON.stringify({ courseId: detail.course.id }),
      });
      void syncEnrollmentSnapshot(res.enrollment).catch(() => {});
      setFeedback({
        type: 'success',
        text: 'Đã đăng ký khóa học thành công. Bạn có thể ghi nhận tiến độ từng bài học.',
      });
      await loadCourse();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof ApiClientError ? err.message : 'Không thể đăng ký khóa học.',
      });
    } finally {
      setEnrolling(false);
    }
  };

  const handleRecordAttempt = async (
    lessonId: string,
    status: 'STARTED' | 'COMPLETED',
    estimatedMinutes: number,
  ) => {
    if (!detail) return;
    if (!user) {
      navigate('/login');
      return;
    }
    setActionLessonId(lessonId);
    setFeedback(null);
    try {
      const res = await apiRequest<{
        attempt: LessonAttemptDTO;
        progress: UserProgressDTO;
        enrollment: EnrollmentDTO;
      }>(`/api/lessons/${lessonId}/attempt`, {
        method: 'POST',
        body: JSON.stringify({
          status,
          durationSeconds: status === 'COMPLETED' ? estimatedMinutes * 60 : 60,
        }),
      });

      void syncEnrollmentSnapshot(res.enrollment).catch(() => {});
      void syncLearningSnapshot(detail.course.id, res.progress, res.attempt).catch(() => {});

      setFeedback({
        type: 'success',
        text:
          status === 'COMPLETED'
            ? 'Đã ghi nhận hoàn thành bài học và cập nhật tiến độ.'
            : 'Đã đánh dấu đang học bài này.',
      });
      await loadCourse();
    } catch (err) {
      setFeedback({
        type: 'error',
        text:
          err instanceof ApiClientError ? err.message : 'Không thể cập nhật tiến độ bài học.',
      });
    } finally {
      setActionLessonId(null);
    }
  };

  if (loading && !detail) {
    return (
      <div className="mx-auto max-w-6xl space-y-6 px-4 py-10 sm:px-6">
        <div className="h-44 animate-pulse rounded-xl bg-slate-200 dark:bg-slate-800" />
        <div className="h-72 animate-pulse rounded-xl bg-slate-200 dark:bg-slate-800" />
      </div>
    );
  }

  if (!detail) {
    return (
      <div className="mx-auto max-w-2xl space-y-4 px-4 py-16 text-center">
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
          Không tìm thấy khóa học
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          {feedback?.text || 'Khóa học không tồn tại hoặc chưa được xuất bản.'}
        </p>
        <Button variant="outline" onClick={() => navigate('/subjects')}>
          Quay lại danh mục
        </Button>
      </div>
    );
  }

  const { course, subject, units, enrollment, progressSummary } = detail;
  const isEnrolled = Boolean(enrollment && enrollment.status !== 'DROPPED');

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-10 sm:px-6">
      <button
        type="button"
        onClick={() => navigate(`/subjects/${subject.slug}`)}
        className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 cursor-pointer"
      >
        <ArrowLeft className="h-4 w-4" />
        Môn {subject.name}
      </button>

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

      <div className="grid gap-8 lg:grid-cols-12">
        {/* Left: Curriculum Units & Lessons */}
        <div className="space-y-6 lg:col-span-8">
          <div className="space-y-2">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {subject.name} · {DIFFICULTY_LABELS[course.difficulty]} · {course.gradeTag}
              {course.isDemoContent ? ' · Nội dung mẫu minh họa' : ''}
            </p>
            <h1 className="font-display text-2xl font-bold tracking-tight text-balance text-slate-900 sm:text-3xl dark:text-white">
              {course.title}
            </h1>
            <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              {course.description}
            </p>
          </div>

          <div className="space-y-5">
            {units.map((unit) => (
              <Card key={unit.id}>
                <CardHeader className="border-b border-slate-100 p-5 dark:border-slate-800">
                  <div className="flex items-center justify-between gap-4">
                    <CardTitle className="text-base">{unit.title}</CardTitle>
                    <span className="font-mono tabular-nums text-xs text-slate-500 dark:text-slate-400 shrink-0">
                      {unit.lessons.length} bài
                    </span>
                  </div>
                  {unit.description && (
                    <p className="text-xs text-slate-600 dark:text-slate-400">
                      {unit.description}
                    </p>
                  )}
                </CardHeader>
                <CardContent className="divide-y divide-slate-100 p-0 dark:divide-slate-800">
                  {unit.lessons.length === 0 ? (
                    <div className="px-5 py-4 text-sm text-slate-500 dark:text-slate-400">
                      Chưa có bài học trong chương này.
                    </div>
                  ) : (
                    unit.lessons.map((lesson) => {
                      const status = lesson.progressStatus ?? 'NOT_STARTED';
                      const isBusy = actionLessonId === lesson.id;
                      return (
                        <div
                          key={lesson.id}
                          className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
                        >
                          <div className="space-y-1">
                            <div className="flex items-center gap-2.5">
                              {status === 'COMPLETED' ? (
                                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                              ) : status === 'IN_PROGRESS' ? (
                                <PlayCircle className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                              ) : (
                                <Circle className="h-4 w-4 shrink-0 text-slate-400 dark:text-slate-600" />
                              )}
                              <h3 className="text-sm font-medium text-slate-900 dark:text-slate-100">
                                {lesson.title}
                              </h3>
                            </div>
                            {lesson.summary && (
                              <p className="pl-6 text-xs text-slate-600 dark:text-slate-400">
                                {lesson.summary}
                              </p>
                            )}
                            <p className="pl-6 font-mono tabular-nums text-xs text-slate-500 dark:text-slate-400">
                              {lesson.estimatedMinutes} phút · {PROGRESS_STATUS_LABELS[status]}
                            </p>
                          </div>

                          <div className="flex items-center gap-2 pl-6 sm:pl-0 shrink-0">
                            {status !== 'COMPLETED' && (
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={isBusy}
                                onClick={() =>
                                  void handleRecordAttempt(
                                    lesson.id,
                                    'STARTED',
                                    lesson.estimatedMinutes,
                                  )
                                }
                              >
                                Đánh dấu đang học
                              </Button>
                            )}
                            <Button
                              size="sm"
                              variant={status === 'COMPLETED' ? 'secondary' : 'default'}
                              disabled={isBusy}
                              onClick={() =>
                                void handleRecordAttempt(
                                  lesson.id,
                                  'COMPLETED',
                                  lesson.estimatedMinutes,
                                )
                              }
                            >
                              {isBusy
                                ? 'Đang lưu...'
                                : status === 'COMPLETED'
                                  ? 'Ôn lại'
                                  : 'Hoàn thành'}
                            </Button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
        </div>

        {/* Right: Enrollment & Progress Sidebar */}
        <div className="space-y-5 lg:col-span-4">
          <Card className="lg:sticky lg:top-24">
            <CardHeader className="p-6 pb-4">
              <CardTitle className="text-lg">Tiến độ khóa học</CardTitle>
            </CardHeader>
            <CardContent className="space-y-5 p-6 pt-0">
              <div className="space-y-2">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-slate-600 dark:text-slate-400">Hoàn thành</span>
                  <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                    {progressSummary.completedLessons}/{progressSummary.totalLessons} bài (
                    {progressSummary.completionPercent}%)
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                  <div
                    className="h-full bg-sky-600 transition-all dark:bg-cyan-400"
                    style={{ width: `${progressSummary.completionPercent}%` }}
                  />
                </div>
              </div>

              <div className="space-y-2 border-t border-slate-100 pt-4 text-xs text-slate-600 dark:border-slate-800 dark:text-slate-400">
                <div className="flex items-center justify-between">
                  <span>Số chương học</span>
                  <span className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                    {units.length}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span>Tổng số bài học</span>
                  <span className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                    {progressSummary.totalLessons}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span>Trạng thái đăng ký</span>
                  <span className="font-medium text-slate-900 dark:text-slate-100">
                    {isEnrolled
                      ? enrollment?.status === 'COMPLETED'
                        ? 'Đã hoàn tất'
                        : 'Đang theo học'
                      : 'Chưa đăng ký'}
                  </span>
                </div>
              </div>

              {!user ? (
                <Button className="w-full" onClick={() => navigate('/login')}>
                  Đăng nhập để ghi danh học
                </Button>
              ) : isEnrolled ? (
                <div className="flex items-center gap-2 rounded-lg bg-slate-100 px-3.5 py-2.5 text-xs font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                  <Clock className="h-4 w-4 text-sky-600 dark:text-cyan-400" />
                  Đã ghi danh · Tiến độ lưu tự động
                </div>
              ) : (
                <Button className="w-full" disabled={enrolling} onClick={handleEnroll}>
                  {enrolling ? 'Đang ghi danh...' : 'Đăng ký khóa học'}
                </Button>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
