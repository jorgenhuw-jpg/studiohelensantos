import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { BrandMark } from '@/components/brand/BrandMark';
import { Button } from '@/components/ui/Button';
import { Screen } from '@/components/ui/Screen';
import { colors, fontSize, radius, spacing } from '@/constants/theme';
import { getBiometricLabel } from '@/services/biometrics';
import { useAuth } from '@/store/auth-context';

/**
 * Bloqueio do painel administrativo em aparelhos móveis.
 *
 * Reaproveita a sessão já persistida e exige a biometria do aparelho. O fallback
 * é sair da conta e entrar novamente com e-mail e senha.
 */
export function BiometricLockScreen() {
  const { unlockWithBiometrics, signOut } = useAuth();
  const router = useRouter();

  const [label, setLabel] = useState('Biometria');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const prompted = useRef(false);

  useEffect(() => {
    let active = true;

    getBiometricLabel()
      .then((value) => {
        if (active) setLabel(value);
      })
      .catch(() => undefined);

    return () => {
      active = false;
    };
  }, []);

  async function handleUnlock() {
    if (busy) return;

    setBusy(true);
    setMessage(null);

    try {
      const success = await unlockWithBiometrics();
      if (!success) {
        setMessage(`Não foi possível validar ${label}. Tente novamente.`);
      }
    } catch {
      setMessage('Não foi possível abrir a biometria. Tente novamente.');
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (prompted.current) return;
    prompted.current = true;
    void handleUnlock();
    // Executa apenas uma vez, ao exibir o bloqueio.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handlePasswordFallback() {
    await signOut();
    router.replace('/admin-login');
  }

  return (
    <Screen centered>
      <BrandMark compact />

      <View style={styles.iconWrapper}>
        <Ionicons name="lock-closed-outline" size={30} color={colors.primary} />
      </View>

      <Text style={styles.title}>Painel protegido</Text>
      <Text style={styles.description}>
        Use {label} para desbloquear o painel do Studio Helen Santos.
      </Text>

      {message ? <Text style={styles.error}>{message}</Text> : null}

      <View style={styles.actions}>
        <Button
          title={busy ? 'Aguardando...' : `Desbloquear com ${label}`}
          leftIcon={
            <Ionicons name="finger-print-outline" size={20} color={colors.white} />
          }
          onPress={handleUnlock}
          loading={busy}
        />
        <Button
          title="Entrar com e-mail e senha"
          variant="ghost"
          onPress={handlePasswordFallback}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  iconWrapper: {
    alignSelf: 'center',
    width: 64,
    height: 64,
    marginTop: spacing.xxl,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primaryLight,
  },
  title: {
    marginTop: spacing.lg,
    fontSize: fontSize.xl,
    fontWeight: '700',
    textAlign: 'center',
    color: colors.text,
  },
  description: {
    marginTop: spacing.sm,
    fontSize: fontSize.sm,
    lineHeight: 21,
    textAlign: 'center',
    color: colors.textMuted,
  },
  error: {
    marginTop: spacing.lg,
    fontSize: fontSize.sm,
    textAlign: 'center',
    color: colors.danger,
  },
  actions: {
    marginTop: spacing.xl,
    gap: spacing.sm,
  },
});
