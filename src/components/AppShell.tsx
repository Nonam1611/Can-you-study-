import React, { useState } from 'react';
import { Menu, Moon, Sun, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { useTheme } from '../context/ThemeContext.tsx';
import { ROLE_LABELS } from '../lib/subjectAssets.ts';
import { Button } from './ui/button.tsx';

interface AppShellProps {
  currentPath: string;
  navigate: (path: string) => void;
  children: React.ReactNode;
}

export function AppShell({ currentPath, navigate, children }: AppShellProps) {
  const { user, profile, logout } = useAuth();
  const { resolvedTheme, toggleTheme } = useTheme();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const isStaff = user?.role === 'ADMIN' || user?.role === 'TEACHER';

  const navItems = [
    { label: 'Tổng quan', path: '/' },
    { label: 'Môn học', path: '/subjects' },
    ...(user ? [{ label: 'Thành tích', path: '/gamification' }] : []),
    ...(user ? [{ label: 'Hồ sơ', path: '/profile' }] : []),
    ...(isStaff ? [{ label: 'Quản trị', path: '/admin' }] : []),
  ];

  const isActive = (path: string) => {
    if (path === '/') return currentPath === '/';
    return currentPath === path || currentPath.startsWith(`${path}/`);
  };

  const handleNav = (path: string) => {
    setMobileMenuOpen(false);
    navigate(path);
  };

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900 transition-colors dark:bg-slate-950 dark:text-slate-100">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur dark:border-slate-800 dark:bg-slate-950/95">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-8 px-4 sm:px-6">
          {/* Zone 1: Single-line Brand Wordmark */}
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              handleNav('/');
            }}
            className="font-display text-xl font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 dark:text-white"
          >
            EduQuest
          </a>

          {/* Zone 2: Concise single-line nav links */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
            {navItems.map((item) => (
              <a
                key={item.path}
                href={item.path}
                onClick={(e) => {
                  e.preventDefault();
                  handleNav(item.path);
                }}
                className={`whitespace-nowrap shrink-0 py-1 transition-colors ${
                  isActive(item.path)
                    ? 'border-b-2 border-sky-600 text-slate-900 dark:border-cyan-400 dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                {item.label}
              </a>
            ))}
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="flex items-center gap-3 shrink-0">
            {user ? (
              <Button
                variant="outline"
                size="sm"
                className="hidden md:inline-flex"
                onClick={() => handleNav('/profile')}
              >
                {profile?.displayName || user.email}
              </Button>
            ) : (
              <Button
                size="sm"
                className="hidden md:inline-flex"
                onClick={() => handleNav('/login')}
              >
                Đăng nhập
              </Button>
            )}

            <button
              type="button"
              aria-label="Mở menu điều hướng"
              className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100 md:hidden dark:border-slate-800 dark:text-slate-200 dark:hover:bg-slate-800"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Menu Drawer */}
        {mobileMenuOpen && (
          <div className="border-t border-slate-200 bg-white px-4 py-4 md:hidden dark:border-slate-800 dark:bg-slate-950">
            <nav className="flex flex-col gap-2">
              {navItems.map((item) => (
                <button
                  key={item.path}
                  type="button"
                  onClick={() => handleNav(item.path)}
                  className={`flex min-h-11 items-center rounded-lg px-3 text-left text-sm font-medium ${
                    isActive(item.path)
                      ? 'bg-sky-50 text-sky-700 dark:bg-cyan-950/60 dark:text-cyan-300'
                      : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`}
                >
                  {item.label}
                </button>
              ))}
              {user ? (
                <div className="mt-2 flex items-center justify-between border-t border-slate-200 pt-3 dark:border-slate-800">
                  <span className="text-xs text-slate-600 dark:text-slate-400">
                    {profile?.displayName} · {ROLE_LABELS[user.role]}
                  </span>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      void logout().then(() => navigate('/login'));
                    }}
                  >
                    Đăng xuất
                  </Button>
                </div>
              ) : (
                <div className="mt-2 flex gap-2 border-t border-slate-200 pt-3 dark:border-slate-800">
                  <Button
                    className="flex-1"
                    onClick={() => handleNav('/login')}
                  >
                    Đăng nhập
                  </Button>
                  <Button
                    variant="outline"
                    className="flex-1"
                    onClick={() => handleNav('/register')}
                  >
                    Đăng ký
                  </Button>
                </div>
              )}
            </nav>
          </div>
        )}
      </header>

      {/* Main Content */}
      <main className="flex-1">{children}</main>

      {/* Clean Footer with Theme Switcher & User Actions */}
      <footer className="border-t border-slate-200 bg-white py-6 dark:border-slate-800 dark:bg-slate-950">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600 dark:text-slate-400">
            <span className="font-display font-semibold text-slate-900 dark:text-slate-100">
              EduQuest
            </span>
            <span aria-hidden="true">·</span>
            <span>LEARN • PLAY • MASTER</span>
            <span aria-hidden="true">·</span>
            <span>Nền tảng Khoa học THPT &amp; Chuyên sâu</span>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={toggleTheme}
              className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 whitespace-nowrap shrink-0 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
            >
              {resolvedTheme === 'dark' ? (
                <>
                  <Sun className="h-3.5 w-3.5" />
                  Chế độ Sáng
                </>
              ) : (
                <>
                  <Moon className="h-3.5 w-3.5" />
                  Chế độ Tối
                </>
              )}
            </button>

            {user && (
              <button
                type="button"
                onClick={() => void logout().then(() => navigate('/login'))}
                className="inline-flex min-h-9 items-center rounded-lg px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 whitespace-nowrap shrink-0 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100 cursor-pointer"
              >
                Đăng xuất
              </button>
            )}
          </div>
        </div>
      </footer>
    </div>
  );
}
