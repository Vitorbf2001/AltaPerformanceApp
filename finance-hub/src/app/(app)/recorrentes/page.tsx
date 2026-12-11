import type { Metadata } from "next";
import { getAppContext, monthFromParams } from "@/lib/data/context";
import { loadAccounts, loadAllTransactions, loadCategories, loadRecurringRules, loadRuleAmounts } from "@/lib/data/queries";
import { toTxLite } from "@/lib/data/draft";
import { monthOf, daysBetween } from "@/lib/finance/dates";
import { effectiveStatus, dueDateOf } from "@/lib/finance/status";
import { monthlyEquivalent } from "@/lib/finance/recurrence";
import { PageHeader } from "@/components/app/page-header";
import { MonthPicker } from "@/components/app/month-picker";
import { RecurringView } from "./view";

export const metadata: Metadata = { title: "Fixas e recorrentes" };

export default async function Recorrentes({ searchParams }: { searchParams: Promise<{ mes?: string }> }) {
  const sp = await searchParams;
  const ctx = await getAppContext();
  const month = monthFromParams(sp);
  const [rules, amounts, txs, accounts, categories] = await Promise.all([
    loadRecurringRules(ctx.space.id),
    loadRuleAmounts(ctx.space.id),
    loadAllTransactions(ctx.space.id),
    loadAccounts(ctx.space.id),
    loadCategories(ctx.space.id),
  ]);
  const acc = new Map(accounts.map((a) => [a.id, a.name]));
  const cat = new Map(categories.map((c) => [c.id, c.name]));
  const mem = new Map(ctx.members.map((m) => [m.id, m.display_name]));
  const occurrences = txs
    .filter((t) => t.recurring_rule_id && monthOf(t.competence_date) === month)
    .sort((a, b) => dueDateOf(a).localeCompare(dueDateOf(b)));

  const alerts = txs
    .filter((t) => t.recurring_rule_id && (t.status === "pending" || t.status === "planned"))
    .map((t) => {
      const rule = rules.find((r) => r.id === t.recurring_rule_id);
      const days = daysBetween(ctx.today, dueDateOf(t));
      return { t, rule, days };
    })
    .filter(({ rule, days }) => rule && days <= (rule.alert_days_before ?? 3))
    .sort((a, b) => a.days - b.days);

  return (
    <>
      <PageHeader
        title="Despesas fixas e recorrentes"
        description="Cada regra gera a obrigação do mês como PENDENTE. Ela só conta como paga depois que você confirmar."
        actions={<MonthPicker month={month} />}
      />
      <RecurringView
        month={month}
        subscriptionCount={rules.filter((r) => r.is_subscription && r.active).length}
        rules={rules.filter((r) => !r.is_subscription).map((r) => ({
          ...r,
          categoryName: r.category_id ? (cat.get(r.category_id) ?? "—") : "—",
          accountName: r.account_id ? (acc.get(r.account_id) ?? "Conta oculta") : "—",
          responsibleName: mem.get(r.responsible_member_id) ?? "—",
          monthly: monthlyEquivalent(r.amount_cents, r.frequency),
          history: amounts.filter((a) => a.rule_id === r.id).map((a) => ({ from: a.effective_from, amount: a.amount_cents, note: a.note })),
        }))}
        occurrences={occurrences.map((t) => ({
          tx: toTxLite(t),
          due: dueDateOf(t),
          status: effectiveStatus(t, ctx.today),
        }))}
        alerts={alerts.map(({ t, days }) => ({ id: t.id, description: t.description, amount: t.amount_cents, due: dueDateOf(t), days, type: t.type }))}
      />
    </>
  );
}
