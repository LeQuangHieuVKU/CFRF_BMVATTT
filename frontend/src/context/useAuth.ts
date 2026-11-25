import { createContext, useContext } from 'react';
import type {
  CookiePolicyDto,
  LoginResponse,
  RegisterResponse,
  UserDto,
} from '../types/api';

export interface AuthContextValue {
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

export const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
