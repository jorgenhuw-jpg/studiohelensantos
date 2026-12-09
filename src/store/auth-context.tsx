import type { Session } from '@supabase/supabase-js';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

import { getSupabase } from '@/lib/supabase';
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
  profileError: string | null;
  isProfileComplete: boolean;
  refreshProfile: () => void;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<User | null>(null);
  const [isBootstrapping, setIsBootstrapping] = useState(true);
  const [isProfileLoading, setIsProfileLoading] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);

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
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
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

  const refreshProfile = useCallback(() => {
    setRefreshTick((tick) => tick + 1);
  }, []);

  const signOut = useCallback(async () => {
    // Encerra apenas a sessão deste aparelho. O padrão do Supabase revoga todas
    // as sessões do usuário, o que fazia o logout em um aparelho derrubar os
    // outros (foi a causa dos 401 com token ainda válido).
    await getSupabase().auth.signOut({ scope: 'local' });
    setSession(null);
    setProfile(null);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      profile,
      role: profile?.role ?? null,
      isBootstrapping,
      isProfileLoading,
      profileError,
      isProfileComplete: isProfileComplete(profile),
      refreshProfile,
      signOut,
    }),
    [
      session,
      profile,
      isBootstrapping,
      isProfileLoading,
      profileError,
      refreshProfile,
      signOut,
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
