import { Ionicons } from '@expo/vector-icons';
import { Redirect, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { AdminHeader, HeaderIconButton } from '@/components/ui/AdminHeader';
import { Card } from '@/components/ui/Card';
import { ErrorBanner } from '@/components/ui/ErrorBanner';
import { Screen } from '@/components/ui/Screen';
import { colors, fontSize, radius, spacing } from '@/constants/theme';
import { getIsManager } from '@/services/manager';
import { getErrorMessage } from '@/utils/errors';
import { getRoleLabel } from '@/utils/profile';
import { useAuth } from '@/store/auth-context';

type ToolHref =
  | '/admin/manager/users'
  | '/admin/manager/levels'
  | '/admin/manager/tests'
  | '/admin/manager/diagnostics'
  | '/admin/notifications'
  | '/admin/promotions'
  | '/admin/manager/audit';

const TOOLS: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  description: string;
  href: ToolHref;
}[] = [
  {
    icon: 'people-outline',
    title: 'Usuários e acessos',
    description: 'Promover ou rebaixar perfis da hierarquia.',
    href: '/admin/manager/users',
  },
  {
    icon: 'trophy-outline',
    title: 'Níveis do ranking',
    description: 'Editar nomes, faixas e cores da fidelidade.',
    href: '/admin/manager/levels',
  },
  {
    icon: 'flask-outline',
    title: 'Ferramentas de teste',
    description: 'Definir pontuações e validar o ranking.',
    href: '/admin/manager/tests',
  },
  {
    icon: 'bug-outline',
    title: 'Diagnóstico de fotos',
    description: 'Ativar ou desativar o status de carregamento na vitrine.',
    href: '/admin/manager/diagnostics',
  },
  {
    icon: 'notifications-outline',
    title: 'Notificações',
    description: 'Ativar o aviso de novos agendamentos neste aparelho.',
    href: '/admin/notifications',
  },
  {
    icon: 'megaphone-outline',
    title: 'Promoções',
    description: 'Enviar uma notificação promocional às clientes com push ativo.',
    href: '/admin/promotions',
  },
  {
    icon: 'receipt-outline',
    title: 'Log de auditoria',
    description: 'Acompanhar as ações privilegiadas realizadas.',
    href: '/admin/manager/audit',
  },
];

export default function ManagerHubScreen() {
  const router = useRouter();
  const { profile } = useAuth();
  const [checking, setChecking] = useState(true);
  const [allowed, setAllowed] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    getIsManager()
      .then((result) => {
        if (!active) return;
        setAllowed(result);
        setChecking(false);
      })
      .catch((reason) => {
        if (!active) return;
        setError(getErrorMessage(reason));
        setChecking(false);
      });

    return () => {
      active = false;
    };
  }, []);

  if (checking) {
    return (
      <Screen scroll>
        <View style={styles.loading}>
          <ActivityIndicator color={colors.primary} />
        </View>
      </Screen>
    );
  }

  if (!allowed && !error) {
    return <Redirect href="/admin" />;
  }

  return (
    <Screen scroll>
      <AdminHeader
        title="Admin Manager"
        subtitle={`Acesso ilimitado · ${getRoleLabel(profile?.role)} · ${profile?.email ?? ''}`}
        right={
          <HeaderIconButton
            icon="arrow-back-outline"
            accessibilityLabel="Voltar ao painel"
            onPress={() => router.back()}
          />
        }
      />

      {error ? (
        <ErrorBanner
          message={error}
          onRetry={() => router.replace('/admin')}
          retryLabel="Voltar ao painel"
        />
      ) : null}

      <Card style={styles.intro}>
        <Text style={styles.introTitle}>Central de controle avançado</Text>
        <Text style={styles.introText}>
          Ferramentas exclusivas do nível mais alto. Tudo que é alterado aqui é registrado no log
          de auditoria.
        </Text>
      </Card>

      <View style={styles.list}>
        {TOOLS.map((tool) => (
          <Card
            key={tool.href}
            style={styles.toolCard}
            accessibilityLabel={tool.title}
            onPress={() => router.push(tool.href as never)}
          >
            <View style={styles.toolIcon}>
              <Ionicons name={tool.icon} size={22} color={colors.primary} />
            </View>
            <View style={styles.toolText}>
              <Text style={styles.toolTitle}>{tool.title}</Text>
              <Text style={styles.toolDescription}>{tool.description}</Text>
            </View>
            <Ionicons name="chevron-forward-outline" size={20} color={colors.textMuted} />
          </Card>
        ))}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  loading: {
    padding: spacing.xxxl,
    alignItems: 'center',
  },
  intro: {
    gap: spacing.xs,
    marginBottom: spacing.lg,
    backgroundColor: colors.primaryLight,
  },
  introTitle: {
    fontSize: fontSize.md,
    fontWeight: '700',
    color: colors.primaryDark,
  },
  introText: {
    fontSize: fontSize.sm,
    color: colors.text,
    lineHeight: 19,
  },
  list: {
    gap: spacing.md,
  },
  toolCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  toolIcon: {
    width: 44,
    height: 44,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceMuted,
  },
  toolText: {
    flex: 1,
    gap: 3,
  },
  toolTitle: {
    fontSize: fontSize.md,
    fontWeight: '700',
    color: colors.text,
  },
  toolDescription: {
    fontSize: fontSize.xs,
    color: colors.textMuted,
    lineHeight: 16,
  },
});
