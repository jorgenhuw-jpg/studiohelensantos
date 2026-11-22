import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { AdminHeader, HeaderIconButton } from '@/components/ui/AdminHeader';
import { AlertDialog } from '@/components/ui/AlertDialog';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorBanner } from '@/components/ui/ErrorBanner';
import { Screen } from '@/components/ui/Screen';
import { TextField } from '@/components/ui/TextField';
import { colors, fontSize, radius, spacing } from '@/constants/theme';
import {
  getClientLoyaltyForTest,
  getLoyaltyLevels,
  getManagedUsers,
  setTestLoyaltyPoints,
} from '@/services/manager';
import type { User } from '@/types/database';
import { getErrorMessage } from '@/utils/errors';
import {
  DEFAULT_LOYALTY_LEVELS,
  getLoyaltyLevel,
  getLoyaltyProgress,
  getNextLoyaltyLevel,
  getPointsToNextLevel,
  type LoyaltyLevel,
} from '@/utils/loyalty';

export default function ManagerTestsScreen() {
  const router = useRouter();
  const [clients, setClients] = useState<User[]>([]);
  const [levels, setLevels] = useState<readonly LoyaltyLevel[]>(DEFAULT_LOYALTY_LEVELS);
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<User | null>(null);
  const [points, setPoints] = useState('0');
  const [totalEarned, setTotalEarned] = useState('0');
  const [loading, setLoading] = useState(true);
  const [loadingCard, setLoadingCard] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    Promise.all([getManagedUsers(), getLoyaltyLevels()])
      .then(([users, configuredLevels]) => {
        if (!active) return;
        setClients(users.filter((item) => item.role === 'client'));
        if (configuredLevels.length > 0) setLevels(configuredLevels);
        setLoading(false);
      })
      .catch((reason) => {
        if (!active) return;
        setError(getErrorMessage(reason));
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return clients;
    return clients.filter(
      (item) =>
        item.name.toLowerCase().includes(term) || item.email.toLowerCase().includes(term),
    );
  }, [clients, search]);

  async function handleSelect(client: User) {
    setSelected(client);
    setError(null);
    setFieldError(null);
    setSuccess(null);
    setLoadingCard(true);
    setPoints('0');
    setTotalEarned('0');

    try {
      const card = await getClientLoyaltyForTest(client.id);
      setPoints(String(card?.points ?? 0));
      setTotalEarned(String(card?.total_points_earned ?? 0));
    } catch (reason) {
      setError(getErrorMessage(reason));
    } finally {
      setLoadingCard(false);
    }
  }

  const pointsNumber = Number(points || 0);
  const totalNumber = Number(totalEarned || 0);
  const level = getLoyaltyLevel(totalNumber, levels);
  const nextLevel = getNextLoyaltyLevel(totalNumber, levels);
  const progress = getLoyaltyProgress(totalNumber, levels);
  const pointsToNext = getPointsToNextLevel(totalNumber, levels);
  const levelColor = level?.color ?? colors.textMuted;

  async function handleSave() {
    if (!selected || saving) return;

    if (
      !Number.isInteger(pointsNumber) ||
      !Number.isInteger(totalNumber) ||
      pointsNumber < 0 ||
      totalNumber < 0
    ) {
      setFieldError('Informe valores inteiros maiores ou iguais a zero.');
      return;
    }
    if (pointsNumber > 1000000 || totalNumber > 1000000) {
      setFieldError('O limite por teste é 1.000.000 pontos.');
      return;
    }

    setSaving(true);
    setFieldError(null);
    setError(null);

    try {
      await setTestLoyaltyPoints(selected.id, pointsNumber, totalNumber);
      setSuccess(`Pontos de teste de ${selected.name} atualizados.`);
    } catch (reason) {
      setError(getErrorMessage(reason));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Screen scroll>
      <AdminHeader
        title="Ferramentas de teste"
        subtitle="Ajuste a pontuação para validar nível, cor e progresso do ranking."
        right={
          <HeaderIconButton
            icon="arrow-back-outline"
            accessibilityLabel="Voltar ao hub do Manager"
            onPress={() => router.back()}
          />
        }
      />

      <Card style={styles.warning}>
        <Text style={styles.warningText}>
          Esta área altera dados reais de fidelidade. Use para testes e ajuste os valores ao final.
        </Text>
      </Card>

      {success ? <ErrorBanner message={success} tone="info" /> : null}
      {error ? <ErrorBanner message={error} /> : null}
      {fieldError ? <ErrorBanner message={fieldError} tone="warning" /> : null}

      {loading ? (
        <View style={styles.loading}>
          <ActivityIndicator color={colors.primary} />
        </View>
      ) : (
        <>
          <Card style={styles.section}>
            <Text style={styles.sectionTitle}>1. Escolha a cliente</Text>
            <TextField
              label="Buscar cliente"
              value={search}
              onChangeText={setSearch}
              placeholder="Nome ou e-mail"
              leftIcon="search-outline"
              autoCapitalize="none"
            />
            <View style={styles.clientList}>
              {filtered.length === 0 ? (
                <EmptyState
                  icon="people-outline"
                  title="Nenhuma cliente encontrada"
                  description="Ajuste a busca para encontrar a cliente."
                />
              ) : (
                filtered.map((client) => {
                  const active = selected?.id === client.id;
                  return (
                    <Pressable
                      key={client.id}
                      accessibilityRole="button"
                      accessibilityLabel={`Selecionar ${client.name}`}
                      onPress={() => void handleSelect(client)}
                      style={({ pressed }) => [
                        styles.clientRow,
                        active && styles.clientRowActive,
                        pressed && styles.pressed,
                      ]}
                    >
                      <View style={styles.clientText}>
                        <Text style={[styles.clientName, active && styles.clientNameActive]}>
                          {client.name}
                        </Text>
                        <Text style={styles.clientEmail}>{client.email}</Text>
                      </View>
                      {active ? (
                        <Ionicons name="checkmark-circle" size={20} color={colors.primary} />
                      ) : null}
                    </Pressable>
                  );
                })
              )}
            </View>
          </Card>

          {selected ? (
            <Card style={styles.section}>
              <Text style={styles.sectionTitle}>2. Defina os pontos</Text>
              <Text style={styles.sectionSubtitle}>Cliente: {selected.name}</Text>

              {loadingCard ? (
                <ActivityIndicator color={colors.primary} />
              ) : (
                <>
                  <TextField
                    label="Pontos disponíveis (saldo)"
                    value={points}
                    onChangeText={(value) => {
                      setPoints(value.replace(/\D/g, '').slice(0, 7));
                      setFieldError(null);
                    }}
                    placeholder="0"
                    keyboardType="number-pad"
                    hint="Quantidade que a cliente pode trocar por desconto."
                  />
                  <TextField
                    label="Total de pontos conquistados"
                    value={totalEarned}
                    onChangeText={(value) => {
                      setTotalEarned(value.replace(/\D/g, '').slice(0, 7));
                      setFieldError(null);
                    }}
                    placeholder="0"
                    keyboardType="number-pad"
                    hint="Base do nível no ranking. Trocar pontos não reduz este total."
                  />

                  <View style={[styles.preview, { backgroundColor: level?.softColor ?? colors.surfaceMuted }]}>
                    <Text style={styles.previewLabel}>Prévia do ranking</Text>
                    <Text style={[styles.previewLevel, { color: levelColor }]}>
                      {level?.name ?? 'Sem nível'}
                    </Text>
                    <View style={styles.progressTrack}>
                      <View
                        style={[
                          styles.progressFill,
                          { width: `${progress * 100}%`, backgroundColor: levelColor },
                        ]}
                      />
                    </View>
                    <Text style={styles.previewHint}>
                      {nextLevel
                        ? `${pointsToNext} ponto(s) para o nível ${nextLevel.name}.`
                        : 'Você está no último nível. Parabéns!'}
                    </Text>
                  </View>

                  <Button
                    title="Salvar pontos de teste"
                    loading={saving}
                    disabled={saving}
                    onPress={() => void handleSave()}
                    leftIcon={<Ionicons name="flask-outline" size={20} color={colors.white} />}
                  />
                </>
              )}
            </Card>
          ) : (
            <EmptyState
              icon="flask-outline"
              title="Selecione uma cliente"
              description="Escolha uma cliente acima para editar os pontos e ver a prévia do ranking."
            />
          )}
        </>
      )}

      <AlertDialog
        visible={Boolean(success)}
        title="Teste salvo"
        message={success ?? ''}
        onClose={() => setSuccess(null)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  loading: {
    padding: spacing.xxxl,
    alignItems: 'center',
  },
  warning: {
    backgroundColor: colors.warningLight,
    marginBottom: spacing.md,
  },
  warningText: {
    fontSize: fontSize.xs,
    color: colors.warning,
    lineHeight: 17,
  },
  section: {
    gap: spacing.md,
    marginBottom: spacing.md,
  },
  sectionTitle: {
    fontSize: fontSize.md,
    fontWeight: '700',
    color: colors.text,
  },
  sectionSubtitle: {
    fontSize: fontSize.xs,
    color: colors.textMuted,
    marginTop: -spacing.sm,
  },
  clientList: {
    gap: spacing.sm,
    maxHeight: 260,
  },
  clientRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  clientRowActive: {
    borderColor: colors.primary,
    backgroundColor: colors.primaryLight,
  },
  pressed: {
    opacity: 0.7,
  },
  clientText: {
    flex: 1,
    gap: 2,
  },
  clientName: {
    fontSize: fontSize.sm,
    fontWeight: '600',
    color: colors.text,
  },
  clientNameActive: {
    color: colors.primaryDark,
  },
  clientEmail: {
    fontSize: fontSize.xs,
    color: colors.textMuted,
  },
  preview: {
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.md,
  },
  previewLabel: {
    fontSize: fontSize.xs,
    color: colors.textMuted,
  },
  previewLevel: {
    fontSize: fontSize.lg,
    fontWeight: '700',
  },
  progressTrack: {
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.white,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 4,
  },
  previewHint: {
    fontSize: fontSize.xs,
    color: colors.text,
  },
});
