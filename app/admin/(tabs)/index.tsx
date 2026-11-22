import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useAuth } from '@/store/auth-context';

import { AdminHeader, HeaderIconButton } from '@/components/ui/AdminHeader';
import { AlertDialog } from '@/components/ui/AlertDialog';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorBanner } from '@/components/ui/ErrorBanner';
import { ManagerToolsButton } from '@/components/ui/ManagerToolsButton';
import { Screen } from '@/components/ui/Screen';
import { StatCard } from '@/components/ui/StatCard';
import { colors, fontSize, radius, spacing } from '@/constants/theme';
import { AgendaAppointmentCard } from '@/components/admin/AgendaAppointmentCard';
import { BlockSlotModal } from '@/components/admin/BlockSlotModal';
import { NewAppointmentModal } from '@/components/admin/NewAppointmentModal';
import { cancelAppointment, completeAppointment, markNoShow, waiveClientFine } from '@/services/scheduling';
import { getDayAgenda } from '@/services/admin';
import { confirmAppointment, deleteBlockedSlot } from '@/services/admin';
import { formatCurrencyBRL } from '@/utils/currency';
import { formatAgendaDate, formatIsoToBr, formatSalonTime, salonToday, shiftDateIso } from '@/utils/date';
import { getErrorMessage } from '@/utils/errors';
import type { AgendaAppointment } from '@/services/admin';
import type { BlockedSlot } from '@/types/database';

export default function AdminAgendaScreen() {
  const router = useRouter();
  const { signOut } = useAuth();
  const [date, setDate] = useState(salonToday());
  const [appointments, setAppointments] = useState<AgendaAppointment[]>([]);
  const [blocks, setBlocks] = useState<BlockedSlot[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [successDialog, setSuccessDialog] = useState<{ open: boolean; title: string; message: string }>({
    open: false,
    title: '',
    message: '',
  });

  const [newAppointmentOpen, setNewAppointmentOpen] = useState(false);
  const [blockOpen, setBlockOpen] = useState(false);
  const [confirmSignOut, setConfirmSignOut] = useState(false);

  const [confirmState, setConfirmState] = useState<{
    title: string;
    message: string;
    confirmLabel: string;
    tone: 'primary' | 'danger';
    action: () => Promise<void>;
  } | null>(null);
  const [confirmLoading, setConfirmLoading] = useState(false);

  const [waiveTarget, setWaiveTarget] = useState<{ clientId: string; name: string; amount: number } | null>(null);
  const [waiveLoading, setWaiveLoading] = useState(false);

  async function load() {
    setLoading(true);
    setError(null);

    try {
      const agenda = await getDayAgenda(date);
      setAppointments(agenda.appointments);
      setBlocks(agenda.blocks);
    } catch (loadError) {
      setError(getErrorMessage(loadError));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, [date]);

  async function runAction(action: () => Promise<void>, successMessage?: string) {
    setBusyId('action');
    try {
      await action();
      if (successMessage) setSuccessDialog({ open: true, title: 'Sucesso', message: successMessage });
      await load();
    } catch (actionError) {
      setError(getErrorMessage(actionError));
    } finally {
      setBusyId(null);
    }
  }

  function requestConfirm(config: {
    title: string;
    message: string;
    confirmLabel: string;
    tone?: 'primary' | 'danger';
    action: () => Promise<void>;
  }) {
    setConfirmState({
      title: config.title,
      message: config.message,
      confirmLabel: config.confirmLabel,
      tone: config.tone ?? 'primary',
      action: config.action,
    });
  }

  async function handleConfirm() {
    if (!confirmState) return;
    setConfirmLoading(true);
    try {
      await confirmState.action();
      setConfirmState(null);
    } catch (actionError) {
      setError(getErrorMessage(actionError));
      setConfirmState(null);
    } finally {
      setConfirmLoading(false);
    }
  }

  const activeAppointments = appointments.filter(
    (item) => item.appointment.status === 'scheduled' || item.appointment.status === 'confirmed',
  );
  const confirmedCount = appointments.filter(
    (item) => item.appointment.status === 'confirmed',
  ).length;
  const expectedRevenue = activeAppointments.reduce(
    (sum, item) => sum + item.appointment.total_price,
    0,
  );

  return (
    <Screen scroll>
      <AdminHeader
        title="Agenda"
        subtitle={formatAgendaDate(date)}
        right={
          <>
            <ManagerToolsButton />
            <HeaderIconButton
              icon="log-out-outline"
              accessibilityLabel="Sair da conta"
              tone="danger"
              onPress={() => setConfirmSignOut(true)}
            />
            <HeaderIconButton
              icon="settings-outline"
              accessibilityLabel="Configurações do salão"
              onPress={() => router.push('/admin/settings' as never)}
            />
          </>
        }
      />

      <View style={styles.dateNav}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Dia anterior"
          onPress={() => setDate(shiftDateIso(date, -1))}
          style={styles.dateNavButton}
        >
          <Ionicons name="chevron-back" size={20} color={colors.primary} />
        </Pressable>
        <View style={styles.dateNavCenter}>
          <Text style={styles.dateNavLabel}>{formatAgendaDate(date)}</Text>
          <Text style={styles.dateNavSub}>{formatIsoToBr(date)}</Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Próximo dia"
          onPress={() => setDate(shiftDateIso(date, 1))}
          style={styles.dateNavButton}
        >
          <Ionicons name="chevron-forward" size={20} color={colors.primary} />
        </Pressable>
      </View>

      <View style={styles.quickDates}>
        {[-1, 0, 1, 2, 3].map((offset) => {
          const target = shiftDateIso(salonToday(), offset);
          return (
            <Pressable
              key={target}
              onPress={() => setDate(target)}
              style={({ pressed }) => [
                styles.quickDate,
                target === date && styles.quickDateSelected,
                pressed && styles.pressed,
              ]}
            >
              <Text
                style={[
                  styles.quickDateText,
                  target === date && styles.quickDateTextSelected,
                ]}
              >
                {formatAgendaDate(target)}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {error ? <ErrorBanner message={error} onRetry={() => void load()} /> : null}

      <View style={styles.statsRow}>
        <StatCard label="Atendimentos" value={String(appointments.length)} hint="no dia" />
        <StatCard
          label="Confirmados"
          value={`${confirmedCount}/${appointments.length}`}
          hint="presenças"
          tone={confirmedCount === appointments.length && appointments.length > 0 ? 'success' : 'warning'}
        />
        <StatCard
          label="Previsto"
          value={formatCurrencyBRL(expectedRevenue)}
          hint="em aberto"
          tone="primary"
        />
      </View>

      <View style={styles.actionRow}>
        <View style={styles.actionButton}>
          <Button
            title="Novo agendamento"
            leftIcon={<Ionicons name="add-circle-outline" size={20} color={colors.white} />}
            onPress={() => setNewAppointmentOpen(true)}
          />
        </View>
        <View style={styles.actionButton}>
          <Button
            title="Bloquear horário"
            variant="outline"
            leftIcon={<Ionicons name="lock-closed-outline" size={20} color={colors.primary} />}
            onPress={() => setBlockOpen(true)}
          />
        </View>
      </View>

      {loading ? (
        <View style={styles.loading}>
          <ActivityIndicator color={colors.primary} />
        </View>
      ) : appointments.length === 0 && blocks.length === 0 ? (
        <EmptyState
          icon="calendar-outline"
          title="Agenda livre"
          description="Nenhum agendamento ou bloqueio para este dia. Use “Novo agendamento” para incluir um atendimento manual."
          actionLabel="Novo agendamento"
          onAction={() => setNewAppointmentOpen(true)}
        />
      ) : (
        <View style={styles.list}>
          {appointments.map((item) => (
            <AgendaAppointmentCard
              key={item.appointment.id}
              item={item}
              busy={busyId !== null}
              onConfirm={() =>
                requestConfirm({
                  title: 'Confirmar presença',
                  message: `Marcar ${item.client?.name ?? 'a cliente'} como confirmada?`,
                  confirmLabel: 'Confirmar',
                  action: async () => {
                    await confirmAppointment(item.appointment.id);
                    setSuccessDialog({ open: true, title: 'Presença confirmada', message: 'A presença da cliente foi confirmada com sucesso.' });
                  },
                })
              }
              onComplete={() =>
                requestConfirm({
                  title: 'Concluir atendimento',
                  message: 'Isso credita 1 ponto de fidelidade e abate a multa incluída.',
                  confirmLabel: 'Concluir',
                  action: async () => {
                    await completeAppointment(item.appointment.id);
                    setSuccessDialog({ open: true, title: 'Atendimento concluído', message: 'O atendimento foi concluído e a fidelidade foi creditada.' });
                  },
                })
              }
              onNoShow={() =>
                requestConfirm({
                  title: 'Marcar não comparecimento',
                  message:
                    'Se a política de falta estiver ativa, a multa será aplicada à cliente.',
                  confirmLabel: 'Marcar falta',
                  tone: 'danger',
                  action: async () => {
                    await markNoShow(item.appointment.id);
                    setSuccessDialog({ open: true, title: 'Falta registrada', message: 'A falta foi registrada e a multa (se ativada) foi aplicada.' });
                  },
                })
              }
              onCancel={() =>
                requestConfirm({
                  title: 'Cancelar agendamento',
                  message: 'A administradora pode cancelar mesmo fora do prazo.',
                  confirmLabel: 'Cancelar',
                  tone: 'danger',
                  action: async () => {
                    await cancelAppointment(item.appointment.id, { asAdmin: true });
                    setSuccessDialog({ open: true, title: 'Agendamento cancelado', message: 'O agendamento foi cancelado com sucesso.' });
                  },
                })
              }
              onWaiveFine={() => {
                if (!item.client) return;
                setWaiveTarget({
                  clientId: item.client.id,
                  name: item.client.name,
                  amount: item.client.pending_fine_amount,
                });
              }}
            />
          ))}

          {blocks.length > 0 ? (
            <View style={styles.blockSection}>
              <Text style={styles.sectionTitle}>Bloqueios do dia</Text>
              {blocks.map((block) => (
                <View key={block.id} style={styles.blockRow}>
                  <View style={styles.blockInfo}>
                    <Text style={styles.blockTime}>
                      {formatSalonTime(block.start_time)} – {formatSalonTime(block.end_time)}
                    </Text>
                    <Text style={styles.blockReason}>{block.reason ?? 'Sem motivo'}</Text>
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Remover bloqueio"
                    onPress={() =>
                      requestConfirm({
                        title: 'Remover bloqueio',
                        message: 'O horário voltará a ficar disponível.',
                        confirmLabel: 'Remover',
                        tone: 'danger',
                        action: async () => {
                          await deleteBlockedSlot(block.id);
                          setSuccessDialog({ open: true, title: 'Bloqueio removido', message: 'O bloqueio foi removido e o horário voltou a ficar disponível.' });
                        },
                      })
                    }
                    style={styles.blockDelete}
                  >
                    <Ionicons name="trash-outline" size={18} color={colors.danger} />
                  </Pressable>
                </View>
              ))}
            </View>
          ) : null}
        </View>
      )}

      <NewAppointmentModal
        visible={newAppointmentOpen}
        initialDate={date}
        onClose={() => setNewAppointmentOpen(false)}
        onCreated={() => {
          setSuccessDialog({ open: true, title: 'Agendamento criado', message: 'O agendamento foi criado com sucesso.' });
          void load();
        }}
      />

      <BlockSlotModal
        visible={blockOpen}
        initialDate={date}
        onClose={() => setBlockOpen(false)}
        onCreated={() => {
          setSuccessDialog({ open: true, title: 'Horário bloqueado', message: 'O horário foi bloqueado com sucesso.' });
          void load();
        }}
      />

      <ConfirmDialog
        visible={confirmState !== null}
        title={confirmState?.title ?? ''}
        message={confirmState?.message ?? ''}
        confirmLabel={confirmState?.confirmLabel ?? 'Confirmar'}
        tone={confirmState?.tone ?? 'primary'}
        loading={confirmLoading}
        onConfirm={() => void handleConfirm()}
        onClose={() => setConfirmState(null)}
      />

      <ConfirmDialog
        visible={confirmSignOut}
        title="Sair da conta"
        message="Deseja realmente sair da sua conta?"
        confirmLabel="Sair"
        tone="danger"
        onConfirm={async () => {
          setConfirmSignOut(false);
          await signOut();
          router.replace('/admin-login?signedOut=1' as never);
        }}
        onClose={() => setConfirmSignOut(false)}
      />

      <ConfirmDialog
        visible={waiveTarget !== null}
        title="Perdoar multa"
        message={
          waiveTarget
            ? `Zerar a multa pendente de ${waiveTarget.name} (${formatCurrencyBRL(
                waiveTarget.amount,
              )}) e tirar a cobrança dos agendamentos em aberto?`
            : ''
        }
        confirmLabel="Perdoar"
        tone="primary"
        loading={waiveLoading}
        onConfirm={async () => {
          if (!waiveTarget) return;
          setWaiveLoading(true);
          try {
            await waiveClientFine(waiveTarget.clientId);
            setSuccessDialog({ open: true, title: 'Multa perdoada', message: 'A multa da cliente foi perdoada com sucesso.' });
            setWaiveTarget(null);
            await load();
          } catch (waiveError) {
            setError(getErrorMessage(waiveError));
            setWaiveTarget(null);
          } finally {
            setWaiveLoading(false);
          }
        }}
        onClose={() => setWaiveTarget(null)}
      />
      <AlertDialog
        visible={successDialog.open}
        title={successDialog.title}
        message={successDialog.message}
        onClose={() => setSuccessDialog({ open: false, title: '', message: '' })}
      />

    </Screen>
  );
}

const styles = StyleSheet.create({
  dateNav: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    marginBottom: spacing.md,
  },
  dateNavButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  dateNavCenter: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
  },
  dateNavLabel: {
    fontSize: fontSize.lg,
    fontWeight: '700',
    color: colors.text,
  },
  dateNavSub: {
    fontSize: fontSize.xs,
    color: colors.textMuted,
  },
  quickDates: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginBottom: spacing.lg,
  },
  quickDate: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  quickDateSelected: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  quickDateText: {
    fontSize: fontSize.xs,
    fontWeight: '600',
    color: colors.textMuted,
  },
  quickDateTextSelected: {
    color: colors.white,
  },
  pressed: {
    opacity: 0.85,
  },
  statsRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginBottom: spacing.lg,
  },
  actionRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginBottom: spacing.lg,
  },
  actionButton: {
    flex: 1,
  },
  loading: {
    alignItems: 'center',
    paddingVertical: spacing.xxl,
  },
  list: {
    gap: spacing.md,
  },
  blockSection: {
    marginTop: spacing.md,
    gap: spacing.sm,
  },
  sectionTitle: {
    fontSize: fontSize.md,
    fontWeight: '700',
    color: colors.text,
    marginBottom: spacing.xs,
  },
  blockRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceMuted,
  },
  blockInfo: {
    flex: 1,
    gap: 2,
  },
  blockTime: {
    fontSize: fontSize.sm,
    fontWeight: '600',
    color: colors.text,
  },
  blockReason: {
    fontSize: fontSize.xs,
    color: colors.textMuted,
  },
  blockDelete: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.dangerLight,
  },
});
