import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { TRANSLATIONS } from '../i18n/translations';
import type { Language, PlatformStats, ThemeMode, User } from '../types';

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  text: string;
}

interface AppContextValue {
  user: User | null;
  token: string | null;
  theme: ThemeMode;
  language: Language;
  stats: PlatformStats | null;
  unreadNotifications: number;
  toasts: ToastMessage[];
  setTheme: (mode: ThemeMode) => void;
  toggleTheme: () => void;
  setLanguage: (lang: Language) => void;
  setSession: (token: string | null, user: User | null) => void;
  logout: () => Promise<void>;
  refreshStats: () => Promise<void>;
  refreshNotificationCount: () => Promise<void>;
  showToast: (text: string, type?: 'success' | 'error' | 'info') => void;
  dismissToast: (id: string) => void;
  apiFetch: <T = unknown>(path: string, options?: RequestInit) => Promise<T>;
  t: (key: string) => string;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  // Token kept strictly in React memory (never persisted in localStorage/sessionStorage)
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [theme, setThemeState] = useState<ThemeMode>(() => {
    if (typeof window !== 'undefined') {
      const saved = window.localStorage.getItem('findmate_theme');
      if (saved === 'dark' || saved === 'light') return saved;
    }
    return 'light';
  });
  const [language, setLanguageState] = useState<Language>(() => {
    if (typeof window !== 'undefined') {
      const saved = window.localStorage.getItem('findmate_lang');
      if (saved === 'te' || saved === 'en') return saved;
    }
    return 'en';
  });
  const [stats, setStats] = useState<PlatformStats | null>(null);
  const [unreadNotifications, setUnreadNotifications] = useState<number>(0);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try {
      window.localStorage.setItem('findmate_theme', theme);
    } catch {
      // ignore storage errors
    }
  }, [theme]);

  const setTheme = useCallback((mode: ThemeMode) => {
    setThemeState(mode);
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeState((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  const setLanguage = useCallback((lang: Language) => {
    setLanguageState(lang);
    try {
      window.localStorage.setItem('findmate_lang', lang);
    } catch {
      // ignore storage errors
    }
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const showToast = useCallback((text: string, type: 'success' | 'error' | 'info' = 'info') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-3), { id, type, text }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 5000);
  }, []);

  const apiFetch = useCallback(
    async <T = unknown>(path: string, options: RequestInit = {}): Promise<T> => {
      const headers = new Headers(options.headers || {});
      if (!headers.has('Content-Type') && options.body && typeof options.body === 'string') {
        headers.set('Content-Type', 'application/json');
      }
      if (token) {
        headers.set('Authorization', `Bearer ${token}`);
      }
      const res = await fetch(path, { ...options, headers });
      const data = (await res.json().catch(() => ({}))) as T & { error?: string };
      if (!res.ok) {
        throw new Error(data.error || `Request failed with status ${res.status}`);
      }
      return data;
    },
    [token]
  );

  const refreshStats = useCallback(async () => {
    try {
      const res = await fetch('/api/stats');
      if (res.ok) {
        const data = (await res.json()) as PlatformStats;
        setStats(data);
      }
    } catch {
      // ignore transient network failures
    }
  }, []);

  const refreshNotificationCount = useCallback(async () => {
    if (!token) {
      setUnreadNotifications(0);
      return;
    }
    try {
      const data = await apiFetch<{ unreadCount: number }>('/api/notifications');
      setUnreadNotifications(data.unreadCount || 0);
    } catch {
      // ignore
    }
  }, [token, apiFetch]);

  useEffect(() => {
    void refreshStats();
  }, [refreshStats]);

  useEffect(() => {
    void refreshNotificationCount();
    if (!token) return;
    const timer = setInterval(() => {
      void refreshNotificationCount();
    }, 20000);
    return () => clearInterval(timer);
  }, [token, refreshNotificationCount]);

  const setSession = useCallback((newToken: string | null, newUser: User | null) => {
    setToken(newToken);
    setUser(newUser);
    if (newUser?.preferred_language) {
      setLanguageState(newUser.preferred_language);
    }
  }, []);

  const logout = useCallback(async () => {
    if (token) {
      try {
        await apiFetch('/api/auth/logout', { method: 'POST' });
      } catch {
        // ignore logout error
      }
    }
    setToken(null);
    setUser(null);
    setUnreadNotifications(0);
    showToast('Signed out cleanly.', 'info');
  }, [token, apiFetch, showToast]);

  const t = useCallback(
    (key: string): string => {
      return TRANSLATIONS[language][key] || TRANSLATIONS.en[key] || key;
    },
    [language]
  );

  return (
    <AppContext.Provider
      value={{
        user,
        token,
        theme,
        language,
        stats,
        unreadNotifications,
        toasts,
        setTheme,
        toggleTheme,
        setLanguage,
        setSession,
        logout,
        refreshStats,
        refreshNotificationCount,
        showToast,
        dismissToast,
        apiFetch,
        t,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
