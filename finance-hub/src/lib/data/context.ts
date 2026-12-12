import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { currentMonth, isMonthKey, todayISO, type MonthKey } from "@/lib/finance/dates";
import type { Member } from "./rows";

export const SPACE_COOKIE = "fh_space";
export const VIEW_COOKIE = "fh_view";

/**
 * Visões:
 * - "me": somente os MEUS lançamentos pessoais e minhas contas pessoais;
 * - "shared": somente o que é compartilhado do casal;
 * - "all": consolidado — tudo que o RLS me autoriza a ver.
 */
export type ViewMode = "me" | "shared" | "all";
export const VIEW_LABEL: Record<ViewMode, string> = {
  me: "Individual",
  shared: "Casal",
  all: "Consolidada",
};

export interface AppContext {
  userId: string;
  email: string;
  spaces: Array<{ id: string; name: string }>;
  space: { id: string; name: string };
  me: Member;
  members: Member[];
  view: ViewMode;
  today: string;
  canWrite: boolean;
  isAdmin: boolean;
}

export const getUser = cache(async () => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  return data.user;
});

/** Contexto da sessão: usuário, espaço ativo, pessoas e visão. Redireciona se faltar algo. */
export const getAppContext = cache(async (): Promise<AppContext> => {
  const user = await getUser();
  if (!user) redirect("/entrar");
  const supabase = await createClient();
  const { data: memberships, error } = await supabase
    .from("space_members")
    .select("space_id, spaces(id, name)")
    .eq("user_id", user.id);
  if (error) throw new Error(error.message);
  const spaces = (memberships ?? [])
    .map((m) => m.spaces as unknown as { id: string; name: string } | null)
    .filter((s): s is { id: string; name: string } => !!s);
  if (spaces.length === 0) redirect("/onboarding");

  const store = await cookies();
  const wanted = store.get(SPACE_COOKIE)?.value;
  const space = spaces.find((s) => s.id === wanted) ?? spaces[0]!;
  const viewCookie = store.get(VIEW_COOKIE)?.value;
  const view: ViewMode = viewCookie === "me" || viewCookie === "shared" || viewCookie === "all" ? viewCookie : "all";

  const { data: memberRows, error: mErr } = await supabase
    .from("space_members")
    .select("id, space_id, user_id, display_name, email, role, share_personal, color")
    .eq("space_id", space.id)
    .order("created_at");
  if (mErr) throw new Error(mErr.message);
  const members = (memberRows ?? []) as Member[];
  const me = members.find((m) => m.user_id === user.id);
  if (!me) redirect("/onboarding");

  return {
    userId: user.id,
    email: user.email ?? "",
    spaces,
    space,
    me,
    members,
    view,
    today: todayISO(),
    canWrite: me.role !== "viewer",
    isAdmin: me.role === "owner",
  };
});

export function monthFromParams(sp: { mes?: string | string[] } | undefined): MonthKey {
  const v = Array.isArray(sp?.mes) ? sp?.mes[0] : sp?.mes;
  return isMonthKey(v) ? v : currentMonth();
}
