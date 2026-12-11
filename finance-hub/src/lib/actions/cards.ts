"use server";
import { z } from "zod";
import { dbError, done, fail, parseOrFail, withContext, zDate, zPositiveMoney, zUuid, type ActionResult } from "./util";

const paySchema = z.object({
  card_id: zUuid,
  from_account_id: zUuid,
  amount: zPositiveMoney,
  date: zDate,
  invoice_label: z.string().max(40),
});

/**
 * Pagamento de fatura = TRANSFERÊNCIA da conta corrente para o cartão.
 * Reduz o saldo bancário e quita a dívida, sem gerar nova despesa (as compras já
 * foram contadas como consumo na data da compra).
 */
export async function payInvoice(input: z.input<typeof paySchema>): Promise<ActionResult> {
  const parsed = parseOrFail(paySchema, input);
  if ("error" in parsed) return fail(parsed.error);
  const v = parsed.data;
  const { ctx, supabase } = await withContext();
  if (!ctx.canWrite) return fail("Seu perfil é somente leitura.");
  const [{ data: card }, { data: from }, { data: cat }] = await Promise.all([
    supabase.from("accounts").select("id, name, kind, scope, owner_member_id").eq("id", v.card_id).single(),
    supabase.from("accounts").select("id, kind, scope, owner_member_id").eq("id", v.from_account_id).single(),
    supabase.from("categories").select("id").eq("space_id", ctx.space.id).eq("kind", "transfer").ilike("name", "Pagamento de fatura").limit(1),
  ]);
  if (!card || card.kind !== "credit_card") return fail("Cartão não encontrado.");
  if (!from || from.kind === "credit_card") return fail("Escolha a conta de onde sai o pagamento.");
  const personal = from.scope === "personal" || card.scope === "personal";
  const owner = (from.scope === "personal" ? from.owner_member_id : card.scope === "personal" ? card.owner_member_id : ctx.me.id) as string;
  const { error } = await supabase.from("transactions").insert({
    space_id: ctx.space.id,
    type: "transfer",
    status: "paid",
    amount_cents: v.amount,
    description: `Pagamento fatura ${card.name} — ${v.invoice_label}`.slice(0, 140),
    category_id: cat?.[0]?.id ?? null,
    account_id: from.id,
    to_account_id: card.id,
    scope: personal ? "personal" : "shared",
    owner_member_id: owner,
    responsible_member_id: ctx.me.id,
    payment_method: "transfer",
    transaction_date: v.date,
    competence_date: v.date,
    paid_date: v.date,
  });
  if (error) return fail(dbError(error));
  return done(undefined, "Pagamento da fatura registrado.");
}
