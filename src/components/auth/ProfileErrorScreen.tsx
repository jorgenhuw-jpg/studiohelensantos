import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, Text, View } from 'react-native';

import { BrandMark } from '@/components/brand/BrandMark';
import { Button } from '@/components/ui/Button';
import { Screen } from '@/components/ui/Screen';
import { colors, fontSize, radius, spacing } from '@/constants/theme';

interface ProfileErrorScreenProps {
  message: string;
  onRetry: () => void;
  onSignOut: () => void | Promise<void>;
}

export function ProfileErrorScreen({
  message,
  onRetry,
  onSignOut,
}: ProfileErrorScreenProps) {
  return (
    <Screen centered>
      <BrandMark compact />

      <View style={styles.iconWrapper}>
        <Ionicons name="cloud-offline-outline" size={30} color={colors.danger} />
      </View>

      <Text style={styles.title}>Não foi possível carregar seu perfil</Text>
      <Text style={styles.message}>{message}</Text>

      <View style={styles.actions}>
        <Button title="Tentar novamente" onPress={onRetry} />
        <Button title="Sair da conta" variant="ghost" onPress={() => void onSignOut()} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  iconWrapper: {
    alignSelf: 'center',
    width: 64,
    height: 64,
    marginTop: spacing.xxl,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.dangerLight,
  },
  title: {
    marginTop: spacing.lg,
    fontSize: fontSize.lg,
    fontWeight: '700',
    textAlign: 'center',
    color: colors.text,
  },
  message: {
    marginTop: spacing.sm,
    fontSize: fontSize.sm,
    lineHeight: 21,
    textAlign: 'center',
    color: colors.textMuted,
  },
  actions: {
    marginTop: spacing.xl,
    gap: spacing.sm,
  },
});
