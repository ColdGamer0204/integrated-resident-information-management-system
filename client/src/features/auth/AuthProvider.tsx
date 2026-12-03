import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { api, ApiError, configureApi, send } from '../../lib/api';
import { openedFromPasswordLink, supabase } from '../../lib/supabase';
import type { Permission, Role } from '../../lib/types';

export interface CurrentUser {
  id: string;
  email?: string;
  role: Role | null;
  permissions: Permission[];
}

export interface DemoAccount {
  role: Role;
  email: string;
  label: string;
}

/** 'demo' = development-only sign-in used while Supabase is not configured (server decides). */
type AuthMode = 'supabase' | 'demo' | 'disabled';

interface AuthState {
  mode: AuthMode | null;
  demoAccounts: DemoAccount[];
  token: string | null;
  user: CurrentUser | null;
  loading: boolean;
  error: string | null;
  can: (permission: Permission) => boolean;
  signIn: (email: string, password: string) => Promise<string | null>;
  demoSignIn: (role: Role) => Promise<string | null>;
  signOut: () => Promise<void>;
  /** Signed in from an invite or reset link and has not chosen a password yet. */
  needsPassword: boolean;
  setPassword: (password: string) => Promise<string | null>;
}

const DEMO_TOKEN_KEY = 'irims.demoToken';
const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [mode, setMode] = useState<AuthMode | null>(null);
  const [demoAccounts, setDemoAccounts] = useState<DemoAccount[]>([]);
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<CurrentUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [needsPassword, setNeedsPassword] = useState(openedFromPasswordLink);

  const clearSession = useCallback(() => {
    localStorage.removeItem(DEMO_TOKEN_KEY);
    setToken(null);
  }, []);

  // 1. Ask the server which sign-in mode it uses.
  useEffect(() => {
    api<{ mode: AuthMode; demoAccounts: DemoAccount[] }>('/auth/config')
      .then((cfg) => {
        setMode(cfg.mode);
        setDemoAccounts(cfg.demoAccounts);
        // Stay in "loading" while a saved demo session is re-checked, so a refresh keeps the current page.
        const stored = cfg.mode === 'demo' ? localStorage.getItem(DEMO_TOKEN_KEY) : null;
        if (stored) setToken(stored);
        else if (cfg.mode !== 'supabase' || !supabase) setLoading(false);
      })
      .catch((e: ApiError) => {
        setError(e.message);
        setLoading(false);
      });
  }, []);

  // 2. Supabase mode: follow the Supabase session.
  useEffect(() => {
    if (mode !== 'supabase' || !supabase) return;
    supabase.auth.getSession().then(({ data }) => {
      setToken(data.session?.access_token ?? null);
      if (!data.session) setLoading(false);
    });
    const { data } = supabase.auth.onAuthStateChange((event, s) => {
      setToken(s?.access_token ?? null);
      if (event === 'PASSWORD_RECOVERY') setNeedsPassword(true);
    });
    return () => data.subscription.unsubscribe();
  }, [mode]);

  // 3. The server decides the role and permissions; the UI only mirrors them.
  useEffect(() => {
    configureApi(token, () => {
      clearSession();
      void supabase?.auth.signOut();
    });
    if (!token) {
      setUser(null);
      return;
    }
    setLoading(true);
    api<CurrentUser>('/auth/me')
      .then((me) => {
        setUser(me);
        setError(null);
      })
      .catch((e: ApiError) => {
        if (e.status === 401) clearSession();
        else setError(e.message);
      })
      .finally(() => setLoading(false));
  }, [token, clearSession]);

  const value: AuthState = {
    mode,
    demoAccounts,
    token,
    user,
    loading,
    error,
    can: (permission) => !!user?.permissions.includes(permission),
    signIn: async (email, password) => {
      if (!supabase) return 'Sign-in is not configured yet.';
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      return error ? 'Incorrect email or password.' : null;
    },
    demoSignIn: async (role) => {
      try {
        const { token } = await send<{ token: string }>('POST', '/auth/demo-login', { role });
        localStorage.setItem(DEMO_TOKEN_KEY, token);
        setToken(token);
        return null;
      } catch (e) {
        return (e as ApiError).message;
      }
    },
    signOut: async () => {
      if (mode === 'demo') await send('POST', '/auth/logout').catch(() => {});
      else await supabase?.auth.signOut();
      clearSession();
    },
    needsPassword,
    setPassword: async (password) => {
      if (!supabase) return 'Sign-in is not configured yet.';
      const { error } = await supabase.auth.updateUser({ password });
      if (error) return error.message;
      setNeedsPassword(false);
      return null;
    },
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
