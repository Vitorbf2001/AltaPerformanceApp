import type { Metadata } from "next";
import { getAppContext } from "@/lib/data/context";
import { filterAccountsByView, filterTxByView, loadAccounts, loadAllTransactions, loadCategories, loadClosings, loadImportFingerprints, loadImports } from "@/lib/data/queries";
import { PageHeader } from "@/components/app/page-header";
import { ImportView } from "./view";

export const metadata: Metadata = { title: "Importar extrato" };

export default async function Importar() {
  const ctx = await getAppContext();
  const [accountsAll, categories, txAll, closings, fingerprints, imports] = await Promise.all([
    loadAccounts(ctx.space.id),
    loadCategories(ctx.space.id),
    loadAllTransactions(ctx.space.id),
    loadClosings(ctx.space.id),
    loadImportFingerprints(ctx.space.id),
    loadImports(ctx.space.id),
  ]);
  const accounts = filterAccountsByView(accountsAll, ctx.view, ctx).filter((a) => !a.archived && (a.scope === "shared" || a.owner_member_id === ctx.me.id));
  const txs = filterTxByView(txAll, "all", ctx).filter((t) => t.type === "income" || t.type === "expense");
  const accName = new Map(accountsAll.map((a) => [a.id, a.name]));
  return (
    <>
      <PageHeader title="Importar extrato" description="CSV ou OFX do banco ou do cartão. Você confere tudo na prévia antes de importar; nada é gravado sem confirmação." />
      <ImportView
        accounts={accounts.map((a) => ({ id: a.id, name: a.name, kind: a.kind, scope: a.scope }))}
        categories={categories.filter((c) => !c.archived && (c.kind === "income" || c.kind === "expense")).map((c) => ({ id: c.id, name: c.name, kind: c.kind }))}
        members={ctx.members.map((m) => ({ id: m.id, name: m.display_name }))}
        meId={ctx.me.id}
        existing={txs.slice(0, 3000).map((t) => ({ id: t.id, amount_cents: t.amount_cents, transaction_date: t.transaction_date, account_id: t.account_id, description: t.description, type: t.type, status: t.status, category_id: t.category_id }))}
        fingerprints={fingerprints}
        closedMonths={closings.map((c) => c.month.slice(0, 7))}
        history={imports.map((i) => ({ ...i, accountName: i.account_id ? (accName.get(i.account_id) ?? "Conta removida") : "—" }))}
      />
    </>
  );
}
