import { onlyDigits } from './cpf';

/** Máscara de WhatsApp: (11) 91234-5678 (celular) ou (11) 1234-5678 (fixo). */
export function formatWhatsapp(value: string): string {
  const digits = onlyDigits(value).slice(0, 11);

  if (digits.length === 0) return '';
  if (digits.length <= 2) return `(${digits}`;
  if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  if (digits.length <= 10) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  }
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
}

export function isValidWhatsapp(value: string): boolean {
  const digits = onlyDigits(value);
  return digits.length === 10 || digits.length === 11;
}

export function whatsappDigits(value: string | null | undefined): string {
  return onlyDigits(value ?? '');
}
