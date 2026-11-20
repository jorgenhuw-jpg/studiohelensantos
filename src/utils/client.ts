import { birthDateToIso } from './date';
import { isValidCpf, onlyDigits } from './cpf';
import { isValidWhatsapp } from './phone';

export interface ClientProfileFormValues {
  name: string;
  whatsapp: string;
  cpf: string;
  birthDate: string;
}

export interface ClientProfilePayload {
  name: string;
  whatsapp: string;
  cpf: string;
  birth_date: string;
}

export type ClientProfileErrors = Partial<Record<keyof ClientProfileFormValues, string>>;

/** Valida e converte o formulário de edição do cliente. */
export function validateClientProfileForm(
  values: ClientProfileFormValues,
): { errors: ClientProfileErrors; payload: ClientProfilePayload | null } {
  const errors: ClientProfileErrors = {};

  const trimmedName = values.name.trim();

  if (trimmedName.length < 3) {
    errors.name = 'Informe o nome completo (nome e sobrenome).';
  } else if (trimmedName.split(/\s+/).filter(Boolean).length < 2) {
    errors.name = 'Informe nome e sobrenome.';
  }

  const whatsappDigits = onlyDigits(values.whatsapp);
  if (!isValidWhatsapp(whatsappDigits)) {
    errors.whatsapp = 'Informe um WhatsApp válido com DDD.';
  }

  const cpfDigits = onlyDigits(values.cpf);
  if (!isValidCpf(cpfDigits)) {
    errors.cpf = 'CPF inválido. Confira os números digitados.';
  }

  const isoBirthDate = birthDateToIso(values.birthDate);
  if (!isoBirthDate) {
    errors.birthDate = 'Informe uma data válida no formato dd/mm/aaaa.';
  }

  if (Object.keys(errors).length > 0 || !isoBirthDate) {
    return { errors, payload: null };
  }

  return {
    errors: {},
    payload: {
      name: trimmedName,
      whatsapp: whatsappDigits,
      cpf: cpfDigits,
      birth_date: isoBirthDate,
    },
  };
}
