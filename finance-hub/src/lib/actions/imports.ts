"use server";
import { z } from "zod";
import { fingerprintRows } from "@/lib/finance/importing";
import { monthOf } from "@/lib/finance/dates";
import { dbError, done, fail, parseOrFail, withContext, zDate, zUuid, type ActionResult } from "./util";

const MAX_ROWS = 2000;

const rowSchema = z.object({
  date: zDate,
  description: z.string().trim().min(1).max(140),
  /** Valor com sinal, como no extrato (negativo = saída). */
  amount: z.number().int().refine((v) => v !== 0 && Math.abs(v) <= 100_000_000_00, "Valor inválido."),
  externalId: z.string().max(100).optional(),
  type: z.enum(["income", "expense"]),
  categoryId: zUuid.nullable(),
  include: z.boolean(),
});

const importSchema = z.object({
  accountId: zUuid,
  fileName: z.string().trim().min(1).max(200),
  format: z.enum(["csv", "ofx"]),
  scope: z.enum(["personal", "shared"]),
  responsibleId: zUuid,
  rows: z.array(rowSchema).min(1, "Nenhuma linha para importar.").max(MAX_ROWS, `Máximo de ${MAX_ROWS} linhas por arquivo.`),
});

export type ImportInput = z.input<typeof importSchema>;

/**
 * Importa as linhas confirmadas de um extrato. Cada linha recebe uma impressão digital
 * (conta + data + valor + descrição, ou o FITID do OFX); o banco tem restrição única por
 * espaço, e a inserção usa ON CONFLICT DO NOTHING — reimportar o mesmo arquivo não duplica nada.
 * Linhas importadas entram como PAGAS (o extrato registra o que já aconteceu).
 */
export async function importStatement(input: ImportInput): Promise<ActionResult<{ importId: string; imported: number; duplicates: number }>> {
  const parsed = parseOrFail(importSchema, input);
  if ("error" in parsed) return fail(parsed.error);
  const v = parsed.data;
  const { ctx, supabase } = await withContext();
  if (!ctx.canWrite) return fail("Seu perfil é somente leitura.");
  if (v.scope === "personal" && v.responsibleId !== ctx.me.id) {
    const m = ctx.members.find((x) => x.id === v.responsibleId);
    if (!(m && m.user_id === null && ctx.isAdmin)) return fail("Você só pode importar lançamentos pessoais em seu próprio nome.");
  }
  if (!ctx.members.some((m) => m.id === v.responsibleId)) return fail("Responsável inválido.");

  const { data: account, error: accErr } = await supabase.from("accounts").select("id, kind, archived").eq("id", v.accountId).eq("space_id", ctx.space.id).maybeSingle();
  if (accErr) return fail(dbError(accErr));
  if (!account) return fail("Conta não encontrada.");

  const { data: closings, error: clErr } = await supabase.from("month_closings").select("month").eq("space_id", ctx.space.id);
  if (clErr) return fail(dbError(clErr));
  const closed = new Set((closings ?? []).map((c) => String(c.month).slice(0, 7)));

  // Impressões calculadas sobre o arquivo inteiro (a ordem das linhas idênticas importa).
  const fps = fingerprintRows(v.rows, v.accountId);
  const chosen = v.rows.map((r, i) => ({ r, fp: fps[i]! })).filter((x) => x.r.include);
  const inClosed = chosen.filter((x) => closed.has(monthOf(x.r.date)));
  const toInsert = chosen.filter((x) => !closed.has(monthOf(x.r.date)));
  if (toInsert.length === 0) return fail(inClosed.length ? "Todas as linhas escolhidas estão em meses fechados." : "Nenhuma linha selecionada.");

  const { data: imp, error: impErr } = await supabase
    .from("imports")
    .insert({ space_id: ctx.space.id, account_id: v.accountId, file_name: v.fileName, format: v.format, total_rows: v.rows.length })
    .select("id")
    .single();
  if (impErr || !imp) return fail(dbError(impErr));

  const rows = toInsert.map(({ r, fp }) => ({
    space_id: ctx.space.id,
    type: r.type,
    status: "paid" as const,
    amount_cents: Math.abs(r.amount),
    description: r.description,
    category_id: r.categoryId,
    account_id: v.accountId,
    scope: v.scope,
    owner_member_id: v.responsibleId,
    responsible_member_id: v.responsibleId,
    payment_method: account.kind === "credit_card" ? "credit" : null,
    transaction_date: r.date,
    competence_date: r.date,
    paid_date: r.date,
    import_fingerprint: fp,
    import_id: imp.id,
    tags: ["importado"],
  }));
  const { data: inserted, error } = await supabase
    .from("transactions")
    .upsert(rows, { onConflict: "space_id,import_fingerprint", ignoreDuplicates: true })
    .select("id");
  if (error) {
    await supabase.from("imports").delete().eq("id", imp.id);
    return fail(dbError(error));
  }
  const imported = inserted?.length ?? 0;
  const duplicates = toInsert.length - imported;
  await supabase
    .from("imports")
    .update({ imported_rows: imported, skipped_duplicates: duplicates, skipped_other: v.rows.length - chosen.length + inClosed.length })
    .eq("id", imp.id);
  const parts = [`${imported} lançamento(s) importado(s)`];
  if (duplicates) parts.push(`${duplicates} já existia(m) e foi(ram) ignorado(s)`);
  if (inClosed.length) parts.push(`${inClosed.length} em mês fechado não importado(s)`);
  return done({ importId: imp.id, imported, duplicates }, `${parts.join("; ")}.`);
}

/** Desfaz uma importação: apaga os lançamentos dela (que você pode editar) e o registro do histórico. */
export async function undoImport(importId: string): Promise<ActionResult<{ removed: number }>> {
  const parsed = parseOrFail(zUuid, importId);
  if ("error" in parsed) return fail(parsed.error);
  const { ctx, supabase } = await withContext();
  if (!ctx.canWrite) return fail("Seu perfil é somente leitura.");
  const { data, error } = await supabase.from("transactions").delete().eq("space_id", ctx.space.id).eq("import_id", parsed.data).select("id");
  if (error) return fail(dbError(error));
  const { count } = await supabase.from("transactions").select("id", { count: "exact", head: true }).eq("import_id", parsed.data);
  if ((count ?? 0) > 0) return done({ removed: data?.length ?? 0 }, `${data?.length ?? 0} lançamento(s) removido(s). Alguns não puderam ser removidos (sem permissão) e a importação foi mantida no histórico.`);
  const { error: e2 } = await supabase.from("imports").delete().eq("id", parsed.data).eq("space_id", ctx.space.id);
  if (e2) return fail(dbError(e2));
  return done({ removed: data?.length ?? 0 }, `Importação desfeita: ${data?.length ?? 0} lançamento(s) removido(s).`);
}
