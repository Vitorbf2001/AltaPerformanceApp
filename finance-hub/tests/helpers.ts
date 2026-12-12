import type { Account, Transaction } from "@/lib/finance/types";

let seq = 0;
export function tx(p: Partial<Transaction> & Pick<Transaction, "type" | "amount_cents">): Transaction {
  seq++;
  const date = p.transaction_date ?? "2026-12-05";
  return {
    id: p.id ?? `t${seq}`,
    status: "paid",
    description: "",
    category_id: null,
    account_id: "conta",
    to_account_id: null,
    scope: "personal",
    owner_member_id: "vitor",
    responsible_member_id: p.responsible_member_id ?? p.owner_member_id ?? "vitor",
    transaction_date: date,
    competence_date: p.competence_date ?? date,
    due_date: null,
    paid_date: p.status && p.status !== "paid" ? null : date,
    ...p,
  };
}

export function account(p: Partial<Account> & Pick<Account, "id">): Account {
  return {
    name: p.id,
    kind: "checking",
    scope: "personal",
    owner_member_id: "vitor",
    initial_balance_cents: 0,
    initial_balance_date: "2026-01-01",
    ...p,
  };
}
