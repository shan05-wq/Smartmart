import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { auth } from '../firebase/client';
import { fetchUserMemberships, upsertUserProfile } from '../services/firestoreService';
import type { AdminModuleKey, Membership } from '../types/domain';
import { ROLE_DEFAULT_MODULES } from '../config/industryModules';

interface AuthContextValue {
  user: User | null;
  authReady: boolean;
  isSuperAdmin: boolean;
  memberships: Membership[];
  loadingMemberships: boolean;
  authError: string | null;
  signInWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  refreshMemberships: () => Promise<void>;
  getMembershipForBusiness: (businessId: string) => Membership | null;
  canAccessModule: (businessId: string, moduleKey: AdminModuleKey) => boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function mapAuthError(err: unknown): string {
  const code = typeof err === 'object' && err && 'code' in err ? String((err as { code?: unknown }).code) : '';
  if (code === 'auth/popup-blocked') {
    return 'Google sign-in popup was blocked by your browser. Please allow popups and try again.';
  }
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return 'Google sign-in was cancelled before completion.';
  }
  if (code === 'auth/unauthorized-domain') {
    return 'This preview domain is not authorized in Firebase Authentication settings.';
  }
  if (code === 'auth/network-request-failed') {
    return 'Network error while contacting Firebase Authentication. Check your connection.';
  }
  return err instanceof Error ? err.message : 'Unable to sign in with Google.';
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [memberships, setMemberships] = useState<Membership[]>([]);
  const [loadingMemberships, setLoadingMemberships] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const isSuperAdmin = Boolean(
    user?.emailVerified && user?.email?.toLowerCase() === 'haidernaqviai05@gmail.com',
  );

  const loadMemberships = useCallback(async (currentUser: User | null) => {
    if (!currentUser || !currentUser.emailVerified) {
      setMemberships([]);
      return;
    }
    setLoadingMemberships(true);
    try {
      await upsertUserProfile({
        uid: currentUser.uid,
        email: currentUser.email || '',
        displayName: currentUser.displayName || currentUser.email || 'User',
      });
      const list = await fetchUserMemberships(currentUser.uid);
      setMemberships(list.filter((m) => m.isActive));
    } catch (err) {
      const msg = mapAuthError(err);
      setAuthError(msg);
      setMemberships([]);
    } finally {
      setLoadingMemberships(false);
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setAuthReady(true);
      if (u) setAuthError(null);
      void loadMemberships(u);
    });
    return unsub;
  }, [loadMemberships]);

  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);
    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      await signInWithPopup(auth, provider);
    } catch (err) {
      const msg = mapAuthError(err);
      setAuthError(msg);
      throw new Error(msg);
    }
  }, []);

  const logout = useCallback(async () => {
    setAuthError(null);
    await signOut(auth);
    setMemberships([]);
  }, []);

  const refreshMemberships = useCallback(async () => {
    await loadMemberships(user);
  }, [loadMemberships, user]);

  const getMembershipForBusiness = useCallback(
    (businessId: string): Membership | null => {
      return memberships.find((m) => m.businessId === businessId && m.isActive) ?? null;
    },
    [memberships],
  );

  const canAccessModule = useCallback(
    (businessId: string, moduleKey: AdminModuleKey): boolean => {
      if (isSuperAdmin) return true;
      const mem = getMembershipForBusiness(businessId);
      if (!mem) return false;
      if (mem.role === 'owner') return true;
      const allowed = mem.allowedModules?.length ? mem.allowedModules : ROLE_DEFAULT_MODULES[mem.role];
      return allowed.includes(moduleKey);
    },
    [getMembershipForBusiness, isSuperAdmin],
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        authReady,
        isSuperAdmin,
        memberships,
        loadingMemberships,
        authError,
        signInWithGoogle,
        logout,
        refreshMemberships,
        getMembershipForBusiness,
        canAccessModule,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
