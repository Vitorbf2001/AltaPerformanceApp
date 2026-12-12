import "server-only";
import { addMonthsToMonth, monthEnd, monthOf, monthStart, monthsRange, type MonthKey } from "@/lib/finance/dates";
import { invoiceFor } from "@/lib/finance/creditCard";
import { goalProgress } from "@/lib/finance/goals";
import { cashDateOf, isAssetAccount } from "@/lib/finance/ledger";
import { sumCents } from "@/lib/finance/money";
import type { MonthBase, ProjectionStart } from "@/lib/finance/projection";
import { amountAt, occurrencesBetween } from "@/lib/finance/recurrence";
import { incomesForMonth } from "@/lib/finance/split";
import type { AppContext } from "./context";
import { buildMonth } from "./month";
import { filterTxByView, loadBudgetRange, loadGoals, loadRecurringRules, loadRuleAmounts } from "./queries";
import { inView } from "./scope";

export const PROJECTION_MONTHS = 12;

/**
 * Monta a base da projeção de caixa dos próximos 12 meses para a visão atual.
 * - Mês atual: vem da previsão detalhada do mês (saldo real + pendências + faturas + orçamento variável).
 * - Meses futuros: renda planejada vigente, orçamento do mês (ou o último definido),
 *   e compromissos já conhecidos — lançamentos previstos, recorrências ainda não geradas,
 *   parcelas e compras no cartão (no mês de vencimento da fatura).
 * Para cada categoria vale o maior entre planejado e conhecido, evitando soma dupla.
 */
export async function buildProjection(ctx: AppContext) {
  const current = monthOf(ctx.today);
  const last = addMonthsToMonth(current, PROJECTION_MONTHS);
  const [d, budgetAll, rulesAll, amounts, goalsAll] = await Promise.all([
    buildMonth(ctx, current),
    loadBudgetRange(ctx.space.id, addMonthsToMonth(current, -24), last),
    loadRecurringRules(ctx.space.id),
    loadRuleAmounts(ctx.space.id),
    loadGoals(ctx.space.id),
  ]);
  const accountById = new Map(d.accountsAll.map((a) => [a.id, a]));
  const viewAccountIds = new Set(d.accounts.map((a) => a.id));
  const kindOf = (id: string | null | undefined) => (id ? d.catById.get(id)?.kind : undefined);
  const txs = filterTxByView(d.txAll, ctx.view, ctx);
  const rules = inView(rulesAll, ctx).filter((r) => r.active && !r.cancelled_on);
  const history = new Map<string, Array<{ effective_from: string; amount_cents: number }>>();
  for (const a of amounts) history.set(a.rule_id, [...(history.get(a.rule_id) ?? []), { effective_from: a.effective_from, amount_cents: a.amount_cents }]);

  // Orçamento por mês (o mais recente definido vale para os meses seguintes sem orçamento).
  const budgetByMonth = new Map<MonthKey, typeof budgetAll>();
  for (const b of budgetAll) budgetByMonth.set(b.month, [...(budgetByMonth.get(b.month) ?? []), b]);
  const budgetMonths = [...budgetByMonth.keys()].sort();
  const budgetFor = (m: MonthKey) => {
    const key = budgetMonths.filter((x) => x <= m).at(-1);
    return { items: key ? budgetByMonth.get(key)! : [], source: key ?? null };
  };

  const memberIds = ctx.view === "me" ? [ctx.me.id] : ctx.members.map((m) => m.id);
  const months = monthsRange(addMonthsToMonth(current, 1), last);
  const bases = new Map<MonthKey, MonthBase>(
    months.map((m) => {
      const { items } = budgetFor(m);
      const categories: MonthBase["categories"] = {};
      let contributions = 0;
      for (const b of items) {
        const k = kindOf(b.category_id);
        if (k === "expense") categories[b.category_id] = { planned: b.planned_cents, known: 0 };
        else if (k === "reserve" || k === "goal") contributions += b.planned_cents;
      }
      return [
        m,
        {
          month: m,
          incomes: Object.fromEntries(incomesForMonth(memberIds, d.incomes, m)),
          knownIncome: 0,
          categories,
          otherExpenses: 0,
          contributions,
        },
      ];
    }),
  );
  // Sem aportes no orçamento: usa os aportes mensais das metas ativas.
  const goals = inView(goalsAll, ctx).filter((g) => !g.archived);
  const goalMonthly = sumCents(goals.map((g) => g.monthly_cents));
  for (const b of bases.values()) if (b.contributions === 0) b.contributions = goalMonthly;

  const addExpense = (m: MonthKey, categoryId: string | null, amount: number) => {
    const b = bases.get(m);
    if (!b || amount <= 0) return;
    if (categoryId && kindOf(categoryId) === "expense") {
      const c = (b.categories[categoryId] ??= { planned: 0, known: 0 });
      c.known += amount;
    } else b.otherExpenses += amount;
  };
  const cashMonth = (accountId: string | null, date: string): MonthKey | null => {
    const acc = accountId ? accountById.get(accountId) : undefined;
    if (acc?.kind === "credit_card") {
      if (!acc.closing_day || !acc.due_day) return null;
      return invoiceFor(date, acc.closing_day, acc.due_day).month;
    }
    return monthOf(date);
  };
  const inScope = (accountId: string | null) => !accountId || viewAccountIds.has(accountId);
  const afterCurrent = monthEnd(current);

  // 1) Lançamentos em aberto (despesas e receitas) com caixa nos meses futuros.
  for (const t of txs) {
    if (t.status === "cancelled" || !inScope(t.account_id)) continue;
    const isCard = accountById.get(t.account_id ?? "")?.kind === "credit_card";
    if (t.type === "expense") {
      // Compra no cartão: entra na fatura (pagas ou não, a fatura futura ainda vai sair do caixa).
      if (isCard) {
        const m = cashMonth(t.account_id, t.transaction_date);
        if (m && m > current) addExpense(m, t.category_id, t.amount_cents);
      } else if (t.status !== "paid" && cashDateOf(t) > afterCurrent) addExpense(monthOf(cashDateOf(t)), t.category_id, t.amount_cents);
    } else if (t.type === "income" && t.status !== "paid" && cashDateOf(t) > afterCurrent) {
      const b = bases.get(monthOf(cashDateOf(t)));
      if (b) b.knownIncome += t.amount_cents;
    }
  }

  // 2) Recorrências ainda não lançadas.
  for (const r of rules) {
    if (r.type === "transfer" || !inScope(r.account_id)) continue;
    const generated = new Set(txs.filter((t) => t.recurring_rule_id === r.id).map((t) => t.occurrence_date ?? t.transaction_date));
    for (const date of occurrencesBetween(r, monthStart(current), monthEnd(last))) {
      if (generated.has(date)) continue;
      const amount = amountAt(history.get(r.id) ?? [], date, r.amount_cents);
      if (r.type === "income") {
        const b = bases.get(monthOf(date));
        if (b) b.knownIncome += amount;
      } else {
        const m = cashMonth(r.account_id, date);
        if (m) addExpense(m, r.category_id, amount);
      }
    }
  }

  // Ponto de partida: previsão do mês atual.
  const assetAccounts = d.accounts.filter(isAssetAccount);
  const reserved = sumCents(
    goals.filter((g) => g.account_id && assetAccounts.some((a) => a.id === g.account_id)).map((g) => goalProgress(g, d.txAll, ctx.today).current),
  );
  const start: ProjectionStart = {
    balance: d.forecast.currentBalance,
    reserved: Math.min(reserved, Math.max(d.forecast.currentBalance, 0)),
    currentMonth: { month: current, endBalance: d.forecast.projectedBeforeContributions, pendingContributions: d.forecast.pendingContributions },
  };

  const usedCategoryIds = new Set(months.flatMap((m) => Object.keys(bases.get(m)!.categories)));
  const currentBudget = budgetFor(addMonthsToMonth(current, 1)).items;
  return {
    start,
    bases: months.map((m) => bases.get(m)!),
    budgetSource: budgetFor(addMonthsToMonth(current, 1)).source,
    categories: d.categories
      .filter((c) => c.kind === "expense" && (usedCategoryIds.has(c.id) || !c.archived))
      .map((c) => ({ id: c.id, name: c.name, planned: currentBudget.find((b) => b.category_id === c.id)?.planned_cents ?? 0 })),
    members: ctx.members.filter((m) => memberIds.includes(m.id)).map((m) => ({ id: m.id, name: m.display_name, income: d.incomeMap.get(m.id) ?? 0 })),
    goalMonthly,
    forecast: d.forecast,
    /** Renda planejada do mês ainda não distribuída no orçamento (negativo = plano estoura a renda). */
    unallocated: d.plan.unallocated,
  };
}

export type ProjectionData = Awaited<ReturnType<typeof buildProjection>>;
