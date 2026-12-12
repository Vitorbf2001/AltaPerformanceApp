"use server";
import { dbError, done, fail, withContext, zUuid, type ActionResult } from "./util";

const BUCKET = "receipts";

/**
 * Vincula um arquivo já enviado ao Storage (pelo navegador, com a sessão do usuário)
 * à transação. O banco também valida que o caminho é <espaço>/<transação>/...
 */
export async function attachReceipt(txId: string, path: string): Promise<ActionResult> {
  if (!zUuid.safeParse(txId).success) return fail("Identificador inválido.");
  const { ctx, supabase } = await withContext();
  if (!path.startsWith(`${ctx.space.id}/${txId}/`) || path.includes("..")) return fail("Caminho de comprovante inválido.");
  const { data: old } = await supabase.from("transactions").select("receipt_path").eq("id", txId).single();
  const { error, count } = await supabase.from("transactions").update({ receipt_path: path }, { count: "exact" }).eq("id", txId).eq("space_id", ctx.space.id);
  if (error) {
    await supabase.storage.from(BUCKET).remove([path]);
    return fail(dbError(error));
  }
  if (!count) {
    await supabase.storage.from(BUCKET).remove([path]);
    return fail("Sem permissão para alterar esta transação.");
  }
  if (old?.receipt_path && old.receipt_path !== path) await supabase.storage.from(BUCKET).remove([old.receipt_path]);
  return done(undefined, "Comprovante anexado.");
}

export async function removeReceipt(txId: string): Promise<ActionResult> {
  if (!zUuid.safeParse(txId).success) return fail("Identificador inválido.");
  const { ctx, supabase } = await withContext();
  const { data: t } = await supabase.from("transactions").select("receipt_path").eq("id", txId).single();
  if (!t?.receipt_path) return fail("Esta transação não tem comprovante.");
  const { error, count } = await supabase.from("transactions").update({ receipt_path: null }, { count: "exact" }).eq("id", txId).eq("space_id", ctx.space.id);
  if (error) return fail(dbError(error));
  if (!count) return fail("Sem permissão para alterar esta transação.");
  await supabase.storage.from(BUCKET).remove([t.receipt_path]);
  return done(undefined, "Comprovante removido.");
}

/** Link temporário (60 s) para visualizar o comprovante. O RLS do Storage confere se a transação é visível. */
export async function receiptUrl(txId: string): Promise<ActionResult<{ url: string }>> {
  if (!zUuid.safeParse(txId).success) return fail("Identificador inválido.");
  const { supabase } = await withContext();
  const { data: t } = await supabase.from("transactions").select("receipt_path").eq("id", txId).single();
  if (!t?.receipt_path) return fail("Comprovante não encontrado.");
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(t.receipt_path, 60);
  if (error || !data) return fail("Não foi possível abrir o comprovante.");
  return { ok: true, data: { url: data.signedUrl } };
}
