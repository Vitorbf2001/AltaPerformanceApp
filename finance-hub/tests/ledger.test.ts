import { describe, expect, it } from "vitest";
import { accountBalances, consolidatedBalance, monthSummary, expensesByCategory, openCashFlows } from "@/lib/finance/ledger";
import { effectiveStatus } from "@/lib/finance/status";
import { account, tx } from "./helpers";

const nubank = account({ id: "nubank", initial_balance_cents: 100000 });
const apto = account({ id: "apto", scope: "shared", owner_member_id: null });
const cartao = account({ id: "cartao", kind: "credit_card", credit_limit_cents: 110000, closing_day: 3, due_day: 10 });

describe("saldos e regras contábeis", () => {
  it("transferência entre contas próprias não muda o consolidado nem vira receita", () => {
    const txs = [
      tx({ type: "income", amount_cents: 264900, account_id: "nubank" }),
      tx({ type: "transfer", amount_cents: 70000, account_id: "nubank", to_account_id: "apto" }),
    ];
    const b = accountBalances([nubank, apto], txs);
    expect(b.get("nubank")!.balance).toBe(100000 + 264900 - 70000);
    expect(b.get("apto")!.balance).toBe(70000);
    expect(consolidatedBalance([nubank, apto], b)).toBe(364900);
    const s = monthSummary(txs, "2026-12", "2026-12-11");
    expect(s.incomeReceived).toBe(264900);
    expect(s.expensesPaid).toBe(0);
  });

  it("pagamento de financiamento e condomínio pela conta do apartamento", () => {
    const txs = [
      tx({ type: "transfer", amount_cents: 139975, account_id: "nubank", to_account_id: "apto" }),
      tx({ type: "expense", amount_cents: 90000, account_id: "apto", scope: "shared", category_id: "fin" }),
      tx({ type: "expense", amount_cents: 49975, account_id: "apto", scope: "shared", category_id: "cond" }),
    ];
    const b = accountBalances([nubank, apto], txs);
    expect(b.get("apto")!.balance).toBe(0);
    expect(monthSummary(txs, "2026-12", "2026-12-11").expensesPaid).toBe(139975);
  });

  it("compra no cartão + pagamento da fatura não duplica a despesa", () => {
    const txs = [
      tx({ type: "expense", amount_cents: 18590, account_id: "cartao", category_id: "mercado", transaction_date: "2026-11-20" }),
      tx({ type: "transfer", amount_cents: 18590, account_id: "nubank", to_account_id: "cartao", transaction_date: "2026-12-10" }),
    ];
    const b = accountBalances([nubank, cartao], txs);
    expect(b.get("cartao")!.balance).toBe(0);
    expect(b.get("nubank")!.balance).toBe(100000 - 18590);
    // consolidado ignora o cartão (dívida/limite não é dinheiro)
    expect(consolidatedBalance([nubank, cartao], b)).toBe(81410);
    // consumo contado uma única vez, na competência da compra
    expect(monthSummary(txs, "2026-11", "2026-12-11").expensesPaid).toBe(18590);
    expect(monthSummary(txs, "2026-12", "2026-12-11").expensesPaid).toBe(0);
  });

  it("aporte em reserva não é consumo, mas é contabilizado como aporte", () => {
    const txs = [tx({ type: "transfer", amount_cents: 80000, account_id: "nubank", to_account_id: "apto", category_id: "reserva" })];
    const s = monthSummary(txs, "2026-12", "2026-12-11", (id) => (id === "reserva" ? "reserve" : undefined));
    expect(s.expensesPaid).toBe(0);
    expect(s.contributions).toBe(80000);
  });

  it("saldo considera apenas o que foi pago até a data", () => {
    const txs = [
      tx({ type: "expense", amount_cents: 15000, account_id: "nubank", status: "pending", due_date: "2026-12-20" }),
      tx({ type: "expense", amount_cents: 1000, account_id: "nubank", transaction_date: "2026-12-15" }),
    ];
    expect(accountBalances([nubank], txs, "2026-12-11").get("nubank")!.balance).toBe(100000);
    expect(accountBalances([nubank], txs).get("nubank")!.balance).toBe(99000);
  });

  it("ajuste (estorno/correção) altera saldo mas não é receita nem despesa", () => {
    const txs = [tx({ type: "adjustment", amount_cents: -500, account_id: "nubank" })];
    expect(accountBalances([nubank], txs).get("nubank")!.balance).toBe(99500);
    const s = monthSummary(txs, "2026-12", "2026-12-11");
    expect(s.incomeReceived + s.expensesPaid).toBe(0);
  });

  it("cancelados não contam", () => {
    const txs = [tx({ type: "expense", amount_cents: 999, status: "cancelled" })];
    expect(monthSummary(txs, "2026-12", "2026-12-11").expensesPaid).toBe(0);
    expect(expensesByCategory(txs, "2026-12").size).toBe(0);
  });

  it("status vencido é derivado da data de vencimento", () => {
    expect(effectiveStatus({ status: "pending", due_date: "2026-12-10", transaction_date: "2026-12-01" }, "2026-12-11")).toBe("overdue");
    expect(effectiveStatus({ status: "pending", due_date: "2026-12-11", transaction_date: "2026-12-01" }, "2026-12-11")).toBe("pending");
    expect(effectiveStatus({ status: "paid", due_date: "2026-12-01", transaction_date: "2026-12-01" }, "2026-12-11")).toBe("paid");
  });

  it("competência x caixa: conta de novembro paga em dezembro", () => {
    const t = tx({ type: "expense", amount_cents: 15000, account_id: "nubank", competence_date: "2026-11-01", transaction_date: "2026-12-02" });
    expect(monthSummary([t], "2026-11", "2026-12-11").expensesPaid).toBe(15000);
    expect(monthSummary([t], "2026-12", "2026-12-11").expensesPaid).toBe(0);
    expect(accountBalances([nubank], [t], "2026-11-30").get("nubank")!.balance).toBe(100000);
  });

  it("fluxos em aberto: entradas e saídas previstas", () => {
    const txs = [
      tx({ type: "income", amount_cents: 280000, status: "planned", due_date: "2026-12-20", account_id: "nubank" }),
      tx({ type: "expense", amount_cents: 12000, status: "pending", due_date: "2026-12-15", account_id: "nubank" }),
      tx({ type: "transfer", amount_cents: 5000, status: "pending", due_date: "2026-12-15", account_id: "nubank", to_account_id: "apto" }),
      tx({ type: "expense", amount_cents: 7000, status: "pending", due_date: "2027-01-05", account_id: "nubank" }),
    ];
    expect(openCashFlows(txs, [nubank, apto], null, "2026-12-31")).toEqual({ inflows: 280000, outflows: 12000 });
  });
});
