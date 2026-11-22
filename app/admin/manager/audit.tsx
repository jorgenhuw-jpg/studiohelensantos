import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { AdminHeader, HeaderIconButton } from '@/components/ui/AdminHeader';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorBanner } from '@/components/ui/ErrorBanner';
import { Screen } from '@/components/ui/Screen';
import { colors, fontSize, spacing } from '@/constants/theme';
import { describeAuditAction, getAdminAuditLog } from '@/services/manager';
import type { AdminAuditLog, Json } from '@/types/database';
import { getErrorMessage } from '@/utils/errors';

function formatDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

function formatDetails(details: Json): string {
  if (!details || typeof details !== 'object' || Array.isArray(details)) return '';
  return Object.entries(details)
    .map(([key, value]) => `${key}: ${typeof value === 'object' ? JSON.stringify(value) : String(value)}`)
    .join(' · ');
}

export default function ManagerAuditScreen() {
  const router = useRouter();
  const [logs, setLogs] = useState<AdminAuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      setLogs(await getAdminAuditLog(100));
    } catch (reason) {
      setError(getErrorMessage(reason));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  return (
    <Screen scroll>
      <AdminHeader
        title="Log de auditoria"
        subtitle="Últimas ações privilegiadas registradas no sistema."
        right={
          <HeaderIconButton
            icon="arrow-back-outline"
            accessibilityLabel="Voltar ao hub do Manager"
            onPress={() => router.back()}
          />
        }
      />

      {error ? <ErrorBanner message={error} onRetry={() => void load()} /> : null}

      {loading ? (
        <View style={styles.loading}>
          <ActivityIndicator color={colors.primary} />
        </View>
      ) : logs.length === 0 ? (
        <EmptyState
          icon="receipt-outline"
          title="Nenhuma ação registrada"
          description="As alterações de acesso, níveis e testes aparecerão aqui."
        />
      ) : (
        <View style={styles.list}>
          {logs.map((log) => {
            const details = formatDetails(log.details);
            return (
              <Card key={log.id} style={styles.row}>
                <View style={styles.icon}>
                  <Ionicons name="shield-checkmark-outline" size={18} color={colors.primary} />
                </View>
                <View style={styles.text}>
                  <Text style={styles.action}>{describeAuditAction(log.action)}</Text>
                  <Text style={styles.meta}>
                    {formatDate(log.created_at)} · {log.actor_email ?? 'Sistema'}
                  </Text>
                  {log.target_id ? (
                    <Text style={styles.target}>Alvo: {log.target_id}</Text>
                  ) : null}
                  {details ? <Text style={styles.details}>{details}</Text> : null}
                </View>
              </Card>
            );
          })}
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  loading: {
    padding: spacing.xxxl,
    alignItems: 'center',
  },
  list: {
    gap: spacing.md,
  },
  row: {
    flexDirection: 'row',
    gap: spacing.md,
    alignItems: 'flex-start',
  },
  icon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceMuted,
  },
  text: {
    flex: 1,
    gap: 3,
  },
  action: {
    fontSize: fontSize.sm,
    fontWeight: '700',
    color: colors.text,
  },
  meta: {
    fontSize: fontSize.xs,
    color: colors.textMuted,
  },
  target: {
    fontSize: fontSize.xs,
    color: colors.text,
  },
  details: {
    fontSize: fontSize.xs,
    color: colors.textMuted,
    lineHeight: 16,
  },
});
