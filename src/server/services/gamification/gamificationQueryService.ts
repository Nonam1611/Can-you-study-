import type {
  AchievementDTO,
  GamificationAuditLogDTO,
  GamificationHubDTO,
  GamificationPolicyDTO,
  GamificationSummaryDTO,
  LeaderboardExtensionSnapshotDTO,
  LevelConfigDTO,
  RewardItemDTO,
} from '../../../shared/types.ts';
import { AppError } from '../../middleware/errorHandler.ts';
import type { GamificationRepository } from '../../repositories/gamificationRepository.ts';
import type { AchievementService } from './achievementService.ts';
import type { HeartService } from './heartService.ts';
import type { LevelService } from './levelService.ts';
import type { RewardService } from './rewardService.ts';
import type { StreakService } from './streakService.ts';

export class GamificationQueryService {
  private readonly repo: GamificationRepository;
  private readonly levelService: LevelService;
  private readonly streakService: StreakService;
  private readonly heartService: HeartService;
  private readonly achievementService: AchievementService;
  private readonly rewardService: RewardService;

  constructor(deps: {
    repo: GamificationRepository;
    levelService: LevelService;
    streakService: StreakService;
    heartService: HeartService;
    achievementService: AchievementService;
    rewardService: RewardService;
  }) {
    this.repo = deps.repo;
    this.levelService = deps.levelService;
    this.streakService = deps.streakService;
    this.heartService = deps.heartService;
    this.achievementService = deps.achievementService;
    this.rewardService = deps.rewardService;
  }

  getSummary(userId: string): GamificationSummaryDTO {
    const profile = this.repo.getUserProfile(userId);
    const level = this.levelService.resolveLevelProgress(profile.total_xp);
    const streak = this.streakService.getStreakState(userId);
    const hearts = this.heartService.reconcileAndGetHeartState(userId);
    const equipped = this.rewardService.getEquippedLoadout(userId);
    const achievements = this.achievementService.listForUser(userId);
    const unlocked = achievements.filter((a) => a.unlocked);
    const recentUnlocked = [...unlocked]
      .sort((a, b) => (b.unlockedAt ?? '').localeCompare(a.unlockedAt ?? ''))
      .slice(0, 6);

    return {
      userId,
      totalXp: profile.total_xp,
      coinBalance: profile.coin_balance,
      timezone: profile.timezone,
      leaderboardOptIn: profile.leaderboard_opt_in === 1,
      level: {
        ...level,
        currentLevel: Math.max(profile.current_level, level.currentLevel),
      },
      streak,
      hearts,
      equipped,
      unlockedAchievementCount: unlocked.length,
      totalAchievementCount: achievements.length,
      recentUnlockedAchievements: recentUnlocked,
      ownedCosmetics: this.repo.listUserOwnedCosmetics(userId),
    };
  }

  getHubData(userId: string): GamificationHubDTO {
    return {
      summary: this.getSummary(userId),
      achievements: this.achievementService.listForUser(userId),
      shopItems: this.rewardService.listShopForUser(userId),
      redemptions: this.repo.listUserRedemptions(userId),
      xpTransactions: this.repo.listXpTransactions(userId, 40),
      coinTransactions: this.repo.listCoinTransactions(userId, 40),
      heartTransactions: this.repo.listHeartTransactions(userId, 30),
    };
  }

  updatePreferences(
    userId: string,
    patch: { timezone?: string; leaderboardOptIn?: boolean },
  ): GamificationSummaryDTO {
    this.repo.updateUserPreferences(userId, patch);
    return this.getSummary(userId);
  }

  /**
   * Future P5 Leaderboard Extension Interface (read-only snapshot; no public ranking UI in P4).
   */
  getLeaderboardExtensionSnapshot(userId: string): LeaderboardExtensionSnapshotDTO | null {
    const row = this.repo.db
      .prepare(`
        SELECT u.id, up.display_name
        FROM users u
        INNER JOIN user_profiles up ON up.user_id = u.id
        WHERE u.id = ?
      `)
      .get(userId) as { id: string; display_name: string } | undefined;
    if (!row) return null;

    const summary = this.getSummary(userId);
    return {
      userId,
      displayName: row.display_name,
      optIn: summary.leaderboardOptIn,
      totalXp: summary.totalXp,
      weeklyXp: this.repo.getWeeklyXp(userId),
      currentLevel: summary.level.currentLevel,
      levelTitle: summary.level.levelTitle,
      currentStreak: summary.streak.currentStreak,
      equippedAvatarFrameKey: summary.equipped.avatarFrame?.slug ?? null,
      equippedBadgeKey: summary.equipped.profileBadge?.slug ?? null,
    };
  }

  // =========================================================================
  // ADMIN GAMIFICATION CONSOLE QUERIES & MUTATIONS (STRICTLY ADMIN ONLY)
  // =========================================================================

  getAdminGamificationConfig(): {
    policy: GamificationPolicyDTO;
    levels: LevelConfigDTO[];
    achievements: AchievementDTO[];
    rewardItems: RewardItemDTO[];
    auditLogs: GamificationAuditLogDTO[];
  } {
    return {
      policy: this.repo.getPolicy(),
      levels: this.repo.listLevelConfigs(),
      achievements: this.repo
        .listAchievementRows(true)
        .map((r) => this.repo.mapAchievementForAdmin(r)),
      rewardItems: this.repo
        .listRewardItemRows(true)
        .map((r) => this.repo.mapRewardItemForAdmin(r)),
      auditLogs: this.repo.listAuditLogs(40),
    };
  }

  updateAdminPolicy(
    actorUserId: string,
    patch: Partial<GamificationPolicyDTO>,
  ): GamificationPolicyDTO {
    return this.repo.updatePolicy(actorUserId, patch);
  }

  updateAdminLevels(
    actorUserId: string,
    levels: Array<{ level: number; minXp: number; title: string; badgeKey: string; coinBonus: number }>,
  ): LevelConfigDTO[] {
    return this.repo.replaceLevelConfigs(actorUserId, levels);
  }

  createAdminAchievement(
    actorUserId: string,
    input: Parameters<GamificationRepository['createAchievement']>[1],
  ): AchievementDTO {
    try {
      return this.repo.createAchievement(actorUserId, input);
    } catch (err) {
      if (err instanceof Error && err.message.includes('UNIQUE')) {
        throw new AppError(409, 'DUPLICATE_SLUG', 'Slug thành tích đã tồn tại.');
      }
      throw err;
    }
  }

  updateAdminAchievement(
    actorUserId: string,
    id: string,
    patch: Parameters<GamificationRepository['updateAchievement']>[2],
  ): AchievementDTO {
    const updated = this.repo.updateAchievement(actorUserId, id, patch);
    if (!updated) {
      throw new AppError(404, 'ACHIEVEMENT_NOT_FOUND', 'Không tìm thấy thành tích.');
    }
    return updated;
  }

  createAdminRewardItem(
    actorUserId: string,
    input: Parameters<GamificationRepository['createRewardItem']>[1],
  ): RewardItemDTO {
    try {
      return this.repo.createRewardItem(actorUserId, input);
    } catch (err) {
      if (err instanceof Error && err.message.includes('UNIQUE')) {
        throw new AppError(409, 'DUPLICATE_SLUG', 'Slug vật phẩm đã tồn tại.');
      }
      throw err;
    }
  }

  updateAdminRewardItem(
    actorUserId: string,
    id: string,
    patch: Parameters<GamificationRepository['updateRewardItem']>[2],
  ): RewardItemDTO {
    const updated = this.repo.updateRewardItem(actorUserId, id, patch);
    if (!updated) {
      throw new AppError(404, 'REWARD_ITEM_NOT_FOUND', 'Không tìm thấy vật phẩm.');
    }
    return updated;
  }
}
