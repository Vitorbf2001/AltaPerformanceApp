import type { Metadata } from "next";
import { getAppContext } from "@/lib/data/context";
import { filterAccountsByView, loadAccounts, loadAllTransactions } from "@/lib/data/queries";
import { isAssetAccount } from "@/lib/finance/ledger";
import { PageHeader } from "@/components/app/page-header";
import { CardsView } from "./view";

export const metadata: Metadata = { title: "Cartões de crédito" };

export default async function Cartoes() {
  const ctx = await getAppContext();
  const [all, txs] = await Promise.all([loadAccounts(ctx.space.id), loadAllTransactions(ctx.space.id)]);
  const visible = filterAccountsByView(all, ctx.view, ctx);
  const cards = visible.filter((a) => a.kind === "credit_card" && !a.archived);
  const cardIds = new Set(cards.map((c) => c.id));
  const mem = new Map(ctx.members.map((m) => [m.id, m.display_name]));
  return (
    <>
      <PageHeader
        title="Cartões de crédito"
        description="Compras contam como despesa na data da compra (competência). O pagamento da fatura é uma transferência da conta para o cartão: reduz o saldo bancário sem gerar nova despesa."
      />
      <CardsView
        cards={cards.map((c) => ({ ...c, ownerName: c.owner_member_id ? (mem.get(c.owner_member_id) ?? "—") : "Casal" }))}
        txs={txs.filter((t) => cardIds.has(t.account_id ?? "") || cardIds.has(t.to_account_id ?? ""))}
        payAccounts={all.filter((a) => isAssetAccount(a) && !a.archived).map((a) => ({ id: a.id, name: a.name }))}
      />
    </>
  );
}
