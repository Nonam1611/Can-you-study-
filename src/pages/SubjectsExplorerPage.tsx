import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Search } from 'lucide-react';
import { SubjectIcon, SubjectVisual } from '../components/SubjectVisual.tsx';
import { Button } from '../components/ui/button.tsx';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card.tsx';
import { Input } from '../components/ui/input.tsx';
import { apiRequest } from '../lib/api.ts';
import {
  DIFFICULTY_LABELS,
  formatMinutesLabel,
  resolveSubjectVisual,
} from '../lib/subjectAssets.ts';
import type {
  CourseDifficulty,
  CourseDTO,
  PaginationMeta,
  SubjectDTO,
} from '../shared/types.ts';

interface SubjectsExplorerPageProps {
  navigate: (path: string) => void;
}

const DIFFICULTY_FILTERS: Array<{ value: 'ALL' | CourseDifficulty; label: string }> = [
  { value: 'ALL', label: 'Tất cả cấp độ' },
  { value: 'HIGH_SCHOOL', label: 'THPT Cơ bản' },
  { value: 'ADVANCED', label: 'Nâng cao' },
  { value: 'SPECIALIZED', label: 'Chuyên sâu' },
];

export function SubjectsExplorerPage({ navigate }: SubjectsExplorerPageProps) {
  const [subjects, setSubjects] = useState<SubjectDTO[]>([]);
  const [courses, setCourses] = useState<CourseDTO[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta>({
    page: 1,
    limit: 9,
    total: 0,
    totalPages: 1,
  });
  const [page, setPage] = useState(1);
  const [selectedSubject, setSelectedSubject] = useState<string>('ALL');
  const [selectedDifficulty, setSelectedDifficulty] = useState<'ALL' | CourseDifficulty>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    apiRequest<{ subjects: SubjectDTO[] }>('/api/subjects')
      .then((res) => {
        if (active) setSubjects(res.subjects);
      })
      .catch(() => {
        if (active) setError('Không thể tải danh sách môn học.');
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    setPage(1);
  }, [selectedSubject, selectedDifficulty, searchQuery]);

  useEffect(() => {
    let active = true;
    const loadCourses = async () => {
      setLoading(true);
      try {
        const params = new URLSearchParams();
        params.set('page', String(page));
        params.set('limit', '9');
        if (selectedSubject !== 'ALL') params.set('subject', selectedSubject);
        if (selectedDifficulty !== 'ALL') params.set('difficulty', selectedDifficulty);
        if (searchQuery.trim()) params.set('search', searchQuery.trim());
        const qs = params.toString();
        const res = await apiRequest<{ courses: CourseDTO[]; pagination?: PaginationMeta }>(
          `/api/courses?${qs}`,
        );
        if (active) {
          setCourses(res.courses);
          if (res.pagination) {
            setPagination(res.pagination);
          }
        }
      } catch {
        if (active) setError('Không thể tải danh sách khóa học.');
      } finally {
        if (active) setLoading(false);
      }
    };
    void loadCourses();
    return () => {
      active = false;
    };
  }, [selectedSubject, selectedDifficulty, searchQuery, page]);

  return (
    <div className="mx-auto max-w-6xl space-y-10 px-4 py-10 sm:px-6">
      <div className="space-y-2">
        <p className="text-xs font-medium text-sky-700 dark:text-cyan-300">
          Danh mục Học thuật
        </p>
        <h1 className="font-display text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
          Khám phá Môn học &amp; Khóa học
        </h1>
        <p className="max-w-2xl text-sm text-slate-600 dark:text-slate-400">
          Chọn môn học hoặc lọc theo trình độ để xem bản đồ lộ trình, đề cương phân mục và theo dõi tiến độ.
        </p>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-200">
          {error}
        </div>
      )}

      {/* Data-driven Subject Cards */}
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {subjects.map((subject) => {
          const visual = resolveSubjectVisual(subject);
          return (
            <Card
              key={subject.id}
              className="overflow-hidden transition-colors hover:border-slate-300 dark:hover:border-slate-700"
            >
              <div className="aspect-[4/3] overflow-hidden border-b border-slate-100 dark:border-slate-800">
                <SubjectVisual
                  slug={subject.slug}
                  iconKey={subject.iconKey}
                  imageUrl={visual.imageUrl}
                  alt={`Minh họa môn ${subject.name}`}
                  loading="lazy"
                />
              </div>
              <CardHeader className="p-4">
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                  <span
                    className="inline-flex items-center gap-1.5 font-medium"
                    style={{ color: visual.accentHex }}
                  >
                    <SubjectIcon slug={subject.slug} iconKey={subject.iconKey} className="h-3.5 w-3.5" />
                    {subject.code}
                  </span>
                  <span className="font-mono tabular-nums">{subject.courseCount ?? 0} khóa</span>
                </div>
                <CardTitle className="mt-1 text-base">{subject.name}</CardTitle>
              </CardHeader>
              <CardContent className="px-4 pb-4">
                <Button
                  size="sm"
                  variant="outline"
                  className="w-full"
                  onClick={() => navigate(`/subjects/${subject.slug}`)}
                >
                  Chi tiết môn học
                </Button>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Filter Bar */}
      <section className="space-y-5">
        <div className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div className="relative flex-1 md:max-w-sm">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                type="search"
                aria-label="Tìm kiếm khóa học"
                placeholder="Tìm tên khóa học hoặc chuyên đề..."
                className="pl-9"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>

            <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
              {DIFFICULTY_FILTERS.map((item) => (
                <button
                  key={item.value}
                  type="button"
                  onClick={() => setSelectedDifficulty(item.value)}
                  className={`min-h-8 rounded-md px-3 py-1 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    selectedDifficulty === item.value
                      ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-950 dark:text-slate-100'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSelectedSubject('ALL')}
              className={`min-h-8 rounded-md px-3 py-1 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                selectedSubject === 'ALL'
                  ? 'bg-sky-600 text-white dark:bg-cyan-400 dark:text-slate-950'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
              }`}
            >
              Tất cả môn học
            </button>
            {subjects.map((subj) => (
              <button
                key={subj.id}
                type="button"
                onClick={() => setSelectedSubject(subj.slug)}
                className={`min-h-8 rounded-md px-3 py-1 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  selectedSubject === subj.slug
                    ? 'bg-sky-600 text-white dark:bg-cyan-400 dark:text-slate-950'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                }`}
              >
                {subj.name}
              </button>
            ))}
          </div>
        </div>

        {/* Courses Results */}
        {loading ? (
          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-44 animate-pulse rounded-xl bg-slate-200 dark:bg-slate-800" />
            ))}
          </div>
        ) : courses.length === 0 ? (
          <Card>
            <CardContent className="space-y-3 p-8 text-center">
              <p className="text-sm text-slate-600 dark:text-slate-300">
                Không tìm thấy khóa học phù hợp với bộ lọc hiện tại.
              </p>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setSelectedSubject('ALL');
                  setSelectedDifficulty('ALL');
                  setSearchQuery('');
                }}
              >
                Đặt lại bộ lọc
              </Button>
            </CardContent>
          </Card>
        ) : (
          <>
            <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
              {courses.map((course) => (
                <Card key={course.id} className="flex flex-col justify-between">
                  <CardHeader className="p-5 pb-3">
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {course.subjectName} · {DIFFICULTY_LABELS[course.difficulty]} · {course.gradeTag}
                    </p>
                    <CardTitle className="mt-1 text-base">{course.title}</CardTitle>
                  </CardHeader>
                  <CardContent className="flex flex-1 flex-col justify-between gap-4 px-5 pb-5">
                    <div className="space-y-2">
                      <p className="line-clamp-3 text-sm text-slate-600 dark:text-slate-400">
                        {course.description}
                      </p>
                      {course.tags && course.tags.length > 0 && (
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {course.tags.map((t) => `#${t.tag}`).join(' · ')}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center justify-between border-t border-slate-100 pt-3 dark:border-slate-800">
                      <span className="font-mono tabular-nums text-xs text-slate-500 dark:text-slate-400">
                        {course.unitCount ?? 0} chương · {course.lessonCount ?? 0} bài ·{' '}
                        {formatMinutesLabel(course.estimatedMinutes || 180)}
                      </span>
                      <Button size="sm" onClick={() => navigate(`/courses/${course.slug}`)}>
                        {course.isEnrolled ? 'Vào học' : 'Xem lộ trình'}
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>

            {pagination.totalPages > 1 && (
              <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
                <span className="font-mono tabular-nums">
                  Trang {pagination.page}/{pagination.totalPages} · Tổng {pagination.total} khóa học
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                  >
                    <ChevronLeft className="h-4 w-4" />
                    Trước
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={page >= pagination.totalPages}
                    onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
                  >
                    Sau
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
}
