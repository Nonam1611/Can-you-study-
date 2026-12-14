import crypto from 'node:crypto';
import type {
  AchievementCategory,
  AchievementCriteriaType,
  AchievementDTO,
  CoinTransactionDTO,
  CoinTransactionType,
  CosmeticVisualConfig,
  CourseDifficulty,
  EquippedCosmeticDTO,
  GamificationAuditLogDTO,
  GamificationPolicyDTO,
  HeartTransactionDTO,
  HeartTransactionType,
  LevelConfigDTO,
  RewardItemDTO,
  RewardItemType,
  RewardRedemptionDTO,
  StreakActivityDTO,
  XPTransactionDTO,
} from '../../shared/types.ts';
import type { EduQuestDatabase } from '../db/database.ts';

function safeJson<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

interface PolicyRow {
  id: string;
  base_lesson_xp: number;
  first_completion_bonus_xp: number;
  mastery_bonus_xp: number;
  review_lesson_xp: number;
  unit_completion_xp: number;
  course_completion_xp: number;
  checkpoint_bonus_xp: number;
  difficulty_multipliers_json: string;
  accuracy_bonus_threshold: number;
  practice_mode_xp_multiplier: number;
  base_lesson_coins: number;
  mastery_bonus_coins: number;
  unit_completion_coins: number;
  course_completion_coins: number;
  streak_milestone_coins: number;
  max_hearts: number;
  heart_regen_minutes: number;
  hearts_enabled: number;
  exempt_course_ids_json: string;
  exempt_lesson_ids_json: string;
  streak_grace_hours: number;
  streak_daily_min_xp: number;
  streak_freeze_max_inventory: number;
  updated_by_user_id: string | null;
  updated_at: string;
}

interface LevelConfigRow {
  level: number;
  min_xp: number;
  title: string;
  badge_key: string;
  coin_bonus: number;
  created_at: string;
  updated_at: string;
}

export interface UserGamificationProfileRow {
  user_id: string;
  total_xp: number;
  current_level: number;
  coin_balance: number;
  timezone: string;
  streak_freeze_count: number;
  equipped_avatar_frame_id: string | null;
  equipped_badge_id: string | null;
  equipped_lesson_theme_id: string | null;
  leaderboard_opt_in: number;
  created_at: string;
  updated_at: string;
}

export interface HeartBalanceRow {
  user_id: string;
  current_hearts: number;
  max_hearts: number;
  last_regenerated_at: string;
  updated_at: string;
}

export interface StreakRecordRow {
  user_id: string;
  current_streak: number;
  longest_streak: number;
  last_active_local_date: string | null;
  last_qualified_at: string | null;
  grace_expires_at: string | null;
  updated_at: string;
}

export interface AchievementRow {
  id: string;
  slug: string;
  title: string;
  description: string;
  category: AchievementCategory;
  icon_key: string;
  criteria_type: AchievementCriteriaType;
  criteria_target: number;
  criteria_meta_json: string;
  reward_xp: number;
  reward_coins: number;
  is_hidden: number;
  is_active: number;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface RewardItemRow {
  id: string;
  slug: string;
  title: string;
  description: string;
  item_type: RewardItemType;
  cost_coins: number;
  icon_key: string;
  visual_config_json: string;
  max_per_user: number | null;
  cooldown_hours: number;
  is_active: number;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

function mapPolicy(row: PolicyRow): GamificationPolicyDTO {
  return {
    id: row.id,
    baseLessonXp: row.base_lesson_xp,
    firstCompletionBonusXp: row.first_completion_bonus_xp,
    masteryBonusXp: row.mastery_bonus_xp,
    reviewLessonXp: row.review_lesson_xp,
    unitCompletionXp: row.unit_completion_xp,
    courseCompletionXp: row.course_completion_xp,
    checkpointBonusXp: row.checkpoint_bonus_xp,
    difficultyMultipliers: safeJson<Record<CourseDifficulty, number>>(
      row.difficulty_multipliers_json,
      { HIGH_SCHOOL: 1, ADVANCED: 1.25, SPECIALIZED: 1.5 },
    ),
    accuracyBonusThreshold: row.accuracy_bonus_threshold,
    practiceModeXpMultiplier: row.practice_mode_xp_multiplier,
    baseLessonCoins: row.base_lesson_coins,
    masteryBonusCoins: row.mastery_bonus_coins,
    unitCompletionCoins: row.unit_completion_coins,
    courseCompletionCoins: row.course_completion_coins,
    streakMilestoneCoins: row.streak_milestone_coins,
    maxHearts: row.max_hearts,
    heartRegenMinutes: row.heart_regen_minutes,
    heartsEnabled: row.hearts_enabled === 1,
    exemptCourseIds: safeJson<string[]>(row.exempt_course_ids_json, []),
    exemptLessonIds: safeJson<string[]>(row.exempt_lesson_ids_json, []),
    streakGraceHours: row.streak_grace_hours,
    streakDailyMinXp: row.streak_daily_min_xp,
    streakFreezeMaxInventory: row.streak_freeze_max_inventory,
    updatedByUserId: row.updated_by_user_id,
    updatedAt: row.updated_at,
  };
}

function mapLevelConfig(row: LevelConfigRow): LevelConfigDTO {
  return {
    level: row.level,
    minXp: row.min_xp,
    title: row.title,
    badgeKey: row.badge_key,
    coinBonus: row.coin_bonus,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class GamificationRepository {
  readonly db: EduQuestDatabase;

  constructor(db: EduQuestDatabase) {
    this.db = db;
  }

  getPolicy(): GamificationPolicyDTO {
    let row = this.db
      .prepare("SELECT * FROM gamification_policies WHERE id = 'default'")
      .get() as PolicyRow | undefined;

    if (!row) {
      const now = new Date().toISOString();
      this.db
        .prepare(`
          INSERT OR IGNORE INTO gamification_policies (id, updated_at)
          VALUES ('default', ?)
        `)
        .run(now);
      row = this.db
        .prepare("SELECT * FROM gamification_policies WHERE id = 'default'")
        .get() as unknown as PolicyRow;
    }
    return mapPolicy(row);
  }

  updatePolicy(actorUserId: string, patch: Partial<GamificationPolicyDTO>): GamificationPolicyDTO {
    const current = this.getPolicy();
    const now = new Date().toISOString();

    const next = {
      baseLessonXp: patch.baseLessonXp ?? current.baseLessonXp,
      firstCompletionBonusXp: patch.firstCompletionBonusXp ?? current.firstCompletionBonusXp,
      masteryBonusXp: patch.masteryBonusXp ?? current.masteryBonusXp,
      reviewLessonXp: patch.reviewLessonXp ?? current.reviewLessonXp,
      unitCompletionXp: patch.unitCompletionXp ?? current.unitCompletionXp,
      courseCompletionXp: patch.courseCompletionXp ?? current.courseCompletionXp,
      checkpointBonusXp: patch.checkpointBonusXp ?? current.checkpointBonusXp,
      difficultyMultipliers: patch.difficultyMultipliers ?? current.difficultyMultipliers,
      accuracyBonusThreshold: patch.accuracyBonusThreshold ?? current.accuracyBonusThreshold,
      practiceModeXpMultiplier: patch.practiceModeXpMultiplier ?? current.practiceModeXpMultiplier,
      baseLessonCoins: patch.baseLessonCoins ?? current.baseLessonCoins,
      masteryBonusCoins: patch.masteryBonusCoins ?? current.masteryBonusCoins,
      unitCompletionCoins: patch.unitCompletionCoins ?? current.unitCompletionCoins,
      courseCompletionCoins: patch.courseCompletionCoins ?? current.courseCompletionCoins,
      streakMilestoneCoins: patch.streakMilestoneCoins ?? current.streakMilestoneCoins,
      maxHearts: patch.maxHearts ?? current.maxHearts,
      heartRegenMinutes: patch.heartRegenMinutes ?? current.heartRegenMinutes,
      heartsEnabled: patch.heartsEnabled ?? current.heartsEnabled,
      exemptCourseIds: patch.exemptCourseIds ?? current.exemptCourseIds,
      exemptLessonIds: patch.exemptLessonIds ?? current.exemptLessonIds,
      streakGraceHours: patch.streakGraceHours ?? current.streakGraceHours,
      streakDailyMinXp: patch.streakDailyMinXp ?? current.streakDailyMinXp,
      streakFreezeMaxInventory: patch.streakFreezeMaxInventory ?? current.streakFreezeMaxInventory,
    };

    this.db
      .prepare(`
        UPDATE gamification_policies
        SET base_lesson_xp = ?,
            first_completion_bonus_xp = ?,
            mastery_bonus_xp = ?,
            review_lesson_xp = ?,
            unit_completion_xp = ?,
            course_completion_xp = ?,
            checkpoint_bonus_xp = ?,
            difficulty_multipliers_json = ?,
            accuracy_bonus_threshold = ?,
            practice_mode_xp_multiplier = ?,
            base_lesson_coins = ?,
            mastery_bonus_coins = ?,
            unit_completion_coins = ?,
            course_completion_coins = ?,
            streak_milestone_coins = ?,
            max_hearts = ?,
            heart_regen_minutes = ?,
            hearts_enabled = ?,
            exempt_course_ids_json = ?,
            exempt_lesson_ids_json = ?,
            streak_grace_hours = ?,
            streak_daily_min_xp = ?,
            streak_freeze_max_inventory = ?,
            updated_by_user_id = ?,
            updated_at = ?
        WHERE id = 'default'
      `)
      .run(
        next.baseLessonXp,
        next.firstCompletionBonusXp,
        next.masteryBonusXp,
        next.reviewLessonXp,
        next.unitCompletionXp,
        next.courseCompletionXp,
        next.checkpointBonusXp,
        JSON.stringify(next.difficultyMultipliers),
        next.accuracyBonusThreshold,
        next.practiceModeXpMultiplier,
        next.baseLessonCoins,
        next.masteryBonusCoins,
        next.unitCompletionCoins,
        next.courseCompletionCoins,
        next.streakMilestoneCoins,
        next.maxHearts,
        next.heartRegenMinutes,
        next.heartsEnabled ? 1 : 0,
        JSON.stringify(next.exemptCourseIds),
        JSON.stringify(next.exemptLessonIds),
        next.streakGraceHours,
        next.streakDailyMinXp,
        next.streakFreezeMaxInventory,
        actorUserId,
        now,
      );

    // Sync max_hearts cleanly for existing balances (clamping current_hearts if max lowered, never dropping below 0)
    this.db
      .prepare(`
        UPDATE heart_balances
        SET max_hearts = ?,
            current_hearts = CASE WHEN current_hearts > ? THEN ? ELSE current_hearts END,
            updated_at = ?
      `)
      .run(next.maxHearts, next.maxHearts, next.maxHearts, now);

    this.recordAuditLog(actorUserId, 'UPDATE_POLICY', 'POLICY', 'default', next);
    return this.getPolicy();
  }

  listLevelConfigs(): LevelConfigDTO[] {
    const rows = this.db
      .prepare('SELECT * FROM level_configs ORDER BY level ASC')
      .all() as unknown as LevelConfigRow[];
    if (rows.length === 0) {
      const now = new Date().toISOString();
      return [
        {
          level: 1,
          minXp: 0,
          title: 'Tập sự Khoa học',
          badgeKey: 'sprout',
          coinBonus: 0,
          createdAt: now,
          updatedAt: now,
        },
      ];
    }
    return rows.map(mapLevelConfig);
  }

  replaceLevelConfigs(
    actorUserId: string,
    levels: Array<{ level: number; minXp: number; title: string; badgeKey: string; coinBonus: number }>,
  ): LevelConfigDTO[] {
    const now = new Date().toISOString();
    const sorted = [...levels].sort((a, b) => a.level - b.level);

    this.db.exec('BEGIN');
    try {
      this.db.exec('DELETE FROM level_configs;');
      const stmt = this.db.prepare(`
        INSERT INTO level_configs (level, min_xp, title, badge_key, coin_bonus, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `);
      for (const lvl of sorted) {
        stmt.run(lvl.level, lvl.minXp, lvl.title, lvl.badgeKey, lvl.coinBonus, now, now);
      }
      this.recordAuditLog(actorUserId, 'REPLACE_LEVEL_CONFIGS', 'LEVEL_CONFIG', 'all', {
        count: sorted.length,
      });
      this.db.exec('COMMIT');
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }

    return this.listLevelConfigs();
  }

  ensureUserInitialized(userId: string): UserGamificationProfileRow {
    const existing = this.db
      .prepare('SELECT * FROM user_gamification_profiles WHERE user_id = ?')
      .get(userId) as UserGamificationProfileRow | undefined;

    const now = new Date().toISOString();
    const policy = this.getPolicy();

    if (!existing) {
      this.db
        .prepare(`
          INSERT OR IGNORE INTO user_gamification_profiles (
            user_id, total_xp, current_level, coin_balance, timezone,
            streak_freeze_count, equipped_avatar_frame_id, equipped_badge_id,
            equipped_lesson_theme_id, leaderboard_opt_in, created_at, updated_at
          )
          VALUES (?, 0, 1, 0, 'Asia/Ho_Chi_Minh', 0, NULL, NULL, NULL, 1, ?, ?)
        `)
        .run(userId, now, now);
    }

    this.db
      .prepare(`
        INSERT OR IGNORE INTO heart_balances (user_id, current_hearts, max_hearts, last_regenerated_at, updated_at)
        VALUES (?, ?, ?, ?, ?)
      `)
      .run(userId, policy.maxHearts, policy.maxHearts, now, now);

    this.db
      .prepare(`
        INSERT OR IGNORE INTO streak_records (user_id, current_streak, longest_streak, last_active_local_date, last_qualified_at, grace_expires_at, updated_at)
        VALUES (?, 0, 0, NULL, NULL, NULL, ?)
      `)
      .run(userId, now);

    return this.db
      .prepare('SELECT * FROM user_gamification_profiles WHERE user_id = ?')
      .get(userId) as unknown as UserGamificationProfileRow;
  }

  getUserProfile(userId: string): UserGamificationProfileRow {
    return this.ensureUserInitialized(userId);
  }

  updateUserPreferences(
    userId: string,
    patch: { timezone?: string; leaderboardOptIn?: boolean },
  ): UserGamificationProfileRow {
    this.ensureUserInitialized(userId);
    const now = new Date().toISOString();
    const current = this.getUserProfile(userId);
    this.db
      .prepare(`
        UPDATE user_gamification_profiles
        SET timezone = ?, leaderboard_opt_in = ?, updated_at = ?
        WHERE user_id = ?
      `)
      .run(
        patch.timezone ?? current.timezone,
        patch.leaderboardOptIn !== undefined
          ? patch.leaderboardOptIn
            ? 1
            : 0
          : current.leaderboard_opt_in,
        now,
        userId,
      );
    return this.getUserProfile(userId);
  }

  hasXpIdempotencyKey(idempotencyKey: string): boolean {
    const row = this.db
      .prepare('SELECT 1 AS found FROM xp_transactions WHERE idempotency_key = ?')
      .get(idempotencyKey) as { found: number } | undefined;
    return Boolean(row);
  }

  insertXpTransaction(input: {
    userId: string;
    sourceType: string;
    sourceId: string;
    idempotencyKey: string;
    amount: number;
    description: string;
    metadata?: Record<string, unknown>;
  }): { inserted: boolean; newTotalXp: number } {
    const profile = this.ensureUserInitialized(input.userId);
    if (this.hasXpIdempotencyKey(input.idempotencyKey)) {
      return { inserted: false, newTotalXp: profile.total_xp };
    }

    const nextTotal = Math.max(0, profile.total_xp + input.amount);
    const now = new Date().toISOString();

    this.db
      .prepare(`
        INSERT INTO xp_transactions (
          id, user_id, source_type, source_id, idempotency_key, amount, balance_after, description, metadata_json, created_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        crypto.randomUUID(),
        input.userId,
        input.sourceType,
        input.sourceId,
        input.idempotencyKey,
        input.amount,
        nextTotal,
        input.description,
        JSON.stringify(input.metadata ?? {}),
        now,
      );

    this.db
      .prepare('UPDATE user_gamification_profiles SET total_xp = ?, updated_at = ? WHERE user_id = ?')
      .run(nextTotal, now, input.userId);

    return { inserted: true, newTotalXp: nextTotal };
  }

  updateUserCurrentLevel(userId: string, newLevel: number): void {
    const now = new Date().toISOString();
    this.db
      .prepare('UPDATE user_gamification_profiles SET current_level = ?, updated_at = ? WHERE user_id = ?')
      .run(newLevel, now, userId);
  }

  listXpTransactions(userId: string, limit = 30): XPTransactionDTO[] {
    const rows = this.db
      .prepare('SELECT * FROM xp_transactions WHERE user_id = ? ORDER BY created_at DESC LIMIT ?')
      .all(userId, limit) as Array<{
      id: string;
      user_id: string;
      source_type: string;
      source_id: string;
      amount: number;
      balance_after: number;
      description: string;
      metadata_json: string;
      created_at: string;
    }>;

    return rows.map((r) => ({
      id: r.id,
      userId: r.user_id,
      sourceType: r.source_type,
      sourceId: r.source_id,
      amount: r.amount,
      balanceAfter: r.balance_after,
      description: r.description,
      metadata: safeJson(r.metadata_json, {}),
      createdAt: r.created_at,
    }));
  }

  hasCoinIdempotencyKey(idempotencyKey: string): boolean {
    const row = this.db
      .prepare('SELECT 1 AS found FROM coin_transactions WHERE idempotency_key = ?')
      .get(idempotencyKey) as { found: number } | undefined;
    return Boolean(row);
  }

  insertCoinTransaction(input: {
    userId: string;
    txType: CoinTransactionType;
    sourceType: string;
    sourceId: string;
    idempotencyKey: string;
    amount: number;
    description: string;
    metadata?: Record<string, unknown>;
  }): { inserted: boolean; balanceAfter: number } {
    const profile = this.ensureUserInitialized(input.userId);
    if (this.hasCoinIdempotencyKey(input.idempotencyKey)) {
      return { inserted: false, balanceAfter: profile.coin_balance };
    }

    const nextBalance = profile.coin_balance + input.amount;
    if (nextBalance < 0) {
      throw new Error('INSUFFICIENT_COINS');
    }

    const now = new Date().toISOString();
    this.db
      .prepare(`
        INSERT INTO coin_transactions (
          id, user_id, tx_type, source_type, source_id, idempotency_key, amount, balance_after, description, metadata_json, created_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        crypto.randomUUID(),
        input.userId,
        input.txType,
        input.sourceType,
        input.sourceId,
        input.idempotencyKey,
        input.amount,
        nextBalance,
        input.description,
        JSON.stringify(input.metadata ?? {}),
        now,
      );

    this.db
      .prepare('UPDATE user_gamification_profiles SET coin_balance = ?, updated_at = ? WHERE user_id = ?')
      .run(nextBalance, now, input.userId);

    return { inserted: true, balanceAfter: nextBalance };
  }

  listCoinTransactions(userId: string, limit = 30): CoinTransactionDTO[] {
    const rows = this.db
      .prepare('SELECT * FROM coin_transactions WHERE user_id = ? ORDER BY created_at DESC LIMIT ?')
      .all(userId, limit) as Array<{
      id: string;
      user_id: string;
      tx_type: CoinTransactionType;
      source_type: string;
      source_id: string;
      amount: number;
      balance_after: number;
      description: string;
      metadata_json: string;
      created_at: string;
    }>;

    return rows.map((r) => ({
      id: r.id,
      userId: r.user_id,
      txType: r.tx_type,
      sourceType: r.source_type,
      sourceId: r.source_id,
      amount: r.amount,
      balanceAfter: r.balance_after,
      description: r.description,
      metadata: safeJson(r.metadata_json, {}),
      createdAt: r.created_at,
    }));
  }

  getHeartBalanceRow(userId: string): HeartBalanceRow {
    this.ensureUserInitialized(userId);
    return this.db
      .prepare('SELECT * FROM heart_balances WHERE user_id = ?')
      .get(userId) as unknown as HeartBalanceRow;
  }

  updateHeartBalance(input: {
    userId: string;
    currentHearts: number;
    maxHearts: number;
    lastRegeneratedAt: string;
  }): void {
    const now = new Date().toISOString();
    this.db
      .prepare(`
        UPDATE heart_balances
        SET current_hearts = ?, max_hearts = ?, last_regenerated_at = ?, updated_at = ?
        WHERE user_id = ?
      `)
      .run(input.currentHearts, input.maxHearts, input.lastRegeneratedAt, now, input.userId);
  }

  hasHeartIdempotencyKey(idempotencyKey: string): boolean {
    const row = this.db
      .prepare('SELECT 1 AS found FROM heart_transactions WHERE idempotency_key = ?')
      .get(idempotencyKey) as { found: number } | undefined;
    return Boolean(row);
  }

  insertHeartTransaction(input: {
    userId: string;
    txType: HeartTransactionType;
    delta: number;
    heartsAfter: number;
    reason: string;
    sourceId?: string | null;
    idempotencyKey?: string | null;
  }): void {
    const now = new Date().toISOString();
    this.db
      .prepare(`
        INSERT INTO heart_transactions (
          id, user_id, tx_type, delta, hearts_after, reason, source_id, idempotency_key, created_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        crypto.randomUUID(),
        input.userId,
        input.txType,
        input.delta,
        input.heartsAfter,
        input.reason,
        input.sourceId ?? null,
        input.idempotencyKey ?? null,
        now,
      );
  }

  listHeartTransactions(userId: string, limit = 30): HeartTransactionDTO[] {
    const rows = this.db
      .prepare('SELECT * FROM heart_transactions WHERE user_id = ? ORDER BY created_at DESC LIMIT ?')
      .all(userId, limit) as Array<{
      id: string;
      user_id: string;
      tx_type: HeartTransactionType;
      delta: number;
      hearts_after: number;
      reason: string;
      source_id: string | null;
      created_at: string;
    }>;

    return rows.map((r) => ({
      id: r.id,
      userId: r.user_id,
      txType: r.tx_type,
      delta: r.delta,
      heartsAfter: r.hearts_after,
      reason: r.reason,
      sourceId: r.source_id,
      createdAt: r.created_at,
    }));
  }

  getStreakRecord(userId: string): StreakRecordRow {
    this.ensureUserInitialized(userId);
    return this.db
      .prepare('SELECT * FROM streak_records WHERE user_id = ?')
      .get(userId) as unknown as StreakRecordRow;
  }

  updateStreakRecord(input: {
    userId: string;
    currentStreak: number;
    longestStreak: number;
    lastActiveLocalDate: string | null;
    lastQualifiedAt: string | null;
    graceExpiresAt: string | null;
  }): void {
    const now = new Date().toISOString();
    this.db
      .prepare(`
        UPDATE streak_records
        SET current_streak = ?,
            longest_streak = ?,
            last_active_local_date = ?,
            last_qualified_at = ?,
            grace_expires_at = ?,
            updated_at = ?
        WHERE user_id = ?
      `)
      .run(
        input.currentStreak,
        input.longestStreak,
        input.lastActiveLocalDate,
        input.lastQualifiedAt,
        input.graceExpiresAt,
        now,
        input.userId,
      );
  }

  decrementStreakFreezeCount(userId: string): boolean {
    const res = this.db
      .prepare(`
        UPDATE user_gamification_profiles
        SET streak_freeze_count = streak_freeze_count - 1, updated_at = ?
        WHERE user_id = ? AND streak_freeze_count > 0
      `)
      .run(new Date().toISOString(), userId);
    return res.changes > 0;
  }

  incrementStreakFreezeCount(userId: string, maxInventory: number): boolean {
    const res = this.db
      .prepare(`
        UPDATE user_gamification_profiles
        SET streak_freeze_count = streak_freeze_count + 1, updated_at = ?
        WHERE user_id = ? AND streak_freeze_count < ?
      `)
      .run(new Date().toISOString(), userId, maxInventory);
    return res.changes > 0;
  }

  upsertStreakActivity(input: {
    userId: string;
    localDate: string;
    activityStatus: 'ACTIVE' | 'FROZEN';
    xpDelta: number;
    lessonsDelta: number;
  }): void {
    const now = new Date().toISOString();
    const existing = this.db
      .prepare('SELECT id, xp_earned, lessons_completed FROM streak_activities WHERE user_id = ? AND local_date = ?')
      .get(input.userId, input.localDate) as
      | { id: string; xp_earned: number; lessons_completed: number }
      | undefined;

    if (existing) {
      this.db
        .prepare(`
          UPDATE streak_activities
          SET activity_status = ?,
              xp_earned = xp_earned + ?,
              lessons_completed = lessons_completed + ?,
              updated_at = ?
          WHERE id = ?
        `)
        .run(input.activityStatus, input.xpDelta, input.lessonsDelta, now, existing.id);
    } else {
      this.db
        .prepare(`
          INSERT INTO streak_activities (
            id, user_id, local_date, activity_status, xp_earned, lessons_completed, created_at, updated_at
          )
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `)
        .run(
          crypto.randomUUID(),
          input.userId,
          input.localDate,
          input.activityStatus,
          input.xpDelta,
          input.lessonsDelta,
          now,
          now,
        );
    }
  }

  listRecentStreakActivities(userId: string, limit = 14): StreakActivityDTO[] {
    const rows = this.db
      .prepare(`
        SELECT local_date, activity_status, xp_earned, lessons_completed
        FROM streak_activities
        WHERE user_id = ?
        ORDER BY local_date DESC
        LIMIT ?
      `)
      .all(userId, limit) as Array<{
      local_date: string;
      activity_status: 'ACTIVE' | 'FROZEN';
      xp_earned: number;
      lessons_completed: number;
    }>;

    return rows.map((r) => ({
      localDate: r.local_date,
      activityStatus: r.activity_status,
      xpEarned: r.xp_earned,
      lessonsCompleted: r.lessons_completed,
    }));
  }

  // =========================================================================
  // ACHIEVEMENTS
  // =========================================================================

  listAchievementRows(includeInactive = false): AchievementRow[] {
    const sql = includeInactive
      ? 'SELECT * FROM achievements ORDER BY sort_order ASC, created_at ASC'
      : 'SELECT * FROM achievements WHERE is_active = 1 ORDER BY sort_order ASC, created_at ASC';
    return this.db.prepare(sql).all() as unknown as AchievementRow[];
  }

  findAchievementById(id: string): AchievementRow | null {
    const row = this.db
      .prepare('SELECT * FROM achievements WHERE id = ?')
      .get(id) as AchievementRow | undefined;
    return row ?? null;
  }

  createAchievement(
    actorUserId: string,
    input: {
      slug: string;
      title: string;
      description: string;
      category: AchievementCategory;
      iconKey: string;
      criteriaType: AchievementCriteriaType;
      criteriaTarget: number;
      criteriaMeta?: Record<string, unknown>;
      rewardXp: number;
      rewardCoins: number;
      isHidden: boolean;
      isActive: boolean;
      sortOrder: number;
    },
  ): AchievementDTO {
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    this.db
      .prepare(`
        INSERT INTO achievements (
          id, slug, title, description, category, icon_key, criteria_type, criteria_target,
          criteria_meta_json, reward_xp, reward_coins, is_hidden, is_active, sort_order, created_at, updated_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        id,
        input.slug,
        input.title,
        input.description,
        input.category,
        input.iconKey,
        input.criteriaType,
        input.criteriaTarget,
        JSON.stringify(input.criteriaMeta ?? {}),
        input.rewardXp,
        input.rewardCoins,
        input.isHidden ? 1 : 0,
        input.isActive ? 1 : 0,
        input.sortOrder,
        now,
        now,
      );
    this.recordAuditLog(actorUserId, 'CREATE_ACHIEVEMENT', 'ACHIEVEMENT', id, { slug: input.slug });
    return this.mapAchievementForAdmin(this.findAchievementById(id)!);
  }

  updateAchievement(
    actorUserId: string,
    id: string,
    patch: Partial<{
      slug: string;
      title: string;
      description: string;
      category: AchievementCategory;
      iconKey: string;
      criteriaType: AchievementCriteriaType;
      criteriaTarget: number;
      criteriaMeta: Record<string, unknown>;
      rewardXp: number;
      rewardCoins: number;
      isHidden: boolean;
      isActive: boolean;
      sortOrder: number;
    }>,
  ): AchievementDTO | null {
    const row = this.findAchievementById(id);
    if (!row) return null;
    const now = new Date().toISOString();
    const existingMeta = safeJson<Record<string, unknown>>(row.criteria_meta_json, {});

    this.db
      .prepare(`
        UPDATE achievements
        SET slug = ?, title = ?, description = ?, category = ?, icon_key = ?,
            criteria_type = ?, criteria_target = ?, criteria_meta_json = ?,
            reward_xp = ?, reward_coins = ?, is_hidden = ?, is_active = ?,
            sort_order = ?, updated_at = ?
        WHERE id = ?
      `)
      .run(
        patch.slug ?? row.slug,
        patch.title ?? row.title,
        patch.description ?? row.description,
        patch.category ?? row.category,
        patch.iconKey ?? row.icon_key,
        patch.criteriaType ?? row.criteria_type,
        patch.criteriaTarget ?? row.criteria_target,
        JSON.stringify(patch.criteriaMeta ?? existingMeta),
        patch.rewardXp ?? row.reward_xp,
        patch.rewardCoins ?? row.reward_coins,
        patch.isHidden !== undefined ? (patch.isHidden ? 1 : 0) : row.is_hidden,
        patch.isActive !== undefined ? (patch.isActive ? 1 : 0) : row.is_active,
        patch.sortOrder ?? row.sort_order,
        now,
        id,
      );
    this.recordAuditLog(actorUserId, 'UPDATE_ACHIEVEMENT', 'ACHIEVEMENT', id, patch);
    return this.mapAchievementForAdmin(this.findAchievementById(id)!);
  }

  mapAchievementForAdmin(row: AchievementRow): AchievementDTO {
    return {
      id: row.id,
      slug: row.slug,
      title: row.title,
      description: row.description,
      category: row.category,
      iconKey: row.icon_key,
      criteriaType: row.criteria_type,
      criteriaTarget: row.criteria_target,
      criteriaMeta: safeJson(row.criteria_meta_json, {}),
      rewardXp: row.reward_xp,
      rewardCoins: row.reward_coins,
      isHidden: row.is_hidden === 1,
      isActive: row.is_active === 1,
      sortOrder: row.sort_order,
      unlocked: false,
      unlockedAt: null,
      currentProgress: 0,
      progressPercent: 0,
    };
  }

  listUserAchievements(userId: string): Array<{
    id: string;
    achievement_id: string;
    unlocked_at: string;
    snapshot_title: string;
    snapshot_description: string;
    snapshot_icon_key: string;
    reward_xp_granted: number;
    reward_coins_granted: number;
  }> {
    return this.db
      .prepare('SELECT * FROM user_achievements WHERE user_id = ? ORDER BY unlocked_at DESC')
      .all(userId) as Array<{
      id: string;
      achievement_id: string;
      unlocked_at: string;
      snapshot_title: string;
      snapshot_description: string;
      snapshot_icon_key: string;
      reward_xp_granted: number;
      reward_coins_granted: number;
    }>;
  }

  listAchievementProgressRows(userId: string): Map<string, number> {
    const rows = this.db
      .prepare('SELECT achievement_id, current_value FROM achievement_progress WHERE user_id = ?')
      .all(userId) as Array<{ achievement_id: string; current_value: number }>;
    return new Map(rows.map((r) => [r.achievement_id, r.current_value]));
  }

  upsertAchievementProgress(userId: string, achievementId: string, currentValue: number, targetValue: number): void {
    const now = new Date().toISOString();
    this.db
      .prepare(`
        INSERT INTO achievement_progress (id, user_id, achievement_id, current_value, target_value, updated_at)
        VALUES (?, ?, ?, ?, ?, ?)
        ON CONFLICT(user_id, achievement_id) DO UPDATE SET
          current_value = excluded.current_value,
          target_value = excluded.target_value,
          updated_at = excluded.updated_at
      `)
      .run(crypto.randomUUID(), userId, achievementId, currentValue, targetValue, now);
  }

  insertUserAchievementIfMissing(input: {
    userId: string;
    achievement: AchievementRow;
  }): boolean {
    const existing = this.db
      .prepare('SELECT 1 AS found FROM user_achievements WHERE user_id = ? AND achievement_id = ?')
      .get(input.userId, input.achievement.id) as { found: number } | undefined;
    if (existing) return false;

    const now = new Date().toISOString();
    this.db
      .prepare(`
        INSERT INTO user_achievements (
          id, user_id, achievement_id, unlocked_at, snapshot_title, snapshot_description,
          snapshot_icon_key, reward_xp_granted, reward_coins_granted
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        crypto.randomUUID(),
        input.userId,
        input.achievement.id,
        now,
        input.achievement.title,
        input.achievement.description,
        input.achievement.icon_key,
        input.achievement.reward_xp,
        input.achievement.reward_coins,
      );
    return true;
  }

  // =========================================================================
  // REWARD SHOP & COSMETICS
  // =========================================================================

  listRewardItemRows(includeInactive = false): RewardItemRow[] {
    const sql = includeInactive
      ? 'SELECT * FROM reward_items ORDER BY sort_order ASC, created_at ASC'
      : 'SELECT * FROM reward_items WHERE is_active = 1 ORDER BY sort_order ASC, created_at ASC';
    return this.db.prepare(sql).all() as unknown as RewardItemRow[];
  }

  findRewardItemById(id: string): RewardItemRow | null {
    const row = this.db
      .prepare('SELECT * FROM reward_items WHERE id = ?')
      .get(id) as RewardItemRow | undefined;
    return row ?? null;
  }

  createRewardItem(
    actorUserId: string,
    input: {
      slug: string;
      title: string;
      description: string;
      itemType: RewardItemType;
      costCoins: number;
      iconKey: string;
      visualConfig?: CosmeticVisualConfig;
      maxPerUser?: number | null;
      cooldownHours: number;
      isActive: boolean;
      sortOrder: number;
    },
  ): RewardItemDTO {
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    this.db
      .prepare(`
        INSERT INTO reward_items (
          id, slug, title, description, item_type, cost_coins, icon_key,
          visual_config_json, max_per_user, cooldown_hours, is_active, sort_order, created_at, updated_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        id,
        input.slug,
        input.title,
        input.description,
        input.itemType,
        input.costCoins,
        input.iconKey,
        JSON.stringify(input.visualConfig ?? {}),
        input.maxPerUser ?? null,
        input.cooldownHours,
        input.isActive ? 1 : 0,
        input.sortOrder,
        now,
        now,
      );
    this.recordAuditLog(actorUserId, 'CREATE_REWARD_ITEM', 'REWARD_ITEM', id, { slug: input.slug });
    return this.mapRewardItemForAdmin(this.findRewardItemById(id)!);
  }

  updateRewardItem(
    actorUserId: string,
    id: string,
    patch: Partial<{
      slug: string;
      title: string;
      description: string;
      itemType: RewardItemType;
      costCoins: number;
      iconKey: string;
      visualConfig: CosmeticVisualConfig;
      maxPerUser: number | null;
      cooldownHours: number;
      isActive: boolean;
      sortOrder: number;
    }>,
  ): RewardItemDTO | null {
    const row = this.findRewardItemById(id);
    if (!row) return null;
    const now = new Date().toISOString();
    const existingVis = safeJson<CosmeticVisualConfig>(row.visual_config_json, {});

    this.db
      .prepare(`
        UPDATE reward_items
        SET slug = ?, title = ?, description = ?, item_type = ?, cost_coins = ?, icon_key = ?,
            visual_config_json = ?, max_per_user = ?, cooldown_hours = ?, is_active = ?, sort_order = ?, updated_at = ?
        WHERE id = ?
      `)
      .run(
        patch.slug ?? row.slug,
        patch.title ?? row.title,
        patch.description ?? row.description,
        patch.itemType ?? row.item_type,
        patch.costCoins ?? row.cost_coins,
        patch.iconKey ?? row.icon_key,
        JSON.stringify(patch.visualConfig ?? existingVis),
        patch.maxPerUser !== undefined ? patch.maxPerUser : row.max_per_user,
        patch.cooldownHours ?? row.cooldown_hours,
        patch.isActive !== undefined ? (patch.isActive ? 1 : 0) : row.is_active,
        patch.sortOrder ?? row.sort_order,
        now,
        id,
      );
    this.recordAuditLog(actorUserId, 'UPDATE_REWARD_ITEM', 'REWARD_ITEM', id, patch);
    return this.mapRewardItemForAdmin(this.findRewardItemById(id)!);
  }

  mapRewardItemForAdmin(row: RewardItemRow): RewardItemDTO {
    return {
      id: row.id,
      slug: row.slug,
      title: row.title,
      description: row.description,
      itemType: row.item_type,
      costCoins: row.cost_coins,
      iconKey: row.icon_key,
      visualConfig: safeJson(row.visual_config_json, {}),
      maxPerUser: row.max_per_user,
      cooldownHours: row.cooldown_hours,
      isActive: row.is_active === 1,
      sortOrder: row.sort_order,
      ownedCount: 0,
      isOwned: false,
      isEquipped: false,
      canPurchase: true,
      purchaseBlockReason: null,
    };
  }

  listUserRedemptions(userId: string): RewardRedemptionDTO[] {
    const rows = this.db
      .prepare(`
        SELECT r.*, i.title AS item_title, i.item_type
        FROM reward_redemptions r
        INNER JOIN reward_items i ON i.id = r.reward_item_id
        WHERE r.user_id = ?
        ORDER BY r.redeemed_at DESC
      `)
      .all(userId) as Array<{
      id: string;
      reward_item_id: string;
      item_title: string;
      item_type: RewardItemType;
      coin_cost: number;
      quantity: number;
      status: 'COMPLETED' | 'CONSUMED' | 'CANCELLED';
      redeemed_at: string;
    }>;

    return rows.map((r) => ({
      id: r.id,
      rewardItemId: r.reward_item_id,
      itemTitle: r.item_title,
      itemType: r.item_type,
      coinCost: r.coin_cost,
      quantity: r.quantity,
      status: r.status,
      redeemedAt: r.redeemed_at,
    }));
  }

  hasRedemptionIdempotencyKey(idempotencyKey: string): RewardRedemptionDTO | null {
    const row = this.db
      .prepare(`
        SELECT r.*, i.title AS item_title, i.item_type
        FROM reward_redemptions r
        INNER JOIN reward_items i ON i.id = r.reward_item_id
        WHERE r.idempotency_key = ?
      `)
      .get(idempotencyKey) as
      | {
          id: string;
          reward_item_id: string;
          item_title: string;
          item_type: RewardItemType;
          coin_cost: number;
          quantity: number;
          status: 'COMPLETED' | 'CONSUMED' | 'CANCELLED';
          redeemed_at: string;
        }
      | undefined;

    if (!row) return null;
    return {
      id: row.id,
      rewardItemId: row.reward_item_id,
      itemTitle: row.item_title,
      itemType: row.item_type,
      coinCost: row.coin_cost,
      quantity: row.quantity,
      status: row.status,
      redeemedAt: row.redeemed_at,
    };
  }

  insertRedemption(input: {
    userId: string;
    rewardItemId: string;
    coinCost: number;
    quantity: number;
    status: 'COMPLETED' | 'CONSUMED';
    idempotencyKey?: string;
  }): string {
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    this.db
      .prepare(`
        INSERT INTO reward_redemptions (
          id, user_id, reward_item_id, coin_cost, quantity, status, idempotency_key, redeemed_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        id,
        input.userId,
        input.rewardItemId,
        input.coinCost,
        input.quantity,
        input.status,
        input.idempotencyKey ?? null,
        now,
      );
    return id;
  }

  setEquippedCosmetic(
    userId: string,
    itemType: 'AVATAR_FRAME' | 'PROFILE_BADGE' | 'LESSON_THEME',
    itemId: string | null,
  ): void {
    const col =
      itemType === 'AVATAR_FRAME'
        ? 'equipped_avatar_frame_id'
        : itemType === 'PROFILE_BADGE'
          ? 'equipped_badge_id'
          : 'equipped_lesson_theme_id';

    this.db
      .prepare(`UPDATE user_gamification_profiles SET ${col} = ?, updated_at = ? WHERE user_id = ?`)
      .run(itemId, new Date().toISOString(), userId);
  }

  listUserOwnedCosmetics(userId: string): EquippedCosmeticDTO[] {
    const rows = this.db
      .prepare(`
        SELECT DISTINCT i.id, i.slug, i.title, i.item_type, i.icon_key, i.visual_config_json
        FROM reward_redemptions r
        INNER JOIN reward_items i ON i.id = r.reward_item_id
        WHERE r.user_id = ?
          AND r.status IN ('COMPLETED', 'CONSUMED')
          AND i.item_type IN ('AVATAR_FRAME', 'PROFILE_BADGE', 'LESSON_THEME')
        ORDER BY i.sort_order ASC
      `)
      .all(userId) as Array<{
      id: string;
      slug: string;
      title: string;
      item_type: 'AVATAR_FRAME' | 'PROFILE_BADGE' | 'LESSON_THEME';
      icon_key: string;
      visual_config_json: string;
    }>;

    return rows.map((r) => ({
      itemId: r.id,
      slug: r.slug,
      title: r.title,
      itemType: r.item_type,
      iconKey: r.icon_key,
      visualConfig: safeJson(r.visual_config_json, {}),
    }));
  }

  // =========================================================================
  // PEDAGOGICAL METRIC HELPERS (USED BY EVENT PROCESSOR & ACHIEVEMENTS)
  // =========================================================================

  getLessonContext(lessonId: string): {
    lessonId: string;
    lessonTitle: string;
    isReview: boolean;
    isOptional: boolean;
    unitId: string;
    unitTitle: string;
    courseId: string;
    courseTitle: string;
    courseDifficulty: CourseDifficulty;
    subjectId: string;
    subjectSlug: string;
    isCheckpointNode: boolean;
  } | null {
    const row = this.db
      .prepare(`
        SELECT
          l.id AS lesson_id,
          l.title AS lesson_title,
          l.is_review,
          l.is_optional,
          u.id AS unit_id,
          u.title AS unit_title,
          c.id AS course_id,
          c.title AS course_title,
          c.difficulty AS course_difficulty,
          s.id AS subject_id,
          s.slug AS subject_slug
        FROM lessons l
        INNER JOIN units u ON u.id = l.unit_id
        INNER JOIN courses c ON c.id = u.course_id
        INNER JOIN subjects s ON s.id = c.subject_id
        WHERE l.id = ?
      `)
      .get(lessonId) as
      | {
          lesson_id: string;
          lesson_title: string;
          is_review: number;
          is_optional: number;
          unit_id: string;
          unit_title: string;
          course_id: string;
          course_title: string;
          course_difficulty: CourseDifficulty;
          subject_id: string;
          subject_slug: string;
        }
      | undefined;

    if (!row) return null;

    const cp = this.db
      .prepare(`
        SELECT 1 AS found FROM learning_path_nodes
        WHERE lesson_id = ? AND node_type IN ('CHECKPOINT', 'CHAPTER_ASSESSMENT')
        LIMIT 1
      `)
      .get(lessonId) as { found: number } | undefined;

    return {
      lessonId: row.lesson_id,
      lessonTitle: row.lesson_title,
      isReview: row.is_review === 1,
      isOptional: row.is_optional === 1,
      unitId: row.unit_id,
      unitTitle: row.unit_title,
      courseId: row.course_id,
      courseTitle: row.course_title,
      courseDifficulty: row.course_difficulty,
      subjectId: row.subject_id,
      subjectSlug: row.subject_slug,
      isCheckpointNode: Boolean(cp),
    };
  }

  isUnitCompletedByUser(userId: string, unitId: string): boolean {
    const row = this.db
      .prepare(`
        SELECT
          COUNT(l.id) AS total_req,
          SUM(CASE WHEN p.status IN ('COMPLETED', 'MASTERED') THEN 1 ELSE 0 END) AS done_req
        FROM lessons l
        LEFT JOIN user_progress p ON p.lesson_id = l.id AND p.user_id = ?
        WHERE l.unit_id = ? AND l.publication_status = 'PUBLISHED' AND l.is_optional = 0
      `)
      .get(userId, unitId) as { total_req: number; done_req: number | null };

    return row.total_req > 0 && (row.done_req ?? 0) >= row.total_req;
  }

  isCourseCompletedByUser(userId: string, courseId: string): boolean {
    const row = this.db
      .prepare(`
        SELECT
          COUNT(l.id) AS total_req,
          SUM(CASE WHEN p.status IN ('COMPLETED', 'MASTERED') THEN 1 ELSE 0 END) AS done_req
        FROM lessons l
        INNER JOIN units u ON u.id = l.unit_id
        LEFT JOIN user_progress p ON p.lesson_id = l.id AND p.user_id = ?
        WHERE u.course_id = ? AND u.publication_status = 'PUBLISHED' AND l.publication_status = 'PUBLISHED' AND l.is_optional = 0
      `)
      .get(userId, courseId) as { total_req: number; done_req: number | null };

    return row.total_req > 0 && (row.done_req ?? 0) >= row.total_req;
  }

  getAchievementEvaluationMetrics(userId: string): {
    lessonsCompleted: number;
    lessonsMastered: number;
    coursesCompleted: number;
    totalXp: number;
    currentLevel: number;
    longestStreak: number;
    rewardsRedeemed: number;
    maxAccuracyRate: number;
    subjectLessonsCompleted: Record<string, number>;
  } {
    const profile = this.getUserProfile(userId);
    const streak = this.getStreakRecord(userId);

    const progressCounts = this.db
      .prepare(`
        SELECT
          SUM(CASE WHEN status IN ('COMPLETED', 'MASTERED') THEN 1 ELSE 0 END) AS completed_cnt,
          SUM(CASE WHEN status = 'MASTERED' THEN 1 ELSE 0 END) AS mastered_cnt
        FROM user_progress
        WHERE user_id = ?
      `)
      .get(userId) as { completed_cnt: number | null; mastered_cnt: number | null };

    const courseRow = this.db
      .prepare("SELECT COUNT(*) AS cnt FROM enrollments WHERE user_id = ? AND status = 'COMPLETED'")
      .get(userId) as { cnt: number };

    const rewardRow = this.db
      .prepare("SELECT COUNT(*) AS cnt FROM reward_redemptions WHERE user_id = ? AND status IN ('COMPLETED', 'CONSUMED')")
      .get(userId) as { cnt: number };

    const accRow = this.db
      .prepare(`
        SELECT MAX(sr.accuracy_rate) AS max_acc
        FROM session_results sr
        INNER JOIN lesson_sessions ls ON ls.id = sr.session_id
        WHERE ls.user_id = ?
      `)
      .get(userId) as { max_acc: number | null };

    const subjRows = this.db
      .prepare(`
        SELECT s.slug AS subject_slug, COUNT(p.id) AS cnt
        FROM user_progress p
        INNER JOIN lessons l ON l.id = p.lesson_id
        INNER JOIN units u ON u.id = l.unit_id
        INNER JOIN courses c ON c.id = u.course_id
        INNER JOIN subjects s ON s.id = c.subject_id
        WHERE p.user_id = ? AND p.status IN ('COMPLETED', 'MASTERED')
        GROUP BY s.slug
      `)
      .all(userId) as Array<{ subject_slug: string; cnt: number }>;

    const subjectLessonsCompleted: Record<string, number> = {};
    for (const r of subjRows) {
      subjectLessonsCompleted[r.subject_slug] = r.cnt;
    }

    return {
      lessonsCompleted: progressCounts.completed_cnt ?? 0,
      lessonsMastered: progressCounts.mastered_cnt ?? 0,
      coursesCompleted: courseRow.cnt,
      totalXp: profile.total_xp,
      currentLevel: profile.current_level,
      longestStreak: streak.longest_streak,
      rewardsRedeemed: rewardRow.cnt,
      maxAccuracyRate: accRow.max_acc ?? 0,
      subjectLessonsCompleted,
    };
  }

  getWeeklyXp(userId: string): number {
    const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
    const row = this.db
      .prepare('SELECT COALESCE(SUM(amount), 0) AS total FROM xp_transactions WHERE user_id = ? AND created_at >= ? AND amount > 0')
      .get(userId, since) as { total: number };
    return row.total;
  }

  recordAuditLog(
    actorUserId: string | null,
    action: string,
    entityType: string,
    entityId: string,
    details: Record<string, unknown>,
  ): void {
    this.db
      .prepare(`
        INSERT INTO gamification_audit_logs (id, actor_user_id, action, entity_type, entity_id, details_json, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        crypto.randomUUID(),
        actorUserId,
        action,
        entityType,
        entityId,
        JSON.stringify(details),
        new Date().toISOString(),
      );
  }

  listAuditLogs(limit = 50): GamificationAuditLogDTO[] {
    const rows = this.db
      .prepare(`
        SELECT l.*, up.display_name AS actor_display_name
        FROM gamification_audit_logs l
        LEFT JOIN user_profiles up ON up.user_id = l.actor_user_id
        ORDER BY l.created_at DESC
        LIMIT ?
      `)
      .all(limit) as Array<{
      id: string;
      actor_user_id: string | null;
      actor_display_name: string | null;
      action: string;
      entity_type: string;
      entity_id: string;
      details_json: string;
      created_at: string;
    }>;

    return rows.map((r) => ({
      id: r.id,
      actorUserId: r.actor_user_id,
      actorDisplayName: r.actor_display_name,
      action: r.action,
      entityType: r.entity_type,
      entityId: r.entity_id,
      details: safeJson(r.details_json, {}),
      createdAt: r.created_at,
    }));
  }
}
