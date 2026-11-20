import { Ionicons } from '@expo/vector-icons';
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';

import { AlertDialog } from '@/components/ui/AlertDialog';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Chip } from '@/components/ui/Chip';
import { ErrorBanner } from '@/components/ui/ErrorBanner';
import { Screen } from '@/components/ui/Screen';
import { TextField } from '@/components/ui/TextField';
import { useAuth } from '@/store/auth-context';
import { colors, fontSize, radius, spacing } from '@/constants/theme';
import { getClientServices, getBookingAvailability, createMyAppointment } from '@/services/client';
import { formatCurrencyBRL } from '@/utils/currency';
import { dateBrToIso, formatAgendaDate, formatDuration, formatIsoToBr, formatSalonDateTime, formatTimeInput, salonToday, shiftDateIso } from '@/utils/date';
import { getErrorMessage } from '@/utils/errors';
import { getInitials } from '@/utils/text';
import { SERVICE_CATEGORIES } from '@/constants/business';
import type { Service } from '@/types/database';

export default function ClientBookingScreen() {
  const router = useRouter();
  const { profile } = useAuth();

  const [services, setServices] = useState<Service[]>([]);
  const [loadingServices, setLoadingServices] = useState(true);
  const [servicesError, setServicesError] = useState<string | null>(null);

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [selectedServiceIds, setSelectedServiceIds] = useState<string[]>([]);
  const [date, setDate] = useState(formatIsoToBr(salonToday()));
  const [slots, setSlots] = useState<{ startMs: number; label: string }[]>([]);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [selectedStartMs, setSelectedStartMs] = useState<number | null>(null);
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [successDialog, setSuccessDialog] = useState<{ open: boolean; message: string }>({
    open: false,
    message: '',
  });

  useEffect(() => {
    let active = true;
    setLoadingServices(true);
    setServicesError(null);

    getClientServices()
      .then((list) => {
        if (active) setServices(list);
      })
      .catch((loadError) => {
        if (active) setServicesError(getErrorMessage(loadError));
      })
      .finally(() => {
        if (active) setLoadingServices(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const selectedServices = useMemo(
    () => services.filter((service) => selectedServiceIds.includes(service.id)),
    [services, selectedServiceIds],
  );

  const duration = selectedServices.reduce((sum, service) => sum + service.duration_minutes, 0);
  const subtotal = selectedServices.reduce((sum, service) => sum + Number(service.price), 0);

  const quickDates = useMemo(() => {
    const today = salonToday();
    return [today, shiftDateIso(today, 1), shiftDateIso(today, 2), shiftDateIso(today, 3)];
  }, []);

  useEffect(() => {
    if (step !== 2 || selectedServices.length === 0) {
      if (step !== 3) {
        setSlots([]);
        setSelectedStartMs(null);
      }
      return;
    }

    const parsedDate = dateBrToIso(date);
    if (!parsedDate) return;

    let active = true;
    setSlotsLoading(true);
    setSelectedStartMs(null);

    getBookingAvailability(parsedDate, selectedServices)
      .then((result) => {
        if (active) setSlots(result.map((slot) => ({ startMs: slot.startMs, label: slot.label })));
      })
      .catch((loadError) => {
        if (active) setError(getErrorMessage(loadError));
      })
      .finally(() => {
        if (active) setSlotsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [step, date, selectedServiceIds.join(',')]);

  function toggleService(id: string) {
    setSelectedServiceIds((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : [...current, id],
    );
  }

  async function handleConfirm() {
    if (submitting) return;

    setError(null);

    if (selectedServiceIds.length === 0) {
      setError('Escolha pelo menos um serviço.');
      setStep(1);
      return;
    }

    if (selectedStartMs === null) {
      setError('Escolha um horário disponível.');
      setStep(2);
      return;
    }

    setSubmitting(true);

    try {
      await createMyAppointment({
        serviceIds: selectedServiceIds,
        startMs: selectedStartMs,
        notes: notes.trim() || null,
      });

      const slotDate = new Date(selectedStartMs);
      const dateLabel = slotDate.toLocaleDateString('pt-BR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        timeZone: 'America/Sao_Paulo',
      });
      const timeLabel = slotDate.toLocaleTimeString('pt-BR', {
        hour: '2-digit',
        minute: '2-digit',
        timeZone: 'America/Sao_Paulo',
      });

      setSuccessDialog({
        open: true,
        message: `Agendamento confirmado com sucesso.\n\nData: ${dateLabel}\nHorário: ${timeLabel}`,
      });
    } catch (submitError) {
      setError(getErrorMessage(submitError));
    } finally {
      setSubmitting(false);
    }
  }

  function handleBack() {
    if (step === 1) {
      router.back();
      return;
    }
    setStep((current) => (current === 2 ? 1 : 2));
  }

  return (
    <Screen scroll>
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Voltar"
          onPress={handleBack}
          style={styles.backButton}
        >
          <Ionicons name="chevron-back" size={22} color={colors.primary} />
        </Pressable>
        <View style={styles.headerText}>
          <Text style={styles.eyebrow}>AGENDAMENTO</Text>
          <Text style={styles.title}>
            {step === 1 ? 'Escolha os serviços' : step === 2 ? 'Escolha data e horário' : 'Confirme seu agendamento'}
          </Text>
        </View>
      </View>

      <View style={styles.stepIndicator}>
        {[1, 2, 3].map((item) => (
          <View
            key={item}
            style={[styles.stepDot, item <= step && styles.stepDotActive]}
          />
        ))}
      </View>

      {error ? <ErrorBanner message={error} /> : null}

      {step === 1 ? (
        <>
          {servicesError ? <ErrorBanner message={servicesError} /> : null}

          {loadingServices ? (
            <View style={styles.loading}>
              <ActivityIndicator color={colors.primary} />
            </View>
          ) : (
            <>
              {SERVICE_CATEGORIES.map((category) => {
                const categoryServices = services.filter(
                  (service) => service.category === category && service.is_active,
                );

                if (categoryServices.length === 0) return null;

                return (
                  <View key={category} style={styles.categoryBlock}>
                    <Text style={styles.categoryTitle}>{category}</Text>
                    {categoryServices.map((service) => {
                      const selected = selectedServiceIds.includes(service.id);
                      return (
                        <Pressable
                          key={service.id}
                          onPress={() => toggleService(service.id)}
                          style={({ pressed }) => [
                            styles.serviceRow,
                            selected && styles.serviceRowSelected,
                            pressed && styles.pressed,
                          ]}
                        >
                          <View style={styles.serviceCheckbox}>
                            <Ionicons
                              name={selected ? 'checkbox' : 'square-outline'}
                              size={22}
                              color={selected ? colors.primary : colors.textMuted}
                            />
                          </View>
                          <View style={styles.serviceText}>
                            <Text style={styles.serviceName}>{service.name}</Text>
                            <Text style={styles.serviceMeta}>
                              {formatDuration(service.duration_minutes)} · {formatCurrencyBRL(service.price)}
                            </Text>
                          </View>
                          {service.before_after_images.length > 0 ? (
                            <Pressable
                              onPress={() => setPhotoPreview(service.before_after_images[0])}
                              style={styles.photoButton}
                            >
                              <Ionicons name="images-outline" size={20} color={colors.primary} />
                            </Pressable>
                          ) : null}
                        </Pressable>
                      );
                    })}
                  </View>
                );
              })}

              {selectedServices.length > 0 ? (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.galleryRow}
                >
                  {selectedServices.flatMap((service) =>
                    service.before_after_images.map((url) => (
                      <Pressable key={url} onPress={() => setPhotoPreview(url)}>
                        <Image source={{ uri: url }} style={styles.galleryThumb} />
                      </Pressable>
                    )),
                  )}
                </ScrollView>
              ) : null}
            </>
          )}

          {selectedServiceIds.length > 0 ? (
            <View style={styles.bottomBar}>
              <View style={styles.bottomInfo}>
                <Text style={styles.bottomLabel}>
                  {selectedServiceIds.length} serviço(s) · {formatDuration(duration)}
                </Text>
                <Text style={styles.bottomValue}>{formatCurrencyBRL(subtotal)}</Text>
              </View>
              <Button
                title="Continuar"
                onPress={() => setStep(2)}
                style={styles.bottomButton}
              />
            </View>
          ) : null}
        </>
      ) : null}

      {step === 2 ? (
        <>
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

          {slotsLoading ? (
            <View style={styles.loading}>
              <ActivityIndicator color={colors.primary} />
              <Text style={styles.loadingText}>Buscando horários livres...</Text>
            </View>
          ) : slots.length > 0 ? (
            <View style={styles.slotGrid}>
              {slots.map((slot) => (
                <Chip
                  key={slot.startMs}
                  label={slot.label}
                  selected={selectedStartMs === slot.startMs}
                  onPress={() => setSelectedStartMs(slot.startMs)}
                  size="md"
                />
              ))}
            </View>
          ) : (
            <Text style={styles.emptyText}>Nenhum horário livre neste dia.</Text>
          )}

          <View style={styles.stepActions}>
            <Button title="Voltar" variant="ghost" onPress={() => setStep(1)} />
            <Button
              title="Continuar"
              disabled={selectedStartMs === null}
              onPress={() => setStep(3)}
            />
          </View>
        </>
      ) : null}

      {step === 3 ? (
        <>
          <Card style={styles.summaryCard}>
            <Text style={styles.summaryTitle}>Resumo do agendamento</Text>
            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>Serviços</Text>
              <Text style={styles.summaryValue}>
                {selectedServices.map((service) => service.name).join(' + ')}
              </Text>
            </View>
            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>Data e horário</Text>
              <Text style={styles.summaryValue}>
                {selectedStartMs
                  ? formatSalonDateTime(new Date(selectedStartMs).toISOString())
                  : '—'}
              </Text>
            </View>
            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>Duração total</Text>
              <Text style={styles.summaryValue}>{formatDuration(duration)}</Text>
            </View>
            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>Subtotal</Text>
              <Text style={styles.summaryValue}>{formatCurrencyBRL(subtotal)}</Text>
            </View>
            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>Multa anterior</Text>
              <Text style={styles.summaryValue}>
                {formatCurrencyBRL(profile?.pending_fine_amount ?? 0)}
              </Text>
            </View>
            <View style={[styles.summaryRow, styles.summaryTotal]}>
              <Text style={styles.summaryTotalLabel}>Total</Text>
              <Text style={styles.summaryTotalValue}>
                {formatCurrencyBRL(subtotal + (profile?.pending_fine_amount ?? 0))}
              </Text>
            </View>
          </Card>

          <TextField
            label="Observações (opcional)"
            value={notes}
            onChangeText={setNotes}
            placeholder="Ex.: prefiro cera quente"
            multiline
          />

          <View style={styles.stepActions}>
            <Button title="Voltar" variant="ghost" onPress={() => setStep(2)} />
            <Button
              title="Confirmar agendamento"
              loading={submitting}
              disabled={submitting || selectedStartMs === null}
              onPress={() => void handleConfirm()}
            />
          </View>
        </>
      ) : null}

      <Modal
        visible={photoPreview !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setPhotoPreview(null)}
      >
        <Pressable style={styles.photoOverlay} onPress={() => setPhotoPreview(null)}>
          {photoPreview ? <Image source={{ uri: photoPreview }} style={styles.photoFull} /> : null}
        </Pressable>
      </Modal>
      <AlertDialog
        visible={successDialog.open}
        title="Agendamento confirmado"
        message={successDialog.message}
        onClose={() => {
          setSuccessDialog({ open: false, message: '' });
          router.replace('/client/appointments?created=1' as never);
        }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginBottom: spacing.lg,
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  headerText: {
    flex: 1,
    gap: 2,
  },
  eyebrow: {
    fontSize: 11,
    letterSpacing: 3,
    fontWeight: '700',
    color: colors.accent,
  },
  title: {
    fontSize: fontSize.lg,
    fontWeight: '700',
    color: colors.text,
  },
  stepIndicator: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginBottom: spacing.lg,
  },
  stepDot: {
    flex: 1,
    height: 4,
    borderRadius: radius.pill,
    backgroundColor: colors.border,
  },
  stepDotActive: {
    backgroundColor: colors.primary,
  },
  loading: {
    alignItems: 'center',
    paddingVertical: spacing.xxl,
    gap: spacing.md,
  },
  loadingText: {
    fontSize: fontSize.sm,
    color: colors.textMuted,
  },
  categoryBlock: {
    gap: spacing.sm,
    marginBottom: spacing.lg,
  },
  categoryTitle: {
    fontSize: fontSize.xs,
    fontWeight: '700',
    letterSpacing: 1,
    textTransform: 'uppercase',
    color: colors.accentDark,
  },
  serviceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceMuted,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  serviceRowSelected: {
    borderColor: colors.primary,
    backgroundColor: colors.primaryLight,
  },
  serviceCheckbox: {
    width: 24,
    alignItems: 'center',
  },
  serviceText: {
    flex: 1,
    gap: 2,
  },
  serviceName: {
    fontSize: fontSize.md,
    fontWeight: '600',
    color: colors.text,
  },
  serviceMeta: {
    fontSize: fontSize.xs,
    color: colors.textMuted,
  },
  photoButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
  },
  pressed: {
    opacity: 0.85,
  },
  galleryRow: {
    gap: spacing.sm,
    paddingVertical: spacing.sm,
  },
  galleryThumb: {
    width: 72,
    height: 72,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceMuted,
  },
  bottomBar: {
    position: 'relative',
    marginTop: spacing.lg,
    padding: spacing.lg,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    gap: spacing.md,
  },
  bottomInfo: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  bottomLabel: {
    fontSize: fontSize.sm,
    color: colors.textMuted,
  },
  bottomValue: {
    fontSize: fontSize.lg,
    fontWeight: '700',
    color: colors.primary,
  },
  bottomButton: {
    width: '100%',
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
  emptyText: {
    fontSize: fontSize.sm,
    color: colors.textMuted,
    fontStyle: 'italic',
    marginBottom: spacing.lg,
  },
  stepActions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.md,
    marginTop: spacing.lg,
  },
  summaryCard: {
    gap: spacing.sm,
    marginBottom: spacing.lg,
  },
  summaryTitle: {
    fontSize: fontSize.md,
    fontWeight: '700',
    color: colors.text,
    marginBottom: spacing.xs,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: spacing.md,
    paddingVertical: spacing.xs,
  },
  summaryLabel: {
    fontSize: fontSize.sm,
    color: colors.textMuted,
    flex: 1,
  },
  summaryValue: {
    fontSize: fontSize.sm,
    fontWeight: '600',
    color: colors.text,
    textAlign: 'right',
    flex: 1,
  },
  summaryTotal: {
    borderTopWidth: 1,
    borderTopColor: colors.border,
    marginTop: spacing.xs,
    paddingTop: spacing.sm,
  },
  summaryTotalLabel: {
    fontSize: fontSize.md,
    fontWeight: '700',
    color: colors.text,
  },
  summaryTotalValue: {
    fontSize: fontSize.md,
    fontWeight: '700',
    color: colors.primary,
  },
  photoOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.85)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
  },
  photoFull: {
    width: '100%',
    height: '80%',
    borderRadius: radius.lg,
  },
});
