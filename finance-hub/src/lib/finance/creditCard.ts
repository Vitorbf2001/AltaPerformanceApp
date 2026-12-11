import { addMonthsToMonth, dateInMonth, monthOf, type ISODate, type MonthKey } from "./dates";
import type { Cents } from "./money";
import type { Account, Transaction } from "./types";

export interface InvoiceRef {
  /** Mês de referência da fatura = mês do vencimento. */
  month: MonthKey;
  closingDate: ISODate;
  dueDate: ISODate;
}

/**
 * Em qual fatura cai uma compra. Compras feitas NO dia do fechamento ou depois
 * entram na fatura seguinte ("melhor dia de compra").
 */
export function invoiceFor(purchaseDate: ISODate, closingDay: number, dueDay: number): InvoiceRef {
  const pm = monthOf(purchaseDate);
  const closingThisMonth = dateInMonth(pm, closingDay);
  const closingMonth = purchaseDate >= closingThisMonth ? addMonthsToMonth(pm, 1) : pm;
  const closingDate = dateInMonth(closingMonth, closingDay);
  const dueMonth = dueDay > closingDay ? closingMonth : addMonthsToMonth(closingMonth, 1);
  const dueDate = dateInMonth(dueMonth, dueDay);
  return { month: dueMonth, closingDate, dueDate };
}

export interface CardInvoice extends InvoiceRef {
  purchases: Cents;
  count: number;
}

/** Agrupa as compras (despesas não canceladas) de um cartão por fatura. */
export function cardInvoices(card: Account, txs: Transaction[]): CardInvoice[] {
  if (card.kind !== "credit_card" || !card.closing_day || !card.due_day) return [];
  const map = new Map<string, CardInvoice>();
  for (const tx of txs) {
    if (tx.account_id !== card.id || tx.type !== "expense" || tx.status === "cancelled") continue;
    const ref = invoiceFor(tx.transaction_date, card.closing_day, card.due_day);
    const cur = map.get(ref.month) ?? { ...ref, purchases: 0, count: 0 };
    cur.purchases += tx.amount_cents;
    cur.count += 1;
    map.set(ref.month, cur);
  }
  return [...map.values()].sort((a, b) => a.month.localeCompare(b.month));
}

/** Pagamentos recebidos pelo cartão (transferências pagas para a conta-cartão). */
export function cardPayments(card: Account, txs: Transaction[]): Cents {
  return txs
    .filter((t) => t.type === "transfer" && t.status === "paid" && t.to_account_id === card.id)
    .reduce((a, t) => a + t.amount_cents, 0);
}

/**
 * Valor das faturas ainda não pagas com vencimento até `until`.
 * Pagamentos são abatidos das faturas mais antigas primeiro.
 */
export function unpaidInvoicesDueUntil(card: Account, txs: Transaction[], until: ISODate): Cents {
  let payments = cardPayments(card, txs) + Math.max(card.initial_balance_cents, 0);
  let debt = Math.max(-card.initial_balance_cents, 0);
  // Saldo inicial negativo = fatura em aberto já existente: considera vencendo no período.
  const paidInitial = Math.min(payments, debt);
  payments -= paidInitial;
  debt -= paidInitial;
  let total = debt;
  for (const inv of cardInvoices(card, txs)) {
    const paid = Math.min(payments, inv.purchases);
    payments -= paid;
    if (inv.dueDate <= until) total += inv.purchases - paid;
  }
  return total;
}

/** Limite disponível = limite − compras ainda não pagas. Limite NÃO é renda. */
export function availableLimit(card: Account, txs: Transaction[]): Cents {
  const limit = card.credit_limit_cents ?? 0;
  const spent = txs
    .filter((t) => t.account_id === card.id && t.type === "expense" && t.status !== "cancelled")
    .reduce((a, t) => a + t.amount_cents, 0);
  const owed = spent - cardPayments(card, txs) - card.initial_balance_cents;
  return limit - Math.max(owed, 0);
}
