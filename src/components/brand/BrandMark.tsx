import { StyleSheet, Text, View } from 'react-native';

import { colors, spacing } from '@/constants/theme';

interface BrandMarkProps {
  subtitle?: string;
  compact?: boolean;
}

export function BrandMark({
  subtitle = 'Depilação & Design de Sobrancelhas',
  compact = false,
}: BrandMarkProps) {
  return (
    <View style={styles.container}>
      <Text style={[styles.eyebrow, compact && styles.eyebrowCompact]}>STUDIO</Text>
      <Text style={[styles.name, compact && styles.nameCompact]}>Helen Santos</Text>
      <View style={[styles.divider, compact && styles.dividerCompact]} />
      {!compact ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
  },
  eyebrow: {
    fontSize: 12,
    letterSpacing: 4,
    fontWeight: '600',
    color: colors.accent,
  },
  eyebrowCompact: {
    fontSize: 10,
    letterSpacing: 3,
  },
  name: {
    marginTop: spacing.xs,
    fontSize: 34,
    fontWeight: '700',
    color: colors.primary,
    letterSpacing: 0.5,
  },
  nameCompact: {
    fontSize: 22,
  },
  divider: {
    width: 48,
    height: 2,
    marginVertical: spacing.lg,
    backgroundColor: colors.accent,
  },
  dividerCompact: {
    marginVertical: spacing.sm,
    width: 32,
  },
  subtitle: {
    fontSize: 15,
    textAlign: 'center',
    color: colors.textMuted,
  },
});
