import { allocateByWeights, type Cents } from "./money";
import type { MonthKey } from "./dates";
import type { MemberIncome, SplitRule } from "./types";

export const SPLIT_METHOD_LABEL = {
  equal: "50% para cada (partes iguais)",
  income_proportional: "Proporcional à renda",
  custom_percent: "Percentual personalizado",
  fixed_amount: "Valor fixo por pessoa",
} as const;

/** Valor de vigência mais recente com effective_from <= mês. Preserva o histórico. */
export function effectiveAt<T extends { effective_from: MonthKey }>(items: T[], month: MonthKey): T | undefined {
  let best: T | undefined;
  for (const it of items) {
    if (it.effective_from <= month && (!best || it.effective_from > best.effective_from)) best = it;
  }
  return best;
}

/** Renda líquida planejada de cada pessoa em um mês (histórico de salários respeitado). */
export function incomesForMonth(memberIds: string[], incomes: MemberIncome[], month: MonthKey): Map<string, Cents> {
  const out = new Map<string, Cents>();
  for (const id of memberIds) {
    const inc = effectiveAt(
      incomes.filter((i) => i.member_id === id),
      month,
    );
    out.set(id, inc?.amount_cents ?? 0);
  }
  return out;
}

export interface ShareResult {
  memberId: string;
  /** Participação em pontos-base (10000 = 100%). */
  weightBps: number;
  amount: Cents;
}

/**
 * Divide um total de despesas compartilhadas entre as pessoas segundo a regra.
 * A soma das partes é sempre exatamente igual ao total.
 */
export function computeShares(
  total: Cents,
  memberIds: string[],
  rule: Pick<SplitRule, "method" | "params"> | undefined,
  incomes: Map<string, Cents>,
): ShareResult[] {
  if (memberIds.length === 0) return [];
  const method = rule?.method ?? "equal";
  let weights: number[];
  switch (method) {
    case "income_proportional": {
      weights = memberIds.map((id) => Math.max(incomes.get(id) ?? 0, 0));
      if (weights.every((w) => w === 0)) weights = memberIds.map(() => 1);
      break;
    }
    case "custom_percent": {
      weights = memberIds.map((id) => Math.max(rule?.params[id] ?? 0, 0));
      if (weights.every((w) => w === 0)) weights = memberIds.map(() => 1);
      break;
    }
    case "fixed_amount": {
      // Cada pessoa paga um valor fixo; diferença (sobra/falta) é dividida igualmente.
      const fixed = memberIds.map((id) => Math.max(rule?.params[id] ?? 0, 0));
      const fixedSum = fixed.reduce((a, b) => a + b, 0);
      const diff = allocateByWeights(total - fixedSum, memberIds.map(() => 1));
      const amounts = fixed.map((f, i) => f + diff[i]!);
      return memberIds.map((id, i) => ({
        memberId: id,
        amount: amounts[i]!,
        weightBps: total === 0 ? 0 : Math.round((amounts[i]! / total) * 10000),
      }));
    }
    case "equal":
    default:
      weights = memberIds.map(() => 1);
  }
  const amounts = allocateByWeights(total, weights);
  const wSum = weights.reduce((a, b) => a + b, 0);
  const bps = allocateByWeights(10000, weights);
  return memberIds.map((id, i) => ({
    memberId: id,
    amount: amounts[i]!,
    weightBps: wSum === 0 ? 0 : bps[i]!,
  }));
}

export function validateSplitParams(method: SplitRule["method"], memberIds: string[], params: Record<string, number>): string | null {
  if (method === "custom_percent") {
    const sum = memberIds.reduce((a, id) => a + (params[id] ?? 0), 0);
    if (sum !== 10000) return "Os percentuais precisam somar 100%.";
  }
  if (method === "fixed_amount") {
    if (memberIds.some((id) => (params[id] ?? -1) < 0)) return "Informe um valor fixo para cada pessoa.";
  }
  return null;
}
