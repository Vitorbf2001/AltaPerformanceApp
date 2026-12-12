"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { createSpace } from "@/lib/actions/space";

export function OnboardingForm({ defaultName }: { defaultName: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [seed, setSeed] = useState(true);
  return (
    <Card className="w-full max-w-md p-6">
      <h1 className="text-lg font-semibold">Crie seu espaço financeiro</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        O espaço reúne as finanças compartilhadas. Cada pessoa mantém suas contas e gastos pessoais privados, a menos que autorize o compartilhamento.
      </p>
      <form
        className="mt-5 flex flex-col gap-4"
        action={(fd) =>
          start(async () => {
            const res = await createSpace({
              name: String(fd.get("name")),
              displayName: String(fd.get("displayName")),
              partnerName: String(fd.get("partnerName") ?? ""),
              seedExample: seed,
            });
            if (!res.ok) toast.error(res.error);
            else {
              toast.success("Espaço criado!");
              router.push(seed ? "/planejamento" : "/inicio");
            }
          })
        }
      >
        <Field label="Nome do espaço">
          <Input name="name" defaultValue="Casa" required maxLength={80} />
        </Field>
        <Field label="Como você quer ser chamado">
          <Input name="displayName" defaultValue={defaultName} required maxLength={60} />
        </Field>
        <div className="flex items-start justify-between gap-4 rounded-lg border p-3">
          <div>
            <p className="text-sm font-medium">Carregar planejamento de exemplo</p>
            <p className="text-xs text-muted-foreground">
              Rendas (R$ 2.649 + R$ 2.800), despesas planejadas (R$ 3.229,75), distribuição do saldo e a conta “Nubank — Apartamento”. Tudo editável. Nenhuma transação é criada como paga.
            </p>
          </div>
          <Switch checked={seed} onCheckedChange={setSeed} aria-label="Carregar exemplo" />
        </div>
        {seed ? (
          <Field label="Nome da outra pessoa" hint="Ela poderá ser convidada por e-mail depois, em Configurações.">
            <Input name="partnerName" defaultValue="Giulia" maxLength={60} />
          </Field>
        ) : null}
        <Button type="submit" disabled={pending}>
          {pending ? "Criando..." : "Criar espaço"}
        </Button>
      </form>
    </Card>
  );
}
