import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { addMonthsToMonth, monthEnd, monthStart, type MonthKey } from "@/lib/finance/dates";
import type { AppContext, ViewMode } from "./context";
import {
  num,
  type AccountRow,
  type BudgetItemRow,
  type CategoryRow,
  type GoalRow,
  type ClosingRow,
  type IncomeRow,
  type InviteRow,
  type RecurringRuleRow,
  type RuleAmountRow,
  type SplitRuleRow,
  type TransactionRow,
} from "./rows";

const PAGE = 1000;

/** PostgREST limita a 1000 linhas por requisição: busca todas as páginas. */
async function fetchAll<T>(
  build: (from: number, to: number) => PromiseLike<{ data: unknown[] | null; error: { message: string } | null }>,
): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await build(from, from + PAGE - 1);
    if (error) throw new Error(error.message);
    out.push(...((data ?? []) as T[]));
    if (!data || data.length < PAGE) break;
  }
  return out;
}

const TX_COLUMNS =
  "id, type, status, amount_cents, description, category_id, subcategory_id, account_id, to_account_id, scope, owner_member_id, responsible_member_id, payment_method, transaction_date, competence_date, due_date, paid_date, notes, tags, recurring_rule_id, occurrence_date, installment_group_id, installment_number, installment_total, reversal_of, receipt_path, goal_id, created_at";

function mapTx(r: Record<string, unknown>): TransactionRow {
  return { ...(r as unknown as TransactionRow), amount_cents: num(r.amount_cents), tags: (r.tags as string[]) ?? [] };
}

export const loadAccounts = cache(async (spaceId: string): Promise<AccountRow[]> => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("accounts")
    .select(
      "id, name, institution, kind, scope, owner_member_id, purpose, initial_balance_cents, initial_balance_date, credit_limit_cents, closing_day, due_day, color, archived",
    )
    .eq("space_id", spaceId)
    .order("scope", { ascending: false })
    .order("name");
  if (error) throw new Error(error.message);
  return (data ?? []).map((a) => ({
    ...(a as unknown as AccountRow),
    initial_balance_cents: num(a.initial_balance_cents),
    credit_limit_cents: a.credit_limit_cents === null ? null : num(a.credit_limit_cents),
  }));
});

export const loadCategories = cache(async (spaceId: string): Promise<CategoryRow[]> => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("categories")
    .select("id, name, kind, nature, essential, parent_id, color, icon, sort_order, archived")
    .eq("space_id", spaceId)
    .order("sort_order")
    .order("name");
  if (error) throw new Error(error.message);
  return (data ?? []) as CategoryRow[];
});

/** Todas as transações visíveis (RLS) do espaço. Necessário para saldos corretos desde o saldo inicial. */
export const loadAllTransactions = cache(async (spaceId: string): Promise<TransactionRow[]> => {
  const supabase = await createClient();
  const rows = await fetchAll<Record<string, unknown>>((from, to) =>
    supabase.from("transactions").select(TX_COLUMNS).eq("space_id", spaceId).order("transaction_date", { ascending: false }).order("created_at", { ascending: false }).range(from, to),
  );
  return rows.map(mapTx);
});

export const loadBudget = cache(async (spaceId: string, month: MonthKey): Promise<BudgetItemRow[]> => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("budget_items")
    .select("id, month, category_id, planned_cents, section, sort_order, notes")
    .eq("space_id", spaceId)
    .eq("month", monthStart(month))
    .order("sort_order");
  if (error) throw new Error(error.message);
  return (data ?? []).map((b) => ({ ...(b as BudgetItemRow), planned_cents: num(b.planned_cents) }));
});

/** Orçamentos de um intervalo de meses (para planejado x realizado). */
export const loadBudgetRange = cache(async (spaceId: string, from: MonthKey, to: MonthKey): Promise<BudgetItemRow[]> => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("budget_items")
    .select("id, month, category_id, planned_cents, section, sort_order, notes")
    .eq("space_id", spaceId)
    .gte("month", monthStart(from))
    .lte("month", monthEnd(to));
  if (error) throw new Error(error.message);
  return (data ?? []).map((b) => ({ ...(b as BudgetItemRow), planned_cents: num(b.planned_cents) }));
});

export const loadIncomes = cache(async (spaceId: string): Promise<IncomeRow[]> => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("member_incomes")
    .select("id, member_id, effective_from, amount_cents")
    .eq("space_id", spaceId)
    .order("effective_from");
  if (error) throw new Error(error.message);
  return (data ?? []).map((i) => ({
    ...(i as IncomeRow),
    amount_cents: num(i.amount_cents),
    effective_from: String(i.effective_from).slice(0, 7),
  }));
});

export const loadSplitRules = cache(async (spaceId: string): Promise<SplitRuleRow[]> => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("split_rules")
    .select("id, method, params, effective_from")
    .eq("space_id", spaceId)
    .order("effective_from");
  if (error) throw new Error(error.message);
  return (data ?? []).map((r) => ({ ...(r as SplitRuleRow), effective_from: String(r.effective_from).slice(0, 7) }));
});

export const loadClosings = cache(async (spaceId: string): Promise<ClosingRow[]> => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("month_closings")
    .select("id, month, snapshot, closed_at, closed_by")
    .eq("space_id", spaceId)
    .order("month", { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []).map((c) => ({ ...(c as ClosingRow), month: String(c.month).slice(0, 7) }));
});

export const loadRecurringRules = cache(async (spaceId: string): Promise<RecurringRuleRow[]> => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("recurring_rules")
    .select(
      "id, description, type, amount_cents, is_variable, category_id, account_id, to_account_id, scope, owner_member_id, responsible_member_id, payment_method, frequency, day_of_month, start_date, end_date, autopay, alert_days_before, adjustment_note, active, is_subscription, cancelled_on, cancel_reason",
    )
    .eq("space_id", spaceId)
    .order("active", { ascending: false })
    .order("description");
  if (error) throw new Error(error.message);
  return (data ?? []).map((r) => ({ ...(r as RecurringRuleRow), amount_cents: num(r.amount_cents) }));
});

export const loadRuleAmounts = cache(async (spaceId: string): Promise<RuleAmountRow[]> => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("recurring_rule_amounts")
    .select("id, rule_id, effective_from, amount_cents, note")
    .eq("space_id", spaceId)
    .order("effective_from", { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []).map((r) => ({ ...(r as RuleAmountRow), amount_cents: num(r.amount_cents) }));
});

export const loadGoals = cache(async (spaceId: string): Promise<GoalRow[]> => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("goals")
    .select("id, name, kind, target_cents, emergency_months, initial_cents, monthly_cents, deadline, account_id, category_id, scope, owner_member_id, responsible_member_ids, color, notes, archived")
    .eq("space_id", spaceId)
    .order("kind", { ascending: false })
    .order("name");
  if (error) throw new Error(error.message);
  return (data ?? []).map((g) => ({
    ...(g as GoalRow),
    target_cents: g.target_cents === null ? null : num(g.target_cents),
    emergency_months: g.emergency_months === null ? null : Number(g.emergency_months),
    initial_cents: num(g.initial_cents),
    monthly_cents: num(g.monthly_cents),
  }));
});

export const loadInvites = cache(async (spaceId: string): Promise<InviteRow[]> => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("space_invites")
    .select("id, member_id, email, role, token, status, expires_at, created_at")
    .eq("space_id", spaceId)
    .order("created_at", { ascending: false });
  if (error) return []; // não-admin não lê convites (RLS)
  return (data ?? []) as InviteRow[];
});

export interface AuditEntry {
  id: number;
  table_name: string;
  action: string;
  at: string;
  actor: string | null;
  old_data: Record<string, unknown> | null;
  new_data: Record<string, unknown> | null;
}

export async function loadAudit(spaceId: string, limit = 50): Promise<AuditEntry[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("audit_log")
    .select("id, table_name, action, at, actor, old_data, new_data")
    .eq("space_id", spaceId)
    .order("at", { ascending: false })
    .limit(limit);
  if (error) throw new Error(error.message);
  return (data ?? []) as AuditEntry[];
}

// ---------- Filtros de visão -------------------------------------------

export function filterTxByView(txs: TransactionRow[], view: ViewMode, ctx: Pick<AppContext, "me">): TransactionRow[] {
  if (view === "all") return txs;
  if (view === "shared") return txs.filter((t) => t.scope === "shared");
  return txs.filter((t) => t.scope === "personal" && t.owner_member_id === ctx.me.id);
}

export function filterAccountsByView(accounts: AccountRow[], view: ViewMode, ctx: Pick<AppContext, "me">): AccountRow[] {
  if (view === "all") return accounts;
  if (view === "shared") return accounts.filter((a) => a.scope === "shared");
  return accounts.filter((a) => a.scope === "personal" && a.owner_member_id === ctx.me.id);
}

export function last12(month: MonthKey): { from: MonthKey; to: MonthKey } {
  return { from: addMonthsToMonth(month, -11), to: month };
}

export interface ImportRow {
  id: string;
  account_id: string | null;
  file_name: string;
  format: "csv" | "ofx";
  total_rows: number;
  imported_rows: number;
  skipped_duplicates: number;
  skipped_other: number;
  created_at: string;
}

export const loadImports = cache(async (spaceId: string): Promise<ImportRow[]> => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("imports")
    .select("id, account_id, file_name, format, total_rows, imported_rows, skipped_duplicates, skipped_other, created_at")
    .eq("space_id", spaceId)
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) throw new Error(error.message);
  return (data ?? []) as ImportRow[];
});

/** Impressões digitais já importadas (visíveis ao usuário), para marcar linhas repetidas na prévia. */
export const loadImportFingerprints = cache(async (spaceId: string): Promise<string[]> => {
  const supabase = await createClient();
  const { data, error } = await supabase.from("transactions").select("import_fingerprint").eq("space_id", spaceId).not("import_fingerprint", "is", null).limit(20000);
  if (error) throw new Error(error.message);
  return (data ?? []).map((r) => r.import_fingerprint as string);
});
