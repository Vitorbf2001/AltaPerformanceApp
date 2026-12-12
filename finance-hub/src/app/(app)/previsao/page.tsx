import type { Metadata } from "next";
import { getAppContext } from "@/lib/data/context";
import { buildProjection } from "@/lib/data/projection";
import { addMonthsToMonth, monthOf } from "@/lib/finance/dates";
import { PageHeader } from "@/components/app/page-header";
import { ForecastView } from "./view";

export const metadata: Metadata = { title: "Previsão e simulador" };

export default async function Previsao() {
  const ctx = await getAppContext();
  const p = await buildProjection(ctx);
  return (
    <>
      <PageHeader
        title="Previsão e simulador"
        description="Quanto deve sobrar nos próximos 3, 6 e 12 meses — e o que muda em cada cenário. Simular nunca altera seus dados."
      />
      <ForecastView
        start={p.start}
        bases={p.bases}
        categories={p.categories}
        members={p.members}
        budgetSource={p.budgetSource}
        nextMonth={addMonthsToMonth(monthOf(ctx.today), 1)}
        individual={ctx.view === "me"}
        forecast={{
          current: p.forecast.currentBalance,
          inflows: p.forecast.expectedInflows,
          outflows: p.forecast.expectedOutflows,
          cards: p.forecast.cardInvoicesDue,
          variable: p.forecast.estimatedVariableSpending,
          before: p.forecast.projectedBeforeContributions,
          contributions: p.forecast.pendingContributions,
          after: p.forecast.projectedAfterAll,
          unallocated: p.unallocated,
        }}
      />
    </>
  );
}
