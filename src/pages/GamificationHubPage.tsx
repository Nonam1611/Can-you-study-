import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Award,
  Check,
  Clock,
  Coins,
  Flame,
  Heart,
  History,
  Lock,
  ShoppingBag,
  Snowflake,
  Sparkles,
  Trophy,
} from 'lucide-react';
import { Button } from '../components/ui/button.tsx';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card.tsx';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../components/ui/tabs.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { apiRequest, ApiClientError } from '../lib/api.ts';
import {
  ACHIEVEMENT_CATEGORY_LABELS,
  formatCountdownSeconds,
  GamificationIcon,
  REWARD_TYPE_LABELS,
  resolveAvatarFrameClass,
} from '../lib/gamificationVisuals.ts';
import type {
  AchievementCategory,
  EquippedCosmeticsLoadoutDTO,
  GamificationHubDTO,
  RewardItemDTO,
} from '../shared/types.ts';

interface GamificationHubPageProps {
  navigate: (path: string) => void;
}

export function GamificationHubPage({ navigate }: GamificationHubPageProps) {
  const { user, profile, loading: authLoading } = useAuth();
  const [hub, setHub] = useState<GamificationHubDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null,
  );
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | AchievementCategory>('ALL');
  const [ledgerFilter, setLedgerFilter] = useState<'ALL' | 'XP' | 'COINS' | 'HEARTS'>('ALL');
  const [pendingItemId, setPendingItemId] = useState<string | null>(null);
  const [countdownSec, setCountdownSec] = useState<number | null>(null);

  const loadHub = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const data = await apiRequest<GamificationHubDTO>('/api/gamification/hub');
      setHub(data);
      setCountdownSec(data.summary.hearts.secondsUntilNextHeart);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Không thể tải dữ liệu động lực học tập.');
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      setLoading(false);
      return;
    }
    void loadHub();
  }, [authLoading, user, loadHub]);

  // Live 1s countdown ticker for next heart regeneration
  useEffect(() => {
    if (countdownSec === null || countdownSec <= 0) return;
    const timer = window.setInterval(() => {
      setCountdownSec((prev) => {
        if (prev === null) return null;
        if (prev <= 1) {
          void loadHub();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [countdownSec, loadHub]);

  const handleRedeem = async (item: RewardItemDTO) => {
    if (!hub) return;
    setPendingItemId(item.id);
    setFeedback(null);
    try {
      const idempotencyKey = `redeem-${user?.id}-${item.id}-${Date.now()}`;
      const res = await apiRequest<{
        coinBalance: number;
        equipped: EquippedCosmeticsLoadoutDTO;
        streakFreezeCount: number;
      }>(`/api/gamification/shop/${item.id}/redeem`, {
        method: 'POST',
        body: JSON.stringify({ idempotencyKey, autoEquip: true }),
      });
      setFeedback({
        type: 'success',
        text: `Đã đổi thành công "${item.title}". Số dư còn lại: ${res.coinBalance} Xu.`,
      });
      await loadHub();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof ApiClientError ? err.message : 'Không thể đổi vật phẩm.',
      });
    } finally {
      setPendingItemId(null);
    }
  };

  const handleEquip = async (
    itemType: 'AVATAR_FRAME' | 'PROFILE_BADGE' | 'LESSON_THEME',
    itemId: string | null,
    label: string,
  ) => {
    setPendingItemId(itemId ?? itemType);
    setFeedback(null);
    try {
      await apiRequest('/api/gamification/cosmetics/equip', {
        method: 'POST',
        body: JSON.stringify({ itemType, itemId }),
      });
      setFeedback({
        type: 'success',
        text: itemId ? `Đã trang bị "${label}".` : `Đã gỡ trang bị.`,
      });
      await loadHub();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof ApiClientError ? err.message : 'Không thể cập nhật trang bị.',
      });
    } finally {
      setPendingItemId(null);
    }
  };

  const filteredAchievements = useMemo(() => {
    if (!hub) return [];
    if (categoryFilter === 'ALL') return hub.achievements;
    return hub.achievements.filter((a) => a.category === categoryFilter);
  }, [hub, categoryFilter]);

  const streakCalendarDays = useMemo(() => {
    if (!hub) return [];
    const activityMap = new Map(
      hub.summary.streak.recentActivities.map((a) => [a.localDate, a]),
    );
    const days: Array<{
      date: string;
      shortLabel: string;
      status: 'ACTIVE' | 'FROZEN' | 'NONE';
      xpEarned: number;
      lessonsCompleted: number;
    }> = [];
    const now = new Date();
    for (let i = 13; i >= 0; i -= 1) {
      const d = new Date(now.getTime() - i * 24 * 60 * 60 * 1000);
      const iso = d.toISOString().slice(0, 10);
      const match = activityMap.get(iso);
      days.push({
        date: iso,
        shortLabel: `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`,
        status: match ? match.activityStatus : 'NONE',
        xpEarned: match?.xpEarned ?? 0,
        lessonsCompleted: match?.lessonsCompleted ?? 0,
      });
    }
    return days;
  }, [hub]);

  if (authLoading || loading) {
    return (
      <div className="mx-auto max-w-6xl space-y-6 px-4 py-10 sm:px-6">
        <div className="h-28 animate-pulse rounded-xl bg-slate-200 dark:bg-slate-800" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((k) => (
            <div key={k} className="h-32 animate-pulse rounded-xl bg-slate-200 dark:bg-slate-800" />
          ))}
        </div>
        <div className="h-96 animate-pulse rounded-xl bg-slate-200 dark:bg-slate-800" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-md space-y-4 px-4 py-16 text-center">
        <Trophy className="mx-auto h-10 w-10 text-sky-600 dark:text-cyan-400" />
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
          Trung tâm Thành tích &amp; Phần thưởng
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Đăng nhập để theo dõi XP, Cấp độ, Chuỗi học tập, Tim luyện tập và đổi Xu lấy vật phẩm khoa học.
        </p>
        <div className="flex justify-center gap-3">
          <Button onClick={() => navigate('/login')}>Đăng nhập</Button>
          <Button variant="outline" onClick={() => navigate('/subjects')}>
            Khám phá môn học
          </Button>
        </div>
      </div>
    );
  }

  if (!hub) {
    return (
      <div className="mx-auto max-w-2xl space-y-4 px-4 py-12 text-center">
        <p className="text-sm text-rose-700 dark:text-rose-300">
          {error ?? 'Không tải được dữ liệu thành tích.'}
        </p>
        <Button onClick={() => void loadHub()}>Thử tải lại</Button>
      </div>
    );
  }

  const { summary } = hub;
  const consumables = hub.shopItems.filter(
    (item) => item.itemType === 'STREAK_FREEZE' || item.itemType === 'HEART_REFILL',
  );
  const cosmetics = hub.shopItems.filter(
    (item) =>
      item.itemType === 'AVATAR_FRAME' ||
      item.itemType === 'PROFILE_BADGE' ||
      item.itemType === 'LESSON_THEME',
  );

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-10 sm:px-6">
      {/* Header with Equipped Loadout Preview */}
      <div className="flex flex-col gap-5 rounded-2xl border border-slate-200 bg-white p-6 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-4">
          <div
            className={`flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-sky-100 font-display text-xl font-bold text-sky-900 dark:bg-cyan-950 dark:text-cyan-200 ${resolveAvatarFrameClass(summary.equipped.avatarFrame)}`}
          >
            {(profile?.displayName || user.email).slice(0, 2).toUpperCase()}
          </div>
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span className="font-semibold text-sky-700 dark:text-cyan-300">
                Cấp {summary.level.currentLevel} · {summary.level.levelTitle}
              </span>
              {summary.equipped.profileBadge && (
                <>
                  <span aria-hidden="true">·</span>
                  <span
                    className="inline-flex items-center gap-1 font-semibold"
                    style={{ color: summary.equipped.profileBadge.visualConfig.accentHex }}
                  >
                    <GamificationIcon
                      iconKey={summary.equipped.profileBadge.iconKey}
                      className="h-3.5 w-3.5"
                    />
                    {summary.equipped.profileBadge.visualConfig.badgeText ||
                      summary.equipped.profileBadge.title}
                  </span>
                </>
              )}
            </div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-white">
              {profile?.displayName || user.email}
            </h1>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Múi giờ chuỗi: <span className="font-mono">{summary.timezone}</span> · Thành tích:{' '}
              <span className="font-mono tabular-nums font-semibold">
                {summary.unlockedAchievementCount}/{summary.totalAchievementCount}
              </span>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Button variant="outline" size="sm" onClick={() => navigate('/profile')}>
            Tùy chỉnh hồ sơ
          </Button>
          <Button size="sm" onClick={() => navigate('/subjects')}>
            Học tiếp ngay
            <ArrowRight className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {feedback && (
        <div
          role="status"
          className={`rounded-xl border px-4 py-3 text-sm ${
            feedback.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-200'
              : 'border-rose-200 bg-rose-50 text-rose-900 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-200'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* 4 Core Gamification Telemetry Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {/* XP & Level Card */}
        <Card>
          <CardContent className="space-y-3 p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Tổng Kinh nghiệm (XP)
              </span>
              <Sparkles className="h-5 w-5 text-sky-600 dark:text-cyan-400" />
            </div>
            <p className="font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
              {summary.totalXp} XP
            </p>
            <div className="space-y-1.5">
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                <div
                  className="h-full bg-sky-600 transition-all dark:bg-cyan-400"
                  style={{ width: `${summary.level.progressPercent}%` }}
                />
              </div>
              <p className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                {summary.level.nextLevel
                  ? `${summary.level.xpIntoLevel}/${summary.level.xpIntoLevel + summary.level.xpToNextLevel} XP tới Cấp ${summary.level.nextLevel}`
                  : 'Đã đạt cấp độ tối đa'}
              </p>
            </div>
          </CardContent>
        </Card>

        {/* Streak Card */}
        <Card>
          <CardContent className="space-y-3 p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Chuỗi Học tập
              </span>
              <Flame className="h-5 w-5 text-amber-500" />
            </div>
            <p className="font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
              {summary.streak.currentStreak} ngày
            </p>
            <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
              <span className="font-mono tabular-nums">Kỷ lục: {summary.streak.longestStreak}</span>
              <span className="inline-flex items-center gap-1 font-mono tabular-nums text-sky-700 dark:text-cyan-300">
                <Snowflake className="h-3.5 w-3.5" />
                {summary.streak.streakFreezeCount}/{summary.streak.streakFreezeMaxInventory} Đóng băng
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {summary.streak.activeToday
                ? 'Hôm nay đã hoàn thành mục tiêu chuỗi.'
                : summary.streak.inGraceWindow
                  ? 'Đang trong cửa sổ gia hạn 12 giờ!'
                  : 'Hoàn thành 1 bài học hôm nay để giữ chuỗi.'}
            </p>
          </CardContent>
        </Card>

        {/* Hearts Card */}
        <Card>
          <CardContent className="space-y-3 p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Tim Học tập
              </span>
              <Heart className="h-5 w-5 text-rose-500" />
            </div>
            <div className="flex items-center gap-1.5">
              {Array.from({ length: summary.hearts.maxHearts }).map((_, idx) => {
                const filled = idx < summary.hearts.currentHearts;
                return (
                  <Heart
                    key={idx}
                    className={`h-5 w-5 ${
                      filled
                        ? 'fill-rose-500 text-rose-500'
                        : 'text-slate-300 dark:text-slate-700'
                    }`}
                  />
                );
              })}
              <span className="ml-1 font-mono text-base font-bold tabular-nums text-slate-900 dark:text-white">
                {summary.hearts.currentHearts}/{summary.hearts.maxHearts}
              </span>
            </div>
            <p className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
              {!summary.hearts.heartsEnabled
                ? 'Hệ thống tim đang tạm tắt.'
                : summary.hearts.currentHearts <= 0
                  ? `Hết tim · Đang mở Chế độ Luyện tập (hồi sau ${formatCountdownSeconds(countdownSec)})`
                  : summary.hearts.currentHearts < summary.hearts.maxHearts
                    ? `Hồi +1 tim sau ${formatCountdownSeconds(countdownSec)}`
                    : 'Đầy tim · Nhận tối đa 100% XP'}
            </p>
          </CardContent>
        </Card>

        {/* Coins Card */}
        <Card>
          <CardContent className="space-y-3 p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Xu Tri thức
              </span>
              <Coins className="h-5 w-5 text-amber-500" />
            </div>
            <p className="font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
              {summary.coinBalance} Xu
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Nhận Xu khi hoàn thành bài học, đạt ≥90%, lên cấp hoặc mở thành tích.
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Main 3 Tabs */}
      <Tabs defaultValue="overview" className="space-y-6">
        <TabsList>
          <TabsTrigger value="overview">Tổng quan &amp; Lịch sử</TabsTrigger>
          <TabsTrigger value="achievements">
            Thành tích ({summary.unlockedAchievementCount}/{summary.totalAchievementCount})
          </TabsTrigger>
          <TabsTrigger value="shop">Cửa hàng Phần thưởng ({hub.shopItems.length})</TabsTrigger>
        </TabsList>

        {/* Tab 1: Overview & Ledgers */}
        <TabsContent value="overview" className="space-y-6">
          {/* 14-day Streak Activity Grid */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Nhật ký Chuỗi 14 Ngày Gần Nhất</CardTitle>
              <CardDescription>
                Áp dụng cửa sổ gia hạn 12 giờ sau nửa đêm và tự động dùng Đóng băng Chuỗi nếu bỏ lỡ 1 ngày.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-7 gap-2 sm:grid-cols-14">
                {streakCalendarDays.map((day) => {
                  const boxClass =
                    day.status === 'ACTIVE'
                      ? 'border-amber-400 bg-amber-100 text-amber-900 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-200'
                      : day.status === 'FROZEN'
                        ? 'border-sky-400 bg-sky-100 text-sky-900 dark:border-sky-700 dark:bg-sky-950/60 dark:text-sky-200'
                        : 'border-slate-200 bg-slate-50 text-slate-400 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-600';
                  return (
                    <div
                      key={day.date}
                      title={`${day.date} · ${
                        day.status === 'ACTIVE'
                          ? `${day.xpEarned} XP, ${day.lessonsCompleted} bài`
                          : day.status === 'FROZEN'
                            ? 'Đã dùng Đóng băng Chuỗi'
                            : 'Chưa ghi nhận'
                      }`}
                      className={`flex flex-col items-center justify-center rounded-lg border py-2.5 text-center ${boxClass}`}
                    >
                      <span className="font-mono text-[11px] font-semibold tabular-nums">
                        {day.shortLabel}
                      </span>
                      <span className="mt-1">
                        {day.status === 'ACTIVE' ? (
                          <Flame className="h-3.5 w-3.5 text-amber-500" />
                        ) : day.status === 'FROZEN' ? (
                          <Snowflake className="h-3.5 w-3.5 text-sky-500" />
                        ) : (
                          <span className="inline-block h-3.5 w-3.5 leading-3">—</span>
                        )}
                      </span>
                    </div>
                  );
                })}
              </div>
              <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500 dark:text-slate-400">
                <span className="inline-flex items-center gap-1.5">
                  <Flame className="h-3.5 w-3.5 text-amber-500" />
                  Đạt mục tiêu ngày
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Snowflake className="h-3.5 w-3.5 text-sky-500" />
                  Đóng băng Chuỗi bảo vệ
                </span>
              </div>
            </CardContent>
          </Card>

          {/* Ledger Filter + History */}
          <Card>
            <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle className="flex items-center gap-2 text-base">
                  <History className="h-4 w-4 text-sky-600 dark:text-cyan-400" />
                  Sổ cái Giao dịch XP · Xu · Tim
                </CardTitle>
                <CardDescription>
                  Mọi biến động đều được máy chủ đối soát chống trùng lặp và lưu lịch sử kiểm toán.
                </CardDescription>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { key: 'ALL', label: 'Tất cả' },
                    { key: 'XP', label: 'Kinh nghiệm (XP)' },
                    { key: 'COINS', label: 'Xu' },
                    { key: 'HEARTS', label: 'Tim' },
                  ] as const
                ).map((tab) => (
                  <Button
                    key={tab.key}
                    size="sm"
                    variant={ledgerFilter === tab.key ? 'default' : 'outline'}
                    onClick={() => setLedgerFilter(tab.key)}
                  >
                    {tab.label}
                  </Button>
                ))}
              </div>
            </CardHeader>
            <CardContent className="space-y-6">
              {(ledgerFilter === 'ALL' || ledgerFilter === 'XP') && (
                <div className="space-y-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    Biến động XP ({hub.xpTransactions.length})
                  </h3>
                  {hub.xpTransactions.length === 0 ? (
                    <p className="rounded-lg border border-dashed border-slate-200 px-4 py-5 text-sm text-slate-500 dark:border-slate-800 dark:text-slate-400">
                      Chưa có giao dịch XP nào. Hãy hoàn thành bài học tương tác đầu tiên!
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                      {hub.xpTransactions.slice(0, 12).map((tx) => (
                        <div
                          key={tx.id}
                          className="flex items-center justify-between gap-4 px-4 py-3 text-sm"
                        >
                          <div>
                            <p className="font-medium text-slate-900 dark:text-slate-100">
                              {tx.description}
                            </p>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              {new Date(tx.createdAt).toLocaleString('vi-VN')}
                            </p>
                          </div>
                          <div className="text-right">
                            <p className="font-mono font-semibold tabular-nums text-sky-700 dark:text-cyan-300">
                              +{tx.amount} XP
                            </p>
                            <p className="font-mono text-xs tabular-nums text-slate-400">
                              Tổng: {tx.balanceAfter}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {(ledgerFilter === 'ALL' || ledgerFilter === 'COINS') && (
                <div className="space-y-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    Biến động Xu ({hub.coinTransactions.length})
                  </h3>
                  {hub.coinTransactions.length === 0 ? (
                    <p className="rounded-lg border border-dashed border-slate-200 px-4 py-5 text-sm text-slate-500 dark:border-slate-800 dark:text-slate-400">
                      Chưa có giao dịch Xu nào.
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                      {hub.coinTransactions.slice(0, 12).map((tx) => (
                        <div
                          key={tx.id}
                          className="flex items-center justify-between gap-4 px-4 py-3 text-sm"
                        >
                          <div>
                            <p className="font-medium text-slate-900 dark:text-slate-100">
                              {tx.description}
                            </p>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              {new Date(tx.createdAt).toLocaleString('vi-VN')}
                            </p>
                          </div>
                          <div className="text-right">
                            <p
                              className={`font-mono font-semibold tabular-nums ${
                                tx.amount >= 0
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : 'text-rose-700 dark:text-rose-400'
                              }`}
                            >
                              {tx.amount >= 0 ? `+${tx.amount}` : tx.amount} Xu
                            </p>
                            <p className="font-mono text-xs tabular-nums text-slate-400">
                              Còn: {tx.balanceAfter}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {(ledgerFilter === 'ALL' || ledgerFilter === 'HEARTS') && (
                <div className="space-y-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    Biến động Tim ({hub.heartTransactions.length})
                  </h3>
                  {hub.heartTransactions.length === 0 ? (
                    <p className="rounded-lg border border-dashed border-slate-200 px-4 py-5 text-sm text-slate-500 dark:border-slate-800 dark:text-slate-400">
                      Chưa có biến động Tim nào.
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                      {hub.heartTransactions.slice(0, 12).map((tx) => (
                        <div
                          key={tx.id}
                          className="flex items-center justify-between gap-4 px-4 py-3 text-sm"
                        >
                          <div>
                            <p className="font-medium text-slate-900 dark:text-slate-100">
                              {tx.reason}
                            </p>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              {new Date(tx.createdAt).toLocaleString('vi-VN')}
                            </p>
                          </div>
                          <div className="text-right">
                            <p
                              className={`font-mono font-semibold tabular-nums ${
                                tx.delta >= 0
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : 'text-rose-700 dark:text-rose-400'
                              }`}
                            >
                              {tx.delta >= 0 ? `+${tx.delta}` : tx.delta} tim
                            </p>
                            <p className="font-mono text-xs tabular-nums text-slate-400">
                              Sau: {tx.heartsAfter}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Tab 2: Achievements */}
        <TabsContent value="achievements" className="space-y-5">
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant={categoryFilter === 'ALL' ? 'default' : 'outline'}
              onClick={() => setCategoryFilter('ALL')}
            >
              Tất cả ({hub.achievements.length})
            </Button>
            {(Object.keys(ACHIEVEMENT_CATEGORY_LABELS) as AchievementCategory[]).map((cat) => (
              <Button
                key={cat}
                size="sm"
                variant={categoryFilter === cat ? 'default' : 'outline'}
                onClick={() => setCategoryFilter(cat)}
              >
                {ACHIEVEMENT_CATEGORY_LABELS[cat]}
              </Button>
            ))}
          </div>

          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {filteredAchievements.map((ach) => {
              const isHiddenLocked = ach.isHidden && !ach.unlocked;
              return (
                <Card
                  key={ach.id}
                  className={
                    ach.unlocked
                      ? 'border-emerald-300 bg-emerald-50/40 dark:border-emerald-800/70 dark:bg-emerald-950/20'
                      : ''
                  }
                >
                  <CardContent className="flex h-full flex-col justify-between gap-4 p-5">
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div
                          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border ${
                            ach.unlocked
                              ? 'border-emerald-300 bg-emerald-100 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                              : 'border-slate-200 bg-slate-100 text-slate-500 dark:border-slate-800 dark:bg-slate-800 dark:text-slate-400'
                          }`}
                        >
                          {isHiddenLocked ? (
                            <Lock className="h-5 w-5" />
                          ) : (
                            <GamificationIcon iconKey={ach.iconKey} className="h-5 w-5" />
                          )}
                        </div>
                        <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                          {ACHIEVEMENT_CATEGORY_LABELS[ach.category]}
                        </span>
                      </div>

                      <div>
                        <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                          {ach.title}
                        </h3>
                        <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                          {ach.description}
                        </p>
                      </div>
                    </div>

                    <div className="space-y-2.5 border-t border-slate-100 pt-3 dark:border-slate-800">
                      {!isHiddenLocked && (
                        <div className="space-y-1">
                          <div className="flex items-center justify-between font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                            <span>
                              Tiến độ: {ach.currentProgress}/{ach.criteriaTarget}
                            </span>
                            <span>{ach.progressPercent}%</span>
                          </div>
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                            <div
                              className={`h-full transition-all ${
                                ach.unlocked
                                  ? 'bg-emerald-500'
                                  : 'bg-sky-600 dark:bg-cyan-400'
                              }`}
                              style={{ width: `${ach.progressPercent}%` }}
                            />
                          </div>
                        </div>
                      )}

                      <div className="flex items-center justify-between text-xs">
                        <span className="font-mono font-semibold tabular-nums text-sky-700 dark:text-cyan-300">
                          +{ach.rewardXp} XP · +{ach.rewardCoins} Xu
                        </span>
                        {ach.unlocked ? (
                          <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-400">
                            <Check className="h-3.5 w-3.5" />
                            Đã mở khóa
                          </span>
                        ) : (
                          <span className="text-slate-400">Chưa đạt</span>
                        )}
                      </div>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </TabsContent>

        {/* Tab 3: Reward Shop */}
        <TabsContent value="shop" className="space-y-6">
          <div className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center gap-3">
              <ShoppingBag className="h-6 w-6 text-amber-500" />
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  Cửa hàng Phần thưởng EduQuest
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  Mọi vật phẩm chỉ đổi bằng Xu học tập — trang bị tức thì cho Khung Avatar, Huy hiệu và Chủ đề Bài học.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-2 font-mono text-sm font-bold tabular-nums text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
              <Coins className="h-4 w-4 text-amber-500" />
              {summary.coinBalance} Xu hiện có
            </div>
          </div>

          {/* Consumables */}
          <div className="space-y-3">
            <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              Vật phẩm Hỗ trợ Học tập
            </h3>
            <div className="grid gap-4 md:grid-cols-2">
              {consumables.map((item) => (
                <Card key={item.id}>
                  <CardContent className="flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center">
                    <div className="flex items-start gap-3.5">
                      <div
                        className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-950"
                        style={{ color: item.visualConfig.accentHex }}
                      >
                        <GamificationIcon iconKey={item.iconKey} className="h-6 w-6" />
                      </div>
                      <div className="space-y-1">
                        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                          {REWARD_TYPE_LABELS[item.itemType]}
                        </p>
                        <h4 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                          {item.title}
                        </h4>
                        <p className="text-xs text-slate-600 dark:text-slate-400">
                          {item.description}
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-col items-end gap-1.5">
                      <Button
                        size="sm"
                        disabled={!item.canPurchase || pendingItemId === item.id}
                        onClick={() => void handleRedeem(item)}
                      >
                        {pendingItemId === item.id
                          ? 'Đang đổi...'
                          : `Đổi (${item.costCoins} Xu)`}
                      </Button>
                      {!item.canPurchase && item.purchaseBlockReason && (
                        <span className="text-[11px] text-slate-500 dark:text-slate-400">
                          {item.purchaseBlockReason}
                        </span>
                      )}
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>

          {/* Cosmetics */}
          <div className="space-y-3">
            <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              Trang bị Cá nhân hóa (Áp dụng Tức thì)
            </h3>
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {cosmetics.map((item) => {
                const cosmeticType = item.itemType as
                  | 'AVATAR_FRAME'
                  | 'PROFILE_BADGE'
                  | 'LESSON_THEME';
                return (
                  <Card
                    key={item.id}
                    className={
                      item.isEquipped
                        ? 'border-sky-400 bg-sky-50/40 dark:border-cyan-600 dark:bg-cyan-950/20'
                        : ''
                    }
                  >
                    <CardContent className="flex h-full flex-col justify-between gap-4 p-5">
                      <div className="space-y-3">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                            {REWARD_TYPE_LABELS[item.itemType]}
                          </span>
                          <span className="font-mono text-xs font-bold tabular-nums text-amber-700 dark:text-amber-300">
                            {item.costCoins} Xu
                          </span>
                        </div>

                        <div className="flex items-center gap-3">
                          {item.itemType === 'AVATAR_FRAME' ? (
                            <div
                              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-200 ${
                                item.visualConfig.ringClass ?? ''
                              }`}
                            >
                              EQ
                            </div>
                          ) : (
                            <div
                              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-200 dark:border-slate-800 ${
                                item.visualConfig.surfaceClass || 'bg-slate-50 dark:bg-slate-950'
                              }`}
                              style={{ color: item.visualConfig.accentHex }}
                            >
                              <GamificationIcon iconKey={item.iconKey} className="h-5 w-5" />
                            </div>
                          )}
                          <div>
                            <h4 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                              {item.title}
                            </h4>
                            {item.visualConfig.badgeText && (
                              <p
                                className="text-xs font-semibold"
                                style={{ color: item.visualConfig.accentHex }}
                              >
                                Danh hiệu: {item.visualConfig.badgeText}
                              </p>
                            )}
                          </div>
                        </div>

                        <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                          {item.description}
                        </p>
                      </div>

                      <div className="border-t border-slate-100 pt-3 dark:border-slate-800">
                        {item.isOwned ? (
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                              <Check className="h-3.5 w-3.5" />
                              {item.isEquipped ? 'Đang trang bị' : 'Đã sở hữu'}
                            </span>
                            {item.isEquipped ? (
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={pendingItemId === item.id}
                                onClick={() => void handleEquip(cosmeticType, null, item.title)}
                              >
                                Gỡ trang bị
                              </Button>
                            ) : (
                              <Button
                                size="sm"
                                disabled={pendingItemId === item.id}
                                onClick={() => void handleEquip(cosmeticType, item.id, item.title)}
                              >
                                Trang bị ngay
                              </Button>
                            )}
                          </div>
                        ) : (
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs text-slate-500 dark:text-slate-400">
                              {item.purchaseBlockReason ?? 'Sẵn sàng mở khóa'}
                            </span>
                            <Button
                              size="sm"
                              disabled={!item.canPurchase || pendingItemId === item.id}
                              onClick={() => void handleRedeem(item)}
                            >
                              {pendingItemId === item.id ? 'Đang đổi...' : 'Đổi & Trang bị'}
                            </Button>
                          </div>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          </div>

          {/* Redemption History */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Clock className="h-4 w-4 text-slate-500" />
                Lịch sử Đổi thưởng ({hub.redemptions.length})
              </CardTitle>
            </CardHeader>
            <CardContent>
              {hub.redemptions.length === 0 ? (
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  Bạn chưa đổi vật phẩm nào trong cửa hàng.
                </p>
              ) : (
                <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                  {hub.redemptions.slice(0, 15).map((r) => (
                    <div
                      key={r.id}
                      className="flex items-center justify-between gap-4 px-4 py-3 text-sm"
                    >
                      <div>
                        <p className="font-medium text-slate-900 dark:text-slate-100">
                          {r.itemTitle}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {REWARD_TYPE_LABELS[r.itemType]} ·{' '}
                          {new Date(r.redeemedAt).toLocaleString('vi-VN')}
                        </p>
                      </div>
                      <span className="font-mono font-semibold tabular-nums text-amber-700 dark:text-amber-300">
                        -{r.coinCost} Xu
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
