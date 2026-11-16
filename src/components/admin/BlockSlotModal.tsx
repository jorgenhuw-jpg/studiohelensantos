import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { ErrorBanner } from '@/components/ui/ErrorBanner';
import { ModalSheet } from '@/components/ui/ModalSheet';
import { TextField } from '@/components/ui/TextField';
import { colors, fontSize, radius, spacing } from '@/constants/theme';
import { createBlockedSlot } from '@/services/admin';
import { formatCurrencyBRL } from '@/utils/currency';
import { dateBrToIso, formatAgendaDate, formatIsoToBr, formatTimeInput, salonDateTimeToIso, salonToday, shiftDateIso } from '@/utils/date';
import { getErrorMessage } from '@/utils/errors';

interface BlockSlotModalProps {
  visible: boolean;
  initialDate: string;
  onClose: () => void;
  onCreated: () => void;
}

export function BlockSlotModal({ visible, initialDate, onClose, onCreated }: BlockSlotModalProps) {
  const [date, setDate] = useState(initialDate);
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('10:00');
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    setDate(initialDate);
    setStartTime('09:00');
    setEndTime('10:00');
    setReason('');
    setError(null);
  }, [visible, initialDate]);

  const quickDates = [salonToday(), shiftDateIso(salonToday(), 1), shiftDateIso(salonToday(), 2)];

  async function handleSubmit() {
    if (submitting) return;

    setError(null);

    const parsedDate = dateBrToIso(date);
    if (!parsedDate) {
      setError('Informe uma data válida no formato dd/mm/aaaa.');
      return;
    }

    const startIso = salonDateTimeToIso(parsedDate, startTime);
    const endIso = salonDateTimeToIso(parsedDate, endTime);

    if (!startIso || !endIso) {
      setError('Informe horários válidos no formato HH:MM.');
      return;
    }

    if (new Date(endIso).getTime() <= new Date(startIso).getTime()) {
      setError('O término precisa ser depois do início.');
      return;
    }

    setSubmitting(true);

    try {
      await createBlockedSlot({
        start_time: startIso,
        end_time: endIso,
        reason: reason.trim() || null,
      });

      onCreated();
      onClose();
    } catch (submitError) {
      const message = getErrorMessage(submitError);
      setError(/overlap|exclu/i.test(message) ? 'Já existe um bloqueio nesse intervalo.' : message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <ModalSheet
      visible={visible}
      title="Bloquear horário"
      subtitle="Reserve um intervalo da agenda (almoço, folga, manutenção)."
      onClose={onClose}
      footer={
        <Button
          title="Bloquear"
          size="lg"
          loading={submitting}
          disabled={submitting}
          onPress={handleSubmit}
        />
      }
    >
      {error ? <ErrorBanner message={error} tone="warning" /> : null}

      <View style={styles.quickDates}>
        {quickDates.map((quickDate) => (
          <Chip
            key={quickDate}
            label={formatAgendaDate(quickDate)}
            selected={date === formatIsoToBr(quickDate)}
            onPress={() => setDate(formatIsoToBr(quickDate))}
            size="md"
          />
        ))}
      </View>

      <TextField
        label="Data (dd/mm/aaaa)"
        value={date}
        onChangeText={setDate}
        placeholder="16/11/2026"
        keyboardType="number-pad"
        leftIcon="calendar-outline"
        maxLength={10}
      />

      <View style={styles.timeRow}>
        <View style={styles.timeField}>
          <TextField
            label="Início"
            value={startTime}
            onChangeText={(value) => setStartTime(formatTimeInput(value))}
            placeholder="09:00"
            keyboardType="number-pad"
            leftIcon="time-outline"
            maxLength={5}
          />
        </View>
        <View style={styles.timeField}>
          <TextField
            label="Término"
            value={endTime}
            onChangeText={(value) => setEndTime(formatTimeInput(value))}
            placeholder="10:00"
            keyboardType="number-pad"
            leftIcon="time-outline"
            maxLength={5}
          />
        </View>
      </View>

      <TextField
        label="Motivo (opcional)"
        value={reason}
        onChangeText={setReason}
        placeholder="Ex.: almoço, manutenção"
      />
    </ModalSheet>
  );
}

const styles = StyleSheet.create({
  quickDates: {
    flexDirection: 'row',
    gap: spacing.sm,
    flexWrap: 'wrap',
  },
  timeRow: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  timeField: {
    flex: 1,
  },
});
