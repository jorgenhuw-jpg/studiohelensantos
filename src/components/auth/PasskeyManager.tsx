import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { colors, fontSize, radius, spacing } from '@/constants/theme';
import {
  deletePasskey,
  isPasskeySupported,
  listPasskeys,
  registerPasskey,
  type PasskeySummary,
} from '@/services/passkeys';
import { getErrorMessage } from '@/utils/errors';

/**
 * Gestão de passkeys (WebAuthn) do usuário logado.
 *
 * Visível apenas na web (PWA). No app nativo, o equivalente é a biometria local
 * em `src/services/biometrics.ts`.
 */
export function PasskeyManager() {
  const [supported, setSupported] = useState(false);
  const [passkeys, setPasskeys] = useState<PasskeySummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [registering, setRegistering] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<PasskeySummary | null>(null);

  useEffect(() => {
    setSupported(isPasskeySupported());
  }, []);

  useEffect(() => {
    if (!supported) return;
    void load();
    // Carrega apenas quando o suporte for confirmado.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [supported]);

  async function load() {
    setLoading(true);
    setError(null);

    try {
      setPasskeys(await listPasskeys());
    } catch (loadError) {
      setError(getErrorMessage(loadError));
    } finally {
      setLoading(false);
    }
  }

  async function handleRegister() {
    if (registering) return;

    setRegistering(true);
    setError(null);
    setNotice(null);

    try {
      await registerPasskey();
      setNotice('Chave de acesso cadastrada neste aparelho.');
      await load();
    } catch (registerError) {
      setError(getErrorMessage(registerError));
    } finally {
      setRegistering(false);
    }
  }

  async function handleDelete() {
    const target = pendingDelete;
    if (!target) return;

    setPendingDelete(null);
    setError(null);
    setNotice(null);

    try {
      await deletePasskey(target.id);
      setNotice('Chave de acesso removida.');
      await load();
    } catch (deleteError) {
      setError(getErrorMessage(deleteError));
    }
  }

  function formatDate(value: string): string {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '—';

    return date.toLocaleDateString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  }

  if (Platform.OS !== 'web' || !supported) return null;

  return (
    <>
      <Card style={styles.card}>
        <View style={styles.header}>
          <View style={styles.icon}>
            <Ionicons name="key-outline" size={20} color={colors.primary} />
          </View>
          <View style={styles.headerText}>
            <Text style={styles.title}>Chaves de acesso (passkeys)</Text>
            <Text style={styles.description}>
              Entre sem senha usando a digital, o rosto ou o PIN deste aparelho.
            </Text>
          </View>
        </View>

        {passkeys.length > 0 ? (
          <View style={styles.list}>
            {passkeys.map((passkey) => (
              <View key={passkey.id} style={styles.row}>
                <View style={styles.rowText}>
                  <Text style={styles.rowTitle}>{passkey.friendlyName}</Text>
                  <Text style={styles.rowHint}>
                    Cadastrada em {formatDate(passkey.createdAt)}
                    {passkey.lastUsedAt
                      ? ` · usada em ${formatDate(passkey.lastUsedAt)}`
                      : ''}
                  </Text>
                </View>
                <Button
                  title="Remover"
                  variant="ghost"
                  onPress={() => setPendingDelete(passkey)}
                />
              </View>
            ))}
          </View>
        ) : (
          <Text style={styles.empty}>
            {loading
              ? 'Carregando chaves de acesso...'
              : 'Nenhuma chave de acesso cadastrada ainda.'}
          </Text>
        )}

        {notice ? <Text style={styles.notice}>{notice}</Text> : null}
        {error ? <Text style={styles.error}>{error}</Text> : null}

        <Button
          title="Cadastrar nova chave de acesso"
          variant="secondary"
          loading={registering}
          disabled={registering}
          leftIcon={
            <Ionicons name="finger-print-outline" size={20} color={colors.primaryDark} />
          }
          onPress={() => void handleRegister()}
        />
      </Card>

      <ConfirmDialog
        visible={Boolean(pendingDelete)}
        title="Remover chave de acesso"
        message={`Remover “${pendingDelete?.friendlyName ?? 'chave de acesso'}”? Você poderá cadastrar outra depois.`}
        confirmLabel="Remover"
        tone="danger"
        onConfirm={() => void handleDelete()}
        onClose={() => setPendingDelete(null)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: spacing.md,
    marginBottom: spacing.lg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
  },
  icon: {
    width: 40,
    height: 40,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primaryLight,
  },
  headerText: {
    flex: 1,
    gap: 2,
  },
  title: {
    fontSize: fontSize.md,
    fontWeight: '700',
    color: colors.text,
  },
  description: {
    fontSize: fontSize.sm,
    lineHeight: 18,
    color: colors.textMuted,
  },
  list: {
    gap: spacing.sm,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceMuted,
  },
  rowText: {
    flex: 1,
    gap: 2,
  },
  rowTitle: {
    fontSize: fontSize.sm,
    fontWeight: '700',
    color: colors.text,
  },
  rowHint: {
    fontSize: fontSize.xs,
    color: colors.textMuted,
  },
  empty: {
    fontSize: fontSize.sm,
    color: colors.textMuted,
  },
  notice: {
    fontSize: fontSize.sm,
    color: colors.success,
  },
  error: {
    fontSize: fontSize.sm,
    color: colors.danger,
  },
});
