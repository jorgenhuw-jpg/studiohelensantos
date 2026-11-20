import assert from 'node:assert/strict';
import test from 'node:test';

import { formatCurrencyBRL, formatCurrencyInput, currencyInputToNumber, numberToCurrencyInput, sumCurrency, sanitizeCurrencyInput } from '../src/utils/currency';
import {
  salonToday,
  shiftDateIso,
  formatLongDate,
  formatSalonTime,
  salonDateTimeToIso,
  formatTimeInput,
  normalizeTimeHm,
  formatDuration,
} from '../src/utils/date';
import { toWorkingDaysDraft, validateWorkingDay, buildSalonSettingsPayload } from '../src/utils/settings';
import { buildServicePayload } from '../src/utils/service';
import { getInitials, normalizeSearch } from '../src/utils/text';
import { base64ToBytes, bytesToBase64 } from '../src/utils/base64';

const OFFSET = -180;

test('formatCurrencyBRL formata em reais', () => {
  assert.equal(formatCurrencyBRL(0), 'R$ 0,00');
  assert.equal(formatCurrencyBRL(1234.5), 'R$ 1.234,50');
  assert.equal(formatCurrencyBRL(0.1 + 0.2), 'R$ 0,30');
});

test('formatCurrencyInput mascara digitacao', () => {
  assert.equal(formatCurrencyInput(''), '');
  assert.equal(formatCurrencyInput('12050'), '120,50');
  assert.equal(formatCurrencyInput('123456'), '1.234,56');
});

test('sanitizeCurrencyInput mantem digitacao livre', () => {
  assert.equal(sanitizeCurrencyInput('abc'), '');
  assert.equal(sanitizeCurrencyInput('120,5'), '120,5');
  assert.equal(sanitizeCurrencyInput('1.234,56'), '1.234,56');
  assert.equal(sanitizeCurrencyInput('12,34,56'), '12,3456'.slice(0, 12));
});

test('currencyInputToNumber interpreta texto livre', () => {
  assert.equal(currencyInputToNumber(''), 0);
  assert.equal(currencyInputToNumber('120'), 120);
  assert.equal(currencyInputToNumber('120,50'), 120.5);
  assert.equal(currencyInputToNumber('1.234,56'), 1234.56);
  assert.equal(currencyInputToNumber('120.50'), 120.5);
});

test('currencyInputToNumber e numberToCurrencyInput sao inversos', () => {
  assert.equal(currencyInputToNumber('1.234,56'), 1234.56);
  assert.equal(numberToCurrencyInput(1234.56), '1.234,56');
  assert.equal(currencyInputToNumber(''), 0);
  assert.equal(numberToCurrencyInput(0), '');
});

test('sumCurrency soma sem erro de ponto flutuante', () => {
  assert.equal(sumCurrency([0.1, 0.2, 0.3]), 0.6);
});

test('salonToday e shiftDateIso respeitam o fuso', () => {
  const now = Date.parse('2026-11-16T02:30:00Z'); // 23:30 do dia 15 em SP
  assert.equal(salonToday(now, OFFSET), '2026-11-15');
  assert.equal(shiftDateIso('2026-11-16', 1), '2026-11-17');
  assert.equal(shiftDateIso('2026-11-16', -1), '2026-11-15');
});

test('formatSalonTime converte UTC para fuso do salao', () => {
  assert.equal(formatSalonTime('2026-11-16T13:00:00Z', OFFSET), '10:00');
});

test('salonDateTimeToIso monta o instante correto', () => {
  const iso = salonDateTimeToIso('2026-11-16', '10:00', OFFSET);
  assert.equal(iso, '2026-11-16T13:00:00.000Z');
});

test('formatTimeInput mascara horario', () => {
  assert.equal(formatTimeInput('930'), '9:30');
  assert.equal(formatTimeInput('0930'), '09:30');
  assert.equal(normalizeTimeHm('9:5'), '09:05');
});

test('formatDuration formata duracoes', () => {
  assert.equal(formatDuration(45), '45min');
  assert.equal(formatDuration(60), '1h');
  assert.equal(formatDuration(90), '1h 30min');
});

test('formatLongDate formata data por extenso', () => {
  assert.equal(formatLongDate('2026-11-16'), 'segunda-feira, 16 de novembro de 2026');
});

test('toWorkingDaysDraft garante 7 dias', () => {
  const draft = toWorkingDaysDraft({ monday: { enabled: true, open: '09:00', close: '18:00' } });
  assert.equal(Object.keys(draft).length, 7);
  assert.equal(draft.monday.enabled, true);
  assert.equal(draft.tuesday.enabled, false);
});

test('validateWorkingDay valida pausa dentro do expediente', () => {
  assert.equal(
    validateWorkingDay({ enabled: true, open: '09:00', close: '18:00', break_start: '12:00', break_end: '13:00' }),
    null,
  );
  assert.match(
    validateWorkingDay({ enabled: true, open: '09:00', close: '18:00', break_start: '12:00', break_end: '11:00' }) ?? '',
    /fim da pausa/,
  );
  assert.match(
    validateWorkingDay({ enabled: true, open: '09:00', close: '18:00', break_start: '12:00', break_end: '' }) ?? '',
    /início e fim/,
  );
  assert.equal(
    validateWorkingDay({ enabled: false, open: 'xx', close: 'yy', break_start: '', break_end: '' }),
    null,
  );
});

test('buildSalonSettingsPayload valida e monta o payload', () => {
  const draft = toWorkingDaysDraft({
    monday: { enabled: true, open: '09:00', close: '18:00', break_start: '', break_end: '' },
  });
  const payload = buildSalonSettingsPayload({
    workingDays: draft,
    cleaningIntervalMinutes: '10',
    cancellationFreeHours: '24',
    noShowFineEnabled: true,
    noShowFineAmount: '50,00',
    loyaltyEnabled: true,
    loyaltyPointsPerVisit: '1',
    loyaltyRewardThreshold: '5',
  });
  assert.equal(payload.cleaning_interval_minutes, 10);
  assert.equal(payload.cancellation_free_hours, 24);
  assert.equal(payload.no_show_fine_enabled, true);
  assert.equal(payload.no_show_fine_amount, 50);
});

test('buildSalonSettingsPayload recusa multa ativa sem valor', () => {
  const draft = toWorkingDaysDraft({});
  assert.throws(
    () =>
      buildSalonSettingsPayload({
        workingDays: draft,
        cleaningIntervalMinutes: '10',
        cancellationFreeHours: '24',
        noShowFineEnabled: true,
        noShowFineAmount: '',
        loyaltyEnabled: true,
        loyaltyPointsPerVisit: '1',
        loyaltyRewardThreshold: '5',
      }),
    /Defina o valor/,
  );
});

test('buildServicePayload valida e monta o payload', () => {
  const payload = buildServicePayload({
    name: 'Axilas',
    category: 'Depilação',
    description: 'Depilação com cera.',
    price: '80,00',
    durationMinutes: '20',
    returnCycleDays: '21',
    loyaltyPoints: '2',
    isActive: true,
  });
  assert.equal(payload.name, 'Axilas');
  assert.equal(payload.price, 80);
  assert.equal(payload.duration_minutes, 20);
  assert.equal(payload.return_cycle_days, 21);
});

test('buildServicePayload recusa duracao invalida', () => {
  assert.throws(
    () =>
      buildServicePayload({
        name: 'Axilas',
        category: 'Depilação',
        description: '',
        price: '80,00',
        durationMinutes: '0',
        returnCycleDays: '',
        loyaltyPoints: '1',
        isActive: true,
      }),
    /duração/,
  );
});

test('getInitials e normalizeSearch', () => {
  assert.equal(getInitials('Maria Aparecida Souza'), 'MS');
  assert.equal(getInitials('Helen'), 'H');
  assert.equal(normalizeSearch('José Ávila'), 'jose avila');
});

test('base64 roundtrip', () => {
  const bytes = new Uint8Array([1, 2, 3, 4, 255]);
  const encoded = bytesToBase64(bytes);
  const decoded = base64ToBytes(encoded);
  assert.deepEqual(Array.from(decoded), Array.from(bytes));
  assert.equal(base64ToBytes('data:image/png;base64,AAAA').length, 3);
});
