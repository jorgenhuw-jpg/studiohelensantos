import { SALON_UTC_OFFSET_MINUTES } from '@/constants/business';
import { getSupabase } from '@/lib/supabase';
import type {
  Anamnesis,
  AnamnesisInsert,
  Appointment,
  LoyaltyCard,
  LoyaltyRedemption,
  Service,
  User,
} from '@/types/database';
import { dayStartMs } from '@/utils/scheduling';
import {
  cancelAppointment,
  getActiveServices,
  getAvailableSlots,
  getMonthAvailability,
  getSalonSettings,
  getUpcomingAppointments,
} from '@/services/scheduling';
import { getDayAgenda } from '@/services/admin';

const MS_PER_DAY = 86_400_000;

export async function getMyAppointments(): Promise<Appointment[]> {
  const user = (await getSupabase().auth.getUser()).data.user;

  if (!user) throw new Error('Sua sessão expirou. Entre novamente.');

  return getUpcomingAppointments(user.id);
}

export async function getMyPastAppointments(limit = 10): Promise<Appointment[]> {
  const user = (await getSupabase().auth.getUser()).data.user;

  if (!user) throw new Error('Sua sessão expirou. Entre novamente.');

  const { data, error } = await getSupabase()
    .from('appointments')
    .select('*')
    .eq('client_id', user.id)
    .lt('start_time', new Date().toISOString())
    .order('start_time', { ascending: false })
    .limit(limit);

  if (error) throw error;
  return data ?? [];
}

export async function confirmMyPresence(appointmentId: string): Promise<void> {
  const { error } = await getSupabase()
    .from('appointments')
    .update({ status: 'confirmed' })
    .eq('id', appointmentId);

  if (error) throw error;
}

export async function cancelMyAppointment(appointmentId: string): Promise<void> {
  await cancelAppointment(appointmentId);
}

export async function rescheduleMyAppointment(
  appointmentId: string,
  startMs: number,
  services: Service[],
): Promise<void> {
  const duration = services.reduce((sum, service) => sum + service.duration_minutes, 0);

  const { error } = await getSupabase()
    .from('appointments')
    .update({
      start_time: new Date(startMs).toISOString(),
      status: 'scheduled',
    })
    .eq('id', appointmentId);

  if (error) throw error;

  // Garante o término recalculado pelo guard (defensivo).
  await getSupabase()
    .from('appointments')
    .update({
      end_time: new Date(startMs + duration * 60_000).toISOString(),
    })
    .eq('id', appointmentId);
}

export async function getMyAnamnesis(): Promise<Anamnesis | null> {
  const user = (await getSupabase().auth.getUser()).data.user;
  if (!user) return null;

  const { data, error } = await getSupabase()
    .from('anamnesis')
    .select('*')
    .eq('client_id', user.id)
    .maybeSingle();

  if (error) throw error;
  return data;
}

export async function saveMyAnamnesis(patch: Omit<AnamnesisInsert, 'client_id'>): Promise<Anamnesis> {
  const user = (await getSupabase().auth.getUser()).data.user;
  if (!user) throw new Error('Sua sessão expirou. Entre novamente.');

  const { data, error } = await getSupabase()
    .from('anamnesis')
    .upsert({ client_id: user.id, ...patch }, { onConflict: 'client_id' })
    .select('*')
    .single();

  if (error) throw error;
  return data;
}

export async function getMyLoyalty(): Promise<LoyaltyCard | null> {
  const user = (await getSupabase().auth.getUser()).data.user;
  if (!user) return null;

  const { data, error } = await getSupabase()
    .from('loyalty_cards')
    .select('*')
    .eq('client_id', user.id)
    .maybeSingle();

  if (error) throw error;
  return data;
}

export async function getClientServices(): Promise<Service[]> {
  return getActiveServices();
}

export async function getBookingAvailability(date: string, services: Service[]) {
  return getAvailableSlots({ date, services });
}

export async function getMonthBookingAvailability(input: {
  fromDate: string;
  toDate: string;
  services: Service[];
}) {
  return getMonthAvailability(input);
}

export async function createMyAppointment(input: {
  serviceIds: string[];
  startMs: number;
  notes?: string | null;
  loyaltyPoints?: number;
}): Promise<Appointment> {
  const { createAppointment } = await import('@/services/scheduling');
  return createAppointment(input);
}

/** Registra, de forma persistente, que a cliente leu e concordou com as regras. */
export async function acceptLoyaltyTerms(version: string): Promise<void> {
  const { error } = await getSupabase().rpc('accept_loyalty_terms', { p_version: version });
  if (error) throw error;
}

export async function requestRedemption(rewardDescription: string, pointsSpent: number): Promise<LoyaltyRedemption> {
  const user = (await getSupabase().auth.getUser()).data.user;
  if (!user) throw new Error('Sua sessão expirou. Entre novamente.');

  const { data, error } = await getSupabase()
    .from('loyalty_redemptions')
    .insert({
      client_id: user.id,
      points_spent: pointsSpent,
      reward_description: rewardDescription,
    })
    .select('*')
    .single();

  if (error) throw error;
  return data;
}

export async function getMyRedemptions(): Promise<LoyaltyRedemption[]> {
  const user = (await getSupabase().auth.getUser()).data.user;
  if (!user) return [];

  const { data, error } = await getSupabase()
    .from('loyalty_redemptions')
    .select('*')
    .eq('client_id', user.id)
    .order('created_at', { ascending: false });

  if (error) throw error;
  return data ?? [];
}
