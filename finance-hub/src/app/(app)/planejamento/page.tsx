import type { Metadata } from "next";
import { getAppContext, monthFromParams } from "@/lib/data/context";
import { buildMonth } from "@/lib/data/month";
import { PageHeader } from "@/components/app/page-header";
import { MonthPicker } from "@/components/app/month-picker";
import { effectiveAt } from "@/lib/finance/split";
import { PlanningView } from "./view";

export const metadata: Metadata = { title: "Planejamento" };

export default async function Planejamento({ searchParams }: { searchParams: Promise<{ mes?: string }> }) {
  const sp = await searchParams;
  const ctx = await getAppContext();
  const month = monthFromParams(sp);
  const d = await buildMonth({ ...ctx, view: "all" }, month);
  const incomes = ctx.members.map((m) => {
    const hist = d.incomes.filter((i) => i.member_id === m.id);
    const current = effectiveAt(hist, month);
    return { memberId: m.id, name: m.display_name, amount: current?.amount_cents ?? 0, since: current?.effective_from ?? null, history: hist.map((h) => ({ from: h.effective_from, amount: h.amount_cents })).reverse() };
  });
  return (
    <>
      <PageHeader
        title="Planejamento mensal"
        description="Orçamento é PLANO, não dinheiro gasto. O realizado vem das transações; o comprometido, dos lançamentos pendentes do mês."
        actions={<MonthPicker month={month} />}
      />
      <PlanningView
        month={month}
        incomes={incomes}
        plan={d.plan}
        lines={d.lines.map((l) => ({
          itemId: l.itemId,
          categoryId: l.category.id,
          name: l.category.name,
          color: l.category.color,
          kind: l.category.kind,
          nature: l.category.nature,
          section: l.section,
          planned: l.planned,
          realized: l.realized,
          committed: l.committed,
          available: l.available,
          usedPct: l.usedPct,
          health: l.health,
          avg3: l.avg3,
          prevMonth: l.prevMonth,
        }))}
        categories={d.categories.filter((c) => !c.archived && !c.parent_id && (c.kind === "expense" || c.kind === "reserve" || c.kind === "goal")).map((c) => ({ id: c.id, name: c.name, kind: c.kind }))}
        isAdmin={ctx.isAdmin}
        canWrite={ctx.canWrite}
        progress={d.progress}
      />
    </>
  );
}
