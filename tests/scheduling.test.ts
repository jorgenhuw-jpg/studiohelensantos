/**
 * Testes do motor de horários (Etapa 3).
 *
 * Rodam sem rede e sem Supabase:
 *   npm test
 */

import assert from 'node:assert/strict';
import test from 'node:test';

import {
  buildAvailableDates,
  buildAvailableSlots,
  dateOfMs,
  dayStartMs,
  evaluateCancellation,
  formatHm,
  overlaps,
  parseHm,
  resolveWorkingDay,
  roundCurrency,
  summarizeServices,
  weekdayOfDate,
  type WorkingHours,
} from '../src/utils/scheduling';
import type { WeekDay, WorkingDays } from '../src/types/database';

const OFFSET = -180; // America/Sao_Paulo (UTC-3)
const DAY = '2026-11-16'; // segunda-feira
const MINUTE = 60_000;
const HOUR = 3_600_000;

const businessDay: WorkingHours = {
  enabled: true,
  open: '09:00',
  close: '18:00',
  break_start: null,
  break_end: null,
};

function labels(slots: { label: string }[]): string[] {
  return slots.map((slot) => slot.label);
}

function build(
  overrides: Partial<Parameters<typeof buildAvailableSlots>[0]> = {},
) {
  return buildAvailableSlots({
    date: DAY,
    workingDay: businessDay,
    durationMinutes: 60,
    cleaningMinutes: 0,
    busy: [],
    nowMs: dayStartMs(DAY, OFFSET),
    intervalMinutes: 10,
    offsetMinutes: OFFSET,
    ...overrides,
  });
}

const WEEKDAY_KEYS: WeekDay[] = [
  'sunday',
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
];

function allWorkingDays(overrides: Partial<WorkingDays> = {}): WorkingDays {
  const base = Object.fromEntries(
    WEEKDAY_KEYS.map((key) => [key, businessDay]),
  ) as WorkingDays;
  return { ...base, ...overrides };
}

function buildDates(
  overrides: Partial<Parameters<typeof buildAvailableDates>[0]> = {},
) {
  return buildAvailableDates({
    fromDate: DAY,
    toDate: '2026-11-18',
    workingDays: allWorkingDays(),
    durationMinutes: 60,
    cleaningMinutes: 0,
    busy: [],
    nowMs: dayStartMs(DAY, OFFSET),
    intervalMinutes: 10,
    offsetMinutes: OFFSET,
    ...overrides,
  });
}

/* --------------------------------- horários -------------------------------- */

test('parseHm converte HH:MM em minutos', () => {
  assert.equal(parseHm('09:00'), 540);
  assert.equal(parseHm('9:05'), 545);
  assert.equal(parseHm('18:00'), 1080);
  assert.equal(parseHm('00:00'), 0);
});

test('parseHm rejeita valores inválidos', () => {
  assert.equal(parseHm('24:00'), null);
  assert.equal(parseHm('12:60'), null);
  assert.equal(parseHm('abc'), null);
  assert.equal(parseHm(''), null);
  assert.equal(parseHm(null), null);
});

test('formatHm volta para HH:MM', () => {
  assert.equal(formatHm(540), '09:00');
  assert.equal(formatHm(615), '10:15');
  assert.equal(formatHm(0), '00:00');
  assert.equal(formatHm(1440), '00:00');
});

test('weekdayOfDate identifica o dia da semana', () => {
  assert.equal(weekdayOfDate(DAY), 'monday');
  assert.equal(weekdayOfDate('2026-11-22'), 'sunday');
  assert.throws(() => weekdayOfDate('16/11/2026'), /Data inválida/);
});

test('dayStartMs e dateOfMs respeitam o fuso do salão', () => {
  const start = dayStartMs(DAY, OFFSET);

  // Meia-noite em São Paulo = 03:00 UTC.
  assert.equal(start, Date.parse('2026-11-16T03:00:00Z'));

  // 01:00 UTC do dia 17 ainda é dia 16 em São Paulo.
  assert.equal(dateOfMs(Date.parse('2026-11-17T01:00:00Z'), OFFSET), DAY);
  assert.equal(dateOfMs(start, OFFSET), DAY);
});

test('overlaps não considera bordas encostadas como conflito', () => {
  assert.equal(overlaps(0, 10, 10, 20), false);
  assert.equal(overlaps(0, 11, 10, 20), true);
  assert.equal(overlaps(10, 20, 0, 10), false);
});

/* ------------------------------ grade de horários -------------------------- */

test('gera a grade completa de 10 em 10 minutos', () => {
  const slots = build({ durationMinutes: 60 });

  // 09:00 até 17:00 = 49 horários.
  assert.equal(slots.length, 49);
  assert.equal(slots[0].label, '09:00');
  assert.equal(slots.at(-1)?.label, '17:00');
});

test('dia desabilitado não tem horários', () => {
  assert.deepEqual(build({ workingDay: { ...businessDay, enabled: false } }), []);
  assert.deepEqual(build({ workingDay: undefined }), []);
});

test('horário inválido ou fechado antes de abrir não gera grade', () => {
  assert.deepEqual(
    build({ workingDay: { ...businessDay, open: 'xx', close: '18:00' } }),
    [],
  );
  assert.deepEqual(
    build({ workingDay: { ...businessDay, open: '18:00', close: '09:00' } }),
    [],
  );
});

test('serviço maior que o expediente não cabe', () => {
  assert.deepEqual(build({ durationMinutes: 600 }), []);
});

test('higienização consome o fim do expediente', () => {
  const slots = build({ durationMinutes: 60, cleaningMinutes: 10 });

  // Último início = 18:00 - 60 - 10 = 16:50.
  assert.equal(slots.at(-1)?.label, '16:50');

  const last = slots.at(-1)!;
  const dayStart = dayStartMs(DAY, OFFSET);
  assert.ok(
    last.startMs + (60 + 10) * MINUTE <= dayStart + 18 * HOUR,
    'serviço + limpeza precisam caber antes do fechamento',
  );
});

test('agendamento existente bloqueia apenas horários conflitantes', () => {
  const dayStart = dayStartMs(DAY, OFFSET);
  const busy = [
    { startMs: dayStart + 10 * HOUR, endMs: dayStart + 11 * HOUR }, // 10:00-11:00
  ];

  const found = labels(build({ durationMinutes: 30, busy }));

  assert.ok(found.includes('09:30'), 'termina exatamente às 10:00');
  assert.ok(!found.includes('09:40'), 'invade o agendamento');
  assert.ok(!found.includes('10:00'), 'começa dentro do agendamento');
  assert.ok(!found.includes('10:30'), 'invade o agendamento');
  assert.ok(found.includes('11:00'), 'começa quando o outro termina');
});

test('intervalo de higienização também evita encostar no próximo cliente', () => {
  const dayStart = dayStartMs(DAY, OFFSET);
  const busy = [
    { startMs: dayStart + 10 * HOUR, endMs: dayStart + 10.5 * HOUR }, // 10:00-10:30
  ];

  const found = labels(
    build({ durationMinutes: 30, cleaningMinutes: 10, busy }),
  );

  assert.ok(found.includes('09:20'), '09:20-09:50 + limpeza termina às 10:00');
  assert.ok(
    !found.includes('09:30'),
    '09:30-10:00 + limpeza invadiria o agendamento',
  );
});

test('pausa do almoço é respeitada', () => {
  const found = labels(
    build({
      durationMinutes: 30,
      workingDay: {
        ...businessDay,
        break_start: '12:00',
        break_end: '13:00',
      },
    }),
  );

  assert.ok(found.includes('11:30'), '11:30-12:00 termina na pausa');
  assert.ok(!found.includes('11:50'), '11:50-12:20 invade a pausa');
  assert.ok(!found.includes('12:30'), 'começa dentro da pausa');
  assert.ok(found.includes('13:00'), 'começa quando a pausa termina');
});

test('horários já passados são descartados', () => {
  const dayStart = dayStartMs(DAY, OFFSET);
  const slots = build({
    durationMinutes: 30,
    nowMs: dayStart + 9.5 * HOUR, // 09:30
  });

  assert.equal(slots[0].label, '09:30');
});

test('antecedência mínima empurra o primeiro horário', () => {
  const dayStart = dayStartMs(DAY, OFFSET);
  const slots = build({
    durationMinutes: 30,
    nowMs: dayStart + 8.5 * HOUR, // 08:30
    leadTimeMinutes: 60,
  });

  assert.equal(slots[0].label, '09:30');
});

/* --------------------------- disponibilidade mensal ------------------------ */

test('buildAvailableDates devolve os dias com pelo menos um horário livre', () => {
  assert.deepEqual(buildDates(), [DAY, '2026-11-17', '2026-11-18']);
});

test('buildAvailableDates respeita o limite final inclusive e período vazio', () => {
  assert.deepEqual(buildDates({ toDate: DAY }), [DAY]);
  assert.deepEqual(buildDates({ fromDate: '2026-11-19' }), []);
});

test('buildAvailableDates omite dias desabilitados', () => {
  assert.deepEqual(
    buildDates({
      workingDays: allWorkingDays({
        wednesday: { ...businessDay, enabled: false },
      }),
    }),
    [DAY, '2026-11-17'],
  );
});

test('buildAvailableDates omite dia totalmente ocupado', () => {
  const start = dayStartMs(DAY, OFFSET);
  assert.deepEqual(
    buildDates({
      busy: [{ startMs: start, endMs: start + 18 * HOUR }],
    }),
    ['2026-11-17', '2026-11-18'],
  );
});

test('buildAvailableDates omite dias quando o serviço não cabe', () => {
  assert.deepEqual(buildDates({ durationMinutes: 600 }), []);
});

test('buildAvailableDates respeita a antecedência mínima', () => {
  const start = dayStartMs(DAY, OFFSET);
  assert.deepEqual(
    buildDates({
      nowMs: start + 17 * HOUR, // 17:00 no salão
      leadTimeMinutes: 60, // primeiro horário seria 18:00, após o último possível
    }),
    ['2026-11-17', '2026-11-18'],
  );
});

/* ----------------------------- datas especiais ----------------------------- */

const override = (
  date: string,
  mode: 'open' | 'closed',
  hours: Partial<{ open: string; close: string; break_start: string | null; break_end: string | null }> = {},
) => ({
  date,
  mode,
  open_time: hours.open ?? '09:00',
  close_time: hours.close ?? '18:00',
  break_start: hours.break_start ?? null,
  break_end: hours.break_end ?? null,
});

test('resolveWorkingDay mantém a grade semanal sem exceção', () => {
  const workingDays = allWorkingDays({ monday: { ...businessDay, enabled: false } });
  assert.equal(resolveWorkingDay(DAY, workingDays, [])?.enabled, false);
  assert.equal(resolveWorkingDay('2026-11-17', workingDays, [])?.enabled, true);
});

test('resolveWorkingDay libera uma data cujo dia da semana está desativado', () => {
  const workingDays = allWorkingDays({ monday: { ...businessDay, enabled: false } });
  const resolved = resolveWorkingDay(DAY, workingDays, [override(DAY, 'open')]);

  assert.equal(resolved?.enabled, true);
  assert.equal(resolved?.open, '09:00');
  assert.equal(resolved?.close, '18:00');
});

test('resolveWorkingDay fecha uma data cujo dia da semana está ativo', () => {
  const resolved = resolveWorkingDay(DAY, allWorkingDays(), [override(DAY, 'closed')]);
  assert.equal(resolved?.enabled, false);
});

test('buildAvailableDates inclui data liberada fora da grade semanal', () => {
  const workingDays = allWorkingDays({ monday: { ...businessDay, enabled: false } });
  assert.deepEqual(
    buildDates({
      workingDays,
      dateOverrides: [override(DAY, 'open')],
    }),
    [DAY, '2026-11-17', '2026-11-18'],
  );
});

test('buildAvailableDates remove data fechada pela exceção', () => {
  assert.deepEqual(
    buildDates({ dateOverrides: [override(DAY, 'closed')] }),
    ['2026-11-17', '2026-11-18'],
  );
});

test('buildAvailableDates respeita o horário ajustado na exceção', () => {
  assert.deepEqual(
    buildDates({
      fromDate: DAY,
      toDate: DAY,
      dateOverrides: [override(DAY, 'open', { open: '14:00', close: '15:00' })],
    }),
    [DAY],
  );

  assert.deepEqual(
    buildDates({
      fromDate: DAY,
      toDate: DAY,
      durationMinutes: 90,
      dateOverrides: [override(DAY, 'open', { open: '14:00', close: '15:00' })],
    }),
    [],
  );
});

test('buildAvailableDates respeita a pausa configurada na exceção', () => {
  assert.deepEqual(
    buildDates({
      fromDate: DAY,
      toDate: DAY,
      durationMinutes: 60,
      dateOverrides: [
        override(DAY, 'open', {
          open: '09:00',
          close: '11:00',
          break_start: '09:30',
          break_end: '10:30',
        }),
      ],
    }),
    [],
  );
});

/* ------------------------------ cancelamento ------------------------------- */

test('cancelamento dentro do prazo é gratuito (inclusive no limite)', () => {
  const start = Date.parse('2026-11-20T15:00:00Z');
  const decision = evaluateCancellation({
    startMs: start,
    nowMs: start - 24 * HOUR,
    freeHours: 24,
  });

  assert.equal(decision.isFree, true);
  assert.equal(decision.allowed, true);
  assert.equal(decision.hoursUntilStart, 24);
});

test('cancelamento fora do prazo é bloqueado para a cliente', () => {
  const start = Date.parse('2026-11-20T15:00:00Z');
  const decision = evaluateCancellation({
    startMs: start,
    nowMs: start - 23 * HOUR,
    freeHours: 24,
  });

  assert.equal(decision.isFree, false);
  assert.equal(decision.allowed, false);
  assert.equal(decision.deadlineMs, start - 24 * HOUR);
});

test('freeHours zero permite cancelar até o início', () => {
  const start = Date.parse('2026-11-20T15:00:00Z');
  assert.equal(
    evaluateCancellation({ startMs: start, nowMs: start - 1, freeHours: 0 })
      .isFree,
    true,
  );
  assert.equal(
    evaluateCancellation({ startMs: start, nowMs: start, freeHours: 0 })
      .isFree,
    true,
  );
});

/* --------------------------------- resumo ---------------------------------- */

test('summarizeServices soma preço e duração e inclui a multa', () => {
  const summary = summarizeServices(
    [
      { price: 120.5, duration_minutes: 30 },
      { price: 79.9, duration_minutes: 20 },
    ],
    50,
  );

  assert.equal(summary.subtotal, 200.4);
  assert.equal(summary.durationMinutes, 50);
  assert.equal(summary.fine, 50);
  assert.equal(summary.total, 250.4);
});

test('summarizeServices ignora multa negativa', () => {
  const summary = summarizeServices([{ price: 100, duration_minutes: 60 }], -30);

  assert.equal(summary.fine, 0);
  assert.equal(summary.total, 100);
});

test('roundCurrency evita erro de ponto flutuante', () => {
  assert.equal(roundCurrency(0.1 + 0.2), 0.3);
  assert.equal(roundCurrency(19.999), 20);
});
