import { describe, expect, it } from "vitest";
import { computeShares, effectiveAt, incomesForMonth, validateSplitParams } from "@/lib/finance/split";

const ids = ["vitor", "giulia"];
const incomes = new Map([
  ["vitor", 264900],
  ["giulia", 280000],
]);

describe("divisão de despesas compartilhadas", () => {
  it("50% para cada", () => {
    const r = computeShares(139975, ids, { method: "equal", params: {} }, incomes);
    expect(r.map((x) => x.amount)).toEqual([69988, 69987]);
    expect(r[0]!.amount + r[1]!.amount).toBe(139975);
    expect(r.map((x) => x.weightBps)).toEqual([5000, 5000]);
  });

  it("proporcional à renda (2.649 x 2.800)", () => {
    // financiamento + condomínio = 1.399,75
    const r = computeShares(139975, ids, { method: "income_proportional", params: {} }, incomes);
    // 139975 * 2649/5449 = 68048,04; 139975 * 2800/5449 = 71926,96
    expect(r.map((x) => x.amount)).toEqual([68048, 71927]);
    expect(r[0]!.amount + r[1]!.amount).toBe(139975);
    expect(r[0]!.weightBps + r[1]!.weightBps).toBe(10000);
    expect(r[0]!.weightBps).toBe(4861);
  });

  it("percentual personalizado (60/40)", () => {
    const r = computeShares(100000, ids, { method: "custom_percent", params: { vitor: 6000, giulia: 4000 } }, incomes);
    expect(r.map((x) => x.amount)).toEqual([60000, 40000]);
  });

  it("valor fixo por pessoa, com diferença dividida igualmente", () => {
    const r = computeShares(150000, ids, { method: "fixed_amount", params: { vitor: 70000, giulia: 70000 } }, incomes);
    expect(r.map((x) => x.amount)).toEqual([75000, 75000]);
  });

  it("renda zerada no proporcional cai para partes iguais", () => {
    const r = computeShares(100, ids, { method: "income_proportional", params: {} }, new Map());
    expect(r.map((x) => x.amount)).toEqual([50, 50]);
  });

  it("validação de percentuais", () => {
    expect(validateSplitParams("custom_percent", ids, { vitor: 6000, giulia: 3000 })).toMatch(/100%/);
    expect(validateSplitParams("custom_percent", ids, { vitor: 6000, giulia: 4000 })).toBeNull();
  });
});

describe("histórico de salários e regras", () => {
  const history = [
    { member_id: "vitor", amount_cents: 264900, effective_from: "2026-01" },
    { member_id: "vitor", amount_cents: 300000, effective_from: "2027-01" },
    { member_id: "giulia", amount_cents: 280000, effective_from: "2026-01" },
  ];
  it("aumento de salário não altera meses anteriores", () => {
    expect(incomesForMonth(ids, history, "2026-12").get("vitor")).toBe(264900);
    expect(incomesForMonth(ids, history, "2027-02").get("vitor")).toBe(300000);
    expect(incomesForMonth(ids, history, "2025-12").get("vitor")).toBe(0);
  });
  it("regra vigente é a mais recente até o mês", () => {
    const rules = [
      { method: "equal" as const, effective_from: "2026-01", params: {} },
      { method: "income_proportional" as const, effective_from: "2026-06", params: {} },
    ];
    expect(effectiveAt(rules, "2026-03")?.method).toBe("equal");
    expect(effectiveAt(rules, "2026-12")?.method).toBe("income_proportional");
  });
});
