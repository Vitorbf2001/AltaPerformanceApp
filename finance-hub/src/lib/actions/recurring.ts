"use server";
import { z } from "zod";
import { amountAt, occurrencesBetween } from "@/lib/finance/recurrence";
import { monthEnd, monthOf, monthStart, todayISO } from "@/lib/finance/dates";
import { num } from "@/lib/data/rows";
import { dbError, done, fail, parseOrFail, withContext, zDate, zMonth, zOptDate, zOptUuid, zPositiveMoney, zUuid, type ActionResult } from "./util";

const schema = z
  .object({
    id: zOptUuid,
    description: z.string().trim().min(1, "Informe a descrição.").max(120),
    type: z.enum(["income", "expense", "transfer"]),
    amount: z.union([z.string(), z.number()]),
    is_variable: z.boolean(),
    category_id: zOptUuid,
    account_id: zOptUuid,
    to_account_id: zOptUuid,
    scope: z.enum(["personal", "shared"]),
    responsible_member_id: zUuid,
    payment_method: z.enum(["pix", "debit", "credit", "cash", "boleto", "transfer", "auto_debit", "other"]).optional().nullable(),
    frequency: z.enum(["weekly", "monthly", "bimonthly", "quarterly", "semiannual", "yearly"]),
    day_of_month: z.coerce.number().int().min(1).max(31).optional().nullable(),
    start_date: zDate,
    end_date: zOptDate,
    autopay: z.boolean(),
    alert_days_before: z.coerce.number().int().min(0).max(60),
    adjustment_note: z.string().max(200).optional().nullable(),
    /** Data a partir da qual um novo valor vale (reajuste). */
    amount_effective_from: zOptDate,
    /** Assinatura (Netflix, Spotify...): mesma mecânica de recorrência, com indicadores próprios. */
    is_subscription: z.boolean().optional(),
  })
  .superRefine((v, ctx) => {
    if (v.type === "transfer" && (!v.account_id || !v.to_account_id)) ctx.addIssue({ code: "custom", message: "Transferência recorrente exige origem e destino." });
    if (v.end_date && v.end_date < v.start_date) ctx.addIssue({ code: "custom", message: "O término deve ser depois do início." });
  });

export async function saveRecurringRule(input: z.input<typeof schema>): Promise<ActionResult> {
  const parsed = parseOrFail(schema, input);
  if ("error" in parsed) return fail(parsed.error);
  const v = parsed.data;
  const amount = zPositiveMoney.safeParse(v.amount);
  if (!amount.success) return fail("Valor inválido.");
  const { ctx, supabase } = await withContext();
  const row = {
    space_id: ctx.space.id,
    description: v.description,
    type: v.type,
    amount_cents: amount.data,
    is_variable: v.is_variable,
    category_id: v.category_id,
    account_id: v.account_id,
    to_account_id: v.type === "transfer" ? v.to_account_id : null,
    scope: v.scope,
    owner_member_id: v.responsible_member_id,
    responsible_member_id: v.responsible_member_id,
    payment_method: v.payment_method ?? null,
    frequency: v.frequency,
    day_of_month: v.frequency === "weekly" ? null : (v.day_of_month ?? Number(v.start_date.slice(8))),
    start_date: v.start_date,
    end_date: v.end_date,
    autopay: v.autopay,
    alert_days_before: v.alert_days_before,
    adjustment_note: v.adjustment_note || null,
    ...(v.is_subscription !== undefined ? { is_subscription: v.is_subscription } : {}),
  };
  if (v.id) {
    const { data: old } = await supabase.from("recurring_rules").select("amount_cents, start_date").eq("id", v.id).single();
    const { error } = await supabase.from("recurring_rules").update(row).eq("id", v.id).eq("space_id", ctx.space.id);
    if (error) return fail(dbError(error));
    // Reajuste: guarda o histórico; ocorrências já geradas não mudam.
    if (old && num(old.amount_cents) !== amount.data) {
      const effective = v.amount_effective_from ?? todayISO();
      await supabase.from("recurring_rule_amounts").upsert(
        [
          { rule_id: v.id, space_id: ctx.space.id, effective_from: old.start_date, amount_cents: num(old.amount_cents), note: "Valor original" },
        ],
        { onConflict: "rule_id,effective_from", ignoreDuplicates: true },
      );
      const { error: e2 } = await supabase
        .from("recurring_rule_amounts")
        .upsert({ rule_id: v.id, space_id: ctx.space.id, effective_from: effective, amount_cents: amount.data, note: v.adjustment_note || "Reajuste" }, { onConflict: "rule_id,effective_from" });
      if (e2) return fail(dbError(e2));
    }
    return done(undefined, "Recorrência atualizada.");
  }
  const { error } = await supabase.from("recurring_rules").insert(row);
  if (error) return fail(dbError(error));
  return done(undefined, "Recorrência criada. Gere as ocorrências do mês para vê-las no calendário de pagamentos.");
}

export async function toggleRecurringRule(id: string, active: boolean): Promise<ActionResult> {
  if (!zUuid.safeParse(id).success) return fail("Identificador inválido.");
  const { ctx, supabase } = await withContext();
  const patch = active ? { active, cancelled_on: null, cancel_reason: null } : { active };
  const { error } = await supabase.from("recurring_rules").update(patch).eq("id", id).eq("space_id", ctx.space.id);
  if (error) return fail(dbError(error));
  return done(undefined, active ? "Recorrência reativada." : "Recorrência pausada.");
}

/**
 * Cancela uma assinatura: deixa de gerar cobranças a partir da data informada e remove
 * as cobranças futuras ainda NÃO pagas. Cobranças pagas permanecem no histórico.
 */
export async function cancelSubscription(id: string, date: string, reason?: string): Promise<ActionResult> {
  const parsed = parseOrFail(z.object({ id: zUuid, date: zDate, reason: z.string().max(200).optional() }), { id, date, reason });
  if ("error" in parsed) return fail(parsed.error);
  const { ctx, supabase } = await withContext();
  if (!ctx.canWrite) return fail("Seu perfil é somente leitura.");
  const { error } = await supabase
    .from("recurring_rules")
    .update({ active: false, cancelled_on: parsed.data.date, cancel_reason: parsed.data.reason?.trim() || null })
    .eq("id", id)
    .eq("space_id", ctx.space.id);
  if (error) return fail(dbError(error));
  await supabase
    .from("transactions")
    .delete()
    .eq("space_id", ctx.space.id)
    .eq("recurring_rule_id", id)
    .in("status", ["planned", "pending"])
    .gte("occurrence_date", parsed.data.date);
  return done(undefined, "Assinatura cancelada. Cobranças futuras não pagas foram removidas.");
}

/** Exclui a regra e as ocorrências futuras NÃO pagas. Ocorrências pagas permanecem (histórico). */
export async function deleteRecurringRule(id: string): Promise<ActionResult> {
  if (!zUuid.safeParse(id).success) return fail("Identificador inválido.");
  const { ctx, supabase } = await withContext();
  await supabase.from("transactions").delete().eq("recurring_rule_id", id).in("status", ["planned", "pending"]).gte("occurrence_date", todayISO());
  const { error } = await supabase.from("recurring_rules").delete().eq("id", id).eq("space_id", ctx.space.id);
  if (error) return fail(dbError(error));
  return done(undefined, "Recorrência excluída. Lançamentos já pagos foram mantidos.");
}

/**
 * Gera as obrigações do mês para todas as recorrências ativas.
 * - Idempotente: a restrição única (regra, data da ocorrência) impede duplicatas.
 * - Se já existir um lançamento manual equivalente no mês (mesma categoria/conta e valor), ele é VINCULADO à regra
 *   em vez de criar outro (evita duplicidade).
 * - Nada é marcado como pago: despesas nascem "pendentes" e receitas "previstas".
 */
export async function generateRecurring(month: string): Promise<ActionResult<{ created: number; linked: number }>> {
  if (!zMonth.safeParse(month).success) return fail("Mês inválido.");
  const { ctx, supabase } = await withContext();
  if (!ctx.canWrite) return fail("Seu perfil é somente leitura.");
  const from = monthStart(month);
  const to = monthEnd(month);
  const [{ data: rules, error }, { data: amounts }, { data: monthTx }] = await Promise.all([
    supabase.from("recurring_rules").select("*").eq("space_id", ctx.space.id).eq("active", true),
    supabase.from("recurring_rule_amounts").select("rule_id, effective_from, amount_cents").eq("space_id", ctx.space.id),
    supabase
      .from("transactions")
      .select("id, type, amount_cents, category_id, account_id, description, recurring_rule_id, competence_date")
      .eq("space_id", ctx.space.id)
      .gte("competence_date", from)
      .lte("competence_date", to),
  ]);
  if (error) return fail(dbError(error));
  let created = 0;
  let linked = 0;
  const used = new Set<string>();
  for (const r of rules ?? []) {
    const dates = occurrencesBetween(
      { frequency: r.frequency, start_date: r.start_date, end_date: r.end_date, day_of_month: r.day_of_month },
      from,
      to,
    );
    const history = (amounts ?? []).filter((a) => a.rule_id === r.id).map((a) => ({ effective_from: a.effective_from as string, amount_cents: num(a.amount_cents) }));
    for (const d of dates) {
      const cents = amountAt(history, d, num(r.amount_cents));
      if ((monthTx ?? []).some((t) => t.recurring_rule_id === r.id && monthOf(t.competence_date) === monthOf(d))) continue;
      const match = (monthTx ?? []).find(
        (t) =>
          !t.recurring_rule_id &&
          !used.has(t.id) &&
          t.type === r.type &&
          t.category_id === r.category_id &&
          (t.account_id === r.account_id || !r.account_id) &&
          (num(t.amount_cents) === cents || t.description.toLowerCase().includes(String(r.description).toLowerCase())),
      );
      if (match) {
        used.add(match.id);
        const { error: le } = await supabase.from("transactions").update({ recurring_rule_id: r.id, occurrence_date: d }).eq("id", match.id);
        if (!le) linked++;
        continue;
      }
      const { data: ins, error: ie } = await supabase
        .from("transactions")
        .upsert(
          {
            space_id: ctx.space.id,
            type: r.type,
            status: r.type === "income" || r.is_variable ? "planned" : "pending",
            amount_cents: cents,
            description: r.description,
            category_id: r.category_id,
            account_id: r.account_id,
            to_account_id: r.to_account_id,
            scope: r.scope,
            owner_member_id: r.owner_member_id,
            responsible_member_id: r.responsible_member_id,
            payment_method: r.payment_method,
            transaction_date: d,
            competence_date: d,
            due_date: d,
            recurring_rule_id: r.id,
            occurrence_date: d,
            notes: r.autopay ? "Débito automático — confirme quando o pagamento ocorrer." : null,
          },
          { onConflict: "recurring_rule_id,occurrence_date", ignoreDuplicates: true },
        )
        .select("id");
      if (ie) return fail(`${r.description}: ${dbError(ie)}`);
      created += ins?.length ?? 0;
    }
  }
  return done({ created, linked }, `${created} obrigação(ões) gerada(s)${linked ? `, ${linked} vinculada(s) a lançamentos existentes` : ""}.`);
}
