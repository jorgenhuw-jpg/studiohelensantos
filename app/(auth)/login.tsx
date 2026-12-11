import { Ionicons } from '@expo/vector-icons';
import { Link, Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Image, Platform, StyleSheet, Text, View } from 'react-native';

import { ProfileErrorScreen } from '@/components/auth/ProfileErrorScreen';
import { TurnstileWidget } from '@/components/auth/TurnstileWidget';
import { AlertDialog } from '@/components/ui/AlertDialog';
import { Button } from '@/components/ui/Button';
import { ErrorBanner } from '@/components/ui/ErrorBanner';
import { LoadingScreen } from '@/components/ui/LoadingScreen';
import { Screen } from '@/components/ui/Screen';
import { colors, fontSize, radius, spacing } from '@/constants/theme';
import { signInWithGoogle } from '@/services/auth';
import { isPasskeySupported, signInWithPasskey } from '@/services/passkeys';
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
  const [passkeySupported, setPasskeySupported] = useState(false);
  const [passkeyPending, setPasskeyPending] = useState(false);
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [captchaReset, setCaptchaReset] = useState(0);

  const turnstileSiteKey = process.env.EXPO_PUBLIC_TURNSTILE_SITE_KEY ?? '';

  useEffect(() => {
    setPasskeySupported(isPasskeySupported());
  }, []);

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

  async function handlePasskey() {
    if (passkeyPending) return;

    if (Platform.OS === 'web' && turnstileSiteKey && !captchaToken) {
      setError('Aguarde a verificação de segurança para continuar.');
      return;
    }

    setPasskeyPending(true);
    setError(null);

    try {
      await signInWithPasskey(captchaToken ?? undefined);
      // A sessão chega pelo AuthProvider e a tela redireciona automaticamente.
    } catch (passkeyError) {
      setError(getErrorMessage(passkeyError));
      setPasskeyPending(false);
    } finally {
      setCaptchaToken(null);
      setCaptchaReset((value) => value + 1);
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
          disabled={pending || passkeyPending}
          onPress={() => void handleGoogle()}
        />

        {passkeySupported ? (
          <>
            {turnstileSiteKey ? (
              <View style={styles.captcha}>
                <TurnstileWidget
                  siteKey={turnstileSiteKey}
                  onTokenChange={setCaptchaToken}
                  resetSignal={captchaReset}
                />
              </View>
            ) : null}
            <Button
              title="Entrar com chave de acesso"
              variant="outline"
              leftIcon={
                <Ionicons name="finger-print-outline" size={20} color={colors.primary} />
              }
              loading={passkeyPending}
              disabled={pending || passkeyPending}
              onPress={() => void handlePasskey()}
            />
          </>
        ) : null}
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
  captcha: {
    minHeight: 70,
    alignItems: 'center',
    justifyContent: 'center',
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
