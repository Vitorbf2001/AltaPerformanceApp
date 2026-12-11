import type { Metadata } from "next";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getUser } from "@/lib/data/context";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { AcceptInvite } from "./accept";

export const metadata: Metadata = { title: "Convite" };

export default async function Convite({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const user = await getUser();
  const next = `/convite/${token}`;
  type InviteInfo = { space_name: string; member_name: string; email: string; status: string; expired: boolean };
  let info: InviteInfo | null = null;
  if (user && /^[a-f0-9]{64}$/.test(token)) {
    const supabase = await createClient();
    const { data } = await supabase.rpc("get_invite", { p_token: token });
    info = (data as InviteInfo[] | null)?.[0] ?? null;
  }
  return (
    <main className="grid min-h-dvh place-items-center bg-gradient-to-b from-accent/50 to-background px-4">
      <Card className="w-full max-w-sm p-6 text-center">
        <h1 className="text-lg font-semibold">Convite para o Finance Hub</h1>
        {!user ? (
          <>
            <p className="mt-2 text-sm text-muted-foreground">Entre ou crie uma conta com o e-mail que recebeu o convite.</p>
            <div className="mt-5 flex flex-col gap-2">
              <Button asChild>
                <Link href={`/cadastro?next=${encodeURIComponent(next)}`}>Criar conta</Link>
              </Button>
              <Button asChild variant="outline">
                <Link href={`/entrar?next=${encodeURIComponent(next)}`}>Já tenho conta</Link>
              </Button>
            </div>
          </>
        ) : !info ? (
          <p className="mt-2 text-sm text-muted-foreground">Convite não encontrado.</p>
        ) : info.status !== "pending" || info.expired ? (
          <p className="mt-2 text-sm text-muted-foreground">Este convite {info.expired ? "expirou" : "já foi utilizado ou revogado"}. Peça um novo convite.</p>
        ) : (
          <>
            <p className="mt-2 text-sm text-muted-foreground">
              Você foi convidado(a) para participar de <strong className="text-foreground">{info.space_name}</strong> como <strong className="text-foreground">{info.member_name}</strong>.
            </p>
            {user.email?.toLowerCase() !== info.email.toLowerCase() ? (
              <p className="mt-3 rounded-md bg-negative/10 p-2 text-xs text-negative">Você está conectado como {user.email}, mas o convite é para outro e-mail.</p>
            ) : (
              <AcceptInvite token={token} />
            )}
          </>
        )}
      </Card>
    </main>
  );
}
