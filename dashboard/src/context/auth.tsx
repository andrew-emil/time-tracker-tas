import type { Session } from '@supabase/supabase-js';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import { api } from '@/lib/api';
import { supabase } from '@/lib/supabase';
import type { UserProfile } from '@/types/api';

export interface AuthContextValue {
  user: UserProfile | null;
  session: Session | null;
  isLoading: boolean;
  signIn: (email: string, password: string) => Promise<UserProfile>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

function isAdminOrManager(role: string | undefined): boolean {
  return role === 'admin' || role === 'manager';
}

async function resolveAdminProfile(session: Session): Promise<UserProfile> {
  try {
    const profile = await api.getMe(session.access_token);
    if (!isAdminOrManager(profile.role)) {
      await supabase.auth.signOut();
      throw new Error('Access denied: Admin or manager account required.');
    }
    return profile;
  } catch (err) {
    // If backend is unreachable during dev, fall back to Supabase profile check
    if (err instanceof TypeError) {
      const { data: profileRow, error } = await supabase
        .from('profiles')
        .select('id, email, name, role, weekly_target_hours, avatar_url')
        .eq('id', session.user.id)
        .maybeSingle();

      const appRole = session.user.app_metadata?.role as string | undefined;
      const resolvedRole = (appRole || profileRow?.role || 'employee') as UserProfile['role'];
      if (error || !isAdminOrManager(resolvedRole)) {
        await supabase.auth.signOut();
        throw new Error('Access denied: Admin or manager account required.');
      }

      return {
        id: session.user.id,
        email: profileRow?.email ?? session.user.email ?? '',
        name:
          profileRow?.name ??
          (session.user.user_metadata?.name as string | undefined) ??
          'Admin',
        role: resolvedRole,
        weeklyTargetHours: Number(profileRow?.weekly_target_hours ?? 40),
        avatarUrl: profileRow?.avatar_url ?? null,
      };
    }
    throw err;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  useEffect(() => {
    let active = true;

    async function hydrate() {
      try {
        const { data } = await supabase.auth.getSession();
        if (!active) return;

        if (!data.session) {
          setSession(null);
          setUser(null);
          return;
        }

        const profile = await resolveAdminProfile(data.session);
        if (!active) return;
        setSession(data.session);
        setUser(profile);
      } catch {
        if (!active) return;
        setSession(null);
        setUser(null);
      } finally {
        if (active) setIsLoading(false);
      }
    }

    void hydrate();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!active) return;
      if (!nextSession) {
        setSession(null);
        setUser(null);
        setIsLoading(false);
        return;
      }
      setSession(nextSession);
      void resolveAdminProfile(nextSession)
        .then((profile) => {
          if (active) setUser(profile);
        })
        .catch(() => {
          if (active) {
            setSession(null);
            setUser(null);
          }
        })
        .finally(() => {
          if (active) setIsLoading(false);
        });
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  const signIn = useCallback(async (email: string, password: string): Promise<UserProfile> => {
    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });

    if (error || !data.session) {
      throw new Error(error?.message || 'Invalid email or password');
    }

    const profile = await resolveAdminProfile(data.session);
    setSession(data.session);
    setUser(profile);
    return profile;
  }, []);

  const signOut = useCallback(async (): Promise<void> => {
    await supabase.auth.signOut();
    setSession(null);
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider value={{ user, session, isLoading, signIn, signOut }}>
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
