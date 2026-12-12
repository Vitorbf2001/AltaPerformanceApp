"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { fail, parseOrFail, type ActionResult } from "./util";

const credentials = z.object({
  email: z.string().trim().toLowerCase().email("E-mail inválido."),
  password: z.string().min(8, "A senha precisa ter ao menos 8 caracteres.").max(72),
});

function safeNext(next: unknown): string {
  return typeof next === "string" && next.startsWith("/") && !next.startsWith("//") ? next : "/inicio";
}

export async function signIn(input: { email: string; password: string; next?: string }): Promise<ActionResult> {
  const parsed = parseOrFail(credentials, input);
  if ("error" in parsed) return fail(parsed.error);
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) {
    if (/confirm/i.test(error.message)) return fail("Confirme seu e-mail antes de entrar (verifique a caixa de entrada).");
    return fail("E-mail ou senha incorretos.");
  }
  redirect(safeNext(input.next));
}

export async function signUp(input: { name: string; email: string; password: string; next?: string }): Promise<ActionResult> {
  const parsed = parseOrFail(credentials.extend({ name: z.string().trim().min(1, "Informe seu nome.").max(60) }), input);
  if ("error" in parsed) return fail(parsed.error);
  const supabase = await createClient();
  const site = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      data: { display_name: parsed.data.name },
      emailRedirectTo: `${site}/auth/callback?next=${encodeURIComponent(safeNext(input.next))}`,
    },
  });
  if (error) return fail(error.message.includes("registered") ? "Este e-mail já está cadastrado." : error.message);
  if (!data.session) return { ok: true, message: "Conta criada! Enviamos um link de confirmação para o seu e-mail." };
  redirect(safeNext(input.next));
}

export async function signOut(): Promise<void> {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/entrar");
}

export async function requestPasswordReset(email: string): Promise<ActionResult> {
  const parsed = parseOrFail(z.string().trim().email("E-mail inválido."), email);
  if ("error" in parsed) return fail(parsed.error);
  const supabase = await createClient();
  const site = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
  await supabase.auth.resetPasswordForEmail(parsed.data, { redirectTo: `${site}/auth/callback?next=/configuracoes` });
  // Sempre a mesma resposta, para não revelar quais e-mails existem.
  return { ok: true, message: "Se o e-mail estiver cadastrado, você receberá um link para redefinir a senha." };
}
