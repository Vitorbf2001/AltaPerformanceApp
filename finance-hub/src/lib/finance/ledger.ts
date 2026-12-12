import { sumCents, type Cents } from "./money";
import { monthEnd, monthOf, monthStart, type ISODate, type MonthKey } from "./dates";
import { dueDateOf, effectiveStatus, isOpen } from "./status";
import type { Account, Transaction } from "./types";

/**
 * REGRAS CONTÁBEIS (resumo — ver docs/REGRAS-FINANCEIRAS.md):
 * 1. Só "expense" é consumo. Transferências, ajustes e aportes NUNCA são despesa.
 * 2. Só "income" é receita. Transferência entre contas próprias NUNCA é receita.
 * 3. Saldo bancário considera apenas transações PAGAS (fluxo de caixa).
 * 4. Relatórios de consumo usam a data de COMPETÊNCIA; caixa usa a data de PAGAMENTO.
 * 5. Compra no cartão = despesa (competência da compra) na conta-cartão.
 *    Pagamento da fatura = TRANSFERÊNCIA conta corrente -> cartão (não gera nova despesa).
 */

/** Data em que a transação afeta o caixa. */
export function cashDateOf(tx: Pick<Transaction, "paid_date" | "due_date" | "transaction_date" | "status">): ISODate {
  if (tx.status === "paid") return tx.paid_date ?? tx.transaction_date;
  return dueDateOf(tx);
}

/** Efeitos de uma transação PAGA no saldo de cada conta (centavos com sinal). */
export function balanceEffects(tx: Transaction): Array<{ accountId: string; delta: Cents }> {
  if (tx.status !== "paid") return [];
  const out: Array<{ accountId: string; delta: Cents }> = [];
  switch (tx.type) {
    case "income":
      if (tx.account_id) out.push({ accountId: tx.account_id, delta: tx.amount_cents });
      break;
    case "expense":
      if (tx.account_id) out.push({ accountId: tx.account_id, delta: -tx.amount_cents });
      break;
    case "transfer":
      if (tx.account_id) out.push({ accountId: tx.account_id, delta: -tx.amount_cents });
      if (tx.to_account_id) out.push({ accountId: tx.to_account_id, delta: tx.amount_cents });
      break;
    case "adjustment":
      if (tx.account_id) out.push({ accountId: tx.account_id, delta: tx.amount_cents });
      break;
  }
  return out;
}

export interface AccountBalance {
  accountId: string;
  initial: Cents;
  inflows: Cents;
  outflows: Cents;
  transfersIn: Cents;
  transfersOut: Cents;
  adjustments: Cents;
  balance: Cents;
}

/** Saldo de cada conta até a data informada (inclusive). */
export function accountBalances(accounts: Account[], txs: Transaction[], asOf?: ISODate): Map<string, AccountBalance> {
  const map = new Map<string, AccountBalance>();
  for (const a of accounts) {
    map.set(a.id, {
      accountId: a.id,
      initial: a.initial_balance_cents,
      inflows: 0,
      outflows: 0,
      transfersIn: 0,
      transfersOut: 0,
      adjustments: 0,
      balance: a.initial_balance_cents,
    });
  }
  for (const tx of txs) {
    if (tx.status !== "paid") continue;
    if (asOf && cashDateOf(tx) > asOf) continue;
    for (const { accountId, delta } of balanceEffects(tx)) {
      const b = map.get(accountId);
      if (!b) continue;
      b.balance += delta;
      if (tx.type === "income") b.inflows += delta;
      else if (tx.type === "expense") b.outflows += -delta;
      else if (tx.type === "transfer") {
        if (delta > 0) b.transfersIn += delta;
        else b.transfersOut += -delta;
      } else b.adjustments += delta;
    }
  }
  return map;
}

/** Contas de ativo (tudo que não é cartão de crédito). Limite de cartão nunca é dinheiro disponível. */
export function isAssetAccount(a: Pick<Account, "kind">): boolean {
  return a.kind !== "credit_card";
}

export function consolidatedBalance(accounts: Account[], balances: Map<string, AccountBalance>): Cents {
  return sumCents(accounts.filter(isAssetAccount).map((a) => balances.get(a.id)?.balance ?? 0));
}

export function inMonth(date: ISODate, month: MonthKey): boolean {
  return monthOf(date) === month;
}

export interface MonthSummary {
  month: MonthKey;
  incomeReceived: Cents;
  incomeExpected: Cents;
  expensesPaid: Cents;
  expensesPending: Cents;
  expensesOverdue: Cents;
  /** Aportes (transferências com categoria de reserva/meta) realizados no mês. */
  contributions: Cents;
}

export interface CategoryKindLookup {
  (categoryId: string | null | undefined): "income" | "expense" | "reserve" | "goal" | "transfer" | undefined;
}

/** Resumo do mês pela visão de COMPETÊNCIA. */
export function monthSummary(
  txs: Transaction[],
  month: MonthKey,
  today: ISODate,
  kindOf: CategoryKindLookup = () => undefined,
): MonthSummary {
  const s: MonthSummary = {
    month,
    incomeReceived: 0,
    incomeExpected: 0,
    expensesPaid: 0,
    expensesPending: 0,
    expensesOverdue: 0,
    contributions: 0,
  };
  for (const tx of txs) {
    if (tx.status === "cancelled" || !inMonth(tx.competence_date, month)) continue;
    if (tx.type === "income") {
      if (tx.status === "paid") s.incomeReceived += tx.amount_cents;
      else s.incomeExpected += tx.amount_cents;
    } else if (tx.type === "expense") {
      if (tx.status === "paid") s.expensesPaid += tx.amount_cents;
      else {
        s.expensesPending += tx.amount_cents;
        if (effectiveStatus(tx, today) === "overdue") s.expensesOverdue += tx.amount_cents;
      }
    } else if (tx.type === "transfer") {
      const k = kindOf(tx.category_id);
      if ((k === "reserve" || k === "goal") && tx.status === "paid") s.contributions += tx.amount_cents;
    }
  }
  return s;
}

/** Despesas por categoria (consumo, competência). Pendentes entram como "comprometido". */
export function expensesByCategory(
  txs: Transaction[],
  month: MonthKey,
): Map<string | null, { realized: Cents; committed: Cents }> {
  const map = new Map<string | null, { realized: Cents; committed: Cents }>();
  for (const tx of txs) {
    if (tx.type !== "expense" || tx.status === "cancelled" || !inMonth(tx.competence_date, month)) continue;
    const key = tx.category_id ?? null;
    const cur = map.get(key) ?? { realized: 0, committed: 0 };
    if (tx.status === "paid") cur.realized += tx.amount_cents;
    else cur.committed += tx.amount_cents;
    map.set(key, cur);
  }
  return map;
}

/** Transferências (com categoria) agrupadas por categoria — usado para realizar orçamentos de reserva/metas. */
export function transfersByCategory(txs: Transaction[], month: MonthKey): Map<string, { realized: Cents; committed: Cents }> {
  const map = new Map<string, { realized: Cents; committed: Cents }>();
  for (const tx of txs) {
    if (tx.type !== "transfer" || !tx.category_id || tx.status === "cancelled") continue;
    if (!inMonth(tx.competence_date, month)) continue;
    const cur = map.get(tx.category_id) ?? { realized: 0, committed: 0 };
    if (tx.status === "paid") cur.realized += tx.amount_cents;
    else cur.committed += tx.amount_cents;
    map.set(tx.category_id, cur);
  }
  return map;
}

/** Movimentos em aberto (previstos/pendentes) com data de caixa até `until`, considerando apenas contas de ativo. */
export function openCashFlows(
  txs: Transaction[],
  accounts: Account[],
  from: ISODate | null,
  until: ISODate,
): { inflows: Cents; outflows: Cents } {
  const asset = new Set(accounts.filter(isAssetAccount).map((a) => a.id));
  let inflows = 0;
  let outflows = 0;
  for (const tx of txs) {
    if (!isOpen(tx)) continue;
    const d = cashDateOf(tx);
    if (d > until || (from && d < from)) continue;
    const fromAsset = tx.account_id ? asset.has(tx.account_id) : true;
    const toAsset = tx.to_account_id ? asset.has(tx.to_account_id) : false;
    if (tx.type === "income" && fromAsset) inflows += tx.amount_cents;
    else if (tx.type === "expense" && fromAsset && tx.account_id) outflows += tx.amount_cents;
    else if (tx.type === "expense" && !tx.account_id) outflows += tx.amount_cents;
    else if (tx.type === "transfer") {
      // Transferência entre contas de ativo não muda o consolidado; pagamento de fatura (ativo -> cartão) reduz.
      if (fromAsset && !toAsset) outflows += tx.amount_cents;
      if (!fromAsset && toAsset) inflows += tx.amount_cents;
    } else if (tx.type === "adjustment" && fromAsset) {
      if (tx.amount_cents >= 0) inflows += tx.amount_cents;
      else outflows += -tx.amount_cents;
    }
  }
  return { inflows, outflows };
}

export { monthStart, monthEnd };
