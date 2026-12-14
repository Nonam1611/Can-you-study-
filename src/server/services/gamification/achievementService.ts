import type { AchievementDTO } from '../../../shared/types.ts';
import type { AchievementRow, GamificationRepository } from '../../repositories/gamificationRepository.ts';
import type { CoinService } from './coinService.ts';
import type { LevelService } from './levelService.ts';
import type { XPService } from './xpService.ts';

function safeMeta(raw: string): Record<string, unknown> {
  try {
    return JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return {};
  }
}

export class AchievementService {
  private readonly repo: GamificationRepository;

  constructor(repo: GamificationRepository) {
    this.repo = repo;
  }

  private computeProgressValue(
    row: AchievementRow,
    metrics: ReturnType<GamificationRepository['getAchievementEvaluationMetrics']>,
  ): number {
    const meta = safeMeta(row.criteria_meta_json);
    switch (row.criteria_type) {
      case 'LESSONS_COMPLETED':
        return metrics.lessonsCompleted;
      case 'LESSONS_MASTERED':
        return metrics.lessonsMastered;
      case 'STREAK_DAYS':
        return metrics.longestStreak;
      case 'TOTAL_XP':
        return metrics.totalXp;
      case 'COURSES_COMPLETED':
        return metrics.coursesCompleted;
      case 'SUBJECT_LESSONS_COMPLETED': {
        const subjectSlug = typeof meta.subjectSlug === 'string' ? meta.subjectSlug : '';
        return metrics.subjectLessonsCompleted[subjectSlug] ?? 0;
      }
      case 'PERFECT_ACCURACY':
        return metrics.maxAccuracyRate >= 100 ? 1 : 0;
      case 'LEVEL_REACHED':
        return metrics.currentLevel;
      case 'REWARDS_REDEEMED':
        return metrics.rewardsRedeemed;
      default:
        return 0;
    }
  }

  evaluateAndUnlock(input: {
    userId: string;
    xpService: XPService;
    coinService: CoinService;
    levelService: LevelService;
  }): Array<{
    id: string;
    title: string;
    description: string;
    iconKey: string;
    rewardXp: number;
    rewardCoins: number;
  }> {
    const rows = this.repo.listAchievementRows(false);
    const unlockedRows = this.repo.listUserAchievements(input.userId);
    const unlockedIds = new Set(unlockedRows.map((u) => u.achievement_id));
    const metrics = this.repo.getAchievementEvaluationMetrics(input.userId);

    const newlyUnlocked: Array<{
      id: string;
      title: string;
      description: string;
      iconKey: string;
      rewardXp: number;
      rewardCoins: number;
    }> = [];

    for (const ach of rows) {
      const currentValue = this.computeProgressValue(ach, metrics);
      const bounded = Math.min(ach.criteria_target, Math.max(0, currentValue));
      this.repo.upsertAchievementProgress(input.userId, ach.id, bounded, ach.criteria_target);

      if (!unlockedIds.has(ach.id) && currentValue >= ach.criteria_target) {
        const inserted = this.repo.insertUserAchievementIfMissing({
          userId: input.userId,
          achievement: ach,
        });
        if (inserted) {
          unlockedIds.add(ach.id);
          if (ach.reward_xp > 0) {
            const xpRes = input.xpService.grantXp({
              userId: input.userId,
              sourceType: 'ACHIEVEMENT_BONUS',
              sourceId: ach.id,
              idempotencyKey: `achv-xp:${input.userId}:${ach.id}`,
              amount: ach.reward_xp,
              description: `Thưởng thành tích "${ach.title}"`,
            });
            input.levelService.syncUserLevelAfterXpChange(
              input.userId,
              xpRes.newTotalXp,
              input.coinService,
            );
          }
          if (ach.reward_coins > 0) {
            input.coinService.awardCoins({
              userId: input.userId,
              sourceType: 'ACHIEVEMENT_BONUS',
              sourceId: ach.id,
              idempotencyKey: `achv-coins:${input.userId}:${ach.id}`,
              amount: ach.reward_coins,
              description: `Thưởng Xu thành tích "${ach.title}"`,
            });
          }
          newlyUnlocked.push({
            id: ach.id,
            title: ach.title,
            description: ach.description,
            iconKey: ach.icon_key,
            rewardXp: ach.reward_xp,
            rewardCoins: ach.reward_coins,
          });
        }
      }
    }

    return newlyUnlocked;
  }

  listForUser(userId: string): AchievementDTO[] {
    const activeRows = this.repo.listAchievementRows(false);
    const unlockedRows = this.repo.listUserAchievements(userId);
    const progressMap = this.repo.listAchievementProgressRows(userId);
    const unlockedById = new Map(unlockedRows.map((u) => [u.achievement_id, u]));

    const dtos: AchievementDTO[] = activeRows.map((row) => {
      const unlock = unlockedById.get(row.id);
      const isHiddenLocked = row.is_hidden === 1 && !unlock;
      const curProgress = unlock ? row.criteria_target : Math.min(row.criteria_target, progressMap.get(row.id) ?? 0);
      const pct = row.criteria_target > 0 ? Math.min(100, Math.round((curProgress / row.criteria_target) * 100)) : 0;

      return {
        id: row.id,
        slug: row.slug,
        title: unlock ? unlock.snapshot_title : isHiddenLocked ? 'Thành tích bí ẩn' : row.title,
        description: unlock
          ? unlock.snapshot_description
          : isHiddenLocked
            ? 'Tiếp tục khám phá và luyện tập khoa học để mở khóa bí mật này.'
            : row.description,
        category: row.category,
        iconKey: unlock ? unlock.snapshot_icon_key : isHiddenLocked ? 'lock' : row.icon_key,
        criteriaType: row.criteria_type,
        criteriaTarget: row.criteria_target,
        criteriaMeta: isHiddenLocked ? {} : safeMeta(row.criteria_meta_json),
        rewardXp: row.reward_xp,
        rewardCoins: row.reward_coins,
        isHidden: row.is_hidden === 1,
        isActive: row.is_active === 1,
        sortOrder: row.sort_order,
        unlocked: Boolean(unlock),
        unlockedAt: unlock?.unlocked_at ?? null,
        currentProgress: isHiddenLocked ? 0 : curProgress,
        progressPercent: isHiddenLocked ? 0 : pct,
      };
    });

    // Also preserve any historical archived/deactivated achievements the user already unlocked
    const activeIds = new Set(activeRows.map((r) => r.id));
    for (const unlock of unlockedRows) {
      if (!activeIds.has(unlock.achievement_id)) {
        dtos.push({
          id: unlock.achievement_id,
          slug: `archived-${unlock.achievement_id}`,
          title: unlock.snapshot_title,
          description: unlock.snapshot_description,
          category: 'MILESTONE',
          iconKey: unlock.snapshot_icon_key,
          criteriaType: 'LESSONS_COMPLETED',
          criteriaTarget: 1,
          criteriaMeta: {},
          rewardXp: unlock.reward_xp_granted,
          rewardCoins: unlock.reward_coins_granted,
          isHidden: false,
          isActive: false,
          sortOrder: 999,
          unlocked: true,
          unlockedAt: unlock.unlocked_at,
          currentProgress: 1,
          progressPercent: 100,
        });
      }
    }

    return dtos;
  }
}
