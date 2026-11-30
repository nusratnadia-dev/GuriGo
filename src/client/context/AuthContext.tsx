import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { AdminPermission, EmailVerificationPolicy, PublicUser } from '../../shared/types.ts';
import { apiRequest, setAuthToken } from '../lib/api.ts';

interface AuthContextValue {
  user: PublicUser | null;
  emailVerificationRequired: boolean;
  login: (
    email: string,
    password: string
  ) => Promise<{ user: PublicUser; emailVerificationRequired: boolean }>;
  register: (payload: {
    fullName: string;
    email: string;
    password: string;
    confirmPassword: string;
  }) => Promise<{
    user: PublicUser;
    emailVerificationRequired: boolean;
    emailDelivery?: any;
  }>;
  claimSuperAdmin: (payload: {
    fullName: string;
    email: string;
    password: string;
  }) => Promise<PublicUser>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<PublicUser | null>;
  setUser: (u: PublicUser | null) => void;
  hasAdminPermission: (perm: AdminPermission) => boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<PublicUser | null>(null);
  const [emailVerificationRequired, setEmailVerificationRequired] = useState<boolean>(false);

  useEffect(() => {
    apiRequest<EmailVerificationPolicy>('/api/auth/policy')
      .then((p) => {
        setEmailVerificationRequired(Boolean(p.emailVerificationRequired));
      })
      .catch(() => {});
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const data = await apiRequest<{
      token: string;
      user: PublicUser;
      emailVerificationRequired?: boolean;
    }>('/api/auth/login', {
      method: 'POST',
      body: { email, password },
    });
    setAuthToken(data.token);
    setUser(data.user);
    const reqVerif = Boolean(data.emailVerificationRequired);
    setEmailVerificationRequired(reqVerif);
    return { user: data.user, emailVerificationRequired: reqVerif };
  }, []);

  const register = useCallback(
    async (payload: {
      fullName: string;
      email: string;
      password: string;
      confirmPassword: string;
    }) => {
      const data = await apiRequest<{
        token: string;
        user: PublicUser;
        emailVerificationRequired: boolean;
        emailDelivery?: any;
      }>('/api/auth/register', {
        method: 'POST',
        body: payload,
      });
      setAuthToken(data.token);
      setUser(data.user);
      const reqVerif = Boolean(data.emailVerificationRequired);
      setEmailVerificationRequired(reqVerif);
      return {
        user: data.user,
        emailVerificationRequired: reqVerif,
        emailDelivery: data.emailDelivery,
      };
    },
    []
  );

  const claimSuperAdmin = useCallback(
    async (payload: { fullName: string; email: string; password: string }) => {
      const data = await apiRequest<{ token: string; user: PublicUser }>(
        '/api/auth/claim-super-admin',
        {
          method: 'POST',
          body: payload,
        }
      );
      setAuthToken(data.token);
      setUser(data.user);
      return data.user;
    },
    []
  );

  const logout = useCallback(async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // clear local session regardless
    }
    setAuthToken(null);
    setUser(null);
  }, []);

  const refreshUser = useCallback(async () => {
    try {
      const data = await apiRequest<{ user: PublicUser; emailVerificationRequired?: boolean }>(
        '/api/auth/me'
      );
      setUser(data.user);
      if (typeof data.emailVerificationRequired === 'boolean') {
        setEmailVerificationRequired(data.emailVerificationRequired);
      }
      return data.user;
    } catch {
      return null;
    }
  }, []);

  const hasAdminPermission = useCallback(
    (perm: AdminPermission) => {
      if (!user) return false;
      if (user.role === 'SUPER_ADMIN') return true;
      if (user.role !== 'ADMIN') return false;
      return user.permissions.includes(perm);
    },
    [user]
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        emailVerificationRequired,
        login,
        register,
        claimSuperAdmin,
        logout,
        refreshUser,
        setUser,
        hasAdminPermission,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
