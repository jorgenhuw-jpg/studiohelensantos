import { WEEK_DAYS } from '@/constants/business';
import type { SalonSettings, WeekDay, WorkingDay, WorkingDays } from '@/types/database';
import { currencyInputToNumber, numberToCurrencyInput } from '@/utils/currency';
import { isValidTimeHm, normalizeTimeHm } from '@/utils/date';
import { parseHm } from '@/utils/scheduling';

import { FormValidationError } from './validation';

export interface WorkingDayDraft {
  enabled: boolean;
  open: string;
  close: string;
  break_start: string;
  break_end: string;
}

export type WorkingDaysDraft = Record<WeekDay, WorkingDayDraft>;

export interface SalonSettingsDraft {
  workingDays: WorkingDaysDraft;
  cleaningIntervalMinutes: string;
  cancellationFreeHours: string;
  noShowFineEnabled: boolean;
  noShowFineAmount: string;
  loyaltyEnabled: boolean;
  loyaltyPointsPerVisit: string;
  loyaltyRewardThreshold: string;
}

const FALLBACK_DAY: WorkingDayDraft = {
  enabled: false,
  open: '09:00',
  close: '19:00',
  break_start: '',
  break_end: '',
};

/** Garante as 7 chaves de `working_days`, mesmo com JSON antigo/incompleto. */
export function toWorkingDaysDraft(value: unknown): WorkingDaysDraft {
  const source =
    value && typeof value === 'object' ? (value as Record<string, Partial<WorkingDay>>) : {};

  const draft = {} as WorkingDaysDraft;

  for (const day of WEEK_DAYS) {
    const entry = source[day];
    draft[day] = {
      enabled: Boolean(entry?.enabled),
      open: typeof entry?.open === 'string' ? entry.open : FALLBACK_DAY.open,
      close: typeof entry?.close === 'string' ? entry.close : FALLBACK_DAY.close,
      break_start: typeof entry?.break_start === 'string' ? entry.break_start : '',
      break_end: typeof entry?.break_end === 'string' ? entry.break_end : '',
    };
  }

  return draft;
}

export function toSalonSettingsDraft(settings: SalonSettings): SalonSettingsDraft {
  return {
    workingDays: toWorkingDaysDraft(settings.working_days),
    cleaningIntervalMinutes: String(settings.cleaning_interval_minutes),
    cancellationFreeHours: String(settings.cancellation_free_hours),
    noShowFineEnabled: settings.no_show_fine_enabled,
    noShowFineAmount: numberToCurrencyInput(settings.no_show_fine_amount),
    loyaltyEnabled: settings.loyalty_enabled,
    loyaltyPointsPerVisit: String(settings.loyalty_points_per_visit),
    loyaltyRewardThreshold: String(settings.loyalty_reward_threshold),
  };
}

/** Valida um dia e devolve mensagem de erro (ou null). */
export function validateWorkingDay(day: WorkingDayDraft): string | null {
  if (!day.enabled) return null;

  if (!isValidTimeHm(day.open) || !isValidTimeHm(day.close)) {
    return 'Informe abertura e fechamento no formato HH:MM.';
  }

  const open = parseHm(day.open);
  const close = parseHm(day.close);

  if (open === null || close === null || close <= open) {
    return 'O fechamento precisa ser depois da abertura.';
  }

  const hasBreakStart = day.break_start.trim().length > 0;
  const hasBreakEnd = day.break_end.trim().length > 0;

  if (hasBreakStart !== hasBreakEnd) {
    return 'Preencha início e fim da pausa, ou deixe os dois vazios.';
  }

  if (hasBreakStart && hasBreakEnd) {
    if (!isValidTimeHm(day.break_start) || !isValidTimeHm(day.break_end)) {
      return 'Pausa inválida. Use o formato HH:MM.';
    }

    const breakStart = parseHm(day.break_start);
    const breakEnd = parseHm(day.break_end);

    if (breakStart === null || breakEnd === null || breakEnd <= breakStart) {
      return 'O fim da pausa precisa ser depois do início.';
    }

    if (breakStart < open || breakEnd > close) {
      return 'A pausa precisa ficar dentro do horário de funcionamento.';
    }
  }

  return null;
}

/** Valida todos os dias e devolve o erro junto com a chave do dia. */
export function validateWorkingDays(draft: WorkingDaysDraft): FormValidationError | null {
  for (const day of WEEK_DAYS) {
    const error = validateWorkingDay(draft[day]);
    if (error) return new FormValidationError(error, `workingDays.${day}`);
  }

  return null;
}

function parseNonNegativeInt(value: string, field: string, max: number): number {
  const trimmed = value.trim();

  if (!/^\d+$/.test(trimmed)) {
    throw new FormValidationError('Use apenas números inteiros.', field);
  }

  const parsed = Number(trimmed);

  if (parsed < 0 || parsed > max) {
    throw new FormValidationError(`Informe um valor entre 0 e ${max}.`, field);
  }

  return parsed;
}

export interface SalonSettingsPayload {
  working_days: WorkingDays;
  cleaning_interval_minutes: number;
  cancellation_free_hours: number;
  no_show_fine_enabled: boolean;
  no_show_fine_amount: number;
  loyalty_enabled: boolean;
  loyalty_points_per_visit: number;
  loyalty_reward_threshold: number;
}

/**
 * Converte o rascunho da tela em payload do banco, validando tudo.
 * Lança `FormValidationError` com `field` para a tela destacar o campo.
 */
export function buildSalonSettingsPayload(
  draft: SalonSettingsDraft,
): SalonSettingsPayload {
  const daysError = validateWorkingDays(draft.workingDays);
  if (daysError) throw daysError;

  const cleaning = parseNonNegativeInt(
    draft.cleaningIntervalMinutes,
    'cleaningIntervalMinutes',
    120,
  );
  const cancellation = parseNonNegativeInt(
    draft.cancellationFreeHours,
    'cancellationFreeHours',
    720,
  );

  const fineAmount = currencyInputToNumber(draft.noShowFineAmount);

  if (draft.noShowFineEnabled && fineAmount <= 0) {
    throw new FormValidationError(
      'Defina o valor da multa ou desative a política de falta.',
      'noShowFineAmount',
    );
  }

  if (fineAmount < 0 || fineAmount > 10000) {
    throw new FormValidationError('Informe um valor de multa válido.', 'noShowFineAmount');
  }

  const pointsPerVisitRaw = draft.loyaltyPointsPerVisit.trim();
  const rewardThresholdRaw = draft.loyaltyRewardThreshold.trim();

  if (!/^\d+$/.test(pointsPerVisitRaw)) {
    throw new FormValidationError('Use apenas números inteiros.', 'loyaltyPointsPerVisit');
  }
  if (!/^\d+$/.test(rewardThresholdRaw)) {
    throw new FormValidationError('Use apenas números inteiros.', 'loyaltyRewardThreshold');
  }

  const pointsPerVisit = Number(pointsPerVisitRaw);
  const rewardThreshold = Number(rewardThresholdRaw);

  if (pointsPerVisit < 0 || pointsPerVisit > 100) {
    throw new FormValidationError('Informe entre 0 e 100 pontos por atendimento.', 'loyaltyPointsPerVisit');
  }
  if (rewardThreshold < 1 || rewardThreshold > 1000) {
    throw new FormValidationError('Informe um marco entre 1 e 1000 pontos.', 'loyaltyRewardThreshold');
  }

  const workingDays = {} as WorkingDays;

  for (const day of WEEK_DAYS) {
    const entry = draft.workingDays[day];
    const open = normalizeTimeHm(entry.open) ?? entry.open;
    const close = normalizeTimeHm(entry.close) ?? entry.close;
    const hasBreak = entry.break_start.trim().length > 0 && entry.break_end.trim().length > 0;

    workingDays[day] = {
      enabled: entry.enabled,
      open,
      close,
      break_start: hasBreak ? (normalizeTimeHm(entry.break_start) ?? entry.break_start) : null,
      break_end: hasBreak ? (normalizeTimeHm(entry.break_end) ?? entry.break_end) : null,
    };
  }

  return {
    working_days: workingDays,
    cleaning_interval_minutes: cleaning,
    cancellation_free_hours: cancellation,
    no_show_fine_enabled: draft.noShowFineEnabled,
    no_show_fine_amount: fineAmount,
    loyalty_enabled: draft.loyaltyEnabled,
    loyalty_points_per_visit: pointsPerVisit,
    loyalty_reward_threshold: rewardThreshold,
  };
}
