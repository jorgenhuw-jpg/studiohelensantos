import { EXPENSE_CATEGORIES, PAYMENT_METHODS } from '@/constants/business';
import type { ExpenseCategory } from '@/types/database';
import { currencyInputToNumber } from '@/utils/currency';
import { dateBrToIso } from '@/utils/date';
import { FormValidationError } from '@/utils/validation';

export interface ExpenseFormValues {
  description: string;
  category: ExpenseCategory;
  amount: string;
  date: string;
  paymentMethod: string;
}

export interface ExpensePayload {
  description: string;
  category: ExpenseCategory;
  amount: number;
  expense_date: string;
  payment_method: string | null;
}

export function isExpenseCategory(value: string): value is ExpenseCategory {
  return (EXPENSE_CATEGORIES as readonly string[]).includes(value);
}

export function buildExpensePayload(values: ExpenseFormValues): ExpensePayload {
  const description = values.description.trim();

  if (description.length < 2) {
    throw new FormValidationError('Informe a descrição da despesa.', 'description');
  }

  if (!isExpenseCategory(values.category)) {
    throw new FormValidationError('Escolha uma categoria válida.', 'category');
  }

  const amount = currencyInputToNumber(values.amount);

  if (amount <= 0 || amount > 1000000) {
    throw new FormValidationError('Informe um valor válido.', 'amount');
  }

  const isoDate = dateBrToIso(values.date);

  if (!isoDate) {
    throw new FormValidationError('Informe uma data válida no formato dd/mm/aaaa.', 'date');
  }

  return {
    description,
    category: values.category,
    amount,
    expense_date: isoDate,
    payment_method: values.paymentMethod || null,
  };
}
