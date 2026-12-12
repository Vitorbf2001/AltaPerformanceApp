"use client";
import { useState } from "react";
import Link from "next/link";
import { ArrowDownLeft, ArrowLeftRight, CalendarClock, CreditCard, Flag, Lock, Repeat, Tv, Wand2 } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Segmented } from "@/components/ui/segmented";
import { PayButton, TxActions, useRun, type TxLite } from "@/components/app/tx-actions";
import { useAppData } from "@/components/app/app-data";
import { generateRecurring } from "@/lib/actions/recurring";
import type { CalendarEvent, CalendarEventKind } from "@/lib/finance/calendar";
import { STATUS_LABEL } from "@/lib/finance/status";
import { dateInMonth, formatDateBR, monthEnd } from "@/lib/finance/dates";
import { formatBRL, sumCents } from "@/lib/finance/money";
import { cn } from "@/lib/utils";

type Ev = CalendarEvent & { tx: TxLite | null };

const KIND_ICON: Record<CalendarEventKind, React.ComponentType<{ className?: string }>> = {
  expense: CalendarClock,
  income: ArrowDownLeft,
  transfer: ArrowLeftRight,
  card_closing: Lock,
  card_due: CreditCard,
  rule: Repeat,
  goal_deadline: Flag,
};
const KIND_LABEL: Record<CalendarEventKind, string> = {
  expense: "Conta",
  income: "Recebimento",
  transfer: "Transferência/aporte",
  card_closing: "Fechamento do cartão",
  card_due: "Vencimento da fatura",
  rule: "Recorrência prevista",
  goal_deadline: "Prazo de meta",
};
const WEEKDAYS = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];

function dotClass(e: Ev): string {
  if (e.status === "overdue") return "bg-negative";
  if (e.status === "paid") return "bg-muted-foreground/40";
  if (e.kind === "income") return "bg-positive";
  if (e.kind === "card_closing" || e.kind === "goal_deadline") return "bg-primary";
  return "bg-warning";
}

export function CalendarView({ month, events, contributions }: { month: string; events: Ev[]; contributions: Array<{ id: string; name: string; planned: number; done: number }> }) {
  const { today, canWrite } = useAppData();
  const { pending, run } = useRun();
  const [mode, setMode] = useState<"grid" | "list">("grid");
  const [filter, setFilter] = useState<"open" | "all">("all");
  const inMonth = today.startsWith(month);
  const [day, setDay] = useState<string | null>(inMonth ? today : null);
  const shown = events.filter((e) => filter === "all" || (e.status !== "paid" && e.status !== "cancelled"));

  const days = Number(monthEnd(month).slice(8));
  const firstWeekday = new Date(`${month}-01T12:00:00`).getDay();
  const byDay = new Map<string, Ev[]>();
  for (const e of shown) byDay.set(e.date, [...(byDay.get(e.date) ?? []), e]);

  const money = (kinds: CalendarEventKind[], pred: (e: Ev) => boolean) => sumCents(events.filter((e) => kinds.includes(e.kind) && pred(e)).map((e) => e.amount ?? 0));
  const overdue = money(["expense", "card_due"], (e) => e.status === "overdue");
  const toPay = money(["expense", "rule", "card_due"], (e) => e.status === "pending" || e.status === "planned");
  const toReceive = money(["income"], (e) => e.status === "pending" || e.status === "planned");
  const ungenerated = events.filter((e) => e.kind === "rule").length;
  const dayEvents = day ? (byDay.get(day) ?? []) : [];

  return (
    <div className="flex flex-col gap-5">
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <SummaryCard label="Vencidas" value={overdue} tone={overdue ? "negative" : "none"} />
        <SummaryCard label="A pagar no mês" value={toPay} hint="Em dia (sem as vencidas), com faturas e recorrências previstas" />
        <SummaryCard label="A receber no mês" value={toReceive} tone="positive" />
        <Card className="flex flex-col justify-between gap-2 p-4">
          <p className="text-xs font-medium text-muted-foreground">Recorrências ainda não geradas</p>
          <div className="flex items-center justify-between gap-2">
            <span className="text-xl font-semibold">{ungenerated}</span>
            {ungenerated && canWrite ? (
              <Button size="sm" variant="outline" disabled={pending} onClick={() => run(() => generateRecurring(month))}>
                <Wand2 /> Gerar
              </Button>
            ) : null}
          </div>
        </Card>
      </section>

      <div className="flex flex-wrap items-center gap-2">
        <Segmented value={mode} onChange={setMode} options={[{ value: "grid", label: "Calendário" }, { value: "list", label: "Lista" }]} />
        <Segmented value={filter} onChange={setFilter} options={[{ value: "all", label: "Tudo" }, { value: "open", label: "Pendentes" }]} />
        <div className="ml-auto hidden flex-wrap gap-3 text-[11px] text-muted-foreground sm:flex">
          <Legend className="bg-negative" label="Vencido" />
          <Legend className="bg-warning" label="A pagar" />
          <Legend className="bg-positive" label="A receber" />
          <Legend className="bg-primary" label="Cartão/meta" />
          <Legend className="bg-muted-foreground/40" label="Pago" />
        </div>
      </div>

      {mode === "grid" ? (
        <div className="grid gap-4 lg:grid-cols-[1.5fr_1fr]">
          <Card className="p-2 sm:p-4">
            <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-medium text-muted-foreground">
              {WEEKDAYS.map((w) => (
                <div key={w} className="py-1">
                  {w}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-1">
              {Array.from({ length: firstWeekday }, (_, i) => (
                <div key={`e${i}`} />
              ))}
              {Array.from({ length: days }, (_, i) => {
                const d = dateInMonth(month, i + 1);
                const evs = byDay.get(d) ?? [];
                const total = sumCents(evs.filter((e) => e.kind !== "income" && e.status !== "paid").map((e) => e.amount ?? 0));
                return (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setDay(d)}
                    className={cn(
                      "flex min-h-14 flex-col items-start rounded-lg border p-1.5 text-left transition-colors sm:min-h-20",
                      d === day ? "border-primary bg-accent/60" : "border-transparent hover:bg-muted/60",
                      d === today && "ring-1 ring-primary/40",
                    )}
                    aria-label={`${formatDateBR(d)}: ${evs.length} evento(s)`}
                  >
                    <span className={cn("text-xs font-medium", d === today && "text-primary")}>{i + 1}</span>
                    <span className="mt-auto flex flex-wrap gap-0.5">
                      {evs.slice(0, 6).map((e) => (
                        <span key={e.id} className={cn("size-1.5 rounded-full", dotClass(e))} />
                      ))}
                    </span>
                    {total ? <span className="tabular hidden text-[10px] text-muted-foreground sm:block">{formatBRL(total).replace("R$ ", "")}</span> : null}
                  </button>
                );
              })}
            </div>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>{day ? formatDateBR(day) : "Selecione um dia"}</CardTitle>
              <CardDescription>{dayEvents.length ? `${dayEvents.length} evento(s)` : "Nada neste dia."}</CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              <EventList events={dayEvents} />
            </CardContent>
          </Card>
        </div>
      ) : (
        <Card>
          <CardContent className="p-0">
            {shown.length === 0 ? <p className="p-6 text-center text-sm text-muted-foreground">Nenhum evento neste mês.</p> : <EventList events={shown} showDate />}
          </CardContent>
        </Card>
      )}

      {contributions.length ? (
        <Card>
          <CardHeader>
            <CardTitle>Aportes planejados do mês</CardTitle>
            <CardDescription>Metas com aporte mensal definido. Registre em <Link href="/metas" className="font-medium text-primary hover:underline">Metas</Link>.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            {contributions.map((c) => (
              <div key={c.id}>
                <div className="mb-1 flex justify-between text-sm">
                  <span>{c.name}</span>
                  <span className="tabular text-muted-foreground">
                    {formatBRL(c.done)} de {formatBRL(c.planned)}
                  </span>
                </div>
                <Progress value={c.planned ? (c.done / c.planned) * 100 : 0} tone={c.done >= c.planned ? "positive" : "primary"} />
              </div>
            ))}
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}

function EventList({ events, showDate = false }: { events: Ev[]; showDate?: boolean }) {
  return (
    <ul className="divide-y">
      {events.map((e) => {
        const Icon = e.subscription ? Tv : KIND_ICON[e.kind];
        const open = e.tx && (e.status === "pending" || e.status === "planned" || e.status === "overdue");
        return (
          <li key={e.id} className="flex items-center gap-3 px-4 py-2.5">
            {showDate ? <span className="w-12 shrink-0 text-xs text-muted-foreground">{formatDateBR(e.date).slice(0, 5)}</span> : null}
            <Icon className="size-4 shrink-0 text-muted-foreground" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm">{e.title}</p>
              <p className="truncate text-[11px] text-muted-foreground">
                {e.subscription ? "Assinatura" : KIND_LABEL[e.kind]}
                {e.detail ? ` · ${e.detail}` : ""}
              </p>
            </div>
            {e.status ? (
              <Badge variant={e.status === "paid" ? "positive" : e.status === "overdue" ? "negative" : e.status === "cancelled" ? "outline" : "warning"}>{STATUS_LABEL[e.status]}</Badge>
            ) : null}
            {e.amount !== null ? <span className={cn("tabular text-sm font-medium", e.kind === "income" && "text-positive")}>{formatBRL(e.amount)}</span> : null}
            {open && e.tx ? <PayButton id={e.tx.id} label={e.kind === "income" ? "Receber" : "Pagar"} /> : null}
            {e.tx ? <TxActions tx={e.tx} /> : null}
            {e.kind === "card_due" ? (
              <Button size="sm" variant="ghost" asChild>
                <Link href="/cartoes">Fatura</Link>
              </Button>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}

function SummaryCard({ label, value, hint, tone = "none" }: { label: string; value: number; hint?: string; tone?: "none" | "positive" | "negative" }) {
  return (
    <Card className="flex flex-col gap-1 p-4">
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      <p className={cn("tabular text-xl font-semibold", tone === "negative" && value && "text-negative", tone === "positive" && value && "text-positive")}>{formatBRL(value)}</p>
      {hint ? <p className="text-[11px] text-muted-foreground">{hint}</p> : null}
    </Card>
  );
}

function Legend({ className, label }: { className: string; label: string }) {
  return (
    <span className="flex items-center gap-1">
      <span className={cn("size-2 rounded-full", className)} /> {label}
    </span>
  );
}
