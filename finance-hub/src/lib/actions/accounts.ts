"use server";
import { z } from "zod";
import { dbError, done, fail, parseOrFail, withContext, zDate, zMoney, zOptUuid, zUuid, type ActionResult } from "./util";

const schema = z
  .object({
    id: zOptUuid,
    name: z.string().trim().min(1, "Informe o nome da conta.").max(60),
    institution: z.string().trim().max(60).optional().nullable(),
    kind: z.enum(["checking", "savings", "cash", "investment", "credit_card", "other"]),
    scope: z.enum(["personal", "shared"]),
    owner_member_id: zOptUuid,
    purpose: z.string().trim().max(200).optional().nullable(),
    initial_balance: zMoney,
    initial_balance_date: zDate,
    credit_limit: z.union([z.string(), z.number()]).optional().nullable(),
    closing_day: z.coerce.number().int().min(1).max(31).optional().nullable(),
    due_day: z.coerce.number().int().min(1).max(31).optional().nullable(),
    color: z.string().regex(/^#[0-9a-f]{6}$/i).optional(),
  })
  .superRefine((v, ctx) => {
    if (v.scope === "personal" && !v.owner_member_id) ctx.addIssue({ code: "custom", message: "Conta pessoal precisa de um titular." });
    if (v.kind === "credit_card" && (!v.closing_day || !v.due_day))
      ctx.addIssue({ code: "custom", message: "Informe os dias de fechamento e vencimento do cartão." });
  });

export async function saveAccount(input: z.input<typeof schema>): Promise<ActionResult> {
  const parsed = parseOrFail(schema, input);
  if ("error" in parsed) return fail(parsed.error);
  const v = parsed.data;
  const { ctx, supabase } = await withContext();
  const limit = v.kind === "credit_card" && v.credit_limit !== undefined && v.credit_limit !== null && v.credit_limit !== "" ? zMoney.safeParse(v.credit_limit) : null;
  if (limit && !limit.success) return fail("Limite inválido.");
  const row = {
    space_id: ctx.space.id,
    name: v.name,
    institution: v.institution || null,
    kind: v.kind,
    scope: v.scope,
    owner_member_id: v.scope === "personal" ? v.owner_member_id : null,
    purpose: v.purpose || null,
    initial_balance_cents: v.initial_balance,
    initial_balance_date: v.initial_balance_date,
    credit_limit_cents: limit?.success ? limit.data : null,
    closing_day: v.kind === "credit_card" ? v.closing_day : null,
    due_day: v.kind === "credit_card" ? v.due_day : null,
    ...(v.color ? { color: v.color } : {}),
  };
  const q = v.id ? supabase.from("accounts").update(row).eq("id", v.id).eq("space_id", ctx.space.id) : supabase.from("accounts").insert(row);
  const { error } = await q;
  if (error) return fail(dbError(error));
  return done(undefined, v.id ? "Conta atualizada." : "Conta criada.");
}

export async function archiveAccount(id: string, archived: boolean): Promise<ActionResult> {
  if (!zUuid.safeParse(id).success) return fail("Identificador inválido.");
  const { ctx, supabase } = await withContext();
  const { error } = await supabase.from("accounts").update({ archived }).eq("id", id).eq("space_id", ctx.space.id);
  if (error) return fail(dbError(error));
  return done(undefined, archived ? "Conta arquivada." : "Conta reativada.");
}

export async function deleteAccount(id: string): Promise<ActionResult> {
  if (!zUuid.safeParse(id).success) return fail("Identificador inválido.");
  const { ctx, supabase } = await withContext();
  const { error, count } = await supabase.from("accounts").delete({ count: "exact" }).eq("id", id).eq("space_id", ctx.space.id);
  if (error) return fail(/em uso/.test(dbError(error)) ? "A conta possui movimentações. Arquive-a em vez de excluir." : dbError(error));
  if (!count) return fail("Sem permissão para excluir esta conta.");
  return done(undefined, "Conta excluída.");
}
