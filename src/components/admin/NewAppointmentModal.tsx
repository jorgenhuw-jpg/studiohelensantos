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

import { Button } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { ErrorBanner } from '@/components/ui/ErrorBanner';
import { ModalSheet } from '@/components/ui/ModalSheet';
import { TextField } from '@/components/ui/TextField';
import { SERVICE_CATEGORIES } from '@/constants/business';
import { colors, fontSize, radius, spacing } from '@/constants/theme';
import { listCategoryNames } from '@/services/categories';
import { createAppointment } from '@/services/scheduling';
import { getActiveServices } from '@/services/scheduling';
import { listClients } from '@/services/admin';
import { getAvailableSlots } from '@/services/scheduling';
import { formatCurrencyBRL } from '@/utils/currency';
import { dateBrToIso, formatAgendaDate, formatDuration, formatIsoToBr, formatTimeInput, salonToday, shiftDateIso } from '@/utils/date';
import { getErrorMessage } from '@/utils/errors';
import { getInitials, normalizeSearch } from '@/utils/text';
import type { Service, User } from '@/types/database';

interface NewAppointmentModalProps {
  visible: boolean;
  initialDate: string;
  onClose: () => void;
  onCreated: () => void;
}

export function NewAppointmentModal({
  visible,
  initialDate,
  onClose,
  onCreated,
}: NewAppointmentModalProps) {
  const [clients, setClients] = useState<User[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [categories, setCategories] = useState<string[]>([...SERVICE_CATEGORIES]);
  const [loadingData, setLoadingData] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [selectedClientId, setSelectedClientId] = useState<string | null>(null);
  const [selectedServiceIds, setSelectedServiceIds] = useState<string[]>([]);
  const [date, setDate] = useState(initialDate);
  const [slots, setSlots] = useState<{ startMs: number; label: string }[]>([]);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [selectedStartMs, setSelectedStartMs] = useState<number | null>(null);
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;

    setDate(initialDate);
    setSelectedStartMs(null);
    setError(null);

    let active = true;

    setLoadingData(true);
    setDataError(null);

    Promise.all([
      listClients(),
      getActiveServices(),
      listCategoryNames().catch(() => [...SERVICE_CATEGORIES]),
    ])
      .then(([clientList, serviceList, categoryList]) => {
        if (!active) return;
        setClients(clientList);
        setServices(serviceList);
        // Inclui categorias de serviços já cadastrados mesmo que a categoria
        // tenha sido desativada, para não esconder serviços ativos.
        const names = new Set<string>(
          categoryList.length > 0 ? categoryList : [...SERVICE_CATEGORIES],
        );
        serviceList.forEach((service) => names.add(service.category));
        setCategories([...names]);
      })
      .catch((loadError) => {
        if (active) setDataError(getErrorMessage(loadError));
      })
      .finally(() => {
        if (active) setLoadingData(false);
      });

    return () => {
      active = false;
    };
  }, [visible, initialDate]);

  const selectedClient = useMemo(
    () => clients.find((client) => client.id === selectedClientId) ?? null,
    [clients, selectedClientId],
  );

  const selectedServices = useMemo(
    () => services.filter((service) => selectedServiceIds.includes(service.id)),
    [services, selectedServiceIds],
  );

  const duration = selectedServices.reduce(
    (sum, service) => sum + service.duration_minutes,
    0,
  );

  const subtotal = selectedServices.reduce((sum, service) => sum + Number(service.price), 0);
  const fine = selectedClient?.pending_fine_amount ?? 0;
  const total = subtotal + fine;

  const filteredClients = useMemo(() => {
    const needle = normalizeSearch(search);

    if (!needle) return clients.slice(0, 8);

    return clients
      .filter((client) => {
        const haystack = normalizeSearch(`${client.name} ${client.cpf ?? ''} ${client.whatsapp ?? ''}`);
        return haystack.includes(needle);
      })
      .slice(0, 12);
  }, [clients, search]);

  useEffect(() => {
    if (!visible || selectedServices.length === 0 || !dateBrToIso(date)) {
      setSlots([]);
      setSelectedStartMs(null);
      return;
    }

    const parsedDate = dateBrToIso(date);
    if (!parsedDate) return;

    let active = true;

    setSlotsLoading(true);
    setSelectedStartMs(null);

    getAvailableSlots({ date: parsedDate, services: selectedServices })
      .then((result) => {
        if (!active) return;
        setSlots(result.map((slot) => ({ startMs: slot.startMs, label: slot.label })));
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
  }, [visible, date, selectedServiceIds.join(',')]);

  const quickDates = useMemo(() => {
    const today = salonToday();
    return [today, shiftDateIso(today, 1), shiftDateIso(today, 2)];
  }, []);

  function toggleService(id: string) {
    setSelectedServiceIds((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : [...current, id],
    );
  }

  async function handleSubmit() {
    if (submitting) return;

    setError(null);

    if (!selectedClientId) {
      setError('Escolha a cliente.');
      return;
    }

    if (selectedServiceIds.length === 0) {
      setError('Escolha pelo menos um serviço.');
      return;
    }

    const parsedDate = dateBrToIso(date);
    if (!parsedDate) {
      setError('Informe uma data válida no formato dd/mm/aaaa.');
      return;
    }

    if (selectedStartMs === null) {
      setError('Escolha um horário disponível.');
      return;
    }

    setSubmitting(true);

    try {
      await createAppointment({
        serviceIds: selectedServiceIds,
        startMs: selectedStartMs,
        clientId: selectedClientId,
        notes: notes.trim() || null,
      });

      onCreated();
      onClose();
    } catch (submitError) {
      setError(getErrorMessage(submitError));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <ModalSheet
      visible={visible}
      title="Novo agendamento"
      subtitle="Agendamento manual pela administradora. O horário precisa estar livre."
      onClose={onClose}
      size="lg"
      footer={
        <Button
          title="Criar agendamento"
          size="lg"
          loading={submitting}
          disabled={submitting}
          onPress={handleSubmit}
        />
      }
    >
      {dataError ? <ErrorBanner message={dataError} /> : null}
      {error ? <ErrorBanner message={error} tone="warning" /> : null}

      {loadingData ? (
        <View style={styles.loading}>
          <ActivityIndicator color={colors.primary} />
        </View>
      ) : (
        <>
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Cliente</Text>
            {selectedClient ? (
              <View style={styles.selectedClient}>
                <View style={styles.avatar}>
                  <Text style={styles.avatarText}>{getInitials(selectedClient.name)}</Text>
                </View>
                <View style={styles.selectedClientText}>
                  <Text style={styles.selectedClientName}>{selectedClient.name}</Text>
                  <Text style={styles.selectedClientMeta}>
                    {selectedClient.whatsapp
                      ? selectedClient.whatsapp
                      : 'Sem WhatsApp'}
                    {selectedClient.pending_fine_amount > 0
                      ? ` · Multa ${formatCurrencyBRL(selectedClient.pending_fine_amount)}`
                      : ''}
                  </Text>
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Trocar cliente"
                  onPress={() => setSelectedClientId(null)}
                  style={styles.removeButton}
                >
                  <Ionicons name="close" size={18} color={colors.textMuted} />
                </Pressable>
              </View>
            ) : (
              <>
                <TextField
                  label="Buscar cliente"
                  value={search}
                  onChangeText={setSearch}
                  placeholder="Nome ou CPF"
                  leftIcon="search-outline"
                  autoCapitalize="words"
                />
                <View style={styles.clientList}>
                  {filteredClients.length === 0 ? (
                    <Text style={styles.emptyText}>Nenhuma cliente encontrada.</Text>
                  ) : (
                    filteredClients.map((client) => (
                      <Pressable
                        key={client.id}
                        onPress={() => setSelectedClientId(client.id)}
                        style={({ pressed }) => [
                          styles.clientRow,
                          pressed && styles.pressed,
                        ]}
                      >
                        <View style={styles.avatarSmall}>
                          <Text style={styles.avatarSmallText}>{getInitials(client.name)}</Text>
                        </View>
                        <View style={styles.clientRowText}>
                          <Text style={styles.clientRowName} numberOfLines={1}>
                            {client.name}
                          </Text>
                          <Text style={styles.clientRowMeta} numberOfLines={1}>
                            {client.whatsapp ? client.whatsapp : 'Sem WhatsApp'}
                          </Text>
                        </View>
                        {client.pending_fine_amount > 0 ? (
                          <Text style={styles.clientRowFine}>
                            {formatCurrencyBRL(client.pending_fine_amount)}
                          </Text>
                        ) : null}
                      </Pressable>
                    ))
                  )}
                </View>
              </>
            )}
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Serviços</Text>
            {categories.map((category) => {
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
                            size={20}
                            color={selected ? colors.primary : colors.textMuted}
                          />
                        </View>
                        <View style={styles.serviceText}>
                          <Text style={styles.serviceName}>{service.name}</Text>
                          <Text style={styles.serviceMeta}>
                            {formatDuration(service.duration_minutes)} ·{' '}
                            {formatCurrencyBRL(service.price)}
                          </Text>
                        </View>
                      </Pressable>
                    );
                  })}
                </View>
              );
            })}
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Data e horário</Text>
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
              <View style={styles.loadingRow}>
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
            ) : selectedServices.length > 0 ? (
              <Text style={styles.emptyText}>Nenhum horário livre neste dia.</Text>
            ) : (
              <Text style={styles.emptyText}>Escolha os serviços para ver os horários.</Text>
            )}
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Observações (opcional)</Text>
            <TextField
              label="Notas"
              value={notes}
              onChangeText={setNotes}
              placeholder="Ex.: cliente prefere cera quente"
              multiline
            />
          </View>

          {selectedServices.length > 0 ? (
            <View style={styles.summary}>
              <Text style={styles.summaryTitle}>Resumo</Text>
              <View style={styles.summaryRow}>
                <Text style={styles.summaryLabel}>Subtotal dos serviços</Text>
                <Text style={styles.summaryValue}>{formatCurrencyBRL(subtotal)}</Text>
              </View>
              <View style={styles.summaryRow}>
                <Text style={styles.summaryLabel}>Duração total</Text>
                <Text style={styles.summaryValue}>{formatDuration(duration)}</Text>
              </View>
              {fine > 0 ? (
                <View style={styles.summaryRow}>
                  <Text style={styles.summaryLabel}>Multa anterior incluída</Text>
                  <Text style={[styles.summaryValue, { color: colors.warning }]}>
                    {formatCurrencyBRL(fine)}
                  </Text>
                </View>
              ) : null}
              <View style={[styles.summaryRow, styles.summaryTotal]}>
                <Text style={styles.summaryTotalLabel}>Total</Text>
                <Text style={styles.summaryTotalValue}>{formatCurrencyBRL(total)}</Text>
              </View>
            </View>
          ) : null}
        </>
      )}
    </ModalSheet>
  );
}

const styles = StyleSheet.create({
  loading: {
    alignItems: 'center',
    paddingVertical: spacing.xxl,
  },
  section: {
    gap: spacing.md,
  },
  sectionTitle: {
    fontSize: fontSize.md,
    fontWeight: '700',
    color: colors.text,
  },
  selectedClient: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceMuted,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primaryLight,
  },
  avatarText: {
    fontSize: fontSize.md,
    fontWeight: '700',
    color: colors.primaryDark,
  },
  selectedClientText: {
    flex: 1,
    gap: 2,
  },
  selectedClientName: {
    fontSize: fontSize.md,
    fontWeight: '700',
    color: colors.text,
  },
  selectedClientMeta: {
    fontSize: fontSize.xs,
    color: colors.textMuted,
  },
  removeButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
  },
  clientList: {
    gap: spacing.xs,
    marginTop: spacing.sm,
  },
  clientRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceMuted,
  },
  avatarSmall: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primaryLight,
  },
  avatarSmallText: {
    fontSize: fontSize.sm,
    fontWeight: '700',
    color: colors.primaryDark,
  },
  clientRowText: {
    flex: 1,
    gap: 2,
  },
  clientRowName: {
    fontSize: fontSize.sm,
    fontWeight: '600',
    color: colors.text,
  },
  clientRowMeta: {
    fontSize: fontSize.xs,
    color: colors.textMuted,
  },
  clientRowFine: {
    fontSize: fontSize.xs,
    fontWeight: '700',
    color: colors.danger,
  },
  categoryBlock: {
    gap: spacing.xs,
  },
  categoryTitle: {
    fontSize: fontSize.xs,
    fontWeight: '700',
    letterSpacing: 1,
    textTransform: 'uppercase',
    color: colors.accentDark,
    marginTop: spacing.xs,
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
    fontSize: fontSize.sm,
    fontWeight: '600',
    color: colors.text,
  },
  serviceMeta: {
    fontSize: fontSize.xs,
    color: colors.textMuted,
  },
  pressed: {
    opacity: 0.85,
  },
  quickDates: {
    flexDirection: 'row',
    gap: spacing.sm,
    flexWrap: 'wrap',
  },
  slotGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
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
  },
  summary: {
    padding: spacing.lg,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceMuted,
    gap: spacing.xs,
  },
  summaryTitle: {
    fontSize: fontSize.sm,
    fontWeight: '700',
    color: colors.text,
    marginBottom: spacing.xs,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  summaryLabel: {
    fontSize: fontSize.sm,
    color: colors.textMuted,
  },
  summaryValue: {
    fontSize: fontSize.sm,
    fontWeight: '600',
    color: colors.text,
  },
  summaryTotal: {
    marginTop: spacing.xs,
    paddingTop: spacing.xs,
    borderTopWidth: 1,
    borderTopColor: colors.border,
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
});
