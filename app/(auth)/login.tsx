import { Ionicons } from '@expo/vector-icons';
import { Link, Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';

import { BrandMark } from '@/components/brand/BrandMark';
import { ProfileErrorScreen } from '@/components/auth/ProfileErrorScreen';
import { AlertDialog } from '@/components/ui/AlertDialog';
import { Button } from '@/components/ui/Button';
import { ErrorBanner } from '@/components/ui/ErrorBanner';
import { LoadingScreen } from '@/components/ui/LoadingScreen';
import { Screen } from '@/components/ui/Screen';
import { colors, fontSize, radius, spacing } from '@/constants/theme';
import {
  OAUTH_PROVIDER_LABELS,
  signInWithProvider,
  type OAuthProvider,
} from '@/services/auth';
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

  const [pending, setPending] = useState<OAuthProvider | null>(null);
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

  async function handleProvider(provider: OAuthProvider) {
    if (pending) return;

    setPending(provider);
    setError(null);

    try {
      const result = await signInWithProvider(provider);
      if (result === 'canceled') {
        setPending(null);
      }
      // 'success' (nativo) e 'redirecting' (web) seguem pelo callback/contexto.
    } catch (providerError) {
      setError(getErrorMessage(providerError));
      setPending(null);
    }
  }

  return (
    <Screen scroll centered keyboardAvoiding>
      <BrandMark subtitle="Depilação & Design de Sobrancelhas" />

      <Image
        source={require('../../assets/Logo2.jpeg')}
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
          title={`Continuar com ${OAUTH_PROVIDER_LABELS.google}`}
          variant="secondary"
          leftIcon={<Ionicons name="logo-google" size={20} color={colors.primaryDark} />}
          loading={pending === 'google'}
          disabled={pending !== null}
          onPress={() => handleProvider('google')}
        />
        <Button
          title={`Continuar com ${OAUTH_PROVIDER_LABELS.apple}`}
          variant="outline"
          leftIcon={<Ionicons name="logo-apple" size={20} color={colors.text} />}
          loading={pending === 'apple'}
          disabled={pending !== null}
          onPress={() => handleProvider('apple')}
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
          Acesso da administradora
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
    width: 140,
    height: 140,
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
