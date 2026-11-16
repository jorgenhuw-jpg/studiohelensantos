import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, fontSize, radius, spacing } from '@/constants/theme';

type BannerTone = 'error' | 'warning' | 'info';

interface ErrorBannerProps {
  message: string;
  tone?: BannerTone;
  onRetry?: () => void;
  retryLabel?: string;
}

const TONE_STYLES = {
  error: { background: colors.dangerLight, border: colors.danger, icon: 'alert-circle-outline' as const, text: colors.danger },
  warning: { background: colors.warningLight, border: colors.warning, icon: 'warning-outline' as const, text: colors.warning },
  info: { background: colors.primaryLight, border: colors.primary, icon: 'information-circle-outline' as const, text: colors.primaryDark },
};

export function ErrorBanner({
  message,
  tone = 'error',
  onRetry,
  retryLabel = 'Tentar novamente',
}: ErrorBannerProps) {
  const palette = TONE_STYLES[tone];

  return (
    <View
      accessibilityRole="alert"
      style={[styles.container, { backgroundColor: palette.background, borderColor: palette.border }]}
    >
      <Ionicons name={palette.icon} size={18} color={palette.text} />
      <View style={styles.content}>
        <Text style={[styles.message, { color: palette.text }]}>{message}</Text>
        {onRetry ? (
          <Pressable accessibilityRole="button" onPress={onRetry} hitSlop={6}>
            <Text style={[styles.retry, { color: palette.text }]}>{retryLabel}</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
  },
  content: {
    flex: 1,
    gap: spacing.xs,
  },
  message: {
    fontSize: fontSize.sm,
    lineHeight: 20,
  },
  retry: {
    fontSize: fontSize.sm,
    fontWeight: '700',
    textDecorationLine: 'underline',
  },
});
