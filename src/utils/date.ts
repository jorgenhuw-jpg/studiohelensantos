import { SALON_UTC_OFFSET_MINUTES } from '@/constants/business';
import type { WeekDay } from '@/types/database';

import { onlyDigits } from './cpf';
import { dayStartMs, formatHm, parseHm } from './scheduling';

const MS_PER_DAY = 86_400_000;
const MS_PER_MINUTE = 60_000;

const MONTHS = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
] as const;

const WEEKDAY_LABELS: Record<WeekDay, string> = {
  monday: 'segunda-feira',
  tuesday: 'terça-feira',
  wednesday: 'quarta-feira',
  thursday: 'quinta-feira',
  friday: 'sexta-feira',
  saturday: 'sábado',
  sunday: 'domingo',
};

const WEEKDAY_SHORT: Record<WeekDay, string> = {
  monday: 'seg',
  tuesday: 'ter',
  wednesday: 'qua',
  thursday: 'qui',
  friday: 'sex',
  saturday: 'sáb',
  sunday: 'dom',
};

/** Máscara de data de nascimento: dd/mm/aaaa. */
export function formatBirthDateInput(value: string): string {
  const digits = onlyDigits(value).slice(0, 8);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
}

/** Converte dd/mm/aaaa em ISO (aaaa-mm-dd), validando data real. Retorna null se inválida. */
export function birthDateToIso(value: string): string | null {
  const digits = onlyDigits(value);
  if (digits.length !== 8) return null;

  const day = Number(digits.slice(0, 2));
  const month = Number(digits.slice(2, 4));
  const year = Number(digits.slice(4));

  if (year < 1900 || year > new Date().getFullYear()) return null;
  if (month < 1 || month > 12) return null;
  if (day < 1 || day > 31) return null;

  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }

  if (date.getTime() > Date.now()) return null;

  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/** Converte ISO (aaaa-mm-dd) em dd/mm/aaaa para exibição/edição. */
export function isoToBirthDateInput(iso: string | null | undefined): string {
  if (!iso) return '';
  const [year, month, day] = iso.slice(0, 10).split('-');
  if (!year || !month || !day) return '';
  return `${day}/${month}/${year}`;
}

export function formatDateBr(iso: string | null | undefined): string {
  return isoToBirthDateInput(iso);
}

/* ------------------------------ fuso do salão ----------------------------- */

function parseIsoDate(date: string): number {
  const ms = Date.parse(`${date}T00:00:00Z`);

  if (Number.isNaN(ms)) {
    throw new Error(`Data inválida: "${date}". Use o formato AAAA-MM-DD.`);
  }

  return ms;
}

/** Data de calendário (`YYYY-MM-DD`) de hoje no fuso do salão. */
export function salonToday(
  nowMs = Date.now(),
  offsetMinutes = SALON_UTC_OFFSET_MINUTES,
): string {
  return new Date(nowMs + offsetMinutes * MS_PER_MINUTE).toISOString().slice(0, 10);
}

/** Soma (ou subtrai) dias de uma data `YYYY-MM-DD`. */
export function shiftDateIso(date: string, days: number): string {
  const shifted = parseIsoDate(date) + days * MS_PER_DAY;
  return new Date(shifted).toISOString().slice(0, 10);
}

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

function isoDateParts(date: string): { year: number; month: number; day: number } {
  const parsed = new Date(parseIsoDate(date));
  return {
    year: parsed.getUTCFullYear(),
    month: parsed.getUTCMonth() + 1,
    day: parsed.getUTCDate(),
  };
}

/** Primeiro dia do mês de uma data `YYYY-MM-DD`. */
export function startOfMonthIso(date: string): string {
  const { year, month } = isoDateParts(date);
  return `${year}-${pad2(month)}-01`;
}

/** Último dia do mês de uma data `YYYY-MM-DD`. */
export function endOfMonthIso(date: string): string {
  const { year, month } = isoDateParts(date);
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return `${year}-${pad2(month)}-${pad2(lastDay)}`;
}

/** Primeiro dia do mês seguinte (ou anterior) ao de uma data `YYYY-MM-DD`. */
export function shiftMonthIso(date: string, months: number): string {
  return startOfMonthIso(addMonthsIso(startOfMonthIso(date), months));
}

/** Soma meses a uma data, ajustando o dia quando o mês destino é mais curto. */
export function addMonthsIso(date: string, months: number): string {
  const { year, month, day } = isoDateParts(date);
  const target = new Date(Date.UTC(year, month - 1 + months, 1));
  const targetYear = target.getUTCFullYear();
  const targetMonth = target.getUTCMonth() + 1;
  const lastDay = new Date(Date.UTC(targetYear, targetMonth, 0)).getUTCDate();

  return `${targetYear}-${pad2(targetMonth)}-${pad2(Math.min(day, lastDay))}`;
}

/** Diferença em dias entre duas datas `YYYY-MM-DD` (b − a). */
export function diffDateIso(a: string, b: string): number {
  return Math.round((parseIsoDate(b) - parseIsoDate(a)) / MS_PER_DAY);
}

/** `2026-11-16` → `16/11/2026`. */
export function formatIsoToBr(date: string | null | undefined): string {
  if (!date) return '';
  const [year, month, day] = date.slice(0, 10).split('-');
  if (!year || !month || !day) return '';
  return `${day}/${month}/${year}`;
}

/** Converte dd/mm/aaaa em ISO sem validar faixa de idade (usado na agenda). */
export function dateBrToIso(value: string): string | null {
  const digits = onlyDigits(value);
  if (digits.length !== 8) return null;

  const day = Number(digits.slice(0, 2));
  const month = Number(digits.slice(2, 4));
  const year = Number(digits.slice(4));

  if (year < 2000 || year > 2100) return null;
  if (month < 1 || month > 12) return null;
  if (day < 1 || day > 31) return null;

  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }

  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/** Dia da semana de uma data `YYYY-MM-DD`. */
export function weekdayLabel(date: string): string {
  const weekday = new Date(parseIsoDate(date)).getUTCDay();
  const keys: WeekDay[] = [
    'sunday',
    'monday',
    'tuesday',
    'wednesday',
    'thursday',
    'friday',
    'saturday',
  ];
  return WEEKDAY_LABELS[keys[weekday]];
}

export function weekdayShortLabel(date: string): string {
  const weekday = new Date(parseIsoDate(date)).getUTCDay();
  const keys: WeekDay[] = [
    'sunday',
    'monday',
    'tuesday',
    'wednesday',
    'thursday',
    'friday',
    'saturday',
  ];
  return WEEKDAY_SHORT[keys[weekday]];
}

/** `2026-11-16` → `segunda-feira, 16 de novembro de 2026`. */
export function formatLongDate(date: string): string {
  const [, month, day] = date.slice(0, 10).split('-');
  const monthName = MONTHS[Number(month) - 1] ?? '';
  const year = date.slice(0, 4);
  return `${weekdayLabel(date)}, ${Number(day)} de ${monthName} de ${year}`;
}

/** Rótulo curto para o cabeçalho da agenda: Hoje / Amanhã / Ontem / 16/11/2026. */
export function formatAgendaDate(date: string, today = salonToday()): string {
  const difference = diffDateIso(today, date);

  if (difference === 0) return 'Hoje';
  if (difference === 1) return 'Amanhã';
  if (difference === -1) return 'Ontem';

  return formatIsoToBr(date);
}

/** Instante ISO → hora `HH:MM` no fuso do salão. */
export function formatSalonTime(
  iso: string,
  offsetMinutes = SALON_UTC_OFFSET_MINUTES,
): string {
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return '--:--';
  return new Date(ms + offsetMinutes * MS_PER_MINUTE).toISOString().slice(11, 16);
}

/** Instante ISO → `16/11/2026 às 09:00`. */
export function formatSalonDateTime(
  iso: string,
  offsetMinutes = SALON_UTC_OFFSET_MINUTES,
): string {
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return '';
  const local = new Date(ms + offsetMinutes * MS_PER_MINUTE);
  return `${formatIsoToBr(local.toISOString().slice(0, 10))} às ${local
    .toISOString()
    .slice(11, 16)}`;
}

/** Monta o instante ISO a partir da data do salão e da hora `HH:MM`. */
export function salonDateTimeToIso(
  date: string,
  time: string,
  offsetMinutes = SALON_UTC_OFFSET_MINUTES,
): string | null {
  const minutes = parseHm(time);
  if (minutes === null) return null;

  return new Date(dayStartMs(date, offsetMinutes) + minutes * MS_PER_MINUTE).toISOString();
}

/* -------------------------------- horários -------------------------------- */

/** Máscara de horário: `0930` → `09:30`. */
export function formatTimeInput(value: string): string {
  const digits = onlyDigits(value).slice(0, 4);
  if (digits.length <= 2) return digits;
  if (digits.length === 3) return `${digits.slice(0, 1)}:${digits.slice(1)}`;
  return `${digits.slice(0, 2)}:${digits.slice(2)}`;
}

/** Normaliza `"9:5"` → `"09:05"`. Retorna null se inválido. */
export function normalizeTimeHm(value: string): string | null {
  const trimmed = value.trim();
  const match = /^(\d{1,2}):(\d{1,2})$/.exec(trimmed);

  if (match) {
    const hours = match[1].padStart(2, '0');
    const minutes = match[2].padStart(2, '0');
    return parseHm(`${hours}:${minutes}`) === null ? null : `${hours}:${minutes}`;
  }

  const minutes = parseHm(trimmed);
  return minutes === null ? null : formatHm(minutes);
}

export function isValidTimeHm(value: string): boolean {
  return parseHm(value) !== null;
}

/** `90` → `1h 30min`; `45` → `45min`. */
export function formatDuration(minutes: number): string {
  const safe = Math.max(0, Math.round(minutes));
  const hours = Math.floor(safe / 60);
  const rest = safe % 60;

  if (hours === 0) return `${rest}min`;
  if (rest === 0) return `${hours}h`;
  return `${hours}h ${String(rest).padStart(2, '0')}min`;
}

/** Faixa de meses para filtros financeiros (usada nas Etapas 6/7). */
export function monthRange(reference = salonToday()): { from: string; to: string } {
  const [year, month] = reference.slice(0, 10).split('-').map(Number);
  const first = `${year}-${String(month).padStart(2, '0')}-01`;
  const last = new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
  return { from: first, to: last };
}
