import React, { useState } from 'react';
import {
  Award,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Compass,
  FolderTree,
  Lock,
  PlayCircle,
  RotateCcw,
} from 'lucide-react';
import { Button } from './ui/button.tsx';
import { Card, CardContent, CardHeader, CardTitle } from './ui/card.tsx';
import { LEARNING_STATUS_LABELS, formatMinutesLabel } from '../lib/subjectAssets.ts';
import type { LearningStatus, LessonDTO, UnitWithLessonsDTO } from '../shared/types.ts';

interface CourseOutlineViewProps {
  units: UnitWithLessonsDTO[];
  onSelectLesson: (lesson: LessonDTO) => void;
}

function LessonStatusIcon({ status }: { status: LearningStatus }) {
  switch (status) {
    case 'MASTERED':
      return <Award className="h-4 w-4 shrink-0 text-cyan-600 dark:text-cyan-400" />;
    case 'COMPLETED':
      return <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />;
    case 'IN_PROGRESS':
      return <PlayCircle className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />;
    case 'REVIEW_REQUIRED':
      return <RotateCcw className="h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />;
    case 'LOCKED':
      return <Lock className="h-4 w-4 shrink-0 text-slate-400 dark:text-slate-600" />;
    case 'AVAILABLE':
    default:
      return <Compass className="h-4 w-4 shrink-0 text-sky-600 dark:text-cyan-400" />;
  }
}

export function CourseOutlineView({ units, onSelectLesson }: CourseOutlineViewProps) {
  const [collapsedUnitIds, setCollapsedUnitIds] = useState<Record<string, boolean>>({});

  const toggleUnit = (unitId: string) => {
    setCollapsedUnitIds((prev) => ({ ...prev, [unitId]: !prev[unitId] }));
  };

  const expandAll = () => setCollapsedUnitIds({});
  const collapseAll = () => {
    const next: Record<string, boolean> = {};
    for (const u of units) next[u.id] = true;
    setCollapsedUnitIds(next);
  };

  return (
    <div className="space-y-5" data-testid="course-outline-view">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="inline-flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-400">
          <FolderTree className="h-4 w-4" />
          Cấu trúc Chương · Phân mục · Bài học · Hoạt động
        </p>
        <div className="flex items-center gap-2">
          <Button type="button" size="sm" variant="outline" onClick={expandAll}>
            Mở rộng tất cả
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={collapseAll}>
            Thu gọn
          </Button>
        </div>
      </div>

      {units.map((unit) => {
        const isCollapsed = Boolean(collapsedUnitIds[unit.id]);
        const completedInUnit = unit.lessons.filter(
          (l) => l.learningStatus === 'COMPLETED' || l.learningStatus === 'MASTERED',
        ).length;

        // Group lessons by section when sections exist, fallback to unsectioned list
        const sections =
          unit.sections && unit.sections.length > 0
            ? unit.sections
            : [
                {
                  id: `${unit.id}-default`,
                  unitId: unit.id,
                  title: 'Nội dung bài học',
                  description: '',
                  sortOrder: 1,
                  publicationStatus: unit.publicationStatus,
                  isPublished: unit.isPublished,
                  lessons: unit.lessons,
                  createdAt: unit.createdAt,
                  updatedAt: unit.updatedAt,
                },
              ];

        return (
          <Card key={unit.id}>
            <CardHeader className="border-b border-slate-100 p-0 dark:border-slate-800">
              <button
                type="button"
                onClick={() => toggleUnit(unit.id)}
                className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left hover:bg-slate-50/80 dark:hover:bg-slate-800/40 cursor-pointer"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2">
                    {isCollapsed ? (
                      <ChevronRight className="h-4 w-4 shrink-0 text-slate-500" />
                    ) : (
                      <ChevronDown className="h-4 w-4 shrink-0 text-slate-500" />
                    )}
                    <CardTitle className="text-base">{unit.title}</CardTitle>
                  </div>
                  {unit.description && (
                    <p className="pl-6 text-xs text-slate-600 dark:text-slate-400">
                      {unit.description}
                    </p>
                  )}
                </div>
                <span className="font-mono tabular-nums text-xs text-slate-500 dark:text-slate-400 shrink-0">
                  {completedInUnit}/{unit.lessons.length} bài · {formatMinutesLabel(unit.estimatedMinutes)}
                </span>
              </button>
            </CardHeader>

            {!isCollapsed && (
              <CardContent className="divide-y divide-slate-200 p-0 dark:divide-slate-800">
                {sections.map((section) => (
                  <div key={section.id} className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    <div className="bg-slate-50/70 px-5 py-2.5 dark:bg-slate-900/60">
                      <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                        {section.title}
                      </p>
                      {section.description && (
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {section.description}
                        </p>
                      )}
                    </div>

                    {section.lessons.length === 0 ? (
                      <div className="px-5 py-3 text-xs text-slate-500 dark:text-slate-400">
                        Chưa có bài học trong phân mục này.
                      </div>
                    ) : (
                      section.lessons.map((lesson) => {
                        const status: LearningStatus =
                          lesson.learningStatus ?? lesson.progressStatus ?? 'AVAILABLE';
                        const isLocked = Boolean(lesson.isLocked || status === 'LOCKED');

                        return (
                          <div
                            key={lesson.id}
                            className={`flex flex-col gap-3 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between ${
                              isLocked ? 'opacity-75' : ''
                            }`}
                          >
                            <div className="min-w-0 space-y-1">
                              <div className="flex items-center gap-2.5">
                                <LessonStatusIcon status={status} />
                                <h4 className="text-sm font-medium text-slate-900 dark:text-slate-100">
                                  {lesson.title}
                                </h4>
                              </div>
                              {lesson.summary && (
                                <p className="pl-6 text-xs text-slate-600 dark:text-slate-400">
                                  {lesson.summary}
                                </p>
                              )}
                              <p className="pl-6 font-mono tabular-nums text-xs text-slate-500 dark:text-slate-400">
                                {lesson.estimatedMinutes} phút · {LEARNING_STATUS_LABELS[status]}
                                {lesson.isOptional ? ' · Tự chọn' : ''}
                                {lesson.isReview ? ' · Ôn tập' : ''}
                                {lesson.activityOutline?.length
                                  ? ` · ${lesson.activityOutline.length} hoạt động`
                                  : ''}
                              </p>
                              {isLocked && lesson.unlockReason && (
                                <p className="pl-6 text-xs text-slate-500 dark:text-slate-400">
                                  {lesson.unlockReason}
                                </p>
                              )}
                            </div>

                            <div className="pl-6 sm:pl-0 shrink-0">
                              <Button
                                size="sm"
                                variant={isLocked ? 'outline' : status === 'COMPLETED' ? 'secondary' : 'default'}
                                onClick={() => onSelectLesson(lesson)}
                              >
                                {isLocked
                                  ? 'Xem điều kiện'
                                  : status === 'COMPLETED' || status === 'MASTERED'
                                    ? 'Xem & Ôn lại'
                                    : 'Mở chi tiết'}
                              </Button>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                ))}
              </CardContent>
            )}
          </Card>
        );
      })}
    </div>
  );
}
