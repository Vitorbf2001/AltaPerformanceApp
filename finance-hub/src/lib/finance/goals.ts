import { addMonthsToMonth, monthOf, monthsRange, type ISODate, type MonthKey } from "./dates";
import type { Cents } from "./money";
import type { Transaction } from "./types";

export type GoalKind = "goal" | "emergency";

export interface Goal {
  id: string;
  kind: GoalKind;
  target_cents: Cents | null;
  emergency_months: number | null;
  initial_cents: Cents;
  monthly_cents: Cents;
  deadline: ISODate | null;
  account_id: string | null;
}

export interface GoalMovement {
  id: string;
  date: ISODate;
  amount: Cents;
  direction: "in" | "out";
  description: string;
  status: Transaction["status"];
}

/**
 * Movimentos de uma meta: transferências vinculadas (goal_id).
 * Entrada = transferência PARA a conta da meta; saída = transferência DA conta da meta.
 * Estornos (valor negativo) reduzem o movimento original.
 */
export function goalMovements(goal: Pick<Goal, "id" | "account_id">, txs: Transaction[]): GoalMovement[] {
  return txs
    .filter((t) => t.goal_id === goal.id && t.type === "transfer" && t.status !== "cancelled")
    .map((t) => ({
      id: t.id,
      date: t.paid_date ?? t.transaction_date,
      amount: t.amount_cents,
      direction: t.to_account_id === goal.account_id ? ("in" as const) : ("out" as const),
      description: t.description,
      status: t.status,
    }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

/** Meta da reserva de emergência = meses × despesas essenciais mensais (personalizável pelo valor fixo). */
export function emergencyTarget(goal: Pick<Goal, "target_cents" | "emergency_months">, essentialMonthly: Cents): Cents {
  if (goal.target_cents) return goal.target_cents;
  return Math.round((goal.emergency_months ?? 6) * essentialMonthly);
}

export interface GoalProgress {
  target: Cents;
  contributed: Cents;
  withdrawn: Cents;
  /** Saldo da meta = saldo inicial + aportes pagos − retiradas pagas. */
  current: Cents;
  /** Aportes ainda não confirmados (pendentes/previstos). */
  scheduled: Cents;
  remaining: Cents;
  pct: number;
  /** Aporte médio dos últimos 3 meses completos (realizado). */
  avgMonthly: Cents;
  /** Ritmo usado na projeção: aporte planejado ou, na falta dele, a média realizada. */
  pace: Cents;
  monthsToGoal: number | null;
  projectedMonth: MonthKey | null;
  /** Aporte mensal necessário para cumprir o prazo. */
  requiredMonthly: Cents | null;
  onTrack: boolean | null;
}

export function goalProgress(goal: Goal, txs: Transaction[], today: ISODate, essentialMonthly = 0): GoalProgress {
  const moves = goalMovements(goal, txs);
  const paid = moves.filter((m) => m.status === "paid");
  const contributed = paid.filter((m) => m.direction === "in").reduce((a, m) => a + m.amount, 0);
  const withdrawn = paid.filter((m) => m.direction === "out").reduce((a, m) => a + m.amount, 0);
  const scheduled = moves.filter((m) => m.status !== "paid" && m.direction === "in").reduce((a, m) => a + m.amount, 0);
  const current = goal.initial_cents + contributed - withdrawn;
  const target = goal.kind === "emergency" ? emergencyTarget(goal, essentialMonthly) : (goal.target_cents ?? 0);
  const remaining = Math.max(target - current, 0);
  const pct = target > 0 ? Math.min(Math.round((current / target) * 1000) / 10, 999) : 0;

  const thisMonth = monthOf(today);
  const last3 = monthsRange(addMonthsToMonth(thisMonth, -3), addMonthsToMonth(thisMonth, -1));
  const net = (m: MonthKey) =>
    paid.filter((x) => monthOf(x.date) === m).reduce((a, x) => a + (x.direction === "in" ? x.amount : -x.amount), 0);
  const avgMonthly = Math.max(Math.round(last3.reduce((a, m) => a + net(m), 0) / 3), 0);
  const pace = goal.monthly_cents > 0 ? goal.monthly_cents : avgMonthly;

  let monthsToGoal: number | null = remaining === 0 ? 0 : pace > 0 ? Math.ceil(remaining / pace) : null;
  if (monthsToGoal !== null && monthsToGoal > 1200) monthsToGoal = null;
  const projectedMonth = monthsToGoal === null ? null : addMonthsToMonth(thisMonth, monthsToGoal);

  let requiredMonthly: Cents | null = null;
  let onTrack: boolean | null = null;
  if (goal.deadline && remaining > 0) {
    const deadlineMonth = monthOf(goal.deadline);
    const monthsLeft = Math.max(monthsRange(thisMonth, deadlineMonth).length, 1);
    requiredMonthly = Math.ceil(remaining / monthsLeft);
    onTrack = projectedMonth !== null && projectedMonth <= deadlineMonth;
  } else if (goal.deadline) {
    onTrack = true;
  }
  return { target, contributed, withdrawn, current, scheduled, remaining, pct, avgMonthly, pace, monthsToGoal, projectedMonth, requiredMonthly, onTrack };
}

/**
 * Despesas essenciais mensais: média dos meses completos recentes das categorias essenciais;
 * se ainda não houver histórico, usa o orçamento planejado dessas categorias.
 */
export function essentialMonthlyExpense(
  txs: Transaction[],
  isEssential: (categoryId: string | null) => boolean,
  today: ISODate,
  plannedEssential: Cents,
  months = 3,
): { value: Cents; source: "history" | "budget" } {
  const thisMonth = monthOf(today);
  const range = monthsRange(addMonthsToMonth(thisMonth, -months), addMonthsToMonth(thisMonth, -1));
  const totals = range.map((m) =>
    txs
      .filter((t) => t.type === "expense" && t.status !== "cancelled" && monthOf(t.competence_date) === m && isEssential(t.category_id))
      .reduce((a, t) => a + t.amount_cents, 0),
  );
  const withData = totals.filter((v) => v > 0);
  if (withData.length === 0) return { value: plannedEssential, source: "budget" };
  return { value: Math.round(withData.reduce((a, v) => a + v, 0) / withData.length), source: "history" };
}
