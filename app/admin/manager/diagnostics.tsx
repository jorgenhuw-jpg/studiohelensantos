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
  getPhotoDiagnosticsEnabled,
  setPhotoDiagnosticsEnabled,
} from '@/services/photo-diagnostics';
import { getErrorMessage } from '@/utils/errors';

export default function ManagerDiagnosticsScreen() {
  const router = useRouter();
  const [enabled, setEnabled] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setEnabled(await getPhotoDiagnosticsEnabled());
    } catch (reason) {
      setError(getErrorMessage(reason));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleToggle(value: boolean) {
    if (saving || loading) return;

    const previous = enabled;
    setEnabled(value);
    setSaving(true);
    setError(null);
    setSuccess(null);

    try {
      await setPhotoDiagnosticsEnabled(value);
      setSuccess(
        value
          ? 'Diagnóstico ativado. Abra a vitrine como cliente e clique em uma foto.'
          : 'Diagnóstico desativado.',
      );
    } catch (reason) {
      setEnabled(previous);
      setError(getErrorMessage(reason));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Screen scroll>
      <AdminHeader
        title="Diagnóstico de fotos"
        subtitle="Ativação temporária para investigar as fotos da vitrine."
        right={
          <HeaderIconButton
            icon="arrow-back-outline"
            accessibilityLabel="Voltar ao hub do Manager"
            onPress={() => router.back()}
          />
        }
      />

      {loading ? <ErrorBanner message="Carregando configuração..." tone="info" /> : null}
      {error ? <ErrorBanner message={error} onRetry={() => void load()} /> : null}
      {success ? <ErrorBanner message={success} tone="info" /> : null}

      <Card style={styles.card}>
        <SwitchRow
          label="Mostrar diagnóstico na vitrine"
          description="Ao clicar em uma foto, a tela passa a exibir o status da requisição, o tipo e o tamanho do arquivo."
          value={enabled}
          onValueChange={(value) => void handleToggle(value)}
          disabled={loading || saving}
        />
        <View style={styles.status}>
          <Text style={styles.statusLabel}>Estado atual</Text>
          <Text style={enabled ? styles.statusOn : styles.statusOff}>
            {loading ? 'Carregando...' : enabled ? 'Ativado' : 'Desativado'}
          </Text>
        </View>
        {saving ? <Text style={styles.note}>Salvando...</Text> : null}
      </Card>

      <Card style={styles.card}>
        <Text style={styles.cardTitle}>O que aparece quando ativo</Text>
        <Text style={styles.note}>
          • Status HTTP da foto (200/206, 403, 404, 429 ou falha de rede);
          {'\n'}• Tipo de conteúdo e tamanho informados pelo servidor;
          {'\n'}• Erro do visualizador e bloqueios de CSP;
          {'\n'}• Aviso se a URL assinada não pôde ser renovada.
        </Text>
        <Text style={styles.warning}>
          A URL assinada nunca é exibida. Desative o diagnóstico logo após a investigação.
        </Text>
      </Card>

      <Button
        title={enabled ? 'Desativar diagnóstico' : 'Ativar diagnóstico'}
        loading={saving}
        disabled={loading || saving}
        onPress={() => void handleToggle(!enabled)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: spacing.sm,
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
    color: colors.primary,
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
