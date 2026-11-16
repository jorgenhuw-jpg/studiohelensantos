import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ErrorBanner } from '@/components/ui/ErrorBanner';
import { Screen } from '@/components/ui/Screen';
import { SwitchRow } from '@/components/ui/SwitchRow';
import { TextField } from '@/components/ui/TextField';
import { colors, fontSize, radius, spacing } from '@/constants/theme';
import { getMyAnamnesis, getMyLoyalty, saveMyAnamnesis } from '@/services/client';
import { getErrorMessage } from '@/utils/errors';
import type { Anamnesis, LoyaltyCard } from '@/types/database';

export default function ClientLoyaltyScreen() {
  const [loyalty, setLoyalty] = useState<LoyaltyCard | null>(null);
  const [anamnesis, setAnamnesis] = useState<Anamnesis | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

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
      const [card, ficha] = await Promise.all([getMyLoyalty(), getMyAnamnesis()]);
      setLoyalty(card);
      setAnamnesis(ficha);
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

  useEffect(() => {
    if (!success) return;
    const timeout = setTimeout(() => setSuccess(null), 3000);
    return () => clearTimeout(timeout);
  }, [success]);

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
      setSuccess('Ficha de anamnese salva.');
    } catch (saveError) {
      setError(getErrorMessage(saveError));
    } finally {
      setSaving(false);
    }
  }

  const points = loyalty?.points ?? 0;
  const completed = loyalty?.total_completed ?? 0;
  const milestone = Math.max(5, Math.ceil((points + 1) / 5) * 5);
  const progress = Math.min(1, points / milestone);

  return (
    <Screen scroll>
      <View style={styles.header}>
        <Text style={styles.eyebrow}>STUDIO HELEN SANTOS</Text>
        <Text style={styles.title}>Fidelidade e anamnese</Text>
        <Text style={styles.subtitle}>Seus pontos e sua ficha de saúde.</Text>
      </View>

      {success ? <ErrorBanner message={success} tone="info" /> : null}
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

            <View style={styles.pointsRow}>
              <Text style={styles.pointsValue}>{points}</Text>
              <Text style={styles.pointsLabel}>pontos</Text>
            </View>

            <View style={styles.progressTrack}>
              <View style={[styles.progressFill, { width: `${progress * 100}%` }]} />
            </View>

            <Text style={styles.progressText}>
              {points >= milestone
                ? 'Você atingiu um novo nível! Fale com o salão.'
                : `${milestone - points} ponto(s) para o próximo nível.`}
            </Text>

            <View style={styles.statsRow}>
              <View style={styles.statItem}>
                <Text style={styles.statValue}>{completed}</Text>
                <Text style={styles.statLabel}>Atendimentos concluídos</Text>
              </View>
              <View style={styles.statItem}>
                <Text style={styles.statValue}>{points}</Text>
                <Text style={styles.statLabel}>Pontos acumulados</Text>
              </View>
            </View>

            <Text style={styles.hint}>
              Cada atendimento concluído credita 1 ponto. Pontos podem ser trocados
              por benefícios no salão — pergunte na recepção.
            </Text>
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
});
