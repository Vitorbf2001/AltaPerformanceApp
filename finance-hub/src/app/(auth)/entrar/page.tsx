import type { Metadata } from "next";
import { AuthForm } from "@/components/app/auth-form";

export const metadata: Metadata = { title: "Entrar" };

export default async function Entrar({ searchParams }: { searchParams: Promise<{ next?: string; erro?: string }> }) {
  const sp = await searchParams;
  return <AuthForm mode="signin" next={sp.next} notice={sp.erro === "link" ? "O link expirou ou é inválido. Entre ou solicite outro." : undefined} />;
}
