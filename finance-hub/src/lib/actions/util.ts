import "server-only";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getAppContext } from "@/lib/data/context";
import { isISODate, isMonthKey } from "@/lib/finance/dates";
import { parseMoney } from "@/lib/finance/money";

export type ActionResult<T = undefined> = { ok: true; data?: T; message?: string } | { ok: false; error: string };

/** Traduz erros do banco para mensagens amigáveis (as exceções dos triggers já vêm em português). */
export function dbError(e: { message: string; code?: string } | null | undefined): string {
  if (!e) return "Erro desconhecido.";
  const m = e.message ?? "";
  if (/row-level security|permission denied/i.test(m)) return "Você não tem permissão para esta operação.";
  if (e.code === "23505" || /duplicate key/i.test(m)) return "Registro duplicado: já existe um item igual.";
  if (/violates foreign key/i.test(m)) return "Este item está em uso por outros registros.";
  if (/tx_amount_valid/.test(m)) return "Informe um valor maior que zero.";
  if (/tx_transfer_accounts/.test(m)) return "Transferências precisam de conta de origem e destino diferentes.";
  if (/tx_paid_has_date/.test(m)) return "Informe a data de pagamento.";
  if (/check constraint/i.test(m)) return "Dados inválidos. Revise os campos.";
  return m;
}

export function fail(error: string): ActionResult<never> {
  return { ok: false, error };
}

export async function withContext() {
  const ctx = await getAppContext();
  const supabase = await createClient();
  return { ctx, supabase };
}

export function done<T>(data?: T, message?: string): ActionResult<T> {
  revalidatePath("/", "layout");
  return { ok: true, data, message };
}

// ---------- Validadores zod reutilizáveis ------------------------------
export const zMoney = z
  .union([z.string(), z.number()])
  .transform((v, ctx) => {
    const c = parseMoney(v);
    if (c === null) {
      ctx.addIssue({ code: "custom", message: "Valor inválido." });
      return z.NEVER;
    }
    return c;
  });
export const zPositiveMoney = zMoney.refine((v) => v > 0, "O valor deve ser maior que zero.").refine((v) => v <= 100_000_000_00, "Valor muito alto.");
export const zDate = z.string().refine(isISODate, "Data inválida.");
export const zOptDate = z
  .string()
  .optional()
  .nullable()
  .transform((v) => (v ? v : null))
  .refine((v) => v === null || isISODate(v), "Data inválida.");
export const zMonth = z.string().refine(isMonthKey, "Mês inválido.");
export const zUuid = z.string().uuid("Identificador inválido.");
export const zOptUuid = z
  .string()
  .optional()
  .nullable()
  .transform((v) => (v ? v : null))
  .refine((v) => v === null || z.string().uuid().safeParse(v).success, "Identificador inválido.");

export function parseOrFail<T extends z.ZodTypeAny>(schema: T, input: unknown): { data: z.infer<T> } | { error: string } {
  const r = schema.safeParse(input);
  if (!r.success) return { error: r.error.issues[0]?.message ?? "Dados inválidos." };
  return { data: r.data };
}
