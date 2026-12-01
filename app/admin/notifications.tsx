import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { AdminHeader, HeaderIconButton } from '@/components/ui/AdminHeader';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ErrorBanner } from '@/components/ui/ErrorBanner';
import { Screen } from '@/components/ui/Screen';
import { SwitchRow } from '@/components/ui/SwitchRow';
import { colors, fontSize, spacing } from '@/constants/theme';
import {
  disableAdminPush,
  enableAdminPush,
  getAdminPushState,
  sendAdminPushTest,
} from '@/services/admin-push';
import { getErrorMessage } from '@/utils/errors';
import { getPushPermission } from '@/utils/push';
import type { PushPermission } from '@/utils/push';

export default function AdminNotificationsScreen() {
  const router = useRouter();
  const [supported, setSupported] = useState(true);
  const [enabled, setEnabled] = useState(false);
  const [permission, setPermission] = useState<PushPermission>('default');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const state = await getAdminPushState();
      setSupported(state.supported);
      setEnabled(state.enabled);
      setPermission(getPushPermission());
    } catch (reason) {
      setError(getErrorMessage(reason));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function refreshEnabled() {
    const state = await getAdminPushState().catch(() => null);
    if (state) setEnabled(state.enabled);
  }

  async function handleToggle(value: boolean) {
    if (saving || loading) return;

    setSaving(true);
    setError(null);
    setSuccess(null);

    try {
      if (value) await enableAdminPush();
      else await disableAdminPush();

      await refreshEnabled();
      setPermission(getPushPermission());
      setSuccess(
        value
          ? 'Notificações ativadas neste aparelho.'
          : 'Notificações desativadas neste aparelho.',
      );
    } catch (reason) {
      await refreshEnabled();
      setPermission(getPushPermission());
      setError(getErrorMessage(reason));
    } finally {
      setSaving(false);
    }
  }

  async function handleTest() {
    if (testing || !enabled) return;

    setTesting(true);
    setError(null);
    setSuccess(null);

    try {
      const sent = await sendAdminPushTest();
      setSuccess(
        sent > 0
          ? 'Teste enviado. A notificação deve aparecer neste aparelho.'
          : 'Nenhum aparelho inscrito recebeu o teste.',
      );
    } catch (reason) {
      setError(getErrorMessage(reason));
    } finally {
      setTesting(false);
    }
  }

  return (
    <Screen scroll>
      <AdminHeader
        title="Notificações"
        subtitle="Aviso de novos agendamentos neste aparelho."
        right={
          <HeaderIconButton
            icon="arrow-back-outline"
            accessibilityLabel="Voltar"
            onPress={() => router.back()}
          />
        }
      />

      {loading ? <ErrorBanner message="Carregando configuração..." tone="info" /> : null}
      {error ? <ErrorBanner message={error} onRetry={() => void load()} /> : null}
      {success ? <ErrorBanner message={success} tone="info" /> : null}

      {!supported ? (
        <Card style={styles.card}>
          <Text style={styles.cardTitle}>Navegador sem suporte</Text>
          <Text style={styles.note}>
            Use Chrome, Edge ou Safari atualizado. No iPhone/iPad, instale o app na tela de início
            (iOS 16.4 ou superior).
          </Text>
        </Card>
      ) : (
        <>
          <Card style={styles.card}>
            <SwitchRow
              label="Avisar novos agendamentos"
              description="Ative neste aparelho para receber uma notificação sempre que um agendamento for criado."
              value={enabled}
              onValueChange={(value) => void handleToggle(value)}
              disabled={loading || saving}
            />
            <View style={styles.status}>
              <Text style={styles.statusLabel}>Estado neste aparelho</Text>
              <Text style={enabled ? styles.statusOn : styles.statusOff}>
                {loading ? 'Carregando...' : enabled ? 'Ativado' : 'Desativado'}
              </Text>
            </View>
            {saving ? <Text style={styles.note}>Salvando...</Text> : null}
          </Card>

          <Button
            title="Enviar notificação de teste"
            loading={testing}
            disabled={!enabled || testing || loading}
            onPress={() => void handleTest()}
            style={styles.testButton}
          />

          {permission !== 'granted' ? (
            <Card style={styles.helpCard}>
              <Text style={styles.helpTitle}>
                {permission === 'denied'
                  ? 'Notificações bloqueadas neste navegador'
                  : 'Como liberar a permissão'}
              </Text>
              <Text style={styles.note}>
                {permission === 'denied'
                  ? 'O navegador não vai perguntar de novo enquanto estiver bloqueado. Libere manualmente:'
                  : 'Quando o navegador perguntar, escolha “Permitir”. Se a chave não ativar:'}
              </Text>
              <Text style={styles.note}>
                • Android (Chrome): toque no cadeado ao lado do endereço → Permissões → Notificações
                → Permitir.
                {'\n'}• Sem o cadeado: ⋮ → Configurações → Configurações do site → Notificações.
                {'\n'}• App instalado no Android: segure o ícone → Informações do app → Notificações.
                {'\n'}• iPhone/iPad: Ajustes → Notificações → Studio Helen Santos → Permitir (app na
                tela de início, iOS 16.4+).
                {'\n'}• Abra o endereço direto no navegador; links do WhatsApp/Instagram bloqueiam
                as notificações.
              </Text>
              <Text style={styles.warning}>
                Depois de liberar, recarregue a página e ligue “Avisar novos agendamentos” de novo.
              </Text>
            </Card>
          ) : null}

          <Card style={styles.card}>
            <Text style={styles.cardTitle}>Como funciona</Text>
            <Text style={styles.note}>
              • O aviso chega por Web Push, sem custo por mensagem.
              {'\n'}• Vale para agendamentos criados pela cliente e pela administradora.
              {'\n'}• A reserva é salva mesmo se a notificação falhar.
              {'\n'}• Ative em cada aparelho que deve receber os avisos.
            </Text>
            <Text style={styles.warning}>
              Disponível para a administração (Admin e Admin Manager). A permissão de notificação
              pode ser revogada a qualquer momento nas configurações do navegador.
            </Text>
          </Card>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: spacing.sm,
    marginBottom: spacing.lg,
  },
  testButton: {
    marginBottom: spacing.lg,
  },
  helpCard: {
    gap: spacing.sm,
    marginBottom: spacing.lg,
    backgroundColor: colors.primaryLight,
  },
  helpTitle: {
    fontSize: fontSize.md,
    fontWeight: '700',
    color: colors.primaryDark,
  },
  status: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderColor: colors.border,
    paddingTop: spacing.sm,
  },
  statusLabel: {
    fontSize: fontSize.sm,
    color: colors.textMuted,
  },
  statusOn: {
    fontSize: fontSize.sm,
    fontWeight: '700',
    color: colors.success,
  },
  statusOff: {
    fontSize: fontSize.sm,
    fontWeight: '700',
    color: colors.textMuted,
  },
  cardTitle: {
    fontSize: fontSize.md,
    fontWeight: '700',
    color: colors.text,
  },
  note: {
    fontSize: fontSize.xs,
    lineHeight: 18,
    color: colors.textMuted,
  },
  warning: {
    fontSize: fontSize.xs,
    lineHeight: 18,
    color: colors.primary,
  },
});
