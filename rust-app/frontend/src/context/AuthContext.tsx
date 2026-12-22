import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { api, clearSession, getStoredToken, getStoredUser, saveSession } from '../api/client';
import type { AuthUser } from '../types';

interface AuthContextValue {
  user: AuthUser | null;
  token: string | null;
  signon: (userId: string, password: string) => Promise<AuthUser>;
  signoff: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(() => getStoredUser());
  const [token, setToken] = useState<string | null>(() => getStoredToken());

  // Sign-off in another tab clears the shared localStorage session: drop it here too.
  useEffect(() => {
    const onStorage = () => {
      if (!getStoredToken()) {
        setToken(null);
        setUser(null);
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const signon = useCallback(async (userId: string, password: string) => {
    const res = await api.signon(userId, password);
    const authUser: AuthUser = {
      userId: res.userId,
      userType: res.userType,
      firstName: res.firstName,
      lastName: res.lastName,
    };
    saveSession(res.token, authUser);
    setToken(res.token);
    setUser(authUser);
    return authUser;
  }, []);

  const signoff = useCallback(async () => {
    try {
      await api.signoff();
    } catch {
      // Ignore network errors on signoff; clear local session regardless.
    }
    clearSession();
    setToken(null);
    setUser(null);
  }, []);

  return <AuthContext.Provider value={{ user, token, signon, signoff }}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
