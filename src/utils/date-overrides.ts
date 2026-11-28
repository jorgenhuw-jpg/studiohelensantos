/**
 * Helpers puros do editor de datas especiais (lado administrativo).
 *
 * Nenhuma função aqui fala com Supabase: a tela monta um rascunho, valida e
 * repassa os valores para as RPCs em `src/services/admin.ts`.
 */

import { WEEK_DAYS } from '@/constants/business';
import type { DateOverride, DateOverrideMode } from '@/types/database';

import { weekdayOfDate } from './scheduling';
import { validateWorkingDay, type WorkingDaysDraft } from './settings';
import { FormValidationError } from './validation';

export interface DateOverrideDraft {
  mode: DateOverrideMode;
  open: string;
  close: string;
  break_start: string;
  break_end: string;
  reason: string;
}

const FALLBACK_HOURS = {
  open: '09:00',
  close: '19:00',
  break_start: '',
  break_end: '',
};

/**
 * Expediente padrão usado ao liberar uma data: o horário daquele dia da semana
 * quando ele está ativo; senão, o primeiro dia ativo; senão, 09:00–19:00.
 */
export function defaultHoursForDate(
  date: string,
  workingDays: WorkingDaysDraft,
): Pick<DateOverrideDraft, 'open' | 'close' | 'break_start' | 'break_end'> {
  const ownDay = workingDays[weekdayOfDate(date)];
  const source =
    ownDay?.enabled
      ? ownDay
      : WEEK_DAYS.map((day) => workingDays[day]).find((day) => day?.enabled);

  return {
    open: source?.open || FALLBACK_HOURS.open,
    close: source?.close || FALLBACK_HOURS.close,
    break_start: source?.break_start ?? FALLBACK_HOURS.break_start,
    break_end: source?.break_end ?? FALLBACK_HOURS.break_end,
  };
}

export function toDateOverrideDraft(override: DateOverride): DateOverrideDraft {
  return {
    mode: override.mode,
    open: override.open_time,
    close: override.close_time,
    break_start: override.break_start ?? '',
    break_end: override.break_end ?? '',
    reason: override.reason ?? '',
  };
}

/** Valida o rascunho e lança `FormValidationError` com o campo problemático. */
export function validateDateOverrideDraft(draft: DateOverrideDraft): void {
  if (draft.mode !== 'open' && draft.mode !== 'closed') {
    throw new FormValidationError('Escolha liberar ou fechar a data.', 'mode');
  }

  const error = validateWorkingDay({
    enabled: true,
    open: draft.open,
    close: draft.close,
    break_start: draft.break_start,
    break_end: draft.break_end,
  });

  if (error) throw new FormValidationError(error, 'workingHours');

  if (draft.reason.trim().length > 120) {
    throw new FormValidationError('O motivo pode ter até 120 caracteres.', 'reason');
  }
}

export interface DateOverridePayload {
  mode: DateOverrideMode;
  open: string;
  close: string;
  breakStart: string | null;
  breakEnd: string | null;
  reason: string | null;
}

/** Valida e converte o rascunho no payload esperado pela RPC. */
export function buildDateOverridePayload(
  draft: DateOverrideDraft,
): DateOverridePayload {
  validateDateOverrideDraft(draft);

  const hasBreak = draft.break_start.trim().length > 0;

  return {
    mode: draft.mode,
    open: draft.open,
    close: draft.close,
    breakStart: hasBreak ? draft.break_start : null,
    breakEnd: hasBreak ? draft.break_end : null,
    reason: draft.reason.trim().length > 0 ? draft.reason.trim() : null,
  };
}
