import type { Appointment, Service } from '@/types/database';

export interface ReturnSuggestion {
  serviceId: string;
  serviceName: string;
  lastVisitDate: string;
  dueDate: string;
  overdueDays: number;
}

/**
 * Sugere serviços que já passaram do ciclo de retorno.
 *
 * Para cada serviço concluído, calcula `última visita + return_cycle_days`.
 * Se hoje já passou dessa data e não houve visita mais recente do mesmo
 * serviço, gera uma sugestão (a mais atrasada por serviço).
 */
export function getReturnSuggestions(
  appointments: readonly Appointment[],
  services: readonly Service[],
  today: string,
): ReturnSuggestion[] {
  const serviceMap = new Map(services.map((service) => [service.id, service]));
  const todayMs = Date.parse(`${today}T00:00:00Z`);

  if (Number.isNaN(todayMs)) return [];

  const latestByService = new Map<string, { date: string; appointment: Appointment }>();

  for (const appointment of appointments) {
    if (appointment.status !== 'completed') continue;

    const date = appointment.start_time.slice(0, 10);

    for (const serviceId of appointment.service_ids) {
      const service = serviceMap.get(serviceId);
      if (!service?.return_cycle_days) continue;

      const current = latestByService.get(serviceId);

      if (!current || date > current.date) {
        latestByService.set(serviceId, { date, appointment });
      }
    }
  }

  const suggestions: ReturnSuggestion[] = [];

  for (const [serviceId, { date }] of latestByService) {
    const service = serviceMap.get(serviceId);
    if (!service?.return_cycle_days) continue;

    const dueMs = Date.parse(`${date}T00:00:00Z`) + service.return_cycle_days * 86_400_000;
    const dueDate = new Date(dueMs).toISOString().slice(0, 10);
    const overdueDays = Math.floor((todayMs - dueMs) / 86_400_000);

    if (overdueDays >= 0) {
      suggestions.push({
        serviceId,
        serviceName: service.name,
        lastVisitDate: date,
        dueDate,
        overdueDays,
      });
    }
  }

  return suggestions.sort((a, b) => b.overdueDays - a.overdueDays);
}
