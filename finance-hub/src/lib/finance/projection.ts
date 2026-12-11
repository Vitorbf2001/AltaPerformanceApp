import { addMonthsToMonth, type MonthKey } from "./dates";
import { buildInstallments } from "./installments";
import type { Cents } from "./money";

/**
 * Base de um mês futuro para a projeção de caixa. Serializável (vai para o navegador,
 * onde o simulador recalcula tudo instantaneamente sem tocar nos dados reais).
 */
export interface MonthBase {
  month: MonthKey;
  /** Renda líquida planejada por pessoa (vigente no mês). */
  incomes: Record<string, Cents>;
  /** Receitas já conhecidas (lançamentos previstos e recorrências) — usadas só se não houver renda planejada. */
  knownIncome: Cents;
  /** Por categoria de consumo: planejado (orçamento) e já conhecido (pendências, recorrências, faturas). */
  categories: Record<string, { planned: Cents; known: Cents }>;
  /** Compromissos conhecidos sem categoria. */
  otherExpenses: Cents;
  /** Aportes planejados em reservas e metas (continuam no patrimônio). */
  contributions: Cents;
}

export interface MonthTotals {
  month: MonthKey;
  income: Cents;
  expenses: Cents;
  contributions: Cents;
}

/**
 * Totais de um mês. Para cada categoria vale o MAIOR entre o planejado e o já conhecido:
 * o orçamento de Mercado (600) já cobre a compra de 300 no cartão, sem somar as duas.
 */
export function monthTotals(b: MonthBase): MonthTotals {
  const planned = Object.values(b.incomes).reduce((a, v) => a + v, 0);
  let expenses = b.otherExpenses;
  for (const c of Object.values(b.categories)) expenses += Math.max(c.planned, c.known);
  return { month: b.month, income: planned > 0 ? planned : b.knownIncome, expenses, contributions: b.contributions };
}

export interface ProjectionRow extends MonthTotals {
  net: Cents;
  /** Saldo total nas contas (inclui o dinheiro das metas, que continua sendo patrimônio). */
  balance: Cents;
  /** Livre para gastar: saldo menos o que está guardado/aportado em metas e reservas. */
  free: Cents;
}

export interface ProjectionStart {
  /** Saldo consolidado hoje (contas de ativo). */
  balance: Cents;
  /** Parte do saldo que já está guardada em metas/reservas. */
  reserved: Cents;
  /** Fechamento do mês atual (da previsão do mês). */
  currentMonth: { month: MonthKey; endBalance: Cents; pendingContributions: Cents };
}

/** Projeção de caixa: mês atual (previsão detalhada) + meses futuros. */
export function projectCash(start: ProjectionStart, future: MonthBase[]): ProjectionRow[] {
  const cm = start.currentMonth;
  const firstNet = cm.endBalance - start.balance;
  let balance = cm.endBalance;
  let free = start.balance - start.reserved + firstNet - cm.pendingContributions;
  const rows: ProjectionRow[] = [
    { month: cm.month, income: 0, expenses: 0, contributions: cm.pendingContributions, net: firstNet, balance, free },
  ];
  for (const b of future) {
    const t = monthTotals(b);
    const net = t.income - t.expenses;
    balance += net;
    free += net - t.contributions;
    rows.push({ ...t, net, balance, free });
  }
  return rows;
}

// ---------- Simulador de cenários ------------------------------------------

export interface Scenario {
  /** Novo valor mensal de categorias (ex.: mercado 500; condomínio atual + 100). */
  categoryAmounts?: Record<string, Cents>;
  /** Nova renda de uma pessoa a partir de um mês. */
  incomeChanges?: Array<{ memberId: string; amount: Cents; from: MonthKey }>;
  /** Total guardado por mês (substitui os aportes planejados). */
  monthlySaving?: Cents | null;
  /** Compras parceladas (ex.: móvel em 10x). Cada parcela sai no mês correspondente. */
  purchases?: Array<{ amount: Cents; installments: number; firstMonth: MonthKey }>;
  /** Entradas (+) ou saídas (−) pontuais. */
  oneOffs?: Array<{ month: MonthKey; amount: Cents }>;
}

/** Aplica um cenário sobre a base — função pura: a base original não é alterada. */
export function applyScenario(base: MonthBase[], s: Scenario): MonthBase[] {
  const extra = new Map<MonthKey, Cents>();
  for (const p of s.purchases ?? []) {
    if (p.amount <= 0 || p.installments < 1) continue;
    for (const inst of buildInstallments(p.amount, Math.min(p.installments, 120), `${p.firstMonth}-01`)) {
      const m = inst.date.slice(0, 7);
      extra.set(m, (extra.get(m) ?? 0) + inst.amount);
    }
  }
  for (const o of s.oneOffs ?? []) extra.set(o.month, (extra.get(o.month) ?? 0) - o.amount);

  return base.map((b) => {
    const categories: MonthBase["categories"] = {};
    for (const [id, c] of Object.entries(b.categories)) {
      const override = s.categoryAmounts?.[id];
      // Valor simulado substitui o planejado E o conhecido (ex.: reduzir o mercado).
      categories[id] = override === undefined ? { ...c } : { planned: override, known: 0 };
    }
    for (const [id, v] of Object.entries(s.categoryAmounts ?? {})) if (!categories[id]) categories[id] = { planned: v, known: 0 };
    const incomes = { ...b.incomes };
    for (const ch of s.incomeChanges ?? []) if (b.month >= ch.from) incomes[ch.memberId] = ch.amount;
    return {
      ...b,
      incomes,
      categories,
      otherExpenses: b.otherExpenses + (extra.get(b.month) ?? 0),
      contributions: s.monthlySaving === undefined || s.monthlySaving === null ? b.contributions : s.monthlySaving,
    };
  });
}

export interface ScenarioComparison {
  base: ProjectionRow[];
  scenario: ProjectionRow[];
  /** Diferença no saldo livre ao fim do horizonte. */
  freeDelta: Cents;
  /** Diferença média mensal na sobra (receita − despesas − aportes). */
  monthlyDelta: Cents;
  /** Primeiro mês em que o saldo livre fica negativo no cenário. */
  firstNegativeMonth: MonthKey | null;
}

export function compareScenario(start: ProjectionStart, base: MonthBase[], s: Scenario): ScenarioComparison {
  const a = projectCash(start, base);
  const b = projectCash(start, applyScenario(base, s));
  const last = a.length - 1;
  const n = Math.max(base.length, 1);
  return {
    base: a,
    scenario: b,
    freeDelta: b[last]!.free - a[last]!.free,
    monthlyDelta: Math.round((b[last]!.free - a[last]!.free) / n),
    firstNegativeMonth: b.find((r) => r.free < 0)?.month ?? null,
  };
}

export function horizonMonths(from: MonthKey, count: number): MonthKey[] {
  return Array.from({ length: count }, (_, i) => addMonthsToMonth(from, i + 1));
}
