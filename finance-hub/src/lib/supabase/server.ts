import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { requireSupabaseEnv } from "./env";

/** Cliente Supabase para Server Components / Server Actions / Route Handlers (sessão via cookies; RLS sempre ativo). */
export async function createClient() {
  // cookies() primeiro: marca a rota como dinâmica (dados por usuário nunca são pré-renderizados).
  const cookieStore = await cookies();
  const { url, anonKey } = requireSupabaseEnv();
  return createServerClient(url, anonKey, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (toSet) => {
        try {
          for (const { name, value, options } of toSet) cookieStore.set(name, value, options);
        } catch {
          // Chamado a partir de um Server Component: o proxy renova a sessão.
        }
      },
    },
  });
}
