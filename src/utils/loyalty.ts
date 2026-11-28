import type { LoyaltyLevelRow } from '@/types/database';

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

/** Valores padrão — usados enquanto o banco não carrega os níveis configurados. */
export const DEFAULT_LOYALTY_LEVELS: readonly LoyaltyLevel[] = [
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

/** Serviço mínimo necessário para calcular elegibilidade de fidelidade. */
export interface LoyaltyEligibleService {
  price: number;
  loyalty_points?: number | null;
  is_promotional_package?: boolean | null;
}

/** Pacotes promocionais ficam de fora do desconto e do crédito de pontos. */
export function isLoyaltyEligibleService(service: LoyaltyEligibleService): boolean {
  return !service.is_promotional_package;
}

/** Subtotal que pode receber desconto por pontos (exclui pacotes promocionais). */
export function eligibleLoyaltySubtotal(services: readonly LoyaltyEligibleService[]): number {
  return services.reduce(
    (sum, service) =>
      isLoyaltyEligibleService(service) ? sum + Math.max(0, Number(service.price) || 0) : sum,
    0,
  );
}

/** Pontos creditados pelos serviços elegíveis (exclui pacotes promocionais). */
export function eligibleLoyaltyPoints(services: readonly LoyaltyEligibleService[]): number {
  return services.reduce(
    (sum, service) =>
      isLoyaltyEligibleService(service)
        ? sum + Math.max(0, Math.floor(Number(service.loyalty_points) || 0))
        : sum,
    0,
  );
}

/** Converte as linhas do banco para o formato usado pelo app. */
export function fromLoyaltyLevelRows(rows: LoyaltyLevelRow[]): LoyaltyLevel[] {
  const ordered = [...rows].sort((a, b) => a.min_points - b.min_points);

  return ordered.map((row, index) => ({
    name: row.name,
    min: row.min_points,
    max: row.max_points,
    nextMin: row.next_min ?? ordered[index + 1]?.min_points ?? null,
    color: row.color,
    softColor: row.soft_color,
  }));
}

function resolveLevels(levels?: readonly LoyaltyLevel[]): readonly LoyaltyLevel[] {
  return levels && levels.length > 0 ? levels : DEFAULT_LOYALTY_LEVELS;
}

/** Retorna o nível pelo total histórico de pontos conquistados. */
export function getLoyaltyLevel(
  totalPoints: number,
  levels?: readonly LoyaltyLevel[],
): LoyaltyLevel | null {
  if (!Number.isFinite(totalPoints) || totalPoints < 1) return null;

  const source = resolveLevels(levels);
  return (
    source.find((level) => totalPoints <= (level.max ?? Number.POSITIVE_INFINITY)) ??
    source[source.length - 1]
  );
}

/** Cor do nível atual (neutra quando ainda não há pontos). */
export function getLoyaltyLevelColor(totalPoints: number, levels?: readonly LoyaltyLevel[]): string {
  return getLoyaltyLevel(totalPoints, levels)?.color ?? NEUTRAL_COLOR;
}

/** Cor de fundo suave do nível atual (neutra quando ainda não há pontos). */
export function getLoyaltyLevelSoftColor(
  totalPoints: number,
  levels?: readonly LoyaltyLevel[],
): string {
  return getLoyaltyLevel(totalPoints, levels)?.softColor ?? NEUTRAL_SOFT_COLOR;
}

/** Retorna o próximo nível, ou null quando a cliente já está no último. */
export function getNextLoyaltyLevel(
  totalPoints: number,
  levels?: readonly LoyaltyLevel[],
): LoyaltyLevel | null {
  const source = resolveLevels(levels);
  const current = getLoyaltyLevel(totalPoints, source);
  if (!current || current.nextMin === null) return null;
  return source.find((level) => level.min === current.nextMin) ?? null;
}

/** Progresso (0..1) entre o nível atual e o próximo. */
export function getLoyaltyProgress(totalPoints: number, levels?: readonly LoyaltyLevel[]): number {
  const current = getLoyaltyLevel(totalPoints, levels);
  if (!current) return 0;
  if (current.nextMin === null) return 1;

  const span = current.nextMin - current.min;
  if (span <= 0) return 1;
  return Math.max(0, Math.min(1, (totalPoints - current.min) / span));
}

/** Pontos que faltam para o próximo nível (0 no último nível). */
export function getPointsToNextLevel(
  totalPoints: number,
  levels?: readonly LoyaltyLevel[],
): number {
  const next = getNextLoyaltyLevel(totalPoints, levels);
  return next ? Math.max(0, next.min - totalPoints) : 0;
}

/** Texto curto do nível, para badges e resumos. */
export function getLoyaltyLevelLabel(totalPoints: number, levels?: readonly LoyaltyLevel[]): string {
  return getLoyaltyLevel(totalPoints, levels)?.name ?? 'Sem nível';
}
