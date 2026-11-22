import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { AdminHeader, HeaderIconButton } from '@/components/ui/AdminHeader';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorBanner } from '@/components/ui/ErrorBanner';
import { ModalSheet } from '@/components/ui/ModalSheet';
import { Screen } from '@/components/ui/Screen';
import { TextField } from '@/components/ui/TextField';
import { colors, fontSize, radius, spacing } from '@/constants/theme';
import { deleteLoyaltyLevel, getLoyaltyLevels, saveLoyaltyLevel } from '@/services/manager';
import { getErrorMessage } from '@/utils/errors';
import type { LoyaltyLevel } from '@/utils/loyalty';

interface Draft {
  name: string;
  min: string;
  max: string;
  color: string;
  softColor: string;
}

const EMPTY_DRAFT: Draft = {
  name: '',
  min: '',
  max: '',
  color: '#8E6BB1',
  softColor: '#EADEF6',
};

const HEX_COLOR = /^#[0-9A-Fa-f]{6}$/;

function formatRange(level: LoyaltyLevel): string {
  return level.max === null
    ? `A partir de ${level.min} pontos`
    : `${level.min} a ${level.max} pontos`;
}

function toDraft(level: LoyaltyLevel): Draft {
  return {
    name: level.name,
    min: String(level.min),
    max: level.max === null ? '' : String(level.max),
    color: level.color,
    softColor: level.softColor,
  };
}

export default function ManagerLevelsScreen() {
  const router = useRouter();
  const [levels, setLevels] = useState<LoyaltyLevel[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [modalVisible, setModalVisible] = useState(false);
  const [editing, setEditing] = useState<LoyaltyLevel | null>(null);
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState<LoyaltyLevel | null>(null);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      setLevels(await getLoyaltyLevels());
    } catch (reason) {
      setError(getErrorMessage(reason));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  function openNew() {
    setEditing(null);
    setDraft(EMPTY_DRAFT);
    setFieldError(null);
    setSuccess(null);
    setModalVisible(true);
  }

  function openEdit(level: LoyaltyLevel) {
    setEditing(level);
    setDraft(toDraft(level));
    setFieldError(null);
    setSuccess(null);
    setModalVisible(true);
  }

  async function handleSave() {
    if (saving) return;

    const name = draft.name.trim();
    const min = Number(draft.min);
    const max = draft.max.trim() === '' ? null : Number(draft.max);

    if (!name) {
      setFieldError('Informe o nome do nível.');
      return;
    }
    if (!Number.isInteger(min) || min < 1) {
      setFieldError('A faixa inicial deve ser um número inteiro maior que zero.');
      return;
    }
    if (max !== null && (!Number.isInteger(max) || max < min)) {
      setFieldError('A faixa final deve ser maior ou igual à inicial.');
      return;
    }
    if (!HEX_COLOR.test(draft.color) || !HEX_COLOR.test(draft.softColor)) {
      setFieldError('Use cores no formato #RRGGBB.');
      return;
    }

    setSaving(true);
    setFieldError(null);
    setError(null);

    try {
      await saveLoyaltyLevel({
        minPoints: min,
        maxPoints: max,
        name,
        color: draft.color.toUpperCase(),
        softColor: draft.softColor.toUpperCase(),
        nextMin: null, // recalculado automaticamente no banco
      });
      setModalVisible(false);
      setSuccess(`Nível ${name} salvo com sucesso.`);
      await load();
    } catch (reason) {
      setFieldError(getErrorMessage(reason));
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!deleting || saving) return;

    setSaving(true);
    setError(null);
    try {
      await deleteLoyaltyLevel(deleting.min);
      setSuccess(`Nível ${deleting.name} removido.`);
      setDeleting(null);
      await load();
    } catch (reason) {
      setError(getErrorMessage(reason));
      setDeleting(null);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Screen scroll>
      <AdminHeader
        title="Níveis do ranking"
        subtitle="Nome, faixa de pontos e cores usados no cartão fidelidade."
        right={
          <>
            <HeaderIconButton
              icon="add-outline"
              accessibilityLabel="Novo nível"
              onPress={openNew}
            />
            <HeaderIconButton
              icon="arrow-back-outline"
              accessibilityLabel="Voltar ao hub do Manager"
              onPress={() => router.back()}
            />
          </>
        }
      />

      {success ? <ErrorBanner message={success} tone="info" /> : null}
      {error ? <ErrorBanner message={error} onRetry={() => void load()} /> : null}

      <Card style={styles.tip}>
        <Text style={styles.tipText}>
          As alterações valem para todos os dispositivos na próxima abertura do app. O próximo
          nível é recalculado automaticamente.
        </Text>
      </Card>

      {loading ? (
        <View style={styles.loading}>
          <ActivityIndicator color={colors.primary} />
        </View>
      ) : levels.length === 0 ? (
        <EmptyState
          icon="trophy-outline"
          title="Nenhum nível configurado"
          description="Crie o primeiro nível para exibir o ranking."
          actionLabel="Novo nível"
          onAction={openNew}
        />
      ) : (
        <View style={styles.list}>
          {levels.map((level) => (
            <Card key={level.min} style={styles.levelCard}>
              <View
                style={[
                  styles.swatch,
                  { backgroundColor: level.softColor, borderColor: level.color },
                ]}
              >
                <Ionicons name="sparkles-outline" size={22} color={level.color} />
              </View>
              <View style={styles.levelText}>
                <Text style={[styles.levelName, { color: level.color }]}>{level.name}</Text>
                <Text style={styles.levelRange}>{formatRange(level)}</Text>
                <View style={styles.colorRow}>
                  <View style={[styles.colorChip, { backgroundColor: level.color }]} />
                  <Text style={styles.colorLabel}>{level.color}</Text>
                  <View style={[styles.colorChip, { backgroundColor: level.softColor }]} />
                  <Text style={styles.colorLabel}>{level.softColor}</Text>
                </View>
              </View>
              <View style={styles.actions}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Editar nível ${level.name}`}
                  onPress={() => openEdit(level)}
                  style={({ pressed }) => [styles.actionButton, pressed && styles.pressed]}
                >
                  <Ionicons name="create-outline" size={18} color={colors.primary} />
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Excluir nível ${level.name}`}
                  onPress={() => {
                    setSuccess(null);
                    setDeleting(level);
                  }}
                  style={({ pressed }) => [styles.actionButton, pressed && styles.pressed]}
                >
                  <Ionicons name="trash-outline" size={18} color={colors.danger} />
                </Pressable>
              </View>
            </Card>
          ))}
        </View>
      )}

      <ModalSheet
        visible={modalVisible}
        title={editing ? 'Editar nível' : 'Novo nível'}
        subtitle="A faixa é calculada pelo total de pontos conquistados."
        onClose={() => setModalVisible(false)}
        footer={
          <>
            <Button title="Salvar nível" loading={saving} disabled={saving} onPress={() => void handleSave()} />
            <Button title="Cancelar" variant="ghost" disabled={saving} onPress={() => setModalVisible(false)} />
          </>
        }
      >
        {fieldError ? <ErrorBanner message={fieldError} /> : null}
        <View style={styles.form}>
          <TextField
            label="Nome do nível"
            value={draft.name}
            onChangeText={(value) => setDraft((current) => ({ ...current, name: value }))}
            placeholder="Ex.: Bronze"
          />
          <TextField
            label="Faixa inicial (pontos)"
            value={draft.min}
            onChangeText={(value) =>
              setDraft((current) => ({ ...current, min: value.replace(/\D/g, '').slice(0, 6) }))
            }
            placeholder="1"
            keyboardType="number-pad"
          />
          <TextField
            label="Faixa final (pontos)"
            value={draft.max}
            onChangeText={(value) =>
              setDraft((current) => ({ ...current, max: value.replace(/\D/g, '').slice(0, 6) }))
            }
            placeholder="Vazio = sem limite"
            keyboardType="number-pad"
            hint="Deixe em branco para o último nível."
          />
          <TextField
            label="Cor principal (#RRGGBB)"
            value={draft.color}
            onChangeText={(value) => setDraft((current) => ({ ...current, color: value }))}
            placeholder="#A97142"
            autoCapitalize="none"
            autoCorrect={false}
          />
          <TextField
            label="Cor de fundo (#RRGGBB)"
            value={draft.softColor}
            onChangeText={(value) => setDraft((current) => ({ ...current, softColor: value }))}
            placeholder="#F4E7DC"
            autoCapitalize="none"
            autoCorrect={false}
          />
        </View>
      </ModalSheet>

      <ConfirmDialog
        visible={deleting !== null}
        title="Remover nível"
        message={
          deleting
            ? `Remover o nível ${deleting.name}? As faixas dos demais níveis serão recalculadas.`
            : ''
        }
        confirmLabel="Remover"
        tone="danger"
        loading={saving}
        onConfirm={() => void handleDelete()}
        onClose={() => setDeleting(null)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  loading: {
    padding: spacing.xxxl,
    alignItems: 'center',
  },
  tip: {
    backgroundColor: colors.primaryLight,
    marginBottom: spacing.md,
  },
  tipText: {
    fontSize: fontSize.xs,
    color: colors.primaryDark,
    lineHeight: 17,
  },
  list: {
    gap: spacing.md,
  },
  levelCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  swatch: {
    width: 46,
    height: 46,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  levelText: {
    flex: 1,
    gap: 3,
  },
  levelName: {
    fontSize: fontSize.md,
    fontWeight: '700',
  },
  levelRange: {
    fontSize: fontSize.xs,
    color: colors.textMuted,
  },
  colorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    marginTop: spacing.xs,
    flexWrap: 'wrap',
  },
  colorChip: {
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 1,
    borderColor: colors.border,
  },
  colorLabel: {
    fontSize: 10,
    color: colors.textMuted,
    marginRight: spacing.sm,
  },
  actions: {
    gap: spacing.sm,
  },
  actionButton: {
    width: 34,
    height: 34,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceMuted,
  },
  pressed: {
    opacity: 0.7,
  },
  form: {
    gap: spacing.md,
  },
});
