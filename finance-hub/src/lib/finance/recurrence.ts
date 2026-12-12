import { addMonthsISO, addDaysISO, dateInMonth, monthOf, type ISODate } from "./dates";
import type { Cents } from "./money";

export type Frequency = "weekly" | "monthly" | "bimonthly" | "quarterly" | "semiannual" | "yearly";

export const FREQUENCY_LABEL: Record<Frequency, string> = {
  weekly: "Semanal",
  monthly: "Mensal",
  bimonthly: "Bimestral",
  quarterly: "Trimestral",
  semiannual: "Semestral",
  yearly: "Anual",
};

const MONTH_STEP: Partial<Record<Frequency, number>> = {
  monthly: 1,
  bimonthly: 2,
  quarterly: 3,
  semiannual: 6,
  yearly: 12,
};

export interface RecurrenceRule {
  frequency: Frequency;
  start_date: ISODate;
  end_date?: ISODate | null;
  /** Dia do vencimento (1–31). Ajustado ao último dia em meses mais curtos. */
  day_of_month?: number | null;
}

/** Datas de ocorrência de uma regra entre `from` e `to` (inclusive). Determinístico e sem duplicatas. */
export function occurrencesBetween(rule: RecurrenceRule, from: ISODate, to: ISODate): ISODate[] {
  const out: ISODate[] = [];
  const end = rule.end_date && rule.end_date < to ? rule.end_date : to;
  if (end < rule.start_date) return out;

  if (rule.frequency === "weekly") {
    for (let d = rule.start_date; d <= end; d = addDaysISO(d, 7)) if (d >= from) out.push(d);
    return out;
  }
  const step = MONTH_STEP[rule.frequency] ?? 1;
  const day = rule.day_of_month ?? Number(rule.start_date.slice(8));
  // Primeira ocorrência: o dia escolhido no mês de início, ou no próximo ciclo se já passou.
  let i = 0;
  const startMonth = monthOf(rule.start_date);
  for (let guard = 0; guard < 1200; guard++, i++) {
    const month = monthOf(addMonthsISO(`${startMonth}-01`, i * step));
    const d = dateInMonth(month, day);
    if (d < rule.start_date) continue;
    if (d > end) break;
    if (d >= from) out.push(d);
  }
  return out;
}

export interface AmountHistoryEntry {
  effective_from: ISODate;
  amount_cents: Cents;
}

/** Valor vigente na data (histórico de reajustes). */
export function amountAt(history: AmountHistoryEntry[], date: ISODate, fallback: Cents): Cents {
  let best: AmountHistoryEntry | undefined;
  for (const h of history) if (h.effective_from <= date && (!best || h.effective_from > best.effective_from)) best = h;
  return best?.amount_cents ?? fallback;
}

/** Equivalente mensal (ex.: assinatura anual de 120,00 => 10,00/mês) — só para análise, nunca para caixa. */
export function monthlyEquivalent(amount: Cents, frequency: Frequency): Cents {
  switch (frequency) {
    case "weekly":
      return Math.round((amount * 52) / 12);
    default:
      return Math.round(amount / (MONTH_STEP[frequency] ?? 1));
  }
}
