import type {
  GamificationEventOutcomeDTO,
  LearningStatus,
} from '../../../shared/types.ts';
import type { GamificationRepository } from '../../repositories/gamificationRepository.ts';
import type { AchievementService } from './achievementService.ts';
import type { CoinService } from './coinService.ts';
import type { HeartService } from './heartService.ts';
import type { LevelService } from './levelService.ts';
import type { StreakService } from './streakService.ts';
import type { XPService } from './xpService.ts';

export class GamificationEventProcessor {
  private readonly repo: GamificationRepository;
  private readonly xpService: XPService;
  private readonly levelService: LevelService;
  private readonly streakService: StreakService;
  private readonly heartService: HeartService;
  private readonly coinService: CoinService;
  private readonly achievementService: AchievementService;

  constructor(deps: {
    repo: GamificationRepository;
    xpService: XPService;
    levelService: LevelService;
    streakService: StreakService;
    heartService: HeartService;
    coinService: CoinService;
    achievementService: AchievementService;
  }) {
    this.repo = deps.repo;
    this.xpService = deps.xpService;
    this.levelService = deps.levelService;
    this.streakService = deps.streakService;
    this.heartService = deps.heartService;
    this.coinService = deps.coinService;
    this.achievementService = deps.achievementService;
  }

  /**
   * Handles heart verification/deduction on a verified wrong answer inside P3 checkSingleQuestion().
   * Never deducts hearts on practice mode, exempt courses/lessons, or technical failures.
   */
  processWrongAnswerCheck(input: {
    userId: string;
    sessionId: string;
    activityQuestionId: string;
    lessonId: string;
    courseId: string;
    sessionInPracticeMode: boolean;
  }) {
    const ctx = this.repo.getLessonContext(input.lessonId);
    return this.heartService.consumeOnWrongAnswer({
      userId: input.userId,
      sessionId: input.sessionId,
      activityQuestionId: input.activityQuestionId,
      courseId: input.courseId,
      lessonId: input.lessonId,
      isReview: ctx?.isReview ?? false,
      sessionInPracticeMode: input.sessionInPracticeMode,
    });
  }

  /**
   * Authoritative P3 -> P4 event processor executed after P3 grades & persists session_results + user_progress.
   * Uses strict DB-enforced idempotency keys so duplicate requests or manual review updates never double-award.
   */
  processSessionCompleted(input: {
    userId: string;
    sessionId: string;
    lessonId: string;
    courseId: string;
    accuracyRate: number;
    achievedStatus: LearningStatus;
    previousStatus: LearningStatus | null;
    isPracticeMode: boolean;
    hasPendingManualReview: boolean;
  }): GamificationEventOutcomeDTO {
    const policy = this.repo.getPolicy();
    const lessonCtx = this.repo.getLessonContext(input.lessonId);
    const difficulty = lessonCtx?.courseDifficulty ?? 'HIGH_SCHOOL';
    const isReview = lessonCtx?.isReview ?? false;
    const isCheckpoint = lessonCtx?.isCheckpointNode ?? false;

    const alreadyCompletedBefore =
      input.previousStatus === 'COMPLETED' || input.previousStatus === 'MASTERED';
    const wasPriorMastered = input.previousStatus === 'MASTERED';
    const isPassing =
      input.achievedStatus === 'COMPLETED' || input.achievedStatus === 'MASTERED';
    const isFirstCompletion = isPassing && !alreadyCompletedBefore;
    const mastered = input.achievedStatus === 'MASTERED';

    this.repo.db.exec('BEGIN IMMEDIATE');
    try {
      const startProfile = this.repo.ensureUserInitialized(input.userId);
      const startLevel = startProfile.current_level;

      const xpBreakdown: Array<{ label: string; amount: number }> = [];
      const coinBreakdown: Array<{ label: string; amount: number }> = [];
      let totalXpEarned = 0;
      let totalCoinsEarned = 0;

      // 1. Lesson XP Breakdown (deduplicated per sessionId + source suffix; first-completion/mastery deduplicated globally per lesson)
      const xpParts = this.xpService.computeLessonXpBreakdown({
        policy,
        courseDifficulty: difficulty,
        accuracyRate: input.accuracyRate,
        isFirstCompletion,
        isReview,
        isCheckpoint,
        mastered,
        wasPriorMastered,
        isPracticeMode: input.isPracticeMode,
        alreadyCompletedBefore,
      });

      for (const part of xpParts) {
        const isOneTimeLessonBonus =
          part.sourceType === 'FIRST_COMPLETION' ||
          part.sourceType === 'MASTERY_BONUS' ||
          part.sourceType === 'ASSESSMENT_COMPLETE';
        const idempKey = isOneTimeLessonBonus
          ? `xp:${input.userId}:lesson:${input.lessonId}:${part.idempotencySuffix}`
          : `xp:${input.userId}:session:${input.sessionId}:${part.idempotencySuffix}`;

        const res = this.xpService.grantXp({
          userId: input.userId,
          sourceType: part.sourceType,
          sourceId: isOneTimeLessonBonus ? input.lessonId : input.sessionId,
          idempotencyKey: idempKey,
          amount: part.amount,
          description: `${part.label}: ${lessonCtx?.lessonTitle ?? 'Bài học'}`,
          metadata: {
            sessionId: input.sessionId,
            lessonId: input.lessonId,
            courseId: input.courseId,
            accuracyRate: input.accuracyRate,
            practiceMode: input.isPracticeMode,
          },
        });
        if (res.grantedAmount > 0) {
          totalXpEarned += res.grantedAmount;
          xpBreakdown.push({ label: part.label, amount: res.grantedAmount });
        }
      }

      // 2. Lesson Coins (earned on passing completion / mastery; scaled gently on retakes)
      if (isPassing) {
        const baseCoins = alreadyCompletedBefore
          ? Math.max(2, Math.floor(policy.baseLessonCoins * 0.3))
          : policy.baseLessonCoins;
        const coinRes = this.coinService.awardCoins({
          userId: input.userId,
          sourceType: 'LESSON_COMPLETE',
          sourceId: input.sessionId,
          idempotencyKey: `coins:${input.userId}:session:${input.sessionId}:base`,
          amount: baseCoins,
          description: `Hoàn thành bài học: ${lessonCtx?.lessonTitle ?? 'Bài học'}`,
        });
        if (coinRes.awardedAmount > 0) {
          totalCoinsEarned += coinRes.awardedAmount;
          coinBreakdown.push({ label: 'Hoàn thành bài học', amount: coinRes.awardedAmount });
        }

        if (mastered && !wasPriorMastered && policy.masteryBonusCoins > 0) {
          const mRes = this.coinService.awardCoins({
            userId: input.userId,
            sourceType: 'MASTERY_BONUS',
            sourceId: input.lessonId,
            idempotencyKey: `coins:${input.userId}:lesson:${input.lessonId}:mastery`,
            amount: policy.masteryBonusCoins,
            description: `Đạt chuẩn thành thạo: ${lessonCtx?.lessonTitle ?? 'Bài học'}`,
          });
          if (mRes.awardedAmount > 0) {
            totalCoinsEarned += mRes.awardedAmount;
            coinBreakdown.push({ label: 'Thưởng thành thạo (≥90%)', amount: mRes.awardedAmount });
          }
        }
      }

      // 3. Unit & Course Completion One-Time Milestones
      let unitCompletedBonusCount = 0;
      let courseCompletedBonus = false;
      if (lessonCtx && isPassing) {
        if (this.repo.isUnitCompletedByUser(input.userId, lessonCtx.unitId)) {
          const uXp = this.xpService.grantXp({
            userId: input.userId,
            sourceType: 'UNIT_COMPLETE',
            sourceId: lessonCtx.unitId,
            idempotencyKey: `xp:${input.userId}:unit:${lessonCtx.unitId}:complete`,
            amount: policy.unitCompletionXp,
            description: `Hoàn thành toàn bộ chương: ${lessonCtx.unitTitle}`,
          });
          if (uXp.grantedAmount > 0) {
            totalXpEarned += uXp.grantedAmount;
            xpBreakdown.push({ label: `Hoàn thành chương`, amount: uXp.grantedAmount });
            unitCompletedBonusCount += 1;
          }
          const uCoin = this.coinService.awardCoins({
            userId: input.userId,
            sourceType: 'UNIT_COMPLETE',
            sourceId: lessonCtx.unitId,
            idempotencyKey: `coins:${input.userId}:unit:${lessonCtx.unitId}:complete`,
            amount: policy.unitCompletionCoins,
            description: `Thưởng Xu hoàn thành chương: ${lessonCtx.unitTitle}`,
          });
          if (uCoin.awardedAmount > 0) {
            totalCoinsEarned += uCoin.awardedAmount;
            coinBreakdown.push({ label: 'Hoàn thành chương', amount: uCoin.awardedAmount });
          }
        }

        if (this.repo.isCourseCompletedByUser(input.userId, lessonCtx.courseId)) {
          const cXp = this.xpService.grantXp({
            userId: input.userId,
            sourceType: 'COURSE_COMPLETE',
            sourceId: lessonCtx.courseId,
            idempotencyKey: `xp:${input.userId}:course:${lessonCtx.courseId}:complete`,
            amount: policy.courseCompletionXp,
            description: `Hoàn thành khóa học: ${lessonCtx.courseTitle}`,
          });
          if (cXp.grantedAmount > 0) {
            totalXpEarned += cXp.grantedAmount;
            xpBreakdown.push({ label: 'Hoàn thành khóa học', amount: cXp.grantedAmount });
            courseCompletedBonus = true;
          }
          const cCoin = this.coinService.awardCoins({
            userId: input.userId,
            sourceType: 'COURSE_COMPLETE',
            sourceId: lessonCtx.courseId,
            idempotencyKey: `coins:${input.userId}:course:${lessonCtx.courseId}:complete`,
            amount: policy.courseCompletionCoins,
            description: `Thưởng Xu hoàn thành khóa học: ${lessonCtx.courseTitle}`,
          });
          if (cCoin.awardedAmount > 0) {
            totalCoinsEarned += cCoin.awardedAmount;
            coinBreakdown.push({ label: 'Hoàn thành khóa học', amount: cCoin.awardedAmount });
          }
        }
      }

      // 4. Streak Evaluation (Timezone & Grace & Streak Freeze aware)
      const streakRes = this.streakService.recordQualifyingLearningActivity({
        userId: input.userId,
        xpEarned: totalXpEarned,
        lessonsCompletedDelta: isPassing ? 1 : 0,
        coinService: this.coinService,
      });
      if (streakRes.milestoneCoinsAwarded > 0) {
        totalCoinsEarned += streakRes.milestoneCoinsAwarded;
        coinBreakdown.push({
          label: `Mốc chuỗi ${streakRes.currentStreak} ngày`,
          amount: streakRes.milestoneCoinsAwarded,
        });
      }

      // 5. Level Progression Sync (prior to achievement check so LEVEL_REACHED triggers immediately)
      const afterXpProfile = this.repo.getUserProfile(input.userId);
      let levelRes = this.levelService.syncUserLevelAfterXpChange(
        input.userId,
        afterXpProfile.total_xp,
        this.coinService,
      );
      let levelUpBonusCoins = levelRes.bonusCoinsAwarded;
      if (levelUpBonusCoins > 0) {
        totalCoinsEarned += levelUpBonusCoins;
        coinBreakdown.push({ label: 'Thưởng thăng cấp', amount: levelUpBonusCoins });
      }

      // 6. Achievement Evaluation (may grant additional XP & Coins and trigger another level check)
      const unlockedAchievements = this.achievementService.evaluateAndUnlock({
        userId: input.userId,
        xpService: this.xpService,
        coinService: this.coinService,
        levelService: this.levelService,
      });
      for (const ach of unlockedAchievements) {
        if (ach.rewardXp > 0) {
          totalXpEarned += ach.rewardXp;
          xpBreakdown.push({ label: `Thành tích: ${ach.title}`, amount: ach.rewardXp });
        }
        if (ach.rewardCoins > 0) {
          totalCoinsEarned += ach.rewardCoins;
          coinBreakdown.push({ label: `Thành tích: ${ach.title}`, amount: ach.rewardCoins });
        }
      }

      const finalProfile = this.repo.getUserProfile(input.userId);
      levelRes = this.levelService.syncUserLevelAfterXpChange(
        input.userId,
        finalProfile.total_xp,
        this.coinService,
      );
      if (levelRes.bonusCoinsAwarded > 0) {
        levelUpBonusCoins += levelRes.bonusCoinsAwarded;
        totalCoinsEarned += levelRes.bonusCoinsAwarded;
        coinBreakdown.push({ label: 'Thưởng thăng cấp', amount: levelRes.bonusCoinsAwarded });
      }

      this.repo.db.exec('COMMIT');

      return {
        xpEarned: totalXpEarned,
        xpBreakdown,
        coinsEarned: totalCoinsEarned,
        coinBreakdown,
        leveledUp: finalProfile.current_level > startLevel,
        previousLevel: startLevel,
        newLevel: finalProfile.current_level,
        newLevelTitle: levelRes.newLevelTitle,
        levelUpBonusCoins,
        streakIncremented: streakRes.streakIncremented,
        streakFreezeUsed: streakRes.streakFreezeUsed,
        currentStreak: streakRes.currentStreak,
        practiceModeReducedXp: input.isPracticeMode,
        unlockedAchievements,
        unitCompletedBonusCount,
        courseCompletedBonus,
      };
    } catch (error) {
      this.repo.db.exec('ROLLBACK');
      throw error;
    }
  }

  /**
   * Handles server-validated P2 non-interactive lesson completions (via /api/lessons/:lessonId/attempt).
   * Prevents duplicate farming via idempotency keys tied to lesson/attempt IDs.
   */
  processSimpleAttemptCompleted(input: {
    userId: string;
    lessonId: string;
    courseId: string;
    attemptId: string;
    previousStatus: LearningStatus | null;
  }): GamificationEventOutcomeDTO {
    return this.processSessionCompleted({
      userId: input.userId,
      sessionId: `attempt:${input.attemptId}`,
      lessonId: input.lessonId,
      courseId: input.courseId,
      accuracyRate: 100,
      achievedStatus: 'COMPLETED',
      previousStatus: input.previousStatus,
      isPracticeMode: false,
      hasPendingManualReview: false,
    });
  }
}
