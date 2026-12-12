"use client";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTransition } from "react";
import { X } from "lucide-react";
import { NativeSelect } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useAppData } from "./app-data";
import { cn } from "@/lib/utils";

/** Filtros por pessoa, conta e categoria — refletidos na URL (compartilháveis e com "voltar" do navegador). */
export function FilterBar({ show = ["pessoa", "conta", "categoria"] }: { show?: Array<"pessoa" | "conta" | "categoria"> }) {
  const { members, accounts, categories } = useAppData();
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const [pending, start] = useTransition();
  const setParam = (k: string, v: string) => {
    const p = new URLSearchParams(sp.toString());
    if (v) p.set(k, v);
    else p.delete(k);
    start(() => router.push(`${pathname}${p.size ? `?${p}` : ""}`, { scroll: false }));
  };
  const any = show.some((k) => sp.get(k));
  return (
    <div className={cn("flex flex-wrap items-center gap-2", pending && "opacity-70")}>
      {show.includes("pessoa") ? (
        <NativeSelect className="h-9 w-auto min-w-32 text-xs" value={sp.get("pessoa") ?? ""} onChange={(e) => setParam("pessoa", e.target.value)} aria-label="Filtrar por pessoa">
          <option value="">Todas as pessoas</option>
          {members.map((m) => (
            <option key={m.id} value={m.id}>
              {m.display_name}
            </option>
          ))}
        </NativeSelect>
      ) : null}
      {show.includes("conta") ? (
        <NativeSelect className="h-9 w-auto min-w-32 text-xs" value={sp.get("conta") ?? ""} onChange={(e) => setParam("conta", e.target.value)} aria-label="Filtrar por conta">
          <option value="">Todas as contas</option>
          {accounts.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </NativeSelect>
      ) : null}
      {show.includes("categoria") ? (
        <NativeSelect className="h-9 w-auto min-w-32 text-xs" value={sp.get("categoria") ?? ""} onChange={(e) => setParam("categoria", e.target.value)} aria-label="Filtrar por categoria">
          <option value="">Todas as categorias</option>
          {categories
            .filter((c) => !c.parent_id && !c.archived)
            .map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
        </NativeSelect>
      ) : null}
      {any ? (
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            const p = new URLSearchParams(sp.toString());
            show.forEach((k) => p.delete(k));
            start(() => router.push(`${pathname}${p.size ? `?${p}` : ""}`, { scroll: false }));
          }}
        >
          <X /> Limpar
        </Button>
      ) : null}
    </div>
  );
}
