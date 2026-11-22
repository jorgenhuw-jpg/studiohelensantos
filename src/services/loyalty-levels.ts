import { getSupabase } from '@/lib/supabase';
import { fromLoyaltyLevelRows, type LoyaltyLevel } from '@/utils/loyalty';

/** Níveis configurados no banco; a RLS permite leitura a qualquer perfil autenticado. */
export async function fetchLoyaltyLevels(): Promise<LoyaltyLevel[]> {
  const { data, error } = await getSupabase()
    .from('loyalty_levels')
    .select('*')
    .order('min_points', { ascending: true });

  if (error) throw error;
  return fromLoyaltyLevelRows(data ?? []);
}
