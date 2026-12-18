import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { AppState } from 'react-native';
import { api, setUnauthorizedListener } from '@/lib/api';
import { decodeJwtExp } from '@/lib/format';
import { cancelAllScheduledReminders } from '@/lib/notifications';
import {
  clearAuthSession,
  loadAuthSession,
  saveAuthSession,
} from '@/lib/storage';
import type { UserProfile } from '@/types/api';

interface AuthContextValue {
  user: UserProfile | null;
  isLoading: boolean;
  expiredNotice: string | null;
  clearExpiredNotice: () => void;
  login: (email: string, password: string) => Promise<void>;
  register: (name: string, email: string, password: string) => Promise<void>;
  logout: (reason?: string) => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

function isExpired(token: string, expiresAt: number | null): boolean {
  const expSeconds = expiresAt ?? decodeJwtExp(token);
  if (!expSeconds) return false;
  return expSeconds * 1000 <= Date.now();
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [expiredNotice, setExpiredNotice] = useState<string | null>(null);
  const expiryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearExpiryTimer = useCallback(() => {
    if (expiryTimerRef.current) {
      clearTimeout(expiryTimerRef.current);
      expiryTimerRef.current = null;
    }
  }, []);

  const logout = useCallback(
    async (reason?: string) => {
      clearExpiryTimer();
      await clearAuthSession();
      await cancelAllScheduledReminders().catch(() => {});
      setUser(null);
      if (reason) {
        setExpiredNotice(reason);
      }
    },
    [clearExpiryTimer]
  );

  const scheduleAutoLogout = useCallback(
    (token: string, expiresAt: number | null) => {
      clearExpiryTimer();
      const expSeconds = expiresAt ?? decodeJwtExp(token);
      if (!expSeconds) return;

      const msRemaining = expSeconds * 1000 - Date.now();
      if (msRemaining <= 0) {
        void logout('Your session has expired. Please sign in again.');
        return;
      }

      // Clamp to max 24h timeout chunk; AppState listener also verifies on resume
      const delay = Math.min(msRemaining, 24 * 60 * 60 * 1000);
      expiryTimerRef.current = setTimeout(() => {
        if (expSeconds * 1000 <= Date.now()) {
          void logout('Your session has expired. Please sign in again.');
        } else {
          scheduleAutoLogout(token, expiresAt);
        }
      }, delay);
    },
    [clearExpiryTimer, logout]
  );

  useEffect(() => {
    setUnauthorizedListener(() => {
      void logout('Your session expired or was revoked. Please sign in again.');
    });
    return () => setUnauthorizedListener(null);
  }, [logout]);

  // Hydrate session on launch
  useEffect(() => {
    let active = true;

    async function hydrate() {
      try {
        const stored = await loadAuthSession();
        if (!active) return;

        if (!stored) {
          setUser(null);
          return;
        }

        if (isExpired(stored.token, stored.expiresAt)) {
          await clearAuthSession();
          if (active) {
            setUser(null);
            setExpiredNotice('Your session has expired. Please sign in again.');
          }
          return;
        }

        const profile = await api.getMe();
        if (!active) return;
        setUser(profile);
        scheduleAutoLogout(stored.token, stored.expiresAt);
      } catch {
        await clearAuthSession();
        if (active) setUser(null);
      } finally {
        if (active) setIsLoading(false);
      }
    }

    void hydrate();

    return () => {
      active = false;
      clearExpiryTimer();
    };
  }, [clearExpiryTimer, scheduleAutoLogout]);

  // Re-check expiry when app returns to foreground
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active' && user) {
        void loadAuthSession().then((stored) => {
          if (!stored || isExpired(stored.token, stored.expiresAt)) {
            void logout('Your session has expired. Please sign in again.');
          }
        });
      }
    });
    return () => sub.remove();
  }, [logout, user]);

  const login = useCallback(
    async (email: string, password: string) => {
      const res = await api.login(email, password);
      await saveAuthSession({
        token: res.token,
        refreshToken: res.refreshToken,
        expiresAt: res.expiresAt,
      });
      setExpiredNotice(null);
      setUser(res.user);
      scheduleAutoLogout(res.token, res.expiresAt);
    },
    [scheduleAutoLogout]
  );

  const register = useCallback(
    async (name: string, email: string, password: string) => {
      const res = await api.register(name, email, password);
      await saveAuthSession({
        token: res.token,
        refreshToken: res.refreshToken,
        expiresAt: res.expiresAt,
      });
      setExpiredNotice(null);
      setUser(res.user);
      scheduleAutoLogout(res.token, res.expiresAt);
    },
    [scheduleAutoLogout]
  );

  const refreshUser = useCallback(async () => {
    const profile = await api.getMe();
    setUser(profile);
  }, []);

  const clearExpiredNotice = useCallback(() => setExpiredNotice(null), []);

  return (
    <AuthContext.Provider
      value={{
        user,
        isLoading,
        expiredNotice,
        clearExpiredNotice,
        login,
        register,
        logout,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}
