"use server";
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient as createBareClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { requireSupabaseEnv } from "@/lib/supabase/env";
import { getUser, SPACE_COOKIE, VIEW_COOKIE, type ViewMode } from "@/lib/data/context";
import { currentMonth, monthStart } from "@/lib/finance/dates";
import { dbError, done, fail, parseOrFail, withContext, zUuid, type ActionResult } from "./util";

const cookieOpts = { path: "/", httpOnly: true, sameSite: "lax" as const, secure: process.env.NODE_ENV === "production", maxAge: 60 * 60 * 24 * 365 };

export async function createSpace(input: { name: string; displayName: string; seedExample: boolean; partnerName?: string }): Promise<ActionResult<{ id: string }>> {
  const parsed = parseOrFail(
    z.object({
      name: z.string().trim().min(1, "Dê um nome ao espaço.").max(80),
      displayName: z.string().trim().min(1, "Informe como quer ser chamado.").max(60),
      seedExample: z.boolean(),
      partnerName: z.string().trim().max(60).optional(),
    }),
    input,
  );
  if ("error" in parsed) return fail(parsed.error);
  const user = await getUser();
  if (!user) return fail("Sessão expirada. Entre novamente.");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_space", { p_name: parsed.data.name, p_display_name: parsed.data.displayName });
  if (error) return fail(dbError(error));
  const spaceId = data as string;
  if (parsed.data.seedExample) {
    const { error: e2 } = await supabase.rpc("seed_example_plan", {
      p_space: spaceId,
      p_month: monthStart(currentMonth()),
      p_partner_name: parsed.data.partnerName || "Giulia",
    });
    if (e2) return fail(dbError(e2));
  }
  (await cookies()).set(SPACE_COOKIE, spaceId, cookieOpts);
  revalidatePath("/", "layout");
  return { ok: true, data: { id: spaceId } };
}

export async function seedExamplePlan(month: string): Promise<ActionResult> {
  const { ctx, supabase } = await withContext();
  if (!ctx.isAdmin) return fail("Somente administradores.");
  const { error } = await supabase.rpc("seed_example_plan", { p_space: ctx.space.id, p_month: `${month}-01`, p_partner_name: "Giulia" });
  if (error) return fail(dbError(error));
  return done(undefined, "Planejamento de exemplo carregado.");
}

export async function setActiveSpace(id: string): Promise<void> {
  if (!zUuid.safeParse(id).success) return;
  (await cookies()).set(SPACE_COOKIE, id, cookieOpts);
  revalidatePath("/", "layout");
}

export async function setView(view: ViewMode): Promise<void> {
  if (!["me", "shared", "all"].includes(view)) return;
  (await cookies()).set(VIEW_COOKIE, view, cookieOpts);
  revalidatePath("/", "layout");
}

export async function renameSpace(name: string): Promise<ActionResult> {
  const parsed = parseOrFail(z.string().trim().min(1).max(80), name);
  if ("error" in parsed) return fail("Nome inválido.");
  const { ctx, supabase } = await withContext();
  const { error } = await supabase.from("spaces").update({ name: parsed.data }).eq("id", ctx.space.id);
  if (error) return fail(dbError(error));
  return done(undefined, "Nome atualizado.");
}

export async function addMember(input: { displayName: string; email?: string }): Promise<ActionResult> {
  const parsed = parseOrFail(
    z.object({ displayName: z.string().trim().min(1, "Informe o nome.").max(60), email: z.string().trim().toLowerCase().email("E-mail inválido.").optional().or(z.literal("")) }),
    input,
  );
  if ("error" in parsed) return fail(parsed.error);
  const { ctx, supabase } = await withContext();
  const { error } = await supabase
    .from("space_members")
    .insert({ space_id: ctx.space.id, display_name: parsed.data.displayName, email: parsed.data.email || null, role: "editor" });
  if (error) return fail(dbError(error));
  return done(undefined, "Pessoa adicionada.");
}

export async function updateMember(input: { id: string; display_name?: string; color?: string; share_personal?: boolean; role?: "owner" | "editor" | "viewer" }): Promise<ActionResult> {
  const parsed = parseOrFail(
    z.object({
      id: zUuid,
      display_name: z.string().trim().min(1).max(60).optional(),
      color: z.string().regex(/^#[0-9a-f]{6}$/i).optional(),
      share_personal: z.boolean().optional(),
      role: z.enum(["owner", "editor", "viewer"]).optional(),
    }),
    input,
  );
  if ("error" in parsed) return fail(parsed.error);
  const { id, ...patch } = parsed.data;
  const { ctx, supabase } = await withContext();
  const { error, count } = await supabase.from("space_members").update(patch, { count: "exact" }).eq("id", id).eq("space_id", ctx.space.id);
  if (error) return fail(dbError(error));
  if (!count) return fail("Sem permissão para alterar esta pessoa.");
  return done(undefined, "Alterações salvas.");
}

export async function removeMember(id: string): Promise<ActionResult> {
  if (!zUuid.safeParse(id).success) return fail("Identificador inválido.");
  const { ctx, supabase } = await withContext();
  const { error, count } = await supabase.from("space_members").delete({ count: "exact" }).eq("id", id).eq("space_id", ctx.space.id);
  if (error) return fail(/em uso/.test(dbError(error)) ? "Esta pessoa tem lançamentos ou contas vinculadas e não pode ser removida." : dbError(error));
  if (!count) return fail("Sem permissão.");
  return done(undefined, "Pessoa removida.");
}

/** Gera um convite vinculado a uma pessoa do espaço. O link deve ser enviado ao e-mail convidado. */
export async function createInvite(input: { memberId: string; email: string; role: "editor" | "viewer"; sendEmail?: boolean }): Promise<ActionResult<{ url: string; emailed: boolean; emailError?: string }>> {
  const parsed = parseOrFail(
    z.object({ memberId: zUuid, email: z.string().trim().toLowerCase().email("E-mail inválido."), role: z.enum(["editor", "viewer"]), sendEmail: z.boolean().optional() }),
    input,
  );
  if ("error" in parsed) return fail(parsed.error);
  const { ctx, supabase } = await withContext();
  if (!ctx.isAdmin) return fail("Somente administradores podem convidar.");
  const member = ctx.members.find((m) => m.id === parsed.data.memberId);
  if (!member || member.user_id) return fail("Escolha uma pessoa que ainda não tem acesso.");
  await supabase.from("space_invites").update({ status: "revoked" }).eq("member_id", member.id).eq("status", "pending");
  const { data, error } = await supabase
    .from("space_invites")
    .insert({ space_id: ctx.space.id, member_id: member.id, email: parsed.data.email, role: parsed.data.role, invited_by: ctx.userId })
    .select("token")
    .single();
  if (error) return fail(dbError(error));
  await supabase.from("space_members").update({ email: parsed.data.email }).eq("id", member.id);
  const site = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
  const url = `${site}/convite/${data.token}`;
  if (!parsed.data.sendEmail) return done({ url, emailed: false }, "Convite criado.");
  const emailError = await sendInviteEmail(parsed.data.email, member.display_name, `/convite/${data.token}`, site);
  return done({ url, emailed: !emailError, emailError: emailError ?? undefined }, emailError ? "Convite criado (e-mail não enviado)." : "Convite criado e enviado por e-mail.");
}

/**
 * Envia o convite pelo e-mail do próprio Supabase Auth (link de acesso sem senha). Usa um cliente
 * sem sessão para não interferir na sessão de quem convida. Quem recebe entra (ou cria a conta)
 * pelo link e cai direto na página do convite. Requer o modelo de e-mail "Magic Link"/"Confirm signup"
 * ajustado e, em produção, SMTP próprio (o SMTP padrão do Supabase só entrega para a equipe do projeto).
 */
async function sendInviteEmail(email: string, name: string, path: string, site: string): Promise<string | null> {
  const env = requireSupabaseEnv();
  const client = createBareClient(env.url, env.anonKey, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, flowType: "implicit" } });
  const { error } = await client.auth.signInWithOtp({
    email,
    options: { shouldCreateUser: true, data: { display_name: name }, emailRedirectTo: `${site}/auth/callback?next=${encodeURIComponent(path)}` },
  });
  if (!error) return null;
  if (/rate limit/i.test(error.message)) return "limite de envio de e-mails do Supabase atingido; tente mais tarde ou envie o link manualmente";
  return error.message;
}

export async function revokeInvite(id: string): Promise<ActionResult> {
  if (!zUuid.safeParse(id).success) return fail("Identificador inválido.");
  const { ctx, supabase } = await withContext();
  const { error } = await supabase.from("space_invites").update({ status: "revoked" }).eq("id", id).eq("space_id", ctx.space.id);
  if (error) return fail(dbError(error));
  return done(undefined, "Convite revogado.");
}

export async function acceptInvite(token: string): Promise<ActionResult<{ spaceId: string }>> {
  if (!/^[a-f0-9]{64}$/.test(token)) return fail("Convite inválido.");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("accept_invite", { p_token: token });
  if (error) return fail(dbError(error));
  (await cookies()).set(SPACE_COOKIE, data as string, cookieOpts);
  revalidatePath("/", "layout");
  return { ok: true, data: { spaceId: data as string } };
}
