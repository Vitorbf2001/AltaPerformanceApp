import type { Metadata } from "next";
import { getAppContext } from "@/lib/data/context";
import { loadAccounts, loadAllTransactions, loadCategories, loadRecurringRules, loadRuleAmounts } from "@/lib/data/queries";
import { monthlyEquivalent, amountAt } from "@/lib/finance/recurrence";
import { nextCharge, priceChanges, subscriptionState, subscriptionSummary } from "@/lib/finance/subscriptions";
import { PageHeader } from "@/components/app/page-header";
import { SubscriptionsView } from "./view";

export const metadata: Metadata = { title: "Assinaturas" };

export default async function Assinaturas() {
  const ctx = await getAppContext();
  const [rules, amounts, txs, accounts, categories] = await Promise.all([
    loadRecurringRules(ctx.space.id),
    loadRuleAmounts(ctx.space.id),
    loadAllTransactions(ctx.space.id),
    loadAccounts(ctx.space.id),
    loadCategories(ctx.space.id),
  ]);
  const subs = rules.filter((r) => r.is_subscription && r.type === "expense");
  const history = new Map<string, Array<{ effective_from: string; amount_cents: number }>>();
  for (const a of amounts) history.set(a.rule_id, [...(history.get(a.rule_id) ?? []), { effective_from: a.effective_from, amount_cents: a.amount_cents }]);
  const summary = subscriptionSummary(subs, history, ctx.today);
  const acc = new Map(accounts.map((a) => [a.id, a.name]));
  const cat = new Map(categories.map((c) => [c.id, c.name]));
  const mem = new Map(ctx.members.map((m) => [m.id, m.display_name]));
  const defaultCategory = categories.find((c) => c.kind === "expense" && /assinatura/i.test(c.name))?.id ?? null;

  return (
    <>
      <PageHeader
        title="Assinaturas"
        description="Netflix, Spotify, iCloud, YouTube, ChatGPT... O custo mensal equivalente serve para análise; o caixa só é afetado no mês em que a cobrança acontece."
      />
      <SubscriptionsView
        summary={summary}
        defaultCategory={defaultCategory}
        subs={subs.map((s) => {
          const current = amountAt(history.get(s.id) ?? [], ctx.today, s.amount_cents);
          const charges = txs.filter((t) => t.recurring_rule_id === s.id && t.status === "paid");
          return {
            ...s,
            state: subscriptionState(s),
            current,
            monthly: monthlyEquivalent(current, s.frequency),
            next: nextCharge(s, ctx.today),
            accountName: s.account_id ? (acc.get(s.account_id) ?? "Conta oculta") : "—",
            categoryName: s.category_id ? (cat.get(s.category_id) ?? "—") : "—",
            responsibleName: mem.get(s.responsible_member_id) ?? "—",
            changes: priceChanges(history.get(s.id) ?? []),
            paidCount: charges.length,
            paidTotal: charges.reduce((a, t) => a + t.amount_cents, 0),
          };
        })}
      />
    </>
  );
}
