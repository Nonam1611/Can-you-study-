import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowRight,
  Check,
  Coins,
  Copy,
  Flame,
  KeyRound,
  Plug,
  Save,
  ShieldCheck,
  Sparkles,
  Trash2,
  Trophy,
} from 'lucide-react';
import { Button } from '../components/ui/button.tsx';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card.tsx';
import { Input, Label, Textarea } from '../components/ui/input.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { useTheme } from '../context/ThemeContext.tsx';
import { apiRequest, ApiClientError } from '../lib/api.ts';
import { syncFirebaseUserSnapshot } from '../lib/firebase.ts';
import {
  GamificationIcon,
  resolveAvatarFrameClass,
  TIMEZONE_OPTIONS,
} from '../lib/gamificationVisuals.ts';
import { ROLE_LABELS } from '../lib/subjectAssets.ts';
import type {
  GamificationSummaryDTO,
  McpAccessTokenDTO,
  McpCreatedTokenResultDTO,
  McpTokenScope,
  ThemePreference,
  UserProfileDTO,
} from '../shared/types.ts';

interface ProfilePageProps {
  navigate: (path: string) => void;
}

const GRADE_OPTIONS = ['Lớp 10', 'Lớp 11', 'Lớp 12', 'Chuyên Khoa học', 'Giáo viên / Cố vấn'];

export function ProfilePage({ navigate }: ProfilePageProps) {
  const { user, profile, loading, canClaimAdmin, setProfile, claimInitialAdmin } = useAuth();
  const { setPreference } = useTheme();

  const [displayName, setDisplayName] = useState('');
  const [gradeLevel, setGradeLevel] = useState('Lớp 10');
  const [learningGoal, setLearningGoal] = useState('');
  const [bio, setBio] = useState('');
  const [preferredTheme, setPreferredTheme] = useState<ThemePreference>('light');
  const [saving, setSaving] = useState(false);
  const [adminPasscode, setAdminPasscode] = useState('');
  const [claimingAdmin, setClaimingAdmin] = useState(false);
  const [gamification, setGamification] = useState<GamificationSummaryDTO | null>(null);
  const [timezone, setTimezone] = useState('Asia/Ho_Chi_Minh');
  const [leaderboardOptIn, setLeaderboardOptIn] = useState(true);
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [mcpTokens, setMcpTokens] = useState<McpAccessTokenDTO[]>([]);
  const [mcpTokenName, setMcpTokenName] = useState('Claude Desktop');
  const [mcpAllowAuthor, setMcpAllowAuthor] = useState(false);
  const [creatingMcpToken, setCreatingMcpToken] = useState(false);
  const [newlyCreatedMcpToken, setNewlyCreatedMcpToken] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null,
  );

  const loadGamificationSummary = useCallback(async () => {
    if (!user) return;
    try {
      const res = await apiRequest<{ summary: GamificationSummaryDTO }>(
        '/api/gamification/summary',
      );
      setGamification(res.summary);
      setTimezone(res.summary.timezone);
      setLeaderboardOptIn(res.summary.leaderboardOptIn);
    } catch {
      // keep non-fatal
    }
  }, [user]);

  const loadMcpTokens = useCallback(async () => {
    if (!user) return;
    try {
      const res = await apiRequest<{ tokens: McpAccessTokenDTO[] }>('/api/mcp/tokens');
      setMcpTokens(res.tokens);
    } catch {
      // non-fatal
    }
  }, [user]);

  useEffect(() => {
    if (profile) {
      setDisplayName(profile.displayName);
      setGradeLevel(profile.gradeLevel);
      setLearningGoal(profile.learningGoal);
      setBio(profile.bio);
      setPreferredTheme(profile.preferredTheme);
    }
  }, [profile]);

  useEffect(() => {
    void loadGamificationSummary();
    void loadMcpTokens();
  }, [loadGamificationSummary, loadMcpTokens]);

  if (loading) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12">
        <div className="h-64 animate-pulse rounded-xl bg-slate-200 dark:bg-slate-800" />
      </div>
    );
  }

  if (!user || !profile) {
    return (
      <div className="mx-auto max-w-md space-y-4 px-4 py-16 text-center">
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
          Cần đăng nhập để xem hồ sơ
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Vui lòng đăng nhập để quản lý thông tin cá nhân và mục tiêu học tập.
        </p>
        <Button onClick={() => navigate('/login')}>Đi tới trang đăng nhập</Button>
      </div>
    );
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const res = await apiRequest<{ profile: UserProfileDTO }>('/api/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          displayName,
          gradeLevel,
          learningGoal,
          bio,
          preferredTheme,
        }),
      });
      setProfile(res.profile);
      setPreference(res.profile.preferredTheme);
      void syncFirebaseUserSnapshot({
        displayName: res.profile.displayName,
        email: user.email,
        role: user.role,
        gradeLevel: res.profile.gradeLevel,
        preferredTheme: res.profile.preferredTheme,
        bio: res.profile.bio,
        learningGoal: res.profile.learningGoal,
      }).catch(() => {});
      setFeedback({ type: 'success', text: 'Đã cập nhật hồ sơ cá nhân thành công.' });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof ApiClientError ? err.message : 'Không thể cập nhật hồ sơ.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleClaimAdmin = async () => {
    setClaimingAdmin(true);
    setFeedback(null);
    try {
      await claimInitialAdmin(adminPasscode || undefined);
      setFeedback({
        type: 'success',
        text: 'Đã kích hoạt quyền Quản trị viên (ADMIN) cho tài khoản của bạn.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text:
          err instanceof ApiClientError ? err.message : 'Không thể kích hoạt quyền Admin.',
      });
    } finally {
      setClaimingAdmin(false);
    }
  };

  const handleSaveGamificationPrefs = async () => {
    setSavingPrefs(true);
    setFeedback(null);
    try {
      const res = await apiRequest<{ summary: GamificationSummaryDTO }>(
        '/api/gamification/preferences',
        {
          method: 'PATCH',
          body: JSON.stringify({ timezone, leaderboardOptIn }),
        },
      );
      setGamification(res.summary);
      setFeedback({ type: 'success', text: 'Đã cập nhật múi giờ chuỗi và tùy chọn bảng xếp hạng.' });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof ApiClientError ? err.message : 'Không thể lưu tùy chọn gamification.',
      });
    } finally {
      setSavingPrefs(false);
    }
  };

  const handleEquipChange = async (
    itemType: 'AVATAR_FRAME' | 'PROFILE_BADGE' | 'LESSON_THEME',
    itemId: string,
  ) => {
    setFeedback(null);
    try {
      await apiRequest('/api/gamification/cosmetics/equip', {
        method: 'POST',
        body: JSON.stringify({ itemType, itemId: itemId || null }),
      });
      await loadGamificationSummary();
      setFeedback({ type: 'success', text: 'Đã cập nhật trang bị hồ sơ.' });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof ApiClientError ? err.message : 'Không thể trang bị vật phẩm.',
      });
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-8 px-4 py-10 sm:px-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          <div
            className={`flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-sky-100 font-display text-xl font-bold text-sky-900 dark:bg-cyan-950 dark:text-cyan-200 ${resolveAvatarFrameClass(gamification?.equipped.avatarFrame)}`}
          >
            {(profile.displayName || user.email).slice(0, 2).toUpperCase()}
          </div>
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-sky-700 dark:text-cyan-300">
              <span>Tài khoản · {ROLE_LABELS[user.role]}</span>
              {gamification && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>
                    Cấp {gamification.level.currentLevel} ({gamification.level.levelTitle})
                  </span>
                </>
              )}
              {gamification?.equipped.profileBadge && (
                <>
                  <span aria-hidden="true">·</span>
                  <span
                    className="inline-flex items-center gap-1 font-semibold"
                    style={{ color: gamification.equipped.profileBadge.visualConfig.accentHex }}
                  >
                    <GamificationIcon
                      iconKey={gamification.equipped.profileBadge.iconKey}
                      className="h-3.5 w-3.5"
                    />
                    {gamification.equipped.profileBadge.visualConfig.badgeText ||
                      gamification.equipped.profileBadge.title}
                  </span>
                </>
              )}
            </div>
            <h1 className="font-display text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
              Hồ sơ cá nhân
            </h1>
          </div>
        </div>

        <Button variant="outline" size="sm" onClick={() => navigate('/gamification')}>
          <Trophy className="h-4 w-4" />
          Thành tích &amp; Cửa hàng
        </Button>
      </div>

      {feedback && (
        <div
          role="status"
          className={`rounded-lg border px-4 py-3 text-sm ${
            feedback.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-200'
              : 'border-red-200 bg-red-50 text-red-900 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-200'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {gamification && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Tóm tắt Thành tích &amp; Trang bị</CardTitle>
            <CardDescription className="flex flex-wrap items-center gap-4 pt-1 font-mono text-xs tabular-nums">
              <span className="inline-flex items-center gap-1 text-sky-700 dark:text-cyan-300">
                <Sparkles className="h-3.5 w-3.5" />
                {gamification.totalXp} XP
              </span>
              <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400">
                <Flame className="h-3.5 w-3.5" />
                {gamification.streak.currentStreak} ngày chuỗi
              </span>
              <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400">
                <Coins className="h-3.5 w-3.5" />
                {gamification.coinBalance} Xu
              </span>
              <span>
                {gamification.unlockedAchievementCount}/{gamification.totalAchievementCount} huy hiệu
              </span>
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-3">
              {(
                [
                  {
                    type: 'AVATAR_FRAME',
                    label: 'Khung Avatar',
                    currentId: gamification.equipped.avatarFrame?.itemId ?? '',
                  },
                  {
                    type: 'PROFILE_BADGE',
                    label: 'Huy hiệu Hồ sơ',
                    currentId: gamification.equipped.profileBadge?.itemId ?? '',
                  },
                  {
                    type: 'LESSON_THEME',
                    label: 'Chủ đề Bài học',
                    currentId: gamification.equipped.lessonTheme?.itemId ?? '',
                  },
                ] as const
              ).map((slot) => {
                const ownedForType = gamification.ownedCosmetics.filter(
                  (c) => c.itemType === slot.type,
                );
                return (
                  <div key={slot.type} className="space-y-1.5">
                    <Label htmlFor={`equip-${slot.type}`}>{slot.label}</Label>
                    <select
                      id={`equip-${slot.type}`}
                      value={slot.currentId}
                      onChange={(e) => void handleEquipChange(slot.type, e.target.value)}
                      className="flex min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    >
                      <option value="">Mặc định</option>
                      {ownedForType.map((c) => (
                        <option key={c.itemId} value={c.itemId}>
                          {c.title}
                        </option>
                      ))}
                    </select>
                  </div>
                );
              })}
            </div>

            {gamification.recentUnlockedAchievements.length > 0 && (
              <div className="space-y-2 border-t border-slate-100 pt-4 dark:border-slate-800">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">
                    Thành tích mới đạt được
                  </span>
                  <button
                    type="button"
                    onClick={() => navigate('/gamification')}
                    className="inline-flex items-center gap-1 font-semibold text-sky-700 hover:text-sky-800 dark:text-cyan-300 cursor-pointer"
                  >
                    Xem tất cả
                    <ArrowRight className="h-3 w-3" />
                  </button>
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  {gamification.recentUnlockedAchievements.slice(0, 4).map((ach) => (
                    <div
                      key={ach.id}
                      className="flex items-center gap-2.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-800 dark:bg-slate-950"
                    >
                      <GamificationIcon
                        iconKey={ach.iconKey}
                        className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400"
                      />
                      <span className="font-medium text-slate-800 dark:text-slate-200">
                        {ach.title}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="grid gap-4 border-t border-slate-100 pt-4 sm:grid-cols-2 dark:border-slate-800">
              <div className="space-y-1.5">
                <Label htmlFor="gami-tz">Múi giờ tính Chuỗi học tập</Label>
                <select
                  id="gami-tz"
                  value={timezone}
                  onChange={(e) => setTimezone(e.target.value)}
                  className="flex min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                >
                  {TIMEZONE_OPTIONS.map((tz) => (
                    <option key={tz.value} value={tz.value}>
                      {tz.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex flex-col justify-between gap-2">
                <label className="flex cursor-pointer items-center gap-2 pt-5 text-xs text-slate-700 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={leaderboardOptIn}
                    onChange={(e) => setLeaderboardOptIn(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300"
                  />
                  Cho phép hiển thị XP ở Bảng xếp hạng (P5)
                </label>
                <div className="flex justify-end">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={savingPrefs}
                    onClick={() => void handleSaveGamificationPrefs()}
                  >
                    {savingPrefs ? 'Đang lưu...' : 'Lưu tùy chọn Chuỗi'}
                  </Button>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Thông tin học viên</CardTitle>
          <CardDescription>
            Email: {user.email} · Phương thức xác thực: {user.authProvider}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSave} className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="prof-name">Tên hiển thị</Label>
                <Input
                  id="prof-name"
                  required
                  minLength={2}
                  maxLength={80}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="prof-grade">Khối lớp</Label>
                <select
                  id="prof-grade"
                  value={gradeLevel}
                  onChange={(e) => setGradeLevel(e.target.value)}
                  className="flex min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                >
                  {GRADE_OPTIONS.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="prof-goal">Mục tiêu học tập</Label>
              <Input
                id="prof-goal"
                maxLength={200}
                placeholder="Ví dụ: Hoàn thành Hóa học 11 KNTT và ôn thi HSG Vật lí"
                value={learningGoal}
                onChange={(e) => setLearningGoal(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="prof-bio">Giới thiệu ngắn</Label>
              <Textarea
                id="prof-bio"
                maxLength={500}
                placeholder="Chia sẻ sở thích khoa học hoặc môn học thế mạnh của bạn..."
                value={bio}
                onChange={(e) => setBio(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="prof-theme">Giao diện mặc định</Label>
              <select
                id="prof-theme"
                value={preferredTheme}
                onChange={(e) => setPreferredTheme(e.target.value as ThemePreference)}
                className="flex min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                <option value="light">Chế độ Sáng</option>
                <option value="dark">Chế độ Tối</option>
                <option value="system">Theo thiết bị</option>
              </select>
            </div>

            <div className="flex justify-end">
              <Button type="submit" disabled={saving}>
                <Save className="h-4 w-4" />
                {saving ? 'Đang lưu...' : 'Lưu thay đổi'}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {canClaimAdmin && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <ShieldCheck className="h-5 w-5 text-sky-600 dark:text-cyan-400" />
              Kích hoạt quyền Quản trị viên đầu tiên
            </CardTitle>
            <CardDescription>
              Hệ thống chưa có tài khoản Quản trị viên (hoặc đã cấu hình mã xác nhận máy chủ).
              Bạn có thể xác nhận quyền Admin cho tài khoản này ngay bây giờ.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <Input
              type="password"
              placeholder="Mã xác nhận (để trống nếu chưa cấu hình)"
              value={adminPasscode}
              onChange={(e) => setAdminPasscode(e.target.value)}
            />
            <Button
              type="button"
              disabled={claimingAdmin}
              onClick={handleClaimAdmin}
            >
              {claimingAdmin ? 'Đang xác nhận...' : 'Nhận quyền Admin'}
            </Button>
          </CardContent>
        </Card>
      )}

      {/* MCP AI Integration Card */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Plug className="h-5 w-5 text-sky-600 dark:text-cyan-400" />
            Kết nối AI ngoài qua MCP (Model Context Protocol)
          </CardTitle>
          <CardDescription>
            Cho phép Claude, Cursor hoặc Gemini CLI tra cứu môn học, tiến độ học tập và chỉ số
            Gamification của bạn qua giao thức MCP chuẩn.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          {(() => {
            const origin =
              typeof window !== 'undefined' ? window.location.origin : 'https://eduquest.example.com';
            const mcpUrl = `${origin}/api/mcp`;
            const configSnippet = JSON.stringify(
              {
                mcpServers: {
                  eduquest: {
                    type: 'http',
                    url: mcpUrl,
                    headers: {
                      Authorization: `Bearer ${newlyCreatedMcpToken ?? '<DAN_MA_TOKEN_MCP_CUA_BAN>'}`,
                    },
                  },
                },
              },
              null,
              2,
            );

            const copyText = (key: string, value: string) => {
              if (typeof navigator !== 'undefined' && navigator.clipboard) {
                void navigator.clipboard.writeText(value);
                setCopiedKey(key);
                setTimeout(() => setCopiedKey(null), 2000);
              }
            };

            const handleCreateMcpToken = async (e: React.FormEvent) => {
              e.preventDefault();
              setCreatingMcpToken(true);
              setFeedback(null);
              try {
                const scopes: McpTokenScope[] =
                  mcpAllowAuthor && (user.role === 'TEACHER' || user.role === 'ADMIN')
                    ? ['read', 'author']
                    : ['read'];
                const res = await apiRequest<McpCreatedTokenResultDTO>('/api/mcp/tokens', {
                  method: 'POST',
                  body: JSON.stringify({
                    name: mcpTokenName.trim() || 'AI Client',
                    scopes,
                    expiresInDays: 90,
                  }),
                });
                setNewlyCreatedMcpToken(res.rawToken);
                setMcpTokens((prev) => [res.token, ...prev]);
                setFeedback({
                  type: 'success',
                  text: 'Đã tạo MCP Token mới. Hãy sao chép ngay vì mã này chỉ hiển thị một lần.',
                });
              } catch (err) {
                setFeedback({
                  type: 'error',
                  text: err instanceof ApiClientError ? err.message : 'Không thể tạo MCP Token.',
                });
              } finally {
                setCreatingMcpToken(false);
              }
            };

            const handleRevokeToken = async (tokenId: string) => {
              try {
                await apiRequest(`/api/mcp/tokens/${tokenId}`, { method: 'DELETE' });
                await loadMcpTokens();
              } catch (err) {
                setFeedback({
                  type: 'error',
                  text: err instanceof ApiClientError ? err.message : 'Không thể thu hồi token.',
                });
              }
            };

            return (
              <>
                <div className="space-y-1.5">
                  <Label>MCP Streamable HTTP Endpoint</Label>
                  <div className="flex items-center gap-2">
                    <Input readOnly value={mcpUrl} className="font-mono text-xs" />
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => copyText('url', mcpUrl)}
                    >
                      {copiedKey === 'url' ? (
                        <Check className="h-4 w-4 text-emerald-600" />
                      ) : (
                        <Copy className="h-4 w-4" />
                      )}
                      {copiedKey === 'url' ? 'Đã chép' : 'Chép URL'}
                    </Button>
                  </div>
                </div>

                <form
                  onSubmit={handleCreateMcpToken}
                  className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/60"
                >
                  <div className="grid gap-3 sm:grid-cols-3 sm:items-end">
                    <div className="space-y-1.5 sm:col-span-2">
                      <Label htmlFor="mcp-token-name">Tên ứng dụng AI kết nối</Label>
                      <Input
                        id="mcp-token-name"
                        required
                        minLength={2}
                        maxLength={80}
                        value={mcpTokenName}
                        onChange={(e) => setMcpTokenName(e.target.value)}
                        placeholder="Ví dụ: Claude Desktop hoặc Cursor"
                      />
                    </div>
                    <Button type="submit" disabled={creatingMcpToken}>
                      <KeyRound className="h-4 w-4" />
                      {creatingMcpToken ? 'Đang tạo...' : 'Tạo MCP Token'}
                    </Button>
                  </div>

                  {(user.role === 'TEACHER' || user.role === 'ADMIN') && (
                    <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
                      <input
                        type="checkbox"
                        checked={mcpAllowAuthor}
                        onChange={(e) => setMcpAllowAuthor(e.target.checked)}
                        className="h-4 w-4 rounded border-slate-300 text-sky-600 focus:ring-sky-600 dark:border-slate-700"
                      />
                      Cho phép AI tra cứu ngân hàng câu hỏi &amp; tạo bài học bản nháp (DRAFT)
                    </label>
                  )}
                </form>

                {newlyCreatedMcpToken && (
                  <div className="space-y-2 rounded-xl border border-emerald-200 bg-emerald-50/80 p-4 dark:border-emerald-900 dark:bg-emerald-950/30">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                        Mã MCP Access Token mới (chỉ hiển thị một lần)
                      </p>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => copyText('token', newlyCreatedMcpToken)}
                      >
                        {copiedKey === 'token' ? (
                          <Check className="h-3.5 w-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                        {copiedKey === 'token' ? 'Đã chép' : 'Chép Token'}
                      </Button>
                    </div>
                    <p className="break-all rounded-lg bg-white px-3 py-2 font-mono text-xs text-slate-900 dark:bg-slate-900 dark:text-slate-100">
                      {newlyCreatedMcpToken}
                    </p>
                  </div>
                )}

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label>Cấu hình JSON mẫu (Claude / Cursor / MCP Client)</Label>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => copyText('config', configSnippet)}
                    >
                      {copiedKey === 'config' ? (
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      {copiedKey === 'config' ? 'Đã chép JSON' : 'Chép JSON'}
                    </Button>
                  </div>
                  <pre className="overflow-x-auto rounded-xl border border-slate-200 bg-slate-950 p-3.5 font-mono text-xs leading-relaxed text-slate-100 dark:border-slate-800">
                    {configSnippet}
                  </pre>
                </div>

                <div className="space-y-2">
                  <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                    Danh sách Token đã cấp ({mcpTokens.filter((t) => !t.revokedAt).length} đang hoạt động)
                  </p>
                  {mcpTokens.length === 0 ? (
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Chưa có MCP Token nào. Hãy tạo token để kết nối ứng dụng AI yêu thích của bạn.
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                      {mcpTokens.map((tok) => (
                        <div
                          key={tok.id}
                          className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs"
                        >
                          <div className="space-y-0.5">
                            <p className="font-semibold text-slate-900 dark:text-white">
                              {tok.name}{' '}
                              <span className="font-mono font-normal text-slate-500 dark:text-slate-400">
                                ({tok.tokenPrefix}...)
                              </span>
                            </p>
                            <p className="text-slate-500 dark:text-slate-400">
                              Quyền: {tok.scopes.join(', ')} ·{' '}
                              {tok.revokedAt
                                ? 'Đã thu hồi'
                                : tok.lastUsedAt
                                  ? `Dùng gần nhất ${new Date(tok.lastUsedAt).toLocaleDateString('vi-VN')}`
                                  : 'Chưa sử dụng'}
                            </p>
                          </div>
                          {!tok.revokedAt && (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => void handleRevokeToken(tok.id)}
                            >
                              <Trash2 className="h-3.5 w-3.5 text-rose-600" />
                              Thu hồi
                            </Button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            );
          })()}
        </CardContent>
      </Card>
    </div>
  );
}
