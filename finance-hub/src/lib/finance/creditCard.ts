import { addMonthsISO, addMonthsToMonth, dateInMonth, monthOf, type ISODate, type MonthKey } from "./dates";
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

export type InvoiceState = "open" | "closed" | "partial" | "paid" | "overdue";

export const INVOICE_STATE_LABEL: Record<InvoiceState, string> = {
  open: "Aberta",
  closed: "Fechada",
  partial: "Paga parcialmente",
  paid: "Paga",
  overdue: "Vencida",
};

export interface InvoiceStatus extends CardInvoice {
  paid: Cents;
  remaining: Cents;
  state: InvoiceState;
}

export interface CardStatement {
  /** Dívida anterior ao cadastro (saldo inicial negativo) ainda não paga. */
  previousDebt: Cents;
  invoices: InvoiceStatus[];
  /** Pagamentos acima do devido (crédito na próxima fatura). */
  credit: Cents;
}

/**
 * Situação das faturas. Os pagamentos (transferências para o cartão) quitam
 * primeiro a dívida anterior e depois as faturas mais antigas (FIFO).
 */
export function cardStatement(card: Account, txs: Transaction[], today: ISODate): CardStatement {
  let payments = cardPayments(card, txs) + Math.max(card.initial_balance_cents, 0);
  const initialDebt = Math.max(-card.initial_balance_cents, 0);
  const paidInitial = Math.min(payments, initialDebt);
  payments -= paidInitial;
  const invoices = cardInvoices(card, txs).map((inv): InvoiceStatus => {
    const paid = Math.min(payments, Math.max(inv.purchases, 0));
    payments -= paid;
    const remaining = inv.purchases - paid;
    let state: InvoiceState;
    if (remaining <= 0) state = "paid";
    else if (today < inv.closingDate) state = "open";
    else if (today > inv.dueDate) state = "overdue";
    else state = paid > 0 ? "partial" : "closed";
    return { ...inv, paid, remaining: Math.max(remaining, 0), state };
  });
  return { previousDebt: initialDebt - paidInitial, invoices, credit: payments };
}

/** Fatura em que caem as compras feitas hoje. */
export function currentInvoiceMonth(card: Account, today: ISODate): MonthKey | null {
  if (!card.closing_day || !card.due_day) return null;
  return invoiceFor(today, card.closing_day, card.due_day).month;
}

export interface PurchaseSimulation {
  installments: Array<{ number: number; amount: Cents; invoiceMonth: MonthKey; dueDate: ISODate }>;
  /** Faturas afetadas: valor antes e depois da compra. */
  invoices: Array<{ month: MonthKey; dueDate: ISODate; before: Cents; after: Cents }>;
  limitBefore: Cents;
  limitAfter: Cents;
  exceedsLimit: boolean;
}

/** Simula uma compra parcelada SEM gravar nada: impacto nas faturas futuras e no limite. */
export function simulatePurchase(
  card: Account,
  txs: Transaction[],
  purchase: { amount: Cents; installments: number; date: ISODate },
  today: ISODate,
): PurchaseSimulation | null {
  if (!card.closing_day || !card.due_day || purchase.amount <= 0) return null;
  const n = Math.max(1, Math.min(120, Math.trunc(purchase.installments)));
  const base = Math.floor(purchase.amount / n);
  const fake: Transaction[] = Array.from({ length: n }, (_, i) => ({
    id: `sim-${i}`,
    type: "expense",
    status: "paid",
    amount_cents: base + (i === 0 ? purchase.amount - base * n : 0),
    description: "Simulação",
    category_id: null,
    account_id: card.id,
    scope: card.scope,
    owner_member_id: card.owner_member_id ?? "",
    responsible_member_id: card.owner_member_id ?? "",
    transaction_date: addMonthsISO(purchase.date, i),
    competence_date: addMonthsISO(purchase.date, i),
  }));
  const before = new Map(cardStatement(card, txs, today).invoices.map((i) => [i.month, i.remaining]));
  const after = cardStatement(card, [...txs, ...fake], today).invoices;
  const months = new Set(fake.map((f) => invoiceFor(f.transaction_date, card.closing_day!, card.due_day!).month));
  const limitBefore = availableLimit(card, txs);
  const limitAfter = limitBefore - purchase.amount;
  return {
    installments: fake.map((f, i) => {
      const ref = invoiceFor(f.transaction_date, card.closing_day!, card.due_day!);
      return { number: i + 1, amount: f.amount_cents, invoiceMonth: ref.month, dueDate: ref.dueDate };
    }),
    invoices: after
      .filter((i) => months.has(i.month))
      .map((i) => ({ month: i.month, dueDate: i.dueDate, before: before.get(i.month) ?? 0, after: i.remaining })),
    limitBefore,
    limitAfter,
    exceedsLimit: card.credit_limit_cents != null && limitAfter < 0,
  };
}

/** Uso do limite (0–100+). Alerta a partir de 80%. */
export function limitUsage(card: Account, txs: Transaction[]): { used: Cents; pct: number; level: "ok" | "warning" | "over" } {
  const limit = card.credit_limit_cents ?? 0;
  const used = limit - availableLimit(card, txs);
  const pct = limit > 0 ? Math.round((used / limit) * 1000) / 10 : 0;
  return { used, pct, level: pct > 100 ? "over" : pct >= 80 ? "warning" : "ok" };
}
