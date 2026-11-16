import { Ionicons } from '@expo/vector-icons';
import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Screen } from '@/components/ui/Screen';
import { colors, fontSize, radius, spacing } from '@/constants/theme';

interface PlaceholderScreenProps {
  title: string;
  description: string;
  icon?: keyof typeof Ionicons.glyphMap;
  badge?: string;
  children?: ReactNode;
}

/**
 * Tela provisória dos módulos que serão construídos nas etapas seguintes.
 * Mantém a navegação e o roteamento testáveis sem antecipar telas de negócio.
 */
export function PlaceholderScreen({
  title,
  description,
  icon = 'sparkles-outline',
  badge = 'Em breve',
  children,
}: PlaceholderScreenProps) {
  return (
    <Screen scroll centered>
      <View style={styles.iconWrapper}>
        <Ionicons name={icon} size={30} color={colors.primary} />
      </View>

      <Text style={styles.badge}>{badge}</Text>
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.description}>{description}</Text>

      {children ? <View style={styles.footer}>{children}</View> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  iconWrapper: {
    alignSelf: 'center',
    width: 64,
    height: 64,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primaryLight,
  },
  badge: {
    marginTop: spacing.lg,
    alignSelf: 'center',
    fontSize: fontSize.xs,
    letterSpacing: 2,
    fontWeight: '700',
    textTransform: 'uppercase',
    color: colors.accentDark,
  },
  title: {
    marginTop: spacing.sm,
    fontSize: fontSize.xl,
    fontWeight: '700',
    textAlign: 'center',
    color: colors.text,
  },
  description: {
    marginTop: spacing.sm,
    fontSize: fontSize.sm,
    lineHeight: 21,
    textAlign: 'center',
    color: colors.textMuted,
  },
  footer: {
    marginTop: spacing.xxl,
    gap: spacing.md,
  },
});
