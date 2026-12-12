"use server";
import { z } from "zod";
import { addMonthsToMonth, monthStart } from "@/lib/finance/dates";
import { defaultSection } from "@/lib/finance/budget";
import { dbError, done, fail, parseOrFail, withContext, zMonth, zMoney, zUuid, type ActionResult } from "./util";

export async function saveBudgetItem(input: { month: string; categoryId: string; planned: string; section?: "expenses" | "distribution" }): Promise<ActionResult> {
  const parsed = parseOrFail(
    z.object({ month: zMonth, categoryId: zUuid, planned: zMoney.refine((v) => v >= 0, "Valor não pode ser negativo."), section: z.enum(["expenses", "distribution"]).optional() }),
    input,
  );
  if ("error" in parsed) return fail(parsed.error);
  const { ctx, supabase } = await withContext();
  const { data: cat } = await supabase.from("categories").select("kind").eq("id", parsed.data.categoryId).single();
  if (!cat) return fail("Categoria não encontrada.");
  if (cat.kind === "income" || cat.kind === "transfer") return fail("Orçamento é definido para despesas, reservas e metas. Receitas são planejadas na renda de cada pessoa.");
  const { error } = await supabase.from("budget_items").upsert(
    {
      space_id: ctx.space.id,
      month: monthStart(parsed.data.month),
      category_id: parsed.data.categoryId,
      planned_cents: parsed.data.planned,
      section: parsed.data.section ?? defaultSection(cat.kind),
    },
    { onConflict: "space_id,month,category_id" },
  );
  if (error) return fail(dbError(error));
  return done(undefined, "Orçamento salvo.");
}

export async function deleteBudgetItem(id: string): Promise<ActionResult> {
  if (!zUuid.safeParse(id).success) return fail("Identificador inválido.");
  const { ctx, supabase } = await withContext();
  const { error } = await supabase.from("budget_items").delete().eq("id", id).eq("space_id", ctx.space.id);
  if (error) return fail(dbError(error));
  return done(undefined, "Item removido do orçamento.");
}

export async function reorderBudgetItem(id: string, direction: -1 | 1, month: string): Promise<ActionResult> {
  const { ctx, supabase } = await withContext();
  const { data } = await supabase.from("budget_items").select("id, sort_order, section").eq("space_id", ctx.space.id).eq("month", monthStart(month)).order("sort_order");
  const items = data ?? [];
  const idx = items.findIndex((i) => i.id === id);
  const target = idx + direction;
  if (idx < 0 || target < 0 || target >= items.length) return { ok: true };
  const reordered = [...items];
  [reordered[idx], reordered[target]] = [reordered[target]!, reordered[idx]!];
  for (const [i, it] of reordered.entries()) {
    if (it.sort_order !== i) await supabase.from("budget_items").update({ sort_order: i }).eq("id", it.id);
  }
  return done();
}

/** Copia o orçamento do mês anterior (não sobrescreve itens já definidos no mês). */
export async function copyPreviousBudget(month: string): Promise<ActionResult<{ copied: number }>> {
  if (!zMonth.safeParse(month).success) return fail("Mês inválido.");
  const { ctx, supabase } = await withContext();
  const prev = addMonthsToMonth(month, -1);
  const { data, error } = await supabase
    .from("budget_items")
    .select("category_id, planned_cents, section, sort_order, notes")
    .eq("space_id", ctx.space.id)
    .eq("month", monthStart(prev));
  if (error) return fail(dbError(error));
  if (!data?.length) return fail("O mês anterior não tem orçamento para copiar.");
  const { data: inserted, error: e2 } = await supabase
    .from("budget_items")
    .upsert(
      data.map((d) => ({ ...d, space_id: ctx.space.id, month: monthStart(month) })),
      { onConflict: "space_id,month,category_id", ignoreDuplicates: true },
    )
    .select("id");
  if (e2) return fail(dbError(e2));
  return done({ copied: inserted?.length ?? 0 }, `${inserted?.length ?? 0} itens copiados de ${prev}.`);
}

/** Define a renda líquida de uma pessoa a partir de um mês. Meses anteriores mantêm o valor antigo. */
export async function setIncome(input: { memberId: string; month: string; amount: string }): Promise<ActionResult> {
  const parsed = parseOrFail(z.object({ memberId: zUuid, month: zMonth, amount: zMoney.refine((v) => v >= 0, "Valor inválido.") }), input);
  if ("error" in parsed) return fail(parsed.error);
  const { ctx, supabase } = await withContext();
  const { error } = await supabase.from("member_incomes").upsert(
    { space_id: ctx.space.id, member_id: parsed.data.memberId, effective_from: monthStart(parsed.data.month), amount_cents: parsed.data.amount },
    { onConflict: "member_id,effective_from" },
  );
  if (error) return fail(dbError(error));
  return done(undefined, "Renda atualizada a partir deste mês. Meses anteriores foram preservados.");
}
