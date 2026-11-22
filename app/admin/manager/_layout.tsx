import { Stack } from 'expo-router';

import { AuthGate } from '@/components/auth/AuthGate';
import { colors } from '@/constants/theme';

/** Área exclusiva do Admin Manager (perfil mais alto da hierarquia). */
export default function ManagerLayout() {
  return (
    <AuthGate role="admin_manager">
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.background },
        }}
      />
    </AuthGate>
  );
}
