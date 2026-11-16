import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, Text } from 'react-native';

import { Button } from '@/components/ui/Button';
import { PlaceholderScreen } from '@/components/ui/PlaceholderScreen';
import { colors, fontSize, spacing } from '@/constants/theme';
import { useAuth } from '@/store/auth-context';

export default function AdminDashboardScreen() {
  const { profile, signOut } = useAuth();

  return (
    <PlaceholderScreen
      badge="Etapa 7"
      icon="stats-chart-outline"
      title="Dashboard financeiro"
      description="Faturamento bruto, despesas, lucro líquido real e gráfico por categoria entram na Etapa 7."
    >
      <Text style={styles.email}>
        Conectada como {profile?.email ?? 'administradora'}
      </Text>
      <Button
        title="Sair da conta"
        variant="danger"
        leftIcon={<Ionicons name="log-out-outline" size={20} color={colors.white} />}
        onPress={() => void signOut()}
      />
    </PlaceholderScreen>
  );
}

const styles = StyleSheet.create({
  email: {
    marginBottom: spacing.sm,
    fontSize: fontSize.sm,
    textAlign: 'center',
    color: colors.textMuted,
  },
});
