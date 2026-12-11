import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useAuth } from '@/store/auth-context';

import { DateOverridesEditor } from '@/components/admin/DateOverridesEditor';
import { PasskeyManager } from '@/components/auth/PasskeyManager';
import { AdminHeader, HeaderIconButton } from '@/components/ui/AdminHeader';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Card } from '@/components/ui/Card';
import { ErrorBanner } from '@/components/ui/ErrorBanner';
import { Screen } from '@/components/ui/Screen';
import { SwitchRow } from '@/components/ui/SwitchRow';
import { TextField } from '@/components/ui/TextField';
import { colors, fontSize, radius, spacing } from '@/constants/theme';
import { WEEK_DAYS, WEEK_DAY_LABELS } from '@/constants/business';
import { getBiometricLabel } from '@/services/biometrics';
import { getSalonSettings } from '@/services/scheduling';
import { saveSalonSettings } from '@/services/settings';
import {
  buildSalonSettingsPayload,
  toSalonSettingsDraft,
  type SalonSettingsDraft,
  validateWorkingDay,
} from '@/utils/settings';
import { formatCurrencyInput, sanitizeCurrencyInput, numberToCurrencyInput, currencyInputToNumber } from '@/utils/currency';
import { formatTimeInput } from '@/utils/date';
import { FormValidationError } from '@/utils/validation';
import { getErrorMessage } from '@/utils/errors';
import type { Json, WeekDay } from '@/types/database';

export default function AdminSettingsScreen() {
  const router = useRouter();
  const {
    signOut,
    biometricAvailable,
    biometricEnabled,
    enableBiometricUnlock,
    disableBiometricUnlock,
  } = useAuth();
  const [draft, setDraft] = useState<SalonSettingsDraft | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmSignOut, setConfirmSignOut] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [biometricLabel, setBiometricLabel] = useState('biometria');
  const [biometricBusy, setBiometricBusy] = useState(false);
  const [securityError, setSecurityError] = useState<string | null>(null);
  const [securityNotice, setSecurityNotice] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const settings = await getSalonSettings();
      setDraft(toSalonSettingsDraft(settings));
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
    const timeout = setTimeout(() => setSuccess(null), 3000);
    return () => clearTimeout(timeout);
  }, [success]);

  useEffect(() => {
    if (Platform.OS === 'web') return;

    void getBiometricLabel()
      .then(setBiometricLabel)
      .catch(() => undefined);
  }, []);

  async function handleToggleBiometric(value: boolean) {
    if (biometricBusy) return;

    setBiometricBusy(true);
    setSecurityError(null);
    setSecurityNotice(null);

    try {
      if (value) {
        await enableBiometricUnlock();
        setSecurityNotice(`Desbloqueio com ${biometricLabel} ativado neste aparelho.`);
      } else {
        await disableBiometricUnlock();
        setSecurityNotice('Desbloqueio biométrico desativado neste aparelho.');
      }
    } catch (biometricError) {
      setSecurityError(getErrorMessage(biometricError));
    } finally {
      setBiometricBusy(false);
    }
  }

  function updateDay(day: WeekDay, patch: Partial<SalonSettingsDraft['workingDays'][WeekDay]>) {
    setDraft((current) => {
      if (!current) return current;
      return {
        ...current,
        workingDays: {
          ...current.workingDays,
          [day]: { ...current.workingDays[day], ...patch },
        },
      };
    });
    setFieldErrors((current) => {
      const next = { ...current };
      delete next[`workingDays.${day}`];
      return next;
    });
  }

  async function handleSave() {
    if (saving || !draft) return;

    setFieldErrors({});
    setError(null);

    try {
      const payload = buildSalonSettingsPayload(draft);
      await saveSalonSettings({
        ...payload,
        working_days: payload.working_days as unknown as Json,
      });
      setSuccess('Configurações salvas.');
    } catch (saveError) {
      if (saveError instanceof FormValidationError) {
        setFieldErrors({ [saveError.field]: saveError.message });
        return;
      }
      setError(getErrorMessage(saveError));
    } finally {
      setSaving(false);
    }
  }

  if (loading || !draft) {
    return (
      <Screen scroll>
        <AdminHeader
          title="Configurações"
          subtitle="Carregando..."
          right={
            <HeaderIconButton
              icon="arrow-back-outline"
              accessibilityLabel="Voltar"
              onPress={() => router.back()}
            />
          }
        />
        {error ? <ErrorBanner message={error} onRetry={() => void load()} /> : null}
      </Screen>
    );
  }

  return (
    <Screen scroll>
      <AdminHeader
        title="Configurações"
        subtitle="Horários, higienização, cancelamento e política de falta."
        right={
          <HeaderIconButton
            icon="arrow-back-outline"
            accessibilityLabel="Voltar"
            onPress={() => router.back()}
          />
        }
      />

      {success ? <ErrorBanner message={success} tone="info" /> : null}
      {error ? <ErrorBanner message={error} onRetry={() => void load()} /> : null}

      <Card style={styles.card}>
        <Text style={styles.cardTitle}>Horário de funcionamento</Text>
        <Text style={styles.cardDescription}>
          Ative os dias de atendimento e defina abertura, fechamento e pausa.
        </Text>

        <View style={styles.days}>
          {WEEK_DAYS.map((day) => {
            const dayDraft = draft.workingDays[day];
            const dayError = fieldErrors[`workingDays.${day}`];

            return (
              <View key={day} style={styles.dayBlock}>
                <SwitchRow
                  label={WEEK_DAY_LABELS[day]}
                  value={dayDraft.enabled}
                  onValueChange={(value) => updateDay(day, { enabled: value })}
                />

                {dayDraft.enabled ? (
                  <View style={styles.dayFields}>
                    <View style={styles.timeRow}>
                      <View style={styles.timeField}>
                        <TextField
                          label="Abre"
                          value={dayDraft.open}
                          onChangeText={(value) =>
                            updateDay(day, { open: formatTimeInput(value) })
                          }
                          placeholder="09:00"
                          keyboardType="number-pad"
                          maxLength={5}
                        />
                      </View>
                      <View style={styles.timeField}>
                        <TextField
                          label="Fecha"
                          value={dayDraft.close}
                          onChangeText={(value) =>
                            updateDay(day, { close: formatTimeInput(value) })
                          }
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
                          value={dayDraft.break_start}
                          onChangeText={(value) =>
                            updateDay(day, { break_start: formatTimeInput(value) })
                          }
                          placeholder="12:00"
                          keyboardType="number-pad"
                          maxLength={5}
                        />
                      </View>
                      <View style={styles.timeField}>
                        <TextField
                          label="Pausa fim"
                          value={dayDraft.break_end}
                          onChangeText={(value) =>
                            updateDay(day, { break_end: formatTimeInput(value) })
                          }
                          placeholder="13:00"
                          keyboardType="number-pad"
                          maxLength={5}
                        />
                      </View>
                    </View>
                  </View>
                ) : null}

                {dayError ? <Text style={styles.fieldError}>{dayError}</Text> : null}
              </View>
            );
          })}
        </View>
      </Card>

      <DateOverridesEditor workingDays={draft.workingDays} />

      <Card style={styles.card}>
        <Text style={styles.cardTitle}>Intervalos e cancelamento</Text>
        <View style={styles.fieldGroup}>
          <TextField
            label="Intervalo de higienização (min)"
            value={draft.cleaningIntervalMinutes}
            onChangeText={(value) =>
              setDraft((current) =>
                current
                  ? {
                      ...current,
                      cleaningIntervalMinutes: value.replace(/\D/g, '').slice(0, 3),
                    }
                  : current,
              )
            }
            placeholder="10"
            keyboardType="number-pad"
            hint="Tempo reservado entre um cliente e outro."
            error={fieldErrors.cleaningIntervalMinutes}
          />
          <TextField
            label="Prazo de cancelamento gratuito (horas)"
            value={draft.cancellationFreeHours}
            onChangeText={(value) =>
              setDraft((current) =>
                current
                  ? {
                      ...current,
                      cancellationFreeHours: value.replace(/\D/g, '').slice(0, 4),
                    }
                  : current,
              )
            }
            placeholder="24"
            keyboardType="number-pad"
            hint="Cancelamentos fora desse prazo exigem contato com o salão."
            error={fieldErrors.cancellationFreeHours}
          />
        </View>
      </Card>

      <Card style={styles.card}>
        <Text style={styles.cardTitle}>Política de falta (no-show)</Text>
        <SwitchRow
          label="Aplicar multa por falta"
          description="Quando ativado, a multa é somada ao próximo agendamento da cliente."
          value={draft.noShowFineEnabled}
          onValueChange={(value) =>
            setDraft((current) =>
              current ? { ...current, noShowFineEnabled: value } : current,
            )
          }
        />
        <TextField
          label="Valor da multa (R$)"
          value={draft.noShowFineAmount}
          onChangeText={(value) =>
            setDraft((current) =>
              current
                ? {
                    ...current,
                    noShowFineAmount: sanitizeCurrencyInput(value),
                  }
                : current,
            )
          }
          placeholder="0,00"
          keyboardType="number-pad"
          leftIcon="cash-outline"
          error={fieldErrors.noShowFineAmount}
          editable={draft.noShowFineEnabled}
          onBlur={() => {
            setDraft((current) =>
              current
                ? {
                    ...current,
                    noShowFineAmount: numberToCurrencyInput(currencyInputToNumber(current.noShowFineAmount)),
                  }
                : current,
            );
          }}
        />
      </Card>

      <Card style={styles.card}>
        <Text style={styles.cardTitle}>Fidelidade</Text>
        <SwitchRow
          label="Fidelidade ativa"
          description="Quando desativada, nenhum ponto é creditado."
          value={draft.loyaltyEnabled}
          onValueChange={(value) =>
            setDraft((current) =>
              current ? { ...current, loyaltyEnabled: value } : current,
            )
          }
        />
        <View style={styles.fieldGroup}>
          <TextField
            label="Pontos por atendimento"
            value={draft.loyaltyPointsPerVisit}
            onChangeText={(value) =>
              setDraft((current) =>
                current
                  ? { ...current, loyaltyPointsPerVisit: value.replace(/\D/g, '').slice(0, 3) }
                  : current,
              )
            }
            placeholder="1"
            keyboardType="number-pad"
            hint="Use 0 para somar os pontos cadastrados em cada serviço."
            error={fieldErrors.loyaltyPointsPerVisit}
            editable={draft.loyaltyEnabled}
          />
          <TextField
            label="Marco de recompensa (pontos)"
            value={draft.loyaltyRewardThreshold}
            onChangeText={(value) =>
              setDraft((current) =>
                current
                  ? { ...current, loyaltyRewardThreshold: value.replace(/\D/g, '').slice(0, 4) }
                  : current,
              )
            }
            placeholder="5"
            keyboardType="number-pad"
            hint="Pontos necessários para o próximo nível de recompensa."
            error={fieldErrors.loyaltyRewardThreshold}
            editable={draft.loyaltyEnabled}
          />
        </View>
      </Card>

      {Platform.OS === 'web' ? (
        <PasskeyManager />
      ) : (
        <Card style={styles.card}>
          <Text style={styles.cardTitle}>Segurança</Text>
          <Text style={styles.cardDescription}>
            Proteja o painel neste aparelho. A biometria não substitui a senha no
            servidor: ela apenas libera a sessão já salva.
          </Text>

          {biometricAvailable === null ? (
            <Text style={styles.cardDescription}>Verificando o sensor do aparelho...</Text>
          ) : biometricAvailable ? (
            <SwitchRow
              label={`Desbloquear com ${biometricLabel}`}
              description="Pede a biometria uma vez ao abrir o aplicativo."
              value={biometricEnabled}
              onValueChange={(value) => void handleToggleBiometric(value)}
              disabled={biometricBusy}
            />
          ) : (
            <Text style={styles.cardDescription}>
              Este aparelho não tem biometria cadastrada. Cadastre uma digital ou rosto
              nas configurações do celular para ativar o desbloqueio.
            </Text>
          )}

          {securityNotice ? <Text style={styles.securityNotice}>{securityNotice}</Text> : null}
          {securityError ? <Text style={styles.securityError}>{securityError}</Text> : null}
        </Card>
      )}

      <Card style={styles.card}>
        <Text style={styles.cardTitle}>Notificações</Text>
        <Text style={styles.cardDescription}>
          Ative neste aparelho para receber um aviso sempre que um agendamento for criado.
        </Text>
        <Pressable
          style={styles.linkRow}
          accessibilityRole="button"
          accessibilityLabel="Abrir notificações de novos agendamentos"
          onPress={() => router.push('/admin/notifications' as never)}
        >
          <View style={styles.linkIcon}>
            <Ionicons name="notifications-outline" size={20} color={colors.primary} />
          </View>
          <View style={styles.linkText}>
            <Text style={styles.linkTitle}>Avisar novos agendamentos</Text>
            <Text style={styles.linkDescription}>Ativar ou testar neste aparelho.</Text>
          </View>
          <Ionicons name="chevron-forward-outline" size={20} color={colors.textMuted} />
        </Pressable>
        <Pressable
          style={styles.linkRow}
          accessibilityRole="button"
          accessibilityLabel="Abrir promoções"
          onPress={() => router.push('/admin/promotions' as never)}
        >
          <View style={styles.linkIcon}>
            <Ionicons name="megaphone-outline" size={20} color={colors.primary} />
          </View>
          <View style={styles.linkText}>
            <Text style={styles.linkTitle}>Promoções</Text>
            <Text style={styles.linkDescription}>
              Enviar ofertas às clientes com notificações ativas.
            </Text>
          </View>
          <Ionicons name="chevron-forward-outline" size={20} color={colors.textMuted} />
        </Pressable>
      </Card>

      <Button
        title="Salvar configurações"
        size="lg"
        loading={saving}
        disabled={saving}
        onPress={() => {
          setSaving(true);
          void handleSave();
        }}
      />
      <Button
        title="Sair da conta"
        variant="danger"
        leftIcon={<Ionicons name="log-out-outline" size={20} color={colors.white} />}
        onPress={() => setConfirmSignOut(true)}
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
    </Screen>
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
  days: {
    gap: spacing.md,
  },
  dayBlock: {
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceMuted,
    gap: spacing.sm,
  },
  dayFields: {
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  timeRow: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  timeField: {
    flex: 1,
  },
  fieldGroup: {
    gap: spacing.md,
  },
  fieldError: {
    fontSize: fontSize.xs,
    color: colors.danger,
  },
  linkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceMuted,
  },
  linkIcon: {
    width: 40,
    height: 40,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.background,
  },
  linkText: {
    flex: 1,
    gap: 2,
  },
  linkTitle: {
    fontSize: fontSize.sm,
    fontWeight: '700',
    color: colors.text,
  },
  linkDescription: {
    fontSize: fontSize.xs,
    color: colors.textMuted,
  },
  securityNotice: {
    fontSize: fontSize.sm,
    color: colors.success,
  },
  securityError: {
    fontSize: fontSize.sm,
    color: colors.danger,
  },
});
