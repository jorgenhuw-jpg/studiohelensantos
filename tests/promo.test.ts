import assert from 'node:assert/strict';
import test from 'node:test';

import {
  PROMO_BODY_MAX,
  PROMO_TITLE_MAX,
  PromoValidationError,
  validatePromoDraft,
} from '../src/utils/promo';

test('validatePromoDraft remove espacos nas pontas', () => {
  assert.deepEqual(
    validatePromoDraft({ title: '  20% off  ', body: '  Agende hoje.  ' }),
    { title: '20% off', body: 'Agende hoje.' },
  );
});

test('validatePromoDraft exige titulo', () => {
  assert.throws(
    () => validatePromoDraft({ title: '   ', body: 'Mensagem' }),
    (error: unknown) =>
      error instanceof PromoValidationError &&
      error.field === 'title' &&
      /título/i.test(error.message),
  );
});

test('validatePromoDraft exige mensagem', () => {
  assert.throws(
    () => validatePromoDraft({ title: 'Promoção', body: '   ' }),
    (error: unknown) =>
      error instanceof PromoValidationError &&
      error.field === 'body' &&
      /mensagem/i.test(error.message),
  );
});

test('validatePromoDraft limita o título', () => {
  assert.throws(
    () =>
      validatePromoDraft({
        title: 'a'.repeat(PROMO_TITLE_MAX + 1),
        body: 'Mensagem',
      }),
    (error: unknown) =>
      error instanceof PromoValidationError &&
      error.field === 'title' &&
      error.message.includes(String(PROMO_TITLE_MAX)),
  );
});

test('validatePromoDraft limita a mensagem', () => {
  assert.throws(
    () =>
      validatePromoDraft({
        title: 'Promoção',
        body: 'a'.repeat(PROMO_BODY_MAX + 1),
      }),
    (error: unknown) =>
      error instanceof PromoValidationError &&
      error.field === 'body' &&
      error.message.includes(String(PROMO_BODY_MAX)),
  );
});

test('validatePromoDraft aceita exatamente os limites', () => {
  const title = 'a'.repeat(PROMO_TITLE_MAX);
  const body = 'b'.repeat(PROMO_BODY_MAX);

  assert.deepEqual(validatePromoDraft({ title, body }), { title, body });
});
