"use server";
import { z } from "zod";
import { dbError, done, fail, parseOrFail, withContext, zDate, zMoney, zOptDate, zOptUuid, zPositiveMoney, zUuid, type ActionResult } from "./util";

const goalSchema = z
  .object({
    id: zOptUuid,
    name: z.string().trim().min(1, "Informe o nome da meta.").max(60),
    kind: z.enum(["goal", "emergency"]),
    target: z.union([z.string(), z.number()]).optional().nullable(),
    emergency_months: z.coerce.number().min(1).max(24).optional().nullable(),
    initial: z.union([z.string(), z.number()]).optional().nullable(),
    monthly: z.union([z.string(), z.number()]).optional().nullable(),
    deadline: zOptDate,
    account_id: zOptUuid,
    category_id: zOptUuid,
    scope: z.enum(["personal", "shared"]),
    responsible_member_ids: z.array(zUuid).max(10),
    color: z.string().regex(/^#[0-9a-f]{6}$/i).optional(),
    notes: z.string().max(500).optional().nullable(),
  });

export type GoalInput = z.input<typeof goalSchema>;

const optMoney = (v: string | number | null | undefined) => {
  if (v === null || v === undefined || v === "") return { ok: true as const, value: 0 };
  const r = zMoney.safeParse(v);
  return r.success && r.data >= 0 ? { ok: true as const, value: r.data } : { ok: false as const };
};

export async function saveGoal(input: GoalInput): Promise<ActionResult<{ id: string }>> {
  const parsed = parseOrFail(goalSchema, input);
  if ("error" in parsed) return fail(parsed.error);
  const v = parsed.data;
  const target = optMoney(v.target);
  const initial = optMoney(v.initial);
  const monthly = optMoney(v.monthly);
  if (!target.ok || !initial.ok || !monthly.ok) return fail("Valor inválido.");
  if (v.kind === "goal" && target.value <= 0) return fail("Informe o valor desejado.");
  if (v.kind === "emergency" && target.value <= 0 && !v.emergency_months) return fail("Informe quantos meses de despesas essenciais a reserva deve cobrir.");
  const { ctx, supabase } = await withContext();
  if (!ctx.canWrite) return fail("Seu perfil é somente leitura.");
  const owner = v.scope === "personal" ? ctx.me.id : null;
  const row = {
    space_id: ctx.space.id,
    name: v.name,
    kind: v.kind,
    target_cents: target.value > 0 ? target.value : null,
    emergency_months: v.kind === "emergency" ? (v.emergency_months ?? 6) : null,
    initial_cents: initial.value,
    monthly_cents: monthly.value,
    deadline: v.deadline,
    account_id: v.account_id,
    category_id: v.category_id,
    scope: v.scope,
    owner_member_id: owner,
    responsible_member_ids: v.responsible_member_ids,
    color: v.color ?? "#0891b2",
    notes: v.notes?.trim() || null,
  };
  if (v.id) {
    const { error } = await supabase.from("goals").update(row).eq("id", v.id).eq("space_id", ctx.space.id);
    if (error) return fail(dbError(error));
    return done({ id: v.id }, "Meta atualizada.");
  }
  const { data, error } = await supabase.from("goals").insert(row).select("id").single();
  if (error) {
    if (/goals_one_emergency/.test(error.message)) return fail("Já existe uma reserva de emergência ativa neste espaço.");
    return fail(dbError(error));
  }
  return done({ id: data.id as string }, "Meta criada.");
}

export async function archiveGoal(id: string, archived: boolean): Promise<ActionResult> {
  if (!zUuid.safeParse(id).success) return fail("Identificador inválido.");
  const { ctx, supabase } = await withContext();
  const { error } = await supabase.from("goals").update({ archived }).eq("id", id).eq("space_id", ctx.space.id);
  if (error) return fail(dbError(error));
  return done(undefined, archived ? "Meta arquivada." : "Meta reativada.");
}

/** Exclui a meta. Os aportes continuam como transferências (o vínculo é removido); o dinheiro não some. */
export async function deleteGoal(id: string): Promise<ActionResult> {
  if (!zUuid.safeParse(id).success) return fail("Identificador inválido.");
  const { ctx, supabase } = await withContext();
  const { error, count } = await supabase.from("goals").delete({ count: "exact" }).eq("id", id).eq("space_id", ctx.space.id);
  if (error) return fail(dbError(error));
  if (!count) return fail("Meta não encontrada ou sem permissão.");
  return done(undefined, "Meta excluída. As transferências já feitas foram mantidas.");
}

const movementSchema = z.object({
  goal_id: zUuid,
  direction: z.enum(["in", "out"]),
  amount: zPositiveMoney,
  /** Conta de onde sai o aporte (ou para onde vai a retirada). */
  other_account_id: zUuid,
  date: zDate,
  status: z.enum(["paid", "pending", "planned"]),
  notes: z.string().max(500).optional().nullable(),
});

/**
 * Aporte ou retirada: uma TRANSFERÊNCIA entre a conta escolhida e a conta da meta,
 * com a categoria da meta. Nunca é despesa nem receita.
 */
export async function saveGoalMovement(input: z.input<typeof movementSchema>): Promise<ActionResult> {
  const parsed = parseOrFail(movementSchema, input);
  if ("error" in parsed) return fail(parsed.error);
  const v = parsed.data;
  const { ctx, supabase } = await withContext();
  if (!ctx.canWrite) return fail("Seu perfil é somente leitura.");
  const { data: goal, error: ge } = await supabase.from("goals").select("id, name, account_id, category_id, scope").eq("id", v.goal_id).single();
  if (ge || !goal) return fail("Meta não encontrada.");
  if (!goal.account_id) return fail("Vincule uma conta à meta antes de registrar aportes.");
  if (goal.account_id === v.other_account_id) return fail("Escolha uma conta diferente da conta da meta.");
  const { data: other } = await supabase.from("accounts").select("scope, owner_member_id").eq("id", v.other_account_id).single();
  if (!other) return fail("Conta não encontrada.");
  // Transferência de/para conta pessoal pertence a quem é dono da conta pessoal.
  const personal = other.scope === "personal" || goal.scope === "personal";
  const owner = other.scope === "personal" ? (other.owner_member_id as string) : ctx.me.id;
  const from = v.direction === "in" ? v.other_account_id : goal.account_id;
  const to = v.direction === "in" ? goal.account_id : v.other_account_id;
  const { error } = await supabase.from("transactions").insert({
    space_id: ctx.space.id,
    type: "transfer",
    status: v.status,
    amount_cents: v.amount,
    description: `${v.direction === "in" ? "Aporte" : "Retirada"}: ${goal.name}`.slice(0, 140),
    category_id: goal.category_id,
    account_id: from,
    to_account_id: to,
    scope: personal ? "personal" : "shared",
    owner_member_id: owner,
    responsible_member_id: ctx.me.id,
    payment_method: "transfer",
    transaction_date: v.date,
    competence_date: v.date,
    due_date: v.status === "paid" ? null : v.date,
    paid_date: v.status === "paid" ? v.date : null,
    goal_id: goal.id,
    notes: v.notes?.trim() || null,
  });
  if (error) return fail(dbError(error));
  return done(undefined, v.direction === "in" ? "Aporte registrado." : "Retirada registrada.");
}

