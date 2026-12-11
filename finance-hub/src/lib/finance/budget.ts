import { percent, sumCents, type Cents } from "./money";
import type { CategoryKind } from "./types";

export type BudgetHealth = "ok" | "warning" | "over" | "none";

export const BUDGET_WARNING_THRESHOLD = 0.85;

/** Situação do orçamento de uma categoria: realizado + comprometido vs planejado. */
export function budgetHealth(planned: Cents, realized: Cents, committed: Cents): BudgetHealth {
  const used = realized + committed;
  if (planned <= 0) return used > 0 ? "over" : "none";
  if (used > planned) return "over";
  if (used >= planned * BUDGET_WARNING_THRESHOLD) return "warning";
  return "ok";
}

/**
 * Seção do planejamento (apresentação): "expenses" = despesas do mês; "distribution" = distribuição do saldo
 * restante (viagem, reserva, lazer...). A seção NÃO muda a contabilidade: o que define se algo é consumo é o
 * `kind` da categoria (Lazer é consumo mesmo estando na distribuição; Reserva nunca é consumo).
 */
export type PlanSection = "expenses" | "distribution";

export interface PlanLine {
  categoryId: string;
  kind: CategoryKind;
  section: PlanSection;
  planned: Cents;
}

export interface PlanSummary {
  income: Cents;
  /** Total da seção "Despesas do mês". */
  expenses: Cents;
  /** Renda − despesas do mês. */
  afterExpenses: Cents;
  /** Total da seção "Distribuição do saldo". */
  distribution: Cents;
  allocated: Cents;
  /** Renda ainda não distribuída (negativo = plano estoura a renda). */
  unallocated: Cents;
  /** Contabilidade: consumo planejado (todas as categorias de despesa, em qualquer seção). */
  consumption: Cents;
  /** Contabilidade: aportes planejados (reservas + metas) — patrimônio, não consumo. */
  savings: Cents;
}

export function defaultSection(kind: CategoryKind): PlanSection {
  return kind === "expense" ? "expenses" : "distribution";
}

/**
 * Resumo do PLANEJAMENTO (não confundir com movimentações realizadas).
 * Ex.: renda 5.449,00; despesas 3.229,75; saldo 2.219,25; distribuição 2.219,25 → não alocado 0,00.
 */
export function planSummary(incomeCents: Cents, lines: PlanLine[]): PlanSummary {
  const relevant = lines.filter((l) => l.kind !== "income" && l.kind !== "transfer");
  const expenses = sumCents(relevant.filter((l) => l.section === "expenses").map((l) => l.planned));
  const distribution = sumCents(relevant.filter((l) => l.section === "distribution").map((l) => l.planned));
  const allocated = expenses + distribution;
  return {
    income: incomeCents,
    expenses,
    afterExpenses: incomeCents - expenses,
    distribution,
    allocated,
    unallocated: incomeCents - allocated,
    consumption: sumCents(relevant.filter((l) => l.kind === "expense").map((l) => l.planned)),
    savings: sumCents(relevant.filter((l) => l.kind === "reserve" || l.kind === "goal").map((l) => l.planned)),
  };
}

export interface CategoryBudgetRow {
  planned: Cents;
  realized: Cents;
  committed: Cents;
  available: Cents;
  usedPct: number;
  health: BudgetHealth;
}

export function categoryBudgetRow(planned: Cents, realized: Cents, committed: Cents): CategoryBudgetRow {
  return {
    planned,
    realized,
    committed,
    available: planned - realized - committed,
    usedPct: percent(realized + committed, planned),
    health: budgetHealth(planned, realized, committed),
  };
}

/**
 * Média apenas de meses COMPLETOS com dados. Meses incompletos distorcem médias,
 * então são excluídos e o chamador deve sinalizar isso na interface.
 */
export function averageOfCompleteMonths(values: Array<{ value: Cents; complete: boolean }>): Cents | null {
  const complete = values.filter((v) => v.complete);
  if (complete.length === 0) return null;
  return Math.round(sumCents(complete.map((v) => v.value)) / complete.length);
}

export function median(values: Cents[]): Cents | null {
  if (values.length === 0) return null;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid]! : Math.round((s[mid - 1]! + s[mid]!) / 2);
}
