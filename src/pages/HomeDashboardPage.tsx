import React, { useEffect, useState } from 'react';
import { ArrowRight, BookOpen, CheckCircle2, Clock, Coins, Flame, Heart, Sparkles } from 'lucide-react';
import { SubjectIcon, SubjectVisual } from '../components/SubjectVisual.tsx';
import { Button } from '../components/ui/button.tsx';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { apiRequest } from '../lib/api.ts';
import {
  DIFFICULTY_LABELS,
  HERO_LAB_IMAGE,
  resolveSubjectVisual,
  ROLE_LABELS,
} from '../lib/subjectAssets.ts';
import type {
  CourseDTO,
  EnrollmentDTO,
  GamificationSummaryDTO,
  LessonAttemptDTO,
  SubjectDTO,
} from '../shared/types.ts';

interface HomeDashboardPageProps {
  navigate: (path: string) => void;
}

interface ProgressOverview {
  enrollments: EnrollmentDTO[];
  completedLessonsCount: number;
  inProgressLessonsCount: number;
  recentAttempts: Array<
    LessonAttemptDTO & { lessonTitle: string; courseTitle: string; courseSlug: string }
  >;
}

export function HomeDashboardPage({ navigate }: HomeDashboardPageProps) {
  const { user, profile } = useAuth();
  const [subjects, setSubjects] = useState<SubjectDTO[]>([]);
  const [featuredCourses, setFeaturedCourses] = useState<CourseDTO[]>([]);
  const [overview, setOverview] = useState<ProgressOverview | null>(null);
  const [gamification, setGamification] = useState<GamificationSummaryDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const [subjRes, courseRes] = await Promise.all([
          apiRequest<{ subjects: SubjectDTO[] }>('/api/subjects'),
          apiRequest<{ courses: CourseDTO[] }>('/api/courses'),
        ]);
        if (!active) return;
        setSubjects(subjRes.subjects);
        setFeaturedCourses(courseRes.courses.slice(0, 6));

        if (user) {
          const [progRes, gamiRes] = await Promise.all([
            apiRequest<ProgressOverview>('/api/progress'),
            apiRequest<{ summary: GamificationSummaryDTO }>('/api/gamification/summary').catch(
              () => null,
            ),
          ]);
          if (!active) return;
          setOverview(progRes);
          setGamification(gamiRes?.summary ?? null);
        } else {
          setOverview(null);
          setGamification(null);
        }
      } catch {
        if (active) setError('Không thể tải dữ liệu bảng điều khiển.');
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [user]);

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl space-y-8 px-4 py-10 sm:px-6">
        <div className="h-56 animate-pulse rounded-xl bg-slate-200 dark:bg-slate-800" />
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((idx) => (
            <div
              key={idx}
              className="h-44 animate-pulse rounded-xl bg-slate-200 dark:bg-slate-800"
            />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-12 px-4 py-10 sm:px-6">
      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-200">
          {error}
        </div>
      )}

      {/* Hero or Authenticated Dashboard Header */}
      {!user ? (
        <section className="grid items-stretch gap-8 lg:grid-cols-12">
          <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-8 lg:col-span-7 dark:border-slate-800 dark:bg-slate-900">
            <div className="space-y-4">
              <p className="text-xs font-medium text-sky-700 dark:text-cyan-300">
                EduQuest · LEARN • PLAY • MASTER
              </p>
              <h1 className="font-display text-3xl font-bold tracking-tight text-balance text-slate-900 sm:text-4xl dark:text-white">
                Làm chủ Khoa học Tự nhiên theo lộ trình tương tác rõ ràng
              </h1>
              <p className="max-w-xl text-base leading-relaxed text-slate-600 dark:text-slate-300">
                Hệ thống học tập Toán học, Vật lí, Hóa học (bám sát SGK Kết nối tri thức 10–11–12)
                và Sinh học dành cho học sinh THPT, lớp nâng cao và đội tuyển chuyên.
              </p>
            </div>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Button size="lg" onClick={() => navigate('/register')}>
                Bắt đầu học ngay
                <ArrowRight className="h-4 w-4" />
              </Button>
              <Button variant="outline" size="lg" onClick={() => navigate('/subjects')}>
                Khám phá 4 môn học
              </Button>
            </div>
          </div>

          <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-100 lg:col-span-5 dark:border-slate-800 dark:bg-slate-900">
            <SubjectVisual
              imageUrl={HERO_LAB_IMAGE}
              alt="Minh họa phòng thí nghiệm khoa học EduQuest với bình cầu, lăng kính và cấu trúc tinh thể"
              className="min-h-64 lg:h-full"
            />
          </div>
        </section>
      ) : (
        <section className="space-y-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {ROLE_LABELS[user.role]} · {profile?.gradeLevel || 'Lớp 10'}
              </p>
              <h1 className="font-display mt-1 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-white">
                Xin chào, {profile?.displayName || user.email}
              </h1>
            </div>
            <Button onClick={() => navigate('/subjects')}>
              Khám phá khóa học
              <ArrowRight className="h-4 w-4" />
            </Button>
          </div>

          {/* P4 Gamification Quick Strip */}
          {gamification && (
            <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3 dark:border-slate-800">
                <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Cấp {gamification.level.currentLevel} · {gamification.level.levelTitle}
                </p>
                <button
                  type="button"
                  onClick={() => navigate('/gamification')}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-sky-700 hover:text-sky-800 dark:text-cyan-300 dark:hover:text-cyan-200 cursor-pointer"
                >
                  Trung tâm Thành tích &amp; Cửa hàng
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-4 sm:grid-cols-4">
                <div className="flex items-center gap-2.5">
                  <Sparkles className="h-4 w-4 shrink-0 text-sky-600 dark:text-cyan-400" />
                  <div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">Kinh nghiệm</p>
                    <p className="font-mono text-sm font-bold tabular-nums text-slate-900 dark:text-white">
                      {gamification.totalXp} XP
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2.5">
                  <Flame className="h-4 w-4 shrink-0 text-amber-500" />
                  <div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">Chuỗi ngày</p>
                    <p className="font-mono text-sm font-bold tabular-nums text-slate-900 dark:text-white">
                      {gamification.streak.currentStreak} ngày · {gamification.streak.streakFreezeCount} băng
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2.5">
                  <Heart className="h-4 w-4 shrink-0 text-rose-500" />
                  <div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">Tim học tập</p>
                    <p className="font-mono text-sm font-bold tabular-nums text-slate-900 dark:text-white">
                      {gamification.hearts.currentHearts}/{gamification.hearts.maxHearts} tim
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2.5">
                  <Coins className="h-4 w-4 shrink-0 text-amber-500" />
                  <div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">Xu &amp; Huy hiệu</p>
                    <p className="font-mono text-sm font-bold tabular-nums text-slate-900 dark:text-white">
                      {gamification.coinBalance} Xu · {gamification.unlockedAchievementCount} huy hiệu
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* 3-Metric Real Progress Strip */}
          <div className="grid gap-4 sm:grid-cols-3">
            <Card>
              <CardContent className="flex items-center justify-between p-6">
                <div>
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Khóa học đã đăng ký
                  </p>
                  <p className="font-mono tabular-nums mt-2 text-3xl font-semibold text-slate-900 dark:text-white">
                    {overview?.enrollments.length ?? 0}
                  </p>
                </div>
                <BookOpen className="h-6 w-6 text-sky-600 dark:text-cyan-400" />
              </CardContent>
            </Card>

            <Card>
              <CardContent className="flex items-center justify-between p-6">
                <div>
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Bài học đã hoàn thành
                  </p>
                  <p className="font-mono tabular-nums mt-2 text-3xl font-semibold text-slate-900 dark:text-white">
                    {overview?.completedLessonsCount ?? 0}
                  </p>
                </div>
                <CheckCircle2 className="h-6 w-6 text-emerald-600 dark:text-emerald-400" />
              </CardContent>
            </Card>

            <Card>
              <CardContent className="flex items-center justify-between p-6">
                <div>
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Bài học đang thực hiện
                  </p>
                  <p className="font-mono tabular-nums mt-2 text-3xl font-semibold text-slate-900 dark:text-white">
                    {overview?.inProgressLessonsCount ?? 0}
                  </p>
                </div>
                <Clock className="h-6 w-6 text-amber-600 dark:text-amber-400" />
              </CardContent>
            </Card>
          </div>

          {/* Active Enrollments */}
          <div className="grid gap-8 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-8">
              <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                Lộ trình đang theo học
              </h2>
              {overview && overview.enrollments.length > 0 ? (
                <div className="space-y-4">
                  {overview.enrollments.map((enrollment) => {
                    const course = enrollment.course;
                    if (!course) return null;
                    const pct = enrollment.progressPercent ?? 0;
                    return (
                      <Card key={enrollment.id} className="transition-colors hover:border-slate-300 dark:hover:border-slate-700">
                        <CardContent className="flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:justify-between">
                          <div className="space-y-1.5">
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              {course.subjectName} · {DIFFICULTY_LABELS[course.difficulty]} · {course.gradeTag}
                            </p>
                            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                              {course.title}
                            </h3>
                            <div className="flex items-center gap-3 pt-1">
                              <div className="h-2 w-40 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                                <div
                                  className="h-full bg-sky-600 transition-all dark:bg-cyan-400"
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                              <span className="font-mono tabular-nums text-xs text-slate-600 dark:text-slate-300">
                                {enrollment.completedLessonCount ?? 0}/{enrollment.totalLessonCount ?? 0} bài ({pct}%)
                              </span>
                            </div>
                          </div>
                          <Button
                            size="sm"
                            onClick={() => navigate(`/courses/${course.slug}`)}
                          >
                            Tiếp tục học
                          </Button>
                        </CardContent>
                      </Card>
                    );
                  })}
                </div>
              ) : (
                <Card>
                  <CardContent className="space-y-3 p-6">
                    <p className="text-sm text-slate-600 dark:text-slate-300">
                      Bạn chưa đăng ký khóa học nào. Hãy chọn một môn khoa học để bắt đầu lộ trình học tập đầu tiên.
                    </p>
                    <Button size="sm" onClick={() => navigate('/subjects')}>
                      Chọn khóa học ngay
                    </Button>
                  </CardContent>
                </Card>
              )}
            </div>

            <div className="space-y-4 lg:col-span-4">
              <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                Hoạt động gần đây
              </h2>
              <Card>
                <CardContent className="divide-y divide-slate-100 p-0 dark:divide-slate-800">
                  {overview && overview.recentAttempts.length > 0 ? (
                    overview.recentAttempts.map((attempt) => (
                      <div key={attempt.id} className="space-y-1 px-5 py-3.5">
                        <a
                          href={`/courses/${attempt.courseSlug}`}
                          onClick={(e) => {
                            e.preventDefault();
                            navigate(`/courses/${attempt.courseSlug}`);
                          }}
                          className="block text-sm font-medium text-slate-900 hover:text-sky-700 dark:text-slate-100 dark:hover:text-cyan-300"
                        >
                          {attempt.lessonTitle}
                        </a>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {attempt.courseTitle} ·{' '}
                          {attempt.status === 'COMPLETED' ? 'Hoàn thành' : 'Đang học'}
                        </p>
                      </div>
                    ))
                  ) : (
                    <div className="px-5 py-6 text-sm text-slate-500 dark:text-slate-400">
                      Chưa có lượt học bài nào được ghi nhận.
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          </div>
        </section>
      )}

      {/* 4 Core Subjects Showcase */}
      <section className="space-y-6">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              Bốn trụ cột Khoa học
            </h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Cấu trúc chương trình chuẩn hóa theo từng cấp độ THPT, Nâng cao và Chuyên sâu.
            </p>
          </div>
          <Button variant="ghost" size="sm" onClick={() => navigate('/subjects')}>
            Xem tất cả
          </Button>
        </div>

        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {subjects.map((subject) => {
            const visual = resolveSubjectVisual(subject);
            return (
              <Card
                key={subject.id}
                className="overflow-hidden transition-colors hover:border-slate-300 dark:hover:border-slate-700"
              >
                <div className="aspect-[4/3] w-full overflow-hidden border-b border-slate-100 dark:border-slate-800">
                  <SubjectVisual
                    slug={subject.slug}
                    iconKey={subject.iconKey}
                    imageUrl={visual.imageUrl}
                    loading="lazy"
                    alt={`Minh họa khoa học môn ${subject.name}`}
                  />
                </div>
                <CardHeader className="p-5">
                  <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                    <span
                      className="inline-flex items-center gap-1.5 font-medium"
                      style={{ color: visual.accentHex }}
                    >
                      <SubjectIcon slug={subject.slug} iconKey={subject.iconKey} className="h-3.5 w-3.5" />
                      {subject.code}
                    </span>
                    <span className="font-mono tabular-nums">
                      {subject.courseCount ?? 0} khóa học
                    </span>
                  </div>
                  <CardTitle className="mt-1">{subject.name}</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4 px-5 pb-5">
                  <p className="line-clamp-2 text-sm text-slate-600 dark:text-slate-400">
                    {subject.description}
                  </p>
                  <Button
                    variant="outline"
                    size="sm"
                    className="w-full"
                    onClick={() => navigate(`/subjects/${subject.slug}`)}
                  >
                    Xem lộ trình môn
                  </Button>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </section>

      {/* Featured Chemistry KNTT & Other Courses */}
      <section className="space-y-5">
        <div>
          <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
            Khóa học tiêu biểu
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Bao gồm bộ Hóa học Kết nối tri thức 10–11–12 và các học phần Khoa học mẫu.
          </p>
        </div>

        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {featuredCourses.map((course) => (
            <Card key={course.id} className="flex flex-col justify-between">
              <CardHeader className="p-5 pb-3">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {course.subjectName} · {DIFFICULTY_LABELS[course.difficulty]} · {course.gradeTag}
                </p>
                <CardTitle className="mt-1 text-base">{course.title}</CardTitle>
              </CardHeader>
              <CardContent className="flex flex-1 flex-col justify-between gap-4 px-5 pb-5">
                <p className="line-clamp-2 text-sm text-slate-600 dark:text-slate-400">
                  {course.description}
                </p>
                <div className="flex items-center justify-between border-t border-slate-100 pt-3 dark:border-slate-800">
                  <span className="font-mono tabular-nums text-xs text-slate-500 dark:text-slate-400">
                    {course.unitCount ?? 0} chương · {course.lessonCount ?? 0} bài
                  </span>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => navigate(`/courses/${course.slug}`)}
                  >
                    Chi tiết
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>
    </div>
  );
}
