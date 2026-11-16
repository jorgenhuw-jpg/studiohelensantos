import { Redirect } from 'expo-router';
import type { ReactNode } from 'react';

import { ProfileErrorScreen } from '@/components/auth/ProfileErrorScreen';
import { LoadingScreen } from '@/components/ui/LoadingScreen';
import { useAuth } from '@/store/auth-context';
import type { UserRole } from '@/types/database';
import { isProfileComplete } from '@/utils/profile';

interface AuthGateProps {
  /** Perfil exigido para acessar as rotas protegidas. */
  role: UserRole;
  children: ReactNode;
}

type RedirectHref = '/login' | '/admin-login' | '/client' | '/admin' | '/complete-profile';

/**
 * Protege um grupo de rotas:
 * - sem sessão → login correspondente;
 * - perfil de cliente incompleto → /complete-profile;
 * - perfil com outro papel → área correta.
 */
export function AuthGate({ role, children }: AuthGateProps) {
  const {
    session,
    profile,
    profileError,
    isBootstrapping,
    isProfileLoading,
    refreshProfile,
    signOut,
  } = useAuth();

  if (isBootstrapping) {
    return <LoadingScreen brand message="Iniciando..." />;
  }

  if (!session) {
    const href: RedirectHref = role === 'admin' ? '/admin-login' : '/login';
    return <Redirect href={href} />;
  }

  if (profileError) {
    return (
      <ProfileErrorScreen
        message={profileError}
        onRetry={refreshProfile}
        onSignOut={signOut}
      />
    );
  }

  if (!profile || isProfileLoading) {
    return <LoadingScreen message="Carregando seu perfil..." />;
  }

  if (profile.role !== role) {
    const href: RedirectHref = profile.role === 'admin' ? '/admin' : '/client';
    return <Redirect href={href} />;
  }

  if (role === 'client' && !isProfileComplete(profile)) {
    return <Redirect href="/complete-profile" />;
  }

  return <>{children}</>;
}
