import { describe, expect, it } from "vitest";
import { account, tx } from "./helpers";
import { availableLimit, cardStatement, currentInvoiceMonth, limitUsage, simulatePurchase } from "@/lib/finance/creditCard";
import { emergencyTarget, essentialMonthlyExpense, goalProgress, type Goal } from "@/lib/finance/goals";
import { nextCharge, priceChanges, subscriptionSummary, type Subscription } from "@/lib/finance/subscriptions";
import { buildAlerts, calendarEvents, type CalendarRule } from "@/lib/finance/calendar";
import { monthSummary } from "@/lib/finance/ledger";

// Cartão do Vitor: limite R$ 1.100, fecha dia 5, vence dia 12.
const card = account({ id: "cartao", kind: "credit_card", credit_limit_cents: 110000, closing_day: 5, due_day: 12 });
const purchases = [
  tx({ type: "expense", amount_cents: 30000, account_id: "cartao", transaction_date: "2026-12-03" }), // fatura 12/2026
  tx({ type: "expense", amount_cents: 20000, account_id: "cartao", transaction_date: "2026-12-06" }), // fatura 01/2027
];
const payment = tx({ type: "transfer", amount_cents: 30000, account_id: "nubank", to_account_id: "cartao", transaction_date: "2026-12-10" });

describe("cartão de crédito — faturas", () => {
  it("separa compras por fatura e quita pela ordem (FIFO)", () => {
    const st = cardStatement(card, [...purchases, payment], "2026-12-11");
    expect(st.invoices.map((i) => [i.month, i.purchases, i.remaining, i.state])).toEqual([
      ["2026-12", 30000, 0, "paid"],
      ["2027-01", 20000, 20000, "open"],
    ]);
    expect(currentInvoiceMonth(card, "2026-12-11")).toBe("2027-01");
  });

  it("fatura não paga após o vencimento fica vencida; pagamento parcial é identificado", () => {
    const partial = tx({ type: "transfer", amount_cents: 5000, account_id: "nubank", to_account_id: "cartao", transaction_date: "2027-01-08" });
    const jan = (today: string, extra = [] as ReturnType<typeof tx>[]) =>
      cardStatement(card, [...purchases, payment, ...extra], today).invoices.find((i) => i.month === "2027-01")!;
    expect(jan("2027-01-07").state).toBe("closed");
    expect(jan("2027-01-09", [partial]).state).toBe("partial");
    expect(jan("2027-01-09", [partial]).remaining).toBe(15000);
    expect(jan("2027-01-13").state).toBe("overdue");
  });

  it("pagamento da fatura não é despesa: o consumo é contado uma única vez", () => {
    const s = monthSummary([...purchases, payment], "2026-12", "2026-12-11", () => "expense");
    expect(s.expensesPaid).toBe(50000);
  });

  it("limite disponível e alerta de uso", () => {
    expect(availableLimit(card, [...purchases, payment])).toBe(90000);
    const big = tx({ type: "expense", amount_cents: 70000, account_id: "cartao", transaction_date: "2026-12-11" });
    const u = limitUsage(card, [...purchases, payment, big]);
    expect(u.used).toBe(90000);
    expect(u.level).toBe("warning");
  });

  it("simula compra parcelada sem gravar: impacto nas faturas futuras e no limite", () => {
    const txs = [...purchases, payment];
    const sim = simulatePurchase(card, txs, { amount: 60000, installments: 3, date: "2026-12-11" }, "2026-12-11")!;
    expect(sim.installments.map((i) => [i.invoiceMonth, i.amount])).toEqual([
      ["2027-01", 20000],
      ["2027-02", 20000],
      ["2027-03", 20000],
    ]);
    expect(sim.invoices.find((i) => i.month === "2027-01")).toMatchObject({ before: 20000, after: 40000 });
    expect(sim.limitAfter).toBe(30000);
    expect(sim.exceedsLimit).toBe(false);
    expect(txs).toHaveLength(3); // nada foi alterado
    expect(simulatePurchase(card, txs, { amount: 100000, installments: 1, date: "2026-12-11" }, "2026-12-11")!.exceedsLimit).toBe(true);
  });
});

describe("metas e reserva de emergência", () => {
  const goal: Goal = { id: "viagem", kind: "goal", target_cents: 1000000, emergency_months: null, initial_cents: 100000, monthly_cents: 100000, deadline: "2027-06-30", account_id: "poup" };
  const moves = [
    tx({ type: "transfer", amount_cents: 100000, account_id: "nubank", to_account_id: "poup", goal_id: "viagem", transaction_date: "2026-10-05" }),
    tx({ type: "transfer", amount_cents: 100000, account_id: "nubank", to_account_id: "poup", goal_id: "viagem", transaction_date: "2026-11-05" }),
    tx({ type: "transfer", amount_cents: 50000, account_id: "poup", to_account_id: "nubank", goal_id: "viagem", transaction_date: "2026-11-20" }),
    tx({ type: "transfer", amount_cents: 100000, account_id: "nubank", to_account_id: "poup", goal_id: "viagem", transaction_date: "2026-12-20", status: "pending" }),
    tx({ type: "transfer", amount_cents: 99999, account_id: "nubank", to_account_id: "poup", goal_id: "outra", transaction_date: "2026-11-05" }),
  ];

  it("progresso: saldo inicial + aportes − retiradas (somente pagos)", () => {
    const p = goalProgress(goal, moves, "2026-12-11");
    expect(p.contributed).toBe(200000);
    expect(p.withdrawn).toBe(50000);
    expect(p.current).toBe(250000);
    expect(p.scheduled).toBe(100000);
    expect(p.remaining).toBe(750000);
    expect(p.pct).toBe(25);
    expect(p.avgMonthly).toBe(50000);
  });

  it("projeção de conclusão e aporte necessário para o prazo", () => {
    const p = goalProgress(goal, moves, "2026-12-11");
    expect(p.monthsToGoal).toBe(8);
    expect(p.projectedMonth).toBe("2027-08");
    expect(p.requiredMonthly).toBe(107143); // 7.500,00 ÷ 7 meses (dez a jun), arredondado para cima
    expect(p.onTrack).toBe(false);
  });

  it("aportes em metas não são consumo", () => {
    const s = monthSummary(moves, "2026-11", "2026-12-11", () => "goal");
    expect(s.expensesPaid).toBe(0);
    expect(s.incomeReceived).toBe(0);
  });

  it("reserva de emergência: meses × despesas essenciais (configurável)", () => {
    expect(emergencyTarget({ target_cents: null, emergency_months: 6 }, 300000)).toBe(1800000);
    expect(emergencyTarget({ target_cents: null, emergency_months: 3 }, 300000)).toBe(900000);
    expect(emergencyTarget({ target_cents: 2000000, emergency_months: 6 }, 300000)).toBe(2000000);
  });

  it("despesas essenciais: média do histórico ou, sem histórico, o orçamento", () => {
    const hist = [
      tx({ type: "expense", amount_cents: 200000, category_id: "mercado", transaction_date: "2026-10-10" }),
      tx({ type: "expense", amount_cents: 300000, category_id: "mercado", transaction_date: "2026-11-10" }),
      tx({ type: "expense", amount_cents: 99999, category_id: "lazer", transaction_date: "2026-11-10" }),
    ];
    const ess = (id: string | null) => id === "mercado";
    expect(essentialMonthlyExpense(hist, ess, "2026-12-11", 260975)).toEqual({ value: 250000, source: "history" });
    expect(essentialMonthlyExpense([], ess, "2026-12-11", 260975)).toEqual({ value: 260975, source: "budget" });
  });
});

describe("assinaturas", () => {
  const subs: Subscription[] = [
    { id: "netflix", description: "Netflix", amount_cents: 4490, frequency: "monthly", day_of_month: 15, start_date: "2026-01-15", end_date: null, active: true, cancelled_on: null },
    { id: "icloud", description: "iCloud", amount_cents: 11990, frequency: "yearly", day_of_month: 1, start_date: "2026-01-01", end_date: null, active: true, cancelled_on: null },
    { id: "spotify", description: "Spotify", amount_cents: 2190, frequency: "monthly", day_of_month: 10, start_date: "2025-01-10", end_date: null, active: false, cancelled_on: "2026-11-01" },
  ];

  it("totais: equivalente mensal, anual, ativas e economia com cancelamentos", () => {
    const s = subscriptionSummary(subs, new Map(), "2026-12-11");
    expect(s.monthlyEquivalent).toBe(4490 + 999);
    expect(s.annualEquivalent).toBe((4490 + 999) * 12);
    expect(s.activeCount).toBe(2);
    expect(s.savedMonthly).toBe(2190);
    expect(s.upcoming.map((u) => [u.id, u.date, u.daysLeft, u.annual])).toEqual([
      ["netflix", "2026-12-15", 4, false],
      ["icloud", "2027-01-01", 21, true],
    ]);
  });

  it("anual: custo mensal equivalente para análise, mas o caixa só no mês da cobrança", () => {
    expect(nextCharge(subs[1]!, "2026-12-11")).toBe("2027-01-01");
    const ev = calendarEvents({ month: "2026-12", today: "2026-12-11", txs: [], cards: [], rules: subs.map(toRule), ruleHistory: new Map(), goals: [] });
    expect(ev.some((e) => e.title === "iCloud")).toBe(false);
    const jan = calendarEvents({ month: "2027-01", today: "2026-12-11", txs: [], cards: [], rules: subs.map(toRule), ruleHistory: new Map(), goals: [] });
    expect(jan.find((e) => e.title === "iCloud")?.amount).toBe(11990);
  });

  it("cancelada não gera cobranças futuras", () => {
    expect(nextCharge(subs[2]!, "2026-12-11")).toBeNull();
  });

  it("histórico de reajustes", () => {
    expect(priceChanges([
      { effective_from: "2026-01-15", amount_cents: 3990 },
      { effective_from: "2026-07-15", amount_cents: 4490 },
    ])).toEqual([{ date: "2026-07-15", from: 3990, to: 4490, pct: 12.5 }]);
  });
});

function toRule(s: Subscription): CalendarRule & { alert_days_before: number } {
  return { ...s, type: "expense", is_subscription: true, alert_days_before: 3 };
}

describe("calendário e alertas", () => {
  const rules = [
    { id: "cond", description: "Condomínio", type: "expense" as const, amount_cents: 49975, frequency: "monthly" as const, day_of_month: 10, start_date: "2026-01-10", end_date: null, active: true, is_subscription: false, alert_days_before: 5 },
  ];
  const generated = tx({ type: "expense", amount_cents: 49975, status: "pending", recurring_rule_id: "cond", occurrence_date: "2026-12-10", due_date: "2026-12-10", transaction_date: "2026-12-10", description: "Condomínio" });

  it("recorrência já gerada não aparece duplicada", () => {
    const ev = calendarEvents({ month: "2026-12", today: "2026-12-11", txs: [generated], cards: [card], rules, ruleHistory: new Map(), goals: [] });
    expect(ev.filter((e) => e.title === "Condomínio")).toHaveLength(1);
    expect(ev.find((e) => e.title === "Condomínio")!.status).toBe("overdue");
    expect(ev.some((e) => e.kind === "card_closing" && e.date === "2026-12-05")).toBe(true);
    expect(ev.some((e) => e.kind === "card_due" && e.date === "2026-12-12")).toBe(true);
    const jan = calendarEvents({ month: "2027-01", today: "2026-12-11", txs: [generated], cards: [], rules, ruleHistory: new Map(), goals: [{ id: "g", name: "Viagem", deadline: "2027-01-31", monthly_cents: 0 }] });
    expect(jan.find((e) => e.title === "Condomínio")).toMatchObject({ kind: "rule", status: "planned", date: "2027-01-10" });
    expect(jan.some((e) => e.kind === "goal_deadline")).toBe(true);
  });

  it("compras no cartão não aparecem individualmente (só a fatura)", () => {
    const ev = calendarEvents({ month: "2026-12", today: "2026-12-11", txs: purchases, cards: [card], rules: [], ruleHistory: new Map(), goals: [] });
    expect(ev.filter((e) => e.kind === "expense")).toHaveLength(0);
  });

  it("alertas: vencidas, a vencer, renovação anual, fatura e limite", () => {
    const soon = tx({ type: "expense", amount_cents: 12000, status: "pending", due_date: "2026-12-13", transaction_date: "2026-12-13", description: "Internet" });
    const alerts = buildAlerts({
      today: "2026-12-11",
      txs: [generated, soon, ...purchases],
      cards: [card],
      rules: [...rules, toRule({ id: "icloud", description: "iCloud", amount_cents: 11990, frequency: "yearly", day_of_month: 1, start_date: "2026-01-01", end_date: null, active: true, cancelled_on: null })],
      ruleHistory: new Map(),
      formatMoney: String,
      formatDate: String,
    });
    const ids = alerts.map((a) => a.id);
    expect(alerts[0]!.level).toBe("critical");
    expect(ids).toContain(`overdue-${generated.id}`);
    expect(ids).toContain(`soon-${soon.id}`);
    expect(ids).toContain("renew-icloud");
    expect(ids).toContain("inv-soon-cartao-2026-12");
  });
});
