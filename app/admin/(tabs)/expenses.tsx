import { Ionicons } from '@expo/vector-icons';
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { AdminHeader } from '@/components/ui/AdminHeader';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Chip } from '@/components/ui/Chip';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorBanner } from '@/components/ui/ErrorBanner';
import { ModalSheet } from '@/components/ui/ModalSheet';
import { Screen } from '@/components/ui/Screen';
import { TextField } from '@/components/ui/TextField';
import { colors, fontSize, radius, spacing } from '@/constants/theme';
import { EXPENSE_CATEGORIES, PAYMENT_METHODS } from '@/constants/business';
import {
  createExpense,
  deleteExpense,
  listExpenses,
  updateExpense,
} from '@/services/expenses';
import { buildExpensePayload, type ExpenseFormValues } from '@/utils/expense';
import { FormValidationError } from '@/utils/validation';
import { formatCurrencyBRL, formatCurrencyInput, sanitizeCurrencyInput, numberToCurrencyInput, currencyInputToNumber } from '@/utils/currency';
import { formatIsoToBr, monthRange, shiftDateIso } from '@/utils/date';
import { getErrorMessage } from '@/utils/errors';
import type { Expense, ExpenseCategory } from '@/types/database';

const emptyForm: ExpenseFormValues = {
  description: '',
  category: 'Insumos',
  amount: '',
  date: '',
  paymentMethod: '',
};

export default function AdminExpensesScreen() {
  const [referenceDate, setReferenceDate] = useState(new Date().toISOString().slice(0, 10));
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Expense | null>(null);
  const [form, setForm] = useState<ExpenseFormValues>(emptyForm);
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<keyof ExpenseFormValues, string>>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<Expense | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);

  const monthRef = referenceDate.slice(0, 7);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const list = await listExpenses(monthRef);
      setExpenses(list);
    } catch (loadError) {
      setError(getErrorMessage(loadError));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, [monthRef]);

  useEffect(() => {
    if (!success) return;
    const timeout = setTimeout(() => setSuccess(null), 3000);
    return () => clearTimeout(timeout);
  }, [success]);

  const total = expenses.reduce((sum, expense) => sum + Number(expense.amount), 0);

  const monthLabel = new Date(`${monthRef}-01T12:00:00Z`).toLocaleDateString('pt-BR', {
    month: 'long',
    year: 'numeric',
  });

  function openCreate() {
    setEditing(null);
    setForm({ ...emptyForm, date: formatIsoToBr(new Date().toISOString().slice(0, 10)) });
    setFieldErrors({});
    setFormError(null);
    setModalOpen(true);
  }

  function openEdit(expense: Expense) {
    setEditing(expense);
    setForm({
      description: expense.description,
      category: expense.category as ExpenseCategory,
      amount: formatCurrencyInput(String(Math.round(Number(expense.amount) * 100))),
      date: formatIsoToBr(expense.expense_date),
      paymentMethod: expense.payment_method ?? '',
    });
    setFieldErrors({});
    setFormError(null);
    setModalOpen(true);
  }

  async function handleSave() {
    if (saving) return;

    setFieldErrors({});
    setFormError(null);

    let payload;
    try {
      payload = buildExpensePayload(form);
    } catch (validationError) {
      if (validationError instanceof FormValidationError) {
        setFieldErrors({ [validationError.field]: validationError.message });
        return;
      }
      setFormError(getErrorMessage(validationError));
      return;
    }

    setSaving(true);
    try {
      if (editing) {
        await updateExpense(editing.id, payload);
        setSuccess('Despesa atualizada.');
      } else {
        await createExpense(payload);
        setSuccess('Despesa lançada.');
      }
      setModalOpen(false);
      await load();
    } catch (saveError) {
      setFormError(getErrorMessage(saveError));
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setDeleteLoading(true);
    try {
      await deleteExpense(deleteTarget.id);
      setSuccess('Despesa excluída.');
      setDeleteTarget(null);
      await load();
    } catch (deleteError) {
      setError(getErrorMessage(deleteError));
      setDeleteTarget(null);
    } finally {
      setDeleteLoading(false);
    }
  }

  return (
    <Screen scroll>
      <AdminHeader
        title="Despesas"
        subtitle={`${expenses.length} lançamentos · ${formatCurrencyBRL(total)} no mês`}
        right={
          <Button
            title="Nova"
            size="md"
            leftIcon={<Ionicons name="add" size={18} color={colors.white} />}
            onPress={openCreate}
            style={styles.newButton}
          />
        }
      />

      {success ? <ErrorBanner message={success} tone="info" /> : null}
      {error ? <ErrorBanner message={error} onRetry={() => void load()} /> : null}

      <View style={styles.monthNav}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Mês anterior"
          onPress={() => setReferenceDate(shiftDateIso(referenceDate, -30))}
          style={styles.monthNavButton}
        >
          <Ionicons name="chevron-back" size={20} color={colors.primary} />
        </Pressable>
        <Text style={styles.monthLabel}>{monthLabel}</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Próximo mês"
          onPress={() => setReferenceDate(shiftDateIso(referenceDate, 30))}
          style={styles.monthNavButton}
        >
          <Ionicons name="chevron-forward" size={20} color={colors.primary} />
        </Pressable>
      </View>

      {loading ? (
        <View style={styles.loading}>
          <ActivityIndicator color={colors.primary} />
        </View>
      ) : expenses.length === 0 ? (
        <EmptyState
          icon="wallet-outline"
          title="Nenhuma despesa"
          description="Lance os gastos do salão para acompanhar a lucratividade."
          actionLabel="Nova despesa"
          onAction={openCreate}
        />
      ) : (
        <View style={styles.list}>
          {expenses.map((expense) => (
            <Card key={expense.id} style={styles.expenseCard} onPress={() => openEdit(expense)}>
              <View style={styles.expenseHeader}>
                <View style={styles.expenseInfo}>
                  <Text style={styles.expenseDescription} numberOfLines={1}>
                    {expense.description}
                  </Text>
                  <Text style={styles.expenseDate}>{formatIsoToBr(expense.expense_date)}</Text>
                </View>
                <Text style={styles.expenseAmount}>{formatCurrencyBRL(expense.amount)}</Text>
              </View>

              <View style={styles.expenseMeta}>
                <Badge label={expense.category} tone="primary" />
                {expense.payment_method ? (
                  <Text style={styles.expensePayment}>{expense.payment_method}</Text>
                ) : null}
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Excluir despesa"
                  onPress={() => setDeleteTarget(expense)}
                  style={styles.deleteButton}
                >
                  <Ionicons name="trash-outline" size={16} color={colors.danger} />
                </Pressable>
              </View>
            </Card>
          ))}
        </View>
      )}

      <ModalSheet
        visible={modalOpen}
        title={editing ? 'Editar despesa' : 'Nova despesa'}
        subtitle="Lance os gastos do salão."
        onClose={() => setModalOpen(false)}
        footer={
          <Button
            title="Salvar"
            size="lg"
            loading={saving}
            disabled={saving}
            onPress={() => void handleSave()}
          />
        }
      >
        {formError ? <ErrorBanner message={formError} /> : null}

        <TextField
          label="Descrição"
          value={form.description}
          onChangeText={(value) => {
            setForm((current) => ({ ...current, description: value }));
            setFieldErrors((current) => ({ ...current, description: undefined }));
          }}
          placeholder="Ex.: cera depilatória"
          autoCapitalize="sentences"
          error={fieldErrors.description}
          required
        />

        <View style={styles.formSection}>
          <Text style={styles.formLabel}>Categoria</Text>
          <View style={styles.chipRow}>
            {EXPENSE_CATEGORIES.map((category) => (
              <Chip
                key={category}
                label={category}
                selected={form.category === category}
                onPress={() => setForm((current) => ({ ...current, category }))}
                size="md"
              />
            ))}
          </View>
          {fieldErrors.category ? <Text style={styles.fieldError}>{fieldErrors.category}</Text> : null}
        </View>

        <View style={styles.formRow}>
          <View style={styles.formField}>
            <TextField
              label="Valor (R$)"
              value={form.amount}
              onChangeText={(value) => {
                setForm((current) => ({ ...current, amount: sanitizeCurrencyInput(value) }));
                setFieldErrors((current) => ({ ...current, amount: undefined }));
              }}
              onBlur={() => {
                setForm((current) => ({
                  ...current,
                  amount: numberToCurrencyInput(currencyInputToNumber(current.amount)),
                }));
              }}
              placeholder="0,00"
              keyboardType="number-pad"
              leftIcon="cash-outline"
              error={fieldErrors.amount}
              required
            />
          </View>
          <View style={styles.formField}>
            <TextField
              label="Data (dd/mm/aaaa)"
              value={form.date}
              onChangeText={(value) => {
                setForm((current) => ({ ...current, date: value }));
                setFieldErrors((current) => ({ ...current, date: undefined }));
              }}
              placeholder="16/11/2026"
              keyboardType="number-pad"
              leftIcon="calendar-outline"
              maxLength={10}
              error={fieldErrors.date}
              required
            />
          </View>
        </View>

        <View style={styles.formSection}>
          <Text style={styles.formLabel}>Forma de pagamento (opcional)</Text>
          <View style={styles.chipRow}>
            {PAYMENT_METHODS.map((method) => (
              <Chip
                key={method}
                label={method}
                selected={form.paymentMethod === method}
                onPress={() =>
                  setForm((current) => ({
                    ...current,
                    paymentMethod: current.paymentMethod === method ? '' : method,
                  }))
                }
                size="md"
              />
            ))}
          </View>
        </View>
      </ModalSheet>

      <ConfirmDialog
        visible={deleteTarget !== null}
        title="Excluir despesa"
        message={deleteTarget ? `Excluir "${deleteTarget.description}"?` : ''}
        confirmLabel="Excluir"
        tone="danger"
        loading={deleteLoading}
        onConfirm={() => void handleDelete()}
        onClose={() => setDeleteTarget(null)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  newButton: {
    paddingHorizontal: spacing.lg,
  },
  monthNav: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    marginBottom: spacing.lg,
  },
  monthNavButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  monthLabel: {
    flex: 1,
    textAlign: 'center',
    fontSize: fontSize.md,
    fontWeight: '700',
    color: colors.text,
    textTransform: 'capitalize',
  },
  loading: {
    alignItems: 'center',
    paddingVertical: spacing.xxl,
  },
  list: {
    gap: spacing.md,
  },
  expenseCard: {
    gap: spacing.sm,
  },
  expenseHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  expenseInfo: {
    flex: 1,
    gap: 2,
  },
  expenseDescription: {
    fontSize: fontSize.md,
    fontWeight: '600',
    color: colors.text,
  },
  expenseDate: {
    fontSize: fontSize.xs,
    color: colors.textMuted,
  },
  expenseAmount: {
    fontSize: fontSize.md,
    fontWeight: '700',
    color: colors.danger,
  },
  expenseMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    flexWrap: 'wrap',
  },
  expensePayment: {
    fontSize: fontSize.xs,
    color: colors.textMuted,
  },
  deleteButton: {
    marginLeft: 'auto',
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.dangerLight,
  },
  formSection: {
    gap: spacing.sm,
  },
  formLabel: {
    fontSize: fontSize.sm,
    fontWeight: '600',
    color: colors.text,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  formRow: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  formField: {
    flex: 1,
  },
  fieldError: {
    fontSize: fontSize.xs,
    color: colors.danger,
  },
});
