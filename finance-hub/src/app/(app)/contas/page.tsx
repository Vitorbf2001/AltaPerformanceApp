import type { Metadata } from "next";
import { getAppContext } from "@/lib/data/context";
import { filterAccountsByView, loadAccounts, loadAllTransactions } from "@/lib/data/queries";
import { accountBalances, consolidatedBalance } from "@/lib/finance/ledger";
import { availableLimit } from "@/lib/finance/creditCard";
import { PageHeader } from "@/components/app/page-header";
import { AccountsView } from "./view";

export const metadata: Metadata = { title: "Contas" };

export default async function Contas() {
  const ctx = await getAppContext();
  const [all, txs] = await Promise.all([loadAccounts(ctx.space.id), loadAllTransactions(ctx.space.id)]);
  const accounts = filterAccountsByView(all, ctx.view, ctx);
  const now = accountBalances(all, txs, ctx.today);
  const mem = new Map(ctx.members.map((m) => [m.id, m.display_name]));
  return (
    <>
      <PageHeader title="Contas" description="Saldo = saldo inicial + entradas − saídas ± transferências, considerando apenas o que já foi pago até hoje." />
      <AccountsView
        total={consolidatedBalance(accounts, now)}
        accounts={accounts.map((a) => ({
          ...a,
          ownerName: a.owner_member_id ? (mem.get(a.owner_member_id) ?? "—") : "Casal",
          balance: now.get(a.id)!,
          available: a.kind === "credit_card" ? availableLimit(a, txs) : null,
          canEdit: ctx.canWrite && (a.scope === "shared" || a.owner_member_id === ctx.me.id || ctx.isAdmin),
        }))}
      />
    </>
  );
}
