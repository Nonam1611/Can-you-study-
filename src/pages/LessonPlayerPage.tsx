import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  CheckCircle2,
  Clock,
  Coins,
  Flame,
  Heart,
  Lock,
  RotateCcw,
  Send,
  Snowflake,
  Sparkles,
  Trophy,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { apiRequest, ApiClientError } from '../lib/api.ts';
import { syncLearningSnapshot } from '../lib/firebase.ts';
import {
  formatCountdownSeconds,
  GamificationIcon,
  resolveLessonThemeSurface,
} from '../lib/gamificationVisuals.ts';
import { LEARNING_STATUS_LABELS, resolveSubjectVisual } from '../lib/subjectAssets.ts';
import type {
  GradingResultDTO,
  HeartStateDTO,
  InteractiveLessonPlayerDTO,
  StudentAnswerPayload,
} from '../shared/types.ts';
import { FeedbackPanel } from '../components/player/FeedbackPanel.tsx';
import { QuestionRenderer } from '../components/player/QuestionRenderer.tsx';
import { ScienceContentRenderer } from '../components/science/ScienceContentRenderer.tsx';
import { Button } from '../components/ui/button.tsx';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card.tsx';

interface LessonPlayerPageProps {
  lessonId: string;
  navigate: (path: string) => void;
}

export function LessonPlayerPage({ lessonId, navigate }: LessonPlayerPageProps) {
  const { user, loading: authLoading } = useAuth();
  const [player, setPlayer] = useState<InteractiveLessonPlayerDTO | null>(null);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [localAnswers, setLocalAnswers] = useState<Record<string, StudentAnswerPayload | null>>({});
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [checking, setChecking] = useState(false);
  const [saveLabel, setSaveLabel] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const saveTimerRef = useRef<number | null>(null);
  const sessionStartMsRef = useRef<number>(Date.now());

  const hydratePlayer = useCallback((data: InteractiveLessonPlayerDTO) => {
    setPlayer(data);
    const ansMap: Record<string, StudentAnswerPayload | null> = {};
    for (const item of data.items) {
      ansMap[item.activityQuestionId] = item.savedAnswer;
    }
    setLocalAnswers(ansMap);
    const safeIdx = Math.min(
      Math.max(0, data.session.currentQuestionIndex || 0),
      Math.max(0, data.items.length - 1),
    );
    setCurrentIdx(safeIdx);
    sessionStartMsRef.current = new Date(data.session.startedAt).getTime() || Date.now();
  }, []);

  const startOrResume = useCallback(
    async (forceNew = false) => {
      if (!user) return;
      setLoading(true);
      setErrorMsg(null);
      try {
        const data = await apiRequest<InteractiveLessonPlayerDTO>(
          `/api/lessons/${lessonId}/sessions`,
          {
            method: 'POST',
            body: JSON.stringify({ forceNew }),
          },
        );
        hydratePlayer(data);
      } catch (err) {
        setErrorMsg(
          err instanceof ApiClientError
            ? err.message
            : 'Không thể khởi tạo phiên học tương tác.',
        );
      } finally {
        setLoading(false);
      }
    },
    [lessonId, user, hydratePlayer],
  );

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      setLoading(false);
      return;
    }
    void startOrResume(false);
  }, [authLoading, user, startOrResume]);

  useEffect(() => {
    return () => {
      if (saveTimerRef.current) {
        window.clearTimeout(saveTimerRef.current);
      }
    };
  }, []);

  const currentItem = useMemo(() => {
    if (!player || player.items.length === 0) return null;
    return player.items[currentIdx] ?? player.items[0];
  }, [player, currentIdx]);

  const persistAnswer = useCallback(
    async (activityQuestionId: string, nextAnswer: StudentAnswerPayload | null, idx: number) => {
      if (!player || player.session.state === 'COMPLETED') return;
      setSaveLabel('Đang lưu...');
      try {
        await apiRequest(`/api/sessions/${player.session.id}/answer`, {
          method: 'PATCH',
          body: JSON.stringify({
            activityQuestionId,
            answer: nextAnswer,
            currentQuestionIndex: idx,
          }),
        });
        setSaveLabel('Đã lưu tự động');
      } catch {
        setSaveLabel('Chưa đồng bộ');
      }
    },
    [player],
  );

  const handleAnswerChange = (next: StudentAnswerPayload) => {
    if (!currentItem || !player || player.session.state === 'COMPLETED') return;
    const aqId = currentItem.activityQuestionId;
    setLocalAnswers((prev) => ({ ...prev, [aqId]: next }));
    setErrorMsg(null);

    if (saveTimerRef.current) {
      window.clearTimeout(saveTimerRef.current);
    }
    saveTimerRef.current = window.setTimeout(() => {
      void persistAnswer(aqId, next, currentIdx);
    }, 450);
  };

  const handleCheckCurrent = async () => {
    if (!player || !currentItem) return;
    const ans = localAnswers[currentItem.activityQuestionId];
    if (!ans) {
      setErrorMsg('Vui lòng nhập hoặc chọn câu trả lời trước khi kiểm tra.');
      return;
    }

    setChecking(true);
    setErrorMsg(null);
    try {
      const res = await apiRequest<{
        gradingResult: GradingResultDTO;
        heartUpdate?: {
          heartDeducted: boolean;
          switchedToPracticeMode: boolean;
          hearts: HeartStateDTO;
        };
      }>(`/api/sessions/${player.session.id}/check`, {
        method: 'POST',
        body: JSON.stringify({
          activityQuestionId: currentItem.activityQuestionId,
          answer: ans,
        }),
      });
      setPlayer((prev) => {
        if (!prev) return prev;
        const nextGamification =
          prev.gamification && res.heartUpdate
            ? {
                ...prev.gamification,
                hearts: res.heartUpdate.hearts,
                practiceModeActive:
                  !prev.gamification.heartsExempt &&
                  (prev.gamification.practiceModeActive ||
                    res.heartUpdate.switchedToPracticeMode ||
                    res.heartUpdate.hearts.currentHearts <= 0),
              }
            : prev.gamification;
        return {
          ...prev,
          gamification: nextGamification,
          items: prev.items.map((it) =>
            it.activityQuestionId === currentItem.activityQuestionId
              ? { ...it, savedAnswer: ans, gradingResult: res.gradingResult }
              : it,
          ),
        };
      });
      setSaveLabel(
        res.heartUpdate?.switchedToPracticeMode
          ? 'Đã chuyển sang Luyện tập không giới hạn'
          : res.heartUpdate?.heartDeducted
            ? 'Đã chấm (-1 tim)'
            : 'Đã chấm câu hỏi',
      );
    } catch (err) {
      setErrorMsg(
        err instanceof ApiClientError ? err.message : 'Không thể kiểm tra câu trả lời.',
      );
    } finally {
      setChecking(false);
    }
  };

  const handleSubmitSession = async () => {
    if (!player) return;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      // Flush any unsaved local answer for current question first
      if (currentItem) {
        const curAns = localAnswers[currentItem.activityQuestionId] ?? null;
        await persistAnswer(currentItem.activityQuestionId, curAns, currentIdx);
      }

      const completionSeconds = Math.max(
        1,
        Math.round((Date.now() - sessionStartMsRef.current) / 1000),
      );
      const idempotencyKey = `submit-${player.session.id}-${player.session.attemptNumber}`;
      const completed = await apiRequest<InteractiveLessonPlayerDTO>(
        `/api/sessions/${player.session.id}/submit`,
        {
          method: 'POST',
          body: JSON.stringify({
            idempotencyKey,
            completionSeconds,
          }),
        },
      );

      hydratePlayer(completed);

      if (completed.result) {
        void syncLearningSnapshot(
          completed.course.id,
          {
            id: completed.session.id,
            userId: completed.session.userId,
            courseId: completed.course.id,
            learningPathId: null,
            lessonId: completed.lesson.id,
            status: completed.result.achievedLearningStatus,
            completionPercent:
              completed.result.achievedLearningStatus === 'COMPLETED' ||
              completed.result.achievedLearningStatus === 'MASTERED'
                ? 100
                : Math.round(completed.result.accuracyRate),
            startedAt: completed.session.startedAt,
            lastAccessedAt: new Date().toISOString(),
            completedAt: completed.session.completedAt,
            masteredAt:
              completed.result.achievedLearningStatus === 'MASTERED'
                ? completed.session.completedAt
                : null,
            createdAt: completed.session.createdAt,
            updatedAt: completed.session.updatedAt,
          },
          {
            id: completed.session.id,
            userId: completed.session.userId,
            lessonId: completed.lesson.id,
            status: 'COMPLETED',
            durationSeconds: completed.result.completionSeconds,
            startedAt: completed.session.startedAt,
            finishedAt: completed.session.completedAt,
            createdAt: completed.session.createdAt,
            updatedAt: completed.session.updatedAt,
          },
        ).catch(() => {});
      }
    } catch (err) {
      setErrorMsg(err instanceof ApiClientError ? err.message : 'Không thể nộp bài học.');
    } finally {
      setSubmitting(false);
    }
  };

  if (authLoading || loading) {
    return (
      <div className="mx-auto max-w-4xl space-y-5 px-4 py-10 sm:px-6">
        <div className="h-16 animate-pulse rounded-xl bg-slate-200 dark:bg-slate-800" />
        <div className="h-96 animate-pulse rounded-2xl bg-slate-200 dark:bg-slate-800" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-xl space-y-4 px-4 py-16 text-center">
        <Lock className="mx-auto h-10 w-10 text-slate-400" />
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
          Đăng nhập để bắt đầu bài học tương tác
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Phiên làm bài, đáp án đã lưu và điểm số đánh giá được đồng bộ bảo mật theo tài khoản của bạn.
        </p>
        <div className="flex justify-center gap-3">
          <Button onClick={() => navigate('/login')}>Đăng nhập</Button>
          <Button variant="outline" onClick={() => navigate('/subjects')}>
            Danh mục môn học
          </Button>
        </div>
      </div>
    );
  }

  if (!player) {
    return (
      <div className="mx-auto max-w-xl space-y-4 px-4 py-16 text-center">
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
          Không thể mở bài học
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          {errorMsg ?? 'Bài học đang bị khóa hoặc chưa có hoạt động câu hỏi tương tác.'}
        </p>
        <Button variant="outline" onClick={() => navigate('/subjects')}>
          Quay lại môn học
        </Button>
      </div>
    );
  }

  const visual = resolveSubjectVisual(player.subject);
  const isCompleted = player.session.state === 'COMPLETED' && player.result !== null;
  const totalCount = player.items.length;
  const answeredCount = player.items.filter(
    (it) => Boolean(localAnswers[it.activityQuestionId]),
  ).length;
  const progressPct = totalCount > 0 ? Math.round(((currentIdx + 1) / totalCount) * 100) : 0;
  const isImmediate = player.session.feedbackMode === 'IMMEDIATE';
  const gami = player.gamification;
  const themeSurface = resolveLessonThemeSurface(gami?.equippedLessonTheme);
  const lastOutcome = gami?.lastOutcome ?? null;

  return (
    <div
      className={`mx-auto max-w-4xl space-y-6 rounded-2xl px-4 py-8 transition-colors sm:px-6 ${themeSurface}`}
    >
      {/* Top Bar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => navigate(`/courses/${player.course.slug}`)}
            className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
            Quay lại {player.course.title}
          </button>

          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
            {gami && (
              <span className="inline-flex items-center gap-1.5 font-mono font-semibold tabular-nums text-rose-600 dark:text-rose-400">
                <Heart
                  className={`h-3.5 w-3.5 ${
                    gami.hearts.currentHearts > 0 ? 'fill-rose-500 text-rose-500' : 'text-slate-400'
                  }`}
                />
                {gami.heartsExempt
                  ? 'Miễn trừ tim'
                  : `${gami.hearts.currentHearts}/${gami.hearts.maxHearts} tim`}
                {!gami.heartsExempt &&
                  gami.hearts.currentHearts < gami.hearts.maxHearts &&
                  gami.hearts.secondsUntilNextHeart && (
                    <span className="text-[11px] font-normal text-slate-500 dark:text-slate-400">
                      (+1 sau {formatCountdownSeconds(gami.hearts.secondsUntilNextHeart)})
                    </span>
                  )}
              </span>
            )}
            <span aria-hidden="true">·</span>
            <span>
              {isImmediate ? 'Luyện tập · Phản hồi tức thì' : 'Kiểm tra · Chấm sau khi nộp'}
            </span>
            {saveLabel && (
              <>
                <span aria-hidden="true">·</span>
                <span>{saveLabel}</span>
              </>
            )}
          </div>
        </div>

        <div className="space-y-1">
          <p className="text-xs font-semibold" style={{ color: visual.accentHex }}>
            {player.subject.name} · Lần làm #{player.session.attemptNumber}
            {gami?.equippedLessonTheme ? ` · Chủ đề: ${gami.equippedLessonTheme.title}` : ''}
          </p>
          <h1 className="font-display text-xl font-bold text-slate-900 sm:text-2xl dark:text-white">
            {player.lesson.title}
          </h1>
        </div>

        {!isCompleted && (
          <div className="space-y-1.5 pt-1">
            <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
              <span>
                Đã trả lời{' '}
                <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                  {answeredCount}/{totalCount}
                </span>{' '}
                câu
              </span>
              <span className="font-mono tabular-nums">{progressPct}%</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
              <div
                className="h-full transition-all"
                style={{ width: `${progressPct}%`, backgroundColor: visual.accentHex }}
              />
            </div>
          </div>
        )}
      </div>

      {/* Zero-Heart Accessibility Notice: Never locks out learner */}
      {!isCompleted && gami?.practiceModeActive && (
        <div
          role="status"
          className="flex flex-col gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-950 sm:flex-row sm:items-center sm:justify-between dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200"
        >
          <span>
            Bạn đang học ở <strong>Chế độ Luyện tập không giới hạn</strong> (hết tim vẫn hoàn thành bài bình thường, nhận{' '}
            <span className="font-mono font-semibold tabular-nums">
              x{gami.practiceXpMultiplier}
            </span>{' '}
            XP).
          </span>
          <button
            type="button"
            onClick={() => navigate('/gamification')}
            className="shrink-0 font-semibold underline hover:no-underline cursor-pointer"
          >
            Mở Cửa hàng hồi tim
          </button>
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-200"
        >
          {errorMsg}
        </div>
      )}

      {/* Completion Summary View */}
      {isCompleted && player.result ? (
        <div className="space-y-6">
          <Card>
            <CardHeader className="p-6 pb-4">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="space-y-1">
                  <p className="text-xs font-semibold uppercase tracking-wide text-sky-700 dark:text-cyan-400">
                    Kết quả phiên học
                  </p>
                  <CardTitle className="text-2xl">
                    {player.result.achievedLearningStatus === 'MASTERED'
                      ? 'Xuất sắc! Bạn đã thành thạo bài học'
                      : player.result.achievedLearningStatus === 'COMPLETED'
                        ? 'Hoàn thành bài học thành công'
                        : 'Cần ôn tập thêm để đạt chuẩn'}
                  </CardTitle>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 px-5 py-3 text-right dark:border-slate-800 dark:bg-slate-950">
                  <p className="text-xs text-slate-500 dark:text-slate-400">Độ chính xác</p>
                  <p className="font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                    {player.result.accuracyRate}%
                  </p>
                </div>
              </div>
            </CardHeader>

            <CardContent className="space-y-5 p-6 pt-0">
              <div className="grid gap-3 sm:grid-cols-4">
                <div className="rounded-xl border border-slate-200 p-3.5 dark:border-slate-800">
                  <p className="text-xs text-slate-500 dark:text-slate-400">Tổng điểm</p>
                  <p className="mt-1 font-mono text-lg font-bold tabular-nums text-slate-900 dark:text-white">
                    {player.result.totalScore}/{player.result.maxScore}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 p-3.5 dark:border-slate-800">
                  <p className="text-xs text-slate-500 dark:text-slate-400">Trả lời đúng</p>
                  <p className="mt-1 font-mono text-lg font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                    {player.result.correctCount} câu
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 p-3.5 dark:border-slate-800">
                  <p className="text-xs text-slate-500 dark:text-slate-400">Thời gian làm bài</p>
                  <p className="mt-1 inline-flex items-center gap-1.5 font-mono text-lg font-bold tabular-nums text-slate-900 dark:text-white">
                    <Clock className="h-4 w-4 text-slate-400" />
                    {player.result.completionSeconds}s
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 p-3.5 dark:border-slate-800">
                  <p className="text-xs text-slate-500 dark:text-slate-400">Trạng thái lộ trình</p>
                  <p className="mt-1 inline-flex items-center gap-1.5 text-sm font-bold text-sky-700 dark:text-cyan-300">
                    {player.result.achievedLearningStatus === 'MASTERED' ? (
                      <Award className="h-4 w-4" />
                    ) : (
                      <CheckCircle2 className="h-4 w-4" />
                    )}
                    {LEARNING_STATUS_LABELS[player.result.achievedLearningStatus]}
                  </p>
                </div>
              </div>

              {/* P4 Gamification Session Outcome Breakdown */}
              {lastOutcome && (
                <div className="space-y-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/60">
                  {lastOutcome.leveledUp && (
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200">
                      <div className="flex items-center gap-2.5 font-semibold">
                        <Trophy className="h-5 w-5 text-amber-500" />
                        <span>
                          Chúc mừng thăng Cấp {lastOutcome.newLevel}: {lastOutcome.newLevelTitle}!
                        </span>
                      </div>
                      {lastOutcome.levelUpBonusCoins > 0 && (
                        <span className="font-mono font-bold tabular-nums">
                          +{lastOutcome.levelUpBonusCoins} Xu thưởng
                        </span>
                      )}
                    </div>
                  )}

                  <div className="grid gap-4 sm:grid-cols-3">
                    {/* XP Breakdown */}
                    <div className="space-y-2 rounded-lg border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
                      <div className="flex items-center justify-between text-xs font-semibold text-sky-700 dark:text-cyan-300">
                        <span className="inline-flex items-center gap-1.5">
                          <Sparkles className="h-4 w-4" />
                          Kinh nghiệm nhận được
                        </span>
                        <span className="font-mono text-sm font-bold tabular-nums">
                          +{lastOutcome.xpEarned} XP
                        </span>
                      </div>
                      {lastOutcome.xpBreakdown.length > 0 ? (
                        <ul className="space-y-1 text-xs text-slate-600 dark:text-slate-400">
                          {lastOutcome.xpBreakdown.map((item, idx) => (
                            <li key={idx} className="flex items-center justify-between gap-2">
                              <span className="truncate">{item.label}</span>
                              <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-200">
                                +{item.amount}
                              </span>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Phiên đã được ghi nhận trước đó.
                        </p>
                      )}
                    </div>

                    {/* Coins Breakdown */}
                    <div className="space-y-2 rounded-lg border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
                      <div className="flex items-center justify-between text-xs font-semibold text-amber-700 dark:text-amber-300">
                        <span className="inline-flex items-center gap-1.5">
                          <Coins className="h-4 w-4" />
                          Xu Tri thức
                        </span>
                        <span className="font-mono text-sm font-bold tabular-nums">
                          +{lastOutcome.coinsEarned} Xu
                        </span>
                      </div>
                      {lastOutcome.coinBreakdown.length > 0 ? (
                        <ul className="space-y-1 text-xs text-slate-600 dark:text-slate-400">
                          {lastOutcome.coinBreakdown.map((item, idx) => (
                            <li key={idx} className="flex items-center justify-between gap-2">
                              <span className="truncate">{item.label}</span>
                              <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-200">
                                +{item.amount}
                              </span>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Đạt ≥60% để nhận Xu hoàn thành bài học.
                        </p>
                      )}
                    </div>

                    {/* Streak Update */}
                    <div className="space-y-2 rounded-lg border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
                      <div className="flex items-center justify-between text-xs font-semibold text-amber-600 dark:text-amber-400">
                        <span className="inline-flex items-center gap-1.5">
                          <Flame className="h-4 w-4" />
                          Chuỗi Học tập
                        </span>
                        <span className="font-mono text-sm font-bold tabular-nums">
                          {lastOutcome.currentStreak} ngày
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-400">
                        {lastOutcome.streakFreezeUsed ? (
                          <span className="inline-flex items-center gap-1 text-sky-700 dark:text-cyan-300">
                            <Snowflake className="h-3.5 w-3.5" />
                            Đã tự động dùng 1 Đóng băng để giữ chuỗi!
                          </span>
                        ) : lastOutcome.streakIncremented ? (
                          'Đã nâng chuỗi học tập liên tiếp hôm nay!'
                        ) : (
                          'Chuỗi học tập hôm nay đã được duy trì.'
                        )}
                      </p>
                    </div>
                  </div>

                  {lastOutcome.unlockedAchievements.length > 0 && (
                    <div className="space-y-2 border-t border-slate-200 pt-3 dark:border-slate-800">
                      <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                        Thành tích mới mở khóa ({lastOutcome.unlockedAchievements.length})
                      </p>
                      <div className="grid gap-2.5 sm:grid-cols-2">
                        {lastOutcome.unlockedAchievements.map((ach) => (
                          <div
                            key={ach.id}
                            className="flex items-center gap-3 rounded-lg border border-emerald-200 bg-white px-3.5 py-2.5 dark:border-emerald-900/60 dark:bg-slate-900"
                          >
                            <GamificationIcon
                              iconKey={ach.iconKey}
                              className="h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400"
                            />
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-xs font-bold text-slate-900 dark:text-white">
                                {ach.title}
                              </p>
                              <p className="font-mono text-[11px] tabular-nums text-sky-700 dark:text-cyan-300">
                                +{ach.rewardXp} XP · +{ach.rewardCoins} Xu
                              </p>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {player.result.hasPendingManualReview && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
                  Bài làm có câu trả lời tự luận ngắn đang chờ giáo viên chấm điểm theo rubric. Điểm tổng kết sẽ tự động cập nhật sau khi chấm.
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4 dark:border-slate-800">
                <Button variant="outline" onClick={() => void startOrResume(true)}>
                  <RotateCcw className="h-4 w-4" />
                  Làm lại bài học
                </Button>
                <div className="flex flex-wrap gap-2">
                  <Button variant="outline" onClick={() => navigate('/gamification')}>
                    <Trophy className="h-4 w-4" />
                    Xem Thành tích &amp; Cửa hàng
                  </Button>
                  <Button onClick={() => navigate(`/courses/${player.course.slug}`)}>
                    Tiếp tục lộ trình khóa học
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Itemized Scientific Review */}
          <div className="space-y-4">
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Chi tiết từng câu hỏi &amp; lời giải khoa học
            </h2>
            {player.items.map((item, idx) => (
              <div
                key={item.activityQuestionId}
                className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    Câu {idx + 1}: {item.question.topic}
                  </span>
                </div>
                <ScienceContentRenderer blocks={item.question.content.promptBlocks} />
                {item.gradingResult && (
                  <FeedbackPanel result={item.gradingResult} defaultExpanded={false} />
                )}
              </div>
            ))}
          </div>
        </div>
      ) : (
        /* Active Interactive Question Workspace */
        currentItem && (
          <div className="space-y-5">
            {/* Stepper Chips */}
            <div className="flex flex-wrap items-center gap-2">
              {player.items.map((it, idx) => {
                const isActive = idx === currentIdx;
                const hasAns = Boolean(localAnswers[it.activityQuestionId]);
                const gr = it.gradingResult;
                let pillClass =
                  'border-slate-200 bg-white text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400';
                if (isActive) {
                  pillClass =
                    'border-sky-600 bg-sky-600 text-white dark:border-cyan-400 dark:bg-cyan-400 dark:text-slate-950';
                } else if (gr && isImmediate) {
                  pillClass = gr.isCorrect
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300'
                    : 'border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300';
                } else if (hasAns) {
                  pillClass =
                    'border-sky-200 bg-sky-50 text-sky-900 dark:border-cyan-900 dark:bg-cyan-950/40 dark:text-cyan-200';
                }

                return (
                  <button
                    key={it.activityQuestionId}
                    type="button"
                    onClick={() => setCurrentIdx(idx)}
                    className={`inline-flex h-10 min-w-10 items-center justify-center rounded-lg border px-2.5 font-mono text-xs font-bold tabular-nums transition-colors cursor-pointer ${pillClass}`}
                  >
                    {idx + 1}
                  </button>
                );
              })}
            </div>

            {/* Activity Instructions Banner */}
            {player.activities.find((a) => a.id === currentItem.activityId)?.instructions?.length ? (
              <div className="rounded-xl border border-slate-200 bg-slate-100/70 px-4 py-3 text-xs text-slate-700 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-300">
                <ScienceContentRenderer
                  blocks={
                    player.activities.find((a) => a.id === currentItem.activityId)?.instructions ??
                    []
                  }
                />
              </div>
            ) : null}

            {/* Question Renderer */}
            <QuestionRenderer
              question={currentItem.question}
              value={localAnswers[currentItem.activityQuestionId] ?? null}
              onChange={handleAnswerChange}
              disabled={submitting}
              questionNumber={currentIdx + 1}
              totalQuestions={totalCount}
            />

            {/* Immediate Feedback Panel */}
            {isImmediate && currentItem.gradingResult && (
              <FeedbackPanel result={currentItem.gradingResult} defaultExpanded={true} />
            )}

            {/* Navigation & Action Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-4 dark:border-slate-800 dark:bg-slate-900">
              <Button
                variant="outline"
                disabled={currentIdx === 0 || submitting}
                onClick={() => setCurrentIdx((prev) => Math.max(0, prev - 1))}
              >
                <ArrowLeft className="h-4 w-4" />
                Câu trước
              </Button>

              <div className="flex flex-wrap items-center gap-2.5">
                {isImmediate && (
                  <Button
                    variant="secondary"
                    disabled={checking || submitting}
                    onClick={() => void handleCheckCurrent()}
                  >
                    {checking ? 'Đang chấm...' : 'Kiểm tra đáp án'}
                  </Button>
                )}

                {currentIdx < totalCount - 1 ? (
                  <Button
                    disabled={submitting}
                    onClick={() => {
                      const aqId = currentItem.activityQuestionId;
                      void persistAnswer(aqId, localAnswers[aqId] ?? null, currentIdx + 1);
                      setCurrentIdx((prev) => Math.min(totalCount - 1, prev + 1));
                    }}
                  >
                    Câu tiếp theo
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                ) : (
                  <Button
                    disabled={submitting}
                    onClick={() => void handleSubmitSession()}
                  >
                    <Send className="h-4 w-4" />
                    {submitting ? 'Đang nộp bài...' : 'Nộp bài & Hoàn tất'}
                  </Button>
                )}

                {currentIdx < totalCount - 1 && answeredCount === totalCount && (
                  <Button
                    variant="outline"
                    disabled={submitting}
                    onClick={() => void handleSubmitSession()}
                  >
                    <Send className="h-4 w-4" />
                    Nộp toàn bài
                  </Button>
                )}
              </div>
            </div>
          </div>
        )
      )}
    </div>
  );
}
