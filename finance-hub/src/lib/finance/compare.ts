import { addMonthsToMonth, monthOf, type MonthKey } from "./dates";
import type { Cents } from "./money";
import type { Transaction } from "./types";

export interface CategoryComparisonRow {
  categoryId: string | null;
  current: Cents;
  previous: Cents;
  /** Média dos 3 meses anteriores (completos), ou null se nenhum teve gasto na categoria. */
  avg3: Cents | null;
  sameMonthLastYear: Cents;
  /** Variação contra a média de 3 meses (ou contra o mês anterior, sem média). */
  delta: Cents;
}

/**
 * Comparativo histórico de despesas por categoria (competência). Só despesas de consumo:
 * transferências, aportes e pagamento de fatura nunca entram.
 */
export function categoryComparison(txs: Transaction[], month: MonthKey): CategoryComparisonRow[] {
  const months = {
    current: month,
    previous: addMonthsToMonth(month, -1),
    p1: addMonthsToMonth(month, -1),
    p2: addMonthsToMonth(month, -2),
    p3: addMonthsToMonth(month, -3),
    lastYear: addMonthsToMonth(month, -12),
  };
  const sums = new Map<string, Map<MonthKey, Cents>>();
  const wanted = new Set(Object.values(months));
  for (const t of txs) {
    if (t.type !== "expense" || t.status === "cancelled") continue;
    const m = monthOf(t.competence_date);
    if (!wanted.has(m)) continue;
    const key = t.category_id ?? "";
    const byMonth = sums.get(key) ?? new Map<MonthKey, Cents>();
    byMonth.set(m, (byMonth.get(m) ?? 0) + t.amount_cents);
    sums.set(key, byMonth);
  }
  const rows: CategoryComparisonRow[] = [];
  for (const [key, byMonth] of sums) {
    const get = (m: MonthKey) => byMonth.get(m) ?? 0;
    const last3 = [months.p1, months.p2, months.p3].map(get);
    const avg3 = last3.some((v) => v !== 0) ? Math.round(last3.reduce((a, b) => a + b, 0) / 3) : null;
    const current = get(months.current);
    rows.push({
      categoryId: key || null,
      current,
      previous: get(months.previous),
      avg3,
      sameMonthLastYear: get(months.lastYear),
      delta: current - (avg3 ?? get(months.previous)),
    });
  }
  return rows.sort((a, b) => b.current - a.current || b.delta - a.delta);
}
