"use server";
import { z } from "zod";
import { monthStart } from "@/lib/finance/dates";
import { validateSplitParams, effectiveAt, incomesForMonth } from "@/lib/finance/split";
import { coupleMonth } from "@/lib/finance/couple";
import { loadAccounts, loadAllTransactions, loadIncomes, loadSplitRules } from "@/lib/data/queries";
import type { MonthClosingSnapshot } from "@/lib/data/rows";
import { dbError, done, fail, parseOrFail, withContext, zMonth, type ActionResult } from "./util";

export async function saveSplitRule(input: { method: string; params: Record<string, number>; fromMonth: string }): Promise<ActionResult> {
  const parsed = parseOrFail(
    z.object({
      method: z.enum(["equal", "income_proportional", "custom_percent", "fixed_amount"]),
      params: z.record(z.string().uuid(), z.number().int().min(0)),
      fromMonth: zMonth,
    }),
    input,
  );
  if ("error" in parsed) return fail(parsed.error);
  const { ctx, supabase } = await withContext();
  const ids = ctx.members.map((m) => m.id);
  const err = validateSplitParams(parsed.data.method, ids, parsed.data.params);
  if (err) return fail(err);
  const { error } = await supabase.from("split_rules").upsert(
    { space_id: ctx.space.id, method: parsed.data.method, params: parsed.data.params, effective_from: monthStart(parsed.data.fromMonth) },
    { onConflict: "space_id,effective_from" },
  );
  if (error) return fail(dbError(error));
  return done(undefined, "Regra de divisão salva. Meses fechados não são afetados.");
}

/**
 * Fecha o mês: congela a regra de divisão, as rendas e a prestação de contas.
 * Depois disso o mês não aceita alterações (o banco bloqueia) — correções entram como ajuste em mês aberto.
 */
export async function closeMonth(month: string): Promise<ActionResult> {
  if (!zMonth.safeParse(month).success) return fail("Mês inválido.");
  const { ctx, supabase } = await withContext();
  if (!ctx.canWrite) return fail("Seu perfil é somente leitura.");
  const [accounts, txs, incomes, rules] = await Promise.all([
    loadAccounts(ctx.space.id),
    loadAllTransactions(ctx.space.id),
    loadIncomes(ctx.space.id),
    loadSplitRules(ctx.space.id),
  ]);
  const ids = ctx.members.map((m) => m.id);
  const incomeMap = incomesForMonth(ids, incomes, month);
  const rule = effectiveAt(rules, month);
  const c = coupleMonth({ month, members: ctx.members, accounts, txs, rule, incomes: incomeMap });
  const snapshot: MonthClosingSnapshot = {
    rule: { method: rule?.method ?? "equal", params: rule?.params ?? {} },
    incomes: Object.fromEntries(incomeMap),
    sharedExpenses: c.sharedExpenses,
    shares: Object.fromEntries(c.rows.map((r) => [r.memberId, r.share.amount])),
    contributed: Object.fromEntries(c.rows.map((r) => [r.memberId, r.contributed])),
  };
  const { error } = await supabase.from("month_closings").insert({ space_id: ctx.space.id, month: monthStart(month), snapshot, closed_by: ctx.userId });
  if (error) return fail(dbError(error).includes("duplicado") ? "Este mês já está fechado." : dbError(error));
  return done(undefined, "Mês fechado. Os valores foram congelados.");
}

export async function reopenMonth(month: string): Promise<ActionResult> {
  if (!zMonth.safeParse(month).success) return fail("Mês inválido.");
  const { ctx, supabase } = await withContext();
  if (!ctx.isAdmin) return fail("Somente administradores podem reabrir um mês.");
  const { error } = await supabase.from("month_closings").delete().eq("space_id", ctx.space.id).eq("month", monthStart(month));
  if (error) return fail(dbError(error));
  return done(undefined, "Mês reaberto.");
}
