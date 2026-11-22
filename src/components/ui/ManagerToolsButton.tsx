import { useRouter } from 'expo-router';

import { HeaderIconButton } from '@/components/ui/AdminHeader';
import { useAuth } from '@/store/auth-context';
import { isManagerRole } from '@/utils/profile';

/** Atalho para o hub do Admin Manager, visível somente para esse perfil. */
export function ManagerToolsButton() {
  const { profile } = useAuth();
  const router = useRouter();

  if (!isManagerRole(profile?.role)) return null;

  return (
    <HeaderIconButton
      icon="key-outline"
      accessibilityLabel="Ferramentas do Admin Manager"
      onPress={() => router.push('/admin/manager' as never)}
    />
  );
}
