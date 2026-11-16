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
import { useLocalSearchParams, useRouter } from 'expo-router';

import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Chip } from '@/components/ui/Chip';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorBanner } from '@/components/ui/ErrorBanner';
import { ModalSheet } from '@/components/ui/ModalSheet';
import { Screen } from '@/components/ui/Screen';
import { TextField } from '@/components/ui/TextField';
import { Badge } from '@/components/ui/Badge';
import { colors, fontSize, radius, spacing } from '@/constants/theme';
import { getMyAppointments, getClientServices, confirmMyPresence, cancelMyAppointment, rescheduleMyAppointment } from '@/services/client';
import { formatCurrencyBRL } from '@/utils/currency';
import { dateBrToIso, formatAgendaDate, formatDuration, formatIsoToBr, formatSalonDateTime, salonToday, shiftDateIso } from '@/utils/date';
import { getErrorMessage } from '@/utils/errors';
import { getBookingAvailability } from '@/services/client';
import type { Appointment, Service } from '@/types/database';

export default function ClientAppointmentsScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ created?: string }>();

  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(
    params.created === '1' ? 'Agendamento criado com sucesso.' : null,
  );

  const [rescheduleTarget, setRescheduleTarget] = useState<Appointment | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState('');
  const [rescheduleSlots, setRescheduleSlots] = useState<{ startMs: number; label: string }[]>([]);
  const [rescheduleLoading, setRescheduleLoading] = useState(false);
  const [rescheduleSubmitting, setRescheduleSubmitting] = useState(false);
  const [selectedRescheduleStart, setSelectedRescheduleStart] = useState<number | null>(null);

  const [cancelTarget, setCancelTarget] = useState<Appointment | null>(null);
  const [cancelLoading, setCancelLoading] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);

  const [busyId, setBusyId] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const [appointmentList, serviceList] = await Promise.all([
        getMyAppointments(),
        getClientServices(),
      ]);
      setAppointments(appointmentList);
      setServices(serviceList);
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
    const timeout = setTimeout(() => setSuccess(null), 4000);
    return () => clearTimeout(timeout);
  }, [success]);

  const serviceMap = useMemo(() => new Map(services.map((service) => [service.id, service])), [services]);

  const rescheduleServices = useMemo(() => {
    if (!rescheduleTarget) return [];
    return rescheduleTarget.service_ids
      .map((id) => serviceMap.get(id))
      .filter((service): service is Service => Boolean(service));
  }, [rescheduleTarget, serviceMap]);

  useEffect(() => {
    if (!rescheduleTarget) return;

    const parsedDate = dateBrToIso(rescheduleDate);
    if (!parsedDate || rescheduleServices.length === 0) {
      setRescheduleSlots([]);
      return;
    }

    let active = true;
    setRescheduleLoading(true);

    getBookingAvailability(parsedDate, rescheduleServices)
      .then((result) => {
        if (active) {
          setRescheduleSlots(result.map((slot) => ({ startMs: slot.startMs, label: slot.label })));
        }
      })
      .finally(() => {
        if (active) setRescheduleLoading(false);
      });

    return () => {
      active = false;
    };
  }, [rescheduleTarget, rescheduleDate, rescheduleServices]);

  async function handleConfirm(appointment: Appointment) {
    setBusyId(appointment.id);
    try {
      await confirmMyPresence(appointment.id);
      setSuccess('Presença confirmada.');
      await load();
    } catch (confirmError) {
      setError(getErrorMessage(confirmError));
    } finally {
      setBusyId(null);
    }
  }

  async function handleCancel() {
    if (!cancelTarget) return;
    setCancelLoading(true);
    setCancelError(null);
    try {
      await cancelMyAppointment(cancelTarget.id);
      setSuccess('Agendamento cancelado.');
      setCancelTarget(null);
      await load();
    } catch (cancelErr) {
      const message = getErrorMessage(cancelErr);
      setCancelError(
        /prazo/i.test(message)
          ? 'O prazo para cancelar sem custo já passou. Entre em contato com o salão.'
          : message,
      );
    } finally {
      setCancelLoading(false);
    }
  }

  async function handleReschedule() {
    if (!rescheduleTarget || selectedRescheduleStart === null) return;

    setRescheduleSubmitting(true);
    try {
      await rescheduleMyAppointment(rescheduleTarget.id, selectedRescheduleStart, rescheduleServices);
      setSuccess('Agendamento remarcado.');
      setRescheduleTarget(null);
      await load();
    } catch (rescheduleError) {
      setError(getErrorMessage(rescheduleError));
    } finally {
      setRescheduleSubmitting(false);
    }
  }

  const quickDates = [salonToday(), shiftDateIso(salonToday(), 1), shiftDateIso(salonToday(), 2), shiftDateIso(salonToday(), 3)];

  return (
    <Screen scroll>
      <View style={styles.header}>
        <Text style={styles.eyebrow}>STUDIO HELEN SANTOS</Text>
        <Text style={styles.title}>Meus agendamentos</Text>
        <Text style={styles.subtitle}>Confirme presença, remarque ou cancele dentro do prazo.</Text>
      </View>

      {success ? <ErrorBanner message={success} tone="info" /> : null}
      {error ? <ErrorBanner message={error} onRetry={() => void load()} /> : null}

      {loading ? (
        <View style={styles.loading}>
          <ActivityIndicator color={colors.primary} />
        </View>
      ) : appointments.length === 0 ? (
        <EmptyState
          icon="calendar-outline"
          title="Nenhum agendamento"
          description="Você ainda não tem horários marcados."
          actionLabel="Agendar horário"
          onAction={() => router.push('/client/booking' as never)}
        />
      ) : (
        <View style={styles.list}>
          {appointments.map((appointment) => {
            const appointmentServices = appointment.service_ids
              .map((id) => serviceMap.get(id))
              .filter((service): service is Service => Boolean(service));

            const duration = appointmentServices.reduce(
              (sum, service) => sum + service.duration_minutes,
              0,
            );

            const isActive =
              appointment.status === 'scheduled' || appointment.status === 'confirmed';

            return (
              <Card key={appointment.id} style={styles.card}>
                <View style={styles.cardHeader}>
                  <Text style={styles.date}>{formatSalonDateTime(appointment.start_time)}</Text>
                  <Badge
                    label={statusLabel(appointment.status)}
                    tone={statusTone(appointment.status)}
                  />
                </View>

                <Text style={styles.services} numberOfLines={2}>
                  {appointmentServices.map((service) => service.name).join(' + ') || 'Serviços'}
                </Text>

                <View style={styles.metaRow}>
                  <Text style={styles.meta}>{formatDuration(duration)}</Text>
                  <Text style={styles.meta}>{formatCurrencyBRL(appointment.total_price)}</Text>
                </View>

                {appointment.fine_included > 0 ? (
                  <Text style={styles.fine}>
                    Inclui {formatCurrencyBRL(appointment.fine_included)} de multa anterior.
                  </Text>
                ) : null}

                {appointment.notes ? (
                  <Text style={styles.notes}>{appointment.notes}</Text>
                ) : null}

                {isActive ? (
                  <View style={styles.actions}>
                    {appointment.status === 'scheduled' ? (
                      <Button
                        title="Confirmar presença"
                        variant="secondary"
                        size="md"
                        disabled={busyId === appointment.id}
                        onPress={() => void handleConfirm(appointment)}
                      />
                    ) : null}
                    <Button
                      title="Remarcar"
                      variant="outline"
                      size="md"
                      disabled={busyId === appointment.id}
                      onPress={() => {
                        setRescheduleTarget(appointment);
                        setRescheduleDate(formatIsoToBr(appointment.start_time.slice(0, 10)));
                        setSelectedRescheduleStart(null);
                      }}
                    />
                    <Button
                      title="Cancelar"
                      variant="ghost"
                      size="md"
                      disabled={busyId === appointment.id}
                      onPress={() => {
                        setCancelTarget(appointment);
                        setCancelError(null);
                      }}
                    />
                  </View>
                ) : null}
              </Card>
            );
          })}
        </View>
      )}

      <ModalSheet
        visible={rescheduleTarget !== null}
        title="Remarcar agendamento"
        subtitle="Escolha uma nova data e horário livre."
        onClose={() => setRescheduleTarget(null)}
        size="lg"
        footer={
          <Button
            title="Confirmar remarcação"
            size="lg"
            loading={rescheduleSubmitting}
            disabled={rescheduleSubmitting || selectedRescheduleStart === null}
            onPress={() => void handleReschedule()}
          />
        }
      >
        <View style={styles.quickDates}>
          {quickDates.map((quickDate) => (
            <Chip
              key={quickDate}
              label={formatAgendaDate(quickDate)}
              selected={rescheduleDate === formatIsoToBr(quickDate)}
              onPress={() => setRescheduleDate(formatIsoToBr(quickDate))}
              size="md"
            />
          ))}
        </View>

        <TextField
          label="Data (dd/mm/aaaa)"
          value={rescheduleDate}
          onChangeText={setRescheduleDate}
          placeholder="16/11/2026"
          keyboardType="number-pad"
          leftIcon="calendar-outline"
          maxLength={10}
        />

        {rescheduleLoading ? (
          <View style={styles.loadingRow}>
            <ActivityIndicator color={colors.primary} />
            <Text style={styles.loadingText}>Buscando horários livres...</Text>
          </View>
        ) : rescheduleSlots.length > 0 ? (
          <View style={styles.slotGrid}>
            {rescheduleSlots.map((slot) => (
              <Chip
                key={slot.startMs}
                label={slot.label}
                selected={selectedRescheduleStart === slot.startMs}
                onPress={() => setSelectedRescheduleStart(slot.startMs)}
                size="md"
              />
            ))}
          </View>
        ) : (
          <Text style={styles.emptyText}>Nenhum horário livre neste dia.</Text>
        )}
      </ModalSheet>

      <ConfirmDialog
        visible={cancelTarget !== null}
        title="Cancelar agendamento"
        message={
          cancelTarget
            ? `Cancelar o agendamento de ${formatSalonDateTime(cancelTarget.start_time)}?`
            : ''
        }
        confirmLabel="Cancelar agendamento"
        tone="danger"
        loading={cancelLoading}
        onConfirm={() => void handleCancel()}
        onClose={() => {
          setCancelTarget(null);
          setCancelError(null);
        }}
      />

      {cancelError ? (
        <ModalSheet
          visible={cancelError !== null}
          title="Não foi possível cancelar"
          onClose={() => setCancelError(null)}
        >
          <Text style={styles.cancelErrorText}>{cancelError}</Text>
          <Button title="Entendi" onPress={() => setCancelError(null)} />
        </ModalSheet>
      ) : null}
    </Screen>
  );
}

function statusLabel(status: Appointment['status']): string {
  const labels: Record<Appointment['status'], string> = {
    scheduled: 'Aguardando',
    confirmed: 'Confirmado',
    completed: 'Concluído',
    canceled: 'Cancelado',
    no_show: 'Falta',
  };
  return labels[status];
}

function statusTone(status: Appointment['status']): 'warning' | 'success' | 'primary' | 'muted' | 'danger' {
  switch (status) {
    case 'scheduled':
      return 'warning';
    case 'confirmed':
      return 'success';
    case 'completed':
      return 'primary';
    case 'canceled':
      return 'muted';
    case 'no_show':
      return 'danger';
  }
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
  list: {
    gap: spacing.md,
  },
  card: {
    gap: spacing.sm,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
  },
  date: {
    flex: 1,
    fontSize: fontSize.md,
    fontWeight: '700',
    color: colors.text,
  },
  services: {
    fontSize: fontSize.sm,
    color: colors.textMuted,
    lineHeight: 18,
  },
  metaRow: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  meta: {
    fontSize: fontSize.xs,
    color: colors.textMuted,
    fontWeight: '600',
  },
  fine: {
    fontSize: fontSize.xs,
    color: colors.warning,
    fontWeight: '600',
  },
  notes: {
    fontSize: fontSize.xs,
    fontStyle: 'italic',
    color: colors.textMuted,
  },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  quickDates: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  slotGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginBottom: spacing.lg,
  },
  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
  },
  loadingText: {
    fontSize: fontSize.sm,
    color: colors.textMuted,
  },
  emptyText: {
    fontSize: fontSize.sm,
    color: colors.textMuted,
    fontStyle: 'italic',
    marginBottom: spacing.lg,
  },
  cancelErrorText: {
    fontSize: fontSize.md,
    lineHeight: 22,
    color: colors.text,
  },
});
