import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { TRANSLATIONS, type TranslationCatalog } from '../i18n/translations';
import { api, setStoredToken } from '../services/api';
import type { AuthUser, Locale } from '../types/domain';

export type ToastTone = 'info' | 'success' | 'warning' | 'danger';

export interface ToastItem {
  id: string;
  tone: ToastTone;
  message: string;
}

interface AppContextValue {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  t: TranslationCatalog;
  fontScale: 'default' | 'large';
  setFontScale: (scale: 'default' | 'large') => void;
  highContrast: boolean;
  setHighContrast: (enabled: boolean) => void;
  isOnline: boolean;
  apiStatus: 'checking' | 'connected' | 'unreachable';
  refreshApiHealth: () => Promise<void>;
  user: AuthUser | null;
  setUser: (user: AuthUser | null, token?: string | null) => void;
  signOut: () => Promise<void>;
  toasts: ToastItem[];
  notify: (message: string, tone?: ToastTone) => void;
  dismissToast: (id: string) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(() => {
    try {
      const saved = localStorage.getItem('sv_locale');
      if (saved === 'en' || saved === 'hi' || saved === 'sat') return saved;
    } catch {
      // ignore
    }
    return 'en';
  });

  const [fontScale, setFontScaleState] = useState<'default' | 'large'>(() => {
    try {
      return localStorage.getItem('sv_font_scale') === 'large' ? 'large' : 'default';
    } catch {
      return 'default';
    }
  });

  const [highContrast, setHighContrastState] = useState<boolean>(() => {
    try {
      return localStorage.getItem('sv_high_contrast') === 'true';
    } catch {
      return false;
    }
  });

  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );
  const [apiStatus, setApiStatus] = useState<'checking' | 'connected' | 'unreachable'>('checking');
  const [user, setUserState] = useState<AuthUser | null>(() => {
    try {
      const token = sessionStorage.getItem('sv_access_token');
      const rawUser = sessionStorage.getItem('sv_user');
      if (token && rawUser) return JSON.parse(rawUser) as AuthUser;
    } catch {
      // ignore
    }
    return null;
  });
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  useEffect(() => {
    document.documentElement.lang = locale;
    try {
      localStorage.setItem('sv_locale', locale);
    } catch {
      // ignore
    }
  }, [locale]);

  useEffect(() => {
    document.documentElement.dataset.fontScale = fontScale;
    try {
      localStorage.setItem('sv_font_scale', fontScale);
    } catch {
      // ignore
    }
  }, [fontScale]);

  useEffect(() => {
    document.documentElement.dataset.contrast = highContrast ? 'high' : 'normal';
    try {
      localStorage.setItem('sv_high_contrast', String(highContrast));
    } catch {
      // ignore
    }
  }, [highContrast]);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const refreshApiHealth = useCallback(async () => {
    setApiStatus('checking');
    try {
      await api.checkHealth();
      setApiStatus('connected');
    } catch {
      setApiStatus('unreachable');
    }
  }, []);

  useEffect(() => {
    void refreshApiHealth();
  }, [refreshApiHealth]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const notify = useCallback(
    (message: string, tone: ToastTone = 'info') => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-3), { id, tone, message }]);
      window.setTimeout(() => dismissToast(id), 5500);
    },
    [dismissToast],
  );

  const setUser = useCallback((nextUser: AuthUser | null, token?: string | null) => {
    setUserState(nextUser);
    try {
      if (nextUser) sessionStorage.setItem('sv_user', JSON.stringify(nextUser));
      else sessionStorage.removeItem('sv_user');
    } catch {
      // ignore
    }
    if (token !== undefined) setStoredToken(token);
  }, []);

  useEffect(() => {
    const onUnauthorized = () => {
      setUser(null, null);
    };
    window.addEventListener('sv:unauthorized', onUnauthorized);
    return () => window.removeEventListener('sv:unauthorized', onUnauthorized);
  }, [setUser]);

  const signOut = useCallback(async () => {
    try {
      if (apiStatus === 'connected') await api.logout();
    } catch {
      // proceed to clear local session
    }
    setUser(null, null);
    notify('Signed out of session.', 'info');
  }, [apiStatus, notify, setUser]);

  const value = useMemo<AppContextValue>(
    () => ({
      locale,
      setLocale: setLocaleState,
      t: TRANSLATIONS[locale],
      fontScale,
      setFontScale: setFontScaleState,
      highContrast,
      setHighContrast: setHighContrastState,
      isOnline,
      apiStatus,
      refreshApiHealth,
      user,
      setUser,
      signOut,
      toasts,
      notify,
      dismissToast,
    }),
    [
      locale,
      fontScale,
      highContrast,
      isOnline,
      apiStatus,
      refreshApiHealth,
      user,
      setUser,
      signOut,
      toasts,
      notify,
      dismissToast,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useAppContext(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useAppContext must be used inside AppProvider');
  return ctx;
}
