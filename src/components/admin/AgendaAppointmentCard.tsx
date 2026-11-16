import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { colors, fontSize, radius, spacing } from '@/constants/theme';
import { formatCurrencyBRL } from '@/utils/currency';
import { formatDuration } from '@/utils/date';
import { formatSalonTime } from '@/utils/date';
import type { AgendaAppointment } from '@/services/admin';
import type { AppointmentStatus } from '@/types/database';

interface AgendaAppointmentCardProps {
  item: AgendaAppointment;
  busy?: boolean;
  onConfirm?: () => void;
  onComplete?: () => void;
  onNoShow?: () => void;
  onCancel?: () => void;
  onWaiveFine?: () => void;
}

const STATUS_LABEL: Record<AppointmentStatus, string> = {
  scheduled: 'Aguardando confirmação',
  confirmed: 'Confirmado',
  completed: 'Concluído',
  canceled: 'Cancelado',
  no_show: 'Não compareceu',
};

const STATUS_TONE: Record<AppointmentStatus, 'warning' | 'success' | 'primary' | 'muted' | 'danger'> = {
  scheduled: 'warning',
  confirmed: 'success',
  completed: 'primary',
  canceled: 'muted',
  no_show: 'danger',
};

const STATUS_BAR_COLOR: Record<AppointmentStatus, string> = {
  scheduled: colors.warning,
  confirmed: colors.success,
  completed: colors.primary,
  canceled: colors.border,
  no_show: colors.danger,
};

export function AgendaAppointmentCard({
  item,
  busy,
  onConfirm,
  onComplete,
  onNoShow,
  onCancel,
  onWaiveFine,
}: AgendaAppointmentCardProps) {
  const { appointment, client, services } = item;
  const duration = services.reduce((sum, service) => sum + service.duration_minutes, 0);
  const isActive =
    appointment.status === 'scheduled' || appointment.status === 'confirmed';

  return (
    <Card style={styles.card}>
      <View style={styles.row}>
        <View style={styles.timeColumn}>
          <View
            style={[
              styles.statusBar,
              {
                height: Math.max(10, Math.min(110, duration * 0.9)),
                backgroundColor: STATUS_BAR_COLOR[appointment.status],
              },
            ]}
          />
          <View style={styles.timeContent}>
            <Text style={styles.time}>{formatSalonTime(appointment.start_time)}</Text>
            <Text style={styles.duration}>{formatDuration(duration)}</Text>
          </View>
        </View>

        <View style={styles.details}>
          <View style={styles.titleRow}>
            <Text style={styles.clientName} numberOfLines={1}>
              {client?.name ?? 'Cliente'}
            </Text>
            <Badge label={STATUS_LABEL[appointment.status]} tone={STATUS_TONE[appointment.status]} />
          </View>

          <Text style={styles.services} numberOfLines={2}>
            {services.map((service) => service.name).join(' + ') || 'Serviços'}
          </Text>

          <View style={styles.metaRow}>
            <Text style={styles.price}>{formatCurrencyBRL(appointment.total_price)}</Text>
            {appointment.fine_included > 0 ? (
              <Text style={styles.fine}>+{formatCurrencyBRL(appointment.fine_included)} multa</Text>
            ) : null}
          </View>

          {client?.pending_fine_amount ? (
            <View style={styles.pendingFine}>
              <Ionicons name="warning-outline" size={14} color={colors.danger} />
              <Text style={styles.pendingFineText}>
                Multa pendente: {formatCurrencyBRL(client.pending_fine_amount)}
              </Text>
            </View>
          ) : null}

          {appointment.notes ? (
            <Text style={styles.notes} numberOfLines={2}>
              {appointment.notes}
            </Text>
          ) : null}

          {isActive ? (
            <View style={styles.actions}>
              {appointment.status === 'scheduled' ? (
                <Button
                  title="Confirmar"
                  variant="secondary"
                  size="md"
                  disabled={busy}
                  onPress={onConfirm}
                />
              ) : null}
              <Button
                title="Concluído"
                variant="primary"
                size="md"
                disabled={busy}
                onPress={onComplete}
              />
              <Button
                title="Não compareceu"
                variant="outline"
                size="md"
                disabled={busy}
                onPress={onNoShow}
              />
              <Button
                title="Cancelar"
                variant="ghost"
                size="md"
                disabled={busy}
                onPress={onCancel}
              />
            </View>
          ) : null}

          {client?.pending_fine_amount ? (
            <Button
              title={`Perdoar multa (${formatCurrencyBRL(client.pending_fine_amount)})`}
              variant="ghost"
              size="md"
              disabled={busy}
              leftIcon={<Ionicons name="heart-outline" size={18} color={colors.primary} />}
              onPress={onWaiveFine}
            />
          ) : null}
        </View>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: spacing.md,
  },
  row: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  timeColumn: {
    width: 64,
    alignItems: 'center',
    gap: spacing.xs,
  },
  statusBar: {
    width: 6,
    borderRadius: radius.pill,
  },
  timeContent: {
    alignItems: 'center',
    gap: 2,
  },
  time: {
    fontSize: fontSize.md,
    fontWeight: '700',
    color: colors.text,
  },
  duration: {
    fontSize: fontSize.xs,
    color: colors.textMuted,
  },
  details: {
    flex: 1,
    gap: spacing.xs,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  clientName: {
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
    alignItems: 'center',
    gap: spacing.sm,
    flexWrap: 'wrap',
  },
  price: {
    fontSize: fontSize.md,
    fontWeight: '700',
    color: colors.text,
  },
  fine: {
    fontSize: fontSize.xs,
    fontWeight: '600',
    color: colors.warning,
  },
  pendingFine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    padding: spacing.sm,
    borderRadius: radius.md,
    backgroundColor: colors.dangerLight,
  },
  pendingFineText: {
    fontSize: fontSize.xs,
    fontWeight: '600',
    color: colors.danger,
  },
  notes: {
    fontSize: fontSize.xs,
    fontStyle: 'italic',
    color: colors.textMuted,
    lineHeight: 16,
  },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
});
