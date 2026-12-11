import { addDaysISO, addMonthsISO, daysBetween, type ISODate } from "./dates";
import type { Cents } from "./money";
import { amountAt, monthlyEquivalent, occurrencesBetween, type AmountHistoryEntry, type Frequency } from "./recurrence";

export interface Subscription {
  id: string;
  description: string;
  amount_cents: Cents;
  frequency: Frequency;
  day_of_month: number | null;
  start_date: ISODate;
  end_date: ISODate | null;
  active: boolean;
  cancelled_on: ISODate | null;
}

export type SubscriptionState = "active" | "paused" | "cancelled";

export function subscriptionState(s: Pick<Subscription, "active" | "cancelled_on">): SubscriptionState {
  if (s.cancelled_on) return "cancelled";
  return s.active ? "active" : "paused";
}

/** Próxima cobrança a partir de hoje (inclusive), ou null se não houver mais. */
export function nextCharge(s: Subscription, today: ISODate): ISODate | null {
  if (subscriptionState(s) !== "active") return null;
  const dates = occurrencesBetween(s, today, addMonthsISO(today, 13));
  return dates[0] ?? null;
}

export interface SubscriptionSummary {
  /** Soma dos equivalentes mensais das ativas (anual ÷ 12): análise, não caixa. */
  monthlyEquivalent: Cents;
  annualEquivalent: Cents;
  activeCount: number;
  /** Economia mensal obtida com as assinaturas canceladas. */
  savedMonthly: Cents;
  upcoming: Array<{ id: string; date: ISODate; amount: Cents; daysLeft: number; annual: boolean }>;
}

export function subscriptionSummary(
  subs: Subscription[],
  history: Map<string, AmountHistoryEntry[]>,
  today: ISODate,
  upcomingDays = 30,
): SubscriptionSummary {
  let monthly = 0;
  let saved = 0;
  let activeCount = 0;
  const upcoming: SubscriptionSummary["upcoming"] = [];
  const limit = addDaysISO(today, upcomingDays);
  for (const s of subs) {
    const state = subscriptionState(s);
    const current = amountAt(history.get(s.id) ?? [], today, s.amount_cents);
    if (state === "cancelled") {
      saved += monthlyEquivalent(current, s.frequency);
      continue;
    }
    if (state !== "active") continue;
    activeCount++;
    monthly += monthlyEquivalent(current, s.frequency);
    const next = nextCharge(s, today);
    if (next && next <= limit) {
      upcoming.push({
        id: s.id,
        date: next,
        amount: amountAt(history.get(s.id) ?? [], next, s.amount_cents),
        daysLeft: daysBetween(today, next),
        annual: s.frequency === "yearly",
      });
    }
  }
  upcoming.sort((a, b) => a.date.localeCompare(b.date));
  return { monthlyEquivalent: monthly, annualEquivalent: monthly * 12, activeCount, savedMonthly: saved, upcoming };
}

/** Reajustes de uma assinatura (variação em relação ao valor anterior). */
export function priceChanges(history: AmountHistoryEntry[]): Array<{ date: ISODate; from: Cents; to: Cents; pct: number }> {
  const sorted = [...history].sort((a, b) => a.effective_from.localeCompare(b.effective_from));
  const out: Array<{ date: ISODate; from: Cents; to: Cents; pct: number }> = [];
  for (let i = 1; i < sorted.length; i++) {
    const from = sorted[i - 1]!.amount_cents;
    const to = sorted[i]!.amount_cents;
    out.push({ date: sorted[i]!.effective_from, from, to, pct: from ? Math.round(((to - from) / from) * 1000) / 10 : 0 });
  }
  return out;
}
