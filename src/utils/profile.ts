import type { User, UserRole } from '@/types/database';
import { isValidCpf, onlyDigits } from '@/utils/cpf';

export type AppRoute = '/login' | '/complete-profile' | '/client' | '/admin';

/**
 * Um perfil de cliente só está apto a usar o app depois de completar
 * Nome, WhatsApp, CPF e Data de Nascimento (regra da Etapa 2).
 */
export function isProfileComplete(profile: User | null): boolean {
  if (!profile) return false;

  return (
    profile.name.trim().length >= 3 &&
    onlyDigits(profile.whatsapp ?? '').length >= 10 &&
    isValidCpf(profile.cpf ?? '') &&
    Boolean(profile.birth_date)
  );
}

/** Perfis com acesso ao painel administrativo (Administradora e Admin Manager). */
export function isAdminRole(role: UserRole | null | undefined): boolean {
  return role === 'admin' || role === 'admin_manager';
}

/** Somente o Admin Manager acessa as ferramentas exclusivas. */
export function isManagerRole(role: UserRole | null | undefined): boolean {
  return role === 'admin_manager';
}

/** Nome amigável do perfil exibido na interface. */
export function getRoleLabel(role: UserRole | null | undefined): string {
  if (role === 'admin_manager') return 'Admin Manager';
  if (role === 'admin') return 'Administradora';
  if (role === 'client') return 'Cliente';
  return 'Sem perfil';
}

/** Rota inicial de acordo com o estado de autenticação/perfil. */
export function resolveAppRoute(profile: User | null): AppRoute {
  if (!profile) return '/login';
  if (isAdminRole(profile.role)) return '/admin';
  return isProfileComplete(profile) ? '/client' : '/complete-profile';
}
