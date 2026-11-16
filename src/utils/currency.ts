/**
 * Formatação e leitura de valores em reais.
 *
 * Implementação manual (sem `Intl`) para o resultado ser idêntico no Android,
 * iOS e Web, inclusive em versões do Hermes com suporte parcial a `Intl`.
 */

const GROUP_SEPARATOR = '.';
const DECIMAL_SEPARATOR = ',';
const CURRENCY_SYMBOL = 'R$';

function groupThousands(digits: string): string {
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, GROUP_SEPARATOR);
}

function toCents(value: number): number {
  const safe = Number.isFinite(value) ? value : 0;
  return Math.round(safe * 100);
}

/** `1234.5` → `R$ 1.234,50` */
export function formatCurrencyBRL(value: number): string {
  const cents = toCents(value);
  const negative = cents < 0;
  const absolute = Math.abs(cents);

  const reais = String(Math.floor(absolute / 100));
  const centavos = String(absolute % 100).padStart(2, '0');

  return `${negative ? '-' : ''}${CURRENCY_SYMBOL} ${groupThousands(reais)},${centavos}`;
}

/**
 * Máscara de digitação de moeda.
 * `"12050"` → `"120,50"`; `"123456"` → `"1.234,56"`.
 * Texto vazio continua vazio (para o placeholder do campo aparecer).
 */
export function formatCurrencyInput(value: string): string {
  const digits = value.replace(/\D/g, '').slice(0, 11);
  if (!digits) return '';

  const padded = digits.padStart(3, '0');
  const reais = padded.slice(0, -2);
  const centavos = padded.slice(-2);

  return `${groupThousands(reais)},${centavos}`;
}

/** Converte o texto mascarado (`"1.234,56"`) em número (`1234.56`). */
export function currencyInputToNumber(value: string): number {
  const digits = value.replace(/\D/g, '');
  return digits ? Number(digits) / 100 : 0;
}

/** `1234.56` → `"1.234,56"` (valor inicial de um campo com máscara). */
export function numberToCurrencyInput(value: number): string {
  const cents = Math.max(0, toCents(value));
  if (cents === 0) return '';
  return formatCurrencyInput(String(cents));
}

/** Soma valores monetários arredondando para 2 casas. */
export function sumCurrency(values: readonly number[]): number {
  return Math.round(values.reduce((total, value) => total + toCents(value), 0)) / 100;
}
