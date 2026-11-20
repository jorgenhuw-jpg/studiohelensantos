import assert from 'node:assert/strict';
import test from 'node:test';

import {
  getLoyaltyLevel,
  getLoyaltyLevelLabel,
  getLoyaltyProgress,
  getNextLoyaltyLevel,
  getPointsToNextLevel,
} from '../src/utils/loyalty';

test('níveis de fidelidade cobrem todas as faixas', () => {
  assert.equal(getLoyaltyLevelLabel(0), 'Sem nível');
  assert.equal(getLoyaltyLevelLabel(1), 'Prata');
  assert.equal(getLoyaltyLevelLabel(20), 'Prata');
  assert.equal(getLoyaltyLevelLabel(21), 'Bronze');
  assert.equal(getLoyaltyLevelLabel(50), 'Bronze');
  assert.equal(getLoyaltyLevelLabel(51), 'Ouro');
  assert.equal(getLoyaltyLevelLabel(100), 'Ouro');
  assert.equal(getLoyaltyLevelLabel(101), 'Diamante');
  assert.equal(getLoyaltyLevelLabel(200), 'Diamante');
  assert.equal(getLoyaltyLevelLabel(201), 'Lilás Premium');
  assert.equal(getLoyaltyLevelLabel(500), 'Lilás Premium');
});

test('progresso e próximo nível', () => {
  assert.equal(getNextLoyaltyLevel(20)?.name, 'Bronze');
  assert.equal(getPointsToNextLevel(20), 1);
  assert.equal(getPointsToNextLevel(201), 0);
  assert.equal(getLoyaltyProgress(0), 0);
  assert.equal(getLoyaltyProgress(201), 1);
  assert.ok(getLoyaltyProgress(10) > 0 && getLoyaltyProgress(10) < 1);
  assert.ok(getLoyaltyLevel(35));
});
