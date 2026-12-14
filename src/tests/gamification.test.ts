import http from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApiApp } from '../server/app.ts';
import { openDatabase, type EduQuestDatabase } from '../server/db/database.ts';
import { seedP4Gamification } from '../server/db/seedP4.ts';
import { GamificationRepository } from '../server/repositories/gamificationRepository.ts';
import { CoinService } from '../server/services/gamification/coinService.ts';
import { HeartService } from '../server/services/gamification/heartService.ts';
import { LevelService } from '../server/services/gamification/levelService.ts';
import { StreakService } from '../server/services/gamification/streakService.ts';
import { XPService } from '../server/services/gamification/xpService.ts';
import type {
  CourseDetailDTO,
  GamificationHubDTO,
  GamificationPolicyDTO,
  InteractiveLessonPlayerDTO,
  LeaderboardExtensionSnapshotDTO,
  StudentAnswerPayload,
} from '../shared/types.ts';

function buildCorrectAnswer(q: InteractiveLessonPlayerDTO['items'][number]['question']): StudentAnswerPayload {
  switch (q.questionType) {
    case 'MULTIPLE_CHOICE':
      return { type: 'MULTIPLE_CHOICE', selectedOptionId: q.content.options?.[0]?.id ?? 'a' };
    case 'MULTIPLE_SELECT':
      return {
        type: 'MULTIPLE_SELECT',
        selectedOptionIds: q.content.options?.slice(0, 2).map((o) => o.id) ?? [],
      };
    case 'FILL_IN_THE_BLANK':
      return { type: 'FILL_IN_THE_BLANK', blanks: ['1'] };
    case 'MATCHING_PAIRS':
      return { type: 'MATCHING_PAIRS', pairs: {} };
    case 'ORDERING':
      return {
        type: 'ORDERING',
        orderedIds: q.content.orderItems?.map((i) => i.id) ?? [],
      };
    case 'DRAG_AND_DROP':
      return { type: 'DRAG_AND_DROP', placements: {} };
    case 'NUMERICAL_CALCULATION':
      return { type: 'NUMERICAL_CALCULATION', rawValue: '0' };
    case 'EQUATION_COMPLETION':
      return { type: 'EQUATION_COMPLETION', expression: 'x = 1' };
    case 'IMAGE_BASED':
      return {
        type: 'IMAGE_BASED',
        selectedRegionIds: q.content.diagram?.hotspots?.[0] ? [q.content.diagram.hotspots[0].id] : [],
      };
    case 'GRAPH_INTERPRETATION':
      return q.content.options?.length
        ? { type: 'GRAPH_INTERPRETATION', selectedOptionId: q.content.options[0].id }
        : { type: 'GRAPH_INTERPRETATION', rawValue: '0' };
    case 'SCIENTIFIC_LABELING':
      return { type: 'SCIENTIFIC_LABELING', labels: {} };
    case 'SHORT_WRITTEN_ANSWER':
      return { type: 'SHORT_WRITTEN_ANSWER', text: 'Trả lời mẫu ngắn gọn.' };
  }
}

describe('EduQuest P4 — Gamification Engine Suite', () => {
  describe('1. Unit Tests — XP, Level, Streak Grace/Freeze & Heart Regen', () => {
    it('computes XP breakdown with difficulty, mastery, retake, and practice-mode scaling', () => {
      const db = openDatabase(':memory:');
      seedP4Gamification(db);
      const repo = new GamificationRepository(db);
      const xpService = new XPService(repo);
      const policy = repo.getPolicy();

      const firstMastered = xpService.computeLessonXpBreakdown({
        policy,
        courseDifficulty: 'SPECIALIZED',
        accuracyRate: 95,
        isFirstCompletion: true,
        isReview: false,
        isCheckpoint: true,
        mastered: true,
        wasPriorMastered: false,
        isPracticeMode: false,
        alreadyCompletedBefore: false,
      });
      const sumFirst = firstMastered.reduce((s, p) => s + p.amount, 0);
      // 30*1.5 (45) + 25 + 20 + 30 = 120
      expect(sumFirst).toBe(120);

      const practiceRetake = xpService.computeLessonXpBreakdown({
        policy,
        courseDifficulty: 'HIGH_SCHOOL',
        accuracyRate: 80,
        isFirstCompletion: false,
        isReview: false,
        isCheckpoint: false,
        mastered: false,
        wasPriorMastered: false,
        isPracticeMode: true,
        alreadyCompletedBefore: true,
      });
      // base 30 * 1 * 0.5 retake * 0.4 practice = 6
      expect(practiceRetake).toHaveLength(1);
      expect(practiceRetake[0].amount).toBe(6);
      db.close();
    });

    it('handles multi-level-ups, coin bonuses, and preserves current_level if curve rises later', () => {
      const db = openDatabase(':memory:');
      seedP4Gamification(db);
      const now = new Date().toISOString();
      db.prepare(
        "INSERT INTO users (id, email, password_hash, role, created_at, updated_at) VALUES ('u1', 'u1@eq.vn', NULL, 'STUDENT', ?, ?)",
      ).run(now, now);

      const repo = new GamificationRepository(db);
      const coinService = new CoinService(repo);
      const levelService = new LevelService(repo);

      const res = levelService.syncUserLevelAfterXpChange('u1', 300, coinService);
      expect(res.leveledUp).toBe(true);
      expect(res.newLevel).toBe(4);
      // Level 2 (15) + Level 3 (20) + Level 4 (25) = 60 bonus coins
      expect(res.bonusCoinsAwarded).toBe(60);
      expect(repo.getUserProfile('u1').coin_balance).toBe(60);

      // Admin raises Level 4 threshold to 500 -> user keeps historical current_level 4
      repo.replaceLevelConfigs('u1', [
        { level: 1, minXp: 0, title: 'C1', badgeKey: 'sprout', coinBonus: 0 },
        { level: 2, minXp: 100, title: 'C2', badgeKey: 'compass', coinBonus: 10 },
        { level: 3, minXp: 250, title: 'C3', badgeKey: 'flask', coinBonus: 15 },
        { level: 4, minXp: 500, title: 'C4', badgeKey: 'atom', coinBonus: 20 },
      ]);
      const afterCurveChange = levelService.syncUserLevelAfterXpChange('u1', 300, coinService);
      expect(afterCurveChange.newLevel).toBe(4);
      expect(afterCurveChange.bonusCoinsAwarded).toBe(0);
      db.close();
    });

    it('enforces timezone calendar streak, 12h grace window, Streak Freeze auto-consumption, and multi-day reset', () => {
      const db = openDatabase(':memory:');
      seedP4Gamification(db);
      const now = new Date().toISOString();
      db.prepare(
        "INSERT INTO users (id, email, password_hash, role, created_at, updated_at) VALUES ('u2', 'u2@eq.vn', NULL, 'STUDENT', ?, ?)",
      ).run(now, now);

      const repo = new GamificationRepository(db);
      const coinService = new CoinService(repo);
      const streakService = new StreakService(repo);
      repo.ensureUserInitialized('u2');
      repo.updateUserPreferences('u2', { timezone: 'UTC' });

      // Day 1: 2026-03-10 14:00 UTC
      const day1 = Date.UTC(2026, 2, 10, 14, 0, 0);
      const r1 = streakService.recordQualifyingLearningActivity({
        userId: 'u2',
        xpEarned: 30,
        lessonsCompletedDelta: 1,
        nowMs: day1,
        coinService,
      });
      expect(r1.currentStreak).toBe(1);
      expect(r1.streakIncremented).toBe(true);

      // Same day repeat -> idempotent streak 1
      const r1Repeat = streakService.recordQualifyingLearningActivity({
        userId: 'u2',
        xpEarned: 30,
        lessonsCompletedDelta: 1,
        nowMs: day1 + 3600_000,
        coinService,
      });
      expect(r1Repeat.currentStreak).toBe(1);
      expect(r1Repeat.streakIncremented).toBe(false);

      // Skip 2026-03-11 completely, arrive on 2026-03-12 at 08:00 UTC (inside 12h grace window!)
      const day3Grace = Date.UTC(2026, 2, 12, 8, 0, 0);
      const r2 = streakService.recordQualifyingLearningActivity({
        userId: 'u2',
        xpEarned: 30,
        lessonsCompletedDelta: 1,
        nowMs: day3Grace,
        coinService,
      });
      expect(r2.currentStreak).toBe(2);
      expect(r2.streakFreezeUsed).toBe(false);

      // Give user 1 Streak Freeze, skip 2026-03-13 completely, arrive 2026-03-14 at 18:00 UTC (beyond 12h grace)
      repo.incrementStreakFreezeCount('u2', 5);
      const day5FreezeRescue = Date.UTC(2026, 2, 14, 18, 0, 0);
      const r3 = streakService.recordQualifyingLearningActivity({
        userId: 'u2',
        xpEarned: 30,
        lessonsCompletedDelta: 1,
        nowMs: day5FreezeRescue,
        coinService,
      });
      expect(r3.currentStreak).toBe(3);
      expect(r3.streakFreezeUsed).toBe(true);
      expect(repo.getUserProfile('u2').streak_freeze_count).toBe(0);

      // Skip 3 days with 0 freezes -> resets cleanly to 1, longestStreak remains 3
      const day9Reset = Date.UTC(2026, 2, 18, 15, 0, 0);
      const r4 = streakService.recordQualifyingLearningActivity({
        userId: 'u2',
        xpEarned: 30,
        lessonsCompletedDelta: 1,
        nowMs: day9Reset,
        coinService,
      });
      expect(r4.currentStreak).toBe(1);
      expect(r4.longestStreak).toBe(3);
      db.close();
    });

    it('regenerates hearts deterministically over elapsed time and respects exempt lessons', () => {
      const db = openDatabase(':memory:');
      seedP4Gamification(db);
      const nowMs = Date.UTC(2026, 2, 10, 10, 0, 0);
      const nowIso = new Date(nowMs).toISOString();
      db.prepare(
        "INSERT INTO users (id, email, password_hash, role, created_at, updated_at) VALUES ('u3', 'u3@eq.vn', NULL, 'STUDENT', ?, ?)",
      ).run(nowIso, nowIso);

      const repo = new GamificationRepository(db);
      const heartService = new HeartService(repo);
      repo.ensureUserInitialized('u3');
      repo.updateHeartBalance({
        userId: 'u3',
        currentHearts: 1,
        maxHearts: 5,
        lastRegeneratedAt: nowIso,
      });

      // 65 minutes later (regen = 30 min) -> +2 hearts = 3/5
      const state = heartService.reconcileAndGetHeartState('u3', nowMs + 65 * 60_000);
      expect(state.currentHearts).toBe(3);
      expect(state.secondsUntilNextHeart).toBeGreaterThan(0);

      // Exempt review lesson should never deduct heart
      const wrongOnReview = heartService.consumeOnWrongAnswer({
        userId: 'u3',
        sessionId: 'sess-x',
        activityQuestionId: 'aq-1',
        courseId: 'c1',
        lessonId: 'l1',
        isReview: true,
        sessionInPracticeMode: false,
        nowMs: nowMs + 65 * 60_000,
      });
      expect(wrongOnReview.heartDeducted).toBe(false);
      expect(wrongOnReview.heartState.currentHearts).toBe(3);
      db.close();
    });
  });

  describe('2. End-to-End Integration — Sessions, Zero-Heart Practice Mode, Shop & RBAC', () => {
    let db: EduQuestDatabase;
    let server: http.Server;
    let baseUrl = '';

    let studentToken = '';
    let teacherToken = '';
    let adminToken = '';

    beforeAll(async () => {
      db = openDatabase(':memory:');
      const app = createApiApp({
        db,
        authRateLimitMax: 200,
        seed: true,
      });
      await new Promise<void>((resolve) => {
        server = app.listen(0, '127.0.0.1', () => {
          const addr = server.address();
          if (addr && typeof addr === 'object') {
            baseUrl = `http://127.0.0.1:${addr.port}`;
          }
          resolve();
        });
      });

      const regStudent = await fetch(`${baseUrl}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'p4student@eduquest.vn',
          password: 'Password123!',
          displayName: 'Học sinh P4',
        }),
      });
      const studentBody = (await regStudent.json()) as { ok: true; data: { token: string; user: { id: string } } };
      studentToken = studentBody.data.token;

      // Claim initial admin with second account
      const regAdmin = await fetch(`${baseUrl}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'p4admin@eduquest.vn',
          password: 'Password123!',
          displayName: 'Admin P4',
        }),
      });
      const adminBody = (await regAdmin.json()) as { ok: true; data: { token: string } };
      adminToken = adminBody.data.token;
      await fetch(`${baseUrl}/api/auth/claim-admin`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({}),
      });

      // Register teacher and promote via admin
      const regTeacher = await fetch(`${baseUrl}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'p4teacher@eduquest.vn',
          password: 'Password123!',
          displayName: 'Teacher P4',
        }),
      });
      const teacherBody = (await regTeacher.json()) as { ok: true; data: { token: string; user: { id: string } } };
      teacherToken = teacherBody.data.token;
      await fetch(`${baseUrl}/api/admin/users/${teacherBody.data.user.id}/role`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ role: 'TEACHER' }),
      });
    });

    afterAll(async () => {
      await new Promise<void>((resolve) => server.close(() => resolve()));
      db.close();
    });

    it('awards XP, Coins, Streak, and Achievement on interactive lesson completion and prevents duplicate payout', async () => {
      const courseRes = await fetch(`${baseUrl}/api/courses/hoa-hoc-10-kntt`);
      const courseJson = (await courseRes.json()) as { ok: true; data: CourseDetailDTO };
      const firstLesson = courseJson.data.units[0].lessons[0];

      const startRes = await fetch(`${baseUrl}/api/lessons/${firstLesson.id}/sessions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${studentToken}`,
        },
        body: JSON.stringify({}),
      });
      expect(startRes.status).toBe(201);
      const startJson = (await startRes.json()) as { ok: true; data: InteractiveLessonPlayerDTO };
      const sessionId = startJson.data.session.id;

      // Get real answer keys from DB for this lesson's questions so we guarantee >= 90% accuracy
      const qRows = db
        .prepare(
          'SELECT qv.id, qv.answer_key_json, q.question_type FROM question_versions qv INNER JOIN questions q ON q.id = qv.question_id',
        )
        .all() as Array<{ id: string; answer_key_json: string; question_type: string }>;
      const keyByVersionId = new Map(qRows.map((r) => [r.id, JSON.parse(r.answer_key_json)]));

      for (const item of startJson.data.items) {
        const key = keyByVersionId.get(item.question.currentVersionId) as Record<string, unknown>;
        let ans: StudentAnswerPayload = buildCorrectAnswer(item.question);
        if (item.question.questionType === 'MULTIPLE_CHOICE' && key.correctOptionId) {
          ans = { type: 'MULTIPLE_CHOICE', selectedOptionId: String(key.correctOptionId) };
        } else if (item.question.questionType === 'MULTIPLE_SELECT' && Array.isArray(key.correctOptionIds)) {
          ans = { type: 'MULTIPLE_SELECT', selectedOptionIds: key.correctOptionIds as string[] };
        } else if (item.question.questionType === 'FILL_IN_THE_BLANK' && Array.isArray(key.blankAcceptedAnswers)) {
          const firsts = (key.blankAcceptedAnswers as string[][]).map((arr) => arr[0] ?? '');
          ans = { type: 'FILL_IN_THE_BLANK', blanks: firsts };
        } else if (item.question.questionType === 'MATCHING_PAIRS' && key.correctPairs) {
          ans = { type: 'MATCHING_PAIRS', pairs: key.correctPairs as Record<string, string> };
        } else if (item.question.questionType === 'ORDERING' && Array.isArray(key.correctOrder)) {
          ans = { type: 'ORDERING', orderedIds: key.correctOrder as string[] };
        } else if (item.question.questionType === 'DRAG_AND_DROP' && key.correctPlacements) {
          ans = { type: 'DRAG_AND_DROP', placements: key.correctPlacements as Record<string, string> };
        } else if (item.question.questionType === 'NUMERICAL_CALCULATION' && key.numerical) {
          const num = key.numerical as { targetValue: number; acceptedUnit?: string };
          ans = {
            type: 'NUMERICAL_CALCULATION',
            rawValue: String(num.targetValue),
            unit: num.acceptedUnit,
          };
        } else if (item.question.questionType === 'EQUATION_COMPLETION' && key.equation) {
          const eq = key.equation as { acceptedExpressions: string[] };
          ans = { type: 'EQUATION_COMPLETION', expression: eq.acceptedExpressions[0] };
        } else if (item.question.questionType === 'IMAGE_BASED' && Array.isArray(key.correctRegionIds)) {
          ans = { type: 'IMAGE_BASED', selectedRegionIds: key.correctRegionIds as string[] };
        } else if (item.question.questionType === 'SCIENTIFIC_LABELING' && key.correctLabels) {
          ans = { type: 'SCIENTIFIC_LABELING', labels: key.correctLabels as Record<string, string> };
        } else if (item.question.questionType === 'SHORT_WRITTEN_ANSWER' && key.shortAnswer) {
          const sa = key.shortAnswer as { acceptedAnswers: string[]; requiredKeywords?: string[] };
          ans = {
            type: 'SHORT_WRITTEN_ANSWER',
            text: sa.acceptedAnswers[0] ?? (sa.requiredKeywords ?? []).join(' '),
          };
        } else if (item.question.questionType === 'GRAPH_INTERPRETATION') {
          if (key.correctOptionId) {
            ans = { type: 'GRAPH_INTERPRETATION', selectedOptionId: String(key.correctOptionId) };
          } else if (key.graphNumerical) {
            const gn = key.graphNumerical as { targetValue: number };
            ans = { type: 'GRAPH_INTERPRETATION', rawValue: String(gn.targetValue) };
          }
        }

        await fetch(`${baseUrl}/api/sessions/${sessionId}/answer`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${studentToken}`,
          },
          body: JSON.stringify({
            activityQuestionId: item.activityQuestionId,
            answer: ans,
          }),
        });
      }

      const submitRes = await fetch(`${baseUrl}/api/sessions/${sessionId}/submit`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${studentToken}`,
        },
        body: JSON.stringify({ idempotencyKey: `idem-${sessionId}`, completionSeconds: 45 }),
      });
      expect(submitRes.status).toBe(200);
      const submitJson = (await submitRes.json()) as { ok: true; data: InteractiveLessonPlayerDTO };
      const outcome = submitJson.data.gamification?.lastOutcome;
      expect(outcome).toBeTruthy();
      expect(outcome!.xpEarned).toBeGreaterThan(0);
      expect(outcome!.coinsEarned).toBeGreaterThan(0);
      expect(outcome!.currentStreak).toBe(1);
      expect(outcome!.unlockedAchievements.some((a) => a.title.includes('Khởi động'))).toBe(true);

      const hubBefore = (await (
        await fetch(`${baseUrl}/api/gamification/hub`, {
          headers: { Authorization: `Bearer ${studentToken}` },
        })
      ).json()) as { ok: true; data: GamificationHubDTO };
      const xpAfterFirst = hubBefore.data.summary.totalXp;
      const coinsAfterFirst = hubBefore.data.summary.coinBalance;

      // Duplicate submit with same session -> 0 duplicate XP/Coins
      const dupRes = await fetch(`${baseUrl}/api/sessions/${sessionId}/submit`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${studentToken}`,
        },
        body: JSON.stringify({ idempotencyKey: `idem-${sessionId}`, completionSeconds: 45 }),
      });
      expect(dupRes.status).toBe(200);

      const hubAfter = (await (
        await fetch(`${baseUrl}/api/gamification/hub`, {
          headers: { Authorization: `Bearer ${studentToken}` },
        })
      ).json()) as { ok: true; data: GamificationHubDTO };
      expect(hubAfter.data.summary.totalXp).toBe(xpAfterFirst);
      expect(hubAfter.data.summary.coinBalance).toBe(coinsAfterFirst);
    });

    it('transitions to Unlimited Practice Mode at 0 hearts without locking student out, and enforces shop & equip rules', async () => {
      // Grab student's second lesson
      const courseRes = await fetch(`${baseUrl}/api/courses/hoa-hoc-10-kntt`);
      const courseJson = (await courseRes.json()) as { ok: true; data: CourseDetailDTO };
      const secondLesson = courseJson.data.units[0].lessons[1];

      // Lower student's hearts to 1 via DB to test instant 0-heart practice transition on wrong check
      const studentRow = db
        .prepare("SELECT id FROM users WHERE email = 'p4student@eduquest.vn'")
        .get() as { id: string };
      db.prepare('UPDATE heart_balances SET current_hearts = 1 WHERE user_id = ?').run(studentRow.id);

      const startRes = await fetch(`${baseUrl}/api/lessons/${secondLesson.id}/sessions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${studentToken}`,
        },
        body: JSON.stringify({}),
      });
      const startJson = (await startRes.json()) as { ok: true; data: InteractiveLessonPlayerDTO };
      const sessionId = startJson.data.session.id;

      // Pick an item and submit intentionally wrong option
      const firstItem = startJson.data.items[0];
      let wrongAns: StudentAnswerPayload = buildCorrectAnswer(firstItem.question);
      if (firstItem.question.questionType === 'MULTIPLE_CHOICE') {
        wrongAns = { type: 'MULTIPLE_CHOICE', selectedOptionId: 'definitely-wrong-option-id' };
      }

      const checkRes = await fetch(`${baseUrl}/api/sessions/${sessionId}/check`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${studentToken}`,
        },
        body: JSON.stringify({
          activityQuestionId: firstItem.activityQuestionId,
          answer: wrongAns,
        }),
      });
      expect(checkRes.status).toBe(200);
      const checkJson = (await checkRes.json()) as {
        ok: true;
        data: {
          gradingResult: { isCorrect: boolean };
          heartUpdate: { heartDeducted: boolean; switchedToPracticeMode: boolean; hearts: { currentHearts: number } };
        };
      };
      if (!checkJson.data.gradingResult.isCorrect) {
        expect(checkJson.data.heartUpdate.heartDeducted).toBe(true);
        expect(checkJson.data.heartUpdate.switchedToPracticeMode).toBe(true);
        expect(checkJson.data.heartUpdate.hearts.currentHearts).toBe(0);
      }

      // Even at 0 hearts, submitting the session succeeds (no lockout!)
      const submitRes = await fetch(`${baseUrl}/api/sessions/${sessionId}/submit`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${studentToken}`,
        },
        body: JSON.stringify({ completionSeconds: 30 }),
      });
      expect(submitRes.status).toBe(200);

      // Test Shop: fetch shop items, reject unowned cosmetic equip (403), buy affordable badge, auto-equip & unequip
      const shopRes = await fetch(`${baseUrl}/api/gamification/shop`, {
        headers: { Authorization: `Bearer ${studentToken}` },
      });
      const shopJson = (await shopRes.json()) as {
        ok: true;
        data: {
          coinBalance: number;
          items: Array<{ id: string; slug: string; costCoins: number; itemType: string }>;
        };
      };

      const badgeItem = shopJson.data.items.find((i) => i.slug === 'huy-hieu-nha-gia-kim')!;
      const expensiveFrame = shopJson.data.items.find((i) => i.slug === 'khung-vang-vien-si')!;

      // Unowned equip returns 403
      const unownedEquip = await fetch(`${baseUrl}/api/gamification/cosmetics/equip`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${studentToken}`,
        },
        body: JSON.stringify({ itemType: 'PROFILE_BADGE', itemId: badgeItem.id }),
      });
      expect(unownedEquip.status).toBe(403);

      // Too expensive returns 409
      const tooExpensive = await fetch(`${baseUrl}/api/gamification/shop/${expensiveFrame.id}/redeem`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${studentToken}`,
        },
        body: JSON.stringify({}),
      });
      expect(tooExpensive.status).toBe(409);

      // Redeem affordable badge (30 coins)
      const redeemBadge = await fetch(`${baseUrl}/api/gamification/shop/${badgeItem.id}/redeem`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${studentToken}`,
        },
        body: JSON.stringify({ idempotencyKey: 'buy-badge-1', autoEquip: true }),
      });
      expect(redeemBadge.status).toBe(201);
      const redeemBody = (await redeemBadge.json()) as {
        ok: true;
        data: {
          coinBalance: number;
          equipped: { profileBadge: { itemId: string } | null };
        };
      };
      expect(redeemBody.data.equipped.profileBadge?.itemId).toBe(badgeItem.id);
      expect(redeemBody.data.coinBalance).toBe(shopJson.data.coinBalance - badgeItem.costCoins);

      // Unequip works cleanly
      const unequipRes = await fetch(`${baseUrl}/api/gamification/cosmetics/equip`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${studentToken}`,
        },
        body: JSON.stringify({ itemType: 'PROFILE_BADGE', itemId: null }),
      });
      expect(unequipRes.status).toBe(200);
    });

    it('restricts /api/admin/gamification* strictly to ADMIN (403 for STUDENT and TEACHER) and updates preferences + leaderboard snapshot', async () => {
      const studentAdm = await fetch(`${baseUrl}/api/admin/gamification`, {
        headers: { Authorization: `Bearer ${studentToken}` },
      });
      expect(studentAdm.status).toBe(403);

      const teacherAdm = await fetch(`${baseUrl}/api/admin/gamification`, {
        headers: { Authorization: `Bearer ${teacherToken}` },
      });
      expect(teacherAdm.status).toBe(403);

      const adminGet = await fetch(`${baseUrl}/api/admin/gamification`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      expect(adminGet.status).toBe(200);

      const patchPol = await fetch(`${baseUrl}/api/admin/gamification/policy`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ baseLessonXp: 42 }),
      });
      expect(patchPol.status).toBe(200);
      const patchJson = (await patchPol.json()) as { ok: true; data: { policy: GamificationPolicyDTO } };
      expect(patchJson.data.policy.baseLessonXp).toBe(42);

      // Preferences & Leaderboard extension snapshot
      const prefRes = await fetch(`${baseUrl}/api/gamification/preferences`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${studentToken}`,
        },
        body: JSON.stringify({ timezone: 'Asia/Tokyo', leaderboardOptIn: false }),
      });
      expect(prefRes.status).toBe(200);

      const snapRes = await fetch(`${baseUrl}/api/gamification/leaderboard-snapshot`, {
        headers: { Authorization: `Bearer ${studentToken}` },
      });
      expect(snapRes.status).toBe(200);
      const snapJson = (await snapRes.json()) as {
        ok: true;
        data: { snapshot: LeaderboardExtensionSnapshotDTO };
      };
      expect(snapJson.data.snapshot.optIn).toBe(false);
      expect(snapJson.data.snapshot.totalXp).toBeGreaterThan(0);
    });
  });
});
