export const dynamic = "force-static";

export default function Offline() {
  return (
    <main className="grid min-h-dvh place-items-center p-6 text-center">
      <div>
        <h1 className="text-lg font-semibold">Você está sem conexão</h1>
        <p className="mt-2 text-sm text-muted-foreground">Os dados financeiros não ficam salvos no aparelho por segurança. Reconecte-se para continuar.</p>
      </div>
    </main>
  );
}
