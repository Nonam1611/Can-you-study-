import type { GamificationPolicyDTO, HeartStateDTO } from '../../../shared/types.ts';
import type { GamificationRepository } from '../../repositories/gamificationRepository.ts';

export class HeartService {
  private readonly repo: GamificationRepository;

  constructor(repo: GamificationRepository) {
    this.repo = repo;
  }

  isLessonHeartExempt(input: {
    policy: GamificationPolicyDTO;
    courseId: string;
    lessonId: string;
    isReview?: boolean;
  }): boolean {
    if (!input.policy.heartsEnabled) return true;
    if (input.isReview) return true;
    if (input.policy.exemptCourseIds.includes(input.courseId)) return true;
    if (input.policy.exemptLessonIds.includes(input.lessonId)) return true;
    return false;
  }

  /**
   * Computes elapsed heart regeneration deterministically from last_regenerated_at.
   * Safe across restarts without fragile background timers.
   */
  reconcileAndGetHeartState(userId: string, nowMs: number = Date.now()): HeartStateDTO {
    const policy = this.repo.getPolicy();
    const bal = this.repo.getHeartBalanceRow(userId);
    const maxHearts = policy.maxHearts;
    const regenIntervalMs = Math.max(1, policy.heartRegenMinutes) * 60 * 1000;

    let currentHearts = Math.min(bal.current_hearts, maxHearts);
    let lastRegenMs = new Date(bal.last_regenerated_at).getTime();
    if (!Number.isFinite(lastRegenMs)) lastRegenMs = nowMs;

    if (currentHearts < maxHearts && nowMs > lastRegenMs) {
      const elapsedMs = nowMs - lastRegenMs;
      const gained = Math.floor(elapsedMs / regenIntervalMs);
      if (gained > 0) {
        const appliedGain = Math.min(maxHearts - currentHearts, gained);
        currentHearts += appliedGain;
        const nextAnchorMs =
          currentHearts >= maxHearts ? nowMs : lastRegenMs + appliedGain * regenIntervalMs;
        const nextAnchorIso = new Date(nextAnchorMs).toISOString();

        this.repo.updateHeartBalance({
          userId,
          currentHearts,
          maxHearts,
          lastRegeneratedAt: nextAnchorIso,
        });
        this.repo.insertHeartTransaction({
          userId,
          txType: 'REGEN',
          delta: appliedGain,
          heartsAfter: currentHearts,
          reason: `Hồi phục tự động (+${appliedGain} tim theo thời gian)`,
        });
        lastRegenMs = nextAnchorMs;
      }
    } else if (currentHearts >= maxHearts && bal.max_hearts !== maxHearts) {
      this.repo.updateHeartBalance({
        userId,
        currentHearts,
        maxHearts,
        lastRegeneratedAt: new Date(nowMs).toISOString(),
      });
      lastRegenMs = nowMs;
    }

    const nextRegenMs = currentHearts < maxHearts ? lastRegenMs + regenIntervalMs : null;
    const secondsUntilNextHeart =
      nextRegenMs !== null ? Math.max(1, Math.ceil((nextRegenMs - nowMs) / 1000)) : null;

    return {
      currentHearts,
      maxHearts,
      heartsEnabled: policy.heartsEnabled,
      isPracticeMode: policy.heartsEnabled && currentHearts <= 0,
      lastRegeneratedAt: new Date(lastRegenMs).toISOString(),
      nextRegenAt: nextRegenMs !== null ? new Date(nextRegenMs).toISOString() : null,
      secondsUntilNextHeart,
      regenIntervalMinutes: policy.heartRegenMinutes,
    };
  }

  /**
   * Deducts 1 heart on a verified wrong answer inside an active non-exempt, non-practice session.
   * When hearts reach 0, signals transition to Unlimited Practice Mode (never locks student out).
   */
  consumeOnWrongAnswer(input: {
    userId: string;
    sessionId: string;
    activityQuestionId: string;
    courseId: string;
    lessonId: string;
    isReview: boolean;
    sessionInPracticeMode: boolean;
    nowMs?: number;
  }): {
    heartDeducted: boolean;
    switchedToPracticeMode: boolean;
    heartState: HeartStateDTO;
  } {
    const policy = this.repo.getPolicy();
    const state = this.reconcileAndGetHeartState(input.userId, input.nowMs);

    if (
      input.sessionInPracticeMode ||
      this.isLessonHeartExempt({
        policy,
        courseId: input.courseId,
        lessonId: input.lessonId,
        isReview: input.isReview,
      })
    ) {
      return {
        heartDeducted: false,
        switchedToPracticeMode: false,
        heartState: { ...state, isPracticeMode: input.sessionInPracticeMode || state.isPracticeMode },
      };
    }

    if (state.currentHearts <= 0) {
      this.repo.db
        .prepare('UPDATE lesson_sessions SET is_practice_mode = 1 WHERE id = ?')
        .run(input.sessionId);
      return {
        heartDeducted: false,
        switchedToPracticeMode: true,
        heartState: { ...state, isPracticeMode: true },
      };
    }

    // Deduplicate heart deduction per (sessionId, activityQuestionId) so re-checking the same wrong answer does not double-charge
    const idempotencyKey = `heart-wrong:${input.sessionId}:${input.activityQuestionId}`;
    if (this.repo.hasHeartIdempotencyKey(idempotencyKey)) {
      return {
        heartDeducted: false,
        switchedToPracticeMode: state.currentHearts <= 0,
        heartState: state,
      };
    }

    const nowIso = new Date(input.nowMs ?? Date.now()).toISOString();
    const nextHearts = Math.max(0, state.currentHearts - 1);
    const nextRegenAnchor =
      state.currentHearts === state.maxHearts ? nowIso : state.lastRegeneratedAt;

    this.repo.updateHeartBalance({
      userId: input.userId,
      currentHearts: nextHearts,
      maxHearts: state.maxHearts,
      lastRegeneratedAt: nextRegenAnchor,
    });
    this.repo.insertHeartTransaction({
      userId: input.userId,
      txType: 'CONSUME',
      delta: -1,
      heartsAfter: nextHearts,
      reason: 'Trả lời chưa chính xác trong bài học',
      sourceId: input.sessionId,
      idempotencyKey,
    });

    const switchedToPracticeMode = nextHearts === 0;
    if (switchedToPracticeMode) {
      this.repo.db
        .prepare('UPDATE lesson_sessions SET is_practice_mode = 1 WHERE id = ?')
        .run(input.sessionId);
    }

    return {
      heartDeducted: true,
      switchedToPracticeMode,
      heartState: this.reconcileAndGetHeartState(input.userId, input.nowMs),
    };
  }

  refillHeartsToMax(
    userId: string,
    reason: string,
    sourceId?: string,
    idempotencyKey?: string,
    nowMs: number = Date.now(),
  ): { delta: number; heartState: HeartStateDTO } {
    const state = this.reconcileAndGetHeartState(userId, nowMs);
    const delta = Math.max(0, state.maxHearts - state.currentHearts);
    const nowIso = new Date(nowMs).toISOString();

    if (delta > 0) {
      this.repo.updateHeartBalance({
        userId,
        currentHearts: state.maxHearts,
        maxHearts: state.maxHearts,
        lastRegeneratedAt: nowIso,
      });
      this.repo.insertHeartTransaction({
        userId,
        txType: 'REFILL',
        delta,
        heartsAfter: state.maxHearts,
        reason,
        sourceId: sourceId ?? null,
        idempotencyKey: idempotencyKey ?? null,
      });
    }

    return {
      delta,
      heartState: this.reconcileAndGetHeartState(userId, nowMs),
    };
  }
}
