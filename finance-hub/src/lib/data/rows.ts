import type { Account, Category, MemberIncome, SplitRule, Transaction } from "@/lib/finance/types";
import type { PlanSection } from "@/lib/finance/budget";
import type { Frequency } from "@/lib/finance/recurrence";

export type Role = "owner" | "editor" | "viewer";

export interface Member {
  id: string;
  space_id: string;
  user_id: string | null;
  display_name: string;
  email: string | null;
  role: Role;
  share_personal: boolean;
  color: string;
}

export interface AccountRow extends Account {
  institution: string | null;
  purpose: string | null;
  color: string;
  archived: boolean;
}

export interface CategoryRow extends Category {
  color: string;
  icon: string;
  sort_order: number;
  archived: boolean;
  essential: boolean;
}

export interface TransactionRow extends Transaction {
  subcategory_id: string | null;
  payment_method: string | null;
  notes: string | null;
  tags: string[];
  reversal_of: string | null;
  receipt_path: string | null;
  created_at: string;
}

export interface BudgetItemRow {
  id: string;
  month: string;
  category_id: string;
  planned_cents: number;
  section: PlanSection;
  sort_order: number;
  notes: string | null;
}

export interface RecurringRuleRow {
  id: string;
  description: string;
  type: "income" | "expense" | "transfer";
  amount_cents: number;
  is_variable: boolean;
  category_id: string | null;
  account_id: string | null;
  to_account_id: string | null;
  scope: "personal" | "shared";
  owner_member_id: string;
  responsible_member_id: string;
  payment_method: string | null;
  frequency: Frequency;
  day_of_month: number | null;
  start_date: string;
  end_date: string | null;
  autopay: boolean;
  alert_days_before: number;
  adjustment_note: string | null;
  active: boolean;
  is_subscription: boolean;
  cancelled_on: string | null;
  cancel_reason: string | null;
}

export interface GoalRow {
  id: string;
  name: string;
  kind: "goal" | "emergency";
  target_cents: number | null;
  emergency_months: number | null;
  initial_cents: number;
  monthly_cents: number;
  deadline: string | null;
  account_id: string | null;
  category_id: string | null;
  scope: "personal" | "shared";
  owner_member_id: string | null;
  responsible_member_ids: string[];
  color: string;
  notes: string | null;
  archived: boolean;
}

export interface RuleAmountRow {
  id: string;
  rule_id: string;
  effective_from: string;
  amount_cents: number;
  note: string | null;
}

export interface IncomeRow extends Omit<MemberIncome, "effective_from"> {
  id: string;
  /** yyyy-MM-01 no banco; convertido para yyyy-MM. */
  effective_from: string;
}

export interface SplitRuleRow extends Omit<SplitRule, "effective_from"> {
  id: string;
  effective_from: string;
}

export interface ClosingRow {
  id: string;
  month: string;
  snapshot: MonthClosingSnapshot;
  closed_at: string;
  closed_by: string | null;
}

export interface MonthClosingSnapshot {
  rule: { method: SplitRule["method"]; params: Record<string, number> };
  incomes: Record<string, number>;
  sharedExpenses: number;
  shares: Record<string, number>;
  contributed: Record<string, number>;
}

export interface InviteRow {
  id: string;
  member_id: string;
  email: string;
  role: Role;
  token: string;
  status: "pending" | "accepted" | "revoked";
  expires_at: string;
  created_at: string;
}

/** Converte campos bigint que possam vir como string. */
export function num(v: unknown): number {
  if (typeof v === "number") return v;
  if (typeof v === "string" && v !== "") return Number(v);
  return 0;
}
