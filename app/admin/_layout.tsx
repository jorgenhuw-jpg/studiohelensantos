import { Stack } from 'expo-router';

import { AuthGate } from '@/components/auth/AuthGate';
import { colors } from '@/constants/theme';

export default function AdminLayout() {
  return (
    <AuthGate role="admin">
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.background },
        }}
      />
    </AuthGate>
  );
}
