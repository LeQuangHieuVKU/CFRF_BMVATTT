import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { apiRequest, clearCsrfCache, fetchCsrfToken } from '../api/client';
import type {
  AdminSettingsDto,
  CookiePolicyDto,
  LoginResponse,
  MechanismSpec,
  RegisterResponse,
  UserDto,
} from '../types/api';
import { AuthContext, type AuthContextValue } from './useAuth';

async function resolveLabPosture(currentUser: UserDto | null): Promise<boolean> {
  if (!currentUser) {
    return true;
  }
  if (currentUser.role === 'ADMIN') {
    try {
      const settings = await apiRequest<AdminSettingsDto>('/api/admin/settings');
      return Boolean(settings.vulnerableEnabled);
    } catch {
      // fall through to mechanisms check
    }
  }
  try {
    const mechanisms = await apiRequest<MechanismSpec[]>('/api/lab/protected/mechanisms');
    return Array.isArray(mechanisms) && mechanisms.length > 0;
  } catch {
    return false;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserDto | null>(null);
  const [cookiePolicy, setCookiePolicy] = useState<CookiePolicyDto | null>(null);
  const [vulnerableActive, setVulnerableActive] = useState<boolean>(true);
  const [loading, setLoading] = useState<boolean>(true);

  const refreshCookiePolicy = useCallback(async () => {
    try {
      const info = await apiRequest<CookiePolicyDto>('/api/auth/cookie-info');
      setCookiePolicy(info);
    } catch {
      // Backend unreachable or offline
    }
  }, []);

  const refreshSession = useCallback(async () => {
    setLoading(true);
    try {
      const [meRes, cookieRes] = await Promise.allSettled([
        apiRequest<UserDto>('/api/auth/me'),
        apiRequest<CookiePolicyDto>('/api/auth/cookie-info'),
      ]);

      const resolvedUser = meRes.status === 'fulfilled' ? meRes.value : null;
      setUser(resolvedUser);
      if (cookieRes.status === 'fulfilled') {
        setCookiePolicy(cookieRes.value);
      }
      const hasVuln = await resolveLabPosture(resolvedUser);
      setVulnerableActive(hasVuln);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [meRes, cookieRes] = await Promise.allSettled([
          apiRequest<UserDto>('/api/auth/me'),
          apiRequest<CookiePolicyDto>('/api/auth/cookie-info'),
        ]);
        if (cancelled) return;
        const resolvedUser = meRes.status === 'fulfilled' ? meRes.value : null;
        setUser(resolvedUser);
        if (cookieRes.status === 'fulfilled') {
          setCookiePolicy(cookieRes.value);
        }
        const hasVuln = await resolveLabPosture(resolvedUser);
        if (!cancelled) {
          setVulnerableActive(hasVuln);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const login = useCallback(
    async (username: string, password: string): Promise<LoginResponse> => {
      clearCsrfCache();
      const res = await apiRequest<LoginResponse>('/api/auth/login', {
        method: 'POST',
        body: { username, password },
        skipCsrf: true,
      });
      setUser(res.user);
      setCookiePolicy(res.cookiePolicy);
      await fetchCsrfToken(true).catch(() => undefined);
      setVulnerableActive(await resolveLabPosture(res.user));
      return res;
    },
    [],
  );

  const register = useCallback(
    async (username: string, password: string): Promise<RegisterResponse> => {
      return apiRequest<RegisterResponse>('/api/auth/register', {
        method: 'POST',
        body: { username, password },
        skipCsrf: true,
      });
    },
    [],
  );

  const logout = useCallback(async () => {
    try {
      await apiRequest<{ loggedOut: boolean }>('/api/auth/logout', {
        method: 'POST',
      });
    } finally {
      clearCsrfCache();
      setUser(null);
      await refreshCookiePolicy();
    }
  }, [refreshCookiePolicy]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      cookiePolicy,
      vulnerableActive,
      loading,
      login,
      register,
      logout,
      refreshSession,
      refreshCookiePolicy,
    }),
    [
      user,
      cookiePolicy,
      vulnerableActive,
      loading,
      login,
      register,
      logout,
      refreshSession,
      refreshCookiePolicy,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
