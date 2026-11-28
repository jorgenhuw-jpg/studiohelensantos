import type {
  AppointmentStatus,
  ExpenseCategory,
  ServiceCategory,
  UserRole,
  WeekDay,
} from '@/types/database';

export const SERVICE_CATEGORIES: readonly ServiceCategory[] = [
  'Depilação',
  'Sobrancelhas',
] as const;

/** Dias da semana na ordem usada pelas configurações do salão. */
export const WEEK_DAYS: readonly WeekDay[] = [
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
  'sunday',
] as const;

export const WEEK_DAY_LABELS: Record<WeekDay, string> = {
  monday: 'Segunda-feira',
  tuesday: 'Terça-feira',
  wednesday: 'Quarta-feira',
  thursday: 'Quinta-feira',
  friday: 'Sexta-feira',
  saturday: 'Sábado',
  sunday: 'Domingo',
};

export const WEEK_DAY_SHORT_LABELS: Record<WeekDay, string> = {
  monday: 'Seg',
  tuesday: 'Ter',
  wednesday: 'Qua',
  thursday: 'Qui',
  friday: 'Sex',
  saturday: 'Sáb',
  sunday: 'Dom',
};

export const EXPENSE_CATEGORIES: readonly ExpenseCategory[] = [
  'Insumos',
  'Aluguel',
  'Equipamentos',
  'Descartáveis',
  'Outros',
] as const;

export const USER_ROLES: readonly UserRole[] = ['client', 'admin', 'admin_manager'] as const;

export const APPOINTMENT_STATUSES: readonly AppointmentStatus[] = [
  'scheduled',
  'confirmed',
  'completed',
  'canceled',
  'no_show',
] as const;

export const APPOINTMENT_STATUS_LABELS: Record<AppointmentStatus, string> = {
  scheduled: 'Aguardando confirmação',
  confirmed: 'Confirmado',
  completed: 'Concluído',
  canceled: 'Cancelado',
  no_show: 'Não compareceu',
};

/** Granularidade da grade de horários (passo 2 do agendamento). */
export const SLOT_INTERVAL_MINUTES = 10;

/** Durações rápidas oferecidas no cadastro de serviços (atalhos da Etapa 4). */
export const SERVICE_DURATION_SHORTCUTS = [10, 20, 30, 40, 50, 60] as const;

/** Quantos dias à frente a cliente pode agendar. */
export const BOOKING_WINDOW_DAYS = 60;

/** Fuso horário de referência do salão. */
export const SALON_TIMEZONE = 'America/Sao_Paulo';

/**
 * Deslocamento fixo do fuso do salão em relação a UTC, em minutos.
 * O Brasil não usa horário de verão desde 2019, então o valor é constante.
 */
export const SALON_UTC_OFFSET_MINUTES = -180;

/** Pontos creditados no cartão fidelidade ao concluir um atendimento. */
export const LOYALTY_POINTS_PER_COMPLETED_VISIT = 1;

/** Versão das regras de fidelidade exibidas e aceitas pela cliente. */
export const LOYALTY_TERMS_VERSION = '1.1';

/** 1 ponto = R$ 1,00. */
export const LOYALTY_POINTS_PER_REAL = 1;

/** Limite máximo de pontos por troca. */
export const LOYALTY_MAX_REDEEM_POINTS = 20;

/** Estados do agendamento que ocupam a agenda (bloqueiam overbooking). */
export const ACTIVE_APPOINTMENT_STATUSES: readonly AppointmentStatus[] = [
  'scheduled',
  'confirmed',
] as const;

export const PAYMENT_METHODS = [
  'Pix',
  'Dinheiro',
  'Cartão de débito',
  'Cartão de crédito',
  'Transferência',
  'Outro',
] as const;
