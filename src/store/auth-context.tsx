import type { Session } from '@supabase/supabase-js';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { Platform } from 'react-native';

import { getSupabase } from '@/lib/supabase';
import {
  authenticateWithBiometrics,
  isBiometricEnabled,
  isBiometricSupported,
  setBiometricEnabled as persistBiometricPreference,
} from '@/services/biometrics';
import { ensureProfile } from '@/services/users';
import type { User, UserRole } from '@/types/database';
import { getErrorMessage } from '@/utils/errors';
import { isProfileComplete } from '@/utils/profile';

export { isProfileComplete };

export interface AuthContextValue {
  session: Session | null;
  profile: User | null;
  role: UserRole | null;
  isBootstrapping: boolean;
  isProfileLoading: boolean;
  isSecurityCheckPending: boolean;
  profileError: string | null;
  isProfileComplete: boolean;
  biometricAvailable: boolean | null;
  biometricLocked: boolean;
  refreshProfile: () => void;
  signOut: () => Promise<void>;
  unlockWithBiometrics: () => Promise<boolean>;
  enableBiometricUnlock: () => Promise<void>;
  disableBiometricUnlock: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<User | null>(null);
  const [isBootstrapping, setIsBootstrapping] = useState(true);
  const [isProfileLoading, setIsProfileLoading] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);

  const [biometricAvailable, setBiometricAvailable] = useState<boolean | null>(
    Platform.OS === 'web' ? false : null,
  );
  const [biometricLocked, setBiometricLocked] = useState(false);
  const [securityCheckDone, setSecurityCheckDone] = useState(
    Platform.OS === 'web',
  );

  const justSignedIn = useRef(false);
  const autoLockChecked = useRef(false);

  /* ----------------------------- sessão ----------------------------- */
  useEffect(() => {
    const supabase = getSupabase();
    let active = true;

    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!active) return;
        setSession(data.session);
        setIsBootstrapping(false);
      })
      .catch(() => {
        if (active) setIsBootstrapping(false);
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (event === 'SIGNED_IN') {
        justSignedIn.current = true;
      }
      setSession(nextSession);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  /* ----------------------------- perfil ----------------------------- */
  useEffect(() => {
    let active = true;

    if (!session?.user) {
      setProfile(null);
      setProfileError(null);
      setIsProfileLoading(false);
      return;
    }

    setIsProfileLoading(true);
    setProfileError(null);

    const metadata = session.user.user_metadata ?? {};

    ensureProfile({
      id: session.user.id,
      email: session.user.email ?? null,
      name:
        (typeof metadata.full_name === 'string' ? metadata.full_name : null) ??
        (typeof metadata.name === 'string' ? metadata.name : null),
    })
      .then((loaded) => {
        if (active) setProfile(loaded);
      })
      .catch((error) => {
        if (active) setProfileError(getErrorMessage(error));
      })
      .finally(() => {
        if (active) setIsProfileLoading(false);
      });

    return () => {
      active = false;
    };
  }, [session?.user?.id, refreshTick]);

  /* -------------------------- biometria ----------------------------- */
  useEffect(() => {
    if (Platform.OS === 'web') return;

    let active = true;

    isBiometricSupported()
      .then((supported) => {
        if (active) setBiometricAvailable(supported);
      })
      .catch(() => {
        if (active) setBiometricAvailable(false);
      });

    return () => {
      active = false;
    };
  }, []);

  // Em aparelhos móveis, exige a biometria uma vez por abertura do app
  // (somente para a admin que ativou o recurso).
  useEffect(() => {
    if (biometricAvailable === null) return;
    if (!profile) return;
    if (autoLockChecked.current) return;

    let active = true;

    (async () => {
      let shouldLock = false;

      if (
        biometricAvailable &&
        profile.role === 'admin' &&
        !justSignedIn.current
      ) {
        shouldLock = await isBiometricEnabled().catch(() => false);
      }

      if (!active) return;

      autoLockChecked.current = true;
      if (shouldLock) setBiometricLocked(true);
      setSecurityCheckDone(true);
    })();

    return () => {
      active = false;
    };
  }, [biometricAvailable, profile]);

  const refreshProfile = useCallback(() => {
    setRefreshTick((tick) => tick + 1);
  }, []);

  const signOut = useCallback(async () => {
    await getSupabase().auth.signOut();
    setSession(null);
    setProfile(null);
    setBiometricLocked(false);
  }, []);

  const unlockWithBiometrics = useCallback(async () => {
    const success = await authenticateWithBiometrics();
    if (success) setBiometricLocked(false);
    return success;
  }, []);

  const enableBiometricUnlock = useCallback(async () => {
    await persistBiometricPreference(true);
    autoLockChecked.current = true;
    setSecurityCheckDone(true);
    setBiometricAvailable(true);
    setBiometricLocked(false);
  }, []);

  const disableBiometricUnlock = useCallback(async () => {
    await persistBiometricPreference(false);
    setBiometricLocked(false);
  }, []);

  const isSecurityCheckPending =
    Platform.OS !== 'web' && Boolean(profile) && !securityCheckDone;

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      profile,
      role: profile?.role ?? null,
      isBootstrapping,
      isProfileLoading,
      isSecurityCheckPending,
      profileError,
      isProfileComplete: isProfileComplete(profile),
      biometricAvailable,
      biometricLocked,
      refreshProfile,
      signOut,
      unlockWithBiometrics,
      enableBiometricUnlock,
      disableBiometricUnlock,
    }),
    [
      session,
      profile,
      isBootstrapping,
      isProfileLoading,
      isSecurityCheckPending,
      profileError,
      biometricAvailable,
      biometricLocked,
      refreshProfile,
      signOut,
      unlockWithBiometrics,
      enableBiometricUnlock,
      disableBiometricUnlock,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error('useAuth deve ser usado dentro de <AuthProvider>.');
  }

  return context;
}
