import React, { useEffect } from 'react';
import {
  Award,
  BookOpen,
  CheckCircle2,
  Clock,
  Compass,
  Flag,
  Lock,
  PlayCircle,
  RotateCcw,
  Target,
  X,
} from 'lucide-react';
import { Button } from './ui/button.tsx';
import { LEARNING_STATUS_LABELS, NODE_TYPE_LABELS } from '../lib/subjectAssets.ts';
import type {
  ActivityOutlineItem,
  LearningPathNodeDTO,
  LearningStatus,
  LessonDTO,
} from '../shared/types.ts';

interface LessonDetailDrawerProps {
  open: boolean;
  onClose: () => void;
  lesson: LessonDTO | null;
  node: LearningPathNodeDTO | null;
  isAuthenticated: boolean;
  isBusy: boolean;
  onNavigateLogin: () => void;
  onRecordAttempt: (lessonId: string, status: 'STARTED' | 'COMPLETED', estimatedMinutes: number) => void;
  onStartInteractiveLesson?: (lessonId: string) => void;
}

const ACTIVITY_TYPE_LABELS: Record<ActivityOutlineItem['activityType'], string> = {
  WARMUP: 'Khởi động',
  CONCEPT: 'Khám phá khái niệm',
  PRACTICE: 'Thực hành tương tác',
  SUMMARY: 'Tổng kết',
};

export function LessonDetailDrawer({
  open,
  onClose,
  lesson,
  node,
  isAuthenticated,
  isBusy,
  onNavigateLogin,
  onRecordAttempt,
  onStartInteractiveLesson,
}: LessonDetailDrawerProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open || (!lesson && !node)) return null;

  const title = lesson?.title ?? node?.title ?? '';
  const summary = lesson?.summary ?? node?.description ?? '';
  const estimatedMinutes = lesson?.estimatedMinutes ?? node?.estimatedMinutes ?? 10;
  const objectives = lesson?.learningObjectives?.length
    ? lesson.learningObjectives
    : node?.learningObjectives ?? [];
  const activities = lesson?.activityOutline?.length
    ? lesson.activityOutline
    : node?.activityOutline ?? [];

  const status: LearningStatus =
    node?.learningStatus ??
    lesson?.learningStatus ??
    lesson?.progressStatus ??
    'AVAILABLE';

  const isLocked = Boolean(node?.isLocked ?? lesson?.isLocked ?? status === 'LOCKED');
  const unlockReason = node?.unlockReason ?? lesson?.unlockReason ?? null;
  const missingPrereqs =
    node?.missingPrerequisites ??
    lesson?.missingPrerequisites?.map((m) => ({
      nodeId: m.lessonId,
      lessonId: m.lessonId,
      title: m.title,
      requiredStatus: m.requiredStatus,
    })) ??
    [];

  const targetLessonId = lesson?.id ?? node?.lessonId ?? null;
  const interactiveQuestionCount = lesson?.interactiveQuestionCount ?? 0;
  const interactiveActivityCount = lesson?.interactiveActivityCount ?? 0;
  const hasInteractive = Boolean(
    targetLessonId && interactiveQuestionCount > 0 && onStartInteractiveLesson,
  );
  const isCheckpointOnly =
    !targetLessonId &&
    (node?.nodeType === 'CHECKPOINT' || node?.nodeType === 'CHAPTER_ASSESSMENT');

  const renderStatusIcon = () => {
    switch (status) {
      case 'MASTERED':
        return <Award className="h-4 w-4 text-cyan-600 dark:text-cyan-400" />;
      case 'COMPLETED':
        return <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />;
      case 'IN_PROGRESS':
        return <PlayCircle className="h-4 w-4 text-amber-600 dark:text-amber-400" />;
      case 'REVIEW_REQUIRED':
        return <RotateCcw className="h-4 w-4 text-rose-600 dark:text-rose-400" />;
      case 'LOCKED':
        return <Lock className="h-4 w-4 text-slate-500 dark:text-slate-400" />;
      default:
        return <Compass className="h-4 w-4 text-sky-600 dark:text-cyan-400" />;
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/45 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex h-full w-full max-w-lg flex-col border-l border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-950">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-5 dark:border-slate-800">
          <div className="space-y-1">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {node ? NODE_TYPE_LABELS[node.nodeType] : 'Bài học'}
              {lesson?.isOptional ? ' · Tự chọn' : ''}
              {lesson?.isReview ? ' · Ôn tập' : ''}
              <span aria-hidden="true"> · </span>
              <span className="font-mono tabular-nums">{estimatedMinutes} phút</span>
            </p>
            <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
              {title}
            </h2>
          </div>
          <button
            type="button"
            aria-label="Đóng ngăn chi tiết"
            onClick={onClose}
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-6 overflow-y-auto px-6 py-5">
          {/* Status Indicator */}
          <div className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-900">
            <div className="mt-0.5 shrink-0">{renderStatusIcon()}</div>
            <div className="space-y-1 text-xs">
              <p className="font-semibold text-slate-900 dark:text-slate-100">
                Trạng thái hiện tại: {LEARNING_STATUS_LABELS[status]}
              </p>
              {isLocked && (
                <p className="text-slate-600 dark:text-slate-400">
                  {unlockReason || 'Bài học này đang được bảo vệ bởi điều kiện tiên quyết ở máy chủ.'}
                </p>
              )}
              {node &&
                (node.nodeType === 'CHECKPOINT' || node.nodeType === 'CHAPTER_ASSESSMENT') &&
                !isLocked && (
                  <p className="text-slate-600 dark:text-slate-400">
                    {hasInteractive
                      ? `Mốc kiểm tra đã mở khóa (${interactiveQuestionCount} câu hỏi). Chế độ chấm điểm sau khi nộp bài đang sẵn sàng.`
                      : 'Mốc kiểm tra đã mở khóa thành công.'}
                  </p>
                )}
              {hasInteractive &&
                node?.nodeType !== 'CHECKPOINT' &&
                node?.nodeType !== 'CHAPTER_ASSESSMENT' &&
                !isLocked && (
                  <p className="text-slate-600 dark:text-slate-400">
                    Bài học tương tác gồm{' '}
                    <span className="font-mono tabular-nums font-medium">
                      {interactiveActivityCount}
                    </span>{' '}
                    hoạt động và{' '}
                    <span className="font-mono tabular-nums font-medium">
                      {interactiveQuestionCount}
                    </span>{' '}
                    câu hỏi khoa học. Hoàn thành đạt 60%+ · Thành thạo đạt 90%+.
                  </p>
                )}
            </div>
          </div>

          {summary && (
            <div className="space-y-1.5">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Tổng quan nội dung
              </h3>
              <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                {summary}
              </p>
            </div>
          )}

          {/* Missing Prerequisites */}
          {missingPrereqs.length > 0 && (
            <div className="space-y-2">
              <h3 className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
                <Lock className="h-3.5 w-3.5 text-slate-500" />
                Điều kiện cần hoàn thành trước
              </h3>
              <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                {missingPrereqs.map((req) => (
                  <li
                    key={`${req.nodeId}-${req.lessonId ?? ''}`}
                    className="flex items-center justify-between gap-3 px-4 py-2.5 text-xs"
                  >
                    <span className="font-medium text-slate-800 dark:text-slate-200">
                      {req.title}
                    </span>
                    <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
                      Yêu cầu: {req.requiredStatus === 'MASTERED' ? 'Thành thạo' : 'Hoàn thành'}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Learning Objectives */}
          {objectives.length > 0 && (
            <div className="space-y-2">
              <h3 className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
                <Target className="h-3.5 w-3.5 text-sky-600 dark:text-cyan-400" />
                Mục tiêu học tập
              </h3>
              <ul className="space-y-2 text-sm text-slate-700 dark:text-slate-300">
                {objectives.map((obj, idx) => (
                  <li key={idx} className="flex items-start gap-2.5">
                    <span className="font-mono tabular-nums mt-0.5 text-xs font-semibold text-slate-400">
                      0{idx + 1}.
                    </span>
                    <span>{obj}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Activity Level Outline */}
          {activities.length > 0 && (
            <div className="space-y-2.5">
              <h3 className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
                <BookOpen className="h-3.5 w-3.5 text-sky-600 dark:text-cyan-400" />
                Khung hoạt động bài học (Activity Outline)
              </h3>
              <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                {activities.map((act) => (
                  <div key={act.id} className="space-y-1 px-4 py-3">
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                        {act.title}
                      </span>
                      <span className="font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
                        {act.estimatedMinutes}p
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {ACTIVITY_TYPE_LABELS[act.activityType]}
                      {act.description ? ` · ${act.description}` : ''}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="border-t border-slate-200 bg-slate-50/70 px-6 py-4 dark:border-slate-800 dark:bg-slate-900/60">
          {isCheckpointOnly ? (
            <div className="flex items-center justify-between gap-3">
              <span className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400">
                <Flag className="h-4 w-4" />
                Mốc tự động mở khi hoàn tất các bài trước đó
              </span>
              <Button variant="outline" onClick={onClose}>
                Đóng
              </Button>
            </div>
          ) : !isAuthenticated ? (
            <Button className="w-full" onClick={onNavigateLogin}>
              Đăng nhập để bắt đầu học và lưu tiến độ
            </Button>
          ) : isLocked ? (
            <div className="flex items-center justify-between gap-3">
              <span className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                <Lock className="h-4 w-4" />
                Bài học chưa mở khóa
              </span>
              <Button variant="outline" onClick={onClose}>
                Quay lại lộ trình
              </Button>
            </div>
          ) : hasInteractive && targetLessonId && onStartInteractiveLesson ? (
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <Button
                className="flex-1"
                disabled={isBusy}
                onClick={() => onStartInteractiveLesson(targetLessonId)}
              >
                <PlayCircle className="h-4 w-4" />
                {status === 'COMPLETED' || status === 'MASTERED'
                  ? 'Làm lại bài học tương tác'
                  : status === 'IN_PROGRESS'
                    ? 'Tiếp tục bài học tương tác'
                    : status === 'REVIEW_REQUIRED'
                      ? 'Ôn tập lại bài học tương tác'
                      : 'Bắt đầu bài học tương tác'}
              </Button>
            </div>
          ) : targetLessonId ? (
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              {status !== 'COMPLETED' && status !== 'MASTERED' && (
                <Button
                  variant="outline"
                  disabled={isBusy}
                  onClick={() => onRecordAttempt(targetLessonId, 'STARTED', estimatedMinutes)}
                >
                  <Clock className="h-4 w-4" />
                  Đánh dấu đang học
                </Button>
              )}
              <Button
                className="flex-1"
                disabled={isBusy}
                onClick={() => onRecordAttempt(targetLessonId, 'COMPLETED', estimatedMinutes)}
              >
                {isBusy
                  ? 'Đang lưu tiến độ...'
                  : status === 'COMPLETED' || status === 'MASTERED'
                    ? 'Ôn lại bài học'
                    : 'Hoàn thành bài học'}
              </Button>
            </div>
          ) : (
            <Button variant="outline" className="w-full" onClick={onClose}>
              Đóng
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
