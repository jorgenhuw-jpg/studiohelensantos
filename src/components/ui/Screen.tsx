import type { ReactNode } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';

import { colors, spacing } from '@/constants/theme';

interface ScreenProps {
  children: ReactNode;
  /** Habilita rolagem vertical (recomendado em formulários). */
  scroll?: boolean;
  /** Centraliza o conteúdo verticalmente. */
  centered?: boolean;
  /** Limita a largura em telas grandes (web/tablet). */
  narrow?: boolean;
  /** Evita que o teclado cubra os campos. */
  keyboardAvoiding?: boolean;
  edges?: readonly Edge[];
  contentStyle?: StyleProp<ViewStyle>;
}

/**
 * Container base de tela: SafeArea + fundo do tema + largura confortável no web.
 */
export function Screen({
  children,
  scroll = false,
  centered = false,
  narrow = true,
  keyboardAvoiding = false,
  edges = ['top', 'bottom'],
  contentStyle,
}: ScreenProps) {
  const inner = (
    <View
      style={[
        styles.inner,
        narrow && styles.narrow,
        centered && styles.centered,
        !scroll && styles.flex,
        contentStyle,
      ]}
    >
      {children}
    </View>
  );

  const body = scroll ? (
    <ScrollView
      contentContainerStyle={[styles.scrollContent, centered && styles.scrollCentered]}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      {inner}
    </ScrollView>
  ) : (
    inner
  );

  return (
    <SafeAreaView style={styles.safeArea} edges={edges}>
      {keyboardAvoiding ? (
        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          {body}
        </KeyboardAvoidingView>
      ) : (
        body
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
  flex: {
    flex: 1,
  },
  inner: {
    flexGrow: 1,
    width: '100%',
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.xl,
  },
  narrow: {
    maxWidth: 480,
    alignSelf: 'center',
  },
  centered: {
    justifyContent: 'center',
    alignItems: 'stretch',
  },
  scrollContent: {
    flexGrow: 1,
    paddingVertical: spacing.lg,
  },
  scrollCentered: {
    justifyContent: 'center',
  },
});
