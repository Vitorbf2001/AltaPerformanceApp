import { addDaysISO, dateInMonth, monthEnd, monthOf, monthStart, type ISODate, type MonthKey } from "./dates";
import type { Cents } from "./money";
import { cardStatement, limitUsage } from "./creditCard";
import { amountAt, occurrencesBetween, type AmountHistoryEntry, type Frequency } from "./recurrence";
import { dueDateOf, effectiveStatus } from "./status";
import type { Account, EffectiveStatus, Transaction } from "./types";

export type CalendarEventKind =
  | "expense"
  | "income"
  | "transfer"
  | "card_closing"
  | "card_due"
  | "rule"
  | "goal_deadline";

export interface CalendarEvent {
  id: string;
  date: ISODate;
  kind: CalendarEventKind;
  title: string;
  amount: Cents | null;
  status: EffectiveStatus | null;
  /** Transação real (permite marcar como paga). */
  txId?: string;
  subscription?: boolean;
  detail?: string;
}

export interface CalendarRule {
  id: string;
  description: string;
  type: "income" | "expense" | "transfer";
  amount_cents: Cents;
  frequency: Frequency;
  day_of_month: number | null;
  start_date: ISODate;
  end_date: ISODate | null;
  active: boolean;
  is_subscription: boolean;
}

export interface CalendarGoal {
  id: string;
  name: string;
  deadline: ISODate | null;
  monthly_cents: Cents;
}

/**
 * Eventos financeiros do mês:
 * - lançamentos pelo vencimento (ou pela data de pagamento, se pagos);
 * - fechamento e vencimento de cada cartão;
 * - ocorrências de recorrências/assinaturas AINDA NÃO geradas (aparecem como "previstas");
 * - prazos de metas.
 */
export function calendarEvents(input: {
  month: MonthKey;
  today: ISODate;
  txs: Transaction[];
  cards: Account[];
  rules: CalendarRule[];
  ruleHistory: Map<string, AmountHistoryEntry[]>;
  goals: CalendarGoal[];
  describeAccount?: (id: string | null | undefined) => string | undefined;
}): CalendarEvent[] {
  const { month, today, txs } = input;
  const from = monthStart(month);
  const to = monthEnd(month);
  const out: CalendarEvent[] = [];
  const subscriptionRules = new Set(input.rules.filter((r) => r.is_subscription).map((r) => r.id));

  for (const t of txs) {
    if (t.status === "cancelled") continue;
    // Compras no cartão aparecem na fatura, não individualmente.
    if (t.type === "expense" && input.cards.some((c) => c.id === t.account_id)) continue;
    if (t.type === "adjustment") continue;
    const date = t.status === "paid" ? (t.paid_date ?? t.transaction_date) : dueDateOf(t);
    if (date < from || date > to) continue;
    out.push({
      id: `tx-${t.id}`,
      date,
      kind: t.type === "income" ? "income" : t.type === "transfer" ? "transfer" : "expense",
      title: t.description,
      amount: t.amount_cents,
      status: effectiveStatus(t, today),
      txId: t.id,
      subscription: !!t.recurring_rule_id && subscriptionRules.has(t.recurring_rule_id),
      detail: input.describeAccount?.(t.account_id),
    });
  }

  for (const card of input.cards) {
    if (!card.closing_day || !card.due_day) continue;
    const statement = cardStatement(card, txs, today);
    const closing = dateInMonth(month, card.closing_day);
    out.push({ id: `close-${card.id}-${month}`, date: closing, kind: "card_closing", title: `Fechamento ${card.name}`, amount: null, status: null });
    const due = dateInMonth(month, card.due_day);
    const inv = statement.invoices.find((i) => i.month === month);
    out.push({
      id: `due-${card.id}-${month}`,
      date: due,
      kind: "card_due",
      title: `Fatura ${card.name}`,
      // Em aberto: mostra o que falta pagar; paga: o total da fatura.
      amount: inv ? (inv.remaining > 0 ? inv.remaining : inv.purchases) : 0,
      status: inv ? (inv.state === "paid" ? "paid" : inv.state === "overdue" ? "overdue" : "pending") : null,
      detail: inv && inv.remaining > 0 && inv.paid > 0 ? "Paga parcialmente" : undefined,
    });
  }

  for (const r of input.rules) {
    if (!r.active) continue;
    const generated = new Set(txs.filter((t) => t.recurring_rule_id === r.id).map((t) => monthOf(t.occurrence_date ?? t.transaction_date)));
    for (const d of occurrencesBetween(r, from, to)) {
      if (generated.has(monthOf(d))) continue;
      out.push({
        id: `rule-${r.id}-${d}`,
        date: d,
        kind: "rule",
        title: r.description,
        amount: amountAt(input.ruleHistory.get(r.id) ?? [], d, r.amount_cents),
        status: "planned",
        subscription: r.is_subscription,
        detail: r.type === "income" ? "Receita recorrente (ainda não gerada)" : "Recorrência ainda não gerada para o mês",
      });
    }
  }

  for (const g of input.goals) {
    if (g.deadline && g.deadline >= from && g.deadline <= to) {
      out.push({ id: `goal-${g.id}`, date: g.deadline, kind: "goal_deadline", title: `Prazo da meta: ${g.name}`, amount: null, status: null });
    }
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title, "pt-BR"));
}

// ---------- Alertas dentro do aplicativo ----------------------------------

export type AlertLevel = "critical" | "warning" | "info";

export interface AppAlert {
  id: string;
  level: AlertLevel;
  title: string;
  detail: string;
  href: string;
  date?: ISODate;
}

export function buildAlerts(input: {
  today: ISODate;
  txs: Transaction[];
  cards: Account[];
  rules: Array<CalendarRule & { alert_days_before: number }>;
  ruleHistory: Map<string, AmountHistoryEntry[]>;
  budgetOver?: Array<{ name: string; pct: number }>;
  formatMoney: (c: Cents) => string;
  formatDate: (d: ISODate) => string;
}): AppAlert[] {
  const { today, txs, formatMoney: fm, formatDate: fd } = input;
  const out: AppAlert[] = [];
  const ruleById = new Map(input.rules.map((r) => [r.id, r]));
  const cardIds = new Set(input.cards.map((c) => c.id));

  for (const t of txs) {
    if (t.status !== "pending" && t.status !== "planned") continue;
    if (t.type === "expense" && cardIds.has(t.account_id ?? "")) continue;
    if (t.type !== "expense" && t.type !== "income" && t.type !== "transfer") continue;
    const due = dueDateOf(t);
    const st = effectiveStatus(t, today);
    if (st === "overdue" && t.type !== "income") {
      out.push({ id: `overdue-${t.id}`, level: "critical", title: `Vencida: ${t.description}`, detail: `${fm(t.amount_cents)} · venceu em ${fd(due)}`, href: "/calendario", date: due });
      continue;
    }
    if (t.type === "income") continue;
    const window = t.recurring_rule_id ? (ruleById.get(t.recurring_rule_id)?.alert_days_before ?? 3) : 3;
    if (due >= today && due <= addDaysISO(today, window)) {
      out.push({ id: `soon-${t.id}`, level: "warning", title: `Vence ${due === today ? "hoje" : `em ${fd(due)}`}: ${t.description}`, detail: fm(t.amount_cents), href: "/calendario", date: due });
    }
  }

  // Renovações de assinaturas anuais (30 dias de antecedência)
  for (const r of input.rules) {
    if (!r.active || !r.is_subscription || r.frequency !== "yearly") continue;
    const next = occurrencesBetween(r, today, addDaysISO(today, 30))[0];
    if (next) {
      const amount = amountAt(input.ruleHistory.get(r.id) ?? [], next, r.amount_cents);
      out.push({ id: `renew-${r.id}`, level: "warning", title: `Renovação anual: ${r.description}`, detail: `${fm(amount)} em ${fd(next)} — cancele antes, se não for usar.`, href: "/assinaturas", date: next });
    }
  }

  for (const card of input.cards) {
    const st = cardStatement(card, txs, today);
    for (const inv of st.invoices) {
      if (inv.remaining <= 0) continue;
      if (inv.state === "overdue") {
        out.push({ id: `inv-over-${card.id}-${inv.month}`, level: "critical", title: `Fatura vencida: ${card.name}`, detail: `${fm(inv.remaining)} · venceu em ${fd(inv.dueDate)}`, href: "/cartoes", date: inv.dueDate });
      } else if (inv.dueDate >= today && inv.dueDate <= addDaysISO(today, 5) && inv.state !== "open") {
        out.push({ id: `inv-soon-${card.id}-${inv.month}`, level: "warning", title: `Fatura ${card.name} vence em ${fd(inv.dueDate)}`, detail: fm(inv.remaining), href: "/cartoes", date: inv.dueDate });
      }
    }
    const usage = limitUsage(card, txs);
    if (card.credit_limit_cents && usage.level !== "ok") {
      out.push({
        id: `limit-${card.id}`,
        level: usage.level === "over" ? "critical" : "warning",
        title: `${card.name}: ${usage.pct.toLocaleString("pt-BR")}% do limite usado`,
        detail: `${fm(usage.used)} de ${fm(card.credit_limit_cents)}`,
        href: "/cartoes",
      });
    }
  }

  for (const b of input.budgetOver ?? []) {
    out.push({ id: `budget-${b.name}`, level: "warning", title: `Acima do orçamento: ${b.name}`, detail: `${b.pct.toLocaleString("pt-BR")}% do planejado`, href: "/planejamento" });
  }

  const rank: Record<AlertLevel, number> = { critical: 0, warning: 1, info: 2 };
  return out.sort((a, b) => rank[a.level] - rank[b.level] || (a.date ?? "9999").localeCompare(b.date ?? "9999"));
}
