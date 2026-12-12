import type { AppContext } from "./context";

/** Filtro de visão para itens com escopo (metas, recorrências): mesma regra das transações. */
export function inView<T extends { scope: "personal" | "shared"; owner_member_id: string | null }>(items: T[], ctx: Pick<AppContext, "view" | "me">): T[] {
  if (ctx.view === "all") return items;
  if (ctx.view === "shared") return items.filter((i) => i.scope === "shared");
  return items.filter((i) => i.scope === "personal" && i.owner_member_id === ctx.me.id);
}
