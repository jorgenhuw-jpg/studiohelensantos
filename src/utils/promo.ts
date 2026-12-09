/** Validação e normalização do texto de uma promoção (Web Push). */

export const PROMO_TITLE_MAX = 60;
export const PROMO_BODY_MAX = 180;

export interface PromoDraft {
  title: string;
  body: string;
}

export type PromoField = 'title' | 'body';

export class PromoValidationError extends Error {
  constructor(
    message: string,
    readonly field: PromoField,
  ) {
    super(message);
    this.name = 'PromoValidationError';
  }
}

/** Remove espaços nas pontas e valida os limites de uma promoção. */
export function validatePromoDraft(draft: PromoDraft): PromoDraft {
  const title = draft.title.trim();
  const body = draft.body.trim();

  if (!title) {
    throw new PromoValidationError('Informe o título da promoção.', 'title');
  }

  if (title.length > PROMO_TITLE_MAX) {
    throw new PromoValidationError(
      `O título deve ter no máximo ${PROMO_TITLE_MAX} caracteres.`,
      'title',
    );
  }

  if (!body) {
    throw new PromoValidationError('Escreva a mensagem da promoção.', 'body');
  }

  if (body.length > PROMO_BODY_MAX) {
    throw new PromoValidationError(
      `A mensagem deve ter no máximo ${PROMO_BODY_MAX} caracteres.`,
      'body',
    );
  }

  return { title, body };
}
