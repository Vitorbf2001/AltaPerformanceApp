import { describe, expect, it } from "vitest";
import { planSummary, budgetHealth, categoryBudgetRow, averageOfCompleteMonths, median } from "@/lib/finance/budget";
import { EXAMPLE_BUDGET, EXAMPLE_INCOMES } from "@/lib/finance/example";
import { formatBRL } from "@/lib/finance/money";

describe("caso de teste inicial do planejamento", () => {
  const income = EXAMPLE_INCOMES.reduce((a, i) => a + i.amount_cents, 0);
  const lines = EXAMPLE_BUDGET.map((b, i) => ({ categoryId: String(i), kind: b.kind, section: b.section, planned: b.planned_cents }));
  const s = planSummary(income, lines);

  it("renda total R$ 5.449,00", () => expect(formatBRL(s.income)).toBe("R$ 5.449,00"));
  it("despesas planejadas R$ 3.229,75", () => expect(formatBRL(s.expenses)).toBe("R$ 3.229,75"));
  it("saldo após despesas R$ 2.219,25", () => expect(formatBRL(s.afterExpenses)).toBe("R$ 2.219,25"));
  it("distribuição R$ 2.219,25 (800 + 800 + 500 + 119,25)", () => expect(s.distribution).toBe(221925));
  it("total alocado = R$ 5.449,00 e nada sobra sem destino", () => {
    expect(s.allocated).toBe(544900);
    expect(s.unallocated).toBe(0);
  });
  it("contabilidade: reserva/viagem/imprevistos não são consumo; lazer é", () => {
    expect(s.savings).toBe(80000 + 80000 + 11925);
    expect(s.consumption).toBe(322975 + 50000);
  });
});

describe("saúde do orçamento", () => {
  it("dentro / próximo / acima", () => {
    expect(budgetHealth(60000, 30000, 0)).toBe("ok");
    expect(budgetHealth(60000, 50000, 2000)).toBe("warning");
    expect(budgetHealth(60000, 50000, 20000)).toBe("over");
    expect(budgetHealth(0, 0, 0)).toBe("none");
    expect(budgetHealth(0, 1, 0)).toBe("over");
  });
  it("linha de categoria calcula saldo disponível com comprometido", () => {
    const r = categoryBudgetRow(60000, 18590, 10000);
    expect(r.available).toBe(31410);
    expect(r.usedPct).toBe(47.7);
  });
});

describe("médias", () => {
  it("ignora meses incompletos", () => {
    expect(
      averageOfCompleteMonths([
        { value: 100, complete: true },
        { value: 300, complete: true },
        { value: 10, complete: false },
      ]),
    ).toBe(200);
    expect(averageOfCompleteMonths([{ value: 10, complete: false }])).toBeNull();
  });
  it("mediana", () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([1, 2, 3, 4])).toBe(3);
    expect(median([])).toBeNull();
  });
});
