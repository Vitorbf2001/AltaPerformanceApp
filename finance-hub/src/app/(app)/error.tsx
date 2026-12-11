"use client";
import { Button } from "@/components/ui/button";

export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="mx-auto max-w-md rounded-xl border p-6 text-center">
      <h2 className="font-semibold">Não foi possível carregar esta página</h2>
      <p className="mt-2 text-sm text-muted-foreground">{error.message || "Erro inesperado."}</p>
      <Button className="mt-4" onClick={reset}>
        Tentar novamente
      </Button>
    </div>
  );
}
