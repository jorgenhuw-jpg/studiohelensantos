import { SERVICE_CATEGORIES } from '@/constants/business';
import type { ServiceCategory } from '@/types/database';

import { dateBrToIso, formatIsoToBr, salonToday } from './date';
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
  isPromotionalPackage: boolean;
  isActive: boolean;
  promoStartDate: string;
  promoEndDate: string;
}

export interface ServicePayload {
  name: string;
  category: ServiceCategory;
  description: string | null;
  price: number;
  duration_minutes: number;
  return_cycle_days: number | null;
  loyalty_points: number;
  is_promotional_package: boolean;
  is_active: boolean;
  promo_start_date: string | null;
  promo_end_date: string | null;
}

/** Estrutura mínima usada pelos helpers de vigência. */
export interface PromotionalServiceLike {
  is_active: boolean;
  is_promotional_package: boolean;
  promo_start_date?: string | null;
  promo_end_date?: string | null;
}

export function isServiceCategory(
  value: string,
  allowedCategories: readonly ServiceCategory[] = SERVICE_CATEGORIES,
): value is ServiceCategory {
  return allowedCategories.includes(value);
}

/** Pacote cuja data final já passou (hoje no fuso do salão). */
export function isPromotionalPackageExpired(
  service: PromotionalServiceLike,
  today = salonToday(),
): boolean {
  return Boolean(
    service.is_promotional_package &&
      service.promo_end_date &&
      service.promo_end_date < today,
  );
}

/** Pacote que ainda não chegou na data de início. */
export function isPromotionalPackagePending(
  service: PromotionalServiceLike,
  today = salonToday(),
): boolean {
  return Boolean(
    service.is_promotional_package &&
      service.promo_start_date &&
      service.promo_start_date > today,
  );
}

/**
 * Disponibilidade real usada na listagem da cliente.
 * Pacote promocional só aparece quando ativo e dentro da vigência.
 */
export function isServiceAvailable(
  service: PromotionalServiceLike,
  today = salonToday(),
): boolean {
  if (!service.is_active) return false;
  if (!service.is_promotional_package) return true;
  if (!service.promo_start_date || !service.promo_end_date) return false;

  return service.promo_start_date <= today && today <= service.promo_end_date;
}

/** `01/12/2026 a 31/12/2026`, ou null quando não é pacote/sem datas. */
export function formatPromoValidity(service: PromotionalServiceLike): string | null {
  if (
    !service.is_promotional_package ||
    !service.promo_start_date ||
    !service.promo_end_date
  ) {
    return null;
  }

  return `${formatIsoToBr(service.promo_start_date)} a ${formatIsoToBr(
    service.promo_end_date,
  )}`;
}

/** Valida e converte o formulário de serviço no payload do banco. */
export function buildServicePayload(
  values: ServiceFormValues,
  allowedCategories: readonly ServiceCategory[] = SERVICE_CATEGORIES,
): ServicePayload {
  const name = values.name.trim();

  if (name.length < 2) {
    throw new FormValidationError('Informe o nome do serviço.', 'name');
  }

  if (!isServiceCategory(values.category, allowedCategories)) {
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

  let promoStartDate: string | null = null;
  let promoEndDate: string | null = null;

  if (values.isPromotionalPackage) {
    const startRaw = (values.promoStartDate ?? '').trim();
    const endRaw = (values.promoEndDate ?? '').trim();

    if (startRaw.length === 0) {
      throw new FormValidationError(
        'Informe a data de início do pacote promocional.',
        'promoStartDate',
      );
    }

    promoStartDate = dateBrToIso(startRaw);

    if (!promoStartDate) {
      throw new FormValidationError(
        'Informe uma data de início válida (DD/MM/AAAA).',
        'promoStartDate',
      );
    }

    if (endRaw.length === 0) {
      throw new FormValidationError(
        'Informe a data final do pacote promocional.',
        'promoEndDate',
      );
    }

    promoEndDate = dateBrToIso(endRaw);

    if (!promoEndDate) {
      throw new FormValidationError(
        'Informe uma data final válida (DD/MM/AAAA).',
        'promoEndDate',
      );
    }

    if (promoEndDate < promoStartDate) {
      throw new FormValidationError(
        'A data final não pode ser anterior à data de início.',
        'promoEndDate',
      );
    }

    if (values.isActive && promoEndDate < salonToday()) {
      throw new FormValidationError(
        'Não é possível salvar um pacote ativo com a data final vencida.',
        'promoEndDate',
      );
    }
  }

  return {
    name,
    category: values.category,
    description: values.description.trim() || null,
    price,
    duration_minutes: duration,
    return_cycle_days: returnCycleDays,
    loyalty_points: loyaltyPoints,
    is_promotional_package: values.isPromotionalPackage,
    is_active: values.isActive,
    promo_start_date: promoStartDate,
    promo_end_date: promoEndDate,
  };
}
