import assert from 'node:assert/strict';
import test from 'node:test';

import { validateClientProfileForm } from '../src/utils/client';

test('validateClientProfileForm aceita cadastro completo', () => {
  const result = validateClientProfileForm({
    name: 'Maria Souza',
    whatsapp: '(11) 91234-5678',
    cpf: '529.982.247-25',
    birthDate: '15/05/1990',
  });

  assert.equal(Object.keys(result.errors).length, 0);
  assert.deepEqual(result.payload, {
    name: 'Maria Souza',
    whatsapp: '11912345678',
    cpf: '52998224725',
    birth_date: '1990-05-15',
  });
});

test('validateClientProfileForm recusa nome incompleto', () => {
  const result = validateClientProfileForm({
    name: 'Maria',
    whatsapp: '(11) 91234-5678',
    cpf: '529.982.247-25',
    birthDate: '15/05/1990',
  });

  assert.ok(result.errors.name);
  assert.equal(result.payload, null);
});

test('validateClientProfileForm recusa CPF invalido', () => {
  const result = validateClientProfileForm({
    name: 'Maria Souza',
    whatsapp: '(11) 91234-5678',
    cpf: '111.111.111-11',
    birthDate: '15/05/1990',
  });

  assert.ok(result.errors.cpf);
});

test('validateClientProfileForm recusa data invalida', () => {
  const result = validateClientProfileForm({
    name: 'Maria Souza',
    whatsapp: '(11) 91234-5678',
    cpf: '529.982.247-25',
    birthDate: '31/02/1990',
  });

  assert.ok(result.errors.birthDate);
});
