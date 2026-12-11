import { describe, expect, it } from "vitest";
import { forecastMonth } from "@/lib/finance/forecast";
import { coupleMonth, requiredTransfersForAccount } from "@/lib/finance/couple";
import { parseQuickAdd } from "@/lib/finance/quickAdd";
import { findPossibleDuplicates, importFingerprint } from "@/lib/finance/duplicates";
import { account, tx } from "./helpers";

const nubankV = account({ id: "nubank-v", owner_member_id: "vitor", initial_balance_cents: 100000 });
const bbG = account({ id: "bb-g", owner_member_id: "giulia", initial_balance_cents: 50000 });
const apto = account({ id: "apto", name: "Nubank — Apartamento", scope: "shared", owner_member_id: null });
const card = account({ id: "cartao", kind: "credit_card", closing_day: 3, due_day: 10, credit_limit_cents: 110000 });
const members = [
  { id: "vitor", display_name: "Vitor" },
  { id: "giulia", display_name: "Giulia" },
];
const incomes = new Map([
  ["vitor", 264900],
  ["giulia", 280000],
]);

describe("previsão de fechamento do mês", () => {
  it("considera saldo, entradas/saídas previstas, fatura, gastos variáveis e aportes", () => {
    const txs = [
      tx({ type: "income", amount_cents: 280000, status: "planned", due_date: "2026-12-20", account_id: "bb-g", owner_member_id: "giulia" }),
      tx({ type: "expense", amount_cents: 12000, status: "pending", due_date: "2026-12-15", account_id: "nubank-v" }),
      tx({ type: "expense", amount_cents: 15000, status: "pending", due_date: "2026-12-09", account_id: "nubank-v" }), // vencida
      tx({ type: "expense", amount_cents: 20000, account_id: "cartao", transaction_date: "2026-12-05" }), // fatura vence 10/01
      tx({ type: "expense", amount_cents: 5000, account_id: "cartao", transaction_date: "2026-11-25" }), // fatura vence 10/12, não paga
    ];
    const f = forecastMonth({
      accounts: [nubankV, bbG, card],
      txs,
      today: "2026-12-11",
      month: "2026-12",
      remainingVariableBudget: 30000,
      pendingContributions: 80000,
    });
    expect(f.currentBalance).toBe(150000);
    expect(f.expectedInflows).toBe(280000);
    expect(f.expectedOutflows).toBe(27000);
    expect(f.cardInvoicesDue).toBe(5000);
    expect(f.projectedBeforeContributions).toBe(150000 + 280000 - 27000 - 5000 - 30000);
    expect(f.projectedAfterAll).toBe(f.projectedBeforeContributions - 80000);
  });

  it("pagamento de fatura já lançado como pendente não é contado duas vezes", () => {
    const txs = [
      tx({ type: "expense", amount_cents: 5000, account_id: "cartao", transaction_date: "2026-11-25" }),
      tx({ type: "transfer", amount_cents: 5000, status: "pending", due_date: "2026-12-10", account_id: "nubank-v", to_account_id: "cartao" }),
    ];
    const f = forecastMonth({ accounts: [nubankV, card], txs, today: "2026-12-11", month: "2026-12", remainingVariableBudget: 0, pendingContributions: 0 });
    expect(f.expectedOutflows + f.cardInvoicesDue).toBe(5000);
  });
});

describe("finanças do casal", () => {
  const txs = [
    // conta do apto: obrigações do mês
    tx({ type: "expense", amount_cents: 90000, account_id: "apto", scope: "shared", status: "pending", due_date: "2026-12-15" }),
    tx({ type: "expense", amount_cents: 49975, account_id: "apto", scope: "shared", status: "pending", due_date: "2026-12-10" }),
    // Vitor transferiu sua parte para a conta do apto
    tx({ type: "transfer", amount_cents: 68048, account_id: "nubank-v", to_account_id: "apto", responsible_member_id: "vitor" }),
    // Giulia pagou o mercado do próprio bolso (compartilhado)
    tx({ type: "expense", amount_cents: 18590, account_id: "bb-g", scope: "shared", owner_member_id: "giulia", responsible_member_id: "giulia" }),
    // despesa pessoal não entra
    tx({ type: "expense", amount_cents: 9999, account_id: "nubank-v", scope: "personal" }),
  ];

  it("transferência necessária para a conta do apartamento (proporcional à renda)", () => {
    const r = requiredTransfersForAccount({ account: apto, month: "2026-12", members, txs, rule: { method: "income_proportional", params: {} }, incomes });
    expect(r.total).toBe(139975);
    expect(r.shares.map((s) => s.amount)).toEqual([68048, 71927]);
    expect(r.transferred.get("vitor")).toBe(68048);
    expect(r.transferred.get("giulia")).toBe(0);
  });

  it("prestação de contas: cota, contribuído e pendente", () => {
    const c = coupleMonth({ month: "2026-12", members, accounts: [nubankV, bbG, apto], txs, rule: { method: "income_proportional", params: {} }, incomes });
    expect(c.sharedExpenses).toBe(139975 + 18590);
    const [v, g] = c.rows;
    expect(v!.share.amount + g!.share.amount).toBe(c.sharedExpenses);
    expect(v!.contributed).toBe(68048);
    expect(g!.contributed).toBe(18590);
    expect(v!.pending).toBe(v!.share.amount - 68048);
    expect(v!.remainingAfterShare).toBe(264900 - v!.share.amount);
    expect(c.incomeTotal).toBe(544900);
  });

  it("mudar a regra não altera o cálculo de um mês com regra congelada (fechado)", () => {
    const frozen = { method: "equal" as const, params: {} };
    const a = coupleMonth({ month: "2026-12", members, accounts: [nubankV, bbG, apto], txs, rule: frozen, incomes });
    const b = coupleMonth({ month: "2026-12", members, accounts: [nubankV, bbG, apto], txs, rule: frozen, incomes: new Map([["vitor", 999999], ["giulia", 1]]) });
    expect(a.rows.map((r) => r.share.amount)).toEqual(b.rows.map((r) => r.share.amount));
  });
});

describe("registro rápido", () => {
  const ctx = {
    today: "2026-12-11",
    accounts: [
      { id: "a1", name: "Nubank" },
      { id: "a2", name: "Nubank — Apartamento" },
      { id: "a3", name: "Banco do Brasil" },
    ],
    categories: [
      { id: "c1", name: "Mercado" },
      { id: "c2", name: "Salário" },
    ],
  };
  it('"Mercado — R$ 185,90 — Nubank — Hoje"', () => {
    expect(parseQuickAdd("Mercado — R$ 185,90 — Nubank — Hoje", ctx)).toMatchObject({
      description: "Mercado",
      amount: 18590,
      accountId: "a1",
      categoryId: "c1",
      date: "2026-12-11",
      type: "expense",
    });
  });
  it("aceita ontem, data dd/mm, parcelas e receita", () => {
    expect(parseQuickAdd("Mercado - 50 - ontem", ctx)).toMatchObject({ amount: 5000, date: "2026-12-10" });
    expect(parseQuickAdd("Sofá | 3000 | 10x | 05/12", ctx)).toMatchObject({ amount: 300000, installments: 10, date: "2026-12-05", description: "Sofá" });
    expect(parseQuickAdd("Salário — +2649 — Banco do Brasil", ctx)).toMatchObject({ type: "income", amount: 264900, accountId: "a3", categoryId: "c2" });
  });
});

describe("prevenção de duplicidade", () => {
  const existing = [
    { id: "1", type: "expense", amount_cents: 18590, transaction_date: "2026-12-10", account_id: "a1", description: "Mercado Extra" },
    { id: "2", type: "expense", amount_cents: 18590, transaction_date: "2026-12-01", account_id: "a1", description: "Mercado" },
    { id: "3", type: "expense", amount_cents: 18590, transaction_date: "2026-12-11", account_id: "a1", description: "X", status: "cancelled" },
  ];
  it("encontra lançamento parecido em até 3 dias", () => {
    const r = findPossibleDuplicates({ type: "expense", amount_cents: 18590, transaction_date: "2026-12-11", account_id: "a1", description: "mercado" }, existing);
    expect(r.map((x) => [x.tx.id, x.confidence])).toEqual([["1", "high"]]);
  });
  it("impressão digital estável para importação", () => {
    expect(importFingerprint({ amount_cents: 100, transaction_date: "2026-12-01", description: "Padaria São João", account_id: "a" })).toBe(
      importFingerprint({ amount_cents: 100, transaction_date: "2026-12-01", description: "padaria sao joao", account_id: "a" }),
    );
  });
});
