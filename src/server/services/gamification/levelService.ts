import type { LevelConfigDTO, LevelProgressDTO } from '../../../shared/types.ts';
import type { GamificationRepository } from '../../repositories/gamificationRepository.ts';
import type { CoinService } from './coinService.ts';

export class LevelService {
  private readonly repo: GamificationRepository;

  constructor(repo: GamificationRepository) {
    this.repo = repo;
  }

  resolveLevelProgress(totalXp: number, configs?: LevelConfigDTO[]): LevelProgressDTO {
    const levels = (configs ?? this.repo.listLevelConfigs()).sort((a, b) => a.level - b.level);
    let current = levels[0];
    for (const lvl of levels) {
      if (totalXp >= lvl.minXp) {
        current = lvl;
      } else {
        break;
      }
    }

    const next = levels.find((l) => l.level === current.level + 1) ?? null;
    const xpIntoLevel = Math.max(0, totalXp - current.minXp);
    const span = next ? Math.max(1, next.minXp - current.minXp) : 0;
    const xpToNextLevel = next ? Math.max(0, next.minXp - totalXp) : 0;
    const progressPercent = next
      ? Math.min(100, Math.max(0, Math.round((xpIntoLevel / span) * 100)))
      : 100;

    return {
      currentLevel: current.level,
      levelTitle: current.title,
      badgeKey: current.badgeKey,
      totalXp,
      currentLevelMinXp: current.minXp,
      nextLevel: next?.level ?? null,
      nextLevelMinXp: next?.minXp ?? null,
      xpIntoLevel,
      xpToNextLevel,
      progressPercent,
    };
  }

  /**
   * Synchronizes stored user level after XP change.
   * Supports multi-level-up bursts and preserves previously unlocked levels even if admin lowers/raises later curves.
   */
  syncUserLevelAfterXpChange(
    userId: string,
    totalXp: number,
    coinService?: CoinService,
  ): {
    previousLevel: number;
    newLevel: number;
    leveledUp: boolean;
    newLevelTitle: string;
    bonusCoinsAwarded: number;
    progress: LevelProgressDTO;
  } {
    const profile = this.repo.getUserProfile(userId);
    const previousLevel = profile.current_level;
    const levels = this.repo.listLevelConfigs().sort((a, b) => a.level - b.level);
    const resolved = this.resolveLevelProgress(totalXp, levels);

    // Preserve historical level if policy curve thresholds were raised later
    const effectiveLevel = Math.max(previousLevel, resolved.currentLevel);
    let bonusCoinsAwarded = 0;

    if (effectiveLevel > previousLevel) {
      this.repo.updateUserCurrentLevel(userId, effectiveLevel);
      if (coinService) {
        for (const lvl of levels) {
          if (lvl.level > previousLevel && lvl.level <= effectiveLevel && lvl.coinBonus > 0) {
            const coinRes = coinService.awardCoins({
              userId,
              sourceType: 'LEVEL_UP',
              sourceId: `level:${lvl.level}`,
              idempotencyKey: `level-up-coins:${userId}:L${lvl.level}`,
              amount: lvl.coinBonus,
              description: `Thưởng thăng Cấp ${lvl.level}: ${lvl.title}`,
            });
            bonusCoinsAwarded += coinRes.awardedAmount;
          }
        }
      }
    }

    const effectiveConfig =
      levels.find((l) => l.level === effectiveLevel) ??
      levels.find((l) => l.level === resolved.currentLevel) ??
      levels[0];

    return {
      previousLevel,
      newLevel: effectiveLevel,
      leveledUp: effectiveLevel > previousLevel,
      newLevelTitle: effectiveConfig.title,
      bonusCoinsAwarded,
      progress: {
        ...resolved,
        currentLevel: effectiveLevel,
        levelTitle: effectiveConfig.title,
        badgeKey: effectiveConfig.badgeKey,
      },
    };
  }
}
