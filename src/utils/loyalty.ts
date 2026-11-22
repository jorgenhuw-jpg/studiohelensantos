/** Regras de nível do programa de fidelidade. */
export interface LoyaltyLevel {
  name: string;
  min: number;
  max: number | null;
  nextMin: number | null;
  /** Cor principal do nível (nome, ícone e barra de progresso). */
  color: string;
  /** Cor de fundo suave usada no destaque do nível. */
  softColor: string;
}

const LEVELS: readonly LoyaltyLevel[] = [
  { name: 'Bronze', min: 1, max: 20, nextMin: 21, color: '#A97142', softColor: '#F4E7DC' },
  { name: 'Prata', min: 21, max: 50, nextMin: 51, color: '#7A869A', softColor: '#ECEFF3' },
  { name: 'Ouro', min: 51, max: 100, nextMin: 101, color: '#C9A227', softColor: '#F7EDCB' },
  { name: 'Diamante', min: 101, max: 200, nextMin: 201, color: '#4A90C2', softColor: '#E4F0F8' },
  {
    name: 'Lilás Premium',
    min: 201,
    max: null,
    nextMin: null,
    color: '#8E6BB1',
    softColor: '#EADEF6',
  },
];

/** Cor neutra usada antes da cliente conquistar o primeiro ponto. */
const NEUTRAL_COLOR = '#7B7186';
const NEUTRAL_SOFT_COLOR = '#F3ECFA';

/** Retorna o nível pelo total histórico de pontos conquistados. */
export function getLoyaltyLevel(totalPoints: number): LoyaltyLevel | null {
  if (!Number.isFinite(totalPoints) || totalPoints < 1) return null;
  return (
    LEVELS.find((level) => totalPoints <= (level.max ?? Number.POSITIVE_INFINITY)) ??
    LEVELS[LEVELS.length - 1]
  );
}

/** Cor do nível atual (neutra quando ainda não há pontos). */
export function getLoyaltyLevelColor(totalPoints: number): string {
  return getLoyaltyLevel(totalPoints)?.color ?? NEUTRAL_COLOR;
}

/** Cor de fundo suave do nível atual (neutra quando ainda não há pontos). */
export function getLoyaltyLevelSoftColor(totalPoints: number): string {
  return getLoyaltyLevel(totalPoints)?.softColor ?? NEUTRAL_SOFT_COLOR;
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
