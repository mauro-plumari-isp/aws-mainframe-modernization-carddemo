import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { SESSION_REVOKED_EVENT, USER_KEY, api, getStoredToken, setStoredToken } from '../api/client';
import { SignonResponse, UserType } from '../types/api';


export interface SessionUser {
  userId: string;
  userType: UserType;
  firstName: string;
  lastName: string;
}

interface AuthContextValue {
  user: SessionUser | null;
  isAuthenticated: boolean;
  isAdmin: boolean;
  signIn: (userId: string, password: string) => Promise<SignonResponse>;
  signOut: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function readStoredUser(): SessionUser | null {
  if (!getStoredToken()) return null;
  try {
    const raw = sessionStorage.getItem(USER_KEY);
    return raw ? (JSON.parse(raw) as SessionUser) : null;
  } catch {
    return null;
  }
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<SessionUser | null>(() => readStoredUser());

  useEffect(() => {
    const onRevoked = () => setUser(null);
    window.addEventListener(SESSION_REVOKED_EVENT, onRevoked);
    return () => window.removeEventListener(SESSION_REVOKED_EVENT, onRevoked);
  }, []);

  const signIn = useCallback(async (userId: string, password: string) => {
    const resp = await api.signon({
      userId: userId.trim().toUpperCase(),
      password: password.trim().toUpperCase(),
    });
    setStoredToken(resp.token);
    const sessionUser: SessionUser = {
      userId: resp.userId,
      userType: resp.userType,
      firstName: resp.firstName,
      lastName: resp.lastName,
    };
    sessionStorage.setItem(USER_KEY, JSON.stringify(sessionUser));
    setUser(sessionUser);
    return resp;
  }, []);

  const signOut = useCallback(() => {
    setStoredToken(null);
    sessionStorage.removeItem(USER_KEY);
    setUser(null);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isAuthenticated: Boolean(user && getStoredToken()),
      isAdmin: user?.userType === 'A',
      signIn,
      signOut,
    }),
    [user, signIn, signOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
