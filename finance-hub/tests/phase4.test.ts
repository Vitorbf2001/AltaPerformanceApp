import { describe, expect, it } from "vitest";
import { applyScenario, compareScenario, monthTotals, projectCash, type MonthBase, type ProjectionStart } from "@/lib/finance/projection";
import { detectDelimiter, fingerprintRows, guessColumns, isOfx, parseCsv, parseOfx, parseStatementAmount, parseStatementDate, rowsFromCsv, suggestCategory } from "@/lib/finance/importing";

// Caso de teste do casal: renda 5.449,00; despesas 3.229,75; aportes 1.600,00 (viagem + reserva).
const cats = { fin: 90000, cond: 49975, merc: 60000, carro: 60000, energia: 15000, internet: 12000, iptu: 6000, div: 30000, lazer: 50000 };
const base = (month: string, extra: Partial<MonthBase> = {}): MonthBase => ({
  month,
  incomes: { vitor: 264900, giulia: 280000 },
  knownIncome: 0,
  categories: Object.fromEntries(Object.entries(cats).map(([k, v]) => [k, { planned: v, known: 0 }])),
  otherExpenses: 0,
  contributions: 160000,
  ...extra,
});
const months = ["2027-01", "2027-02", "2027-03"].map((m) => base(m));
const start: ProjectionStart = { balance: 1000000, reserved: 300000, currentMonth: { month: "2026-12", endBalance: 1050000, pendingContributions: 80000 } };

describe("projeção de caixa", () => {
  it("totais do mês: renda planejada x consumo (aportes à parte)", () => {
    const t = monthTotals(months[0]!);
    expect(t.income).toBe(544900);
    expect(t.expenses).toBe(372975); // 3.229,75 + lazer 500,00 (lazer é consumo)
    expect(t.contributions).toBe(160000);
  });

  it("vale o maior entre planejado e conhecido por categoria (sem somar os dois)", () => {
    const m = base("2027-01", { categories: { merc: { planned: 60000, known: 30000 }, sofa: { planned: 0, known: 24000 } } });
    expect(monthTotals(m).expenses).toBe(84000);
  });

  it("saldo total inclui o dinheiro das metas; o livre desconta aportes", () => {
    const rows = projectCash(start, months);
    expect(rows.map((r) => r.month)).toEqual(["2026-12", "2027-01", "2027-02", "2027-03"]);
    // dezembro: livre = 10.000 − 3.000 reservado + 500 − 800 de aportes pendentes
    expect(rows[0]!.free).toBe(1000000 - 300000 + 50000 - 80000);
    // cada mês: +5.449,00 − 3.729,75 = +1.719,25 no saldo; livre ainda desconta 1.600,00
    expect(rows[1]!.balance).toBe(1050000 + 171925);
    expect(rows[3]!.balance).toBe(1050000 + 3 * 171925);
    expect(rows[3]!.free - rows[0]!.free).toBe(3 * (171925 - 160000));
  });

  it("sem renda planejada usa as receitas conhecidas", () => {
    expect(monthTotals(base("2027-01", { incomes: {}, knownIncome: 100000 })).income).toBe(100000);
  });
});

describe("simulador de cenários (não altera os dados reais)", () => {
  it("“E se o condomínio aumentar R$ 100?”", () => {
    const c = compareScenario(start, months, { categoryAmounts: { cond: 49975 + 10000 } });
    expect(c.freeDelta).toBe(-30000);
    expect(c.monthlyDelta).toBe(-10000);
    expect(months[0]!.categories.cond!.planned).toBe(49975); // base intacta
  });

  it("“E se Vitor receber um aumento?” a partir de um mês", () => {
    const c = compareScenario(start, months, { incomeChanges: [{ memberId: "vitor", amount: 300000, from: "2027-02" }] });
    expect(c.freeDelta).toBe(2 * 35100);
  });

  it("“E se reduzirmos o mercado para R$ 500?” substitui inclusive o já conhecido", () => {
    const known = months.map((m) => ({ ...m, categories: { ...m.categories, merc: { planned: 60000, known: 65000 } } }));
    const c = compareScenario(start, known, { categoryAmounts: { merc: 50000 } });
    expect(c.freeDelta).toBe(3 * 15000); // 650 → 500: sobra mais
  });

  it("“E se guardarmos R$ 1.200 por mês?” muda só o livre, não o patrimônio", () => {
    const c = compareScenario(start, months, { monthlySaving: 120000 });
    expect(c.freeDelta).toBe(3 * 40000);
    expect(c.scenario.at(-1)!.balance).toBe(c.base.at(-1)!.balance);
  });

  it("“E se comprarmos um móvel em 10x?” — parcelas dentro do horizonte", () => {
    const c = compareScenario(start, months, { purchases: [{ amount: 300000, installments: 10, firstMonth: "2027-02" }] });
    expect(c.freeDelta).toBe(-60000);
    const applied = applyScenario(months, { purchases: [{ amount: 100001, installments: 3, firstMonth: "2027-01" }] });
    expect(applied.map((m) => m.otherExpenses)).toEqual([33335, 33333, 33333]);
  });

  it("indica o primeiro mês com saldo livre negativo", () => {
    const c = compareScenario({ ...start, balance: 0, reserved: 0, currentMonth: { month: "2026-12", endBalance: 0, pendingContributions: 0 } }, months, { oneOffs: [{ month: "2027-02", amount: -500000 }] });
    expect(c.firstNegativeMonth).toBe("2027-02");
  });
});

describe("importação de extratos", () => {
  it("CSV brasileiro com ; aspas, BOM e valores com vírgula", () => {
    const text = '﻿Data;Descrição;Valor\n05/12/2026;"MERCADO BOM; PREÇO";-185,90\n06/12/2026;Salário;2.649,00\n';
    expect(detectDelimiter(text)).toBe(";");
    const table = parseCsv(text);
    expect(table[1]).toEqual(["05/12/2026", "MERCADO BOM; PREÇO", "-185,90"]);
    const map = guessColumns(table[0]!);
    expect(map).toMatchObject({ date: 0, description: 1, amount: 2 });
    const { rows, issues } = rowsFromCsv(table, map, true);
    expect(issues).toEqual([]);
    expect(rows.map((r) => [r.date, r.amount])).toEqual([["2026-12-05", -18590], ["2026-12-06", 264900]]);
  });

  it("colunas de crédito/débito, D/C e linhas inválidas", () => {
    const table = parseCsv("date,history,credit,debit\n2026-12-01,Pix recebido,100.00,\n2026-12-02,Compra,,50.00\nxx,ruim,1,\n");
    const map = guessColumns(table[0]!);
    expect(map.credit).toBe(2);
    expect(map.debit).toBe(3);
    const { rows, issues } = rowsFromCsv(table, map, true);
    expect(rows.map((r) => r.amount)).toEqual([10000, -5000]);
    expect(issues).toEqual([{ line: 4, message: "Data inválida" }]);
    expect(parseStatementAmount("1.234,56 D")).toBe(-123456);
    expect(parseStatementDate("05/12/26")).toBe("2026-12-05");
    expect(parseStatementDate("31/02/2026")).toBeNull();
  });

  it("OFX 1.x (SGML) com FITID", () => {
    const ofx = `OFXHEADER:100\n<OFX><BANKTRANLIST>\n<STMTTRN>\n<TRNTYPE>DEBIT\n<DTPOSTED>20261205120000[-3:BRT]\n<TRNAMT>-185.90\n<FITID>abc123\n<MEMO>Mercado\n</STMTTRN>\n<STMTTRN><TRNTYPE>CREDIT<DTPOSTED>20261206<TRNAMT>2649.00<FITID>def<NAME>Salario</STMTTRN></BANKTRANLIST></OFX>`;
    expect(isOfx(ofx)).toBe(true);
    const { rows } = parseOfx(ofx);
    expect(rows).toEqual([
      { line: 1, date: "2026-12-05", description: "Mercado", amount: -18590, externalId: "abc123" },
      { line: 2, date: "2026-12-06", description: "Salario", amount: 264900, externalId: "def" },
    ]);
  });

  it("impressão digital: estável, por conta, e diferencia linhas idênticas no mesmo arquivo", () => {
    const r = { line: 1, date: "2026-12-05", description: "Café", amount: -800 };
    const fps = fingerprintRows([r, { ...r, line: 2 }], "conta");
    expect(fps[0]).not.toBe(fps[1]);
    expect(fingerprintRows([r], "conta")[0]).toBe(fps[0]);
    expect(fingerprintRows([r], "outra")[0]).not.toBe(fps[0]);
    expect(fingerprintRows([{ ...r, externalId: "X" }], "conta")[0]).toBe("ofx|conta|X");
  });

  it("sugere categoria pelo histórico e por palavras-chave", () => {
    const cats = [{ id: "m", name: "Mercado", kind: "expense" }, { id: "s", name: "Salário", kind: "income" }, { id: "l", name: "Lazer", kind: "expense" }];
    expect(suggestCategory("SUPERMERCADO XYZ", false, [], cats)).toBe("m");
    expect(suggestCategory("Pagamento de salario", true, [], cats)).toBe("s");
    expect(suggestCategory("BAR DO ZE 123", false, [{ description: "Bar do Zé", category_id: "l", type: "expense" }], cats)).toBe("l");
    expect(suggestCategory("Loja qualquer", false, [], cats)).toBeNull();
  });
});

import { categoryComparison } from "@/lib/finance/compare";

describe("comparativo histórico por categoria", () => {
  const tx = (date: string, amount: number, category_id: string | null, type = "expense", status = "paid") =>
    ({ id: `${date}${amount}`, type, status, amount_cents: amount, description: "x", category_id, account_id: "a", to_account_id: null, transaction_date: date, competence_date: date, paid_date: date, due_date: null, scope: "shared", owner_member_id: "m", responsible_member_id: "m" }) as never;
  it("mês x anterior x média 3m x ano passado; ignora transferências e cancelados", () => {
    const rows = categoryComparison(
      [
        tx("2026-12-03", 70000, "merc"),
        tx("2026-11-03", 60000, "merc"),
        tx("2026-10-03", 50000, "merc"),
        tx("2026-09-03", 40000, "merc"),
        tx("2025-12-03", 55000, "merc"),
        tx("2026-12-04", 99999, "merc", "transfer"),
        tx("2026-12-05", 88888, "merc", "expense", "cancelled"),
        tx("2026-12-06", 1000, null),
      ],
      "2026-12",
    );
    expect(rows[0]).toEqual({ categoryId: "merc", current: 70000, previous: 60000, avg3: 50000, sameMonthLastYear: 55000, delta: 20000 });
    expect(rows[1]).toMatchObject({ categoryId: null, current: 1000, avg3: null, delta: 1000 });
  });
});
