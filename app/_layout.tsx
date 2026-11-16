import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { BiometricLockScreen } from '@/components/auth/BiometricLockScreen';
import { colors } from '@/constants/theme';
import { AuthProvider, useAuth } from '@/store/auth-context';

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <StatusBar style="dark" />
        <RootNavigator />
      </AuthProvider>
    </SafeAreaProvider>
  );
}

function RootNavigator() {
  const { biometricLocked } = useAuth();

  return (
    <View style={styles.root}>
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.background },
        }}
      />

      {/*
        O bloqueio biométrico é uma camada opaca sobre a navegação, mantendo o
        navegador de rotas montado (o fallback por senha precisa navegar).
      */}
      {biometricLocked ? (
        <View style={StyleSheet.absoluteFill}>
          <BiometricLockScreen />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.background,
  },
});
