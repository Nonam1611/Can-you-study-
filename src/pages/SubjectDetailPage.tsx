import React, { useEffect, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { SubjectIcon, SubjectVisual } from '../components/SubjectVisual.tsx';
import { Button } from '../components/ui/button.tsx';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card.tsx';
import { apiRequest, ApiClientError } from '../lib/api.ts';
import {
  DIFFICULTY_LABELS,
  formatMinutesLabel,
  resolveSubjectVisual,
} from '../lib/subjectAssets.ts';
import type { CourseDifficulty, CourseDTO, SubjectDTO } from '../shared/types.ts';

interface SubjectDetailPageProps {
  slug: string;
  navigate: (path: string) => void;
}

export function SubjectDetailPage({ slug, navigate }: SubjectDetailPageProps) {
  const [subject, setSubject] = useState<SubjectDTO | null>(null);
  const [courses, setCourses] = useState<CourseDTO[]>([]);
  const [difficultyFilter, setDifficultyFilter] = useState<'ALL' | CourseDifficulty>('ALL');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    apiRequest<{ subject: SubjectDTO; courses: CourseDTO[] }>(`/api/subjects/${slug}`)
      .then((res) => {
        if (!active) return;
        setSubject(res.subject);
        setCourses(res.courses);
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof ApiClientError ? err.message : 'Không tìm thấy môn học.',
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [slug]);

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl space-y-6 px-4 py-10 sm:px-6">
        <div className="h-52 animate-pulse rounded-xl bg-slate-200 dark:bg-slate-800" />
        <div className="grid gap-5 md:grid-cols-2">
          {[1, 2].map((i) => (
            <div key={i} className="h-44 animate-pulse rounded-xl bg-slate-200 dark:bg-slate-800" />
          ))}
        </div>
      </div>
    );
  }

  if (error || !subject) {
    return (
      <div className="mx-auto max-w-2xl space-y-4 px-4 py-16 text-center">
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
          Không tìm thấy môn học
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          {error || 'Môn học này không tồn tại hoặc chưa được xuất bản.'}
        </p>
        <Button variant="outline" onClick={() => navigate('/subjects')}>
          Quay lại danh mục môn học
        </Button>
      </div>
    );
  }

  const visual = resolveSubjectVisual(subject);
  const filteredCourses =
    difficultyFilter === 'ALL'
      ? courses
      : courses.filter((c) => c.difficulty === difficultyFilter);

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-10 sm:px-6">
      <button
        type="button"
        onClick={() => navigate('/subjects')}
        className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 cursor-pointer"
      >
        <ArrowLeft className="h-4 w-4" />
        Danh mục môn học
      </button>

      <section className="grid items-stretch gap-6 lg:grid-cols-12">
        <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-8 lg:col-span-8 dark:border-slate-800 dark:bg-slate-900">
          <div className="space-y-3">
            <div
              className="inline-flex items-center gap-2 text-xs font-medium"
              style={{ color: visual.accentHex }}
            >
              <SubjectIcon slug={subject.slug} iconKey={subject.iconKey} className="h-4 w-4" />
              <span>{subject.code}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{courses.length} khóa học</span>
            </div>
            <h1 className="font-display text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
              {subject.name}
            </h1>
            <p className="max-w-2xl text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              {subject.description}
            </p>
          </div>

          <div className="mt-6 flex flex-wrap gap-1.5">
            {(
              [
                { value: 'ALL', label: 'Tất cả cấp độ' },
                { value: 'HIGH_SCHOOL', label: 'THPT Cơ bản' },
                { value: 'ADVANCED', label: 'Nâng cao' },
                { value: 'SPECIALIZED', label: 'Chuyên sâu' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setDifficultyFilter(opt.value)}
                className={`min-h-9 rounded-md px-3.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  difficultyFilter === opt.value
                    ? 'bg-sky-600 text-white dark:bg-cyan-400 dark:text-slate-950'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-hidden rounded-xl border border-slate-200 lg:col-span-4 dark:border-slate-800">
          <SubjectVisual
            slug={subject.slug}
            iconKey={subject.iconKey}
            imageUrl={visual.imageUrl}
            alt={`Minh họa khoa học môn ${subject.name}`}
            loading="lazy"
            className="min-h-48 lg:h-full"
          />
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
          Danh sách khóa học ({filteredCourses.length})
        </h2>

        {filteredCourses.length === 0 ? (
          <Card>
            <CardContent className="p-8 text-center text-sm text-slate-600 dark:text-slate-400">
              Chưa có khóa học ở cấp độ này.
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-5 md:grid-cols-2">
            {filteredCourses.map((course) => (
              <Card key={course.id} className="flex flex-col justify-between">
                <CardHeader className="p-6 pb-3">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {DIFFICULTY_LABELS[course.difficulty]} · {course.gradeTag}
                    {course.isDemoContent ? ' · Nội dung mẫu' : ''}
                  </p>
                  <CardTitle className="mt-1 text-lg">{course.title}</CardTitle>
                </CardHeader>
                <CardContent className="flex flex-1 flex-col justify-between gap-4 px-6 pb-6">
                  <div className="space-y-2">
                    <p className="text-sm text-slate-600 dark:text-slate-400">
                      {course.description}
                    </p>
                    {course.tags && course.tags.length > 0 && (
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {course.tags.map((t) => `#${t.tag}`).join(' · ')}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center justify-between border-t border-slate-100 pt-4 dark:border-slate-800">
                    <span className="font-mono tabular-nums text-xs text-slate-500 dark:text-slate-400">
                      {course.unitCount ?? 0} chương · {course.lessonCount ?? 0} bài ·{' '}
                      {formatMinutesLabel(course.estimatedMinutes || 180)}
                    </span>
                    <Button size="sm" onClick={() => navigate(`/courses/${course.slug}`)}>
                      Xem lộ trình
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
