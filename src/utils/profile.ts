import type { User } from '@/types/database';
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

/** Rota inicial de acordo com o estado de autenticação/perfil. */
export function resolveAppRoute(profile: User | null): AppRoute {
  if (!profile) return '/login';
  if (profile.role === 'admin') return '/admin';
  return isProfileComplete(profile) ? '/client' : '/complete-profile';
}
