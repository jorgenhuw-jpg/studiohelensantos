import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';

import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorBanner } from '@/components/ui/ErrorBanner';
import { ManagerToolsButton } from '@/components/ui/ManagerToolsButton';
import { Screen } from '@/components/ui/Screen';
import { StatCard } from '@/components/ui/StatCard';
import { colors, fontSize, radius, spacing } from '@/constants/theme';
import { useAuth } from '@/store/auth-context';
import { getDashboardSummary, type DashboardPeriod } from '@/services/dashboard';
import { formatCurrencyBRL } from '@/utils/currency';
import { getErrorMessage } from '@/utils/errors';

const PERIODS: { key: DashboardPeriod; label: string }[] = [
  { key: 'today', label: 'Hoje' },
  { key: 'week', label: 'Esta semana' },
  { key: 'month', label: 'Este mês' },
];

export default function AdminDashboardScreen() {
  const router = useRouter();
  const { profile, signOut } = useAuth();

  const [period, setPeriod] = useState<DashboardPeriod>('month');
  const [summary, setSummary] = useState<Awaited<ReturnType<typeof getDashboardSummary>> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [confirmSignOut, setConfirmSignOut] = useState(false);

  async function load(selectedPeriod: DashboardPeriod) {
    setLoading(true);
    setError(null);
    try {
      const result = await getDashboardSummary(selectedPeriod);
      setSummary(result);
    } catch (loadError) {
      setError(getErrorMessage(loadError));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load(period);
  }, [period]);

  const maxCategory = summary
    ? Math.max(1, ...summary.expensesByCategory.map((item) => item.amount))
    : 1;

  return (
    <Screen scroll>
      <View style={styles.header}>
        <View style={styles.headerText}>
          <Text style={styles.eyebrow}>STUDIO HELEN SANTOS</Text>
          <Text style={styles.title}>Dashboard financeiro</Text>
          <Text style={styles.subtitle}>Conectada como {profile?.email ?? 'administradora'}</Text>
        </View>
        <ManagerToolsButton />
      </View>

      <View style={styles.periodRow}>
        {PERIODS.map((item) => (
          <Pressable
            key={item.key}
            onPress={() => setPeriod(item.key)}
            style={({ pressed }) => [
              styles.periodButton,
              period === item.key && styles.periodButtonActive,
              pressed && styles.pressed,
            ]}
          >
            <Text
              style={[
                styles.periodLabel,
                period === item.key && styles.periodLabelActive,
              ]}
            >
              {item.label}
            </Text>
          </Pressable>
        ))}
      </View>

      {error ? <ErrorBanner message={error} onRetry={() => void load(period)} /> : null}

      {loading ? (
        <View style={styles.loading}>
          <ActivityIndicator color={colors.primary} />
        </View>
      ) : summary ? (
        <>
          <View style={styles.statsGrid}>
            <StatCard
              label="Faturamento bruto"
              value={formatCurrencyBRL(summary.revenue)}
              hint={`${summary.appointmentsCount} atendimento(s)`}
              tone="success"
            />
            <StatCard
              label="Despesas"
              value={formatCurrencyBRL(summary.expenses)}
              hint="total do período"
              tone="danger"
            />
            <StatCard
              label="Lucro líquido"
              value={formatCurrencyBRL(summary.profit)}
              hint="faturamento − despesas"
              tone={summary.profit >= 0 ? 'primary' : 'danger'}
            />
            <StatCard
              label="Atendimentos"
              value={String(summary.appointmentsCount)}
              hint="concluídos"
              tone="muted"
            />
          </View>

          <Card style={styles.card}>
            <Text style={styles.cardTitle}>Gastos por categoria</Text>
            {summary.expensesByCategory.length === 0 ? (
              <EmptyState
                icon="pie-chart-outline"
                title="Sem despesas"
                description="Nenhuma despesa lançada neste período."
              />
            ) : (
              <View style={styles.categoryList}>
                {summary.expensesByCategory.map((item) => (
                  <View key={item.category} style={styles.categoryRow}>
                    <View style={styles.categoryHeader}>
                      <Text style={styles.categoryName}>{item.category}</Text>
                      <Text style={styles.categoryAmount}>{formatCurrencyBRL(item.amount)}</Text>
                    </View>
                    <View style={styles.barTrack}>
                      <View
                        style={[
                          styles.barFill,
                          { width: `${(item.amount / maxCategory) * 100}%` },
                        ]}
                      />
                    </View>
                  </View>
                ))}
              </View>
            )}
          </Card>

          <View style={styles.actions}>
            <Button
              title="Configurações do salão"
              variant="outline"
              leftIcon={<Ionicons name="settings-outline" size={20} color={colors.primary} />}
              onPress={() => router.push('/admin/settings' as never)}
            />
            <Button
              title="Sair da conta"
              variant="danger"
              leftIcon={<Ionicons name="log-out-outline" size={20} color={colors.white} />}
              onPress={() => setConfirmSignOut(true)}
            />
          </View>
        </>
      ) : null}
      <ConfirmDialog
        visible={confirmSignOut}
        title="Sair da conta"
        message="Deseja realmente sair da sua conta?"
        confirmLabel="Sair"
        tone="danger"
        onConfirm={async () => {
          setConfirmSignOut(false);
          await signOut();
          router.replace('/admin-login?signedOut=1' as never);
        }}
        onClose={() => setConfirmSignOut(false)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.md,
    marginBottom: spacing.lg,
  },
  headerText: {
    flex: 1,
    gap: spacing.xs,
  },
  eyebrow: {
    fontSize: 11,
    letterSpacing: 3,
    fontWeight: '700',
    color: colors.accent,
  },
  title: {
    fontSize: fontSize.xl,
    fontWeight: '700',
    color: colors.text,
  },
  subtitle: {
    fontSize: fontSize.sm,
    color: colors.textMuted,
  },
  periodRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginBottom: spacing.lg,
  },
  periodButton: {
    flex: 1,
    paddingVertical: spacing.sm,
    borderRadius: radius.pill,
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  periodButtonActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  periodLabel: {
    fontSize: fontSize.sm,
    fontWeight: '600',
    color: colors.textMuted,
  },
  periodLabelActive: {
    color: colors.white,
  },
  pressed: {
    opacity: 0.85,
  },
  loading: {
    alignItems: 'center',
    paddingVertical: spacing.xxl,
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginBottom: spacing.lg,
  },
  card: {
    gap: spacing.md,
    marginBottom: spacing.lg,
  },
  cardTitle: {
    fontSize: fontSize.md,
    fontWeight: '700',
    color: colors.text,
  },
  categoryList: {
    gap: spacing.md,
  },
  categoryRow: {
    gap: spacing.xs,
  },
  categoryHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  categoryName: {
    fontSize: fontSize.sm,
    fontWeight: '600',
    color: colors.text,
  },
  categoryAmount: {
    fontSize: fontSize.sm,
    fontWeight: '700',
    color: colors.text,
  },
  barTrack: {
    height: 8,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceMuted,
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    borderRadius: radius.pill,
    backgroundColor: colors.danger,
  },
  actions: {
    gap: spacing.sm,
  },
});
