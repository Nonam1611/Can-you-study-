import React, { useState } from 'react';
import { LogIn } from 'lucide-react';
import { Button } from '../components/ui/button.tsx';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card.tsx';
import { Input, Label } from '../components/ui/input.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { ApiClientError } from '../lib/api.ts';

interface LoginPageProps {
  navigate: (path: string) => void;
}

export function LoginPage({ navigate }: LoginPageProps) {
  const { loginWithEmail, loginWithGoogle } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [googleSubmitting, setGoogleSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSubmitting(true);
    try {
      await loginWithEmail(email, password);
      navigate('/');
    } catch (err) {
      if (err instanceof ApiClientError) {
        setErrorMessage(err.message);
      } else {
        setErrorMessage('Không thể đăng nhập. Vui lòng thử lại.');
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
        setErrorMessage('Đăng nhập Google không thành công hoặc đã bị hủy.');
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
            EduQuest · LEARN • PLAY • MASTER
          </p>
          <CardTitle className="text-2xl">Đăng nhập tài khoản</CardTitle>
          <CardDescription>
            Truy cập lộ trình học tập Toán, Vật lí, Hóa học và Sinh học của bạn.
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
            {googleSubmitting ? 'Đang kết nối Google...' : 'Tiếp tục với Google'}
          </Button>

          <div className="relative flex items-center py-1">
            <div className="flex-grow border-t border-slate-200 dark:border-slate-800" />
            <span className="mx-3 shrink-0 text-xs text-slate-500 dark:text-slate-400">
              hoặc dùng email
            </span>
            <div className="flex-grow border-t border-slate-200 dark:border-slate-800" />
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="login-email">Email</Label>
              <Input
                id="login-email"
                type="email"
                required
                autoComplete="email"
                placeholder="hocsinh@eduquest.vn"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="login-password">Mật khẩu</Label>
              <Input
                id="login-password"
                type="password"
                required
                autoComplete="current-password"
                placeholder="Nhập mật khẩu"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>

            <Button
              type="submit"
              className="w-full"
              disabled={submitting || googleSubmitting}
            >
              <LogIn className="h-4 w-4" />
              {submitting ? 'Đang đăng nhập...' : 'Đăng nhập'}
            </Button>
          </form>

          <p className="text-center text-sm text-slate-600 dark:text-slate-400">
            Chưa có tài khoản?{' '}
            <a
              href="/register"
              onClick={(e) => {
                e.preventDefault();
                navigate('/register');
              }}
              className="font-medium text-sky-700 hover:underline dark:text-cyan-300"
            >
              Đăng ký học viên mới
            </a>
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
