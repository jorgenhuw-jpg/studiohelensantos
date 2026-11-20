/** Regras de nível do programa de fidelidade. */
export interface LoyaltyLevel {
  name: string;
  min: number;
  max: number | null;
  nextMin: number | null;
}

const LEVELS: readonly LoyaltyLevel[] = [
  { name: 'Prata', min: 1, max: 20, nextMin: 21 },
  { name: 'Bronze', min: 21, max: 50, nextMin: 51 },
  { name: 'Ouro', min: 51, max: 100, nextMin: 101 },
  { name: 'Diamante', min: 101, max: 200, nextMin: 201 },
  { name: 'Lilás Premium', min: 201, max: null, nextMin: null },
];

/** Retorna o nível pelo total histórico de pontos conquistados. */
export function getLoyaltyLevel(totalPoints: number): LoyaltyLevel | null {
  if (!Number.isFinite(totalPoints) || totalPoints < 1) return null;
  return (
    LEVELS.find((level) => totalPoints <= (level.max ?? Number.POSITIVE_INFINITY)) ??
    LEVELS[LEVELS.length - 1]
  );
}

/** Retorna o próximo nível, ou null quando a cliente já está no último. */
export function getNextLoyaltyLevel(totalPoints: number): LoyaltyLevel | null {
  const current = getLoyaltyLevel(totalPoints);
  if (!current || current.nextMin === null) return null;
  return LEVELS.find((level) => level.min === current.nextMin) ?? null;
}

/** Progresso (0..1) entre o nível atual e o próximo. */
export function getLoyaltyProgress(totalPoints: number): number {
  const current = getLoyaltyLevel(totalPoints);
  if (!current) return 0;
  if (current.nextMin === null) return 1;

  const span = current.nextMin - current.min;
  if (span <= 0) return 1;
  return Math.max(0, Math.min(1, (totalPoints - current.min) / span));
}

/** Pontos que faltam para o próximo nível (0 no último nível). */
export function getPointsToNextLevel(totalPoints: number): number {
  const next = getNextLoyaltyLevel(totalPoints);
  return next ? Math.max(0, next.min - totalPoints) : 0;
}

/** Texto curto do nível, para badges e resumos. */
export function getLoyaltyLevelLabel(totalPoints: number): string {
  return getLoyaltyLevel(totalPoints)?.name ?? 'Sem nível';
}
