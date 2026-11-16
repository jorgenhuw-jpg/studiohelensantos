import { StyleSheet, Text, View, type ViewStyle } from 'react-native';

import { colors, fontSize, radius, spacing } from '@/constants/theme';

type BadgeTone = 'primary' | 'success' | 'warning' | 'danger' | 'muted' | 'accent';

interface BadgeProps {
  label: string;
  tone?: BadgeTone;
  size?: 'sm' | 'md';
  style?: ViewStyle;
}

const TONE_STYLES: Record<BadgeTone, { background: string; text: string }> = {
  primary: { background: colors.primaryLight, text: colors.primaryDark },
  success: { background: colors.successLight, text: colors.success },
  warning: { background: colors.warningLight, text: colors.warning },
  danger: { background: colors.dangerLight, text: colors.danger },
  muted: { background: colors.surfaceMuted, text: colors.textMuted },
  accent: { background: colors.accentLight, text: colors.accentDark },
};

export function Badge({ label, tone = 'muted', size = 'sm', style }: BadgeProps) {
  const palette = TONE_STYLES[tone];

  return (
    <View
      style={[
        styles.base,
        size === 'md' && styles.md,
        { backgroundColor: palette.background },
        style,
      ]}
    >
      <Text style={[styles.text, size === 'md' && styles.textMd, { color: palette.text }]}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  base: {
    alignSelf: 'flex-start',
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radius.pill,
  },
  md: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
  },
  text: {
    fontSize: fontSize.xs,
    fontWeight: '600',
  },
  textMd: {
    fontSize: fontSize.sm,
  },
});
