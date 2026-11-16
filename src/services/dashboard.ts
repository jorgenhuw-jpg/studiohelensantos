import { SALON_UTC_OFFSET_MINUTES } from '@/constants/business';
import { getSupabase } from '@/lib/supabase';
import type { Appointment, Expense } from '@/types/database';
import { dayStartMs } from '@/utils/scheduling';

export type DashboardPeriod = 'today' | 'week' | 'month';

export interface DashboardSummary {
  period: DashboardPeriod;
  from: string;
  to: string;
  revenue: number;
  expenses: number;
  profit: number;
  appointmentsCount: number;
  expensesByCategory: { category: string; amount: number }[];
}

function periodRange(period: DashboardPeriod, nowMs = Date.now()): { from: Date; to: Date; fromIso: string; toIso: string } {
  const today = new Date(nowMs + SALON_UTC_OFFSET_MINUTES * 60_000).toISOString().slice(0, 10);
  const [year, month, day] = today.split('-').map(Number);

  let fromIso = today;
  let toIso = today;

  if (period === 'today') {
    // já definido
  } else if (period === 'week') {
    const date = new Date(Date.UTC(year, month - 1, day));
    const weekday = date.getUTCDay();
    const offsetToMonday = weekday === 0 ? -6 : 1 - weekday;
    const monday = new Date(date.getTime() + offsetToMonday * 86_400_000);
    const sunday = new Date(monday.getTime() + 6 * 86_400_000);
    fromIso = monday.toISOString().slice(0, 10);
    toIso = sunday.toISOString().slice(0, 10);
  } else {
    const first = new Date(Date.UTC(year, month - 1, 1));
    const last = new Date(Date.UTC(year, month, 0));
    fromIso = first.toISOString().slice(0, 10);
    toIso = last.toISOString().slice(0, 10);
  }

  const from = new Date(dayStartMs(fromIso, SALON_UTC_OFFSET_MINUTES));
  const to = new Date(dayStartMs(toIso, SALON_UTC_OFFSET_MINUTES) + 86_400_000);

  return { from, to, fromIso, toIso };
}

export async function getDashboardSummary(
  period: DashboardPeriod,
  nowMs = Date.now(),
): Promise<DashboardSummary> {
  const { from, to, fromIso, toIso } = periodRange(period, nowMs);

  const [{ data: appointments, error: appointmentsError }, { data: expenses, error: expensesError }] =
    await Promise.all([
      getSupabase()
        .from('appointments')
        .select('*')
        .eq('status', 'completed')
        .gte('start_time', from.toISOString())
        .lt('start_time', to.toISOString()),
      getSupabase()
        .from('expenses')
        .select('*')
        .gte('expense_date', fromIso)
        .lte('expense_date', toIso),
    ]);

  if (appointmentsError) throw appointmentsError;
  if (expensesError) throw expensesError;

  const appointmentList = (appointments ?? []) as Appointment[];
  const expenseList = (expenses ?? []) as Expense[];

  const revenue = appointmentList.reduce((sum, item) => sum + Number(item.total_price), 0);
  const expensesTotal = expenseList.reduce((sum, item) => sum + Number(item.amount), 0);

  const byCategory = new Map<string, number>();
  for (const expense of expenseList) {
    byCategory.set(expense.category, (byCategory.get(expense.category) ?? 0) + Number(expense.amount));
  }

  const expensesByCategory = Array.from(byCategory.entries())
    .map(([category, amount]) => ({ category, amount }))
    .sort((a, b) => b.amount - a.amount);

  return {
    period,
    from: fromIso,
    to: toIso,
    revenue,
    expenses: expensesTotal,
    profit: revenue - expensesTotal,
    appointmentsCount: appointmentList.length,
    expensesByCategory,
  };
}
