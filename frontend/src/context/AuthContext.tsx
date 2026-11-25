import {
  createContext,
  useCallback,
  useContext,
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

interface AuthContextValue {
  user: UserDto | null;
  cookiePolicy: CookiePolicyDto | null;
  vulnerableActive: boolean;
  loading: boolean;
  login: (username: string, password: string) => Promise<LoginResponse>;
  register: (username: string, password: string) => Promise<RegisterResponse>;
  logout: () => Promise<void>;
  refreshSession: () => Promise<void>;
  refreshCookiePolicy: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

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

  const detectLabPosture = useCallback(async (currentUser: UserDto | null) => {
    if (!currentUser) {
      setVulnerableActive(true);
      return;
    }
    if (currentUser.role === 'ADMIN') {
      try {
        const settings = await apiRequest<AdminSettingsDto>('/api/admin/settings');
        setVulnerableActive(Boolean(settings.vulnerableEnabled));
        return;
      } catch {
        // fall through to mechanisms check
      }
    }
    try {
      const mechanisms = await apiRequest<MechanismSpec[]>('/api/lab/protected/mechanisms');
      const hasLab = Array.isArray(mechanisms) && mechanisms.length > 0;
      setVulnerableActive(hasLab);
    } catch {
      setVulnerableActive(false);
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
      await detectLabPosture(resolvedUser);
    } finally {
      setLoading(false);
    }
  }, [detectLabPosture]);

  useEffect(() => {
    void refreshSession();
  }, [refreshSession]);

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
      await detectLabPosture(res.user);
      return res;
    },
    [detectLabPosture],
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

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
