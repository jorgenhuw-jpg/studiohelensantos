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
import { Platform } from 'react-native';

import { getSupabase } from '@/lib/supabase';
import { clearFreshLogin, consumeFreshLogin } from '@/lib/session-fresh';
import {
  authenticateWithBiometrics,
  isBiometricEnabled,
  isBiometricSupported,
  setBiometricEnabled as persistBiometricPreference,
} from '@/services/biometrics';
import { ensureProfile } from '@/services/users';
import type { User, UserRole } from '@/types/database';
import { getErrorMessage } from '@/utils/errors';
import { isAdminRole, isProfileComplete } from '@/utils/profile';

export { isProfileComplete };

export interface AuthContextValue {
  session: Session | null;
  profile: User | null;
  role: UserRole | null;
  isBootstrapping: boolean;
  isProfileLoading: boolean;
  profileError: string | null;
  isProfileComplete: boolean;
  /** `null` enquanto o aparelho é verificado; `false` na web. */
  biometricAvailable: boolean | null;
  /** Preferência salva para o usuário atual neste aparelho. */
  biometricEnabled: boolean;
  /** Sessão salva aguardando a biometria. */
  biometricLocked: boolean;
  /** Ainda verificando a proteção biométrica (evita flash do painel). */
  isSecurityCheckPending: boolean;
  refreshProfile: () => void;
  signOut: () => Promise<void>;
  unlockWithBiometrics: () => Promise<boolean>;
  enableBiometricUnlock: (userId?: string) => Promise<void>;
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
  const [biometricEnabled, setBiometricEnabledState] = useState(false);
  const [biometricLocked, setBiometricLocked] = useState(false);
  const [securityCheckDone, setSecurityCheckDone] = useState(
    Platform.OS === 'web',
  );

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

  /* -------------------------- biometria ----------------------------- */
  // Só aparelhos móveis com sensor e biometria cadastrada podem usar o recurso.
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

  // Uma vez por abertura do app: se a administração ativou o desbloqueio,
  // cobre o painel até a biometria passar. Um login feito agora não bloqueia.
  useEffect(() => {
    if (Platform.OS === 'web') return;
    if (biometricAvailable === null) return;
    if (!profile) return;
    if (securityCheckDone) return;

    let active = true;

    (async () => {
      const allowed = isAdminRole(profile.role);
      let enabled = false;

      if (allowed && biometricAvailable) {
        enabled = await isBiometricEnabled(profile.id).catch(() => false);
      }

      if (!active) return;

      const justSignedIn = consumeFreshLogin();

      setBiometricEnabledState(enabled);
      setBiometricLocked(enabled && !justSignedIn);
      setSecurityCheckDone(true);
    })();

    return () => {
      active = false;
    };
  }, [biometricAvailable, profile, securityCheckDone]);

  const refreshProfile = useCallback(() => {
    setRefreshTick((tick) => tick + 1);
  }, []);

  const signOut = useCallback(async () => {
    // Encerra apenas a sessão deste aparelho. O padrão do Supabase revoga todas
    // as sessões do usuário, o que fazia o logout em um aparelho derrubar os
    // outros (foi a causa dos 401 com token ainda válido).
    await getSupabase().auth.signOut({ scope: 'local' });
    clearFreshLogin();
    setSession(null);
    setProfile(null);
    setBiometricLocked(false);
    setBiometricEnabledState(false);
    setSecurityCheckDone(Platform.OS === 'web');
  }, []);

  const unlockWithBiometrics = useCallback(async () => {
    const success = await authenticateWithBiometrics();
    if (success) setBiometricLocked(false);
    return success;
  }, []);

  const enableBiometricUnlock = useCallback(
    async (userId?: string) => {
      const id = userId ?? profile?.id ?? session?.user?.id;

      if (!id) {
        throw new Error('Sessão não encontrada. Entre novamente.');
      }
      if (Platform.OS === 'web') {
        throw new Error(
          'A biometria local é exclusiva do aplicativo instalado. No navegador, use as chaves de acesso.',
        );
      }
      if (!biometricAvailable) {
        throw new Error(
          'Este aparelho não tem biometria cadastrada. Cadastre uma digital ou rosto nas configurações do celular.',
        );
      }

      const confirmed = await authenticateWithBiometrics(
        'Confirme a biometria para ativar o desbloqueio',
      );

      if (!confirmed) {
        throw new Error('Não foi possível confirmar a biometria.');
      }

      await persistBiometricPreference(id, true);
      setBiometricEnabledState(true);
      setBiometricLocked(false);
      setSecurityCheckDone(true);
    },
    [biometricAvailable, profile?.id, session?.user?.id],
  );

  const disableBiometricUnlock = useCallback(async () => {
    const id = profile?.id ?? session?.user?.id;
    if (!id) return;

    await persistBiometricPreference(id, false);
    setBiometricEnabledState(false);
    setBiometricLocked(false);
  }, [profile?.id, session?.user?.id]);

  const isSecurityCheckPending =
    Platform.OS !== 'web' &&
    Boolean(profile) &&
    isAdminRole(profile?.role) &&
    !securityCheckDone;

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      profile,
      role: profile?.role ?? null,
      isBootstrapping,
      isProfileLoading,
      profileError,
      isProfileComplete: isProfileComplete(profile),
      biometricAvailable,
      biometricEnabled,
      biometricLocked,
      isSecurityCheckPending,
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
      profileError,
      biometricAvailable,
      biometricEnabled,
      biometricLocked,
      isSecurityCheckPending,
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
