import { describe, expect, it } from "vitest";
import { occurrencesBetween, amountAt, monthlyEquivalent } from "@/lib/finance/recurrence";
import { buildInstallments } from "@/lib/finance/installments";
import { invoiceFor, cardInvoices, unpaidInvoicesDueUntil, availableLimit } from "@/lib/finance/creditCard";
import { todayISO, dateInMonth, monthEnd, monthProgress, addMonthsISO } from "@/lib/finance/dates";
import { account, tx } from "./helpers";

describe("datas no fuso America/Bahia", () => {
  it("23h30 UTC-3 ainda é o mesmo dia na Bahia", () => {
    // 2026-12-12T02:30Z = 2026-12-11 23:30 em Salvador
    expect(todayISO(new Date("2026-12-12T02:30:00Z"))).toBe("2026-12-11");
    expect(todayISO(new Date("2026-12-12T03:00:00Z"))).toBe("2026-12-12");
  });
  it("dia 31 em fevereiro vira último dia", () => {
    expect(dateInMonth("2027-02", 31)).toBe("2027-02-28");
    expect(dateInMonth("2028-02", 31)).toBe("2028-02-29");
    expect(monthEnd("2026-04")).toBe("2026-04-30");
    expect(addMonthsISO("2026-01-31", 1)).toBe("2026-02-28");
  });
  it("progresso do mês para indicar mês incompleto", () => {
    expect(monthProgress("2026-11", "2026-12-11")).toBe(1);
    expect(monthProgress("2026-12", "2026-12-31")).toBe(1);
    expect(monthProgress("2027-01", "2026-12-11")).toBe(0);
  });
});

describe("recorrências", () => {
  it("mensal com vencimento no dia 10", () => {
    expect(
      occurrencesBetween({ frequency: "monthly", start_date: "2026-10-01", day_of_month: 10 }, "2026-11-01", "2027-01-31"),
    ).toEqual(["2026-11-10", "2026-12-10", "2027-01-10"]);
  });
  it("respeita início, fim e dia 31", () => {
    expect(
      occurrencesBetween(
        { frequency: "monthly", start_date: "2026-01-31", end_date: "2026-04-15", day_of_month: 31 },
        "2026-01-01",
        "2026-12-31",
      ),
    ).toEqual(["2026-01-31", "2026-02-28", "2026-03-31"]);
  });
  it("não gera ocorrência antes do início no mesmo mês", () => {
    expect(occurrencesBetween({ frequency: "monthly", start_date: "2026-12-15", day_of_month: 5 }, "2026-12-01", "2027-01-31")).toEqual([
      "2027-01-05",
    ]);
  });
  it("anual e semanal", () => {
    expect(occurrencesBetween({ frequency: "yearly", start_date: "2025-03-01" }, "2026-01-01", "2027-12-31")).toEqual([
      "2026-03-01",
      "2027-03-01",
    ]);
    expect(occurrencesBetween({ frequency: "weekly", start_date: "2026-12-01" }, "2026-12-01", "2026-12-20")).toEqual([
      "2026-12-01",
      "2026-12-08",
      "2026-12-15",
    ]);
  });
  it("é determinística (base para evitar duplicidade na geração)", () => {
    const r = { frequency: "monthly" as const, start_date: "2026-01-01", day_of_month: 5 };
    expect(occurrencesBetween(r, "2026-01-01", "2026-12-31")).toEqual(occurrencesBetween(r, "2026-01-01", "2026-12-31"));
  });
  it("histórico de reajustes", () => {
    const h = [
      { effective_from: "2026-01-01", amount_cents: 45000 },
      { effective_from: "2026-07-01", amount_cents: 49975 },
    ];
    expect(amountAt(h, "2026-06-10", 0)).toBe(45000);
    expect(amountAt(h, "2026-07-10", 0)).toBe(49975);
    expect(amountAt(h, "2025-12-10", 40000)).toBe(40000);
  });
  it("assinatura anual tem equivalente mensal só para análise", () => {
    expect(monthlyEquivalent(11990, "yearly")).toBe(999);
    expect(monthlyEquivalent(2990, "monthly")).toBe(2990);
  });
});

describe("parcelamentos", () => {
  it("soma das parcelas = total; centavos extras na primeira", () => {
    const p = buildInstallments(100000, 3, "2026-12-11");
    expect(p.map((i) => i.amount)).toEqual([33334, 33333, 33333]);
    expect(p.map((i) => i.date)).toEqual(["2026-12-11", "2027-01-11", "2027-02-11"]);
    expect(p.reduce((a, i) => a + i.amount, 0)).toBe(100000);
  });
  it("valida entrada", () => {
    expect(() => buildInstallments(100, 0, "2026-12-01")).toThrow();
    expect(() => buildInstallments(-1, 2, "2026-12-01")).toThrow();
  });
});

describe("cartão de crédito", () => {
  const card = account({ id: "cartao", kind: "credit_card", credit_limit_cents: 110000, closing_day: 3, due_day: 10 });

  it("compra antes do fechamento cai na fatura do mês; no dia do fechamento ou depois, na seguinte", () => {
    expect(invoiceFor("2026-12-02", 3, 10)).toEqual({ month: "2026-12", closingDate: "2026-12-03", dueDate: "2026-12-10" });
    expect(invoiceFor("2026-12-03", 3, 10).month).toBe("2027-01");
    // fechamento 28, vencimento 5 => vence no mês seguinte ao fechamento
    expect(invoiceFor("2026-12-10", 28, 5)).toEqual({ month: "2027-01", closingDate: "2026-12-28", dueDate: "2027-01-05" });
  });

  it("compra parcelada distribui-se nas faturas futuras", () => {
    const parcels = buildInstallments(60000, 3, "2026-12-05").map((p) =>
      tx({ type: "expense", amount_cents: p.amount, account_id: "cartao", transaction_date: p.date }),
    );
    expect(cardInvoices(card, parcels).map((i) => [i.month, i.purchases])).toEqual([
      ["2027-01", 20000],
      ["2027-02", 20000],
      ["2027-03", 20000],
    ]);
    expect(availableLimit(card, parcels)).toBe(110000 - 60000);
  });

  it("pagamento da fatura libera limite e reduz o valor em aberto", () => {
    const txs = [
      tx({ type: "expense", amount_cents: 30000, account_id: "cartao", transaction_date: "2026-11-20" }),
      tx({ type: "expense", amount_cents: 10000, account_id: "cartao", transaction_date: "2026-12-05" }),
      tx({ type: "transfer", amount_cents: 30000, account_id: "nubank", to_account_id: "cartao", transaction_date: "2026-12-10" }),
    ];
    expect(unpaidInvoicesDueUntil(card, txs, "2026-12-31")).toBe(0);
    expect(unpaidInvoicesDueUntil(card, txs, "2027-01-31")).toBe(10000);
    expect(availableLimit(card, txs)).toBe(100000);
  });
});
