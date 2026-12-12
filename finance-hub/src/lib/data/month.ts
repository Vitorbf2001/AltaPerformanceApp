import "server-only";
import { accountBalances, consolidatedBalance, expensesByCategory, isAssetAccount, monthSummary, transfersByCategory } from "@/lib/finance/ledger";
import { categoryBudgetRow, planSummary, type CategoryBudgetRow, type PlanSection } from "@/lib/finance/budget";
import { forecastMonth } from "@/lib/finance/forecast";
import { incomesForMonth } from "@/lib/finance/split";
import { addMonthsToMonth, monthOf, monthProgress, monthsRange, type MonthKey } from "@/lib/finance/dates";
import { percent, sumCents } from "@/lib/finance/money";
import type { AppContext } from "./context";
import { filterAccountsByView, filterTxByView, loadAccounts, loadAllTransactions, loadBudget, loadBudgetRange, loadCategories, loadIncomes } from "./queries";
import type { AccountRow, CategoryRow, TransactionRow } from "./rows";

export interface BudgetLine extends CategoryBudgetRow {
  itemId: string | null;
  category: CategoryRow;
  section: PlanSection;
  sortOrder: number;
  avg3: number | null;
  prevMonth: number;
}

/**
 * Monta todos os números de um mês para a visão escolhida.
 * Orçamento (planejado) e movimentações (realizado) ficam sempre separados.
 */
export interface MonthFilters {
  memberId?: string;
  accountId?: string;
  categoryId?: string;
}

export async function buildMonth(ctx: AppContext, month: MonthKey, filters: MonthFilters = {}) {
  const [accountsAll, categories, txAll, budget, incomes, budgetHist] = await Promise.all([
    loadAccounts(ctx.space.id),
    loadCategories(ctx.space.id),
    loadAllTransactions(ctx.space.id),
    loadBudget(ctx.space.id, month),
    loadIncomes(ctx.space.id),
    loadBudgetRange(ctx.space.id, addMonthsToMonth(month, -11), month),
  ]);
  const view = ctx.view;
  const txs = filterTxByView(txAll, view, ctx).filter(
    (t) =>
      (!filters.memberId || t.responsible_member_id === filters.memberId) &&
      (!filters.accountId || t.account_id === filters.accountId || t.to_account_id === filters.accountId) &&
      (!filters.categoryId || t.category_id === filters.categoryId),
  );
  const filtered = !!(filters.memberId || filters.accountId || filters.categoryId);
  const accounts = filterAccountsByView(accountsAll, view, ctx).filter((a) => !filters.accountId || a.id === filters.accountId);
  const catById = new Map(categories.map((c) => [c.id, c]));
  const kindOf = (id: string | null | undefined) => (id ? catById.get(id)?.kind : undefined);

  // Saldos usam TODAS as transações visíveis (uma transferência de conta pessoal para compartilhada
  // precisa afetar as duas contas), mas apenas as contas da visão.
  const balances = accountBalances(accountsAll, txAll, ctx.today);
  const balancesEnd = accountBalances(accountsAll, txAll);
  const summary = monthSummary(txs, month, ctx.today, kindOf);

  // Renda planejada (histórico preservado por mês). Na visão individual: só a minha.
  const memberIds = view === "me" ? [ctx.me.id] : ctx.members.map((m) => m.id);
  const incomeMap = incomesForMonth(memberIds, incomes, month);
  const plannedIncome = sumCents(incomeMap.values());

  // Orçamento é do espaço (compartilhado). Na visão individual mostramos o orçamento como referência.
  const byCat = expensesByCategory(txs, month);
  const transfersCat = transfersByCategory(txs, month);
  const prev = addMonthsToMonth(month, -1);
  const byCatPrev = expensesByCategory(txs, prev);
  const last3 = [1, 2, 3].map((i) => expensesByCategory(txs, addMonthsToMonth(month, -i)));

  const lines: BudgetLine[] = budget
    .map((b): BudgetLine | null => {
      const category = catById.get(b.category_id);
      if (!category) return null;
      const isSaving = category.kind === "reserve" || category.kind === "goal";
      const real = isSaving ? transfersCat.get(category.id) : byCat.get(category.id);
      const row = categoryBudgetRow(b.planned_cents, real?.realized ?? 0, real?.committed ?? 0);
      const hist = last3.map((m) => (isSaving ? 0 : (m.get(category.id)?.realized ?? 0) + (m.get(category.id)?.committed ?? 0)));
      return {
        ...row,
        itemId: b.id,
        category,
        section: b.section,
        sortOrder: b.sort_order,
        avg3: isSaving ? null : Math.round(sumCents(hist) / 3),
        prevMonth: isSaving ? 0 : (byCatPrev.get(category.id)?.realized ?? 0) + (byCatPrev.get(category.id)?.committed ?? 0),
      };
    })
    .filter((l): l is BudgetLine => l !== null);

  // Gastos sem orçamento definido também aparecem (como "não planejado").
  for (const [catId, v] of byCat) {
    if (catId && lines.some((l) => l.category.id === catId)) continue;
    const category = catId ? catById.get(catId) : undefined;
    lines.push({
      ...categoryBudgetRow(0, v.realized, v.committed),
      itemId: null,
      category: category ?? ({ id: "none", name: "Sem categoria", kind: "expense", nature: "variable", color: "#94a3b8", icon: "circle", sort_order: 999, archived: false, essential: false, parent_id: null } as CategoryRow),
      section: "expenses",
      sortOrder: 999,
      avg3: null,
      prevMonth: 0,
    });
  }

  const plan = planSummary(
    plannedIncome,
    budget.map((b) => ({ categoryId: b.category_id, kind: catById.get(b.category_id)?.kind ?? "expense", section: b.section, planned: b.planned_cents })),
  );

  const consumption = lines.filter((l) => l.category.kind === "expense");
  const savings = lines.filter((l) => l.category.kind === "reserve" || l.category.kind === "goal");
  const plannedConsumption = sumCents(consumption.map((l) => l.planned));
  const usedConsumption = sumCents(consumption.map((l) => l.realized + l.committed));
  const remainingBudget = sumCents(consumption.map((l) => Math.max(l.available, 0)));
  const remainingVariable = sumCents(consumption.filter((l) => l.category.nature === "variable").map((l) => Math.max(l.available, 0)));
  const pendingContributions = sumCents(savings.map((l) => Math.max(l.planned - l.realized - l.committed, 0)));
  const reservedTotal = sumCents(savings.map((l) => l.realized));

  const isCurrentOrFuture = month >= monthOf(ctx.today);
  const forecast = forecastMonth({
    accounts,
    txs: txAll.filter((t) => accounts.some((a) => a.id === t.account_id || a.id === t.to_account_id) || (!t.account_id && txs.includes(t))),
    today: ctx.today,
    month: isCurrentOrFuture ? month : monthOf(ctx.today),
    remainingVariableBudget: isCurrentOrFuture ? remainingVariable : 0,
    pendingContributions: isCurrentOrFuture ? pendingContributions : 0,
  });

  const expectedIncomeTotal = summary.incomeReceived + summary.incomeExpected;
  const incomeBase = Math.max(expectedIncomeTotal, plannedIncome);
  const projectedSpending = summary.expensesPaid + summary.expensesPending + remainingVariable;
  const projectedSavings = incomeBase - projectedSpending;

  return {
    month,
    filtered,
    accountsAll,
    accounts,
    categories,
    catById,
    txAll,
    txs,
    balances,
    balancesEnd,
    consolidated: consolidatedBalance(accounts, balances),
    summary,
    plannedIncome,
    incomeMap,
    incomes,
    plan,
    lines: lines.sort((a, b) => a.sortOrder - b.sortOrder),
    budgetHist,
    plannedConsumption,
    usedConsumption,
    usedPct: percent(usedConsumption, plannedConsumption),
    remainingBudget,
    remainingVariable,
    pendingContributions,
    reservedTotal,
    forecast,
    projectedSavings,
    incomeBase,
    progress: monthProgress(month, ctx.today),
  };
}

export type MonthData = Awaited<ReturnType<typeof buildMonth>>;

/** Série dos últimos N meses (competência), para gráficos e relatórios. */
export function monthlySeries(
  txs: TransactionRow[],
  balanceTxs: TransactionRow[],
  accounts: AccountRow[],
  categories: CategoryRow[],
  to: MonthKey,
  count: number,
  today: string,
) {
  const kind = new Map(categories.map((c) => [c.id, c]));
  const months = monthsRange(addMonthsToMonth(to, -(count - 1)), to);
  const assetIds = new Set(accounts.filter(isAssetAccount).map((a) => a.id));
  return months.map((m) => {
    const s = monthSummary(txs, m, today, (id) => (id ? kind.get(id)?.kind : undefined));
    let fixed = 0;
    let variable = 0;
    for (const t of txs) {
      if (t.type !== "expense" || t.status === "cancelled" || monthOf(t.competence_date) !== m) continue;
      if (t.category_id && kind.get(t.category_id)?.nature === "fixed") fixed += t.amount_cents;
      else variable += t.amount_cents;
    }
    // Saldo no fim do mês (contas de ativo da visão)
    const endBal = accountBalances(
      accounts.filter((a) => assetIds.has(a.id)),
      balanceTxs,
      m < monthOf(today) ? `${m}-31` : today,
    );
    return {
      month: m,
      income: s.incomeReceived + s.incomeExpected,
      incomeReceived: s.incomeReceived,
      expenses: s.expensesPaid + s.expensesPending,
      contributions: s.contributions,
      fixed,
      variable,
      balance: sumCents([...endBal.values()].map((b) => b.balance)),
      complete: m < monthOf(today),
    };
  });
}
