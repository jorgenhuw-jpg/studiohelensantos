import { SERVICE_CATEGORIES } from '@/constants/business';
import type { ServiceCategory } from '@/types/database';

import { currencyInputToNumber } from './currency';
import { FormValidationError } from './validation';

export interface ServiceFormValues {
  name: string;
  category: ServiceCategory;
  description: string;
  price: string;
  durationMinutes: string;
  returnCycleDays: string;
  loyaltyPoints: string;
  isActive: boolean;
}

export interface ServicePayload {
  name: string;
  category: ServiceCategory;
  description: string | null;
  price: number;
  duration_minutes: number;
  return_cycle_days: number | null;
  loyalty_points: number;
  is_active: boolean;
}

export function isServiceCategory(value: string): value is ServiceCategory {
  return (SERVICE_CATEGORIES as readonly string[]).includes(value);
}

/** Valida e converte o formulário de serviço no payload do banco. */
export function buildServicePayload(values: ServiceFormValues): ServicePayload {
  const name = values.name.trim();

  if (name.length < 2) {
    throw new FormValidationError('Informe o nome do serviço.', 'name');
  }

  if (!isServiceCategory(values.category)) {
    throw new FormValidationError('Escolha uma categoria válida.', 'category');
  }

  const duration = Number(values.durationMinutes);

  if (!Number.isInteger(duration) || duration < 5 || duration > 600) {
    throw new FormValidationError(
      'A duração deve ser um número inteiro entre 5 e 600 minutos.',
      'durationMinutes',
    );
  }

  const price = currencyInputToNumber(values.price);

  if (price < 0 || price > 100000) {
    throw new FormValidationError('Informe um preço válido.', 'price');
  }

  const cycleRaw = values.returnCycleDays.trim();
  let returnCycleDays: number | null = null;

  if (cycleRaw.length > 0) {
    const cycle = Number(cycleRaw);

    if (!Number.isInteger(cycle) || cycle < 1 || cycle > 365) {
      throw new FormValidationError(
        'O ciclo de retorno deve ficar entre 1 e 365 dias.',
        'returnCycleDays',
      );
    }

    returnCycleDays = cycle;
  }

  const loyaltyPointsRaw = values.loyaltyPoints.trim() || '1';
  const loyaltyPoints = Number(loyaltyPointsRaw);

  if (!Number.isInteger(loyaltyPoints) || loyaltyPoints < 0 || loyaltyPoints > 100) {
    throw new FormValidationError(
      'Os pontos de fidelidade devem ser um inteiro entre 0 e 100.',
      'loyaltyPoints',
    );
  }

  return {
    name,
    category: values.category,
    description: values.description.trim() || null,
    price,
    duration_minutes: duration,
    return_cycle_days: returnCycleDays,
    loyalty_points: loyaltyPoints,
    is_active: values.isActive,
  };
}
