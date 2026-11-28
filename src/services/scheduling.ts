import {
  LOYALTY_MAX_REDEEM_POINTS,
  SALON_UTC_OFFSET_MINUTES,
  SLOT_INTERVAL_MINUTES,
} from '@/constants/business';
import { getSupabase } from '@/lib/supabase';
import type {
  Appointment,
  AppointmentStatus,
  SalonSettings,
  Service,
  WorkingDays,
} from '@/types/database';
import {
  buildAvailableDates,
  buildAvailableSlots,
  dayStartMs,
  evaluateCancellation,
  resolveWorkingDay,
  summarizeServices,
  type AvailableSlot,
  type CancellationDecision,
  type DateOverrideHours,
  type TimeRange,
} from '@/utils/scheduling';
import { salonToday } from '@/utils/date';
import { eligibleLoyaltySubtotal } from '@/utils/loyalty';
import { isServiceAvailable } from '@/utils/service';

import { signServiceImages } from './service-images';

const MS_PER_MINUTE = 60_000;
const MS_PER_DAY = 86_400_000;

/* ----------------------------- configuração ------------------------------- */

/** Linha única de configuração do salão. */
export async function getSalonSettings(): Promise<SalonSettings> {
  const { data, error } = await getSupabase()
    .from('salon_settings')
    .select('*')
    .limit(1)
    .maybeSingle();

  if (error) throw error;

  if (!data) {
    throw new Error(
      'O salão ainda não foi configurado. Peça para a administradora abrir as configurações.',
    );
  }

  return data;
}

/**
 * Exceções por data específica. A tabela é pequena e é lida em uma única
 * consulta, sem chamadas por dia (a janela é de no máximo 60 dias).
 */
export async function getDateOverrides(): Promise<DateOverrideHours[]> {
  const { data, error } = await getSupabase()
    .from('date_overrides')
    .select('date, mode, open_time, close_time, break_start, break_end');

  if (error) throw error;
  return (data ?? []) as DateOverrideHours[];
}

/** Serviços ativos (opcionalmente restritos a uma lista de ids). */
export async function getActiveServices(
  serviceIds?: readonly string[],
): Promise<Service[]> {
  let query = getSupabase()
    .from('services')
    .select('*')
    .eq('is_active', true)
    .order('category')
    .order('name');

  if (serviceIds && serviceIds.length > 0) {
    query = query.in('id', [...serviceIds]);
  }

  const { data, error } = await query;

  if (error) throw error;

  // A vigência é avaliada na leitura para valer na hora, sem depender do cron.
  const today = salonToday();
  const active = (data as Service[]).filter((service) =>
    isServiceAvailable(service, today),
  );
  return signServiceImages(active);
}

/* --------------------------------- agenda --------------------------------- */

/**
 * Intervalos ocupados entre dois instantes (agendamentos ativos + bloqueios).
 * A RPC é `security definer` e devolve apenas horários, sem dados de clientes.
 */
export async function getBusyRanges(
  fromMs: number,
  toMs: number,
): Promise<TimeRange[]> {
  const { data, error } = await getSupabase().rpc('get_busy_intervals', {
    p_from: new Date(fromMs).toISOString(),
    p_to: new Date(toMs).toISOString(),
  });

  if (error) throw error;

  return (data ?? []).map((row) => ({
    startMs: Date.parse(row.starts_at),
    endMs: Date.parse(row.ends_at),
  }));
}

export interface AvailabilityInput {
  /** Data do salão (`YYYY-MM-DD`). */
  date: string;
  services: readonly Service[];
  /** Permite congelar o "agora" nos testes. */
  nowMs?: number;
}

/**
 * Horários livres do dia para o conjunto de serviços.
 * Aplica horário de funcionamento, pausa, higienização, bloqueios e o que já
 * está agendado — sem overbooking.
 */
export async function getAvailableSlots(
  input: AvailabilityInput,
): Promise<AvailableSlot[]> {
  if (input.services.length === 0) return [];

  const nowMs = input.nowMs ?? Date.now();
  const [settings, overrides] = await Promise.all([
    getSalonSettings(),
    getDateOverrides(),
  ]);
  const workingDays = (settings.working_days ?? {}) as unknown as WorkingDays;
  const workingDay = resolveWorkingDay(input.date, workingDays, overrides);

  if (!workingDay?.enabled) return [];

  const dayStart = dayStartMs(input.date, SALON_UTC_OFFSET_MINUTES);
  const busy = await getBusyRanges(dayStart, dayStart + MS_PER_DAY);
  const summary = summarizeServices(input.services);

  return buildAvailableSlots({
    date: input.date,
    workingDay,
    durationMinutes: summary.durationMinutes,
    cleaningMinutes: settings.cleaning_interval_minutes,
    busy,
    nowMs,
    intervalMinutes: SLOT_INTERVAL_MINUTES,
    offsetMinutes: SALON_UTC_OFFSET_MINUTES,
  });
}

export interface MonthAvailabilityInput {
  /** Primeira data do período (`YYYY-MM-DD`), inclusive. */
  fromDate: string;
  /** Última data do período (`YYYY-MM-DD`), inclusive. */
  toDate: string;
  services: readonly Service[];
  /** Permite congelar o "agora" nos testes. */
  nowMs?: number;
}

/**
 * Datas com horário livre em um período inteiro.
 *
 * Busca configuração e intervalos ocupados uma única vez; o cálculo por dia é
 * feito localmente pelo motor puro, sem uma chamada por data.
 */
export async function getMonthAvailability(
  input: MonthAvailabilityInput,
): Promise<string[]> {
  if (input.services.length === 0) return [];

  const fromMs = dayStartMs(input.fromDate, SALON_UTC_OFFSET_MINUTES);
  const toMs = dayStartMs(input.toDate, SALON_UTC_OFFSET_MINUTES) + MS_PER_DAY;
  const nowMs = input.nowMs ?? Date.now();

  const [settings, busy, overrides] = await Promise.all([
    getSalonSettings(),
    getBusyRanges(fromMs, toMs),
    getDateOverrides(),
  ]);

  const workingDays = (settings.working_days ?? {}) as unknown as WorkingDays;
  const summary = summarizeServices(input.services);

  return buildAvailableDates({
    fromDate: input.fromDate,
    toDate: input.toDate,
    workingDays,
    dateOverrides: overrides,
    durationMinutes: summary.durationMinutes,
    cleaningMinutes: settings.cleaning_interval_minutes,
    busy,
    nowMs,
    intervalMinutes: SLOT_INTERVAL_MINUTES,
    offsetMinutes: SALON_UTC_OFFSET_MINUTES,
  });
}

/* ----------------------------- agendamento -------------------------------- */

export interface CreateAppointmentInput {
  serviceIds: string[];
  /** Início escolhido na grade (epoch UTC). */
  startMs: number;
  /** Obrigatório apenas para agendamento manual da administradora. */
  clientId?: string;
  notes?: string | null;
  /** Pontos de fidelidade usados como desconto (1 ponto = R$ 1,00). */
  loyaltyPoints?: number;
}

/**
 * Cria o agendamento.
 *
 * Preços, multa e `end_time` são sempre calculados aqui e reenviados; para a
 * cliente o banco recalcula tudo a partir dos serviços (`prepare_client_appointment`),
 * e para a admin esses valores são os que valem (agendamento manual).
 * O bloqueio de overbooking é garantido pela constraint no banco.
 */
export async function createAppointment(
  input: CreateAppointmentInput,
): Promise<Appointment> {
  if (input.serviceIds.length === 0) {
    throw new Error('Escolha pelo menos um serviço.');
  }

  const supabase = getSupabase();
  const services = await getActiveServices(input.serviceIds);

  if (services.length !== input.serviceIds.length) {
    throw new Error('Um dos serviços escolhidos não está mais disponível.');
  }

  const clientId =
    input.clientId ?? (await supabase.auth.getUser()).data.user?.id;

  if (!clientId) {
    throw new Error('Sua sessão expirou. Entre novamente.');
  }

  const { data: clientRow } = await supabase
    .from('users')
    .select('pending_fine_amount')
    .eq('id', clientId)
    .maybeSingle();

  const summary = summarizeServices(
    services,
    clientRow?.pending_fine_amount ?? 0,
  );

  const startMs = input.startMs;

  // 1 ponto = R$ 1,00. Pacotes promocionais ficam fora do desconto.
  // O banco valida saldo, limite, aceite das regras e o teto elegível.
  const requestedPoints = Math.max(
    0,
    Math.min(input.loyaltyPoints ?? 0, LOYALTY_MAX_REDEEM_POINTS),
  );
  const eligibleSubtotal = eligibleLoyaltySubtotal(services);
  const discount = Math.min(requestedPoints, eligibleSubtotal);
  const total = Math.max(0, Number(summary.total) - discount);

  const { data, error } = await supabase
    .from('appointments')
    .insert({
      client_id: clientId,
      service_ids: input.serviceIds,
      services_subtotal: summary.subtotal,
      fine_included: summary.fine,
      discount_amount: discount,
      total_price: total,
      start_time: new Date(startMs).toISOString(),
      end_time: new Date(
        startMs + summary.durationMinutes * MS_PER_MINUTE,
      ).toISOString(),
      status: 'scheduled',
      notes: input.notes ?? null,
    })
    .select('*')
    .single();

  if (error) throw error;
  return data;
}

export interface CancelAppointmentOptions {
  /** Congela o "agora" nos testes. */
  nowMs?: number;
  /** A administradora pode cancelar mesmo fora do prazo. */
  asAdmin?: boolean;
}

/**
 * Cancela o agendamento aplicando o prazo de cancelamento gratuito.
 *
 * Dentro do prazo: cancela e retorna `isFree = true`.
 * Fora do prazo: a cliente recebe erro amigável (fale com o salão); a admin
 * pode forçar com `asAdmin: true`.
 */
export async function cancelAppointment(
  appointmentId: string,
  options: CancelAppointmentOptions = {},
): Promise<CancellationDecision> {
  const supabase = getSupabase();

  const { data: appointment, error } = await supabase
    .from('appointments')
    .select('*')
    .eq('id', appointmentId)
    .maybeSingle();

  if (error) throw error;
  if (!appointment) throw new Error('Agendamento não encontrado.');

  if (appointment.status !== 'scheduled' && appointment.status !== 'confirmed') {
    throw new Error('Este agendamento não pode mais ser cancelado.');
  }

  const settings = await getSalonSettings();
  const decision = evaluateCancellation({
    startMs: Date.parse(appointment.start_time),
    nowMs: options.nowMs ?? Date.now(),
    freeHours: settings.cancellation_free_hours,
  });

  if (!decision.allowed && !options.asAdmin) {
    throw new Error(
      `O prazo para cancelar sem custo era de ${settings.cancellation_free_hours}h de antecedência e já passou. Entre em contato com o salão.`,
    );
  }

  const { error: updateError } = await supabase
    .from('appointments')
    .update({ status: 'canceled' })
    .eq('id', appointmentId);

  if (updateError) throw updateError;

  return decision;
}

async function setStatus(
  appointmentId: string,
  status: Extract<AppointmentStatus, 'completed' | 'no_show'>,
): Promise<Appointment> {
  const { data, error } = await getSupabase()
    .from('appointments')
    .update({ status })
    .eq('id', appointmentId)
    .select('*')
    .single();

  if (error) throw error;
  return data;
}

/** Conclui o atendimento: credita fidelidade e abate a multa incluída. */
export async function completeAppointment(
  appointmentId: string,
): Promise<Appointment> {
  return setStatus(appointmentId, 'completed');
}

/** Marca falta: aplica a multa conforme a configuração do salão. */
export async function markNoShow(appointmentId: string): Promise<Appointment> {
  return setStatus(appointmentId, 'no_show');
}

/** Isenção manual da multa (somente administradora). */
export async function waiveClientFine(clientId: string): Promise<void> {
  const { error } = await getSupabase().rpc('waive_client_fine', {
    p_client_id: clientId,
  });

  if (error) throw error;
}

/** Próximos agendamentos da cliente (status em aberto). */
export async function getUpcomingAppointments(
  clientId: string,
  nowMs = Date.now(),
): Promise<Appointment[]> {
  const { data, error } = await getSupabase()
    .from('appointments')
    .select('*')
    .eq('client_id', clientId)
    .in('status', ['scheduled', 'confirmed'])
    .gte('start_time', new Date(nowMs).toISOString())
    .order('start_time');

  if (error) throw error;
  return data ?? [];
}
