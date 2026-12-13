import React, { useCallback, useEffect, useState } from 'react';
import { AppShell } from './components/AppShell.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { AuthProvider } from './context/AuthContext.tsx';
import { ThemeProvider } from './context/ThemeContext.tsx';
import { AdminDashboardPage } from './pages/AdminDashboardPage.tsx';
import { CourseDetailPage } from './pages/CourseDetailPage.tsx';
import { HomeDashboardPage } from './pages/HomeDashboardPage.tsx';
import { LoginPage } from './pages/LoginPage.tsx';
import { ProfilePage } from './pages/ProfilePage.tsx';
import { RegisterPage } from './pages/RegisterPage.tsx';
import { SubjectDetailPage } from './pages/SubjectDetailPage.tsx';
import { SubjectsExplorerPage } from './pages/SubjectsExplorerPage.tsx';

function EduQuestRouter() {
  const [currentPath, setCurrentPath] = useState<string>(
    () => window.location.pathname || '/',
  );

  useEffect(() => {
    const onPopState = () => {
      setCurrentPath(window.location.pathname || '/');
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = useCallback((nextPath: string) => {
    if (nextPath !== window.location.pathname) {
      window.history.pushState({}, '', nextPath);
      setCurrentPath(nextPath);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, []);

  const renderPage = () => {
    if (currentPath === '/' || currentPath === '') {
      return <HomeDashboardPage navigate={navigate} />;
    }
    if (currentPath === '/login') {
      return <LoginPage navigate={navigate} />;
    }
    if (currentPath === '/register') {
      return <RegisterPage navigate={navigate} />;
    }
    if (currentPath === '/subjects') {
      return <SubjectsExplorerPage navigate={navigate} />;
    }
    if (currentPath.startsWith('/subjects/')) {
      const slug = currentPath.slice('/subjects/'.length).split('/')[0];
      return <SubjectDetailPage slug={slug} navigate={navigate} />;
    }
    if (currentPath.startsWith('/courses/')) {
      const slug = currentPath.slice('/courses/'.length).split('/')[0];
      return <CourseDetailPage slug={slug} navigate={navigate} />;
    }
    if (currentPath === '/profile') {
      return <ProfilePage navigate={navigate} />;
    }
    if (currentPath === '/admin') {
      return <AdminDashboardPage navigate={navigate} />;
    }

    return <HomeDashboardPage navigate={navigate} />;
  };

  return (
    <AppShell currentPath={currentPath} navigate={navigate}>
      {renderPage()}
    </AppShell>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <AuthProvider>
          <EduQuestRouter />
        </AuthProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
