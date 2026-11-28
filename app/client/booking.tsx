import { Ionicons } from '@expo/vector-icons';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';

import { AvailabilityCalendar } from '@/components/booking/AvailabilityCalendar';
import { AlertDialog } from '@/components/ui/AlertDialog';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Chip } from '@/components/ui/Chip';
import { ErrorBanner } from '@/components/ui/ErrorBanner';
import { Screen } from '@/components/ui/Screen';
import { TextField } from '@/components/ui/TextField';
import { useAuth } from '@/store/auth-context';
import { colors, fontSize, radius, spacing } from '@/constants/theme';

function formatPhotoBytes(bytes: number | null): string {
  if (!bytes) return 'não informado';
  return bytes >= 1024 * 1024
    ? `${(bytes / 1024 / 1024).toFixed(1)} MB`
    : `${Math.round(bytes / 1024)} KB`;
}
import {
  getClientServices,
  getBookingAvailability,
  getMonthBookingAvailability,
  createMyAppointment,
  getMyLoyalty,
} from '@/services/client';
import { listCategoryNames } from '@/services/categories';
import { signServiceImages } from '@/services/service-images';
import {
  describePhotoCheck,
  getPhotoDiagnosticsEnabled,
  inspectPhotoUrl,
  redactPhotoUrl,
  type PhotoUrlCheck,
} from '@/services/photo-diagnostics';
import { formatCurrencyBRL } from '@/utils/currency';
import {
  formatAgendaDate,
  formatDuration,
  formatIsoToBr,
  formatSalonDateTime,
  formatTimeInput,
  salonToday,
  shiftDateIso,
} from '@/utils/date';
import { getErrorMessage } from '@/utils/errors';
import { eligibleLoyaltySubtotal } from '@/utils/loyalty';
import { getInitials } from '@/utils/text';
import {
  BOOKING_WINDOW_DAYS,
  LOYALTY_MAX_REDEEM_POINTS,
  LOYALTY_TERMS_VERSION,
  SERVICE_CATEGORIES,
} from '@/constants/business';
import type { Service } from '@/types/database';

export default function ClientBookingScreen() {
  const router = useRouter();
  const { profile } = useAuth();

  const [services, setServices] = useState<Service[]>([]);
  const [categories, setCategories] = useState<string[]>([...SERVICE_CATEGORIES]);
  const [loadingServices, setLoadingServices] = useState(true);
  const [servicesError, setServicesError] = useState<string | null>(null);

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [selectedServiceIds, setSelectedServiceIds] = useState<string[]>([]);
  const [date, setDate] = useState(salonToday());
  const [slots, setSlots] = useState<{ startMs: number; label: string }[]>([]);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [availableDates, setAvailableDates] = useState<string[]>([]);
  const [availabilityLoading, setAvailabilityLoading] = useState(false);
  const [selectedStartMs, setSelectedStartMs] = useState<number | null>(null);
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [loyaltyBalance, setLoyaltyBalance] = useState(0);
  const [useLoyalty, setUseLoyalty] = useState(false);
  const [loyaltyInput, setLoyaltyInput] = useState('');
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [loyaltyInfo, setLoyaltyInfo] = useState<{
    open: boolean;
    title: string;
    message: string;
  }>({ open: false, title: '', message: '' });

  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [photoDiagnosticsOn, setPhotoDiagnosticsOn] = useState(false);
  const [photoCheck, setPhotoCheck] = useState<PhotoUrlCheck | null>(null);
  const [photoNote, setPhotoNote] = useState<string | null>(null);
  const [photoCsp, setPhotoCsp] = useState<string | null>(null);
  const photoRequestRef = useRef(0);
  const [successDialog, setSuccessDialog] = useState<{ open: boolean; message: string }>({
    open: false,
    message: '',
  });

  function openPhotoPreview(url: string) {
    const requestId = ++photoRequestRef.current;
    setPhotoError(null);
    setPhotoCheck(null);
    setPhotoNote(null);
    setPhotoCsp(null);
    setPhotoPreview(url);

    // A URL pode ter expirado desde o carregamento da vitrine: renova antes de
    // mostrar a imagem em tamanho completo.
    void (async () => {
      const [signed] = await signServiceImages([{ before_after_images: [url] }]);
      const fresh = signed.before_after_images?.[0];
      if (photoRequestRef.current !== requestId) return;

      if (fresh) {
        const renewed = fresh !== url;
        setPhotoNote(
          renewed
            ? null
            : 'Não foi possível gerar a URL assinada; a foto ficou sem endereço válido.',
        );
        setPhotoPreview((current) => (current === url ? fresh : current));
        // Sem assinatura nova, o valor é só o caminho do banco: consultá-lo
        // cairia no rewrite do site e mostraria um falso HTTP 200/206.
        if (photoDiagnosticsOn && renewed) {
          setPhotoCheck(await inspectPhotoUrl(fresh));
        }
      } else {
        setPhotoNote(
          'Não foi possível gerar a URL assinada; a foto ficou sem endereço válido.',
        );
      }
    })();
  }

  function closePhotoPreview() {
    photoRequestRef.current += 1;
    setPhotoPreview(null);
    setPhotoError(null);
    setPhotoCheck(null);
    setPhotoNote(null);
    setPhotoCsp(null);
  }

  useEffect(() => {
    let active = true;
    setLoadingServices(true);
    setServicesError(null);

    Promise.all([
      getClientServices(),
      listCategoryNames().catch(() => [...SERVICE_CATEGORIES]),
      getPhotoDiagnosticsEnabled().catch(() => false),
    ])
      .then(([list, categoryList, diagnosticsEnabled]) => {
        if (!active) return;
        setServices(list);
        setPhotoDiagnosticsOn(diagnosticsEnabled);
        // Categorias desativadas continuam válidas para serviços já ativos.
        const names = new Set<string>(
          categoryList.length > 0 ? categoryList : [...SERVICE_CATEGORIES],
        );
        list.forEach((service) => names.add(service.category));
        setCategories([...names]);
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

  // CSP bloqueia a imagem no navegador antes do `onError` do <Image>: captura
  // a violação diretamente quando o diagnóstico está ligado.
  useEffect(() => {
    if (!photoDiagnosticsOn || photoPreview === null || Platform.OS !== 'web') return;
    if (typeof document === 'undefined') return;

    const handler = (event: Event) => {
      const violation = event as SecurityPolicyViolationEvent;
      if (!violation.blockedURI) return;
      setPhotoCsp(
        `${violation.effectiveDirective || 'CSP'}: ${redactPhotoUrl(violation.blockedURI)}`,
      );
    };

    document.addEventListener('securitypolicyviolation', handler);
    return () => document.removeEventListener('securitypolicyviolation', handler);
  }, [photoDiagnosticsOn, photoPreview]);

  useEffect(() => {
    let active = true;
    getMyLoyalty()
      .then((card) => {
        if (active) setLoyaltyBalance(card?.points ?? 0);
      })
      .catch(() => {
        if (active) setLoyaltyBalance(0);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    setTermsAccepted(
      Boolean(profile?.loyalty_terms_accepted_at) &&
        profile?.loyalty_terms_version === LOYALTY_TERMS_VERSION,
    );
  }, [profile?.loyalty_terms_accepted_at, profile?.loyalty_terms_version]);

  const selectedServices = useMemo(
    () => services.filter((service) => selectedServiceIds.includes(service.id)),
    [services, selectedServiceIds],
  );

  const duration = selectedServices.reduce((sum, service) => sum + service.duration_minutes, 0);
  const subtotal = selectedServices.reduce((sum, service) => sum + Number(service.price), 0);

  const hasPromotionalService = selectedServices.some((service) => service.is_promotional_package);
  const eligibleSubtotal = eligibleLoyaltySubtotal(selectedServices);
  const maxUsablePoints = Math.min(LOYALTY_MAX_REDEEM_POINTS, Math.floor(eligibleSubtotal));

  useEffect(() => {
    if (selectedServices.length > 0 && maxUsablePoints < 1 && useLoyalty) {
      setUseLoyalty(false);
      setLoyaltyInput('');
    }
  }, [maxUsablePoints, selectedServices.length, useLoyalty]);

  const requestedLoyaltyPoints = useLoyalty
    ? Math.min(Number(loyaltyInput || 0), maxUsablePoints)
    : 0;
  const loyaltyDiscount = Math.min(requestedLoyaltyPoints, eligibleSubtotal);
  const bookingTotal = Math.max(0, subtotal + (profile?.pending_fine_amount ?? 0) - loyaltyDiscount);

  const bookingWindow = useMemo(() => {
    const today = salonToday();
    return {
      today,
      maxDate: shiftDateIso(today, BOOKING_WINDOW_DAYS),
    };
  }, []);

  const quickDates = useMemo(
    () => [
      bookingWindow.today,
      shiftDateIso(bookingWindow.today, 1),
      shiftDateIso(bookingWindow.today, 2),
      shiftDateIso(bookingWindow.today, 3),
    ],
    [bookingWindow.today],
  );

  useEffect(() => {
    if (step !== 2 || selectedServices.length === 0) {
      setAvailableDates([]);
      return;
    }

    let active = true;
    setAvailabilityLoading(true);

    getMonthBookingAvailability({
      fromDate: bookingWindow.today,
      toDate: bookingWindow.maxDate,
      services: selectedServices,
    })
      .then((result) => {
        if (active) setAvailableDates(result);
      })
      .catch((loadError) => {
        if (active) {
          setAvailableDates([]);
          setError(getErrorMessage(loadError));
        }
      })
      .finally(() => {
        if (active) setAvailabilityLoading(false);
      });

    return () => {
      active = false;
    };
  }, [step, selectedServices, bookingWindow.today, bookingWindow.maxDate]);

  useEffect(() => {
    if (step !== 2 || selectedServices.length === 0) {
      if (step !== 3) {
        setSlots([]);
        setSelectedStartMs(null);
      }
      return;
    }

    let active = true;
    setSlotsLoading(true);
    setSelectedStartMs(null);

    getBookingAvailability(date, selectedServices)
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

    if (useLoyalty) {
      if (!termsAccepted) {
        setLoyaltyInfo({
          open: true,
          title: 'Leia as regras da fidelidade',
          message:
            'Antes de usar seus pontos, acesse “Ver regras da fidelidade”, leia e confirme que concordou.',
        });
        return;
      }
      if (maxUsablePoints < 1) {
        setLoyaltyInfo({
          open: true,
          title: 'Sem serviços elegíveis',
          message: 'Pacotes promocionais não permitem desconto por pontos de fidelidade.',
        });
        return;
      }
      if (loyaltyBalance < 1) {
        setLoyaltyInfo({
          open: true,
          title: 'Você ainda não tem pontos',
          message:
            'Você precisa ter pelo menos 1 ponto para trocar por desconto. Cada procedimento elegível concluído vale 1 ponto (R$ 1,00).',
        });
        return;
      }
      const points = Number(loyaltyInput || 0);
      if (!Number.isInteger(points) || points < 1 || points > maxUsablePoints) {
        setLoyaltyInfo({
          open: true,
          title: 'Quantidade de pontos inválida',
          message: `Você pode trocar de 1 a ${maxUsablePoints} pontos neste agendamento (até ${formatCurrencyBRL(eligibleSubtotal)} em serviços elegíveis).`,
        });
        return;
      }
      if (points > loyaltyBalance) {
        setLoyaltyInfo({
          open: true,
          title: loyaltyBalance > maxUsablePoints ? 'Limite por troca' : 'Pontos insuficientes',
          message:
            loyaltyBalance > maxUsablePoints
              ? `Você tem ${loyaltyBalance} pontos, mas só pode usar até ${maxUsablePoints} neste agendamento. Os demais ficam salvos para a próxima troca.`
              : `Você tem ${loyaltyBalance} ponto(s) disponível(is). Informe uma quantidade até o seu saldo.`,
        });
        return;
      }
    }

    setSubmitting(true);

    try {
      await createMyAppointment({
        serviceIds: selectedServiceIds,
        startMs: selectedStartMs,
        notes: notes.trim() || null,
        loyaltyPoints: requestedLoyaltyPoints,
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
                              size={22}
                              color={selected ? colors.primary : colors.textMuted}
                            />
                          </View>
                          <View style={styles.serviceText}>
                            <Text style={styles.serviceName}>{service.name}</Text>
                            <Text style={styles.serviceMeta}>
                              {formatDuration(service.duration_minutes)} · {formatCurrencyBRL(service.price)}
                            </Text>
                            {service.is_promotional_package && service.promo_end_date ? (
                              <Text style={styles.promoValidity}>
                                Válido até {formatIsoToBr(service.promo_end_date)}
                              </Text>
                            ) : null}
                          </View>
                          {service.before_after_images.length > 0 ? (
                            <Pressable
                              onPress={(event) => {
                                event.stopPropagation();
                                openPhotoPreview(service.before_after_images[0]);
                              }}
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
                      <Pressable key={url} onPress={() => openPhotoPreview(url)}>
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
                selected={date === quickDate}
                onPress={() => setDate(quickDate)}
                size="md"
              />
            ))}
          </View>

          <AvailabilityCalendar
            availableDates={availableDates}
            selectedDate={date}
            today={bookingWindow.today}
            maxDate={bookingWindow.maxDate}
            loading={availabilityLoading}
            onSelectDate={setDate}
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
            <Text style={styles.emptyText}>
              {availableDates.includes(date)
                ? 'Nenhum horário livre neste dia.'
                : 'Escolha um dia em lilás para ver os horários disponíveis.'}
            </Text>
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
            {loyaltyDiscount > 0 ? (
              <View style={styles.summaryRow}>
                <Text style={styles.summaryLabel}>Desconto fidelidade</Text>
                <Text style={[styles.summaryValue, styles.discountValue]}>
                  − {formatCurrencyBRL(loyaltyDiscount)}
                </Text>
              </View>
            ) : null}
            <View style={[styles.summaryRow, styles.summaryTotal]}>
              <Text style={styles.summaryTotalLabel}>Total</Text>
              <Text style={styles.summaryTotalValue}>{formatCurrencyBRL(bookingTotal)}</Text>
            </View>
          </Card>

          <Card style={styles.loyaltyCard}>
            <View style={styles.loyaltyHeader}>
              <Ionicons name="gift-outline" size={20} color={colors.accentDark} />
              <Text style={styles.loyaltyTitle}>Usar pontos da fidelidade</Text>
            </View>

            <Text style={styles.loyaltyBalance}>
              Saldo disponível: <Text style={styles.loyaltyBalanceValue}>{loyaltyBalance} ponto(s)</Text>
              {' '}({formatCurrencyBRL(loyaltyBalance)})
            </Text>

            {hasPromotionalService ? (
              <Text style={styles.loyaltyWarning}>
                Este agendamento contém pacote promocional: ele não aceita desconto por pontos e
                não gera pontos. Em agendamento misto, os demais serviços continuam elegíveis.
              </Text>
            ) : null}

            {loyaltyBalance < 1 ? (
              <Text style={styles.loyaltyWarning}>
                Você ainda não tem pontos. Cada procedimento elegível concluído vale 1 ponto
                (R$ 1,00).
              </Text>
            ) : null}

            {loyaltyBalance > LOYALTY_MAX_REDEEM_POINTS ? (
              <Text style={styles.loyaltyWarning}>
                Você tem {loyaltyBalance} pontos, mas só pode trocar até {LOYALTY_MAX_REDEEM_POINTS} pontos
                por vez (R$ {LOYALTY_MAX_REDEEM_POINTS},00). Os demais ficam salvos para a próxima troca.
              </Text>
            ) : null}

            {maxUsablePoints > 0 && maxUsablePoints < LOYALTY_MAX_REDEEM_POINTS ? (
              <Text style={styles.loyaltyWarning}>
                Neste agendamento você pode usar até {maxUsablePoints} ponto(s), conforme o valor
                dos serviços elegíveis ({formatCurrencyBRL(eligibleSubtotal)}).
              </Text>
            ) : null}

            <Pressable
              disabled={maxUsablePoints < 1}
              onPress={() => {
                setUseLoyalty((current) => !current);
                if (useLoyalty) setLoyaltyInput('');
              }}
              style={[styles.loyaltyToggle, maxUsablePoints < 1 ? styles.loyaltyToggleDisabled : null]}
            >
              <View style={[styles.checkbox, useLoyalty ? styles.checkboxOn : null]}>
                {useLoyalty ? (
                  <Ionicons name="checkmark" size={14} color={colors.surface} />
                ) : null}
              </View>
              <Text style={styles.loyaltyToggleLabel}>
                Quero usar pontos neste agendamento
              </Text>
            </Pressable>

            {maxUsablePoints < 1 ? (
              <Text style={styles.loyaltyWarning}>
                Não há serviços elegíveis para desconto neste agendamento.
              </Text>
            ) : null}

            {useLoyalty ? (
              <>
                <TextField
                  label={`Pontos a usar (1 a ${maxUsablePoints})`}
                  value={loyaltyInput}
                  onChangeText={(value) => setLoyaltyInput(value.replace(/\D/g, '').slice(0, 2))}
                  placeholder="Ex.: 10"
                  keyboardType="number-pad"
                  leftIcon="gift-outline"
                />
                <Text style={styles.loyaltyDiscount}>
                  Desconto: {formatCurrencyBRL(loyaltyDiscount)}
                </Text>
              </>
            ) : null}

            <Pressable
              onPress={() => router.push('/client/loyalty-terms' as never)}
              style={styles.termsLink}
            >
              <Text style={styles.termsLinkText}>
                Ver regras da fidelidade {termsAccepted ? '✓' : ''}
              </Text>
              <Ionicons name="chevron-forward" size={16} color={colors.primary} />
            </Pressable>

            {!termsAccepted && useLoyalty ? (
              <Text style={styles.loyaltyWarning}>
                Leia e concorde com as regras para liberar o desconto.
              </Text>
            ) : null}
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
        onRequestClose={closePhotoPreview}
      >
        <View style={styles.photoOverlay}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={closePhotoPreview}
            accessibilityLabel="Fechar foto"
          />
          <Pressable style={styles.photoClose} onPress={closePhotoPreview}>
            <Ionicons name="close" size={24} color={colors.white} />
          </Pressable>
          {photoError ? (
            <View style={styles.photoFallback}>
              <Ionicons name="image-outline" size={36} color={colors.white} />
              <Text style={styles.photoErrorText}>{photoError}</Text>
            </View>
          ) : photoPreview ? (
            <Image
              source={{ uri: photoPreview }}
              style={styles.photoFull}
              resizeMode="contain"
              onError={() =>
                setPhotoError('Não foi possível carregar esta foto. Tente novamente.')
              }
            />
          ) : null}

          {photoDiagnosticsOn ? (
            <View style={styles.photoDiagnostics}>
              <Text style={styles.photoDiagnosticsTitle}>Diagnóstico da foto</Text>
              {photoPreview ? (
                <Text style={styles.photoDiagnosticsLine}>
                  Arquivo: {redactPhotoUrl(photoPreview)}
                </Text>
              ) : null}
              {photoNote ? (
                <Text style={styles.photoDiagnosticsLine}>{photoNote}</Text>
              ) : null}
              {photoCheck ? (
                <>
                  <Text style={styles.photoDiagnosticsLine}>
                    HTTP: {photoCheck.status ?? 'sem resposta'}
                    {photoCheck.statusText ? ` ${photoCheck.statusText}` : ''}
                  </Text>
                  <Text style={styles.photoDiagnosticsLine}>
                    Tipo: {photoCheck.contentType ?? 'não informado'}
                  </Text>
                  <Text style={styles.photoDiagnosticsLine}>
                    Tamanho: {formatPhotoBytes(photoCheck.contentLength)}
                  </Text>
                  <Text style={styles.photoDiagnosticsLine}>
                    Tempo: {photoCheck.elapsedMs} ms
                  </Text>
                  {describePhotoCheck(photoCheck) ? (
                    <Text style={styles.photoDiagnosticsLine}>
                      {describePhotoCheck(photoCheck)}
                    </Text>
                  ) : null}
                  {photoCheck.detail ? (
                    <Text style={styles.photoDiagnosticsLine}>{photoCheck.detail}</Text>
                  ) : null}
                </>
              ) : (
                <Text style={styles.photoDiagnosticsLine}>Consultando o arquivo...</Text>
              )}
              {photoCsp ? (
                <Text style={styles.photoDiagnosticsLine}>CSP: {photoCsp}</Text>
              ) : null}
              {photoError ? (
                <Text style={styles.photoDiagnosticsLine}>Imagem: {photoError}</Text>
              ) : null}
            </View>
          ) : null}
        </View>
      </Modal>
      <AlertDialog
        visible={loyaltyInfo.open}
        title={loyaltyInfo.title}
        message={loyaltyInfo.message}
        onClose={() => setLoyaltyInfo({ open: false, title: '', message: '' })}
      />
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
  promoValidity: {
    fontSize: fontSize.xs,
    color: colors.primary,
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
    flexDirection: 'column',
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
  discountValue: {
    color: colors.success,
    fontWeight: '700',
  },
  loyaltyCard: {
    gap: spacing.sm,
  },
  loyaltyHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  loyaltyTitle: {
    fontSize: fontSize.md,
    fontWeight: '700',
    color: colors.text,
  },
  loyaltyBalance: {
    fontSize: fontSize.sm,
    color: colors.textMuted,
  },
  loyaltyBalanceValue: {
    fontWeight: '700',
    color: colors.text,
  },
  loyaltyWarning: {
    fontSize: fontSize.xs,
    lineHeight: 18,
    color: colors.accentDark,
  },
  loyaltyToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.xs,
  },
  loyaltyToggleDisabled: {
    opacity: 0.5,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxOn: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  loyaltyToggleLabel: {
    flex: 1,
    fontSize: fontSize.sm,
    color: colors.text,
  },
  loyaltyDiscount: {
    fontSize: fontSize.sm,
    fontWeight: '700',
    color: colors.success,
  },
  termsLink: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  termsLinkText: {
    fontSize: fontSize.sm,
    fontWeight: '600',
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
    position: 'relative',
    zIndex: 1,
  },
  photoClose: {
    position: 'absolute',
    zIndex: 2,
    top: spacing.lg,
    right: spacing.lg,
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.5)',
  },
  photoFallback: {
    position: 'relative',
    zIndex: 1,
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
  },
  photoErrorText: {
    color: colors.white,
    fontSize: fontSize.sm,
    textAlign: 'center',
  },
  photoDiagnostics: {
    position: 'absolute',
    zIndex: 3,
    left: spacing.md,
    right: spacing.md,
    bottom: spacing.lg,
    gap: 2,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: 'rgba(0,0,0,0.78)',
  },
  photoDiagnosticsTitle: {
    color: colors.white,
    fontSize: fontSize.sm,
    fontWeight: '700',
    marginBottom: spacing.xs,
  },
  photoDiagnosticsLine: {
    color: colors.white,
    fontSize: fontSize.xs,
    lineHeight: 16,
  },
});
