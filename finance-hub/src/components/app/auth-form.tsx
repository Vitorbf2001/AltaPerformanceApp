"use client";
import Link from "next/link";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, Input } from "@/components/ui/input";
import { requestPasswordReset, signIn, signUp } from "@/lib/actions/auth";

export function AuthForm({ mode, next, notice }: { mode: "signin" | "signup"; next?: string; notice?: string }) {
  const [pending, start] = useTransition();
  const [info, setInfo] = useState<string | null>(notice ?? null);
  const [email, setEmail] = useState("");

  return (
    <Card className="p-6">
      <form
        className="flex flex-col gap-4"
        action={(fd) =>
          start(async () => {
            const payload = { email: String(fd.get("email") ?? ""), password: String(fd.get("password") ?? ""), next };
            const res = mode === "signin" ? await signIn(payload) : await signUp({ ...payload, name: String(fd.get("name") ?? "") });
            if (res && !res.ok) toast.error(res.error);
            else if (res?.message) setInfo(res.message);
          })
        }
      >
        {mode === "signup" ? (
          <Field label="Seu nome">
            <Input name="name" autoComplete="name" required maxLength={60} placeholder="Vitor" />
          </Field>
        ) : null}
        <Field label="E-mail">
          <Input name="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </Field>
        <Field label="Senha" hint={mode === "signup" ? "Mínimo de 8 caracteres." : undefined}>
          <Input name="password" type="password" autoComplete={mode === "signin" ? "current-password" : "new-password"} required minLength={8} />
        </Field>
        {info ? <p className="rounded-md bg-accent px-3 py-2 text-xs text-accent-foreground">{info}</p> : null}
        <Button type="submit" disabled={pending}>
          {pending ? "Aguarde..." : mode === "signin" ? "Entrar" : "Criar conta"}
        </Button>
      </form>
      <div className="mt-4 flex flex-col items-center gap-2 text-xs text-muted-foreground">
        {mode === "signin" ? (
          <>
            <button
              type="button"
              className="hover:text-foreground"
              onClick={() =>
                start(async () => {
                  const r = await requestPasswordReset(email);
                  if (!r.ok) toast.error(r.error);
                  else setInfo(r.message ?? null);
                })
              }
            >
              Esqueci minha senha
            </button>
            <span>
              Novo por aqui?{" "}
              <Link className="font-medium text-primary" href={`/cadastro${next ? `?next=${encodeURIComponent(next)}` : ""}`}>
                Criar conta
              </Link>
            </span>
          </>
        ) : (
          <span>
            Já tem conta?{" "}
            <Link className="font-medium text-primary" href={`/entrar${next ? `?next=${encodeURIComponent(next)}` : ""}`}>
              Entrar
            </Link>
          </span>
        )}
      </div>
    </Card>
  );
}
