import { addMonthsISO, type ISODate } from "./dates";
import type { Cents } from "./money";

export interface Installment {
  number: number;
  total: number;
  amount: Cents;
  date: ISODate;
}

/**
 * Divide uma compra parcelada. Os centavos que sobram vão para a PRIMEIRA parcela
 * (prática comum no varejo) e a soma das parcelas é sempre igual ao total.
 */
export function buildInstallments(total: Cents, count: number, firstDate: ISODate): Installment[] {
  if (!Number.isInteger(count) || count < 1 || count > 120) throw new Error("Número de parcelas inválido (1 a 120).");
  if (!Number.isSafeInteger(total) || total <= 0) throw new Error("Valor total inválido.");
  const base = Math.floor(total / count);
  const remainder = total - base * count;
  return Array.from({ length: count }, (_, i) => ({
    number: i + 1,
    total: count,
    amount: base + (i === 0 ? remainder : 0),
    date: addMonthsISO(firstDate, i),
  }));
}
