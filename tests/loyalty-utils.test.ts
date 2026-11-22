import assert from 'node:assert/strict';
import test from 'node:test';

import {
  getLoyaltyLevel,
  getLoyaltyLevelColor,
  getLoyaltyLevelLabel,
  getLoyaltyLevelSoftColor,
  getLoyaltyProgress,
  getNextLoyaltyLevel,
  getPointsToNextLevel,
} from '../src/utils/loyalty';

test('níveis de fidelidade cobrem todas as faixas', () => {
  assert.equal(getLoyaltyLevelLabel(0), 'Sem nível');
  assert.equal(getLoyaltyLevelLabel(1), 'Bronze');
  assert.equal(getLoyaltyLevelLabel(20), 'Bronze');
  assert.equal(getLoyaltyLevelLabel(21), 'Prata');
  assert.equal(getLoyaltyLevelLabel(50), 'Prata');
  assert.equal(getLoyaltyLevelLabel(51), 'Ouro');
  assert.equal(getLoyaltyLevelLabel(100), 'Ouro');
  assert.equal(getLoyaltyLevelLabel(101), 'Diamante');
  assert.equal(getLoyaltyLevelLabel(200), 'Diamante');
  assert.equal(getLoyaltyLevelLabel(201), 'Lilás Premium');
  assert.equal(getLoyaltyLevelLabel(500), 'Lilás Premium');
});

test('progresso e próximo nível', () => {
  assert.equal(getNextLoyaltyLevel(20)?.name, 'Prata');
  assert.equal(getPointsToNextLevel(20), 1);
  assert.equal(getPointsToNextLevel(201), 0);
  assert.equal(getLoyaltyProgress(0), 0);
  assert.equal(getLoyaltyProgress(201), 1);
  assert.ok(getLoyaltyProgress(10) > 0 && getLoyaltyProgress(10) < 1);
  assert.ok(getLoyaltyLevel(35));
});

test('cada nível tem cor própria', () => {
  assert.equal(getLoyaltyLevelColor(1), '#A97142');
  assert.equal(getLoyaltyLevelColor(21), '#7A869A');
  assert.equal(getLoyaltyLevelColor(51), '#C9A227');
  assert.equal(getLoyaltyLevelColor(101), '#4A90C2');
  assert.equal(getLoyaltyLevelColor(201), '#8E6BB1');

  assert.equal(getLoyaltyLevelSoftColor(1), '#F4E7DC');
  assert.equal(getLoyaltyLevelSoftColor(21), '#ECEFF3');
  assert.equal(getLoyaltyLevelSoftColor(51), '#F7EDCB');
  assert.equal(getLoyaltyLevelSoftColor(101), '#E4F0F8');
  assert.equal(getLoyaltyLevelSoftColor(201), '#EADEF6');

  // Sem nível usa cor neutra.
  assert.equal(getLoyaltyLevelColor(0), '#7B7186');
  assert.equal(getLoyaltyLevelSoftColor(0), '#F3ECFA');
});
