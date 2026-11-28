import { SALON_UTC_OFFSET_MINUTES } from '@/constants/business';
import { getSupabase } from '@/lib/supabase';
import type {
  Appointment,
  BlockedSlot,
  BlockedSlotInsert,
  DateOverride,
  DateOverrideMode,
  LoyaltyCard,
  LoyaltyRedemption,
  Service,
  User,
  Anamnesis,
  AnamnesisUpdate,
} from '@/types/database';
import { dayStartMs } from '@/utils/scheduling';

const MS_PER_DAY = 86_400_000;

export interface AgendaAppointment {
  appointment: Appointment;
  client: Pick<User, 'id' | 'name' | 'email' | 'whatsapp' | 'pending_fine_amount'> | null;
  services: Pick<Service, 'id' | 'name' | 'duration_minutes' | 'price'>[];
}

export interface DayAgenda {
  date: string;
  appointments: AgendaAppointment[];
  blocks: BlockedSlot[];
}

export async function getDayAgenda(date: string): Promise<DayAgenda> {
  const startMs = dayStartMs(date, SALON_UTC_OFFSET_MINUTES);
  const endMs = startMs + MS_PER_DAY;

  const startIso = new Date(startMs).toISOString();
  const endIso = new Date(endMs).toISOString();

  const [{ data: appointmentRows, error: appointmentError }, { data: blockRows, error: blockError }] =
    await Promise.all([
      getSupabase()
        .from('appointments')
        .select('*')
        .lt('start_time', endIso)
        .gt('end_time', startIso)
        .order('start_time'),
      getSupabase()
        .from('blocked_slots')
        .select('*')
        .lt('start_time', endIso)
        .gt('end_time', startIso)
        .order('start_time'),
    ]);

  if (appointmentError) throw appointmentError;
  if (blockError) throw blockError;

  const appointments = appointmentRows ?? [];
  const blocks = blockRows ?? [];

  const clientIds = Array.from(new Set(appointments.map((item) => item.client_id)));
  const serviceIds = Array.from(new Set(appointments.flatMap((item) => item.service_ids)));

  const [{ data: clients, error: clientsError }, { data: services, error: servicesError }] =
    await Promise.all([
      clientIds.length > 0
        ? getSupabase().from('users').select('*').in('id', clientIds)
        : Promise.resolve({ data: [] as User[], error: null }),
      serviceIds.length > 0
        ? getSupabase().from('services').select('*').in('id', serviceIds)
        : Promise.resolve({ data: [] as Service[], error: null }),
    ]);

  if (clientsError) throw clientsError;
  if (servicesError) throw servicesError;

  const clientMap = new Map((clients ?? []).map((client) => [client.id, client]));
  const serviceMap = new Map((services ?? []).map((service) => [service.id, service]));

  return {
    date,
    appointments: appointments.map((appointment) => ({
      appointment,
      client: clientMap.get(appointment.client_id) ?? null,
      services: appointment.service_ids
        .map((id) => serviceMap.get(id))
        .filter((service): service is Service => Boolean(service))
        .map((service) => ({
          id: service.id,
          name: service.name,
          duration_minutes: service.duration_minutes,
          price: service.price,
        })),
    })),
    blocks,
  };
}

export async function listClients(search = ''): Promise<User[]> {
  const { data, error } = await getSupabase()
    .from('users')
    .select('*')
    .eq('role', 'client')
    .order('name');

  if (error) throw error;

  const needle = search
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

  if (!needle) return data ?? [];

  return (data ?? []).filter((client) => {
    const name = client.name
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
    const cpf = (client.cpf ?? '').replace(/\D/g, '');
    const digits = needle.replace(/\D/g, '');

    return name.includes(needle) || (digits.length > 0 && cpf.includes(digits));
  });
}

export async function getClientDetail(clientId: string): Promise<{
  user: User;
  anamnesis: Anamnesis | null;
  loyalty: LoyaltyCard | null;
  appointments: Appointment[];
  services: Pick<Service, 'id' | 'name' | 'duration_minutes' | 'price'>[];
}> {
  const [{ data: user, error: userError }, { data: anamnesis, error: anamnesisError }, { data: loyalty, error: loyaltyError }, { data: appointments, error: appointmentsError }] =
    await Promise.all([
      getSupabase().from('users').select('*').eq('id', clientId).maybeSingle(),
      getSupabase().from('anamnesis').select('*').eq('client_id', clientId).maybeSingle(),
      getSupabase().from('loyalty_cards').select('*').eq('client_id', clientId).maybeSingle(),
      getSupabase()
        .from('appointments')
        .select('*')
        .eq('client_id', clientId)
        .order('start_time', { ascending: false })
        .limit(20),
    ]);

  if (userError) throw userError;
  if (!user) throw new Error('Cliente não encontrada.');
  if (anamnesisError) throw anamnesisError;
  if (loyaltyError) throw loyaltyError;
  if (appointmentsError) throw appointmentsError;

  const serviceIds = Array.from(new Set((appointments ?? []).flatMap((item) => item.service_ids)));
  const { data: services, error: servicesError } =
    serviceIds.length > 0
      ? await getSupabase().from('services').select('*').in('id', serviceIds)
      : { data: [] as Service[], error: null };

  if (servicesError) throw servicesError;

  const serviceMap = new Map((services ?? []).map((service) => [service.id, service]));

  return {
    user,
    anamnesis,
    loyalty,
    appointments: appointments ?? [],
    services: (services ?? []).map((service) => ({
      id: service.id,
      name: service.name,
      duration_minutes: service.duration_minutes,
      price: service.price,
    })),
  };
}

export async function saveAnamnesis(
  clientId: string,
  patch: Omit<AnamnesisUpdate, 'client_id'>,
): Promise<Anamnesis> {
  const { data, error } = await getSupabase()
    .from('anamnesis')
    .upsert(
      {
        client_id: clientId,
        ...patch,
      },
      { onConflict: 'client_id' },
    )
    .select('*')
    .single();

  if (error) throw error;
  return data;
}

export async function createBlockedSlot(input: BlockedSlotInsert): Promise<BlockedSlot> {
  const { data, error } = await getSupabase()
    .from('blocked_slots')
    .insert(input)
    .select('*')
    .single();

  if (error) throw error;
  return data;
}

export async function deleteBlockedSlot(id: string): Promise<void> {
  const { error } = await getSupabase().from('blocked_slots').delete().eq('id', id);

  if (error) throw error;
}

/* --------------------------- datas especiais ------------------------------- */

/** Exceções por data específica, em ordem cronológica. */
export async function listDateOverrides(): Promise<DateOverride[]> {
  const { data, error } = await getSupabase()
    .from('date_overrides')
    .select('*')
    .order('date');

  if (error) throw error;
  return data ?? [];
}

export interface DateOverridePayload {
  date: string;
  mode: DateOverrideMode;
  open: string;
  close: string;
  breakStart: string | null;
  breakEnd: string | null;
  reason: string | null;
}

/** Cria ou atualiza a exceção da data (a RPC valida permissão e audita). */
export async function saveDateOverride(
  payload: DateOverridePayload,
): Promise<DateOverride> {
  const { data, error } = await getSupabase().rpc('save_date_override', {
    p_date: payload.date,
    p_mode: payload.mode,
    p_open: payload.open,
    p_close: payload.close,
    p_break_start: payload.breakStart,
    p_break_end: payload.breakEnd,
    p_reason: payload.reason,
  });

  if (error) throw error;
  return data as DateOverride;
}

/** Remove a exceção da data (a RPC valida permissão e audita). */
export async function deleteDateOverride(date: string): Promise<void> {
  const { error } = await getSupabase().rpc('delete_date_override', {
    p_date: date,
  });

  if (error) throw error;
}

export async function updateClientProfile(
  clientId: string,
  patch: { name: string; whatsapp: string; cpf: string; birth_date: string },
): Promise<User> {
  const { data, error } = await getSupabase()
    .from('users')
    .update({
      name: patch.name,
      whatsapp: patch.whatsapp,
      cpf: patch.cpf,
      birth_date: patch.birth_date,
    })
    .eq('id', clientId)
    .select('*')
    .single();

  if (error) throw error;
  return data;
}

/** Exclui o login e todos os dados do cliente (RPC valida permissão e auditoria). */
export async function deleteClient(clientId: string): Promise<void> {
  const { error } = await getSupabase().rpc('delete_client', {
    p_client_id: clientId,
  });

  if (error) throw error;
}
export async function confirmAppointment(id: string): Promise<Appointment> {
  const { data, error } = await getSupabase()
    .from('appointments')
    .update({ status: 'confirmed' })
    .eq('id', id)
    .select('*')
    .single();

  if (error) throw error;
  return data;
}

export async function adminCancelAppointment(id: string): Promise<void> {
  const { error } = await getSupabase()
    .from('appointments')
    .update({ status: 'canceled' })
    .eq('id', id);

  if (error) throw error;
}

export async function listRedemptions(
  status?: 'pending' | 'approved' | 'rejected',
  clientId?: string,
): Promise<LoyaltyRedemption[]> {
  let query = getSupabase()
    .from('loyalty_redemptions')
    .select('*')
    .order('created_at', { ascending: false });

  if (status) {
    query = query.eq('status', status);
  }
  if (clientId) {
    query = query.eq('client_id', clientId);
  }

  const { data, error } = await query;

  if (error) throw error;
  return data ?? [];
}

export async function approveRedemption(id: string, adminId: string, adminNotes?: string): Promise<LoyaltyRedemption> {
  const { data: redemption, error: fetchError } = await getSupabase()
    .from('loyalty_redemptions')
    .select('*')
    .eq('id', id)
    .maybeSingle();

  if (fetchError) throw fetchError;
  if (!redemption) throw new Error('Resgate não encontrado.');
  if (redemption.status !== 'pending') throw new Error('Este resgate já foi resolvido.');

  // Desconta os pontos do cartão da cliente.
  const { data: card, error: cardError } = await getSupabase()
    .from('loyalty_cards')
    .select('*')
    .eq('client_id', redemption.client_id)
    .maybeSingle();

  if (cardError) throw cardError;
  if (!card || card.points < redemption.points_spent) {
    throw new Error('A cliente não tem pontos suficientes.');
  }

  await getSupabase()
    .from('loyalty_cards')
    .update({ points: card.points - redemption.points_spent })
    .eq('client_id', redemption.client_id);

  const { data, error } = await getSupabase()
    .from('loyalty_redemptions')
    .update({
      status: 'approved',
      admin_notes: adminNotes ?? null,
      resolved_at: new Date().toISOString(),
      resolved_by: adminId,
    })
    .eq('id', id)
    .select('*')
    .single();

  if (error) throw error;
  return data;
}

export async function rejectRedemption(id: string, adminId: string, adminNotes?: string): Promise<LoyaltyRedemption> {
  const { data, error } = await getSupabase()
    .from('loyalty_redemptions')
    .update({
      status: 'rejected',
      admin_notes: adminNotes ?? null,
      resolved_at: new Date().toISOString(),
      resolved_by: adminId,
    })
    .eq('id', id)
    .select('*')
    .single();

  if (error) throw error;
  return data;
}

export async function adminRescheduleAppointment(
  id: string,
  startMs: number,
  durationMinutes: number,
): Promise<Appointment> {
  const { data, error } = await getSupabase()
    .from('appointments')
    .update({
      start_time: new Date(startMs).toISOString(),
      end_time: new Date(startMs + durationMinutes * 60_000).toISOString(),
      status: 'confirmed',
    })
    .eq('id', id)
    .select('*')
    .single();

  if (error) throw error;
  return data;
}
