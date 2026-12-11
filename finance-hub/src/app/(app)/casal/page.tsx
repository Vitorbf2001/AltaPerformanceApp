import type { Metadata } from "next";
import { getAppContext, monthFromParams } from "@/lib/data/context";
import { loadAccounts, loadAllTransactions, loadBudget, loadCategories, loadClosings, loadIncomes, loadSplitRules } from "@/lib/data/queries";
import { coupleMonth, requiredTransfersForAccount } from "@/lib/finance/couple";
import { effectiveAt, incomesForMonth } from "@/lib/finance/split";
import { transfersByCategory } from "@/lib/finance/ledger";
import { addMonthsToMonth } from "@/lib/finance/dates";
import { PageHeader } from "@/components/app/page-header";
import { MonthPicker } from "@/components/app/month-picker";
import { CoupleView } from "./view";

export const metadata: Metadata = { title: "Finanças do Casal" };

export default async function Casal({ searchParams }: { searchParams: Promise<{ mes?: string }> }) {
  const sp = await searchParams;
  const ctx = await getAppContext();
  const month = monthFromParams(sp);
  const [accounts, txs, incomes, rules, closings, budget, categories] = await Promise.all([
    loadAccounts(ctx.space.id),
    loadAllTransactions(ctx.space.id),
    loadIncomes(ctx.space.id),
    loadSplitRules(ctx.space.id),
    loadClosings(ctx.space.id),
    loadBudget(ctx.space.id, month),
    loadCategories(ctx.space.id),
  ]);
  const ids = ctx.members.map((m) => m.id);
  const computeFor = (m: string) => {
    const closing = closings.find((c) => c.month === m);
    // Mês fechado: usa a regra e as rendas congeladas no fechamento.
    const rule = closing ? closing.snapshot.rule : effectiveAt(rules, m);
    const incomeMap = closing ? new Map(Object.entries(closing.snapshot.incomes).map(([k, v]) => [k, Number(v)])) : incomesForMonth(ids, incomes, m);
    return { closing, rule, incomeMap, result: coupleMonth({ month: m, members: ctx.members, accounts, txs, rule, incomes: incomeMap }) };
  };
  const cur = computeFor(month);
  const sharedAccounts = accounts.filter((a) => a.scope === "shared" && a.kind !== "credit_card" && !a.archived);
  const transfers = sharedAccounts
    .map((a) => ({ account: { id: a.id, name: a.name, purpose: a.purpose }, ...requiredTransfersForAccount({ account: a, month, members: ctx.members, txs, rule: cur.rule, incomes: cur.incomeMap }) }))
    .filter((t) => t.total > 0)
    .map((t) => ({ ...t, transferred: Object.fromEntries(t.transferred) }));

  const history = Array.from({ length: 6 }, (_, i) => addMonthsToMonth(month, -i)).map((m) => {
    const c = computeFor(m);
    return { month: m, closed: !!c.closing, shared: c.result.sharedExpenses, rows: c.result.rows.map((r) => ({ memberId: r.memberId, share: r.share.amount, contributed: r.contributed, bps: r.share.weightBps })) };
  });

  const catById = new Map(categories.map((c) => [c.id, c]));
  const goalsTx = transfersByCategory(txs.filter((t) => t.scope === "shared"), month);
  const goals = budget
    .filter((b) => ["reserve", "goal"].includes(catById.get(b.category_id)?.kind ?? ""))
    .map((b) => ({ name: catById.get(b.category_id)!.name, planned: b.planned_cents, done: goalsTx.get(b.category_id)?.realized ?? 0 }));

  const personalAccounts = accounts.filter((a) => a.scope === "personal" && !a.archived && a.kind !== "credit_card").map((a) => ({ id: a.id, owner: a.owner_member_id }));

  return (
    <>
      <PageHeader title="Finanças do Casal" description="Divisão das despesas compartilhadas, prestação de contas e transferências para as contas da casa." actions={<MonthPicker month={month} />} />
      <CoupleView
        month={month}
        members={ctx.members.map((m) => ({ id: m.id, name: m.display_name, hasLogin: !!m.user_id }))}
        rule={cur.rule ? { method: cur.rule.method, params: cur.rule.params } : null}
        ruleSince={cur.closing ? null : (effectiveAt(rules, month)?.effective_from ?? null)}
        closed={cur.closing ? { at: cur.closing.closed_at } : null}
        result={{ ...cur.result, rows: cur.result.rows.map((r) => ({ ...r })) }}
        transfers={transfers}
        history={history}
        goals={goals}
        personalAccounts={personalAccounts}
        isAdmin={ctx.isAdmin}
        canWrite={ctx.canWrite}
      />
    </>
  );
}
