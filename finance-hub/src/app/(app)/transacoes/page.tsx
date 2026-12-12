import type { Metadata } from "next";
import { ArrowLeftRight, Download } from "lucide-react";
import { getAppContext, monthFromParams } from "@/lib/data/context";
import { filterTxByView, loadAccounts, loadAllTransactions, loadCategories } from "@/lib/data/queries";
import { toTxLite } from "@/lib/data/draft";
import { monthOf } from "@/lib/finance/dates";
import { effectiveStatus } from "@/lib/finance/status";
import { sumCents } from "@/lib/finance/money";
import { PageHeader, EmptyState } from "@/components/app/page-header";
import { MonthPicker } from "@/components/app/month-picker";
import { FilterBar } from "@/components/app/filter-bar";
import { Button } from "@/components/ui/button";
import { TxToolbar, TxList, type TxView } from "./list";

export const metadata: Metadata = { title: "Transações" };

type SP = Promise<{ mes?: string; q?: string; tipo?: string; status?: string; pessoa?: string; conta?: string; categoria?: string; agrupar?: string; escopo?: string; nova?: string }>;

export default async function Transacoes({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const ctx = await getAppContext();
  const month = monthFromParams(sp);
  const [all, accounts, categories] = await Promise.all([loadAllTransactions(ctx.space.id), loadAccounts(ctx.space.id), loadCategories(ctx.space.id)]);
  const q = (sp.q ?? "").trim().toLowerCase();
  const accName = new Map(accounts.map((a) => [a.id, a.name]));
  const cat = new Map(categories.map((c) => [c.id, c]));
  const member = new Map(ctx.members.map((m) => [m.id, m.display_name]));

  const txs = filterTxByView(all, ctx.view, ctx).filter((t) => {
    if (monthOf(t.competence_date) !== month) return false;
    if (sp.tipo && t.type !== sp.tipo) return false;
    if (sp.status && (sp.status === "overdue" ? effectiveStatus(t, ctx.today) !== "overdue" : t.status !== sp.status)) return false;
    if (sp.pessoa && t.responsible_member_id !== sp.pessoa) return false;
    if (sp.conta && t.account_id !== sp.conta && t.to_account_id !== sp.conta) return false;
    if (sp.categoria && t.category_id !== sp.categoria) return false;
    if (sp.escopo && t.scope !== sp.escopo) return false;
    if (q) {
      const hay = [t.description, t.notes ?? "", ...(t.tags ?? []), t.category_id ? (cat.get(t.category_id)?.name ?? "") : ""].join(" ").toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const rows: TxView[] = txs.map((t) => ({
    tx: toTxLite(t),
    date: t.transaction_date,
    dueDate: t.due_date ?? null,
    status: effectiveStatus(t, ctx.today),
    scope: t.scope,
    category: t.category_id ? { name: cat.get(t.category_id)?.name ?? "—", color: cat.get(t.category_id)?.color ?? "#94a3b8", id: t.category_id } : null,
    account: t.account_id ? (accName.get(t.account_id) ?? "Conta oculta") : null,
    toAccount: t.to_account_id ? (accName.get(t.to_account_id) ?? "Conta oculta") : null,
    responsible: member.get(t.responsible_member_id) ?? "—",
    installment: t.installment_number ? `${t.installment_number}/${t.installment_total}` : null,
    recurring: !!t.recurring_rule_id,
    tags: t.tags,
  }));

  const nonCancelled = txs.filter((t) => t.status !== "cancelled");
  const totals = {
    income: sumCents(nonCancelled.filter((t) => t.type === "income").map((t) => t.amount_cents)),
    expense: sumCents(nonCancelled.filter((t) => t.type === "expense").map((t) => t.amount_cents)),
    transfer: sumCents(nonCancelled.filter((t) => t.type === "transfer").map((t) => t.amount_cents)),
  };

  const exportQs = new URLSearchParams({ mes: month, ...(sp.q ? { q: sp.q } : {}) }).toString();

  return (
    <>
      <PageHeader
        title="Transações"
        description="Receitas, despesas, transferências e ajustes por competência. Use o botão + para registrar em segundos."
        actions={
          <>
            <MonthPicker month={month} />
            <Button variant="outline" size="sm" asChild>
              <a href={`/api/exportar?${exportQs}&formato=csv`}>
                <Download /> CSV
              </a>
            </Button>
            <Button variant="outline" size="sm" asChild>
              <a href={`/api/exportar?${exportQs}&formato=xlsx`}>
                <Download /> Excel
              </a>
            </Button>
          </>
        }
      />
      <div className="mb-4 flex flex-col gap-3">
        <TxToolbar totals={totals} openNew={sp.nova === "1"} />
        <FilterBar />
      </div>
      {rows.length === 0 ? (
        <EmptyState icon={ArrowLeftRight} title="Nenhuma transação encontrada" description="Ajuste os filtros, mude o mês ou registre uma nova transação." />
      ) : (
        <TxList rows={rows} group={sp.agrupar === "categoria"} />
      )}
    </>
  );
}
