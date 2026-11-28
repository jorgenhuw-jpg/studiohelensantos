import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';

import { AlertDialog } from '@/components/ui/AlertDialog';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ErrorBanner } from '@/components/ui/ErrorBanner';
import { Screen } from '@/components/ui/Screen';
import { LOYALTY_TERMS_VERSION } from '@/constants/business';
import { colors, fontSize, radius, spacing } from '@/constants/theme';
import { acceptLoyaltyTerms } from '@/services/client';
import { fetchLoyaltyLevels } from '@/services/loyalty-levels';
import { useAuth } from '@/store/auth-context';
import { getErrorMessage } from '@/utils/errors';
import { DEFAULT_LOYALTY_LEVELS, type LoyaltyLevel } from '@/utils/loyalty';

function buildLevelRule(levels: readonly LoyaltyLevel[]): string {
  const names = levels.map((level) => {
    const range = level.max === null ? `a partir de ${level.min}` : `${level.min} a ${level.max}`;
    return `${level.name} (${range} pontos)`;
  });
  const list =
    names.length > 1
      ? `${names.slice(0, -1).join(', ')} e ${names[names.length - 1]}`
      : names[0] ?? 'Bronze (1 a 20 pontos)';

  return `${list}. Cada nível tem uma cor própria. O nível é calculado pelo total de pontos conquistados e nunca diminui, mesmo após uma troca.`;
}

const RULES = [
  {
    title: 'Como ganhar pontos',
    text: 'A cada procedimento elegível realizado, você ganha 1 ponto. A cliente não recebe pontuação de fidelidade ao adquirir serviços de pacotes promocionais.',
  },
  {
    title: 'Quanto vale o ponto',
    text: 'Cada ponto vale R$ 1,00 em desconto.',
  },
  {
    title: 'Como trocar',
    text: 'Você pode trocar de 1 a 20 pontos por vez, quando quiser. Cada ponto trocado vale R$ 1,00 de desconto. Pacotes promocionais não aceitam desconto por pontos.',
  },
  {
    title: 'Limite por troca',
    text: 'O limite é de 20 pontos por agendamento (R$ 20,00), nunca acima do valor dos serviços elegíveis. Mesmo tendo mais pontos, o restante fica salvo para a próxima troca.',
  },
  {
    title: 'Validade',
    text: 'Seus pontos não têm validade e nunca expiram.',
  },
  {
    title: 'Seus níveis',
    text: '', // preenchido com os níveis configurados no banco
  },
  {
    title: 'Cancelamento',
    text: 'Se você cancelar o agendamento, os pontos usados voltam para o seu saldo. Em caso de falta, não há devolução.',
  },
  {
    title: 'Pacotes promocionais',
    text: 'A pontuação da fidelidade não pode ser utilizada em pacotes promocionais e a cliente não recebe pontos ao adquirir serviços de pacotes promocionais. Em agendamento misto, o desconto e os pontos creditados incidem apenas sobre os demais serviços.',
  },
  {
    title: 'Aplicação do desconto',
    text: 'O desconto é aplicado no agendamento em que você usar seus pontos, até o limite do valor dos serviços elegíveis.',
  },
];

export default function LoyaltyTermsScreen() {
  const router = useRouter();
  const { profile, refreshProfile } = useAuth();

  const accepted =
    Boolean(profile?.loyalty_terms_accepted_at) &&
    profile?.loyalty_terms_version === LOYALTY_TERMS_VERSION;
  const [checked, setChecked] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [levels, setLevels] = useState<readonly LoyaltyLevel[]>(DEFAULT_LOYALTY_LEVELS);

  useEffect(() => {
    fetchLoyaltyLevels()
      .then((configured) => {
        if (configured.length > 0) setLevels(configured);
      })
      .catch(() => {
        // Se a tabela ainda não existir, mantém os níveis padrão do app.
      });
  }, []);

  const levelRuleText = buildLevelRule(levels);

  async function handleConfirm() {
    if (!checked || saving) return;
    setSaving(true);
    setError(null);
    try {
      await acceptLoyaltyTerms(LOYALTY_TERMS_VERSION);
      refreshProfile();
      setSuccess(true);
    } catch (saveError) {
      setError(getErrorMessage(saveError));
    } finally {
      setSaving(false);
    }
  }

  const acceptedDate = profile?.loyalty_terms_accepted_at
    ? new Date(profile.loyalty_terms_accepted_at).toLocaleDateString('pt-BR')
    : '';

  return (
    <Screen scroll>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.backButton}>
          <Ionicons name="arrow-back" size={20} color={colors.text} />
        </Pressable>
        <View style={styles.headerText}>
          <Text style={styles.eyebrow}>STUDIO HELEN SANTOS</Text>
          <Text style={styles.title}>Regras da fidelidade</Text>
        </View>
      </View>

      {error ? <ErrorBanner message={error} /> : null}

      <Card style={styles.card}>
        <Text style={styles.intro}>
          Leia com atenção como funciona o programa de fidelidade. Seus pontos
          não têm validade e o desconto é aplicado direto no agendamento.
        </Text>

        {RULES.map((rule, index) => (
          <View key={rule.title} style={styles.rule}>
            <Text style={styles.ruleTitle}>
              {index + 1}. {rule.title}
            </Text>
            <Text style={styles.ruleText}>
              {rule.title === 'Seus níveis' ? levelRuleText : rule.text}
            </Text>
          </View>
        ))}
      </Card>

      <Card style={styles.acceptCard}>
        <Pressable
          onPress={() => !accepted && setChecked((current) => !current)}
          disabled={accepted || saving}
          style={styles.checkboxRow}
        >
          <View style={[styles.checkbox, checked || accepted ? styles.checkboxOn : null]}>
            {checked || accepted ? (
              <Ionicons name="checkmark" size={16} color={colors.surface} />
            ) : null}
          </View>
          <Text style={styles.checkboxLabel}>
            Li e entendi as regras acima e concordo em participar do programa de
            fidelidade.
          </Text>
        </Pressable>

        {accepted ? (
          <View style={styles.acceptedBox}>
            <Ionicons name="checkmark-circle" size={18} color={colors.success} />
            <Text style={styles.acceptedText}>
              Você concordou com as regras em {acceptedDate}.
            </Text>
          </View>
        ) : null}

        <Button
          title={accepted ? 'Voltar' : 'Concordo e continuar'}
          variant={accepted ? 'ghost' : 'primary'}
          loading={saving}
          disabled={accepted ? false : !checked || saving}
          onPress={() => (accepted ? router.back() : void handleConfirm())}
        />
      </Card>

      <AlertDialog
        visible={success}
        title="Regras aceitas!"
        message="Agora você já pode usar seus pontos de fidelidade ao confirmar um agendamento."
        onClose={() => {
          setSuccess(false);
          router.back();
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
  card: {
    gap: spacing.md,
    marginBottom: spacing.lg,
  },
  intro: {
    fontSize: fontSize.sm,
    lineHeight: 20,
    color: colors.textMuted,
  },
  rule: {
    gap: 4,
  },
  ruleTitle: {
    fontSize: fontSize.sm,
    fontWeight: '700',
    color: colors.text,
  },
  ruleText: {
    fontSize: fontSize.sm,
    lineHeight: 20,
    color: colors.textMuted,
  },
  acceptCard: {
    gap: spacing.md,
  },
  checkboxRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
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
  checkboxLabel: {
    flex: 1,
    fontSize: fontSize.sm,
    lineHeight: 20,
    color: colors.text,
  },
  acceptedBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.sm,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceMuted,
  },
  acceptedText: {
    flex: 1,
    fontSize: fontSize.xs,
    color: colors.textMuted,
  },
});
