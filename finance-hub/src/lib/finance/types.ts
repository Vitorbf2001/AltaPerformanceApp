import type { Cents } from "./money";
import type { ISODate, MonthKey } from "./dates";

export type TxType = "income" | "expense" | "transfer" | "adjustment";
/** Status armazenado. "vencido" (overdue) é DERIVADO: pendente/previsto com vencimento no passado. */
export type TxStatus = "planned" | "pending" | "paid" | "cancelled";
export type EffectiveStatus = TxStatus | "overdue";
export type Scope = "personal" | "shared";
export type AccountKind = "checking" | "savings" | "cash" | "investment" | "credit_card" | "other";
/**
 * Natureza da categoria — define como ela entra nos relatórios:
 * - income: receita
 * - expense: consumo (única natureza somada como "despesa")
 * - reserve / goal: aportes (patrimônio, NUNCA consumo)
 * - transfer: movimentação interna (nunca receita nem despesa)
 */
export type CategoryKind = "income" | "expense" | "reserve" | "goal" | "transfer";
export type CategoryNature = "fixed" | "variable";
export type SplitMethod = "equal" | "income_proportional" | "custom_percent" | "fixed_amount";

export interface Account {
  id: string;
  name: string;
  kind: AccountKind;
  scope: Scope;
  owner_member_id: string | null;
  initial_balance_cents: Cents;
  initial_balance_date: ISODate;
  credit_limit_cents?: Cents | null;
  closing_day?: number | null;
  due_day?: number | null;
  archived?: boolean;
}

export interface Category {
  id: string;
  name: string;
  kind: CategoryKind;
  nature: CategoryNature;
  essential?: boolean;
  parent_id?: string | null;
}

export interface Transaction {
  id: string;
  type: TxType;
  status: TxStatus;
  amount_cents: Cents;
  description: string;
  category_id: string | null;
  account_id: string | null;
  to_account_id?: string | null;
  scope: Scope;
  owner_member_id: string;
  responsible_member_id: string;
  transaction_date: ISODate;
  competence_date: ISODate;
  due_date?: ISODate | null;
  paid_date?: ISODate | null;
  recurring_rule_id?: string | null;
  occurrence_date?: ISODate | null;
  installment_group_id?: string | null;
  installment_number?: number | null;
  installment_total?: number | null;
  goal_id?: string | null;
}

export interface MemberIncome {
  member_id: string;
  amount_cents: Cents;
  effective_from: MonthKey;
}

export interface SplitRule {
  method: SplitMethod;
  effective_from: MonthKey;
  /** custom_percent: {memberId: percentual em pontos-base (5000 = 50%)}; fixed_amount: {memberId: centavos} */
  params: Record<string, number>;
}

export interface BudgetItem {
  category_id: string;
  planned_cents: Cents;
}
