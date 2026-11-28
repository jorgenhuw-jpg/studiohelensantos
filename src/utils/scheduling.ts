/**
 * Motor de horários (Etapa 3) — funções puras.
 *
 * Este módulo não importa Supabase, React Native nem constantes do app para
 * poder ser executado diretamente nos testes (`npm test`). Quem chama passa o
 * fuso, a granularidade e os intervalos já resolvidos.
 *
 * Convenções:
 * - Datas de calendário são strings `YYYY-MM-DD` no fuso do salão.
 * - Instantes são `number` em milissegundos (epoch UTC).
 * - O "offset" é o deslocamento do salão em relação a UTC, em minutos
 *   (Brasil: -180).
 */

import type { Service, WeekDay, WorkingDay, WorkingDays } from '@/types/database';

export interface TimeRange {
  startMs: number;
  endMs: number;
}

export interface AvailableSlot {
  startMs: number;
  endMs: number;
  /** Rótulo "HH:MM" no fuso do salão. */
  label: string;
}

/** `WorkingDay` aceita valores nulos nas pausas; aqui só o que o motor usa. */
export type WorkingHours = Pick<
  WorkingDay,
  'enabled' | 'open' | 'close' | 'break_start' | 'break_end'
>;

const WEEKDAYS: readonly WeekDay[] = [
  'sunday',
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
] as const;

const MS_PER_MINUTE = 60_000;
const MS_PER_HOUR = 3_600_000;
const MS_PER_DAY = 86_400_000;
const MINUTES_PER_DAY = 1_440;

/* ------------------------------- horários -------------------------------- */

/** Converte "HH:MM" em minutos desde a meia-noite. Retorna null se inválido. */
export function parseHm(value: string | null | undefined): number | null {
  if (!value) return null;

  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!match) return null;

  const hours = Number(match[1]);
  const minutes = Number(match[2]);

  if (!Number.isInteger(hours) || !Number.isInteger(minutes)) return null;
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null;

  return hours * 60 + minutes;
}

/** Converte minutos desde a meia-noite em "HH:MM". */
export function formatHm(totalMinutes: number): string {
  const normalized =
    ((Math.round(totalMinutes) % MINUTES_PER_DAY) + MINUTES_PER_DAY) %
    MINUTES_PER_DAY;

  const hours = Math.floor(normalized / 60);
  const minutes = normalized % 60;

  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

/** Dia da semana de uma data de calendário (`YYYY-MM-DD`). */
export function weekdayOfDate(date: string): WeekDay {
  const noonMs = Date.parse(`${date}T12:00:00Z`);

  if (Number.isNaN(noonMs)) {
    throw new Error(`Data inválida: "${date}". Use o formato AAAA-MM-DD.`);
  }

  return WEEKDAYS[new Date(noonMs).getUTCDay()];
}

/** Exceção de data específica, no formato em que vem do banco. */
export interface DateOverrideHours {
  date: string;
  mode: 'open' | 'closed';
  open_time: string;
  close_time: string;
  break_start: string | null;
  break_end: string | null;
}

/**
 * Horário efetivo do dia: a exceção da data prevalece sobre a grade semanal.
 *
 * Isso vale tanto para liberar um dia normalmente fechado quanto para fechar
 * ou encurtar um dia normalmente aberto. Sem exceção, mantém a regra antiga.
 */
export function resolveWorkingDay(
  date: string,
  workingDays: WorkingDays,
  overrides: readonly DateOverrideHours[] = [],
): WorkingDay | undefined {
  const exception = overrides.find((item) => item.date === date);

  if (!exception) return workingDays[weekdayOfDate(date)];

  return {
    enabled: exception.mode === 'open',
    open: exception.open_time,
    close: exception.close_time,
    break_start: exception.break_start,
    break_end: exception.break_end,
  };
}

/** Instante (epoch UTC) em que o dia do salão começa. */
export function dayStartMs(date: string, offsetMinutes: number): number {
  const utcMidnightMs = Date.parse(`${date}T00:00:00Z`);

  if (Number.isNaN(utcMidnightMs)) {
    throw new Error(`Data inválida: "${date}". Use o formato AAAA-MM-DD.`);
  }

  return utcMidnightMs - offsetMinutes * MS_PER_MINUTE;
}

/** Data de calendário (`YYYY-MM-DD`) de um instante, no fuso do salão. */
export function dateOfMs(ms: number, offsetMinutes: number): string {
  return new Date(ms + offsetMinutes * MS_PER_MINUTE)
    .toISOString()
    .slice(0, 10);
}

/** Dois intervalos se sobrepõem? Bordas que apenas se tocam não contam. */
export function overlaps(
  aStartMs: number,
  aEndMs: number,
  bStartMs: number,
  bEndMs: number,
): boolean {
  return aStartMs < bEndMs && bStartMs < aEndMs;
}

/* ------------------------------ grade livre ------------------------------- */

export interface BuildSlotsInput {
  /** Data do salão (`YYYY-MM-DD`). */
  date: string;
  workingDay: WorkingHours | null | undefined;
  /** Soma das durações dos serviços escolhidos. */
  durationMinutes: number;
  /** Intervalo de higienização configurado pelo salão. */
  cleaningMinutes: number;
  /** Agendamentos ativos + bloqueios do dia. */
  busy: readonly TimeRange[];
  /** "Agora" em epoch UTC. */
  nowMs: number;
  /** Granularidade da grade (10 min). */
  intervalMinutes: number;
  /** Deslocamento do salão em relação a UTC (-180). */
  offsetMinutes: number;
  /** Antecedência mínima para agendar a partir de agora. */
  leadTimeMinutes?: number;
}

/**
 * Horários livres do dia para um conjunto de serviços.
 *
 * Regras:
 * - considera somente dias habilitados e dentro do horário de funcionamento;
 * - o serviço **mais** o intervalo de higienização precisam caber até o
 *   fechamento, então o último horário possível é `close - duração - limpeza`;
 * - descarta conflitos com a pausa, com agendamentos ativos e com bloqueios;
 * - descarta horários já passados (respeitando a antecedência mínima).
 */
export function buildAvailableSlots(input: BuildSlotsInput): AvailableSlot[] {
  const {
    workingDay,
    durationMinutes,
    cleaningMinutes,
    busy,
    nowMs,
    intervalMinutes,
    offsetMinutes,
  } = input;

  if (!workingDay?.enabled) return [];
  if (!Number.isFinite(durationMinutes) || durationMinutes <= 0) return [];

  const open = parseHm(workingDay.open);
  const close = parseHm(workingDay.close);

  if (open === null || close === null || close <= open) return [];

  const occupiedMinutes = durationMinutes + Math.max(0, cleaningMinutes || 0);

  // Sem espaço nem para o serviço puro: dia indisponível.
  if (occupiedMinutes > close - open) return [];

  const breakStart = parseHm(workingDay.break_start);
  const breakEnd = parseHm(workingDay.break_end);
  const hasBreak =
    breakStart !== null && breakEnd !== null && breakEnd > breakStart;

  const dayStart = dayStartMs(input.date, offsetMinutes);
  const earliestMs = nowMs + (input.leadTimeMinutes ?? 0) * MS_PER_MINUTE;
  const step = intervalMinutes > 0 ? intervalMinutes : 10;
  const lastStartMinute = close - occupiedMinutes;

  const slots: AvailableSlot[] = [];

  for (let minute = open; minute <= lastStartMinute; minute += step) {
    const startMs = dayStart + minute * MS_PER_MINUTE;
    const serviceEndMs = startMs + durationMinutes * MS_PER_MINUTE;
    const occupiedEndMs = startMs + occupiedMinutes * MS_PER_MINUTE;

    if (startMs < earliestMs) continue;

    if (
      hasBreak &&
      overlaps(
        startMs,
        occupiedEndMs,
        dayStart + breakStart * MS_PER_MINUTE,
        dayStart + breakEnd * MS_PER_MINUTE,
      )
    ) {
      continue;
    }

    const conflicts = busy.some((range) =>
      overlaps(startMs, occupiedEndMs, range.startMs, range.endMs),
    );
    if (conflicts) continue;

    slots.push({ startMs, endMs: serviceEndMs, label: formatHm(minute) });
  }

  return slots;
}

export interface BuildAvailableDatesInput {
  /** Primeira data do período (`YYYY-MM-DD`), inclusive. */
  fromDate: string;
  /** Última data do período (`YYYY-MM-DD`), inclusive. */
  toDate: string;
  /** Configuração semanal do salão indexada pelo dia da semana. */
  workingDays: WorkingDays;
  /** Soma das durações dos serviços escolhidos. */
  durationMinutes: number;
  /** Intervalo de higienização configurado pelo salão. */
  cleaningMinutes: number;
  /** Agendamentos ativos + bloqueios do período. */
  busy: readonly TimeRange[];
  /** "Agora" em epoch UTC. */
  nowMs: number;
  /** Granularidade da grade (10 min). */
  intervalMinutes: number;
  /** Deslocamento do salão em relação a UTC (-180). */
  offsetMinutes: number;
  /** Antecedência mínima para agendar a partir de agora. */
  leadTimeMinutes?: number;
  /** Exceções por data específica (prevalecem sobre `workingDays`). */
  dateOverrides?: readonly DateOverrideHours[];
}

/**
 * Datas do período que têm pelo menos um horário livre.
 *
 * Usa `buildAvailableSlots` para cada dia, mantendo exatamente as mesmas regras
 * de funcionamento, pausa, higienização, bloqueios, agendamentos e antecedência.
 * Os intervalos ocupados são recebidos de uma única consulta de todo o período.
 * Datas especiais configuradas pela administradora sobrescrevem o dia da semana.
 */
export function buildAvailableDates(input: BuildAvailableDatesInput): string[] {
  const {
    fromDate,
    toDate,
    workingDays,
    durationMinutes,
    cleaningMinutes,
    busy,
    nowMs,
    intervalMinutes,
    offsetMinutes,
    leadTimeMinutes,
    dateOverrides,
  } = input;

  if (fromDate > toDate) return [];

  const dates: string[] = [];
  let cursor = fromDate;

  while (cursor <= toDate) {
    const slots = buildAvailableSlots({
      date: cursor,
      workingDay: resolveWorkingDay(cursor, workingDays, dateOverrides),
      durationMinutes,
      cleaningMinutes,
      busy,
      nowMs,
      intervalMinutes,
      offsetMinutes,
      leadTimeMinutes,
    });

    if (slots.length > 0) dates.push(cursor);

    const nextMs = Date.parse(`${cursor}T00:00:00Z`) + MS_PER_DAY;
    if (Number.isNaN(nextMs)) break;
    cursor = new Date(nextMs).toISOString().slice(0, 10);
  }

  return dates;
}

/* ---------------------------- cancelamento -------------------------------- */

export interface CancellationInput {
  /** Início do agendamento (epoch UTC). */
  startMs: number;
  /** Agora (epoch UTC). */
  nowMs: number;
  /** Antecedência mínima, em horas, para cancelar sem custo. */
  freeHours: number;
}

export interface CancellationDecision {
  /** Ainda está dentro do prazo gratuito? */
  isFree: boolean;
  /** A cliente pode cancelar sozinha pelo app? */
  allowed: boolean;
  /** Horas restantes até o atendimento (pode ser negativo se já passou). */
  hoursUntilStart: number;
  /** Instante limite do cancelamento gratuito. */
  deadlineMs: number;
}

/**
 * Aplica o prazo de cancelamento gratuito.
 *
 * Fora do prazo o app não cancela sozinho: a cliente é orientada a falar com o
 * salão (a administradora ainda pode cancelar manualmente). Assim a multa fica
 * restrita à política de falta (no-show), como definido no `Readme.md`.
 */
export function evaluateCancellation({
  startMs,
  nowMs,
  freeHours,
}: CancellationInput): CancellationDecision {
  const safeFreeHours = Number.isFinite(freeHours)
    ? Math.max(0, freeHours)
    : 0;

  const deadlineMs = startMs - safeFreeHours * MS_PER_HOUR;
  const hoursUntilStart = (startMs - nowMs) / MS_PER_HOUR;
  const isFree = nowMs <= deadlineMs;

  return { isFree, allowed: isFree, hoursUntilStart, deadlineMs };
}

/* -------------------------------- resumo ---------------------------------- */

export type PricedService = Pick<Service, 'price' | 'duration_minutes'>;

export interface ServiceSummary {
  subtotal: number;
  durationMinutes: number;
  fine: number;
  total: number;
}

/** Soma preço/duração dos serviços e aplica a multa pendente. */
export function summarizeServices(
  services: readonly PricedService[],
  pendingFine = 0,
): ServiceSummary {
  const subtotal = services.reduce(
    (sum, service) => sum + Number(service.price ?? 0),
    0,
  );

  const durationMinutes = services.reduce(
    (sum, service) => sum + Number(service.duration_minutes ?? 0),
    0,
  );

  const fine = Math.max(0, Number(pendingFine) || 0);

  return {
    subtotal: roundCurrency(subtotal),
    durationMinutes,
    fine: roundCurrency(fine),
    total: roundCurrency(subtotal + fine),
  };
}

/** Arredonda para 2 casas (evita 0.30000000000000004). */
export function roundCurrency(value: number): number {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}
