import { NextResponse, type NextRequest } from "next/server";
import ExcelJS from "exceljs";
import { getAppContext } from "@/lib/data/context";
import { filterTxByView, loadAccounts, loadAllTransactions, loadBudget, loadCategories } from "@/lib/data/queries";
import { isMonthKey, monthOf } from "@/lib/finance/dates";
import { STATUS_LABEL, effectiveStatus } from "@/lib/finance/status";
import { centsToPlain, toCsv } from "@/lib/export/tabular";

const TYPE_LABEL = { income: "Receita", expense: "Despesa", transfer: "Transferência", adjustment: "Ajuste" } as const;

/** Exporta transações (do mês ou todas) ou o orçamento do mês. Sempre respeita RLS e a visão ativa. */
export async function GET(req: NextRequest) {
  const ctx = await getAppContext();
  const sp = req.nextUrl.searchParams;
  const month = sp.get("mes");
  const formato = sp.get("formato") === "xlsx" ? "xlsx" : "csv";
  const what = sp.get("dados") === "orcamento" ? "orcamento" : "transacoes";
  const [accounts, categories] = await Promise.all([loadAccounts(ctx.space.id), loadCategories(ctx.space.id)]);
  const acc = new Map(accounts.map((a) => [a.id, a.name]));
  const cat = new Map(categories.map((c) => [c.id, c.name]));
  const mem = new Map(ctx.members.map((m) => [m.id, m.display_name]));

  let headers: string[];
  let rows: Array<Array<string | number | null>>;
  let moneyCols: number[];
  if (what === "orcamento") {
    if (!isMonthKey(month)) return NextResponse.json({ error: "Mês inválido" }, { status: 400 });
    const budget = await loadBudget(ctx.space.id, month);
    headers = ["Mês", "Categoria", "Seção", "Planejado (R$)"];
    rows = budget.map((b) => [month, cat.get(b.category_id) ?? "", b.section === "expenses" ? "Despesas do mês" : "Distribuição do saldo", b.planned_cents]);
    moneyCols = [3];
  } else {
    const q = (sp.get("q") ?? "").toLowerCase();
    const txs = filterTxByView(await loadAllTransactions(ctx.space.id), ctx.view, ctx)
      .filter((t) => !isMonthKey(month) || monthOf(t.competence_date) === month)
      .filter((t) => !q || t.description.toLowerCase().includes(q));
    headers = ["Data", "Competência", "Vencimento", "Pagamento", "Tipo", "Status", "Descrição", "Categoria", "Conta", "Conta destino", "Responsável", "Escopo", "Valor (R$)", "Parcela", "Tags", "Observações"];
    rows = txs.map((t) => [
      t.transaction_date,
      t.competence_date,
      t.due_date ?? "",
      t.paid_date ?? "",
      TYPE_LABEL[t.type],
      STATUS_LABEL[effectiveStatus(t, ctx.today)],
      t.description,
      t.category_id ? (cat.get(t.category_id) ?? "") : "",
      t.account_id ? (acc.get(t.account_id) ?? "") : "",
      t.to_account_id ? (acc.get(t.to_account_id) ?? "") : "",
      mem.get(t.responsible_member_id) ?? "",
      t.scope === "shared" ? "Compartilhado" : "Pessoal",
      t.type === "expense" ? -t.amount_cents : t.amount_cents,
      t.installment_number ? `${t.installment_number}/${t.installment_total}` : "",
      t.tags.join(", "),
      t.notes ?? "",
    ]);
    moneyCols = [12];
  }

  const base = `finance-hub-${what}-${isMonthKey(month) ? month : "completo"}`;
  if (formato === "csv") {
    const csv = toCsv(headers, rows.map((r) => r.map((v, i) => (moneyCols.includes(i) && typeof v === "number" ? centsToPlain(v) : v))));
    return new NextResponse(csv, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${base}.csv"`, "Cache-Control": "no-store" } });
  }
  const wb = new ExcelJS.Workbook();
  wb.creator = "Finance Hub";
  const ws = wb.addWorksheet(what === "orcamento" ? "Orçamento" : "Transações");
  ws.addRow(headers).font = { bold: true };
  for (const r of rows) ws.addRow(r.map((v, i) => (moneyCols.includes(i) && typeof v === "number" ? v / 100 : v)));
  for (const c of moneyCols) ws.getColumn(c + 1).numFmt = '"R$" #,##0.00;[Red]-"R$" #,##0.00';
  ws.columns.forEach((col) => (col.width = 16));
  ws.views = [{ state: "frozen", ySplit: 1 }];
  const buf = await wb.xlsx.writeBuffer();
  return new NextResponse(buf as ArrayBuffer, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${base}.xlsx"`,
      "Cache-Control": "no-store",
    },
  });
}
