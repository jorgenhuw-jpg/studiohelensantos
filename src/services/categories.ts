import { SERVICE_CATEGORIES } from '@/constants/business';
import { getSupabase } from '@/lib/supabase';
import type { ServiceCategory, ServiceCategoryRow } from '@/types/database';

/**
 * Categorias configuráveis no banco.
 *
 * Enquanto o script 13 não foi executado (ou em fallback offline), usamos as
 * categorias históricas para não travar o cadastro de serviços.
 */
export async function listCategories(options?: {
  includeInactive?: boolean;
}): Promise<ServiceCategoryRow[]> {
  let query = getSupabase()
    .from('service_categories')
    .select('*')
    .order('sort_order')
    .order('name');

  if (!options?.includeInactive) {
    query = query.eq('is_active', true);
  }

  const { data, error } = await query;
  if (error) throw error;

  if (!data || data.length === 0) {
    return SERVICE_CATEGORIES.map((name, index) => ({
      id: `fallback-${index}`,
      name,
      is_active: true,
      sort_order: index,
      created_at: '',
      updated_at: '',
    }));
  }

  return data;
}

/** Nomes das categorias ativas, prontos para filtros e seletores. */
export async function listCategoryNames(): Promise<ServiceCategory[]> {
  const categories = await listCategories();
  return categories.map((category) => category.name);
}

export interface CategoryInput {
  name: string;
  sortOrder: number;
  isActive: boolean;
}

export async function createCategory(input: CategoryInput): Promise<ServiceCategoryRow> {
  const { data, error } = await getSupabase()
    .from('service_categories')
    .insert({
      name: input.name.trim(),
      sort_order: input.sortOrder,
      is_active: input.isActive,
    })
    .select('*')
    .single();

  if (error) throw error;
  return data;
}

export async function updateCategory(
  id: string,
  input: CategoryInput,
): Promise<ServiceCategoryRow> {
  const { data, error } = await getSupabase()
    .from('service_categories')
    .update({
      name: input.name.trim(),
      sort_order: input.sortOrder,
      is_active: input.isActive,
    })
    .eq('id', id)
    .select('*')
    .single();

  if (error) throw error;
  return data;
}

export async function deleteCategory(id: string): Promise<void> {
  const { error } = await getSupabase()
    .from('service_categories')
    .delete()
    .eq('id', id);

  if (error) throw error;
}

/** Quantidade de serviços (inclusive inativos) vinculados à categoria. */
export async function countCategoryServices(category: ServiceCategory): Promise<number> {
  const { count, error } = await getSupabase()
    .from('services')
    .select('id', { count: 'exact', head: true })
    .eq('category', category);

  if (error) throw error;
  return count ?? 0;
}
