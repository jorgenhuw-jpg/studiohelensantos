import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { Screen } from '@/components/ui/Screen';
import { colors, fontSize, radius, spacing } from '@/constants/theme';
import { useAuth } from '@/store/auth-context';
import { formatCpf } from '@/utils/cpf';
import { isoToBirthDateInput } from '@/utils/date';
import { formatWhatsapp } from '@/utils/phone';

export default function ClientProfileScreen() {
  const { profile, signOut } = useAuth();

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

      <Button
        title="Sair da conta"
        variant="danger"
        leftIcon={<Ionicons name="log-out-outline" size={20} color={colors.white} />}
        onPress={() => void signOut()}
        style={styles.signOut}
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
});
