"use server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { SPACE_COOKIE, VIEW_COOKIE } from "@/lib/data/context";
import { dbError, fail, type ActionResult } from "./util";

export interface DeletionPreview {
  spaces_deleted: string[];
  spaces_left: string[];
  personal_transactions: number;
  receipts: number;
}

/** O que a exclusão da conta vai apagar (mostrado antes da confirmação). */
export async function accountDeletionPreview(): Promise<ActionResult<DeletionPreview>> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("account_deletion_preview");
  if (error) return fail(dbError(error));
  const d = data as { spaces_deleted: string[]; spaces_left: string[]; personal_transactions: number; receipts: string[] };
  return { ok: true, data: { spaces_deleted: d.spaces_deleted, spaces_left: d.spaces_left, personal_transactions: Number(d.personal_transactions), receipts: d.receipts.length } };
}

/**
 * Exclui definitivamente a conta do usuário logado (LGPD): remove os comprovantes do Storage,
 * apaga os dados (função delete_my_account no banco) e encerra a sessão.
 */
export async function deleteMyAccount(confirm: string): Promise<ActionResult> {
  if (confirm !== "EXCLUIR") return fail('Digite EXCLUIR para confirmar.');
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return fail("Não autenticado.");

  const { data: preview, error: pErr } = await supabase.rpc("account_deletion_preview");
  if (pErr) return fail(dbError(pErr));
  const receipts = ((preview as { receipts: string[] }).receipts ?? []).filter(Boolean);
  for (let i = 0; i < receipts.length; i += 100) {
    const { error } = await supabase.storage.from("receipts").remove(receipts.slice(i, i + 100));
    if (error) return fail(`Não foi possível apagar os comprovantes: ${error.message}. Nada foi excluído.`);
  }

  const { error } = await supabase.rpc("delete_my_account", { p_confirm: "EXCLUIR" });
  if (error) return fail(dbError(error));
  await supabase.auth.signOut().catch(() => undefined);
  const jar = await cookies();
  jar.delete(SPACE_COOKIE);
  jar.delete(VIEW_COOKIE);
  redirect("/entrar?conta=excluida");
}
