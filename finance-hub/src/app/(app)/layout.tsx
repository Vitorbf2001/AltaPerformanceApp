import { getAppContext } from "@/lib/data/context";
import { loadAccounts, loadCategories } from "@/lib/data/queries";
import { AppDataProvider } from "@/components/app/app-data";
import { AppShell } from "@/components/app/shell";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const ctx = await getAppContext();
  const [accounts, categories] = await Promise.all([loadAccounts(ctx.space.id), loadCategories(ctx.space.id)]);
  return (
    <AppDataProvider
      value={{
        accounts: accounts.map((a) => ({ id: a.id, name: a.name, kind: a.kind, scope: a.scope, owner_member_id: a.owner_member_id, archived: a.archived })),
        categories: categories.map((c) => ({ id: c.id, name: c.name, kind: c.kind, parent_id: c.parent_id ?? null, archived: c.archived, color: c.color })),
        members: ctx.members.map((m) => ({ id: m.id, display_name: m.display_name, user_id: m.user_id, color: m.color })),
        meId: ctx.me.id,
        canWrite: ctx.canWrite,
        isAdmin: ctx.isAdmin,
        today: ctx.today,
      }}
    >
      <AppShell spaceName={ctx.space.name} spaces={ctx.spaces} spaceId={ctx.space.id} userName={ctx.me.display_name} view={ctx.view}>
        {children}
      </AppShell>
    </AppDataProvider>
  );
}
