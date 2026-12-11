import type { Metadata } from "next";
import { getAppContext, monthFromParams } from "@/lib/data/context";
import { filterAccountsByView, filterTxByView, loadAccounts, loadAllTransactions, loadGoals, loadRecurringRules, loadRuleAmounts } from "@/lib/data/queries";
import { inView } from "@/lib/data/scope";
import { toTxLite } from "@/lib/data/draft";
import { calendarEvents } from "@/lib/finance/calendar";
import { monthOf } from "@/lib/finance/dates";
import { sumCents } from "@/lib/finance/money";
import { PageHeader } from "@/components/app/page-header";
import { MonthPicker } from "@/components/app/month-picker";
import { CalendarView } from "./view";

export const metadata: Metadata = { title: "Calendário financeiro" };

export default async function Calendario({ searchParams }: { searchParams: Promise<{ mes?: string }> }) {
  const sp = await searchParams;
  const ctx = await getAppContext();
  const month = monthFromParams(sp);
  const [all, accountsAll, rules, amounts, goalsAll] = await Promise.all([
    loadAllTransactions(ctx.space.id),
    loadAccounts(ctx.space.id),
    loadRecurringRules(ctx.space.id),
    loadRuleAmounts(ctx.space.id),
    loadGoals(ctx.space.id),
  ]);
  const txs = filterTxByView(all, ctx.view, ctx);
  const cards = filterAccountsByView(accountsAll, ctx.view, ctx).filter((a) => a.kind === "credit_card" && !a.archived);
  const history = new Map<string, Array<{ effective_from: string; amount_cents: number }>>();
  for (const a of amounts) history.set(a.rule_id, [...(history.get(a.rule_id) ?? []), { effective_from: a.effective_from, amount_cents: a.amount_cents }]);
  const goals = inView(goalsAll, ctx).filter((g) => !g.archived);
  const accName = new Map(accountsAll.map((a) => [a.id, a.name]));
  // Faturas usam TODAS as transações do cartão (compras de qualquer pessoa entram na fatura).
  const cardTx = all.filter((t) => cards.some((c) => c.id === t.account_id || c.id === t.to_account_id));
  const events = calendarEvents({
    month,
    today: ctx.today,
    txs: [...txs, ...cardTx.filter((t) => !txs.includes(t))],
    cards,
    rules: inView(rules, ctx),
    ruleHistory: history,
    goals,
    describeAccount: (id) => (id ? accName.get(id) : undefined),
  });
  const txById = new Map(all.map((t) => [t.id, t]));
  // Aportes planejados do mês (metas com aporte mensal): sem data fixa, comparados ao realizado no mês.
  const contributions = goals
    .filter((g) => g.monthly_cents > 0)
    .map((g) => ({
      id: g.id,
      name: g.name,
      planned: g.monthly_cents,
      done: sumCents(
        all
          .filter((t) => t.goal_id === g.id && t.status !== "cancelled" && t.to_account_id === g.account_id && monthOf(t.paid_date ?? t.transaction_date) === month)
          .map((t) => t.amount_cents),
      ),
    }));

  return (
    <>
      <PageHeader
        title="Calendário financeiro"
        description="Contas a vencer e vencidas, recebimentos, fechamento e vencimento de cartões, assinaturas e metas."
        actions={<MonthPicker month={month} />}
      />
      <CalendarView
        month={month}
        events={events.map((e) => ({ ...e, tx: e.txId && txById.has(e.txId) ? toTxLite(txById.get(e.txId)!) : null }))}
        contributions={contributions}
      />
    </>
  );
}
