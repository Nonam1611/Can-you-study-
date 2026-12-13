import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiRequest, setInMemoryToken } from '../lib/api.ts';
import {
  signInWithGooglePopup,
  signOutFirebase,
  syncFirebaseUserSnapshot,
  testFirestoreConnection,
} from '../lib/firebase.ts';
import type { UserDTO, UserProfileDTO } from '../shared/types.ts';
import { useTheme } from './ThemeContext.tsx';

interface AuthSessionPayload {
  user: UserDTO;
  profile: UserProfileDTO;
  token?: string;
  canClaimAdmin?: boolean;
}

interface AuthContextValue {
  loading: boolean;
  user: UserDTO | null;
  profile: UserProfileDTO | null;
  canClaimAdmin: boolean;
  refreshAuth: () => Promise<void>;
  loginWithEmail: (email: string, password: string) => Promise<void>;
  registerWithEmail: (input: {
    email: string;
    password: string;
    displayName: string;
    gradeLevel: string;
  }) => Promise<void>;
  loginWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  claimInitialAdmin: (passcode?: string) => Promise<void>;
  setProfile: (profile: UserProfileDTO) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<UserDTO | null>(null);
  const [profile, setProfile] = useState<UserProfileDTO | null>(null);
  const [canClaimAdmin, setCanClaimAdmin] = useState(false);
  const { setPreference } = useTheme();

  const applySession = useCallback(
    (payload: AuthSessionPayload) => {
      if (payload.token) {
        setInMemoryToken(payload.token);
      }
      setUser(payload.user);
      setProfile(payload.profile);
      setCanClaimAdmin(Boolean(payload.canClaimAdmin));
      if (payload.profile.preferredTheme) {
        setPreference(payload.profile.preferredTheme);
      }
    },
    [setPreference],
  );

  const refreshAuth = useCallback(async () => {
    try {
      const data = await apiRequest<AuthSessionPayload>('/api/auth/me');
      applySession(data);
    } catch {
      setUser(null);
      setProfile(null);
      setCanClaimAdmin(false);
      setInMemoryToken(null);
    } finally {
      setLoading(false);
    }
  }, [applySession]);

  useEffect(() => {
    void testFirestoreConnection();
    void refreshAuth();
  }, [refreshAuth]);

  const loginWithEmail = async (email: string, password: string) => {
    const data = await apiRequest<AuthSessionPayload>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    applySession(data);
  };

  const registerWithEmail = async (input: {
    email: string;
    password: string;
    displayName: string;
    gradeLevel: string;
  }) => {
    const data = await apiRequest<AuthSessionPayload>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    applySession(data);
  };

  const loginWithGoogle = async () => {
    const idToken = await signInWithGooglePopup();
    const data = await apiRequest<AuthSessionPayload>('/api/auth/google', {
      method: 'POST',
      body: JSON.stringify({ idToken }),
    });
    applySession(data);
    void syncFirebaseUserSnapshot({
      displayName: data.profile.displayName,
      email: data.user.email,
      role: data.user.role,
      gradeLevel: data.profile.gradeLevel,
      preferredTheme: data.profile.preferredTheme,
      bio: data.profile.bio,
      learningGoal: data.profile.learningGoal,
    }).catch(() => {});
  };

  const logout = async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } finally {
      setInMemoryToken(null);
      setUser(null);
      setProfile(null);
      setCanClaimAdmin(false);
      await signOutFirebase().catch(() => {});
    }
  };

  const claimInitialAdmin = async (passcode?: string) => {
    const result = await apiRequest<{ user: UserDTO }>('/api/auth/claim-admin', {
      method: 'POST',
      body: JSON.stringify({ passcode }),
    });
    setUser(result.user);
    setCanClaimAdmin(false);
  };

  return (
    <AuthContext.Provider
      value={{
        loading,
        user,
        profile,
        canClaimAdmin,
        refreshAuth,
        loginWithEmail,
        registerWithEmail,
        loginWithGoogle,
        logout,
        claimInitialAdmin,
        setProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
