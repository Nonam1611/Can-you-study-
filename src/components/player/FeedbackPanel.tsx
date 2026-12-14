import React, { useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Info,
  XCircle,
} from 'lucide-react';
import type { GradingResultDTO } from '../../shared/types.ts';
import { ScienceContentRenderer } from '../science/ScienceContentRenderer.tsx';

interface FeedbackPanelProps {
  result: GradingResultDTO;
  defaultExpanded?: boolean;
}

export function FeedbackPanel({ result, defaultExpanded = true }: FeedbackPanelProps) {
  const [expanded, setExpanded] = useState(defaultExpanded);

  const isPending = result.manualReviewStatus === 'PENDING';
  const isCorrect = result.isCorrect;
  const isPartial = !isCorrect && result.partialRatio > 0;

  const toneClasses = isPending
    ? 'border-slate-300 bg-slate-50 text-slate-900 dark:border-slate-700 dark:bg-slate-900/70 dark:text-slate-100'
    : isCorrect
      ? 'border-emerald-300 bg-emerald-50/90 text-emerald-950 dark:border-emerald-800/80 dark:bg-emerald-950/40 dark:text-emerald-100'
      : isPartial
        ? 'border-amber-300 bg-amber-50/90 text-amber-950 dark:border-amber-800/80 dark:bg-amber-950/40 dark:text-amber-100'
        : 'border-rose-300 bg-rose-50/90 text-rose-950 dark:border-rose-800/80 dark:bg-rose-950/40 dark:text-rose-100';

  const Icon = isPending
    ? Clock
    : isCorrect
      ? CheckCircle2
      : isPartial
        ? Info
        : XCircle;

  return (
    <section
      aria-live="polite"
      className={`rounded-2xl border p-5 transition-colors ${toneClasses}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <Icon className="mt-0.5 h-5 w-5 shrink-0" />
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-sm font-bold">
              <span>{result.feedback.verdictLabel}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums text-xs font-semibold">
                {result.awardedScore}/{result.maxScore} điểm
              </span>
            </div>
            <p className="text-sm leading-relaxed opacity-90">
              {isPending
                ? result.diagnosticMessage
                : isCorrect
                  ? result.feedback.correctFeedback
                  : result.feedback.incorrectFeedback}
            </p>
          </div>
        </div>

        {(result.feedback.detailedSteps.length > 0 ||
          result.feedback.scientificReference ||
          result.feedback.teacherComment) && (
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-current/20 bg-white/60 px-3 py-1.5 text-xs font-semibold hover:bg-white/90 dark:bg-slate-950/40 dark:hover:bg-slate-950/70 cursor-pointer"
          >
            <BookOpen className="h-3.5 w-3.5" />
            <span>{expanded ? 'Thu gọn giải thích' : 'Xem lời giải chi tiết'}</span>
            {expanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </button>
        )}
      </div>

      {expanded && (
        <div className="mt-4 space-y-3 border-t border-current/15 pt-4 text-sm">
          {result.feedback.teacherComment && (
            <div className="rounded-xl border border-current/20 bg-white/75 p-3 text-xs dark:bg-slate-950/50">
              <p className="font-semibold">Nhận xét từ giáo viên:</p>
              <p className="mt-1">{result.feedback.teacherComment}</p>
            </div>
          )}

          {result.feedback.detailedSteps.length > 0 && (
            <div className="space-y-2 rounded-xl bg-white/80 p-4 text-slate-900 dark:bg-slate-950/70 dark:text-slate-100">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Các bước phân tích khoa học
              </p>
              <ScienceContentRenderer blocks={result.feedback.detailedSteps} />
            </div>
          )}

          {(result.feedback.scientificReference ||
            result.feedback.relatedConcepts.length > 0 ||
            result.feedback.reviewRecommendation) && (
            <div className="space-y-1 text-xs opacity-90">
              {result.feedback.scientificReference && (
                <p>
                  <span className="font-semibold">Nguồn tham khảo:</span>{' '}
                  {result.feedback.scientificReference}
                </p>
              )}
              {result.feedback.relatedConcepts.length > 0 && (
                <p>
                  <span className="font-semibold">Khái niệm liên quan:</span>{' '}
                  {result.feedback.relatedConcepts.join(' · ')}
                </p>
              )}
              {result.feedback.reviewRecommendation && (
                <p>
                  <span className="font-semibold">Gợi ý ôn tập:</span>{' '}
                  {result.feedback.reviewRecommendation}
                </p>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
