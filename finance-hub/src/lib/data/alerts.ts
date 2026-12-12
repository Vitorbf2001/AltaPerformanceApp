import "server-only";
import { buildAlerts, type AppAlert } from "@/lib/finance/calendar";
import { expensesByCategory } from "@/lib/finance/ledger";
import { formatDateBR, monthOf } from "@/lib/finance/dates";
import { formatBRL, percent } from "@/lib/finance/money";
import type { AppContext } from "./context";
import { loadAccounts, loadAllTransactions, loadBudget, loadCategories, loadRecurringRules, loadRuleAmounts } from "./queries";

/** Alertas dentro do aplicativo (calculados a cada carregamento; nada é armazenado). */
export async function loadAlerts(ctx: AppContext): Promise<AppAlert[]> {
  const month = monthOf(ctx.today);
  const [txs, accounts, rules, amounts, budget, categories] = await Promise.all([
    loadAllTransactions(ctx.space.id),
    loadAccounts(ctx.space.id),
    loadRecurringRules(ctx.space.id),
    loadRuleAmounts(ctx.space.id),
    loadBudget(ctx.space.id, month),
    loadCategories(ctx.space.id),
  ]);
  const history = new Map<string, Array<{ effective_from: string; amount_cents: number }>>();
  for (const a of amounts) history.set(a.rule_id, [...(history.get(a.rule_id) ?? []), { effective_from: a.effective_from, amount_cents: a.amount_cents }]);
  const spent = expensesByCategory(txs, month);
  const catName = new Map(categories.map((c) => [c.id, c]));
  const budgetOver = budget
    .filter((b) => b.planned_cents > 0 && catName.get(b.category_id)?.kind === "expense")
    .map((b) => {
      const s = spent.get(b.category_id);
      return { name: catName.get(b.category_id)!.name, pct: percent((s?.realized ?? 0) + (s?.committed ?? 0), b.planned_cents) };
    })
    .filter((b) => b.pct > 100);
  return buildAlerts({
    today: ctx.today,
    txs,
    cards: accounts.filter((a) => a.kind === "credit_card" && !a.archived),
    rules,
    ruleHistory: history,
    budgetOver,
    formatMoney: formatBRL,
    formatDate: formatDateBR,
  });
}
