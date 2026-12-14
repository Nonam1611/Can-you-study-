import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Clock,
  FolderTree,
  GitBranch,
  Play,
  Target,
} from 'lucide-react';
import { CourseOutlineView } from '../components/CourseOutlineView.tsx';
import { LearningPathMap } from '../components/LearningPathMap.tsx';
import { LessonDetailDrawer } from '../components/LessonDetailDrawer.tsx';
import { SubjectIcon } from '../components/SubjectVisual.tsx';
import { Button } from '../components/ui/button.tsx';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { apiRequest, ApiClientError } from '../lib/api.ts';
import { syncEnrollmentSnapshot, syncLearningSnapshot } from '../lib/firebase.ts';
import {
  DIFFICULTY_LABELS,
  formatMinutesLabel,
  resolveSubjectVisual,
} from '../lib/subjectAssets.ts';
import type {
  CourseDetailDTO,
  EnrollmentDTO,
  LearningPathNodeDTO,
  LessonAttemptDTO,
  LessonDTO,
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
  const [viewMode, setViewMode] = useState<'map' | 'outline'>('map');
  const [selectedLessonId, setSelectedLessonId] = useState<string | null>(null);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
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
      if (!data.learningPath && viewMode === 'map') {
        setViewMode('outline');
      }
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

  const lessonsById = useMemo(() => {
    const map = new Map<string, LessonDTO>();
    if (!detail) return map;
    for (const u of detail.units) {
      for (const l of u.lessons) {
        map.set(l.id, l);
      }
    }
    return map;
  }, [detail]);

  const nodesById = useMemo(() => {
    const map = new Map<string, LearningPathNodeDTO>();
    if (!detail?.learningPath) return map;
    for (const n of detail.learningPath.nodes) {
      map.set(n.id, n);
    }
    return map;
  }, [detail]);

  const nodesByLessonId = useMemo(() => {
    const map = new Map<string, LearningPathNodeDTO>();
    if (!detail?.learningPath) return map;
    for (const n of detail.learningPath.nodes) {
      if (n.lessonId) map.set(n.lessonId, n);
    }
    return map;
  }, [detail]);

  const activeLesson = selectedLessonId ? lessonsById.get(selectedLessonId) ?? null : null;
  const activeNode =
    (selectedNodeId ? nodesById.get(selectedNodeId) : null) ??
    (selectedLessonId ? nodesByLessonId.get(selectedLessonId) : null) ??
    null;

  const handleOpenNode = (node: LearningPathNodeDTO) => {
    setSelectedNodeId(node.id);
    setSelectedLessonId(node.lessonId);
    setDrawerOpen(true);
  };

  const handleOpenLesson = (lesson: LessonDTO) => {
    setSelectedLessonId(lesson.id);
    const matchedNode = nodesByLessonId.get(lesson.id);
    setSelectedNodeId(matchedNode?.id ?? null);
    setDrawerOpen(true);
  };

  const handleContinueLearning = () => {
    if (!detail) return;
    if (detail.continueLessonId) {
      const lesson = lessonsById.get(detail.continueLessonId);
      if (lesson) {
        handleOpenLesson(lesson);
        return;
      }
    }
    if (detail.learningPath?.nextRecommendedNodeId) {
      const node = nodesById.get(detail.learningPath.nextRecommendedNodeId);
      if (node) {
        handleOpenNode(node);
        return;
      }
    }
    const firstLesson = detail.units[0]?.lessons[0];
    if (firstLesson) {
      handleOpenLesson(firstLesson);
    }
  };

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
        text: 'Đã ghi danh khóa học thành công. Lộ trình học tập của bạn đã sẵn sàng.',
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
            ? 'Đã hoàn thành bài học và tự động mở khóa các chặng tiếp theo.'
            : 'Đã ghi nhận trạng thái đang học cho bài này.',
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
        <div className="h-80 animate-pulse rounded-xl bg-slate-200 dark:bg-slate-800" />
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

  const { course, subject, units, learningPath, enrollment, progressSummary } = detail;
  const isEnrolled = Boolean(enrollment && enrollment.status !== 'DROPPED');
  const visual = resolveSubjectVisual(subject);
  const totalSections = units.reduce((acc, u) => acc + (u.sections?.length ?? 0), 0);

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
        {/* Main Column: Header, Mode Switcher, Map/Outline */}
        <div className="space-y-6 lg:col-span-8">
          <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
            <div
              className="inline-flex items-center gap-2 text-xs font-semibold"
              style={{ color: visual.accentHex }}
            >
              <SubjectIcon slug={subject.slug} iconKey={subject.iconKey} className="h-4 w-4" />
              <span>{subject.name}</span>
              <span aria-hidden="true">·</span>
              <span>{DIFFICULTY_LABELS[course.difficulty]}</span>
              <span aria-hidden="true">·</span>
              <span>{course.gradeTag}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {formatMinutesLabel(course.estimatedMinutes || 180)}
              </span>
            </div>

            <h1 className="font-display text-2xl font-bold tracking-tight text-balance text-slate-900 sm:text-3xl dark:text-white">
              {course.title}
            </h1>

            <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              {course.description}
            </p>

            {course.tags && course.tags.length > 0 && (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {course.tags.map((t) => `#${t.tag}`).join(' · ')}
                {course.isDemoContent ? ' · Nội dung mẫu chuẩn hóa' : ''}
              </p>
            )}

            {(course.learningObjectives?.length > 0 || course.requirements?.length > 0) && (
              <div className="grid gap-4 border-t border-slate-100 pt-4 sm:grid-cols-2 dark:border-slate-800">
                {course.learningObjectives?.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200">
                      <Target className="h-3.5 w-3.5 text-sky-600 dark:text-cyan-400" />
                      Mục tiêu khóa học
                    </p>
                    <ul className="space-y-1 text-xs text-slate-600 dark:text-slate-400">
                      {course.learningObjectives.map((obj, idx) => (
                        <li key={idx}>• {obj}</li>
                      ))}
                    </ul>
                  </div>
                )}
                {course.requirements?.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200">
                      <BookOpen className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                      Yêu cầu kiến thức đầu vào
                    </p>
                    <ul className="space-y-1 text-xs text-slate-600 dark:text-slate-400">
                      {course.requirements.map((req) => (
                        <li key={req.id}>
                          •{' '}
                          {req.requiredCourseSlug ? (
                            <button
                              type="button"
                              onClick={() => navigate(`/courses/${req.requiredCourseSlug}`)}
                              className="underline decoration-slate-300 underline-offset-2 hover:text-sky-700 dark:hover:text-cyan-300 cursor-pointer"
                            >
                              {req.requirementText}
                            </button>
                          ) : (
                            req.requirementText
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Synchronized View Switcher & Continue Action */}
          <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800 dark:bg-slate-900">
            <div className="inline-flex rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
              {learningPath && (
                <button
                  type="button"
                  onClick={() => setViewMode('map')}
                  className={`inline-flex min-h-9 items-center gap-2 rounded-md px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                    viewMode === 'map'
                      ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-950 dark:text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                  }`}
                >
                  <GitBranch className="h-3.5 w-3.5" />
                  Bản đồ lộ trình
                </button>
              )}
              <button
                type="button"
                onClick={() => setViewMode('outline')}
                className={`inline-flex min-h-9 items-center gap-2 rounded-md px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                  viewMode === 'outline'
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-950 dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                <FolderTree className="h-3.5 w-3.5" />
                Đề cương chương trình
              </button>
            </div>

            <Button size="sm" onClick={handleContinueLearning}>
              <Play className="h-3.5 w-3.5" />
              Tiếp tục bài học gần nhất
            </Button>
          </div>

          {/* Active View */}
          {viewMode === 'map' && learningPath ? (
            <LearningPathMap
              graph={learningPath}
              units={units}
              accentColor={visual.accentHex}
              selectedNodeId={selectedNodeId}
              onSelectNode={handleOpenNode}
            />
          ) : (
            <CourseOutlineView units={units} onSelectLesson={handleOpenLesson} />
          )}
        </div>

        {/* Right: Enrollment & 6-State Progress Sidebar */}
        <div className="space-y-5 lg:col-span-4">
          <Card className="lg:sticky lg:top-24">
            <CardHeader className="p-6 pb-4">
              <CardTitle className="text-lg">Tiến độ lộ trình</CardTitle>
            </CardHeader>
            <CardContent className="space-y-5 p-6 pt-0">
              <div className="space-y-2">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-slate-600 dark:text-slate-400">Hoàn thành</span>
                  <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                    {progressSummary.completedLessons + progressSummary.masteredLessons}/
                    {progressSummary.totalLessons} bài ({progressSummary.completionPercent}%)
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                  <div
                    className="h-full transition-all"
                    style={{
                      width: `${progressSummary.completionPercent}%`,
                      backgroundColor: visual.accentHex,
                    }}
                  />
                </div>
              </div>

              <div className="space-y-2 border-t border-slate-100 pt-4 text-xs text-slate-600 dark:border-slate-800 dark:text-slate-400">
                <div className="flex items-center justify-between">
                  <span>Chương / Phân mục / Bài học</span>
                  <span className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                    {units.length} / {totalSections} / {progressSummary.totalLessons}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span>Bài sẵn sàng mở học</span>
                  <span className="font-mono tabular-nums font-medium text-sky-700 dark:text-cyan-300">
                    {progressSummary.availableLessons}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span>Đang thực hiện</span>
                  <span className="font-mono tabular-nums font-medium text-amber-700 dark:text-amber-300">
                    {progressSummary.inProgressLessons}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span>Đang khóa bởi điều kiện tiên quyết</span>
                  <span className="font-mono tabular-nums font-medium text-slate-500 dark:text-slate-400">
                    {progressSummary.lockedLessons}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span>Trạng thái đăng ký</span>
                  <span className="font-medium text-slate-900 dark:text-slate-100">
                    {isEnrolled
                      ? enrollment?.status === 'COMPLETED'
                        ? 'Đã hoàn tất'
                        : 'Đang theo học'
                      : 'Chưa ghi danh'}
                  </span>
                </div>
              </div>

              {!user ? (
                <Button className="w-full" onClick={() => navigate('/login')}>
                  Đăng nhập để ghi danh học
                </Button>
              ) : isEnrolled ? (
                <div className="flex items-center gap-2 rounded-lg bg-slate-100 px-3.5 py-2.5 text-xs font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                  <Clock className="h-4 w-4 text-sky-600 dark:text-cyan-400 shrink-0" />
                  Đã ghi danh · Mở khóa tự động theo lộ trình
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

      {/* Lesson & Node Detail Drawer */}
      <LessonDetailDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        lesson={activeLesson}
        node={activeNode}
        isAuthenticated={Boolean(user)}
        isBusy={Boolean(actionLessonId && actionLessonId === (activeLesson?.id ?? activeNode?.lessonId))}
        onNavigateLogin={() => navigate('/login')}
        onRecordAttempt={(lessonId, status, estimatedMinutes) =>
          void handleRecordAttempt(lessonId, status, estimatedMinutes)
        }
        onStartInteractiveLesson={(lessonId) => {
          setDrawerOpen(false);
          navigate(`/lessons/${lessonId}/play`);
        }}
      />
    </div>
  );
}
