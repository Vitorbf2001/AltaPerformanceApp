"use server";
import { z } from "zod";
import { buildInstallments } from "@/lib/finance/installments";
import { todayISO } from "@/lib/finance/dates";
import { findPossibleDuplicates } from "@/lib/finance/duplicates";
import { num } from "@/lib/data/rows";
import {
  dbError,
  done,
  fail,
  parseOrFail,
  withContext,
  zDate,
  zOptDate,
  zOptUuid,
  zPositiveMoney,
  zUuid,
  type ActionResult,
} from "./util";

const paymentMethods = ["pix", "debit", "credit", "cash", "boleto", "transfer", "auto_debit", "other"] as const;

const txSchema = z
  .object({
    id: zOptUuid,
    type: z.enum(["income", "expense", "transfer", "adjustment"]),
    status: z.enum(["planned", "pending", "paid", "cancelled"]),
    amount: z.union([z.string(), z.number()]),
    adjustmentSign: z.enum(["+", "-"]).optional(),
    description: z.string().trim().min(1, "Informe uma descrição.").max(140),
    category_id: zOptUuid,
    subcategory_id: zOptUuid,
    account_id: zOptUuid,
    to_account_id: zOptUuid,
    scope: z.enum(["personal", "shared"]),
    responsible_member_id: zUuid,
    payment_method: z.enum(paymentMethods).optional().nullable(),
    transaction_date: zDate,
    competence_date: zOptDate,
    due_date: zOptDate,
    paid_date: zOptDate,
    notes: z.string().max(1000).optional().nullable(),
    tags: z.array(z.string().trim().min(1).max(30)).max(20).optional(),
    installments: z.coerce.number().int().min(1).max(120).optional(),
    ignoreDuplicates: z.boolean().optional(),
  })
  .superRefine((v, ctx) => {
    if (v.type === "transfer" && (!v.account_id || !v.to_account_id))
      ctx.addIssue({ code: "custom", message: "Transferência exige conta de origem e destino." });
    if (v.type === "transfer" && v.account_id === v.to_account_id)
      ctx.addIssue({ code: "custom", message: "Origem e destino devem ser diferentes." });
    if (v.type === "adjustment" && !v.account_id) ctx.addIssue({ code: "custom", message: "Ajuste exige uma conta." });
  });

export type TxInput = z.input<typeof txSchema>;

/** Cria ou edita uma transação. Com `installments > 1` (somente criação) gera as parcelas mensais. */
export async function saveTransaction(input: TxInput): Promise<ActionResult<{ ids: string[]; duplicates?: Array<{ id: string; description: string; date: string }> }>> {
  const parsed = parseOrFail(txSchema, input);
  if ("error" in parsed) return fail(parsed.error);
  const v = parsed.data;
  const { ctx, supabase } = await withContext();
  if (!ctx.canWrite) return fail("Seu perfil é somente leitura.");

  const amount = zPositiveMoney.safeParse(v.amount);
  if (!amount.success) return fail(amount.error.issues[0]?.message ?? "Valor inválido.");
  let cents = amount.data;
  if (v.type === "adjustment" && v.adjustmentSign === "-") cents = -cents;

  // Pessoal pertence ao responsável; compartilhado tem o responsável como "dono" para fins de autoria.
  const owner = v.responsible_member_id;
  if (v.scope === "personal" && owner !== ctx.me.id) {
    const m = ctx.members.find((x) => x.id === owner);
    if (!(m && m.user_id === null && ctx.isAdmin)) return fail("Você só pode lançar despesas pessoais em seu próprio nome.");
  }

  const paidDate = v.status === "paid" ? (v.paid_date ?? v.transaction_date) : null;
  const row = {
    space_id: ctx.space.id,
    type: v.type,
    status: v.status,
    amount_cents: cents,
    description: v.description,
    category_id: v.category_id,
    subcategory_id: v.subcategory_id,
    account_id: v.account_id,
    to_account_id: v.type === "transfer" ? v.to_account_id : null,
    scope: v.scope,
    owner_member_id: owner,
    responsible_member_id: v.responsible_member_id,
    payment_method: v.payment_method ?? null,
    transaction_date: v.transaction_date,
    competence_date: v.competence_date ?? v.transaction_date,
    due_date: v.due_date,
    paid_date: paidDate,
    notes: v.notes?.trim() || null,
    tags: v.tags ?? [],
  };

  if (v.id) {
    const { error } = await supabase.from("transactions").update(row).eq("id", v.id).eq("space_id", ctx.space.id);
    if (error) return fail(dbError(error));
    return done({ ids: [v.id] }, "Transação atualizada.");
  }

  // Prevenção de duplicidade: avisa antes de gravar algo muito parecido.
  if (!v.ignoreDuplicates && (v.installments ?? 1) === 1) {
    const from = new Date(v.transaction_date);
    from.setDate(from.getDate() - 4);
    const to = new Date(v.transaction_date);
    to.setDate(to.getDate() + 4);
    const { data: near } = await supabase
      .from("transactions")
      .select("id, type, amount_cents, transaction_date, account_id, description, status")
      .eq("space_id", ctx.space.id)
      .eq("amount_cents", cents)
      .gte("transaction_date", from.toISOString().slice(0, 10))
      .lte("transaction_date", to.toISOString().slice(0, 10));
    const dups = findPossibleDuplicates(
      { type: v.type, amount_cents: cents, transaction_date: v.transaction_date, account_id: v.account_id, description: v.description },
      (near ?? []).map((n) => ({ ...n, amount_cents: num(n.amount_cents) })),
    );
    if (dups.length > 0) {
      return {
        ok: true,
        data: {
          ids: [],
          duplicates: dups.map((d) => ({ id: d.tx.id as string, description: d.tx.description, date: d.tx.transaction_date })),
        },
      };
    }
  }

  const n = v.installments ?? 1;
  let rows: Array<Record<string, unknown>> = [row];
  if (n > 1) {
    if (v.type !== "expense") return fail("Parcelamento disponível apenas para despesas.");
    let onCard = v.payment_method === "credit";
    if (v.account_id) {
      const { data: acc } = await supabase.from("accounts").select("kind").eq("id", v.account_id).single();
      onCard = onCard || acc?.kind === "credit_card";
    }
    const group = crypto.randomUUID();
    rows = buildInstallments(cents, n, v.transaction_date).map((p) => {
      // Cartão: cada parcela é consumo realizado no mês em que entra na fatura (o caixa sai ao pagar a fatura).
      // Demais meios (boleto, carnê): parcelas futuras ficam PENDENTES até a confirmação do pagamento.
      const first = p.number === 1;
      const status = onCard ? "paid" : first ? row.status : "pending";
      return {
        ...row,
        amount_cents: p.amount,
        description: `${v.description} (${p.number}/${p.total})`.slice(0, 140),
        transaction_date: p.date,
        competence_date: p.date,
        due_date: onCard ? null : first ? (row.due_date ?? p.date) : p.date,
        status,
        paid_date: status === "paid" ? (first && row.paid_date ? row.paid_date : p.date) : null,
        installment_group_id: group,
        installment_number: p.number,
        installment_total: p.total,
      };
    });
  }
  const { data, error } = await supabase.from("transactions").insert(rows).select("id");
  if (error) return fail(dbError(error));
  return done({ ids: (data ?? []).map((d) => d.id as string) }, n > 1 ? `${n} parcelas criadas.` : "Transação registrada.");
}

export async function deleteTransaction(id: string, scope: "one" | "installments" = "one"): Promise<ActionResult> {
  if (!zUuid.safeParse(id).success) return fail("Identificador inválido.");
  const { ctx, supabase } = await withContext();
  if (scope === "installments") {
    const { data } = await supabase.from("transactions").select("installment_group_id, installment_number").eq("id", id).single();
    if (data?.installment_group_id) {
      const { error } = await supabase
        .from("transactions")
        .delete()
        .eq("space_id", ctx.space.id)
        .eq("installment_group_id", data.installment_group_id)
        .gte("installment_number", data.installment_number ?? 1)
        .neq("status", "paid");
      if (error) return fail(dbError(error));
      return done(undefined, "Parcelas futuras não pagas excluídas.");
    }
  }
  const { error, count } = await supabase.from("transactions").delete({ count: "exact" }).eq("id", id).eq("space_id", ctx.space.id);
  if (error) return fail(dbError(error));
  if (!count) return fail("Transação não encontrada ou sem permissão.");
  return done(undefined, "Transação excluída.");
}

export async function duplicateTransaction(id: string): Promise<ActionResult<{ id: string }>> {
  if (!zUuid.safeParse(id).success) return fail("Identificador inválido.");
  const { ctx, supabase } = await withContext();
  const { data: t, error } = await supabase.from("transactions").select("*").eq("id", id).single();
  if (error || !t) return fail("Transação não encontrada.");
  const today = todayISO();
  const copy = {
    space_id: ctx.space.id,
    type: t.type,
    status: t.status === "cancelled" ? "pending" : t.status,
    amount_cents: Math.abs(num(t.amount_cents)) * (t.type === "adjustment" && num(t.amount_cents) < 0 ? -1 : 1),
    description: t.description,
    category_id: t.category_id,
    subcategory_id: t.subcategory_id,
    account_id: t.account_id,
    to_account_id: t.to_account_id,
    scope: t.scope,
    owner_member_id: t.owner_member_id,
    responsible_member_id: t.responsible_member_id,
    payment_method: t.payment_method,
    transaction_date: today,
    competence_date: today,
    due_date: null,
    paid_date: t.status === "paid" ? today : null,
    notes: t.notes,
    tags: t.tags,
    goal_id: t.goal_id,
  };
  const { data, error: e2 } = await supabase.from("transactions").insert(copy).select("id").single();
  if (e2) return fail(dbError(e2));
  return done({ id: data.id as string }, "Transação duplicada com a data de hoje.");
}

/** Confirma pagamento/recebimento (nunca automático: exige ação do usuário). */
export async function markPaid(id: string, paidDate?: string): Promise<ActionResult> {
  if (!zUuid.safeParse(id).success) return fail("Identificador inválido.");
  const date = paidDate && zDate.safeParse(paidDate).success ? paidDate : todayISO();
  const { ctx, supabase } = await withContext();
  const { error, count } = await supabase
    .from("transactions")
    .update({ status: "paid", paid_date: date }, { count: "exact" })
    .eq("id", id)
    .eq("space_id", ctx.space.id);
  if (error) return fail(dbError(error));
  if (!count) return fail("Sem permissão para alterar esta transação.");
  return done(undefined, "Marcado como pago.");
}

export async function setStatus(id: string, status: "planned" | "pending" | "cancelled"): Promise<ActionResult> {
  if (!zUuid.safeParse(id).success) return fail("Identificador inválido.");
  const { ctx, supabase } = await withContext();
  const { error } = await supabase.from("transactions").update({ status, paid_date: null }).eq("id", id).eq("space_id", ctx.space.id);
  if (error) return fail(dbError(error));
  return done(undefined, status === "cancelled" ? "Transação cancelada." : "Status atualizado.");
}

/**
 * Pagamento parcial: a parte paga vira um novo lançamento PAGO e o original
 * continua pendente com o saldo restante. A soma permanece igual ao valor original.
 */
export async function partialPayment(id: string, amount: string, paidDate: string): Promise<ActionResult> {
  const parsed = parseOrFail(z.object({ id: zUuid, amount: zPositiveMoney, paidDate: zDate }), { id, amount, paidDate });
  if ("error" in parsed) return fail(parsed.error);
  const { ctx, supabase } = await withContext();
  const { data: t, error } = await supabase.from("transactions").select("*").eq("id", id).single();
  if (error || !t) return fail("Transação não encontrada.");
  const total = num(t.amount_cents);
  const part = parsed.data.amount;
  if (t.status === "paid" || t.status === "cancelled") return fail("Somente lançamentos em aberto aceitam pagamento parcial.");
  if (part >= total) return fail("Para quitar o valor total, use 'Marcar como pago'.");
  const { id: _omit, created_at: _c, updated_at: _u, created_by: _cb, updated_by: _ub, recurring_rule_id: _r, occurrence_date: _o, import_fingerprint: _f, receipt_path: _rp, ...rest } = t;
  const { error: e1 } = await supabase.from("transactions").insert({
    ...rest,
    space_id: ctx.space.id,
    amount_cents: part,
    status: "paid",
    paid_date: parsed.data.paidDate,
    description: `${t.description} (parcial)`,
    notes: [t.notes, `Pagamento parcial do lançamento ${id}`].filter(Boolean).join("\n"),
  });
  if (e1) return fail(dbError(e1));
  const { error: e2 } = await supabase.from("transactions").update({ amount_cents: total - part }).eq("id", id);
  if (e2) return fail(dbError(e2));
  return done(undefined, "Pagamento parcial registrado.");
}

/** Estorno rastreável: lançamento negativo vinculado ao original, na competência de hoje. */
export async function reverseTransaction(id: string): Promise<ActionResult> {
  if (!zUuid.safeParse(id).success) return fail("Identificador inválido.");
  const { ctx, supabase } = await withContext();
  const { data: t, error } = await supabase.from("transactions").select("*").eq("id", id).single();
  if (error || !t) return fail("Transação não encontrada.");
  if (t.status !== "paid") return fail("Somente lançamentos pagos podem ser estornados. Para os demais, cancele.");
  if (t.reversal_of) return fail("Este lançamento já é um estorno.");
  const { data: existing } = await supabase.from("transactions").select("id").eq("reversal_of", id).limit(1);
  if (existing && existing.length) return fail("Esta transação já foi estornada.");
  const today = todayISO();
  const { error: e2 } = await supabase.from("transactions").insert({
    space_id: ctx.space.id,
    type: t.type,
    status: "paid",
    amount_cents: -num(t.amount_cents),
    description: `Estorno: ${t.description}`.slice(0, 140),
    category_id: t.category_id,
    subcategory_id: t.subcategory_id,
    account_id: t.account_id,
    to_account_id: t.to_account_id,
    scope: t.scope,
    owner_member_id: t.owner_member_id,
    responsible_member_id: t.responsible_member_id,
    payment_method: t.payment_method,
    transaction_date: today,
    competence_date: today,
    paid_date: today,
    reversal_of: id,
    goal_id: t.goal_id,
    notes: `Estorno do lançamento de ${t.transaction_date}`,
  });
  if (e2) return fail(dbError(e2));
  return done(undefined, "Estorno registrado.");
}
