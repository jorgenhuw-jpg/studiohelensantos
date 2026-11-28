import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { colors, fontSize, radius, spacing } from '@/constants/theme';
import { shiftMonthIso, startOfMonthIso } from '@/utils/date';

const WEEKDAY_HEADERS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

interface AvailabilityCalendarProps {
  /** Datas `YYYY-MM-DD` com pelo menos um horário livre. */
  availableDates: readonly string[];
  selectedDate: string | null;
  /** Primeira data permitida (hoje no fuso do salão). */
  today: string;
  /** Última data permitida pela janela de agendamento. */
  maxDate: string;
  loading?: boolean;
  onSelectDate: (date: string) => void;
}

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

function monthCells(month: string): (string | null)[] {
  const [year, monthNumber] = month.split('-').map(Number);
  const firstWeekday = new Date(Date.UTC(year, monthNumber - 1, 1)).getUTCDay();
  const daysInMonth = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();

  const cells: (string | null)[] = Array.from(
    { length: firstWeekday },
    () => null,
  );

  for (let day = 1; day <= daysInMonth; day += 1) {
    cells.push(`${year}-${pad2(monthNumber)}-${pad2(day)}`);
  }

  while (cells.length % 7 !== 0) cells.push(null);

  return cells;
}

export function AvailabilityCalendar({
  availableDates,
  selectedDate,
  today,
  maxDate,
  loading = false,
  onSelectDate,
}: AvailabilityCalendarProps) {
  const minMonth = startOfMonthIso(today);
  const maxMonth = startOfMonthIso(maxDate);

  const [visibleMonth, setVisibleMonth] = useState(() => {
    const initial = selectedDate ?? today;
    return startOfMonthIso(initial < minMonth || initial > maxDate ? today : initial);
  });

  const availableSet = useMemo(
    () => new Set(availableDates),
    [availableDates],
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

  function changeMonth(months: number) {
    const next = shiftMonthIso(visibleMonth, months);
    if (next >= minMonth && next <= maxMonth) setVisibleMonth(next);
  }

  function selectDate(date: string) {
    if (loading || !availableSet.has(date) || date < today || date > maxDate) return;
    onSelectDate(date);
  }

  return (
    <View style={styles.container}>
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
          <Text style={styles.monthLabel}>{monthLabel}</Text>
          {loading ? (
            <ActivityIndicator size="small" color={colors.primary} />
          ) : null}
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

              const available = availableSet.has(date);
              const selectable = available && !loading && date >= today && date <= maxDate;
              const selected = date === selectedDate;
              const dayNumber = Number(date.slice(8));

              return (
                <Pressable
                  key={date}
                  accessibilityRole="button"
                  accessibilityLabel={`${dayNumber} de ${monthLabel}${available ? ', disponível' : ''}`}
                  accessibilityState={{ disabled: !selectable, selected }}
                  disabled={!selectable}
                  onPress={() => selectDate(date)}
                  style={({ pressed }) => [
                    styles.dayCell,
                    available ? styles.dayAvailable : styles.dayUnavailable,
                    selected && styles.daySelected,
                    date < today && styles.dayPast,
                    pressed && selectable && styles.pressed,
                  ]}
                >
                  <Text
                    style={[
                      styles.dayText,
                      available ? styles.dayTextAvailable : styles.dayTextUnavailable,
                      selected && styles.dayTextSelected,
                    ]}
                  >
                    {dayNumber}
                  </Text>
                  {date === today ? (
                    <View
                      style={[
                        styles.todayDot,
                        available ? styles.todayDotAvailable : null,
                      ]}
                    />
                  ) : null}
                </Pressable>
              );
            })}
          </View>
        ))}
      </View>

      <View style={styles.legend}>
        <View style={styles.legendSwatch} />
        <Text style={styles.legendText}>Lilás = dia com horário disponível</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: spacing.lg,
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
    flexDirection: 'row',
    gap: spacing.sm,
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
    height: 42,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  dayAvailable: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  dayUnavailable: {
    backgroundColor: colors.surfaceMuted,
  },
  daySelected: {
    backgroundColor: colors.primaryDark,
    borderColor: colors.primaryDark,
  },
  dayPast: {
    opacity: 0.45,
  },
  dayText: {
    fontSize: fontSize.sm,
    fontWeight: '600',
  },
  dayTextAvailable: {
    color: colors.white,
  },
  dayTextUnavailable: {
    color: colors.textMuted,
  },
  dayTextSelected: {
    color: colors.white,
    fontWeight: '700',
  },
  todayDot: {
    position: 'absolute',
    bottom: 4,
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.accentDark,
  },
  todayDotAvailable: {
    backgroundColor: colors.white,
  },
  legend: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingTop: spacing.xs,
  },
  legendSwatch: {
    width: 14,
    height: 14,
    borderRadius: radius.sm,
    backgroundColor: colors.primary,
  },
  legendText: {
    fontSize: fontSize.xs,
    color: colors.textMuted,
  },
  pressed: {
    opacity: 0.8,
  },
});
