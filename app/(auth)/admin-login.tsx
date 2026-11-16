import { Ionicons } from '@expo/vector-icons';
import { Link, Redirect, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { BrandMark } from '@/components/brand/BrandMark';
import { ProfileErrorScreen } from '@/components/auth/ProfileErrorScreen';
import { Button } from '@/components/ui/Button';
import { ErrorBanner } from '@/components/ui/ErrorBanner';
import { LoadingScreen } from '@/components/ui/LoadingScreen';
import { Screen } from '@/components/ui/Screen';
import { TextField } from '@/components/ui/TextField';
import { colors, fontSize, radius, spacing } from '@/constants/theme';
import { signInAdminWithPassword } from '@/services/auth';
import { getBiometricLabel } from '@/services/biometrics';
import { useAuth } from '@/store/auth-context';
import { getErrorMessage } from '@/utils/errors';
import { resolveAppRoute } from '@/utils/profile';

export default function AdminLoginScreen() {
  const {
    session,
    profile,
    profileError,
    isBootstrapping,
    biometricAvailable,
    enableBiometricUnlock,
    refreshProfile,
    signOut,
  } = useAuth();
  const router = useRouter();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [useBiometrics, setUseBiometrics] = useState(true);
  const [biometricLabel, setBiometricLabel] = useState('biometria');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (Platform.OS === 'web') return;

    getBiometricLabel()
      .then((label) => setBiometricLabel(label.toLowerCase()))
      .catch(() => undefined);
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

    setSubmitting(true);
    setError(null);

    try {
      await signInAdminWithPassword(cleanEmail, password);

      if (Platform.OS !== 'web' && biometricAvailable && useBiometrics) {
        await enableBiometricUnlock().catch(() => undefined);
      }

      router.replace('/admin');
    } catch (loginError) {
      setError(getErrorMessage(loginError));
    } finally {
      setSubmitting(false);
    }
  }

  const showBiometricOption =
    Platform.OS !== 'web' && biometricAvailable === true;

  return (
    <Screen scroll centered keyboardAvoiding>
      <BrandMark compact />

      <View style={styles.header}>
        <View style={styles.iconWrapper}>
          <Ionicons name="shield-checkmark-outline" size={26} color={colors.primary} />
        </View>
        <Text style={styles.title}>Painel da administradora</Text>
        <Text style={styles.subtitle}>
          Acesso restrito. Entre com o e-mail e a senha cadastrados no Supabase.
        </Text>
      </View>

      {error ? <ErrorBanner message={error} /> : null}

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
          editable={!submitting}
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
          editable={!submitting}
          returnKeyType="go"
          onSubmitEditing={handleSubmit}
        />

        {showBiometricOption ? (
          <Pressable
            accessibilityRole="checkbox"
            accessibilityState={{ checked: useBiometrics }}
            onPress={() => setUseBiometrics((value) => !value)}
            style={styles.checkboxRow}
          >
            <Ionicons
              name={useBiometrics ? 'checkbox' : 'square-outline'}
              size={22}
              color={useBiometrics ? colors.primary : colors.textMuted}
            />
            <Text style={styles.checkboxLabel}>
              Desbloquear o painel com {biometricLabel} neste aparelho
            </Text>
          </Pressable>
        ) : (
          <Text style={styles.webNote}>
            No navegador, o acesso é sempre por e-mail e senha. A biometria é
            usada no aplicativo instalado (Android/iOS).
          </Text>
        )}

        <Button
          title="Entrar"
          size="lg"
          loading={submitting}
          disabled={submitting}
          leftIcon={<Ionicons name="log-in-outline" size={20} color={colors.white} />}
          onPress={handleSubmit}
        />
      </View>

      <View style={styles.footer}>
        <Link href="/login" style={styles.clientLink}>
          Sou cliente — entrar com Google ou Apple
        </Link>
      </View>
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
  checkboxRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  checkboxLabel: {
    flex: 1,
    fontSize: fontSize.sm,
    color: colors.text,
  },
  webNote: {
    fontSize: fontSize.xs,
    lineHeight: 18,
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
