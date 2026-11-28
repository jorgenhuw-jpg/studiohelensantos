import { Ionicons } from '@expo/vector-icons';
import { Link, Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';

import { ProfileErrorScreen } from '@/components/auth/ProfileErrorScreen';
import { AlertDialog } from '@/components/ui/AlertDialog';
import { Button } from '@/components/ui/Button';
import { ErrorBanner } from '@/components/ui/ErrorBanner';
import { LoadingScreen } from '@/components/ui/LoadingScreen';
import { Screen } from '@/components/ui/Screen';
import { colors, fontSize, radius, spacing } from '@/constants/theme';
import { signInWithGoogle } from '@/services/auth';
import { useAuth } from '@/store/auth-context';
import { getErrorMessage } from '@/utils/errors';
import { resolveAppRoute } from '@/utils/profile';

export default function LoginScreen() {
  const params = useLocalSearchParams<{ signedOut?: string }>();
  const router = useRouter();
  const {
    session,
    profile,
    profileError,
    isBootstrapping,
    refreshProfile,
    signOut,
  } = useAuth();

  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showSignedOut, setShowSignedOut] = useState(params.signedOut === '1');

  if (isBootstrapping) {
    return <LoadingScreen brand message="Verificando sua sessão..." />;
  }

  if (session && profileError) {
    return (
      <ProfileErrorScreen
        message={profileError}
        onRetry={refreshProfile}
        onSignOut={signOut}
      />
    );
  }

  if (session && profile) {
    return <Redirect href={resolveAppRoute(profile)} />;
  }

  if (session) {
    return <LoadingScreen message="Carregando seu perfil..." />;
  }

  async function handleGoogle() {
    if (pending) return;

    setPending(true);
    setError(null);

    try {
      const result = await signInWithGoogle();
      if (result === 'canceled') {
        setPending(false);
      }
      // 'success' (nativo) e 'redirecting' (web) seguem pelo callback/contexto.
    } catch (providerError) {
      setError(getErrorMessage(providerError));
      setPending(false);
    }
  }

  return (
    <Screen scroll centered keyboardAvoiding>
      <Image
        source={require('../../assets/Logo2.png')}
        style={styles.logo}
        resizeMode="contain"
        accessibilityLabel="Logo Studio Helen Santos"
      />

      <View style={styles.intro}>
        <Text style={styles.title}>Bem-vinda!</Text>
        <Text style={styles.subtitle}>
          Entre com sua conta para agendar seus horários e acompanhar seu cartão
          fidelidade.
        </Text>
      </View>

      {error ? <ErrorBanner message={error} /> : null}

      <View style={styles.actions}>
        <Button
          title="Continuar com Google"
          variant="secondary"
          leftIcon={<Ionicons name="logo-google" size={20} color={colors.primaryDark} />}
          loading={pending}
          disabled={pending}
          onPress={() => void handleGoogle()}
        />
      </View>

      <View style={styles.dividerRow}>
        <View style={styles.divider} />
        <Text style={styles.dividerText}>primeiro acesso</Text>
        <View style={styles.divider} />
      </View>

      <View style={styles.infoCard}>
        <Ionicons name="person-circle-outline" size={22} color={colors.primary} />
        <Text style={styles.infoText}>
          No primeiro acesso, pediremos seu nome completo, WhatsApp, CPF e data de
          nascimento para completar seu cadastro.
        </Text>
      </View>

      <View style={styles.footer}>
        <Link href="/admin-login" style={styles.adminLink}>
          Acesso Administrativo
        </Link>
        <Text style={styles.legal}>
          Ao continuar, você autoriza o uso dos seus dados para o atendimento no
          Studio Helen Santos.
        </Text>
      </View>
      <AlertDialog
        visible={showSignedOut}
        title="Sair da conta"
        message="Deslogado com sucesso."
        onClose={() => {
          setShowSignedOut(false);
          router.replace('/login' as never);
        }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  logo: {
    width: 180,
    height: 180,
    alignSelf: 'center',
    marginTop: spacing.lg,
    marginBottom: spacing.sm,
  },
  intro: {
    marginTop: spacing.xl,
    gap: spacing.sm,
  },
  title: {
    fontSize: fontSize.xxl,
    fontWeight: '700',
    textAlign: 'center',
    color: colors.text,
  },
  subtitle: {
    fontSize: fontSize.sm,
    lineHeight: 21,
    textAlign: 'center',
    color: colors.textMuted,
  },
  actions: {
    marginTop: spacing.xl,
    gap: spacing.md,
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginTop: spacing.xl,
  },
  divider: {
    flex: 1,
    height: 1,
    backgroundColor: colors.border,
  },
  dividerText: {
    fontSize: fontSize.xs,
    letterSpacing: 1,
    textTransform: 'uppercase',
    color: colors.textMuted,
  },
  infoCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
    marginTop: spacing.lg,
    padding: spacing.lg,
    borderRadius: radius.lg,
    backgroundColor: colors.surfaceMuted,
  },
  infoText: {
    flex: 1,
    fontSize: fontSize.sm,
    lineHeight: 20,
    color: colors.text,
  },
  footer: {
    marginTop: spacing.xxl,
    alignItems: 'center',
    gap: spacing.md,
  },
  adminLink: {
    fontSize: fontSize.sm,
    fontWeight: '600',
    color: colors.primary,
  },
  legal: {
    fontSize: fontSize.xs,
    lineHeight: 18,
    textAlign: 'center',
    color: colors.textMuted,
  },
});
