import { Redirect } from 'expo-router';

import { ProfileErrorScreen } from '@/components/auth/ProfileErrorScreen';
import { LoadingScreen } from '@/components/ui/LoadingScreen';
import { useAuth } from '@/store/auth-context';
import { resolveAppRoute } from '@/utils/profile';

/**
 * Ponto de entrada: decide entre login, completar cadastro e a área do perfil.
 */
export default function Index() {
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
    return <Redirect href="/login" />;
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

  return <Redirect href={resolveAppRoute(profile)} />;
}
