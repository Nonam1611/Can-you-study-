import type { StreakStateDTO } from '../../../shared/types.ts';
import type { GamificationRepository } from '../../repositories/gamificationRepository.ts';
import type { CoinService } from './coinService.ts';

export function getLocalDateString(nowMs: number, timeZone: string): string {
  try {
    const fmt = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    return fmt.format(new Date(nowMs));
  } catch {
    return new Date(nowMs).toISOString().slice(0, 10);
  }
}

export function getLocalHourFraction(nowMs: number, timeZone: string): number {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hour12: false,
      hour: '2-digit',
      minute: '2-digit',
    }).formatToParts(new Date(nowMs));
    const h = Number(parts.find((p) => p.type === 'hour')?.value ?? '0') % 24;
    const m = Number(parts.find((p) => p.type === 'minute')?.value ?? '0');
    return h + m / 60;
  } catch {
    const d = new Date(nowMs);
    return d.getUTCHours() + d.getUTCMinutes() / 60;
  }
}

export function addDaysToLocalDate(localDate: string, deltaDays: number): string {
  const [y, m, d] = localDate.split('-').map(Number);
  const utc = Date.UTC(y, m - 1, d + deltaDays);
  return new Date(utc).toISOString().slice(0, 10);
}

export function diffLocalCalendarDays(fromDate: string, toDate: string): number {
  const [y1, m1, d1] = fromDate.split('-').map(Number);
  const [y2, m2, d2] = toDate.split('-').map(Number);
  const t1 = Date.UTC(y1, m1 - 1, d1);
  const t2 = Date.UTC(y2, m2 - 1, d2);
  return Math.round((t2 - t1) / (24 * 60 * 60 * 1000));
}

export function localDateHourToIso(localDate: string, hour: number, timeZone: string): string {
  const [y, m, d] = localDate.split('-').map(Number);
  const approxUtc = Date.UTC(y, m - 1, d, hour, 0, 0);
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour12: false,
      hour: '2-digit',
      minute: '2-digit',
    }).formatToParts(new Date(approxUtc));
    const ly = Number(parts.find((p) => p.type === 'year')?.value ?? y);
    const lm = Number(parts.find((p) => p.type === 'month')?.value ?? m);
    const ld = Number(parts.find((p) => p.type === 'day')?.value ?? d);
    const lh = Number(parts.find((p) => p.type === 'hour')?.value ?? hour) % 24;
    const lmin = Number(parts.find((p) => p.type === 'minute')?.value ?? 0);
    const renderedAsUtc = Date.UTC(ly, lm - 1, ld, lh, lmin, 0);
    const offsetMs = renderedAsUtc - approxUtc;
    return new Date(approxUtc - offsetMs).toISOString();
  } catch {
    return new Date(approxUtc).toISOString();
  }
}

export class StreakService {
  private readonly repo: GamificationRepository;

  constructor(repo: GamificationRepository) {
    this.repo = repo;
  }

  getStreakState(userId: string, nowMs: number = Date.now()): StreakStateDTO {
    const policy = this.repo.getPolicy();
    const profile = this.repo.getUserProfile(userId);
    const rec = this.repo.getStreakRecord(userId);
    const timezone = profile.timezone || 'Asia/Ho_Chi_Minh';
    const todayLocal = getLocalDateString(nowMs, timezone);
    const localHour = getLocalHourFraction(nowMs, timezone);

    let effectiveStreak = rec.current_streak;
    let activeToday = false;
    let inGraceWindow = false;
    let graceExpiresAt = rec.grace_expires_at;

    if (rec.last_active_local_date) {
      const diff = diffLocalCalendarDays(rec.last_active_local_date, todayLocal);
      if (diff <= 0) {
        activeToday = true;
        graceExpiresAt = localDateHourToIso(
          addDaysToLocalDate(todayLocal, 2),
          policy.streakGraceHours,
          timezone,
        );
      } else if (diff === 1) {
        // Yesterday active, today still open (+ grace window until tomorrow noon)
        graceExpiresAt = localDateHourToIso(
          addDaysToLocalDate(todayLocal, 1),
          policy.streakGraceHours,
          timezone,
        );
      } else if (diff === 2 && localHour < policy.streakGraceHours) {
        inGraceWindow = effectiveStreak > 0;
        graceExpiresAt = localDateHourToIso(todayLocal, policy.streakGraceHours, timezone);
      } else if (diff === 2 && profile.streak_freeze_count > 0 && effectiveStreak > 0) {
        // Streak freeze will rescue upon next qualifying activity or if already frozen
        inGraceWindow = false;
      } else if (diff > 2 || (diff === 2 && localHour >= policy.streakGraceHours && profile.streak_freeze_count <= 0)) {
        effectiveStreak = 0;
      }
    }

    return {
      currentStreak: effectiveStreak,
      longestStreak: rec.longest_streak,
      timezone,
      lastActiveLocalDate: rec.last_active_local_date,
      lastQualifiedAt: rec.last_qualified_at,
      graceExpiresAt,
      activeToday,
      inGraceWindow,
      streakFreezeCount: profile.streak_freeze_count,
      streakFreezeMaxInventory: policy.streakFreezeMaxInventory,
      recentActivities: this.repo.listRecentStreakActivities(userId, 14),
    };
  }

  /**
   * Evaluates and records a qualifying learning event for streak continuity.
   * Safe across DST, timezones, and duplicate same-day completions.
   */
  recordQualifyingLearningActivity(input: {
    userId: string;
    xpEarned: number;
    lessonsCompletedDelta: number;
    nowMs?: number;
    coinService?: CoinService;
  }): {
    streakIncremented: boolean;
    streakFreezeUsed: boolean;
    milestoneCoinsAwarded: number;
    currentStreak: number;
    longestStreak: number;
  } {
    const nowMs = input.nowMs ?? Date.now();
    const policy = this.repo.getPolicy();
    const profile = this.repo.getUserProfile(input.userId);
    const rec = this.repo.getStreakRecord(input.userId);
    const timezone = profile.timezone || 'Asia/Ho_Chi_Minh';
    const todayLocal = getLocalDateString(nowMs, timezone);
    const localHour = getLocalHourFraction(nowMs, timezone);

    this.repo.upsertStreakActivity({
      userId: input.userId,
      localDate: todayLocal,
      activityStatus: 'ACTIVE',
      xpDelta: Math.max(0, input.xpEarned),
      lessonsDelta: Math.max(0, input.lessonsCompletedDelta),
    });

    // Check daily XP qualification threshold
    const todayActivity = this.repo
      .listRecentStreakActivities(input.userId, 3)
      .find((a) => a.localDate === todayLocal);
    const todayXp = todayActivity?.xpEarned ?? input.xpEarned;

    if (todayXp < policy.streakDailyMinXp && input.lessonsCompletedDelta <= 0) {
      return {
        streakIncremented: false,
        streakFreezeUsed: false,
        milestoneCoinsAwarded: 0,
        currentStreak: rec.current_streak,
        longestStreak: rec.longest_streak,
      };
    }

    let nextStreak = rec.current_streak;
    let streakIncremented = false;
    let streakFreezeUsed = false;

    if (!rec.last_active_local_date) {
      nextStreak = 1;
      streakIncremented = true;
    } else {
      const diff = diffLocalCalendarDays(rec.last_active_local_date, todayLocal);
      if (diff <= 0) {
        // Already qualified on this local date: idempotent!
        if (nextStreak === 0) {
          nextStreak = 1;
          streakIncremented = true;
        }
      } else if (diff === 1) {
        nextStreak = rec.current_streak + 1;
        streakIncremented = true;
      } else if (diff === 2 && localHour < policy.streakGraceHours) {
        // Inside the 12-hour grace window past missed day's midnight
        nextStreak = rec.current_streak + 1;
        streakIncremented = true;
      } else if (diff === 2 && profile.streak_freeze_count > 0 && rec.current_streak > 0) {
        // Automatically consume 1 Streak Freeze to rescue the missed calendar day
        const consumed = this.repo.decrementStreakFreezeCount(input.userId);
        if (consumed) {
          streakFreezeUsed = true;
          const missedDate = addDaysToLocalDate(rec.last_active_local_date, 1);
          this.repo.upsertStreakActivity({
            userId: input.userId,
            localDate: missedDate,
            activityStatus: 'FROZEN',
            xpDelta: 0,
            lessonsDelta: 0,
          });
          nextStreak = rec.current_streak + 1;
          streakIncremented = true;
        } else {
          nextStreak = 1;
          streakIncremented = true;
        }
      } else {
        // Missed beyond grace window without freeze -> reset cleanly to 1
        nextStreak = 1;
        streakIncremented = true;
      }
    }

    const nextLongest = Math.max(rec.longest_streak, nextStreak);
    const nextGraceIso = localDateHourToIso(
      addDaysToLocalDate(todayLocal, 2),
      policy.streakGraceHours,
      timezone,
    );

    this.repo.updateStreakRecord({
      userId: input.userId,
      currentStreak: nextStreak,
      longestStreak: nextLongest,
      lastActiveLocalDate: todayLocal,
      lastQualifiedAt: new Date(nowMs).toISOString(),
      graceExpiresAt: nextGraceIso,
    });

    let milestoneCoinsAwarded = 0;
    if (
      streakIncremented &&
      nextStreak > 0 &&
      (nextStreak === 3 || nextStreak % 7 === 0) &&
      policy.streakMilestoneCoins > 0 &&
      input.coinService
    ) {
      const coinRes = input.coinService.awardCoins({
        userId: input.userId,
        sourceType: 'STREAK_MILESTONE',
        sourceId: `streak:${nextStreak}`,
        idempotencyKey: `streak-milestone:${input.userId}:${todayLocal}:s${nextStreak}`,
        amount: policy.streakMilestoneCoins,
        description: `Thưởng mốc chuỗi học ${nextStreak} ngày liên tiếp`,
      });
      milestoneCoinsAwarded = coinRes.awardedAmount;
    }

    return {
      streakIncremented,
      streakFreezeUsed,
      milestoneCoinsAwarded,
      currentStreak: nextStreak,
      longestStreak: nextLongest,
    };
  }
}
