"use server";
import { z } from "zod";
import { dbError, done, fail, parseOrFail, withContext, zOptUuid, zUuid, type ActionResult } from "./util";

const schema = z.object({
  id: zOptUuid,
  parent_id: zOptUuid,
  name: z.string().trim().min(1, "Informe o nome.").max(60),
  kind: z.enum(["income", "expense", "reserve", "goal", "transfer"]),
  nature: z.enum(["fixed", "variable"]),
  essential: z.boolean(),
  color: z.string().regex(/^#[0-9a-f]{6}$/i),
});

export async function saveCategory(input: z.input<typeof schema>): Promise<ActionResult> {
  const parsed = parseOrFail(schema, input);
  if ("error" in parsed) return fail(parsed.error);
  const { id, ...rest } = parsed.data;
  const { ctx, supabase } = await withContext();
  const row = { ...rest, space_id: ctx.space.id };
  const { error } = id ? await supabase.from("categories").update(row).eq("id", id).eq("space_id", ctx.space.id) : await supabase.from("categories").insert(row);
  if (error) return fail(dbError(error));
  return done(undefined, id ? "Categoria atualizada." : "Categoria criada.");
}

/** Categorias usadas não são apagadas (histórico): são arquivadas. */
export async function deleteCategory(id: string): Promise<ActionResult> {
  if (!zUuid.safeParse(id).success) return fail("Identificador inválido.");
  const { ctx, supabase } = await withContext();
  const { count } = await supabase.from("transactions").select("id", { count: "exact", head: true }).eq("category_id", id);
  if ((count ?? 0) > 0) {
    const { error } = await supabase.from("categories").update({ archived: true }).eq("id", id).eq("space_id", ctx.space.id);
    if (error) return fail(dbError(error));
    return done(undefined, "Categoria em uso: foi arquivada para preservar o histórico.");
  }
  const { error } = await supabase.from("categories").delete().eq("id", id).eq("space_id", ctx.space.id);
  if (error) return fail(dbError(error));
  return done(undefined, "Categoria excluída.");
}

export async function restoreCategory(id: string): Promise<ActionResult> {
  if (!zUuid.safeParse(id).success) return fail("Identificador inválido.");
  const { ctx, supabase } = await withContext();
  const { error } = await supabase.from("categories").update({ archived: false }).eq("id", id).eq("space_id", ctx.space.id);
  if (error) return fail(dbError(error));
  return done(undefined, "Categoria reativada.");
}
