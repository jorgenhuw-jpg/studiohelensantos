import { getSupabase } from '@/lib/supabase';
import type { User } from '@/types/database';
import { isUniqueViolation } from '@/utils/errors';

export async function fetchProfile(userId: string): Promise<User | null> {
  const { data, error } = await getSupabase()
    .from('users')
    .select('*')
    .eq('id', userId)
    .maybeSingle();

  if (error) throw error;
  return data;
}

/**
 * Garante que existe um perfil em public.users para o usuário autenticado.
 * O trigger `handle_new_auth_user` normalmente já cria; isto cobre falhas/contas antigas.
 */
export async function ensureProfile(input: {
  id: string;
  email: string | null;
  name: string | null;
}): Promise<User> {
  const existing = await fetchProfile(input.id);
  if (existing) return existing;

  const { data, error } = await getSupabase()
    .from('users')
    .insert({
      id: input.id,
      email: input.email ?? '',
      name: input.name ?? '',
    })
    .select('*')
    .single();

  if (error) {
    if (isUniqueViolation(error)) {
      const retry = await fetchProfile(input.id);
      if (retry) return retry;
    }
    throw error;
  }

  return data;
}

export interface ClientProfileInput {
  name: string;
  whatsapp: string;
  cpf: string;
  birth_date: string;
}

export async function saveClientProfile(
  userId: string,
  email: string,
  input: ClientProfileInput,
): Promise<User> {
  const { data, error } = await getSupabase()
    .from('users')
    .upsert(
      {
        id: userId,
        email,
        name: input.name,
        whatsapp: input.whatsapp,
        cpf: input.cpf,
        birth_date: input.birth_date,
      },
      { onConflict: 'id' },
    )
    .select('*')
    .single();

  if (error) throw error;
  return data;
}
