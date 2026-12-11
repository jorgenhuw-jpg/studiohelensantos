import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { BiometricLockScreen } from '@/components/auth/BiometricLockScreen';
import { PushBootstrap } from '@/components/push/PushBootstrap';
import { LoadingScreen } from '@/components/ui/LoadingScreen';
import { colors } from '@/constants/theme';
import { AuthProvider, useAuth } from '@/store/auth-context';

function RootNavigator() {
  const { biometricLocked, isSecurityCheckPending } = useAuth();

  return (
    <View style={styles.root}>
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.background },
        }}
      />

      {isSecurityCheckPending ? (
        <View style={styles.overlay}>
          <LoadingScreen brand message="Verificando a segurança do aparelho..." />
        </View>
      ) : null}

      {!isSecurityCheckPending && biometricLocked ? (
        <View style={styles.overlay}>
          <BiometricLockScreen />
        </View>
      ) : null}
    </View>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <PushBootstrap />
        <StatusBar style="dark" />
        <RootNavigator />
      </AuthProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.background,
  },
  overlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: colors.background,
    zIndex: 10,
  },
});
