import { Ionicons } from '@expo/vector-icons';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { ErrorBanner } from '@/components/ui/ErrorBanner';
import { TextField } from '@/components/ui/TextField';
import { BOOKING_WINDOW_DAYS } from '@/constants/business';
import { colors, fontSize, radius, spacing } from '@/constants/theme';
import {
  deleteDateOverride,
  listDateOverrides,
  saveDateOverride,
} from '@/services/admin';
import type { DateOverride } from '@/types/database';
import {
  formatIsoToBr,
  formatTimeInput,
  salonToday,
  shiftDateIso,
  shiftMonthIso,
  startOfMonthIso,
  weekdayLabel,
} from '@/utils/date';
import {
  buildDateOverridePayload,
  defaultHoursForDate,
  toDateOverrideDraft,
  type DateOverrideDraft,
} from '@/utils/date-overrides';
import type { WorkingDaysDraft } from '@/utils/settings';
import { getErrorMessage } from '@/utils/errors';
import { FormValidationError } from '@/utils/validation';

const WEEKDAY_HEADERS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

interface DateOverridesEditorProps {
  /** Usado para preencher o expediente padrão ao liberar uma nova data. */
  workingDays: WorkingDaysDraft;
}

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

function monthCells(month: string): (string | null)[] {
  const [year, monthNumber] = month.split('-').map(Number);
  const firstWeekday = new Date(Date.UTC(year, monthNumber - 1, 1)).getUTCDay();
  const daysInMonth = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();

  const cells: (string | null)[] = Array.from({ length: firstWeekday }, () => null);
  for (let day = 1; day <= daysInMonth; day += 1) {
    cells.push(`${year}-${pad2(monthNumber)}-${pad2(day)}`);
  }
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

export function DateOverridesEditor({ workingDays }: DateOverridesEditorProps) {
  const today = useMemo(() => salonToday(), []);
  const maxDate = useMemo(() => shiftDateIso(today, BOOKING_WINDOW_DAYS), [today]);
  const minMonth = startOfMonthIso(today);
  const maxMonth = startOfMonthIso(maxDate);

  const [visibleMonth, setVisibleMonth] = useState(minMonth);
  const [overrides, setOverrides] = useState<DateOverride[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [draft, setDraft] = useState<DateOverrideDraft | null>(null);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [confirmRemove, setConfirmRemove] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);

    listDateOverrides()
      .then((rows) => {
        if (active) setOverrides(rows);
      })
      .catch((loadError) => {
        if (active) setError(getErrorMessage(loadError));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!notice) return;
    const timeout = setTimeout(() => setNotice(null), 3000);
    return () => clearTimeout(timeout);
  }, [notice]);

  const overrideMap = useMemo(
    () => new Map(overrides.map((item) => [item.date, item])),
    [overrides],
  );
  const cells = useMemo(() => monthCells(visibleMonth), [visibleMonth]);
  const weeks = useMemo(() => {
    const rows: (string | null)[][] = [];
    for (let index = 0; index < cells.length; index += 7) {
      rows.push(cells.slice(index, index + 7));
    }
    return rows;
  }, [cells]);
  const monthLabel = useMemo(() => {
    const label = new Intl.DateTimeFormat('pt-BR', {
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(new Date(`${visibleMonth}T12:00:00Z`));
    return label.charAt(0).toUpperCase() + label.slice(1);
  }, [visibleMonth]);

  const canGoPrevious = visibleMonth > minMonth;
  const canGoNext = visibleMonth < maxMonth;
  const selectedOverride = selectedDate ? overrideMap.get(selectedDate) ?? null : null;

  function changeMonth(months: number) {
    const next = shiftMonthIso(visibleMonth, months);
    if (next >= minMonth && next <= maxMonth) setVisibleMonth(next);
  }

  function selectDate(date: string) {
    if (date < today || date > maxDate) return;

    const existing = overrideMap.get(date);
    setSelectedDate(date);
    setDraft(
      existing
        ? toDateOverrideDraft(existing)
        : {
            mode: 'open',
            ...defaultHoursForDate(date, workingDays),
            reason: '',
          },
    );
    setFieldError(null);
    setNotice(null);
  }

  function updateDraft(patch: Partial<DateOverrideDraft>) {
    setDraft((current) => (current ? { ...current, ...patch } : current));
    setFieldError(null);
  }

  async function handleSave() {
    if (!draft || !selectedDate || saving) return;

    setSaving(true);
    setFieldError(null);
    setError(null);

    try {
      const payload = buildDateOverridePayload(draft);
      const saved = await saveDateOverride({ date: selectedDate, ...payload });
      setOverrides((current) =>
        [...current.filter((item) => item.date !== saved.date), saved].sort((a, b) =>
          a.date.localeCompare(b.date),
        ),
      );
      setDraft(toDateOverrideDraft(saved));
      setNotice('Data especial salva.');
    } catch (saveError) {
      if (saveError instanceof FormValidationError) {
        setFieldError(saveError.message);
      } else {
        setError(getErrorMessage(saveError));
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleRemove() {
    if (!selectedDate || saving) return;

    setSaving(true);
    setError(null);

    try {
      await deleteDateOverride(selectedDate);
      setOverrides((current) => current.filter((item) => item.date !== selectedDate));
      setSelectedDate(null);
      setDraft(null);
      setConfirmRemove(false);
      setNotice('Exceção removida. A data voltou à regra da semana.');
    } catch (removeError) {
      setError(getErrorMessage(removeError));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card style={styles.card}>
      <Text style={styles.cardTitle}>Datas especiais</Text>
      <Text style={styles.cardDescription}>
        Liberte ou feche datas específicas do calendário, sem alterar os dias da semana.
        Toque em uma data para configurar.
      </Text>
      <Text style={styles.cardHint}>
        Disponível de hoje até {formatIsoToBr(maxDate)} (janela de {BOOKING_WINDOW_DAYS} dias).
      </Text>

      {error ? <ErrorBanner message={error} onRetry={() => void listDateOverrides().then(setOverrides)} /> : null}
      {notice ? <ErrorBanner message={notice} tone="info" /> : null}

      <View style={styles.calendar}>
        <View style={styles.header}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Mês anterior"
            accessibilityState={{ disabled: !canGoPrevious }}
            disabled={!canGoPrevious || loading}
            onPress={() => changeMonth(-1)}
            style={({ pressed }) => [
              styles.navButton,
              !canGoPrevious && styles.navButtonDisabled,
              pressed && canGoPrevious && styles.pressed,
            ]}
          >
            <Ionicons
              name="chevron-back"
              size={20}
              color={canGoPrevious ? colors.primary : colors.textMuted}
            />
          </Pressable>

          <View style={styles.headerTitle}>
            {loading ? (
              <ActivityIndicator size="small" color={colors.primary} />
            ) : (
              <Text style={styles.monthLabel}>{monthLabel}</Text>
            )}
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Próximo mês"
            accessibilityState={{ disabled: !canGoNext }}
            disabled={!canGoNext || loading}
            onPress={() => changeMonth(1)}
            style={({ pressed }) => [
              styles.navButton,
              !canGoNext && styles.navButtonDisabled,
              pressed && canGoNext && styles.pressed,
            ]}
          >
            <Ionicons
              name="chevron-forward"
              size={20}
              color={canGoNext ? colors.primary : colors.textMuted}
            />
          </Pressable>
        </View>

        <View style={styles.weekdays}>
          {WEEKDAY_HEADERS.map((label) => (
            <Text key={label} style={styles.weekdayLabel}>
              {label}
            </Text>
          ))}
        </View>

        <View style={styles.grid}>
          {weeks.map((week, weekIndex) => (
            <View key={`week-${weekIndex}`} style={styles.weekRow}>
              {week.map((date, dayIndex) => {
                if (!date) {
                  return <View key={`blank-${weekIndex}-${dayIndex}`} style={styles.dayCell} />;
                }

                const exception = overrideMap.get(date);
                const outside = date < today || date > maxDate;
                const selected = date === selectedDate;
                const dayNumber = Number(date.slice(8));

                return (
                  <Pressable
                    key={date}
                    accessibilityRole="button"
                    accessibilityLabel={`${dayNumber} de ${monthLabel}${
                      exception ? (exception.mode === 'open' ? ', liberada' : ', fechada') : ''
                    }`}
                    accessibilityState={{ disabled: outside, selected }}
                    disabled={outside || loading}
                    onPress={() => selectDate(date)}
                    style={({ pressed }) => [
                      styles.dayCell,
                      outside && styles.dayOutside,
                      exception?.mode === 'open' && styles.dayOpen,
                      exception?.mode === 'closed' && styles.dayClosed,
                      selected && styles.daySelected,
                      pressed && !outside && styles.pressed,
                    ]}
                  >
                    <Text
                      style={[
                        styles.dayText,
                        exception && styles.dayTextException,
                        outside && styles.dayTextOutside,
                        selected && styles.dayTextSelected,
                      ]}
                    >
                      {dayNumber}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          ))}
        </View>

        <View style={styles.legend}>
          <View style={[styles.legendSwatch, styles.dayOpen]} />
          <Text style={styles.legendText}>Liberada</Text>
          <View style={[styles.legendSwatch, styles.dayClosed]} />
          <Text style={styles.legendText}>Fechada</Text>
        </View>
      </View>

      {selectedDate && draft ? (
        <View style={styles.editor}>
          <Text style={styles.editorTitle}>
            {formatIsoToBr(selectedDate)} — {weekdayLabel(selectedDate)}
          </Text>
          <Text style={styles.cardDescription}>
            {selectedOverride
              ? 'Edite ou remova a exceção desta data.'
              : 'Escolha o que fazer nesta data. Os horários vêm do expediente padrão e podem ser ajustados.'}
          </Text>

          <View style={styles.modeRow}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Liberar data"
              accessibilityState={{ selected: draft.mode === 'open' }}
              onPress={() => updateDraft({ mode: 'open' })}
              style={({ pressed }) => [
                styles.modeButton,
                draft.mode === 'open' && styles.modeButtonActive,
                pressed && styles.pressed,
              ]}
            >
              <Ionicons
                name="checkmark-circle-outline"
                size={18}
                color={draft.mode === 'open' ? colors.white : colors.primary}
              />
              <Text
                style={[
                  styles.modeText,
                  draft.mode === 'open' && styles.modeTextActive,
                ]}
              >
                Liberar
              </Text>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Fechar data"
              accessibilityState={{ selected: draft.mode === 'closed' }}
              onPress={() => updateDraft({ mode: 'closed' })}
              style={({ pressed }) => [
                styles.modeButton,
                draft.mode === 'closed' && styles.modeButtonDanger,
                pressed && styles.pressed,
              ]}
            >
              <Ionicons
                name="close-circle-outline"
                size={18}
                color={draft.mode === 'closed' ? colors.white : colors.danger}
              />
              <Text
                style={[
                  styles.modeText,
                  draft.mode === 'closed' && styles.modeTextActive,
                ]}
              >
                Fechar
              </Text>
            </Pressable>
          </View>

          {draft.mode === 'open' ? (
            <View style={styles.fieldGroup}>
              <View style={styles.timeRow}>
                <View style={styles.timeField}>
                  <TextField
                    label="Abre"
                    value={draft.open}
                    onChangeText={(value) => updateDraft({ open: formatTimeInput(value) })}
                    placeholder="09:00"
                    keyboardType="number-pad"
                    maxLength={5}
                  />
                </View>
                <View style={styles.timeField}>
                  <TextField
                    label="Fecha"
                    value={draft.close}
                    onChangeText={(value) => updateDraft({ close: formatTimeInput(value) })}
                    placeholder="19:00"
                    keyboardType="number-pad"
                    maxLength={5}
                  />
                </View>
              </View>
              <View style={styles.timeRow}>
                <View style={styles.timeField}>
                  <TextField
                    label="Pausa início"
                    value={draft.break_start}
                    onChangeText={(value) => updateDraft({ break_start: formatTimeInput(value) })}
                    placeholder="12:00"
                    keyboardType="number-pad"
                    maxLength={5}
                  />
                </View>
                <View style={styles.timeField}>
                  <TextField
                    label="Pausa fim"
                    value={draft.break_end}
                    onChangeText={(value) => updateDraft({ break_end: formatTimeInput(value) })}
                    placeholder="13:00"
                    keyboardType="number-pad"
                    maxLength={5}
                  />
                </View>
              </View>
            </View>
          ) : null}

          <TextField
            label="Motivo (opcional)"
            value={draft.reason}
            onChangeText={(value) => updateDraft({ reason: value.slice(0, 120) })}
            placeholder="Ex.: Véspera de Natal"
            maxLength={120}
          />

          {fieldError ? <Text style={styles.fieldError}>{fieldError}</Text> : null}

          <Button
            title="Salvar data"
            loading={saving}
            disabled={saving || loading}
            onPress={() => void handleSave()}
          />

          {selectedOverride ? (
            <Button
              title="Remover exceção"
              variant="danger"
              disabled={saving || loading}
              onPress={() => setConfirmRemove(true)}
            />
          ) : null}
        </View>
      ) : null}

      {overrides.length > 0 ? (
        <View style={styles.list}>
          <Text style={styles.listTitle}>Exceções cadastradas</Text>
          {overrides.map((item) => (
            <Pressable
              key={item.id}
              accessibilityRole="button"
              accessibilityLabel={`Editar ${formatIsoToBr(item.date)}`}
              onPress={() => {
                setVisibleMonth(startOfMonthIso(item.date));
                selectDate(item.date);
              }}
              style={({ pressed }) => [styles.listItem, pressed && styles.pressed]}
            >
              <View
                style={[
                  styles.listDot,
                  item.mode === 'open' ? styles.dayOpen : styles.dayClosed,
                ]}
              />
              <View style={styles.listText}>
                <Text style={styles.listDate}>
                  {formatIsoToBr(item.date)} · {weekdayLabel(item.date)}
                </Text>
                <Text style={styles.listDetail}>
                  {item.mode === 'open'
                    ? `Liberada ${item.open_time}–${item.close_time}`
                    : 'Fechada'}
                  {item.reason ? ` · ${item.reason}` : ''}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
            </Pressable>
          ))}
        </View>
      ) : null}

      <ConfirmDialog
        visible={confirmRemove}
        title="Remover exceção"
        message="Esta data voltará a seguir a configuração dos dias da semana. Deseja continuar?"
        confirmLabel="Remover"
        tone="danger"
        onConfirm={() => void handleRemove()}
        onClose={() => setConfirmRemove(false)}
      />
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: spacing.md,
    marginBottom: spacing.lg,
  },
  cardTitle: {
    fontSize: fontSize.md,
    fontWeight: '700',
    color: colors.text,
  },
  cardDescription: {
    fontSize: fontSize.sm,
    color: colors.textMuted,
    lineHeight: 18,
  },
  cardHint: {
    fontSize: fontSize.xs,
    color: colors.textMuted,
  },
  calendar: {
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  headerTitle: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 32,
  },
  monthLabel: {
    fontSize: fontSize.md,
    fontWeight: '700',
    color: colors.text,
  },
  navButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceMuted,
  },
  navButtonDisabled: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  weekdays: {
    flexDirection: 'row',
    marginTop: spacing.xs,
  },
  weekdayLabel: {
    flex: 1,
    textAlign: 'center',
    fontSize: fontSize.xs,
    fontWeight: '700',
    color: colors.textMuted,
  },
  grid: {
    gap: 2,
  },
  weekRow: {
    flexDirection: 'row',
    gap: 2,
  },
  dayCell: {
    flex: 1,
    height: 40,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  dayOutside: {
    backgroundColor: colors.surfaceMuted,
    borderColor: 'transparent',
    opacity: 0.5,
  },
  dayOpen: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  dayClosed: {
    backgroundColor: colors.danger,
    borderColor: colors.danger,
  },
  daySelected: {
    borderWidth: 2,
    borderColor: colors.text,
  },
  dayText: {
    fontSize: fontSize.sm,
    fontWeight: '600',
    color: colors.text,
  },
  dayTextException: {
    color: colors.white,
  },
  dayTextOutside: {
    color: colors.textMuted,
  },
  dayTextSelected: {
    fontWeight: '700',
  },
  legend: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingTop: spacing.xs,
  },
  legendSwatch: {
    width: 12,
    height: 12,
    borderRadius: 3,
  },
  legendText: {
    fontSize: fontSize.xs,
    color: colors.textMuted,
    marginRight: spacing.sm,
  },
  editor: {
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceMuted,
  },
  editorTitle: {
    fontSize: fontSize.md,
    fontWeight: '700',
    color: colors.text,
  },
  modeRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  modeButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    minHeight: 42,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.primary,
    backgroundColor: colors.surface,
  },
  modeButtonActive: {
    backgroundColor: colors.primary,
  },
  modeButtonDanger: {
    backgroundColor: colors.danger,
    borderColor: colors.danger,
  },
  modeText: {
    fontSize: fontSize.sm,
    fontWeight: '700',
    color: colors.primary,
  },
  modeTextActive: {
    color: colors.white,
  },
  fieldGroup: {
    gap: spacing.md,
  },
  timeRow: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  timeField: {
    flex: 1,
  },
  fieldError: {
    fontSize: fontSize.xs,
    color: colors.danger,
  },
  list: {
    gap: spacing.sm,
  },
  listTitle: {
    fontSize: fontSize.sm,
    fontWeight: '700',
    color: colors.text,
  },
  listItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.sm,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  listDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  listText: {
    flex: 1,
    gap: 2,
  },
  listDate: {
    fontSize: fontSize.sm,
    fontWeight: '700',
    color: colors.text,
  },
  listDetail: {
    fontSize: fontSize.xs,
    color: colors.textMuted,
  },
  pressed: {
    opacity: 0.8,
  },
});
