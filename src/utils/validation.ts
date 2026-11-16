/** Erro de validação de formulário com a chave do campo problemático. */
export class FormValidationError extends Error {
  constructor(
    message: string,
    readonly field: string,
  ) {
    super(message);
    this.name = 'FormValidationError';
  }
}
