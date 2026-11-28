import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';

import { AlertDialog } from '@/components/ui/AlertDialog';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ErrorBanner } from '@/components/ui/ErrorBanner';
import { Screen } from '@/components/ui/Screen';
import { SwitchRow } from '@/components/ui/SwitchRow';
import { TextField } from '@/components/ui/TextField';
import { LOYALTY_TERMS_VERSION } from '@/constants/business';
import { colors, fontSize, radius, spacing } from '@/constants/theme';
import { getMyAnamnesis, getMyLoyalty, saveMyAnamnesis } from '@/services/client';
import { fetchLoyaltyLevels } from '@/services/loyalty-levels';
import { getSalonSettings } from '@/services/scheduling';
import { useAuth } from '@/store/auth-context';
import {
  DEFAULT_LOYALTY_LEVELS,
  getLoyaltyLevel,
  getLoyaltyLevelColor,
  getLoyaltyLevelSoftColor,
  getLoyaltyProgress,
  getNextLoyaltyLevel,
  getPointsToNextLevel,
  type LoyaltyLevel,
} from '@/utils/loyalty';
import { getErrorMessage } from '@/utils/errors';
import type { Anamnesis, LoyaltyCard } from '@/types/database';

export default function ClientLoyaltyScreen() {
  const router = useRouter();
  const { profile } = useAuth();

  const [loyalty, setLoyalty] = useState<LoyaltyCard | null>(null);
  const [anamnesis, setAnamnesis] = useState<Anamnesis | null>(null);
  const [settings, setSettings] = useState<Awaited<ReturnType<typeof getSalonSettings>> | null>(null);
  const [levels, setLevels] = useState<readonly LoyaltyLevel[]>(DEFAULT_LOYALTY_LEVELS);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successDialog, setSuccessDialog] = useState<{ open: boolean; message: string }>({
    open: false,
    message: '',
  });

  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [draft, setDraft] = useState({
    uses_acids: false,
    allergies: '',
    is_pregnant: false,
    skin_observations: '',
  });

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const [card, ficha, salonSettings] = await Promise.all([
        getMyLoyalty(),
        getMyAnamnesis(),
        getSalonSettings(),
      ]);
      setLoyalty(card);
      setAnamnesis(ficha);
      setSettings(salonSettings);

      try {
        const configuredLevels = await fetchLoyaltyLevels();
        if (configuredLevels.length > 0) setLevels(configuredLevels);
      } catch {
        // Se a tabela de níveis ainda não existir, mantém os padrão do app.
      }
      setDraft({
        uses_acids: ficha?.uses_acids ?? false,
        allergies: ficha?.allergies ?? '',
        is_pregnant: ficha?.is_pregnant ?? false,
        skin_observations: ficha?.skin_observations ?? '',
      });
      if (!ficha) setEditing(true);
    } catch (loadError) {
      setError(getErrorMessage(loadError));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function handleSave() {
    setSaving(true);
    setError(null);
    try {
      const saved = await saveMyAnamnesis({
        uses_acids: draft.uses_acids,
        allergies: draft.allergies.trim() || null,
        is_pregnant: draft.is_pregnant,
        skin_observations: draft.skin_observations.trim() || null,
      });
      setAnamnesis(saved);
      setEditing(false);
      setSuccessDialog({ open: true, message: 'Ficha de anamnese salva.' });
    } catch (saveError) {
      setError(getErrorMessage(saveError));
    } finally {
      setSaving(false);
    }
  }

  const points = loyalty?.points ?? 0;
  const completed = loyalty?.total_completed ?? 0;
  const totalEarned = loyalty?.total_points_earned ?? points;
  const level = getLoyaltyLevel(totalEarned, levels);
  const levelColor = getLoyaltyLevelColor(totalEarned, levels);
  const levelSoftColor = getLoyaltyLevelSoftColor(totalEarned, levels);
  const nextLevel = getNextLoyaltyLevel(totalEarned, levels);
  const progress = getLoyaltyProgress(totalEarned, levels);
  const pointsToNext = getPointsToNextLevel(totalEarned, levels);
  const loyaltyEnabled = settings?.loyalty_enabled ?? true;
  const termsAccepted =
    Boolean(profile?.loyalty_terms_accepted_at) &&
    profile?.loyalty_terms_version === LOYALTY_TERMS_VERSION;

  return (
    <Screen scroll>
      <View style={styles.header}>
        <Text style={styles.eyebrow}>STUDIO HELEN SANTOS</Text>
        <Text style={styles.title}>Fidelidade e anamnese</Text>
        <Text style={styles.subtitle}>Seus pontos e sua ficha de saúde.</Text>
      </View>

      {error ? <ErrorBanner message={error} onRetry={() => void load()} /> : null}

      {loading ? (
        <View style={styles.loading}>
          <ActivityIndicator color={colors.primary} />
        </View>
      ) : (
        <>
          <Card style={styles.card}>
            <View style={styles.cardHeader}>
              <Ionicons name="gift-outline" size={22} color={colors.accentDark} />
              <Text style={styles.cardTitle}>Cartão fidelidade</Text>
            </View>

            <View style={[styles.levelRow, { backgroundColor: levelSoftColor }]}>
              <View>
                <Text style={styles.levelLabel}>Seu nível</Text>
                <Text style={[styles.levelValue, { color: levelColor }]}>
                  {level?.name ?? 'Sem nível'}
                </Text>
              </View>
              <Ionicons name="sparkles-outline" size={26} color={levelColor} />
            </View>

            <View style={styles.pointsRow}>
              <Text style={styles.pointsValue}>{points}</Text>
              <Text style={styles.pointsLabel}>pontos disponíveis</Text>
            </View>

            <View style={styles.progressTrack}>
              <View
                style={[
                  styles.progressFill,
                  { width: `${progress * 100}%`, backgroundColor: levelColor },
                ]}
              />
            </View>

            <Text style={styles.progressText}>
              {nextLevel ? (
                <>
                  {pointsToNext} ponto(s) para o nível{' '}
                  <Text style={[styles.nextLevelName, { color: nextLevel.color }]}>
                    {nextLevel.name}
                  </Text>
                  .
                </>
              ) : (
                'Você está no último nível. Parabéns!'
              )}
            </Text>

            <View style={styles.statsRow}>
              <View style={styles.statItem}>
                <Text style={styles.statValue}>{completed}</Text>
                <Text style={styles.statLabel}>Atendimentos concluídos</Text>
              </View>
              <View style={styles.statItem}>
                <Text style={styles.statValue}>{totalEarned}</Text>
                <Text style={styles.statLabel}>Pontos conquistados</Text>
              </View>
            </View>

            <Text style={styles.hint}>
              Cada procedimento elegível vale 1 ponto = R$ 1,00. Pacotes promocionais
              não geram pontos. Seus pontos não têm validade e o nível nunca diminui.
            </Text>

            {loyaltyEnabled ? (
              <Button
                title="Agendar e usar pontos"
                variant="secondary"
                onPress={() => router.push('/client/booking' as never)}
              />
            ) : (
              <Text style={styles.hint}>A fidelidade está desativada no momento.</Text>
            )}
          </Card>

          <Card style={styles.card}>
            <View style={styles.cardHeader}>
              <Ionicons name="information-circle-outline" size={22} color={colors.primary} />
              <Text style={styles.cardTitle}>Como usar seus pontos</Text>
            </View>
            <Text style={styles.hint}>
              Na tela de agendamento, no passo de confirmação, marque “Quero usar
              pontos”, informe de 1 a 20 pontos e o desconto aparecerá no total.
              Pacotes promocionais não aceitam desconto; em agendamento misto, ele
              incide apenas sobre os serviços elegíveis.
            </Text>
            <Pressable
              onPress={() => router.push('/client/loyalty-terms' as never)}
              style={styles.termsRow}
            >
              <Ionicons name="document-text-outline" size={18} color={colors.primary} />
              <Text style={styles.termsText}>
                {termsAccepted ? 'Regras da fidelidade (aceitas ✓)' : 'Ver e aceitar as regras da fidelidade'}
              </Text>
              <Ionicons name="chevron-forward" size={16} color={colors.primary} />
            </Pressable>
          </Card>

          <Card style={styles.card}>
            <View style={styles.cardHeader}>
              <Ionicons name="medkit-outline" size={22} color={colors.primary} />
              <Text style={styles.cardTitle}>Ficha de anamnese</Text>
              {!editing && anamnesis ? (
                <Pressable onPress={() => setEditing(true)} style={styles.editButton}>
                  <Ionicons name="pencil-outline" size={18} color={colors.primary} />
                </Pressable>
              ) : null}
            </View>

            {!anamnesis && !editing ? (
              <Text style={styles.emptyText}>
                Preencha sua ficha de saúde para um atendimento mais seguro.
              </Text>
            ) : null}

            {editing ? (
              <View style={styles.form}>
                <SwitchRow
                  label="Usa ácidos"
                  description="Produtos com ácidos (AHA, BHA, retinol, etc.)."
                  value={draft.uses_acids}
                  onValueChange={(value) => setDraft((current) => ({ ...current, uses_acids: value }))}
                />
                <SwitchRow
                  label="Gestante"
                  value={draft.is_pregnant}
                  onValueChange={(value) => setDraft((current) => ({ ...current, is_pregnant: value }))}
                />
                <TextField
                  label="Alergias"
                  value={draft.allergies}
                  onChangeText={(value) => setDraft((current) => ({ ...current, allergies: value }))}
                  placeholder="Nenhuma"
                  multiline
                />
                <TextField
                  label="Observações de pele"
                  value={draft.skin_observations}
                  onChangeText={(value) =>
                    setDraft((current) => ({ ...current, skin_observations: value }))
                  }
                  placeholder="Sensibilidade, manchas, etc."
                  multiline
                />
                <View style={styles.formActions}>
                  {anamnesis ? (
                    <Button
                      title="Cancelar"
                      variant="ghost"
                      disabled={saving}
                      onPress={() => {
                        setEditing(false);
                        setDraft({
                          uses_acids: anamnesis.uses_acids,
                          allergies: anamnesis.allergies ?? '',
                          is_pregnant: anamnesis.is_pregnant,
                          skin_observations: anamnesis.skin_observations ?? '',
                        });
                      }}
                    />
                  ) : null}
                  <Button
                    title="Salvar ficha"
                    loading={saving}
                    disabled={saving}
                    onPress={() => void handleSave()}
                  />
                </View>
              </View>
            ) : anamnesis ? (
              <View style={styles.anamnesisView}>
                <View style={styles.anamnesisRow}>
                  <Text style={styles.anamnesisLabel}>Ácidos</Text>
                  <Text style={styles.anamnesisValue}>{anamnesis.uses_acids ? 'Sim' : 'Não'}</Text>
                </View>
                <View style={styles.anamnesisRow}>
                  <Text style={styles.anamnesisLabel}>Gestante</Text>
                  <Text style={styles.anamnesisValue}>{anamnesis.is_pregnant ? 'Sim' : 'Não'}</Text>
                </View>
                <View style={styles.anamnesisRow}>
                  <Text style={styles.anamnesisLabel}>Alergias</Text>
                  <Text style={styles.anamnesisValue}>{anamnesis.allergies || 'Nenhuma'}</Text>
                </View>
                <View style={styles.anamnesisRow}>
                  <Text style={styles.anamnesisLabel}>Observações</Text>
                  <Text style={styles.anamnesisValue}>{anamnesis.skin_observations || 'Nenhuma'}</Text>
                </View>
              </View>
            ) : null}
          </Card>
        </>
      )}

      <AlertDialog
        visible={successDialog.open}
        title="Tudo certo!"
        message={successDialog.message}
        onClose={() => setSuccessDialog({ open: false, message: '' })}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    gap: spacing.xs,
    marginBottom: spacing.lg,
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
  loading: {
    alignItems: 'center',
    paddingVertical: spacing.xxl,
  },
  card: {
    gap: spacing.md,
    marginBottom: spacing.lg,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  cardTitle: {
    flex: 1,
    fontSize: fontSize.md,
    fontWeight: '700',
    color: colors.text,
  },
  levelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceMuted,
  },
  levelLabel: {
    fontSize: fontSize.xs,
    color: colors.textMuted,
  },
  levelValue: {
    fontSize: fontSize.md,
    fontWeight: '700',
    color: colors.accentDark,
  },
  nextLevelName: {
    fontWeight: '700',
  },
  termsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  termsText: {
    flex: 1,
    fontSize: fontSize.sm,
    fontWeight: '600',
    color: colors.primary,
  },
  editButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceMuted,
  },
  pointsRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: spacing.sm,
  },
  pointsValue: {
    fontSize: 44,
    fontWeight: '700',
    color: colors.accentDark,
  },
  pointsLabel: {
    fontSize: fontSize.md,
    color: colors.textMuted,
    fontWeight: '600',
  },
  progressTrack: {
    height: 8,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceMuted,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: radius.pill,
    backgroundColor: colors.accent,
  },
  progressText: {
    fontSize: fontSize.sm,
    color: colors.textMuted,
  },
  statsRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  statItem: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
    padding: spacing.sm,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceMuted,
  },
  statValue: {
    fontSize: fontSize.lg,
    fontWeight: '700',
    color: colors.text,
  },
  statLabel: {
    fontSize: fontSize.xs,
    color: colors.textMuted,
    textAlign: 'center',
  },
  hint: {
    fontSize: fontSize.xs,
    color: colors.textMuted,
    lineHeight: 16,
  },
  form: {
    gap: spacing.md,
  },
  formActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: spacing.sm,
  },
  anamnesisView: {
    gap: spacing.sm,
  },
  anamnesisRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.md,
    paddingVertical: spacing.xs,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  anamnesisLabel: {
    fontSize: fontSize.sm,
    fontWeight: '600',
    color: colors.textMuted,
  },
  anamnesisValue: {
    flex: 1,
    fontSize: fontSize.sm,
    color: colors.text,
    textAlign: 'right',
  },
  emptyText: {
    fontSize: fontSize.sm,
    color: colors.textMuted,
    fontStyle: 'italic',
  },
  redemptionList: {
    gap: spacing.sm,
  },
  redemptionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  redemptionInfo: {
    flex: 1,
    gap: 2,
  },
  redemptionDescription: {
    fontSize: fontSize.sm,
    fontWeight: '600',
    color: colors.text,
  },
  redemptionMeta: {
    fontSize: fontSize.xs,
    color: colors.textMuted,
  },
});
