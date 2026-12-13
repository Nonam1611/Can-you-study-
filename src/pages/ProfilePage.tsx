import React, { useEffect, useState } from 'react';
import { Save, ShieldCheck } from 'lucide-react';
import { Button } from '../components/ui/button.tsx';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card.tsx';
import { Input, Label, Textarea } from '../components/ui/input.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { useTheme } from '../context/ThemeContext.tsx';
import { apiRequest, ApiClientError } from '../lib/api.ts';
import { syncFirebaseUserSnapshot } from '../lib/firebase.ts';
import { ROLE_LABELS } from '../lib/subjectAssets.ts';
import type { ThemePreference, UserProfileDTO } from '../shared/types.ts';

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
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null,
  );

  useEffect(() => {
    if (profile) {
      setDisplayName(profile.displayName);
      setGradeLevel(profile.gradeLevel);
      setLearningGoal(profile.learningGoal);
      setBio(profile.bio);
      setPreferredTheme(profile.preferredTheme);
    }
  }, [profile]);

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

  return (
    <div className="mx-auto max-w-3xl space-y-8 px-4 py-10 sm:px-6">
      <div className="space-y-1">
        <p className="text-xs font-medium text-sky-700 dark:text-cyan-300">
          Tài khoản · {ROLE_LABELS[user.role]}
        </p>
        <h1 className="font-display text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
          Hồ sơ cá nhân
        </h1>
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
    </div>
  );
}
