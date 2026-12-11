import { Ionicons } from '@expo/vector-icons';
import { Link, Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';

import { ProfileErrorScreen } from '@/components/auth/ProfileErrorScreen';
import { TurnstileWidget } from '@/components/auth/TurnstileWidget';
import { BrandMark } from '@/components/brand/BrandMark';
import { AlertDialog } from '@/components/ui/AlertDialog';
import { Button } from '@/components/ui/Button';
import { ErrorBanner } from '@/components/ui/ErrorBanner';
import { LoadingScreen } from '@/components/ui/LoadingScreen';
import { Screen } from '@/components/ui/Screen';
import { SwitchRow } from '@/components/ui/SwitchRow';
import { TextField } from '@/components/ui/TextField';
import { colors, fontSize, radius, spacing } from '@/constants/theme';
import {
  signInAdminWithGoogle,
  signInAdminWithPasskey,
  signInAdminWithPassword,
} from '@/services/auth';
import { isPasskeySupported } from '@/services/passkeys';
import { useAuth } from '@/store/auth-context';
import { getErrorMessage } from '@/utils/errors';
import { resolveAppRoute } from '@/utils/profile';

export default function AdminLoginScreen() {
  const params = useLocalSearchParams<{ signedOut?: string }>();
  const {
    session,
    profile,
    profileError,
    isBootstrapping,
    refreshProfile,
    signOut,
    biometricAvailable,
    enableBiometricUnlock,
  } = useAuth();
  const router = useRouter();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showSignedOut, setShowSignedOut] = useState(params.signedOut === '1');
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [captchaReset, setCaptchaReset] = useState(0);
  const [biometricOptIn, setBiometricOptIn] = useState(false);
  const [passkeySupported, setPasskeySupported] = useState(false);
  const [passkeyPending, setPasskeyPending] = useState(false);
  const [googlePending, setGooglePending] = useState(false);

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

  async function handleSubmit() {
    if (submitting) return;

    const cleanEmail = email.trim().toLowerCase();

    if (!cleanEmail || !password) {
      setError('Informe e-mail e senha para continuar.');
      return;
    }

    if (Platform.OS === 'web') {
      if (!turnstileSiteKey) {
        setError('Verificação de segurança indisponível. Recarregue a página.');
        return;
      }
      if (!captchaToken) {
        setError('Aguarde a verificação de segurança para continuar.');
        return;
      }
    }

    setSubmitting(true);
    setError(null);

    try {
      const signedInProfile = await signInAdminWithPassword(
        cleanEmail,
        password,
        captchaToken ?? undefined,
      );

      if (Platform.OS !== 'web' && biometricOptIn && biometricAvailable) {
        try {
          await enableBiometricUnlock(signedInProfile.id);
        } catch {
          // Se a biometria for cancelada, o login por senha continua valendo.
        }
      }

      router.replace('/admin');
    } catch (loginError) {
      const rawMessage =
        loginError instanceof Error ? loginError.message : String(loginError);
      if (Platform.OS !== 'web' && /captcha/i.test(rawMessage)) {
        setError(
          'O CAPTCHA do Supabase não funciona no app. Entre com o Google ou use a versão web.',
        );
      } else {
        setError(getErrorMessage(loginError));
      }
    } finally {
      setSubmitting(false);
      setCaptchaToken(null);
      setCaptchaReset((value) => value + 1);
    }
  }

  async function handleGoogle() {
    if (googlePending || submitting) return;

    setGooglePending(true);
    setError(null);

    try {
      const signedIn = await signInAdminWithGoogle();
      if (signedIn === 'canceled') {
        setGooglePending(false);
        return;
      }

      if (biometricOptIn && biometricAvailable) {
        try {
          await enableBiometricUnlock(signedIn.id);
        } catch {
          // Se a biometria for cancelada, o login com Google continua valendo.
        }
      }

      router.replace('/admin');
    } catch (googleError) {
      setError(getErrorMessage(googleError));
      setGooglePending(false);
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
      await signInAdminWithPasskey(captchaToken ?? undefined);
      router.replace('/admin');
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
      <BrandMark compact />

      <View style={styles.header}>
        <View style={styles.iconWrapper}>
          <Ionicons name="shield-checkmark-outline" size={26} color={colors.primary} />
        </View>
        <Text style={styles.title}>Painel Administrativo</Text>
        <Text style={styles.subtitle}>
          {Platform.OS === 'web'
            ? 'Acesso restrito. Entre com o e-mail e a senha.'
            : 'Acesso restrito. No app, use o Google para o primeiro acesso.'}
        </Text>
      </View>

      {error ? <ErrorBanner message={error} /> : null}

      {Platform.OS !== 'web' ? (
        <View style={styles.nativeBlock}>
          <Button
            title="Continuar com Google"
            variant="secondary"
            size="lg"
            loading={googlePending}
            disabled={submitting || passkeyPending || googlePending}
            leftIcon={<Ionicons name="logo-google" size={20} color={colors.primaryDark} />}
            onPress={() => void handleGoogle()}
          />
          <Text style={styles.passkeyHint}>
            O CAPTCHA do Supabase não está disponível no app. O Google cria a
            sessão neste aparelho; depois você pode ativar o desbloqueio
            biométrico.
          </Text>
          <View style={styles.divider}>
            <View style={styles.dividerLine} />
            <Text style={styles.dividerText}>ou entre com e-mail e senha</Text>
            <View style={styles.dividerLine} />
          </View>
        </View>
      ) : null}

      <View style={styles.form}>
        <TextField
          label="E-mail"
          value={email}
          onChangeText={setEmail}
          placeholder="seuemail@exemplo.com"
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="email"
          textContentType="emailAddress"
          leftIcon="mail-outline"
          editable={!submitting && !googlePending}
        />

        <TextField
          label="Senha"
          value={password}
          onChangeText={setPassword}
          placeholder="Sua senha"
          secureTextEntry
          autoCapitalize="none"
          autoComplete="current-password"
          textContentType="password"
          leftIcon="lock-closed-outline"
          editable={!submitting && !googlePending}
          returnKeyType="go"
          onSubmitEditing={handleSubmit}
        />

        {Platform.OS !== 'web' && biometricAvailable ? (
          <SwitchRow
            label="Desbloquear com biometria"
            description="Pede a digital ou o rosto ao abrir o painel neste aparelho."
            value={biometricOptIn}
            onValueChange={setBiometricOptIn}
            disabled={submitting || googlePending}
          />
        ) : null}

        {Platform.OS === 'web' && turnstileSiteKey ? (
          <View style={styles.captcha}>
            <TurnstileWidget
              siteKey={turnstileSiteKey}
              onTokenChange={setCaptchaToken}
              resetSignal={captchaReset}
            />
          </View>
        ) : null}

        <Button
          title="Entrar"
          size="lg"
          loading={submitting}
          disabled={submitting || passkeyPending || googlePending}
          leftIcon={<Ionicons name="log-in-outline" size={20} color={colors.white} />}
          onPress={handleSubmit}
        />

        {Platform.OS === 'web' && passkeySupported ? (
          <View style={styles.passkeyBlock}>
            <Button
              title="Entrar com chave de acesso"
              variant="secondary"
              loading={passkeyPending}
              disabled={submitting || passkeyPending}
              leftIcon={
                <Ionicons
                  name="finger-print-outline"
                  size={20}
                  color={colors.primaryDark}
                />
              }
              onPress={() => void handlePasskey()}
            />
            <Text style={styles.passkeyHint}>
              Use a digital, o rosto ou o PIN salvos neste aparelho. Não é preciso
              digitar e-mail e senha.
            </Text>
          </View>
        ) : null}
      </View>

      <View style={styles.footer}>
        <Link href="/login" style={styles.clientLink}>
          Sou cliente — entrar com Google
        </Link>
      </View>
      <AlertDialog
        visible={showSignedOut}
        title="Sair da conta"
        message="Deslogado com sucesso."
        onClose={() => {
          setShowSignedOut(false);
          router.replace('/admin-login' as never);
        }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    marginTop: spacing.xl,
    marginBottom: spacing.xl,
    alignItems: 'center',
    gap: spacing.sm,
  },
  iconWrapper: {
    width: 52,
    height: 52,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primaryLight,
  },
  title: {
    fontSize: fontSize.xl,
    fontWeight: '700',
    textAlign: 'center',
    color: colors.text,
  },
  subtitle: {
    fontSize: fontSize.sm,
    lineHeight: 20,
    textAlign: 'center',
    color: colors.textMuted,
  },
  form: {
    gap: spacing.lg,
  },
  nativeBlock: {
    gap: spacing.sm,
    marginBottom: spacing.xl,
  },
  divider: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: colors.border,
  },
  dividerText: {
    fontSize: fontSize.xs,
    color: colors.textMuted,
  },
  captcha: {
    minHeight: 70,
    alignItems: 'center',
    justifyContent: 'center',
  },
  passkeyBlock: {
    gap: spacing.xs,
  },
  passkeyHint: {
    fontSize: fontSize.xs,
    lineHeight: 17,
    textAlign: 'center',
    color: colors.textMuted,
  },
  footer: {
    marginTop: spacing.xxl,
    alignItems: 'center',
  },
  clientLink: {
    fontSize: fontSize.sm,
    fontWeight: '600',
    color: colors.primary,
  },
});
