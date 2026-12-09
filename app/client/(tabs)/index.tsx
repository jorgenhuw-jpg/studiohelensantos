import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useState } from 'react';
import { Linking, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useFocusEffect } from 'expo-router';

import { AdminHeader } from '@/components/ui/AdminHeader';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorBanner } from '@/components/ui/ErrorBanner';
import { Screen } from '@/components/ui/Screen';
import { colors, fontSize, radius, spacing } from '@/constants/theme';
import { useAuth } from '@/store/auth-context';
import { getMyAppointments, getClientServices } from '@/services/client';
import { ensurePushSubscription } from '@/services/push';
import { getReturnSuggestions } from '@/utils/return-cycle';
import { formatCurrencyBRL } from '@/utils/currency';
import { formatSalonDateTime } from '@/utils/date';
import { getErrorMessage } from '@/utils/errors';
import { getInitials } from '@/utils/text';
import { isPushSupported } from '@/utils/push';
import type { Appointment, Service } from '@/types/database';

const PROMO_INVITE_KEY = 'promo-invite-dismissed';

export default function ClientHomeScreen() {
  const router = useRouter();
  const { profile } = useAuth();

  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [isStandalone, setIsStandalone] = useState(false);
  const [pushReady, setPushReady] = useState(false);
  const [pushActive, setPushActive] = useState(false);
  const [inviteDismissed, setInviteDismissed] = useState(true);

  const load = useCallback(async () => {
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
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const checkPromoInvite = useCallback(async () => {
    if (Platform.OS !== 'web' || !isPushSupported()) {
      setPushReady(false);
      return;
    }

    try {
      const [dismissed, active] = await Promise.all([
        AsyncStorage.getItem(PROMO_INVITE_KEY),
        ensurePushSubscription().catch(() => false),
      ]);
      setInviteDismissed(dismissed === '1');
      setPushActive(active);
      setPushReady(true);
    } catch {
      setPushReady(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void checkPromoInvite();
    }, [checkPromoInvite]),
  );

  async function dismissPromoInvite() {
    setInviteDismissed(true);
    await AsyncStorage.setItem(PROMO_INVITE_KEY, '1').catch(() => undefined);
  }

  useEffect(() => {
    if (Platform.OS !== 'web') return;

    setIsStandalone(
      window.matchMedia('(display-mode: standalone)').matches ||
        (navigator as { standalone?: boolean }).standalone === true,
    );
  }, []);

  const nextAppointment = appointments[0] ?? null;
  const serviceMap = new Map(services.map((service) => [service.id, service]));
  const returnSuggestions = getReturnSuggestions(appointments, services, new Date().toISOString().slice(0, 10));

  const firstName = (profile?.name ?? '').trim().split(/\s+/)[0] || 'bem-vinda';

  return (
    <Screen scroll>
      <View style={styles.greeting}>
        <Text style={styles.eyebrow}>STUDIO HELEN SANTOS</Text>
        <Text style={styles.title}>Olá, {firstName}!</Text>
        <Text style={styles.subtitle}>
          Cuide do seu bem-estar com agendamentos rápidos e acompanhamento do seu
          cartão fidelidade.
        </Text>
      </View>

      {profile?.pending_fine_amount ? (
        <Card style={styles.fineCard}>
          <View style={styles.fineRow}>
            <Ionicons name="warning-outline" size={22} color={colors.danger} />
            <View style={styles.fineText}>
              <Text style={styles.fineTitle}>Multa pendente</Text>
              <Text style={styles.fineDescription}>
                Você tem {formatCurrencyBRL(profile.pending_fine_amount)} em multa
                por falta. O valor será incluído no seu próximo agendamento.
              </Text>
            </View>
          </View>
        </Card>
      ) : null}

      <Card style={styles.nextCard}>
        <Text style={styles.cardTitle}>Próximo agendamento</Text>
        {loading ? (
          <Text style={styles.muted}>Carregando...</Text>
        ) : error ? (
          <ErrorBanner message={error} onRetry={() => void load()} />
        ) : nextAppointment ? (
          <View style={styles.nextContent}>
            <View style={styles.nextHeader}>
              <View style={styles.avatar}>
                <Text style={styles.avatarText}>{getInitials(profile?.name ?? '')}</Text>
              </View>
              <View style={styles.nextInfo}>
                <Text style={styles.nextDate}>
                  {formatSalonDateTime(nextAppointment.start_time)}
                </Text>
                <Text style={styles.nextServices} numberOfLines={2}>
                  {nextAppointment.service_ids
                    .map((id) => serviceMap.get(id)?.name ?? 'Serviço')
                    .join(' + ')}
                </Text>
              </View>
            </View>
            <View style={styles.nextMeta}>
              <Text style={styles.nextPrice}>{formatCurrencyBRL(nextAppointment.total_price)}</Text>
              <Text style={styles.nextStatus}>
                {nextAppointment.status === 'confirmed' ? 'Confirmado' : 'Aguardando confirmação'}
              </Text>
            </View>
            <Button
              title="Ver meus agendamentos"
              variant="secondary"
              onPress={() => router.push('/client/appointments' as never)}
            />
          </View>
        ) : (
          <EmptyState
            icon="calendar-outline"
            title="Nenhum agendamento"
            description="Que tal marcar seu próximo horário?"
            actionLabel="Agendar horário"
            onAction={() => router.push('/client/booking' as never)}
          />
        )}
      </Card>

      {returnSuggestions.length > 0 ? (
        <Card style={styles.returnCard}>
          <View style={styles.returnHeader}>
            <Ionicons name="refresh-outline" size={20} color={colors.accentDark} />
            <Text style={styles.returnTitle}>Hora de retocar</Text>
          </View>
          <Text style={styles.returnText}>
            Já está na hora de agendar {returnSuggestions[0].serviceName.toLowerCase()}.
            Seu último atendimento foi em {returnSuggestions[0].lastVisitDate.split('-').reverse().join('/')}.
          </Text>
          <Button
            title="Agendar agora"
            variant="outline"
            onPress={() => router.push('/client/booking' as never)}
          />
        </Card>
      ) : null}

      {pushReady && !inviteDismissed && !pushActive ? (
        <Card style={styles.promoCard}>
          <View style={styles.promoRow}>
            <View style={styles.promoIcon}>
              <Ionicons name="megaphone-outline" size={22} color={colors.accentDark} />
            </View>
            <View style={styles.promoText}>
              <Text style={styles.promoTitle}>Receba promoções exclusivas</Text>
              <Text style={styles.promoDescription}>
                Ative as notificações para receber ofertas e novidades do Studio.
              </Text>
            </View>
          </View>
          <Button
            title="Ativar notificações"
            variant="secondary"
            onPress={() => router.push('/client/profile' as never)}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Dispensar convite de promoções"
            onPress={() => void dismissPromoInvite()}
            style={styles.promoDismiss}
          >
            <Text style={styles.promoDismissText}>Agora não</Text>
          </Pressable>
        </Card>
      ) : null}

      {!isStandalone && Platform.OS === 'web' ? (
        <Card style={styles.installCard}>
          <View style={styles.installRow}>
            <Ionicons name="phone-portrait-outline" size={22} color={colors.primary} />
            <View style={styles.installText}>
              <Text style={styles.installTitle}>Instale o app na tela inicial</Text>
              <Text style={styles.installDescription}>
                Acesso rápido, tela cheia e lembretes. Leva menos de um minuto.
              </Text>
            </View>
          </View>
          <Button
            title="Como instalar"
            variant="secondary"
            onPress={() => router.push('/instalar' as never)}
          />
        </Card>
      ) : null}

      <Button
        title="Agendar horário"
        size="lg"
        leftIcon={<Ionicons name="calendar-outline" size={20} color={colors.white} />}
        onPress={() => router.push('/client/booking' as never)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  greeting: {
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
    fontSize: fontSize.xxl,
    fontWeight: '700',
    color: colors.text,
  },
  subtitle: {
    fontSize: fontSize.sm,
    lineHeight: 20,
    color: colors.textMuted,
  },
  fineCard: {
    backgroundColor: colors.dangerLight,
    borderColor: colors.danger,
    marginBottom: spacing.lg,
  },
  fineRow: {
    flexDirection: 'row',
    gap: spacing.md,
    alignItems: 'flex-start',
  },
  fineText: {
    flex: 1,
    gap: 2,
  },
  fineTitle: {
    fontSize: fontSize.md,
    fontWeight: '700',
    color: colors.danger,
  },
  fineDescription: {
    fontSize: fontSize.sm,
    lineHeight: 18,
    color: colors.danger,
  },
  nextCard: {
    gap: spacing.md,
    marginBottom: spacing.lg,
  },
  cardTitle: {
    fontSize: fontSize.md,
    fontWeight: '700',
    color: colors.text,
  },
  muted: {
    fontSize: fontSize.sm,
    color: colors.textMuted,
  },
  nextContent: {
    gap: spacing.md,
  },
  nextHeader: {
    flexDirection: 'row',
    gap: spacing.md,
    alignItems: 'center',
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
  nextInfo: {
    flex: 1,
    gap: 2,
  },
  nextDate: {
    fontSize: fontSize.md,
    fontWeight: '700',
    color: colors.text,
  },
  nextServices: {
    fontSize: fontSize.sm,
    color: colors.textMuted,
  },
  nextMeta: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  nextPrice: {
    fontSize: fontSize.md,
    fontWeight: '700',
    color: colors.text,
  },
  nextStatus: {
    fontSize: fontSize.xs,
    fontWeight: '600',
    color: colors.success,
  },
  returnCard: {
    gap: spacing.sm,
    marginBottom: spacing.lg,
    backgroundColor: colors.accentLight,
    borderColor: colors.accent,
  },
  returnHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  returnTitle: {
    fontSize: fontSize.md,
    fontWeight: '700',
    color: colors.accentDark,
  },
  returnText: {
    fontSize: fontSize.sm,
    lineHeight: 20,
    color: colors.text,
  },
  promoCard: {
    gap: spacing.md,
    marginBottom: spacing.lg,
    backgroundColor: colors.accentLight,
    borderColor: colors.accent,
  },
  promoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  promoIcon: {
    width: 44,
    height: 44,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
  },
  promoText: {
    flex: 1,
    gap: 2,
  },
  promoTitle: {
    fontSize: fontSize.md,
    fontWeight: '700',
    color: colors.accentDark,
  },
  promoDescription: {
    fontSize: fontSize.sm,
    lineHeight: 18,
    color: colors.text,
  },
  promoDismiss: {
    alignItems: 'center',
    paddingVertical: spacing.xs,
  },
  promoDismissText: {
    fontSize: fontSize.xs,
    fontWeight: '600',
    color: colors.textMuted,
    textDecorationLine: 'underline',
  },
  installCard: {
    gap: spacing.md,
    marginBottom: spacing.lg,
  },
  installRow: {
    flexDirection: 'row',
    gap: spacing.md,
    alignItems: 'center',
  },
  installText: {
    flex: 1,
    gap: 2,
  },
  installTitle: {
    fontSize: fontSize.md,
    fontWeight: '700',
    color: colors.text,
  },
  installDescription: {
    fontSize: fontSize.sm,
    color: colors.textMuted,
    lineHeight: 18,
  },
});
