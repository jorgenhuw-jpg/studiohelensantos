import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { AdminHeader } from '@/components/ui/AdminHeader';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorBanner } from '@/components/ui/ErrorBanner';
import { ModalSheet } from '@/components/ui/ModalSheet';
import { Screen } from '@/components/ui/Screen';
import { TextField } from '@/components/ui/TextField';
import { colors, fontSize, radius, spacing } from '@/constants/theme';
import {
  countCategoryServices,
  createCategory,
  deleteCategory,
  listCategories,
  updateCategory,
} from '@/services/categories';
import type { ServiceCategoryRow } from '@/types/database';
import { getErrorMessage } from '@/utils/errors';

interface Draft {
  name: string;
  sortOrder: string;
  isActive: boolean;
}

const EMPTY_DRAFT: Draft = { name: '', sortOrder: '0', isActive: true };

function toDraft(category: ServiceCategoryRow): Draft {
  return {
    name: category.name,
    sortOrder: String(category.sort_order),
    isActive: category.is_active,
  };
}

export default function AdminCategoriesScreen() {
  const [categories, setCategories] = useState<ServiceCategoryRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [modalVisible, setModalVisible] = useState(false);
  const [editing, setEditing] = useState<ServiceCategoryRow | null>(null);
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [deleting, setDeleting] = useState<ServiceCategoryRow | null>(null);
  const [deleteCount, setDeleteCount] = useState<number | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      setCategories(await listCategories({ includeInactive: true }));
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
    setDraft({ ...EMPTY_DRAFT, sortOrder: String(categories.length) });
    setFieldError(null);
    setSuccess(null);
    setModalVisible(true);
  }

  function openEdit(category: ServiceCategoryRow) {
    setEditing(category);
    setDraft(toDraft(category));
    setFieldError(null);
    setSuccess(null);
    setModalVisible(true);
  }

  async function handleSave() {
    if (saving) return;

    const name = draft.name.trim();
    const sortOrder = Number(draft.sortOrder);

    if (name.length < 2) {
      setFieldError('Informe o nome da categoria (pelo menos 2 caracteres).');
      return;
    }
    if (!Number.isInteger(sortOrder) || sortOrder < 0 || sortOrder > 9999) {
      setFieldError('A ordem deve ser um número inteiro entre 0 e 9999.');
      return;
    }

    setSaving(true);
    setFieldError(null);
    setError(null);

    try {
      const input = { name, sortOrder, isActive: draft.isActive };
      if (editing) {
        await updateCategory(editing.id, input);
        setSuccess(`Categoria ${name} atualizada.`);
      } else {
        await createCategory(input);
        setSuccess(`Categoria ${name} criada.`);
      }
      setModalVisible(false);
      await load();
    } catch (reason) {
      setFieldError(getErrorMessage(reason));
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(category: ServiceCategoryRow) {
    setError(null);
    setSuccess(null);
    try {
      await updateCategory(category.id, {
        name: category.name,
        sortOrder: category.sort_order,
        isActive: !category.is_active,
      });
      setSuccess(
        category.is_active
          ? `Categoria ${category.name} desativada.`
          : `Categoria ${category.name} ativada.`,
      );
      await load();
    } catch (reason) {
      setError(getErrorMessage(reason));
    }
  }

  async function openDelete(category: ServiceCategoryRow) {
    setSuccess(null);
    setDeleting(category);
    setDeleteCount(null);
    setDeleteLoading(true);
    try {
      setDeleteCount(await countCategoryServices(category.name));
    } catch (reason) {
      setError(getErrorMessage(reason));
      setDeleting(null);
    } finally {
      setDeleteLoading(false);
    }
  }

  async function handleDelete() {
    if (!deleting || saving || deleteLoading || deleteCount === null || deleteCount > 0) return;

    setSaving(true);
    setError(null);
    try {
      await deleteCategory(deleting.id);
      setSuccess(`Categoria ${deleting.name} excluída.`);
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
        title="Categorias"
        subtitle="Organize serviços e pacotes promocionais por categoria."
        right={
          <Button
            title="Nova"
            size="md"
            leftIcon={<Ionicons name="add" size={18} color={colors.white} />}
            onPress={openNew}
            style={styles.newButton}
          />
        }
      />

      {success ? <ErrorBanner message={success} tone="info" /> : null}
      {error ? <ErrorBanner message={error} onRetry={() => void load()} /> : null}

      <Card style={styles.tip}>
        <Text style={styles.tipText}>
          Categorias inativas continuam válidas para serviços já cadastrados, mas não aparecem nos
          seletores novos. Para excluir, antes mova ou remova os serviços da categoria.
        </Text>
      </Card>

      {loading ? (
        <View style={styles.loading}>
          <ActivityIndicator color={colors.primary} />
        </View>
      ) : categories.length === 0 ? (
        <EmptyState
          icon="folder-open-outline"
          title="Nenhuma categoria"
          description="Crie a primeira categoria para organizar os serviços."
          actionLabel="Nova categoria"
          onAction={openNew}
        />
      ) : (
        <View style={styles.list}>
          {categories.map((category) => (
            <Card key={category.id} style={styles.categoryCard}>
              <View style={styles.categoryText}>
                <Text style={styles.categoryName}>{category.name}</Text>
                <Text style={styles.categoryMeta}>
                  Ordem {category.sort_order} · {category.is_active ? 'Ativa' : 'Inativa'}
                </Text>
              </View>
              <View style={styles.actions}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Editar categoria ${category.name}`}
                  onPress={() => openEdit(category)}
                  style={({ pressed }) => [styles.actionButton, pressed && styles.pressed]}
                >
                  <Ionicons name="create-outline" size={18} color={colors.primary} />
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={
                    category.is_active
                      ? `Desativar categoria ${category.name}`
                      : `Ativar categoria ${category.name}`
                  }
                  onPress={() => void toggleActive(category)}
                  style={({ pressed }) => [styles.actionButton, pressed && styles.pressed]}
                >
                  <Ionicons
                    name={category.is_active ? 'eye-off-outline' : 'eye-outline'}
                    size={18}
                    color={colors.textMuted}
                  />
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Excluir categoria ${category.name}`}
                  onPress={() => void openDelete(category)}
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
        title={editing ? 'Editar categoria' : 'Nova categoria'}
        subtitle="O nome aparece no cadastro de serviços e no agendamento."
        onClose={() => setModalVisible(false)}
        footer={
          <>
            <Button
              title="Salvar categoria"
              loading={saving}
              disabled={saving}
              onPress={() => void handleSave()}
            />
            <Button
              title="Cancelar"
              variant="ghost"
              disabled={saving}
              onPress={() => setModalVisible(false)}
            />
          </>
        }
      >
        {fieldError ? <ErrorBanner message={fieldError} /> : null}
        <View style={styles.form}>
          <TextField
            label="Nome da categoria"
            value={draft.name}
            onChangeText={(value) => setDraft((current) => ({ ...current, name: value }))}
            placeholder="Ex.: Depilação"
            autoCapitalize="words"
          />
          <TextField
            label="Ordem de exibição"
            value={draft.sortOrder}
            onChangeText={(value) =>
              setDraft((current) => ({ ...current, sortOrder: value.replace(/\D/g, '').slice(0, 4) }))
            }
            placeholder="0"
            keyboardType="number-pad"
            hint="Menores valores aparecem primeiro."
          />
          <Pressable
            accessibilityRole="checkbox"
            accessibilityState={{ checked: draft.isActive }}
            onPress={() =>
              setDraft((current) => ({ ...current, isActive: !current.isActive }))
            }
            style={styles.checkRow}
          >
            <Ionicons
              name={draft.isActive ? 'checkbox' : 'square-outline'}
              size={22}
              color={colors.primary}
            />
            <Text style={styles.checkLabel}>Categoria ativa</Text>
          </Pressable>
        </View>
      </ModalSheet>

      <ConfirmDialog
        visible={deleting !== null}
        title="Excluir categoria"
        message={
          deleting
            ? deleteLoading
              ? 'Verificando serviços vinculados...'
              : deleteCount === null
                ? ''
                : deleteCount > 0
                  ? `A categoria ${deleting.name} possui ${deleteCount} serviço(s). Mova ou remova esses serviços antes de excluí-la.`
                  : `Excluir a categoria ${deleting.name}?`
            : ''
        }
        confirmLabel="Excluir"
        tone="danger"
        loading={saving || deleteLoading}
        onConfirm={() => void handleDelete()}
        onClose={() => setDeleting(null)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  newButton: {
    marginLeft: spacing.sm,
  },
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
  categoryCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  categoryText: {
    flex: 1,
    gap: 3,
  },
  categoryName: {
    fontSize: fontSize.md,
    fontWeight: '700',
  },
  categoryMeta: {
    fontSize: fontSize.xs,
    color: colors.textMuted,
  },
  actions: {
    flexDirection: 'row',
    gap: spacing.xs,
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
  checkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  checkLabel: {
    fontSize: fontSize.sm,
    color: colors.text,
  },
});
