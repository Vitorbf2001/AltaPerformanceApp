import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getUser } from "@/lib/data/context";
import { OnboardingForm } from "./form";

export const metadata: Metadata = { title: "Primeiros passos" };

export default async function Onboarding({ searchParams }: { searchParams: Promise<{ novo?: string }> }) {
  const user = await getUser();
  if (!user) redirect("/entrar");
  const sp = await searchParams;
  const supabase = await createClient();
  const { count } = await supabase.from("space_members").select("id", { count: "exact", head: true }).eq("user_id", user.id);
  if ((count ?? 0) > 0 && !sp.novo) redirect("/inicio");
  const name = (user.user_metadata?.display_name as string | undefined) ?? user.email?.split("@")[0] ?? "";
  return (
    <main className="grid min-h-dvh place-items-center bg-gradient-to-b from-accent/50 to-background px-4 py-10">
      <OnboardingForm defaultName={name} />
    </main>
  );
}
