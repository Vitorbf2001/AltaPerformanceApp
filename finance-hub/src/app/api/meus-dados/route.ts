import { NextResponse } from "next/server";
import { getAppContext } from "@/lib/data/context";
import { loadAccounts, loadAllTransactions, loadBudgetRange, loadCategories, loadGoals, loadIncomes, loadRecurringRules, loadSplitRules } from "@/lib/data/queries";

/** Portabilidade (LGPD): exporta tudo que o usuário pode ver neste espaço, em JSON. */
export async function GET() {
  const ctx = await getAppContext();
  const [accounts, categories, transactions, incomes, rules, splitRules, budget, goals] = await Promise.all([
    loadAccounts(ctx.space.id),
    loadCategories(ctx.space.id),
    loadAllTransactions(ctx.space.id),
    loadIncomes(ctx.space.id),
    loadRecurringRules(ctx.space.id),
    loadSplitRules(ctx.space.id),
    loadBudgetRange(ctx.space.id, "2000-01", "2100-12"),
    loadGoals(ctx.space.id),
  ]);
  const payload = {
    exported_at: new Date().toISOString(),
    note: "Valores monetários em centavos (amount_cents). Inclui apenas dados que você tem permissão de ver.",
    user: { id: ctx.userId, email: ctx.email },
    space: ctx.space,
    members: ctx.members.map(({ id, display_name, role, share_personal }) => ({ id, display_name, role, share_personal })),
    accounts,
    categories,
    transactions,
    member_incomes: incomes,
    recurring_rules: rules,
    split_rules: splitRules,
    budget_items: budget,
    goals,
  };
  return new NextResponse(JSON.stringify(payload, null, 2), {
    headers: { "Content-Type": "application/json", "Content-Disposition": `attachment; filename="finance-hub-meus-dados.json"`, "Cache-Control": "no-store" },
  });
}
