import { supabaseEnv } from "@/lib/supabase/env";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

/** Tela exibida quando as variáveis do Supabase não estão configuradas. */
export default function Configurar() {
  if (supabaseEnv()) redirect("/inicio");
  return (
    <main className="mx-auto max-w-xl p-8">
      <h1 className="text-xl font-semibold">Configure o Supabase</h1>
      <p className="mt-2 text-sm text-muted-foreground">O Finance Hub precisa de um projeto Supabase para autenticação e banco de dados.</p>
      <ol className="mt-4 list-decimal space-y-2 pl-5 text-sm">
        <li>Crie um projeto em supabase.com.</li>
        <li>Aplique as migrações de <code>supabase/migrations</code> (veja o README).</li>
        <li>
          Copie <code>.env.example</code> para <code>.env.local</code> e preencha <code>NEXT_PUBLIC_SUPABASE_URL</code> e <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code>.
        </li>
        <li>Reinicie o servidor.</li>
      </ol>
    </main>
  );
}
