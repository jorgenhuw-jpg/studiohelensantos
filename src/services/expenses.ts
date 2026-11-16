import { getSupabase } from '@/lib/supabase';
import type { Expense, ExpenseInsert, ExpenseUpdate } from '@/types/database';

export async function listExpenses(monthReference: string): Promise<Expense[]> {
  const [year, month] = monthReference.slice(0, 7).split('-').map(Number);
  const first = `${year}-${String(month).padStart(2, '0')}-01`;
  const last = new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);

  const { data, error } = await getSupabase()
    .from('expenses')
    .select('*')
    .gte('expense_date', first)
    .lte('expense_date', last)
    .order('expense_date', { ascending: false })
    .order('created_at', { ascending: false });

  if (error) throw error;
  return data ?? [];
}

export async function createExpense(input: Omit<ExpenseInsert, 'admin_id'>): Promise<Expense> {
  const user = (await getSupabase().auth.getUser()).data.user;
  if (!user) throw new Error('Sua sessão expirou. Entre novamente.');

  const { data, error } = await getSupabase()
    .from('expenses')
    .insert({ ...input, admin_id: user.id })
    .select('*')
    .single();

  if (error) throw error;
  return data;
}

export async function updateExpense(id: string, patch: ExpenseUpdate): Promise<Expense> {
  const { data, error } = await getSupabase()
    .from('expenses')
    .update(patch)
    .eq('id', id)
    .select('*')
    .single();

  if (error) throw error;
  return data;
}

export async function deleteExpense(id: string): Promise<void> {
  const { error } = await getSupabase().from('expenses').delete().eq('id', id);

  if (error) throw error;
}

export async function sumExpensesByCategory(
  monthReference: string,
): Promise<Record<string, number>> {
  const list = await listExpenses(monthReference);
  const result: Record<string, number> = {};

  for (const expense of list) {
    result[expense.category] = (result[expense.category] ?? 0) + Number(expense.amount);
  }

  return result;
}
