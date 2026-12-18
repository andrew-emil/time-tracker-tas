import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

export interface StoredAuthSession {
  token: string;
  refreshToken: string;
  expiresAt: number | null;
}

const AUTH_SESSION_KEY = 'chrono_auth_session';
const THEME_PREF_KEY = 'chrono_theme_pref';
const NOTIFICATIONS_PREF_KEY = 'chrono_notifications_enabled';

async function setItem(key: string, value: string): Promise<void> {
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(key, value);
    }
    return;
  }
  await SecureStore.setItemAsync(key, value);
}

async function getItem(key: string): Promise<string | null> {
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage.getItem(key);
    }
    return null;
  }
  return SecureStore.getItemAsync(key);
}

async function deleteItem(key: string): Promise<void> {
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(key);
    }
    return;
  }
  await SecureStore.deleteItemAsync(key);
}

export async function saveAuthSession(session: StoredAuthSession): Promise<void> {
  await setItem(AUTH_SESSION_KEY, JSON.stringify(session));
}

export async function loadAuthSession(): Promise<StoredAuthSession | null> {
  try {
    const raw = await getItem(AUTH_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredAuthSession>;
    if (typeof parsed.token !== 'string' || !parsed.token) {
      return null;
    }
    return {
      token: parsed.token,
      refreshToken: typeof parsed.refreshToken === 'string' ? parsed.refreshToken : '',
      expiresAt: typeof parsed.expiresAt === 'number' ? parsed.expiresAt : null,
    };
  } catch {
    return null;
  }
}

export async function getStoredToken(): Promise<string | null> {
  const session = await loadAuthSession();
  return session?.token ?? null;
}

export async function clearAuthSession(): Promise<void> {
  await deleteItem(AUTH_SESSION_KEY);
}

export async function saveThemePreference(pref: 'system' | 'light' | 'dark'): Promise<void> {
  await setItem(THEME_PREF_KEY, pref);
}

export async function loadThemePreference(): Promise<'system' | 'light' | 'dark'> {
  const raw = await getItem(THEME_PREF_KEY);
  if (raw === 'light' || raw === 'dark' || raw === 'system') {
    return raw;
  }
  return 'system';
}

export async function saveNotificationsEnabled(enabled: boolean): Promise<void> {
  await setItem(NOTIFICATIONS_PREF_KEY, enabled ? 'true' : 'false');
}

export async function loadNotificationsEnabled(): Promise<boolean> {
  const raw = await getItem(NOTIFICATIONS_PREF_KEY);
  return raw === null ? true : raw === 'true';
}
