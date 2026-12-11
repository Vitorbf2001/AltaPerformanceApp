"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTransition } from "react";
import { Plus, Menu, LogOut, Check, Wallet } from "lucide-react";
import { NAV, UPCOMING, MOBILE_NAV } from "./nav";
import { AlertsBell } from "./alerts-bell";
import type { AppAlert } from "@/lib/finance/calendar";
import { useAppData } from "./app-data";
import { ThemeToggle } from "./theme";
import { ViewSwitcher } from "./view-switcher";
import { TransactionDialog } from "./transaction-dialog";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown";
import { signOut } from "@/lib/actions/auth";
import { setActiveSpace } from "@/lib/actions/space";
import type { ViewMode } from "@/lib/data/context";
import { cn } from "@/lib/utils";

interface ShellProps {
  children: React.ReactNode;
  spaceName: string;
  spaces: Array<{ id: string; name: string }>;
  spaceId: string;
  userName: string;
  view: ViewMode;
  alerts: AppAlert[];
}

function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function AppShell({ children, spaceName, spaces, spaceId, userName, view, alerts }: ShellProps) {
  const pathname = usePathname();
  const { openTransaction, canWrite } = useAppData();
  const [, start] = useTransition();

  const spaceMenu = (
    <DropdownMenu>
      <DropdownMenuTrigger className="flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left hover:bg-muted">
        <span className="grid size-8 place-items-center rounded-lg bg-primary text-primary-foreground">
          <Wallet className="size-4" />
        </span>
        <span className="min-w-0">
          <span className="block truncate text-sm font-semibold">Finance Hub</span>
          <span className="block truncate text-[11px] text-muted-foreground">{spaceName}</span>
        </span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-60">
        <DropdownMenuLabel>Espaços</DropdownMenuLabel>
        {spaces.map((s) => (
          <DropdownMenuItem key={s.id} onSelect={() => start(() => setActiveSpace(s.id))}>
            {s.id === spaceId ? <Check /> : <span className="size-4" />} {s.name}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href="/onboarding?novo=1">Criar outro espaço</Link>
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => start(() => signOut())}>
          <LogOut /> Sair ({userName})
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[248px_1fr]">
      {/* Sidebar (desktop) */}
      <aside className="sticky top-0 hidden h-dvh flex-col border-r bg-card/60 px-3 py-4 lg:flex">
        {spaceMenu}
        {canWrite ? (
          <Button className="mt-4 w-full" onClick={() => openTransaction()}>
            <Plus /> Nova transação
          </Button>
        ) : null}
        <nav className="mt-4 flex flex-col gap-0.5">
          {NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm transition-colors",
                isActive(pathname, item.href) ? "bg-accent font-medium text-accent-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground",
              )}
            >
              <item.icon className="size-4" />
              {item.label}
            </Link>
          ))}
        </nav>
        <div className="mt-6 px-2.5 text-[10px] font-medium uppercase tracking-wider text-muted-foreground/70">Próximas fases</div>
        <ul className="mt-1 flex flex-col">
          {UPCOMING.map((u) => (
            <li key={u.label} className="flex items-center gap-2.5 px-2.5 py-1.5 text-xs text-muted-foreground/60" title={`Disponível na ${u.phase}`}>
              <u.icon className="size-3.5" /> {u.label}
              <span className="ml-auto rounded bg-muted px-1 text-[9px]">{u.phase}</span>
            </li>
          ))}
        </ul>
        <div className="mt-auto flex items-center justify-between border-t pt-3">
          <span className="truncate text-xs text-muted-foreground">{userName}</span>
          <ThemeToggle />
        </div>
      </aside>

      <div className="min-w-0">
        {/* Topo */}
        <header className="sticky top-0 z-30 flex items-center gap-2 border-b bg-background/85 px-4 py-2.5 backdrop-blur lg:px-8">
          <div className="lg:hidden">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" aria-label="Menu">
                  <Menu />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="w-60">
                <DropdownMenuLabel>{spaceName}</DropdownMenuLabel>
                {NAV.map((item) => (
                  <DropdownMenuItem key={item.href} asChild>
                    <Link href={item.href}>
                      <item.icon /> {item.label}
                    </Link>
                  </DropdownMenuItem>
                ))}
                <DropdownMenuSeparator />
                {spaces.length > 1
                  ? spaces.map((s) => (
                      <DropdownMenuItem key={s.id} onSelect={() => start(() => setActiveSpace(s.id))}>
                        {s.id === spaceId ? <Check /> : <span className="size-4" />} {s.name}
                      </DropdownMenuItem>
                    ))
                  : null}
                <DropdownMenuItem onSelect={() => start(() => signOut())}>
                  <LogOut /> Sair
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
          <span className="text-sm font-semibold lg:hidden">Finance Hub</span>
          <div className="ml-auto flex items-center gap-2">
            <ViewSwitcher view={view} />
            <AlertsBell alerts={alerts} />
            <div className="lg:hidden">
              <ThemeToggle />
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl px-4 pb-28 pt-5 lg:px-8 lg:pb-10">{children}</main>
      </div>

      {/* Navegação inferior (celular) */}
      <nav className="fixed inset-x-0 bottom-0 z-40 border-t bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden" aria-label="Navegação principal">
        <div className="mx-auto grid max-w-md grid-cols-5 items-end">
          {MOBILE_NAV.slice(0, 2).map((href) => (
            <MobileLink key={href} href={href} active={isActive(pathname, href)} />
          ))}
          <div className="flex justify-center">
            {canWrite ? (
              <button
                type="button"
                onClick={() => openTransaction()}
                className="-mt-5 grid size-14 place-items-center rounded-full bg-primary text-primary-foreground shadow-lg shadow-primary/30 transition-transform active:scale-95"
                aria-label="Adicionar transação"
              >
                <Plus className="size-6" />
              </button>
            ) : null}
          </div>
          {MOBILE_NAV.slice(2).map((href) => (
            <MobileLink key={href} href={href} active={isActive(pathname, href)} />
          ))}
        </div>
      </nav>

      <TransactionDialog />
    </div>
  );
}

function MobileLink({ href, active }: { href: string; active: boolean }) {
  const item = NAV.find((n) => n.href === href)!;
  return (
    <Link href={href} className={cn("flex flex-col items-center gap-0.5 py-2 text-[10px] font-medium", active ? "text-primary" : "text-muted-foreground")}>
      <item.icon className="size-5" />
      {item.label}
    </Link>
  );
}
