import type { Metadata } from "next";
import { getAppContext } from "@/lib/data/context";
import { loadAudit, loadCategories, loadInvites } from "@/lib/data/queries";
import { PageHeader } from "@/components/app/page-header";
import { SettingsView } from "./view";

export const metadata: Metadata = { title: "Configurações" };

const TABLE_LABEL: Record<string, string> = {
  transactions: "Transação",
  accounts: "Conta",
  categories: "Categoria",
  recurring_rules: "Recorrência",
  budget_items: "Orçamento",
  member_incomes: "Renda",
  split_rules: "Regra de divisão",
  month_closings: "Fechamento",
  space_members: "Pessoa",
};

export default async function Configuracoes() {
  const ctx = await getAppContext();
  const [categories, invites, audit] = await Promise.all([loadCategories(ctx.space.id), ctx.isAdmin ? loadInvites(ctx.space.id) : Promise.resolve([]), loadAudit(ctx.space.id, 40)]);
  const actor = new Map(ctx.members.filter((m) => m.user_id).map((m) => [m.user_id!, m.display_name]));
  return (
    <>
      <PageHeader title="Configurações" description="Espaço, pessoas e permissões, categorias, privacidade e histórico de alterações." />
      <SettingsView
        space={ctx.space}
        meId={ctx.me.id}
        isAdmin={ctx.isAdmin}
        canWrite={ctx.canWrite}
        members={ctx.members}
        categories={categories}
        invites={invites.filter((i) => i.status === "pending").map((i) => ({ id: i.id, member_id: i.member_id, email: i.email, expires_at: i.expires_at }))}
        audit={audit.map((a) => {
          const d = (a.new_data ?? a.old_data ?? {}) as Record<string, unknown>;
          const label = (d.description ?? d.name ?? d.display_name ?? "") as string;
          return { id: a.id, at: a.at, what: `${TABLE_LABEL[a.table_name] ?? a.table_name}${label ? `: ${label}` : ""}`, action: a.action, who: a.actor ? (actor.get(a.actor) ?? "—") : "Sistema" };
        })}
      />
    </>
  );
}
