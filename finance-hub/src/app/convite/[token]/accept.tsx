"use client";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { acceptInvite } from "@/lib/actions/space";

export function AcceptInvite({ token }: { token: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <Button
      className="mt-5 w-full"
      disabled={pending}
      onClick={() =>
        start(async () => {
          const r = await acceptInvite(token);
          if (!r.ok) toast.error(r.error);
          else {
            toast.success("Bem-vindo(a)!");
            router.push("/inicio");
          }
        })
      }
    >
      {pending ? "Entrando..." : "Aceitar convite"}
    </Button>
  );
}
