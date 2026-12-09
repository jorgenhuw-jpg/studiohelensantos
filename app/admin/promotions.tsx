import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { AdminHeader, HeaderIconButton } from '@/components/ui/AdminHeader';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Chip } from '@/components/ui/Chip';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { ErrorBanner } from '@/components/ui/ErrorBanner';
import { Screen } from '@/components/ui/Screen';
import { TextField } from '@/components/ui/TextField';
import { colors, fontSize, radius, spacing } from '@/constants/theme';
import {
  getPromoRecipientCount,
  listPromoAudience,
  listPromoCampaigns,
  sendPromoCampaign,
  sendPromoTest,
} from '@/services/promo-push';
import type { PromoAudienceMember, PromoCampaign } from '@/services/promo-push';
import { formatSalonDateTime } from '@/utils/date';
import { getErrorMessage } from '@/utils/errors';
import { formatWhatsapp } from '@/utils/phone';
import { getInitials } from '@/utils/text';
import {
  PROMO_BODY_MAX,
  PROMO_TITLE_MAX,
  PromoValidationError,
  validatePromoDraft,
} from '@/utils/promo';

const STATUS_LABELS: Record<PromoCampaign['status'], string> = {
  sending: 'Enviando',
  sent: 'Enviada',
  partial: 'Parcial',
  failed: 'Falhou',
};

function statusStyle(status: PromoCampaign['status']) {
  if (status === 'sent') return styles.badgeSent;
  if (status === 'partial') return styles.badgePartial;
  if (status === 'failed') return styles.badgeFailed;
  return styles.badgeSending;
}

export default function AdminPromotionsScreen() {
  const router = useRouter();

  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [recipients, setRecipients] = useState(0);
  const [audience, setAudience] = useState<PromoAudienceMember[]>([]);
  const [audienceFilter, setAudienceFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [campaigns, setCampaigns] = useState<PromoCampaign[]>([]);
  const [loading, setLoading] = useState(true);
  const [testing, setTesting] = useState(false);
  const [sending, setSending] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [count, history, people] = await Promise.all([
        getPromoRecipientCount(),
        listPromoCampaigns(),
        listPromoAudience(),
      ]);
      setRecipients(count);
      setCampaigns(history);
      setAudience(people);
    } catch (reason) {
      setError(getErrorMessage(reason));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!success) return;
    const timeout = setTimeout(() => setSuccess(null), 6000);
    return () => clearTimeout(timeout);
  }, [success]);

  function updateTitle(value: string) {
    setTitle(value);
    setFieldErrors((current) => {
      const next = { ...current };
      delete next.title;
      return next;
    });
  }

  function updateBody(value: string) {
    setBody(value);
    setFieldErrors((current) => {
      const next = { ...current };
      delete next.body;
      return next;
    });
  }

  function readDraft(): { title: string; body: string } | null {
    setFieldErrors({});
    try {
      return validatePromoDraft({ title, body });
    } catch (reason) {
      if (reason instanceof PromoValidationError) {
        setFieldErrors({ [reason.field]: reason.message });
        return null;
      }
      setError(getErrorMessage(reason));
      return null;
    }
  }

  async function handleTest() {
    if (testing || sending) return;

    const draft = readDraft();
    if (!draft) return;

    setTesting(true);
    setError(null);
    setSuccess(null);

    try {
      const sent = await sendPromoTest(draft.title, draft.body);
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

  function handleOpenConfirm() {
    if (testing || sending) return;
    if (!readDraft()) return;
    setConfirmOpen(true);
  }

  async function handleSend() {
    if (sending) return;

    const draft = readDraft();
    if (!draft) {
      setConfirmOpen(false);
      return;
    }

    setSending(true);
    setError(null);
    setSuccess(null);

    try {
      const result = await sendPromoCampaign(draft.title, draft.body);
      const parts = [`Promoção enviada para ${result.sent} aparelho(s).`];
      if (result.removed) parts.push(`${result.removed} inscrição(ões) inválida(s) removida(s).`);
      if (result.failed) parts.push(`${result.failed} falha(s) de entrega.`);

      setSuccess(parts.join(' '));
      setTitle('');
      setBody('');
      setConfirmOpen(false);
      await load();
    } catch (reason) {
      setConfirmOpen(false);
      setError(getErrorMessage(reason));
    } finally {
      setSending(false);
    }
  }

  const activeAudienceCount = audience.filter((member) => member.pushActive).length;
  const inactiveAudienceCount = audience.length - activeAudienceCount;
  const visibleAudience = audience.filter((member) =>
    audienceFilter === 'all'
      ? true
      : audienceFilter === 'active'
        ? member.pushActive
        : !member.pushActive,
  );

  return (
    <Screen scroll>
      <AdminHeader
        title="Promoções"
        subtitle="Envie uma notificação promocional às clientes com Web Push ativo."
        right={
          <HeaderIconButton
            icon="arrow-back-outline"
            accessibilityLabel="Voltar"
            onPress={() => router.back()}
          />
        }
      />

      {error ? <ErrorBanner message={error} onRetry={() => void load()} /> : null}
      {success ? <ErrorBanner message={success} tone="info" /> : null}

      <Card style={styles.card}>
        <View style={styles.audienceRow}>
          <View style={styles.audienceIcon}>
            <Ionicons name="people-outline" size={22} color={colors.primary} />
          </View>
          <View style={styles.audienceText}>
            <Text style={styles.audienceTitle}>
              {loading
                ? 'Contando destinatárias...'
                : `${recipients} ${recipients === 1 ? 'cliente' : 'clientes'} com notificações ativas`}
            </Text>
            <Text style={styles.note}>
              A promoção chega apenas a quem ativou as notificações no aparelho. No
              iPhone/iPad é necessário ter o app instalado na tela de início (iOS 16.4+).
            </Text>
          </View>
        </View>

        <View style={styles.audienceDivider} />

        <View style={styles.audienceListHeader}>
          <Text style={styles.cardTitle}>Clientes</Text>
          <Text style={styles.audienceSummary}>
            {activeAudienceCount} {activeAudienceCount === 1 ? 'ativa' : 'ativas'} ·{' '}
            {inactiveAudienceCount} sem notificações
          </Text>
        </View>

        {!loading && audience.length === 0 ? (
          <Text style={styles.note}>Nenhuma cliente cadastrada.</Text>
        ) : null}

        {audience.length > 0 ? (
          <>
            <View style={styles.filterRow}>
              <Chip
                label={`Todas (${audience.length})`}
                selected={audienceFilter === 'all'}
                onPress={() => setAudienceFilter('all')}
              />
              <Chip
                label={`Ativas (${activeAudienceCount})`}
                selected={audienceFilter === 'active'}
                onPress={() => setAudienceFilter('active')}
              />
              <Chip
                label={`Inativas (${inactiveAudienceCount})`}
                selected={audienceFilter === 'inactive'}
                onPress={() => setAudienceFilter('inactive')}
              />
            </View>

            <View style={styles.audienceList}>
              {visibleAudience.map((member, index) => (
                <View
                  key={member.id}
                  style={[
                    styles.audienceItem,
                    index > 0 && styles.audienceItemDivider,
                  ]}
                >
                  <View style={styles.audienceAvatar}>
                    <Text style={styles.audienceAvatarText}>
                      {getInitials(member.name)}
                    </Text>
                  </View>
                  <View style={styles.audienceMember}>
                    <Text style={styles.audienceName} numberOfLines={1}>
                      {member.name}
                    </Text>
                    <Text style={styles.audienceContact}>
                      {member.whatsapp ? formatWhatsapp(member.whatsapp) : 'Sem WhatsApp'}
                    </Text>
                  </View>
                  <Badge
                    label={member.pushActive ? 'Ativas' : 'Inativas'}
                    tone={member.pushActive ? 'success' : 'muted'}
                  />
                </View>
              ))}
            </View>

            {visibleAudience.length === 0 ? (
              <Text style={styles.note}>Nenhuma cliente neste filtro.</Text>
            ) : null}
          </>
        ) : null}
      </Card>

      <Card style={styles.card}>
        <Text style={styles.cardTitle}>Nova promoção</Text>

        <TextField
          label="Título"
          value={title}
          onChangeText={updateTitle}
          placeholder="Ex.: 20% off esta semana"
          maxLength={PROMO_TITLE_MAX}
          error={fieldErrors.title}
          hint={`${title.length}/${PROMO_TITLE_MAX} caracteres`}
        />

        <TextField
          label="Mensagem"
          value={body}
          onChangeText={updateBody}
          placeholder="Ex.: Agende seu horário até sexta e aproveite o desconto."
          maxLength={PROMO_BODY_MAX}
          multiline
          numberOfLines={4}
          error={fieldErrors.body}
          hint={`${body.length}/${PROMO_BODY_MAX} caracteres`}
        />

        <View style={styles.preview}>
          <Text style={styles.previewLabel}>PRÉVIA DA NOTIFICAÇÃO</Text>
          <View style={styles.previewRow}>
            <View style={styles.previewIcon}>
              <Ionicons name="notifications" size={18} color={colors.white} />
            </View>
            <View style={styles.previewText}>
              <Text style={styles.previewTitle}>
                {title.trim() || 'Título da promoção'}
              </Text>
              <Text style={styles.previewBody}>
                {body.trim() || 'Mensagem que a cliente vai receber no aparelho.'}
              </Text>
              <Text style={styles.previewHint}>Toque para agendar seu horário</Text>
            </View>
          </View>
        </View>
      </Card>

      <Button
        title="Enviar teste para este aparelho"
        variant="secondary"
        loading={testing}
        disabled={testing || sending}
        onPress={() => void handleTest()}
        style={styles.action}
      />

      <Button
        title={
          recipients > 0
            ? `Enviar para ${recipients} ${recipients === 1 ? 'cliente' : 'clientes'}`
            : 'Nenhuma cliente com notificações ativas'
        }
        loading={sending}
        disabled={testing || sending || loading || recipients === 0}
        onPress={handleOpenConfirm}
        style={styles.action}
      />

      <Card style={styles.card}>
        <Text style={styles.cardTitle}>Como funciona</Text>
        <Text style={styles.note}>
          • A notificação abre o app direto na página de agendamento.
          {'\n'}• O envio real é feito pelo servidor; a chave privada não passa pelo
          navegador.
          {'\n'}• Limites de segurança: 1 envio a cada 2 minutos e 5 por dia, por conta.
          {'\n'}• A cliente pode desativar as notificações em Perfil → Notificações.
        </Text>
      </Card>

      <Card style={styles.card}>
        <View style={styles.historyHeader}>
          <Text style={styles.cardTitle}>Histórico</Text>
          {loading ? <ActivityIndicator color={colors.primary} /> : null}
        </View>

        {!loading && campaigns.length === 0 ? (
          <Text style={styles.note}>Nenhuma promoção enviada ainda.</Text>
        ) : null}

        {campaigns.map((campaign) => (
          <View key={campaign.id} style={styles.historyItem}>
            <View style={styles.historyTop}>
              <Text style={styles.historyTitle} numberOfLines={1}>
                {campaign.title}
              </Text>
              <Text style={[styles.badge, statusStyle(campaign.status)]}>
                {STATUS_LABELS[campaign.status] ?? campaign.status}
              </Text>
            </View>
            <Text style={styles.historyBody} numberOfLines={2}>
              {campaign.body}
            </Text>
            <Text style={styles.historyMeta}>
              {formatSalonDateTime(campaign.created_at)} · {campaign.sent} enviada(s)
              {campaign.failed ? ` · ${campaign.failed} falha(s)` : ''}
              {campaign.removed ? ` · ${campaign.removed} removida(s)` : ''}
            </Text>
            {campaign.last_error ? (
              <Text style={styles.historyError}>{campaign.last_error}</Text>
            ) : null}
          </View>
        ))}
      </Card>

      <ConfirmDialog
        visible={confirmOpen}
        title="Enviar promoção"
        message={`A notificação será enviada para ${recipients} ${recipients === 1 ? 'cliente' : 'clientes'} com notificações ativas. Deseja continuar?`}
        confirmLabel="Enviar agora"
        loading={sending}
        onConfirm={() => void handleSend()}
        onClose={() => setConfirmOpen(false)}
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
  audienceRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
  },
  audienceIcon: {
    width: 44,
    height: 44,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primaryLight,
  },
  audienceText: {
    flex: 1,
    gap: spacing.xs,
  },
  audienceTitle: {
    fontSize: fontSize.md,
    fontWeight: '700',
    color: colors.text,
  },
  audienceDivider: {
    height: 1,
    backgroundColor: colors.border,
  },
  audienceListHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  audienceSummary: {
    flexShrink: 1,
    textAlign: 'right',
    fontSize: fontSize.xs,
    color: colors.textMuted,
  },
  filterRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  audienceList: {
    gap: 0,
  },
  audienceItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.sm,
  },
  audienceItemDivider: {
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  audienceAvatar: {
    width: 36,
    height: 36,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primaryLight,
  },
  audienceAvatarText: {
    fontSize: fontSize.xs,
    fontWeight: '700',
    color: colors.primaryDark,
  },
  audienceMember: {
    flex: 1,
    gap: 2,
  },
  audienceName: {
    fontSize: fontSize.sm,
    fontWeight: '600',
    color: colors.text,
  },
  audienceContact: {
    fontSize: fontSize.xs,
    color: colors.textMuted,
  },
  note: {
    fontSize: fontSize.xs,
    lineHeight: 18,
    color: colors.textMuted,
  },
  preview: {
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceMuted,
    borderWidth: 1,
    borderColor: colors.border,
  },
  previewLabel: {
    fontSize: 10,
    letterSpacing: 1.5,
    fontWeight: '700',
    color: colors.textMuted,
  },
  previewRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
  },
  previewIcon: {
    width: 36,
    height: 36,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary,
  },
  previewText: {
    flex: 1,
    gap: 2,
  },
  previewTitle: {
    fontSize: fontSize.sm,
    fontWeight: '700',
    color: colors.text,
  },
  previewBody: {
    fontSize: fontSize.sm,
    lineHeight: 18,
    color: colors.text,
  },
  previewHint: {
    fontSize: fontSize.xs,
    color: colors.textMuted,
  },
  action: {
    marginBottom: spacing.md,
  },
  historyHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  historyItem: {
    gap: spacing.xs,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  historyTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  historyTitle: {
    flex: 1,
    fontSize: fontSize.sm,
    fontWeight: '700',
    color: colors.text,
  },
  historyBody: {
    fontSize: fontSize.sm,
    lineHeight: 18,
    color: colors.text,
  },
  historyMeta: {
    fontSize: fontSize.xs,
    color: colors.textMuted,
  },
  historyError: {
    fontSize: fontSize.xs,
    color: colors.danger,
  },
  badge: {
    fontSize: 10,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: radius.pill,
    overflow: 'hidden',
  },
  badgeSent: {
    color: colors.success,
    backgroundColor: colors.successLight,
  },
  badgePartial: {
    color: colors.warning,
    backgroundColor: colors.warningLight,
  },
  badgeFailed: {
    color: colors.danger,
    backgroundColor: colors.dangerLight,
  },
  badgeSending: {
    color: colors.primaryDark,
    backgroundColor: colors.primaryLight,
  },
});
