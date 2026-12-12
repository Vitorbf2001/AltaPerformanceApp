import { sumCents, type Cents } from "./money";
import { monthOf, type MonthKey } from "./dates";
import { computeShares, type ShareResult } from "./split";
import type { Account, SplitRule, Transaction } from "./types";

export interface MemberLite {
  id: string;
  display_name: string;
}

export interface CoupleMemberRow {
  memberId: string;
  income: Cents;
  share: ShareResult;
  /** Despesas compartilhadas pagas do próprio bolso + transferências para contas compartilhadas. */
  contributed: Cents;
  /** Positivo = ainda deve contribuir; negativo = contribuiu a mais. */
  pending: Cents;
  /** Renda − cota nas despesas compartilhadas. */
  remainingAfterShare: Cents;
}

export interface CoupleMonth {
  month: MonthKey;
  sharedExpenses: Cents;
  incomeTotal: Cents;
  rows: CoupleMemberRow[];
  /** Quem deve transferir para quem para zerar a conta do mês (apenas 2 pessoas). */
  settlement: { from: string; to: string; amount: Cents } | null;
}

/**
 * Prestação de contas do mês para despesas COMPARTILHADAS.
 * - Uma despesa compartilhada paga a partir de uma conta compartilhada não é contribuição individual
 *   (o dinheiro já foi aportado nessa conta via transferência).
 * - Transferências de conta pessoal para conta compartilhada contam como contribuição.
 */
export function coupleMonth(input: {
  month: MonthKey;
  members: MemberLite[];
  accounts: Account[];
  txs: Transaction[];
  rule: Pick<SplitRule, "method" | "params"> | undefined;
  incomes: Map<string, Cents>;
}): CoupleMonth {
  const { month, members, accounts, txs, rule, incomes } = input;
  const accById = new Map(accounts.map((a) => [a.id, a]));
  const ids = members.map((m) => m.id);
  const shared = txs.filter(
    (t) => t.type === "expense" && t.scope === "shared" && t.status !== "cancelled" && monthOf(t.competence_date) === month,
  );
  const sharedExpenses = sumCents(shared.map((t) => t.amount_cents));
  const shares = computeShares(sharedExpenses, ids, rule, incomes);
  const contributed = new Map<string, Cents>(ids.map((id) => [id, 0]));

  for (const t of shared) {
    if (t.status !== "paid") continue;
    const acc = t.account_id ? accById.get(t.account_id) : undefined;
    const paidFromShared = acc?.scope === "shared";
    if (paidFromShared) continue;
    const payer = acc?.owner_member_id ?? t.responsible_member_id;
    contributed.set(payer, (contributed.get(payer) ?? 0) + t.amount_cents);
  }
  for (const t of txs) {
    if (t.type !== "transfer" || t.status !== "paid" || monthOf(t.competence_date) !== month) continue;
    const from = t.account_id ? accById.get(t.account_id) : undefined;
    const to = t.to_account_id ? accById.get(t.to_account_id) : undefined;
    if (!from || !to || from.scope !== "personal" || to.scope !== "shared" || !from.owner_member_id) continue;
    // Transferências para contas de reserva compartilhadas são aportes em metas, não rateio de despesas.
    if (to.kind === "savings" || to.kind === "investment") continue;
    contributed.set(from.owner_member_id, (contributed.get(from.owner_member_id) ?? 0) + t.amount_cents);
  }

  const rows: CoupleMemberRow[] = shares.map((s) => {
    const c = contributed.get(s.memberId) ?? 0;
    const income = incomes.get(s.memberId) ?? 0;
    return {
      memberId: s.memberId,
      income,
      share: s,
      contributed: c,
      pending: s.amount - c,
      remainingAfterShare: income - s.amount,
    };
  });

  let settlement: CoupleMonth["settlement"] = null;
  if (rows.length === 2) {
    const [a, b] = rows as [CoupleMemberRow, CoupleMemberRow];
    // Considera apenas o que já foi pago: quem pagou acima da cota sobre o pago deve ser reembolsado.
    const paidTotal = a.contributed + b.contributed;
    const paidShares = computeShares(paidTotal, [a.memberId, b.memberId], rule, incomes);
    const diffA = a.contributed - paidShares[0]!.amount;
    if (diffA > 0) settlement = { from: b.memberId, to: a.memberId, amount: diffA };
    else if (diffA < 0) settlement = { from: a.memberId, to: b.memberId, amount: -diffA };
  }

  return {
    month,
    sharedExpenses,
    incomeTotal: sumCents(ids.map((id) => incomes.get(id) ?? 0)),
    rows,
    settlement,
  };
}

/**
 * Quanto cada pessoa precisa transferir para uma conta compartilhada (ex.: "Nubank — Apartamento")
 * para cobrir as obrigações do mês debitadas nela.
 */
export function requiredTransfersForAccount(input: {
  account: Account;
  month: MonthKey;
  members: MemberLite[];
  txs: Transaction[];
  rule: Pick<SplitRule, "method" | "params"> | undefined;
  incomes: Map<string, Cents>;
}): { total: Cents; shares: ShareResult[]; transferred: Map<string, Cents> } {
  const { account, month, members, txs, rule, incomes } = input;
  const total = sumCents(
    txs
      .filter(
        (t) =>
          t.type === "expense" &&
          t.status !== "cancelled" &&
          t.account_id === account.id &&
          monthOf(t.competence_date) === month,
      )
      .map((t) => t.amount_cents),
  );
  const shares = computeShares(total, members.map((m) => m.id), rule, incomes);
  const transferred = new Map<string, Cents>(members.map((m) => [m.id, 0]));
  for (const t of txs) {
    if (t.type !== "transfer" || t.status !== "paid" || t.to_account_id !== account.id) continue;
    if (monthOf(t.competence_date) !== month) continue;
    transferred.set(t.responsible_member_id, (transferred.get(t.responsible_member_id) ?? 0) + t.amount_cents);
  }
  return { total, shares, transferred };
}
