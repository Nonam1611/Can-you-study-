import type { CourseDifficulty, GamificationPolicyDTO } from '../../../shared/types.ts';
import type { GamificationRepository } from '../../repositories/gamificationRepository.ts';

export interface XpGrantRequest {
  userId: string;
  sourceType: string;
  sourceId: string;
  idempotencyKey: string;
  amount: number;
  description: string;
  metadata?: Record<string, unknown>;
}

export class XPService {
  private readonly repo: GamificationRepository;

  constructor(repo: GamificationRepository) {
    this.repo = repo;
  }

  computeLessonXpBreakdown(input: {
    policy: GamificationPolicyDTO;
    courseDifficulty: CourseDifficulty;
    accuracyRate: number;
    isFirstCompletion: boolean;
    isReview: boolean;
    isCheckpoint: boolean;
    mastered: boolean;
    wasPriorMastered: boolean;
    isPracticeMode: boolean;
    alreadyCompletedBefore: boolean;
  }): Array<{ sourceType: string; label: string; amount: number; idempotencySuffix: string }> {
    const { policy } = input;
    const diffMult = policy.difficultyMultipliers[input.courseDifficulty] ?? 1;
    const practiceScale = input.isPracticeMode ? policy.practiceModeXpMultiplier : 1;

    const parts: Array<{ sourceType: string; label: string; amount: number; idempotencySuffix: string }> = [];

    if (input.accuracyRate < 60 && !input.isReview) {
      // Effort XP for incomplete/retry practice attempt (capped small, idempotent per session)
      const effortXp = Math.max(5, Math.round(10 * practiceScale));
      parts.push({
        sourceType: 'REVIEW_ACTIVITY',
        label: input.isPracticeMode ? 'Nỗ lực luyện tập (giảm XP tim 0)' : 'Nỗ lực hoàn thành phiên học',
        amount: effortXp,
        idempotencySuffix: 'effort',
      });
      return parts;
    }

    const baseRaw = input.isReview ? policy.reviewLessonXp : policy.baseLessonXp;
    // Prevent farming unlimited full base XP on repeated 100% completions of the exact same lesson:
    // First completion gets full base + first-completion bonus; subsequent retakes get 50% review XP.
    const retakeFactor = input.alreadyCompletedBefore && !input.isReview ? 0.5 : 1;
    const baseAmount = Math.max(
      1,
      Math.round(baseRaw * diffMult * retakeFactor * practiceScale),
    );
    parts.push({
      sourceType: input.isReview ? 'REVIEW_ACTIVITY' : 'LESSON_COMPLETE',
      label: input.isReview
        ? 'Hoàn thành hoạt động ôn tập'
        : input.alreadyCompletedBefore
          ? 'Ôn luyện lại bài học'
          : 'Hoàn thành bài học',
      amount: baseAmount,
      idempotencySuffix: 'base',
    });

    if (input.isFirstCompletion && policy.firstCompletionBonusXp > 0) {
      parts.push({
        sourceType: 'FIRST_COMPLETION',
        label: 'Thưởng lần đầu chinh phục bài học',
        amount: Math.max(1, Math.round(policy.firstCompletionBonusXp * practiceScale)),
        idempotencySuffix: 'first-completion',
      });
    }

    if (
      input.mastered &&
      !input.wasPriorMastered &&
      policy.masteryBonusXp > 0
    ) {
      parts.push({
        sourceType: 'MASTERY_BONUS',
        label: `Thưởng thành thạo (≥ ${policy.accuracyBonusThreshold}%)`,
        amount: Math.max(1, Math.round(policy.masteryBonusXp * practiceScale)),
        idempotencySuffix: 'mastery',
      });
    }

    if (input.isCheckpoint && input.isFirstCompletion && policy.checkpointBonusXp > 0) {
      parts.push({
        sourceType: 'ASSESSMENT_COMPLETE',
        label: 'Thưởng vượt mốc kiểm tra / đánh giá',
        amount: Math.max(1, Math.round(policy.checkpointBonusXp * practiceScale)),
        idempotencySuffix: 'checkpoint',
      });
    }

    return parts;
  }

  grantXp(req: XpGrantRequest): { grantedAmount: number; newTotalXp: number } {
    if (req.amount <= 0) {
      const profile = this.repo.getUserProfile(req.userId);
      return { grantedAmount: 0, newTotalXp: profile.total_xp };
    }
    const res = this.repo.insertXpTransaction(req);
    return {
      grantedAmount: res.inserted ? req.amount : 0,
      newTotalXp: res.newTotalXp,
    };
  }
}
