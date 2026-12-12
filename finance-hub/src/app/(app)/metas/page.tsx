import type { Metadata } from "next";
import { getAppContext } from "@/lib/data/context";
import { loadAccounts, loadAllTransactions, loadBudget, loadCategories, loadGoals } from "@/lib/data/queries";
import { essentialMonthlyExpense, goalMovements, goalProgress } from "@/lib/finance/goals";
import { addMonthsToMonth, monthOf, monthsRange } from "@/lib/finance/dates";
import { sumCents } from "@/lib/finance/money";
import { PageHeader } from "@/components/app/page-header";
import { GoalsView } from "./view";

export const metadata: Metadata = { title: "Metas e reservas" };

export default async function Metas() {
  const ctx = await getAppContext();
  const month = monthOf(ctx.today);
  const [goalsAll, accounts, txs, categories, budget] = await Promise.all([
    loadGoals(ctx.space.id),
    loadAccounts(ctx.space.id),
    loadAllTransactions(ctx.space.id),
    loadCategories(ctx.space.id),
    loadBudget(ctx.space.id, month),
  ]);
  const goals = goalsAll.filter((g) =>
    ctx.view === "all" ? true : ctx.view === "shared" ? g.scope === "shared" : g.scope === "personal" && g.owner_member_id === ctx.me.id,
  );
  const essentialIds = new Set(categories.filter((c) => c.kind === "expense" && c.essential).map((c) => c.id));
  const plannedEssential = sumCents(budget.filter((b) => essentialIds.has(b.category_id)).map((b) => b.planned_cents));
  const essential = essentialMonthlyExpense(txs, (id) => !!id && essentialIds.has(id), ctx.today, plannedEssential);
  const acc = new Map(accounts.map((a) => [a.id, a.name]));
  const cat = new Map(categories.map((c) => [c.id, c.name]));
  const months = monthsRange(addMonthsToMonth(month, -11), month);

  const rows = goals.map((g) => {
    const progress = goalProgress(g, txs, ctx.today, essential.value);
    const moves = goalMovements(g, txs);
    // Evolução do saldo da meta no fim de cada mês (somente movimentos pagos)
    const series = months.map((m) => ({
      month: m,
      balance:
        g.initial_cents +
        sumCents(moves.filter((x) => x.status === "paid" && monthOf(x.date) <= m).map((x) => (x.direction === "in" ? x.amount : -x.amount))),
    }));
    return {
      ...g,
      progress,
      series,
      accountName: g.account_id ? (acc.get(g.account_id) ?? "Conta oculta") : null,
      categoryName: g.category_id ? (cat.get(g.category_id) ?? null) : null,
      movements: moves.slice(-20).reverse(),
    };
  });

  return (
    <>
      <PageHeader
        title="Metas e reservas"
        description="Aportes são transferências para a conta da meta: não são consumo e continuam no patrimônio, mesmo sem estar disponíveis para gastos do mês."
      />
      <GoalsView
        goals={rows}
        essential={essential}
        goalAccounts={accounts.filter((a) => a.kind !== "credit_card" && !a.archived).map((a) => ({ id: a.id, name: a.name }))}
        goalCategories={categories.filter((c) => (c.kind === "reserve" || c.kind === "goal") && !c.archived).map((c) => ({ id: c.id, name: c.name, kind: c.kind }))}
        hasEmergency={goalsAll.some((g) => g.kind === "emergency" && !g.archived)}
      />
    </>
  );
}
