import React, { useState } from 'react';
import { UserPlus } from 'lucide-react';
import { Button } from '../components/ui/button.tsx';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card.tsx';
import { Input, Label } from '../components/ui/input.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { ApiClientError } from '../lib/api.ts';

interface RegisterPageProps {
  navigate: (path: string) => void;
}

const GRADE_OPTIONS = ['Lớp 10', 'Lớp 11', 'Lớp 12', 'Chuyên Khoa học'];

export function RegisterPage({ navigate }: RegisterPageProps) {
  const { registerWithEmail, loginWithGoogle } = useAuth();
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [gradeLevel, setGradeLevel] = useState('Lớp 10');
  const [submitting, setSubmitting] = useState(false);
  const [googleSubmitting, setGoogleSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSubmitting(true);
    try {
      await registerWithEmail({
        email,
        password,
        displayName,
        gradeLevel,
      });
      navigate('/');
    } catch (err) {
      if (err instanceof ApiClientError) {
        setErrorMessage(err.message);
      } else {
        setErrorMessage('Đăng ký không thành công. Vui lòng kiểm tra thông tin.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleLogin = async () => {
    setErrorMessage(null);
    setGoogleSubmitting(true);
    try {
      await loginWithGoogle();
      navigate('/');
    } catch (err) {
      if (err instanceof ApiClientError) {
        setErrorMessage(err.message);
      } else {
        setErrorMessage('Đăng nhập Google không thành công.');
      }
    } finally {
      setGoogleSubmitting(false);
    }
  };

  return (
    <div className="mx-auto flex max-w-md flex-col px-4 py-12 sm:py-16">
      <Card>
        <CardHeader>
          <p className="text-xs font-medium text-sky-700 dark:text-cyan-300">
            EduQuest · Tạo hồ sơ học tập
          </p>
          <CardTitle className="text-2xl">Đăng ký tài khoản</CardTitle>
          <CardDescription>
            Tài khoản mới được khởi tạo với vai trò Học sinh để theo dõi tiến độ các môn Khoa học.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          {errorMessage && (
            <div
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-200"
            >
              {errorMessage}
            </div>
          )}

          <Button
            type="button"
            variant="outline"
            className="w-full"
            disabled={googleSubmitting || submitting}
            onClick={handleGoogleLogin}
          >
            {googleSubmitting ? 'Đang kết nối Google...' : 'Đăng ký nhanh với Google'}
          </Button>

          <div className="relative flex items-center py-1">
            <div className="flex-grow border-t border-slate-200 dark:border-slate-800" />
            <span className="mx-3 shrink-0 text-xs text-slate-500 dark:text-slate-400">
              hoặc tạo bằng email
            </span>
            <div className="flex-grow border-t border-slate-200 dark:border-slate-800" />
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="reg-name">Họ và tên hiển thị</Label>
              <Input
                id="reg-name"
                type="text"
                required
                minLength={2}
                maxLength={80}
                placeholder="Nguyễn Minh Anh"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="reg-email">Email</Label>
              <Input
                id="reg-email"
                type="email"
                required
                autoComplete="email"
                placeholder="minhanh@eduquest.vn"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="reg-grade">Khối lớp mục tiêu</Label>
              <select
                id="reg-grade"
                value={gradeLevel}
                onChange={(e) => setGradeLevel(e.target.value)}
                className="flex min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus-visible:ring-cyan-400"
              >
                {GRADE_OPTIONS.map((grade) => (
                  <option key={grade} value={grade}>
                    {grade}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="reg-password">Mật khẩu (tối thiểu 8 ký tự)</Label>
              <Input
                id="reg-password"
                type="password"
                required
                minLength={8}
                maxLength={128}
                autoComplete="new-password"
                placeholder="Tối thiểu 8 ký tự"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>

            <Button
              type="submit"
              className="w-full"
              disabled={submitting || googleSubmitting}
            >
              <UserPlus className="h-4 w-4" />
              {submitting ? 'Đang tạo tài khoản...' : 'Tạo tài khoản'}
            </Button>
          </form>

          <p className="text-center text-sm text-slate-600 dark:text-slate-400">
            Đã có tài khoản?{' '}
            <a
              href="/login"
              onClick={(e) => {
                e.preventDefault();
                navigate('/login');
              }}
              className="font-medium text-sky-700 hover:underline dark:text-cyan-300"
            >
              Đăng nhập ngay
            </a>
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
