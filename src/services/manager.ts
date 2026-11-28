import { getSupabase } from '@/lib/supabase';
import type { AdminAuditLog, LoyaltyCard, User, UserRole } from '@/types/database';
import type { LoyaltyLevel } from '@/utils/loyalty';

import { fetchLoyaltyLevels } from './loyalty-levels';

/** Confirma no banco que a sessão atual pertence ao Admin Manager. */
export async function getIsManager(): Promise<boolean> {
  const { data, error } = await getSupabase().rpc('is_manager');
  if (error) throw error;
  return Boolean(data);
}

/** Todos os perfis — a RLS já limita este SELECT a admin/manager. */
export async function getManagedUsers(): Promise<User[]> {
  const { data, error } = await getSupabase()
    .from('users')
    .select('*')
    .order('name', { ascending: true });

  if (error) throw error;
  return data ?? [];
}

/** Promover/rebaixar outro perfil (a RPC impede autoalteração). */
export async function changeUserRole(userId: string, role: UserRole): Promise<void> {
  const { error } = await getSupabase().rpc('set_user_role', {
    p_user_id: userId,
    p_role: role,
  });

  if (error) throw error;
}

/** Níveis do ranking configurados no banco. */
export async function getLoyaltyLevels(): Promise<LoyaltyLevel[]> {
  return fetchLoyaltyLevels();
}

export interface LoyaltyLevelInput {
  minPoints: number;
  maxPoints: number | null;
  name: string;
  color: string;
  softColor: string;
  nextMin: number | null;
}

export async function saveLoyaltyLevel(input: LoyaltyLevelInput): Promise<void> {
  const { error } = await getSupabase().rpc('save_loyalty_level', {
    p_min_points: input.minPoints,
    p_max_points: input.maxPoints,
    p_name: input.name,
    p_color: input.color,
    p_soft_color: input.softColor,
    p_next_min: input.nextMin,
  });

  if (error) throw error;
}

export async function deleteLoyaltyLevel(minPoints: number): Promise<void> {
  const { error } = await getSupabase().rpc('delete_loyalty_level', {
    p_min_points: minPoints,
  });

  if (error) throw error;
}

/** Ferramenta de teste: define saldo e total histórico de pontos da cliente. */
export async function setTestLoyaltyPoints(
  clientId: string,
  points: number,
  totalEarned: number,
): Promise<void> {
  const { error } = await getSupabase().rpc('set_test_loyalty_points', {
    p_client_id: clientId,
    p_points: points,
    p_total_earned: totalEarned,
  });

  if (error) throw error;
}

/** Cartão atual da cliente, para pré-carregar a ferramenta de teste. */
export async function getClientLoyaltyForTest(clientId: string): Promise<LoyaltyCard | null> {
  const { data, error } = await getSupabase()
    .from('loyalty_cards')
    .select('*')
    .eq('client_id', clientId)
    .maybeSingle();

  if (error) throw error;
  return data;
}

/** Últimas ações privilegiadas registradas no banco. */
export async function getAdminAuditLog(limit = 50): Promise<AdminAuditLog[]> {
  const { data, error } = await getSupabase()
    .from('admin_audit_log')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) throw error;
  return data ?? [];
}

/** Texto amigável para a ação registrada no log. */
export function describeAuditAction(action: string): string {
  const labels: Record<string, string> = {
    alterar_perfil: 'Alteração de perfil de acesso',
    excluir_cliente: 'Exclusão de cadastro de cliente',
    teste_definir_pontos: 'Teste de pontuação de fidelidade',
    salvar_nivel: 'Nível do ranking salvo',
    remover_nivel: 'Nível do ranking removido',
  };

  return labels[action] ?? action;
}
