import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { BrandMark } from '@/components/brand/BrandMark';
import { colors, spacing } from '@/constants/theme';

interface LoadingScreenProps {
  message?: string;
  /** Exibe o cabeçalho da marca (usado nas transições iniciais). */
  brand?: boolean;
}

export function LoadingScreen({
  message = 'Carregando...',
  brand = false,
}: LoadingScreenProps) {
  return (
    <View style={styles.container}>
      {brand ? <BrandMark compact /> : null}
      <ActivityIndicator
        size="large"
        color={colors.primary}
        style={brand ? styles.spinner : undefined}
      />
      <Text style={styles.message}>{message}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
    backgroundColor: colors.background,
  },
  spinner: {
    marginTop: spacing.xl,
  },
  message: {
    marginTop: spacing.lg,
    fontSize: 14,
    textAlign: 'center',
    color: colors.textMuted,
  },
});
