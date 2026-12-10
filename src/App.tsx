/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { X } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { AIChatWidget } from './components/AIChatWidget';
import { Footer } from './components/Footer';
import { Navbar } from './components/Navbar';
import { AppProvider, useApp } from './context/AppContext';
import { AdminDashboardPage } from './pages/AdminDashboardPage';
import { LoginPage, RegisterPage } from './pages/AuthPages';
import { BrowseItemsPage } from './pages/BrowsePages';
import { AboutPage, ContactPage } from './pages/InfoPages';
import { LandingPage } from './pages/LandingPage';
import { AIMatchResultsPage, OwnershipVerificationPage } from './pages/MatchesAndVerificationPages';
import { NotificationsPage, ProfilePage, RecoveryTrackingPage } from './pages/RecoveryAndNotificationsPages';
import { ReportFoundPage, ReportLostPage } from './pages/ReportPages';
import { UserDashboardPage } from './pages/UserDashboardPage';

function ToastShelf() {
  const { toasts, dismissToast } = useApp();
  if (toasts.length === 0) return null;

  return (
    <div
      className="fixed top-20 right-4 z-50 flex w-full max-w-sm flex-col gap-2"
      role="status"
      aria-live="polite"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className={`flex items-start justify-between gap-3 rounded-xl border px-4 py-3 text-sm shadow-lg ${
            toast.type === 'error'
              ? 'border-red-200 bg-red-50 text-red-900 dark:border-red-900 dark:bg-red-950 dark:text-red-100'
              : toast.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950 dark:text-emerald-100'
              : 'border-slate-200 bg-white text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100'
          }`}
        >
          <span>{toast.text}</span>
          <button
            type="button"
            onClick={() => dismissToast(toast.id)}
            className="shrink-0 cursor-pointer opacity-70 hover:opacity-100"
            aria-label="Dismiss notification"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      ))}
    </div>
  );
}

function RouterShell() {
  const [path, setPath] = useState<string>(() => window.location.pathname || '/');

  useEffect(() => {
    const onPopState = () => {
      setPath(window.location.pathname || '/');
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = useCallback((nextPath: string) => {
    if (nextPath !== window.location.pathname) {
      window.history.pushState({}, '', nextPath);
    }
    setPath(nextPath);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const renderPage = () => {
    if (path === '/' || path === '') return <LandingPage navigate={navigate} />;
    if (path === '/login') return <LoginPage navigate={navigate} />;
    if (path === '/register') return <RegisterPage navigate={navigate} />;
    if (path === '/dashboard') return <UserDashboardPage navigate={navigate} />;
    if (path === '/report-lost') return <ReportLostPage navigate={navigate} />;
    if (path === '/report-found') return <ReportFoundPage navigate={navigate} />;
    if (path === '/lost') return <BrowseItemsPage mode="lost" navigate={navigate} />;
    if (path === '/found') return <BrowseItemsPage mode="found" navigate={navigate} />;
    if (path === '/matches') return <AIMatchResultsPage navigate={navigate} />;
    if (path === '/verification') return <OwnershipVerificationPage navigate={navigate} />;
    if (path.startsWith('/verification/')) {
      const id = Number(path.split('/')[2]);
      return <OwnershipVerificationPage matchId={Number.isFinite(id) ? id : undefined} navigate={navigate} />;
    }
    if (path === '/notifications') return <NotificationsPage navigate={navigate} />;
    if (path === '/profile') return <ProfilePage navigate={navigate} />;
    if (path === '/recovery') return <RecoveryTrackingPage navigate={navigate} />;
    if (path.startsWith('/recovery/')) {
      const id = Number(path.split('/')[2]);
      return <RecoveryTrackingPage matchId={Number.isFinite(id) ? id : undefined} navigate={navigate} />;
    }
    if (path === '/admin') return <AdminDashboardPage navigate={navigate} />;
    if (path === '/about') return <AboutPage navigate={navigate} />;
    if (path === '/contact') return <ContactPage />;
    return <LandingPage navigate={navigate} />;
  };

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <Navbar currentPath={path} navigate={navigate} />
      <ToastShelf />
      <main className="flex-1">{renderPage()}</main>
      <Footer navigate={navigate} />
      <AIChatWidget />
    </div>
  );
}

export default function App() {
  return (
    <AppProvider>
      <RouterShell />
    </AppProvider>
  );
}
