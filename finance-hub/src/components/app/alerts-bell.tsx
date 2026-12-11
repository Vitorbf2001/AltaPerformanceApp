"use client";
import Link from "next/link";
import { Bell, AlertOctagon, AlertTriangle, Info } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown";
import type { AppAlert } from "@/lib/finance/calendar";
import { cn } from "@/lib/utils";

const ICON = { critical: AlertOctagon, warning: AlertTriangle, info: Info } as const;

/** Notificações dentro do aplicativo. Push no celular: etapa posterior. */
export function AlertsBell({ alerts }: { alerts: AppAlert[] }) {
  const critical = alerts.filter((a) => a.level === "critical").length;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" aria-label={`Alertas (${alerts.length})`} className="relative">
          <Bell />
          {alerts.length ? (
            <span className={cn("absolute right-1 top-1 grid min-w-4 place-items-center rounded-full px-1 text-[9px] font-semibold leading-4 text-white", critical ? "bg-negative" : "bg-warning")}>
              {alerts.length > 9 ? "9+" : alerts.length}
            </span>
          ) : null}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="max-h-[70dvh] w-80 overflow-y-auto">
        <DropdownMenuLabel>Alertas</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {alerts.length === 0 ? <p className="px-2.5 py-4 text-center text-sm text-muted-foreground">Tudo em dia.</p> : null}
        {alerts.slice(0, 20).map((a) => {
          const Icon = ICON[a.level];
          return (
            <DropdownMenuItem key={a.id} asChild className="items-start">
              <Link href={a.href}>
                <Icon className={cn("mt-0.5", a.level === "critical" ? "!text-negative" : a.level === "warning" ? "!text-warning" : "")} />
                <span className="min-w-0">
                  <span className="block text-sm leading-snug">{a.title}</span>
                  <span className="block text-[11px] text-muted-foreground">{a.detail}</span>
                </span>
              </Link>
            </DropdownMenuItem>
          );
        })}
        {alerts.length > 20 ? <p className="px-2.5 py-2 text-center text-[11px] text-muted-foreground">+{alerts.length - 20} alertas — veja o calendário.</p> : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
