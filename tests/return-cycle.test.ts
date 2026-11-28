import assert from 'node:assert/strict';
import test from 'node:test';

import { getReturnSuggestions } from '../src/utils/return-cycle';
import type { Appointment, Service } from '../src/types/database';

const service: Service = {
  id: 'svc-1',
  name: 'Design',
  category: 'Sobrancelhas',
  description: null,
  price: 50,
  duration_minutes: 20,
  return_cycle_days: 21,
  loyalty_points: 1,
  before_after_images: [],
  is_promotional_package: false,
  is_active: true,
  promo_start_date: null,
  promo_end_date: null,
  created_at: '',
  updated_at: '',
};

function appointment(overrides: Partial<Appointment>): Appointment {
  return {
    id: 'appt-1',
    client_id: 'client-1',
    service_ids: ['svc-1'],
    services_subtotal: 50,
    fine_included: 0,
    discount_amount: 0,
    total_price: 50,
    start_time: '2026-10-01T13:00:00Z',
    end_time: '2026-10-01T13:20:00Z',
    status: 'completed',
    notes: null,
    created_at: '',
    updated_at: '',
    ...overrides,
  };
}

test('getReturnSuggestions sugere servico vencido', () => {
  const suggestions = getReturnSuggestions([appointment({})], [service], '2026-10-25');

  assert.equal(suggestions.length, 1);
  assert.equal(suggestions[0].serviceName, 'Design');
  assert.equal(suggestions[0].overdueDays, 3);
});

test('getReturnSuggestions ignora servico sem ciclo', () => {
  const noCycle = { ...service, return_cycle_days: null };
  const suggestions = getReturnSuggestions([appointment({})], [noCycle], '2026-10-25');

  assert.equal(suggestions.length, 0);
});

test('getReturnSuggestions ignora visita recente', () => {
  const suggestions = getReturnSuggestions([appointment({})], [service], '2026-10-10');

  assert.equal(suggestions.length, 0);
});

test('getReturnSuggestions usa a visita mais recente', () => {
  const older = appointment({ id: 'a1', start_time: '2026-09-01T13:00:00Z' });
  const newer = appointment({ id: 'a2', start_time: '2026-10-10T13:00:00Z' });

  const suggestions = getReturnSuggestions([older, newer], [service], '2026-11-05');

  assert.equal(suggestions.length, 1);
  assert.equal(suggestions[0].lastVisitDate, '2026-10-10');
});
