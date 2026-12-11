import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';

import { PasskeyManager } from '@/components/auth/PasskeyManager';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Screen } from '@/components/ui/Screen';
import { colors, fontSize, radius, spacing } from '@/constants/theme';
import { useAuth } from '@/store/auth-context';
import { formatCpf } from '@/utils/cpf';
import { isoToBirthDateInput } from '@/utils/date';
import { getErrorMessage } from '@/utils/errors';
import { formatWhatsapp } from '@/utils/phone';
import { getPushPermission, isPushSupported } from '@/utils/push';
import {
  ensurePushSubscription,
  removePushSubscription,
} from '@/services/push';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';

export default function ClientProfileScreen() {
  const { profile, signOut } = useAuth();
  const router = useRouter();

  const [pushEnabled, setPushEnabled] = useState(false);
  const [pushLoading, setPushLoading] = useState(false);
  const [pushError, setPushError] = useState<string | null>(null);
  const [confirmSignOut, setConfirmSignOut] = useState(false);

  useEffect(() => {
    if (!isPushSupported()) return;

    void (async () => {
      // Renova silenciosamente a inscrição se a chave VAPID mudou.
      const ready = await ensurePushSubscription().catch(() => false);
      setPushEnabled(ready);
    })();
  }, []);

  async function handleTogglePush(value: boolean) {
    if (pushLoading) return;
    setPushLoading(true);
    setPushError(null);

    try {
      if (!value) {
        const registration = await navigator.serviceWorker.getRegistration();
        const subscription = await registration?.pushManager.getSubscription();
        if (subscription) {
          await removePushSubscription(subscription.endpoint);
          await subscription.unsubscribe();
        }
        setPushEnabled(false);
        return;
      }

      const ready = await ensurePushSubscription({ requestPermission: true });
      setPushEnabled(ready);

      if (!ready) {
        const permission = getPushPermission();
        setPushError(
          permission === 'denied'
            ? 'As notificações estão bloqueadas neste navegador. Libere no cadeado ao lado do endereço → Permissões → Notificações → Permitir e recarregue a página.'
            : permission === 'granted'
              ? 'Não foi possível ativar as notificações. Tente novamente.'
              : 'A permissão de notificação não foi concedida. Toque em “Permitir” quando o navegador perguntar.',
        );
      }
    } catch (reason) {
      setPushEnabled(false);
      setPushError(getErrorMessage(reason));
    } finally {
      setPushLoading(false);
    }
  }

  const rows = [
    { label: 'Nome completo', value: profile?.name ?? '—', icon: 'person-outline' as const },
    { label: 'E-mail', value: profile?.email ?? '—', icon: 'mail-outline' as const },
    {
      label: 'WhatsApp',
      value: profile?.whatsapp ? formatWhatsapp(profile.whatsapp) : '—',
      icon: 'logo-whatsapp' as const,
    },
    {
      label: 'CPF',
      value: profile?.cpf ? formatCpf(profile.cpf) : '—',
      icon: 'card-outline' as const,
    },
    {
      label: 'Data de nascimento',
      value: isoToBirthDateInput(profile?.birth_date) || '—',
      icon: 'calendar-outline' as const,
    },
  ];

  return (
    <Screen scroll>
      <View style={styles.header}>
        <View style={styles.avatar}>
          <Ionicons name="person" size={30} color={colors.primary} />
        </View>
        <Text style={styles.title}>Meu perfil</Text>
        <Text style={styles.subtitle}>
          Estes dados são usados apenas para o seu atendimento no salão.
        </Text>
      </View>

      <View style={styles.card}>
        {rows.map((row, index) => (
          <View
            key={row.label}
            style={[styles.row, index < rows.length - 1 && styles.rowDivider]}
          >
            <Ionicons name={row.icon} size={18} color={colors.primary} />
            <View style={styles.rowContent}>
              <Text style={styles.rowLabel}>{row.label}</Text>
              <Text style={styles.rowValue}>{row.value}</Text>
            </View>
          </View>
        ))}
      </View>

      <PasskeyManager />

      {isPushSupported() ? (
        <View style={styles.card}>
          <View style={styles.row}>
            <Ionicons name="notifications-outline" size={18} color={colors.primary} />
            <View style={styles.rowContent}>
              <Text style={styles.rowLabel}>Notificações</Text>
              <Text style={styles.rowValue}>
                {pushEnabled ? 'Ativadas neste navegador' : 'Desativadas'}
              </Text>
            </View>
            <Pressable
              accessibilityRole="switch"
              accessibilityState={{ checked: pushEnabled }}
              onPress={() => void handleTogglePush(!pushEnabled)}
              disabled={pushLoading}
              style={styles.toggle}
            >
              <Text style={[styles.toggleText, pushEnabled && styles.toggleTextActive]}>
                {pushLoading ? '...' : pushEnabled ? 'ON' : 'OFF'}
              </Text>
            </Pressable>
          </View>
          <Text style={styles.pushHint}>
            Receba lembretes dos seus agendamentos neste navegador.
          </Text>
          {pushError ? <Text style={styles.pushError}>{pushError}</Text> : null}
        </View>
      ) : null}

      <Button
        title="Sair da conta"
        variant="danger"
        leftIcon={<Ionicons name="log-out-outline" size={20} color={colors.white} />}
        onPress={() => setConfirmSignOut(true)}
        style={styles.signOut}
      />

      <ConfirmDialog
        visible={confirmSignOut}
        title="Sair da conta"
        message="Deseja realmente sair da sua conta?"
        confirmLabel="Sair"
        tone="danger"
        onConfirm={async () => {
          setConfirmSignOut(false);
          await signOut();
          router.replace('/login?signedOut=1' as never);
        }}
        onClose={() => setConfirmSignOut(false)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    alignItems: 'center',
    gap: spacing.xs,
    marginBottom: spacing.xl,
  },
  avatar: {
    width: 64,
    height: 64,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primaryLight,
  },
  title: {
    marginTop: spacing.sm,
    fontSize: fontSize.xl,
    fontWeight: '700',
    color: colors.text,
  },
  subtitle: {
    fontSize: fontSize.sm,
    lineHeight: 20,
    textAlign: 'center',
    color: colors.textMuted,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.lg,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.lg,
  },
  rowDivider: {
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  rowContent: {
    flex: 1,
    gap: 2,
  },
  rowLabel: {
    fontSize: fontSize.xs,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    color: colors.textMuted,
  },
  rowValue: {
    fontSize: fontSize.md,
    color: colors.text,
  },
  signOut: {
    marginTop: spacing.xxl,
  },
  pushHint: {
    fontSize: fontSize.xs,
    color: colors.textMuted,
    lineHeight: 16,
  },
  pushError: {
    fontSize: fontSize.xs,
    color: colors.danger,
    lineHeight: 16,
    paddingBottom: spacing.md,
  },
  toggle: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceMuted,
  },
  toggleText: {
    fontSize: fontSize.xs,
    fontWeight: '700',
    color: colors.textMuted,
  },
  toggleTextActive: {
    color: colors.success,
  },
});
