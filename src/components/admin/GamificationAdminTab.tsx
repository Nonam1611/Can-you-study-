import React, { useCallback, useEffect, useState } from 'react';
import { Plus, Save, ShieldAlert } from 'lucide-react';
import { apiRequest, ApiClientError } from '../../lib/api.ts';
import {
  ACHIEVEMENT_CATEGORY_LABELS,
  REWARD_TYPE_LABELS,
} from '../../lib/gamificationVisuals.ts';
import type {
  AchievementCategory,
  AchievementCriteriaType,
  AchievementDTO,
  GamificationAuditLogDTO,
  GamificationPolicyDTO,
  LevelConfigDTO,
  RewardItemDTO,
  RewardItemType,
} from '../../shared/types.ts';
import { Button } from '../ui/button.tsx';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../ui/card.tsx';
import { Input, Label } from '../ui/input.tsx';

interface AdminGamificationData {
  policy: GamificationPolicyDTO;
  levels: LevelConfigDTO[];
  achievements: AchievementDTO[];
  rewardItems: RewardItemDTO[];
  auditLogs: GamificationAuditLogDTO[];
}

export function GamificationAdminTab() {
  const [data, setData] = useState<AdminGamificationData | null>(null);
  const [policyDraft, setPolicyDraft] = useState<GamificationPolicyDTO | null>(null);
  const [levelsDraft, setLevelsDraft] = useState<LevelConfigDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null,
  );

  // Create achievement state
  const [newAchTitle, setNewAchTitle] = useState('');
  const [newAchSlug, setNewAchSlug] = useState('');
  const [newAchDesc, setNewAchDesc] = useState('');
  const [newAchCat, setNewAchCat] = useState<AchievementCategory>('LEARNING');
  const [newAchCriteria, setNewAchCriteria] = useState<AchievementCriteriaType>('LESSONS_COMPLETED');
  const [newAchTarget, setNewAchTarget] = useState(5);
  const [newAchXp, setNewAchXp] = useState(30);
  const [newAchCoins, setNewAchCoins] = useState(20);

  // Create reward item state
  const [newItemTitle, setNewItemTitle] = useState('');
  const [newItemSlug, setNewItemSlug] = useState('');
  const [newItemDesc, setNewItemDesc] = useState('');
  const [newItemType, setNewItemType] = useState<RewardItemType>('PROFILE_BADGE');
  const [newItemCost, setNewItemCost] = useState(50);

  const loadConfig = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<AdminGamificationData>('/api/admin/gamification');
      setData(res);
      setPolicyDraft(res.policy);
      setLevelsDraft(res.levels);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof ApiClientError ? err.message : 'Không thể tải cấu hình gamification.',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadConfig();
  }, [loadConfig]);

  const handleSavePolicy = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!policyDraft) return;
    setSaving(true);
    setFeedback(null);
    try {
      await apiRequest('/api/admin/gamification/policy', {
        method: 'PATCH',
        body: JSON.stringify({
          baseLessonXp: Number(policyDraft.baseLessonXp),
          firstCompletionBonusXp: Number(policyDraft.firstCompletionBonusXp),
          masteryBonusXp: Number(policyDraft.masteryBonusXp),
          reviewLessonXp: Number(policyDraft.reviewLessonXp),
          unitCompletionXp: Number(policyDraft.unitCompletionXp),
          courseCompletionXp: Number(policyDraft.courseCompletionXp),
          checkpointBonusXp: Number(policyDraft.checkpointBonusXp),
          practiceModeXpMultiplier: Number(policyDraft.practiceModeXpMultiplier),
          baseLessonCoins: Number(policyDraft.baseLessonCoins),
          masteryBonusCoins: Number(policyDraft.masteryBonusCoins),
          unitCompletionCoins: Number(policyDraft.unitCompletionCoins),
          courseCompletionCoins: Number(policyDraft.courseCompletionCoins),
          streakMilestoneCoins: Number(policyDraft.streakMilestoneCoins),
          maxHearts: Number(policyDraft.maxHearts),
          heartRegenMinutes: Number(policyDraft.heartRegenMinutes),
          heartsEnabled: Boolean(policyDraft.heartsEnabled),
          streakGraceHours: Number(policyDraft.streakGraceHours),
          streakDailyMinXp: Number(policyDraft.streakDailyMinXp),
          streakFreezeMaxInventory: Number(policyDraft.streakFreezeMaxInventory),
        }),
      });
      setFeedback({ type: 'success', text: 'Đã cập nhật quy tắc kinh tế XP / Tim / Chuỗi / Xu.' });
      await loadConfig();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof ApiClientError ? err.message : 'Lỗi cập nhật quy tắc.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleSaveLevels = async () => {
    setSaving(true);
    setFeedback(null);
    try {
      await apiRequest('/api/admin/gamification/levels', {
        method: 'PUT',
        body: JSON.stringify({
          levels: levelsDraft.map((l) => ({
            level: Number(l.level),
            minXp: Number(l.minXp),
            title: l.title,
            badgeKey: l.badgeKey,
            coinBonus: Number(l.coinBonus),
          })),
        }),
      });
      setFeedback({ type: 'success', text: 'Đã lưu đường cong cấp độ mới.' });
      await loadConfig();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof ApiClientError ? err.message : 'Lỗi cập nhật cấp độ.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleCreateAchievement = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      await apiRequest('/api/admin/gamification/achievements', {
        method: 'POST',
        body: JSON.stringify({
          slug: newAchSlug,
          title: newAchTitle,
          description: newAchDesc,
          category: newAchCat,
          iconKey: 'award',
          criteriaType: newAchCriteria,
          criteriaTarget: Number(newAchTarget),
          rewardXp: Number(newAchXp),
          rewardCoins: Number(newAchCoins),
          isHidden: false,
          isActive: true,
        }),
      });
      setNewAchTitle('');
      setNewAchSlug('');
      setNewAchDesc('');
      setFeedback({ type: 'success', text: 'Đã tạo thành tích mới.' });
      await loadConfig();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof ApiClientError ? err.message : 'Không thể tạo thành tích.',
      });
    }
  };

  const handleToggleAchievement = async (ach: AchievementDTO) => {
    setFeedback(null);
    try {
      await apiRequest(`/api/admin/gamification/achievements/${ach.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !ach.isActive }),
      });
      setFeedback({
        type: 'success',
        text: `Đã ${ach.isActive ? 'tạm ẩn' : 'kích hoạt'} thành tích "${ach.title}".`,
      });
      await loadConfig();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof ApiClientError ? err.message : 'Không thể cập nhật thành tích.',
      });
    }
  };

  const handleCreateRewardItem = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      await apiRequest('/api/admin/gamification/reward-items', {
        method: 'POST',
        body: JSON.stringify({
          slug: newItemSlug,
          title: newItemTitle,
          description: newItemDesc,
          itemType: newItemType,
          costCoins: Number(newItemCost),
          iconKey: 'sparkles',
          visualConfig: {
            accentHex: '#0284C7',
            badgeText: newItemType === 'PROFILE_BADGE' ? newItemTitle : undefined,
          },
          maxPerUser:
            newItemType === 'STREAK_FREEZE' || newItemType === 'HEART_REFILL' ? null : 1,
          cooldownHours: 0,
          isActive: true,
        }),
      });
      setNewItemTitle('');
      setNewItemSlug('');
      setNewItemDesc('');
      setFeedback({ type: 'success', text: 'Đã thêm vật phẩm mới vào Cửa hàng.' });
      await loadConfig();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof ApiClientError ? err.message : 'Không thể tạo vật phẩm.',
      });
    }
  };

  const handleToggleRewardItem = async (item: RewardItemDTO) => {
    setFeedback(null);
    try {
      await apiRequest(`/api/admin/gamification/reward-items/${item.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !item.isActive }),
      });
      setFeedback({
        type: 'success',
        text: `Đã ${item.isActive ? 'ngừng bán' : 'mở bán'} "${item.title}".`,
      });
      await loadConfig();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof ApiClientError ? err.message : 'Không thể cập nhật vật phẩm.',
      });
    }
  };

  if (loading) {
    return <div className="h-64 animate-pulse rounded-xl bg-slate-200 dark:bg-slate-800" />;
  }

  if (!data || !policyDraft) {
    return (
      <div className="rounded-xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-900 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200">
        {feedback?.text ?? 'Không tải được dữ liệu quản trị gamification.'}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2 rounded-xl border border-sky-200 bg-sky-50/70 px-4 py-3 text-xs text-sky-950 dark:border-cyan-900/60 dark:bg-cyan-950/30 dark:text-cyan-200">
        <ShieldAlert className="h-4 w-4 shrink-0" />
        <span>
          Bảng điều khiển Kinh tế &amp; Quy tắc Phần thưởng chỉ dành riêng cho Quản trị viên (ADMIN). Mọi thay đổi đều ghi nhận vào Nhật ký Kiểm toán.
        </span>
      </div>

      {feedback && (
        <div
          role="status"
          className={`rounded-lg border px-4 py-3 text-sm ${
            feedback.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-200'
              : 'border-rose-200 bg-rose-50 text-rose-900 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-200'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Policy Config */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Cấu hình Quy tắc XP, Xu, Tim &amp; Chuỗi</CardTitle>
          <CardDescription>
            Thay đổi có hiệu lực ngay với các phiên học tiếp theo và vẫn bảo toàn lịch sử XP/Thành tích đã đạt.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSavePolicy} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-4">
              <div className="space-y-1.5">
                <Label htmlFor="pol-base-xp">XP bài học cơ bản</Label>
                <Input
                  id="pol-base-xp"
                  type="number"
                  min={1}
                  value={policyDraft.baseLessonXp}
                  onChange={(e) =>
                    setPolicyDraft({ ...policyDraft, baseLessonXp: Number(e.target.value) })
                  }
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pol-first-xp">Thưởng hoàn thành lần đầu</Label>
                <Input
                  id="pol-first-xp"
                  type="number"
                  min={0}
                  value={policyDraft.firstCompletionBonusXp}
                  onChange={(e) =>
                    setPolicyDraft({
                      ...policyDraft,
                      firstCompletionBonusXp: Number(e.target.value),
                    })
                  }
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pol-mastery-xp">Thưởng Thành thạo (XP)</Label>
                <Input
                  id="pol-mastery-xp"
                  type="number"
                  min={0}
                  value={policyDraft.masteryBonusXp}
                  onChange={(e) =>
                    setPolicyDraft({ ...policyDraft, masteryBonusXp: Number(e.target.value) })
                  }
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pol-practice-mult">Hệ số XP Luyện tập (tim 0)</Label>
                <Input
                  id="pol-practice-mult"
                  type="number"
                  step="0.1"
                  min={0.1}
                  max={1}
                  value={policyDraft.practiceModeXpMultiplier}
                  onChange={(e) =>
                    setPolicyDraft({
                      ...policyDraft,
                      practiceModeXpMultiplier: Number(e.target.value),
                    })
                  }
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="pol-base-coins">Xu hoàn thành bài</Label>
                <Input
                  id="pol-base-coins"
                  type="number"
                  min={0}
                  value={policyDraft.baseLessonCoins}
                  onChange={(e) =>
                    setPolicyDraft({ ...policyDraft, baseLessonCoins: Number(e.target.value) })
                  }
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pol-max-hearts">Số tim tối đa</Label>
                <Input
                  id="pol-max-hearts"
                  type="number"
                  min={1}
                  max={20}
                  value={policyDraft.maxHearts}
                  onChange={(e) =>
                    setPolicyDraft({ ...policyDraft, maxHearts: Number(e.target.value) })
                  }
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pol-regen-min">Phút hồi 1 tim</Label>
                <Input
                  id="pol-regen-min"
                  type="number"
                  min={1}
                  value={policyDraft.heartRegenMinutes}
                  onChange={(e) =>
                    setPolicyDraft({ ...policyDraft, heartRegenMinutes: Number(e.target.value) })
                  }
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pol-grace">Giờ gia hạn chuỗi</Label>
                <Input
                  id="pol-grace"
                  type="number"
                  min={0}
                  max={24}
                  value={policyDraft.streakGraceHours}
                  onChange={(e) =>
                    setPolicyDraft({ ...policyDraft, streakGraceHours: Number(e.target.value) })
                  }
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3 dark:border-slate-800">
              <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={policyDraft.heartsEnabled}
                  onChange={(e) =>
                    setPolicyDraft({ ...policyDraft, heartsEnabled: e.target.checked })
                  }
                  className="h-4 w-4 rounded border-slate-300"
                />
                Bật cơ chế trừ Tim khi trả lời sai
              </label>
              <Button type="submit" size="sm" disabled={saving}>
                <Save className="h-4 w-4" />
                {saving ? 'Đang lưu...' : 'Lưu Quy tắc Hệ thống'}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Level Curve */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle className="text-base">Đường cong Cấp độ ({levelsDraft.length} cấp)</CardTitle>
            <CardDescription>Cấp 1 bắt đầu từ 0 XP và mốc XP phải tăng dần.</CardDescription>
          </div>
          <Button size="sm" disabled={saving} onClick={() => void handleSaveLevels()}>
            <Save className="h-4 w-4" />
            Lưu Cấp độ
          </Button>
        </CardHeader>
        <CardContent className="overflow-x-auto p-0">
          <table className="w-full text-left text-xs">
            <thead className="border-y border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
              <tr>
                <th className="px-4 py-2.5">Cấp</th>
                <th className="px-4 py-2.5">Mốc XP</th>
                <th className="px-4 py-2.5">Danh hiệu khoa học</th>
                <th className="px-4 py-2.5">Thưởng Xu lên cấp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {levelsDraft.map((lvl, idx) => (
                <tr key={lvl.level}>
                  <td className="px-4 py-2 font-mono font-bold tabular-nums">Cấp {lvl.level}</td>
                  <td className="px-4 py-2">
                    <Input
                      type="number"
                      min={0}
                      disabled={lvl.level === 1}
                      value={lvl.minXp}
                      onChange={(e) => {
                        const copy = [...levelsDraft];
                        copy[idx] = { ...lvl, minXp: Number(e.target.value) };
                        setLevelsDraft(copy);
                      }}
                      className="h-8 w-28 font-mono"
                    />
                  </td>
                  <td className="px-4 py-2">
                    <Input
                      value={lvl.title}
                      onChange={(e) => {
                        const copy = [...levelsDraft];
                        copy[idx] = { ...lvl, title: e.target.value };
                        setLevelsDraft(copy);
                      }}
                      className="h-8 min-w-44"
                    />
                  </td>
                  <td className="px-4 py-2">
                    <Input
                      type="number"
                      min={0}
                      value={lvl.coinBonus}
                      onChange={(e) => {
                        const copy = [...levelsDraft];
                        copy[idx] = { ...lvl, coinBonus: Number(e.target.value) };
                        setLevelsDraft(copy);
                      }}
                      className="h-8 w-24 font-mono"
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>

      {/* Achievements Management */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Quản lý Thành tích ({data.achievements.length})
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-5">
          <form onSubmit={handleCreateAchievement} className="grid gap-3 rounded-xl border border-slate-200 p-4 sm:grid-cols-4 dark:border-slate-800">
            <Input
              required
              placeholder="Tiêu đề thành tích"
              value={newAchTitle}
              onChange={(e) => setNewAchTitle(e.target.value)}
            />
            <Input
              required
              pattern="^[a-z0-9\-]+$"
              placeholder="slug-thanh-tich"
              value={newAchSlug}
              onChange={(e) => setNewAchSlug(e.target.value)}
            />
            <select
              value={newAchCat}
              onChange={(e) => setNewAchCat(e.target.value as AchievementCategory)}
              className="flex min-h-10 rounded-lg border border-slate-300 bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-950"
            >
              {(Object.keys(ACHIEVEMENT_CATEGORY_LABELS) as AchievementCategory[]).map((c) => (
                <option key={c} value={c}>
                  {ACHIEVEMENT_CATEGORY_LABELS[c]}
                </option>
              ))}
            </select>
            <select
              value={newAchCriteria}
              onChange={(e) => setNewAchCriteria(e.target.value as AchievementCriteriaType)}
              className="flex min-h-10 rounded-lg border border-slate-300 bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-950"
            >
              <option value="LESSONS_COMPLETED">Số bài hoàn thành</option>
              <option value="LESSONS_MASTERED">Số bài thành thạo</option>
              <option value="STREAK_DAYS">Chuỗi ngày dài nhất</option>
              <option value="TOTAL_XP">Tổng XP</option>
              <option value="LEVEL_REACHED">Cấp độ đạt được</option>
              <option value="COURSES_COMPLETED">Số khóa hoàn thành</option>
            </select>
            <Input
              required
              placeholder="Mô tả điều kiện đạt thành tích..."
              value={newAchDesc}
              onChange={(e) => setNewAchDesc(e.target.value)}
              className="sm:col-span-2"
            />
            <div className="grid grid-cols-3 gap-2">
              <Input
                type="number"
                min={1}
                title="Mục tiêu"
                value={newAchTarget}
                onChange={(e) => setNewAchTarget(Number(e.target.value))}
              />
              <Input
                type="number"
                min={0}
                title="Thưởng XP"
                value={newAchXp}
                onChange={(e) => setNewAchXp(Number(e.target.value))}
              />
              <Input
                type="number"
                min={0}
                title="Thưởng Xu"
                value={newAchCoins}
                onChange={(e) => setNewAchCoins(Number(e.target.value))}
              />
            </div>
            <Button type="submit" size="sm">
              <Plus className="h-4 w-4" />
              Thêm thành tích
            </Button>
          </form>

          <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
            {data.achievements.map((ach) => (
              <div
                key={ach.id}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs"
              >
                <div>
                  <p className="font-semibold text-slate-900 dark:text-white">
                    {ach.title}{' '}
                    <span className="font-normal text-slate-500">
                      ({ACHIEVEMENT_CATEGORY_LABELS[ach.category]} · Mục tiêu {ach.criteriaTarget})
                    </span>
                  </p>
                  <p className="text-slate-500 dark:text-slate-400">
                    +{ach.rewardXp} XP · +{ach.rewardCoins} Xu ·{' '}
                    {ach.isActive ? 'Đang kích hoạt' : 'Đã lưu trữ'}
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => void handleToggleAchievement(ach)}
                >
                  {ach.isActive ? 'Tạm ẩn' : 'Kích hoạt'}
                </Button>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Reward Shop Management */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Quản lý Vật phẩm Cửa hàng ({data.rewardItems.length})
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-5">
          <form onSubmit={handleCreateRewardItem} className="grid gap-3 rounded-xl border border-slate-200 p-4 sm:grid-cols-4 dark:border-slate-800">
            <Input
              required
              placeholder="Tên vật phẩm"
              value={newItemTitle}
              onChange={(e) => setNewItemTitle(e.target.value)}
            />
            <Input
              required
              pattern="^[a-z0-9\-]+$"
              placeholder="slug-vat-pham"
              value={newItemSlug}
              onChange={(e) => setNewItemSlug(e.target.value)}
            />
            <select
              value={newItemType}
              onChange={(e) => setNewItemType(e.target.value as RewardItemType)}
              className="flex min-h-10 rounded-lg border border-slate-300 bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-950"
            >
              {(Object.keys(REWARD_TYPE_LABELS) as RewardItemType[]).map((t) => (
                <option key={t} value={t}>
                  {REWARD_TYPE_LABELS[t]}
                </option>
              ))}
            </select>
            <Input
              type="number"
              min={0}
              placeholder="Giá Xu"
              value={newItemCost}
              onChange={(e) => setNewItemCost(Number(e.target.value))}
            />
            <Input
              required
              placeholder="Mô tả vật phẩm..."
              value={newItemDesc}
              onChange={(e) => setNewItemDesc(e.target.value)}
              className="sm:col-span-3"
            />
            <Button type="submit" size="sm">
              <Plus className="h-4 w-4" />
              Thêm vật phẩm
            </Button>
          </form>

          <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
            {data.rewardItems.map((item) => (
              <div
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs"
              >
                <div>
                  <p className="font-semibold text-slate-900 dark:text-white">
                    {item.title}{' '}
                    <span className="font-normal text-slate-500">
                      ({REWARD_TYPE_LABELS[item.itemType]})
                    </span>
                  </p>
                  <p className="font-mono text-slate-500 tabular-nums dark:text-slate-400">
                    {item.costCoins} Xu · {item.isActive ? 'Đang mở bán' : 'Ngừng bán'}
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => void handleToggleRewardItem(item)}
                >
                  {item.isActive ? 'Ngừng bán' : 'Mở bán'}
                </Button>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Audit Logs */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Nhật ký Kiểm toán Kinh tế Gamification ({data.auditLogs.length})
          </CardTitle>
        </CardHeader>
        <CardContent>
          {data.auditLogs.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">Chưa có thay đổi cấu hình nào.</p>
          ) : (
            <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
              {data.auditLogs.slice(0, 15).map((log) => (
                <div key={log.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-xs">
                  <div>
                    <span className="font-mono font-semibold text-slate-900 dark:text-white">
                      {log.action}
                    </span>{' '}
                    <span className="text-slate-500">
                      · {log.entityType} ({log.entityId})
                    </span>
                  </div>
                  <span className="font-mono text-slate-400">
                    {new Date(log.createdAt).toLocaleString('vi-VN')}
                  </span>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
