"use client";
import { useEffect, useMemo, useState, useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Search, Repeat, Layers, Paperclip } from "lucide-react";
import { openReceipt } from "@/components/app/receipt";
import { Input, NativeSelect } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Money } from "@/components/app/money";
import { TxActions, type TxLite } from "@/components/app/tx-actions";
import { useAppData } from "@/components/app/app-data";
import { formatDateShort } from "@/lib/finance/dates";
import { STATUS_LABEL } from "@/lib/finance/status";
import { formatBRL } from "@/lib/finance/money";
import type { EffectiveStatus } from "@/lib/finance/types";
import { cn } from "@/lib/utils";

export interface TxView {
  tx: TxLite;
  date: string;
  dueDate: string | null;
  status: EffectiveStatus;
  scope: "personal" | "shared";
  category: { id: string; name: string; color: string } | null;
  account: string | null;
  toAccount: string | null;
  responsible: string;
  installment: string | null;
  recurring: boolean;
  tags: string[];
}

const statusVariant: Record<EffectiveStatus, "positive" | "warning" | "negative" | "outline" | "default"> = {
  paid: "positive",
  pending: "warning",
  planned: "default",
  overdue: "negative",
  cancelled: "outline",
};

export function TxToolbar({ totals, openNew }: { totals: { income: number; expense: number; transfer: number }; openNew: boolean }) {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const { openTransaction } = useAppData();
  const [q, setQ] = useState(sp.get("q") ?? "");
  const [, start] = useTransition();

  useEffect(() => {
    if (openNew) openTransaction();
  }, [openNew, openTransaction]);

  const setParam = (k: string, v: string) => {
    const p = new URLSearchParams(sp.toString());
    if (v) p.set(k, v);
    else p.delete(k);
    start(() => router.replace(`${pathname}${p.size ? `?${p}` : ""}`, { scroll: false }));
  };

  useEffect(() => {
    const id = setTimeout(() => {
      if ((sp.get("q") ?? "") !== q) setParam("q", q);
    }, 300);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-3 gap-2 text-center">
        <div className="rounded-lg border bg-card px-2 py-2">
          <p className="text-[11px] text-muted-foreground">Receitas</p>
          <p className="tabular text-sm font-semibold text-positive">{formatBRL(totals.income)}</p>
        </div>
        <div className="rounded-lg border bg-card px-2 py-2">
          <p className="text-[11px] text-muted-foreground">Despesas</p>
          <p className="tabular text-sm font-semibold">{formatBRL(totals.expense)}</p>
        </div>
        <div className="rounded-lg border bg-card px-2 py-2">
          <p className="text-[11px] text-muted-foreground">Transferências</p>
          <p className="tabular text-sm font-semibold text-muted-foreground">{formatBRL(totals.transfer)}</p>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <div className="relative min-w-48 flex-1">
          <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Pesquisar descrição, tag, categoria..." className="h-9 pl-9" aria-label="Pesquisar" />
        </div>
        <NativeSelect className="h-9 w-auto text-xs" value={sp.get("tipo") ?? ""} onChange={(e) => setParam("tipo", e.target.value)} aria-label="Tipo">
          <option value="">Todos os tipos</option>
          <option value="expense">Despesas</option>
          <option value="income">Receitas</option>
          <option value="transfer">Transferências</option>
          <option value="adjustment">Ajustes</option>
        </NativeSelect>
        <NativeSelect className="h-9 w-auto text-xs" value={sp.get("status") ?? ""} onChange={(e) => setParam("status", e.target.value)} aria-label="Status">
          <option value="">Todos os status</option>
          <option value="paid">Pago</option>
          <option value="pending">Pendente</option>
          <option value="planned">Previsto</option>
          <option value="overdue">Vencido</option>
          <option value="cancelled">Cancelado</option>
        </NativeSelect>
        <NativeSelect className="h-9 w-auto text-xs" value={sp.get("escopo") ?? ""} onChange={(e) => setParam("escopo", e.target.value)} aria-label="Pessoal ou compartilhado">
          <option value="">Pessoal e compartilhado</option>
          <option value="personal">Pessoal</option>
          <option value="shared">Compartilhado</option>
        </NativeSelect>
        <NativeSelect className="h-9 w-auto text-xs" value={sp.get("agrupar") ?? ""} onChange={(e) => setParam("agrupar", e.target.value)} aria-label="Agrupar">
          <option value="">Por data</option>
          <option value="categoria">Agrupar por categoria</option>
        </NativeSelect>
      </div>
    </div>
  );
}

function signed(r: TxView): number {
  const v = r.tx.amount_cents;
  if (r.tx.type === "income") return v;
  if (r.tx.type === "expense") return -v;
  if (r.tx.type === "adjustment") return v;
  return v;
}

function Row({ r }: { r: TxView }) {
  const isTransfer = r.tx.type === "transfer";
  return (
    <div className={cn("flex items-center gap-3 px-3 py-2.5 sm:px-4", r.status === "cancelled" && "opacity-50")}>
      <span className="hidden w-12 shrink-0 text-xs text-muted-foreground sm:block">{formatDateShort(r.date)}</span>
      <span className="size-2.5 shrink-0 rounded-full" style={{ background: r.category?.color ?? (isTransfer ? "#94a3b8" : "#cbd5e1") }} aria-hidden />
      <div className="min-w-0 flex-1">
        <p className={cn("truncate text-sm font-medium", r.status === "cancelled" && "line-through")}>{r.tx.description}</p>
        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
          <span className="sm:hidden">{formatDateShort(r.date)} ·</span>
          <span>{isTransfer ? `${r.account} → ${r.toAccount}` : [r.category?.name, r.account].filter(Boolean).join(" · ") || "Sem categoria"}</span>
          <span>· {r.responsible}</span>
          {r.scope === "shared" ? <Badge variant="primary">Casal</Badge> : null}
          {r.installment ? <Badge variant="outline"><Layers className="size-3" />{r.installment}</Badge> : null}
          {r.recurring ? <Repeat className="size-3" aria-label="Recorrente" /> : null}
          {r.tx.draft.receipt_path ? (
            <button type="button" onClick={() => openReceipt(r.tx.id)} className="inline-flex items-center gap-0.5 hover:text-foreground" aria-label="Ver comprovante">
              <Paperclip className="size-3" />
            </button>
          ) : null}
          {r.tags.map((t) => (
            <Badge key={t} variant="outline">#{t}</Badge>
          ))}
        </div>
      </div>
      <Badge variant={statusVariant[r.status]} className="hidden sm:inline-flex">
        {r.tx.type === "income" && r.status === "paid" ? "Recebido" : STATUS_LABEL[r.status]}
      </Badge>
      <Money cents={signed(r)} tone={r.tx.type === "income" ? "positive" : isTransfer ? "none" : r.tx.type === "adjustment" ? "auto" : "none"} signed={r.tx.type !== "transfer"} className={cn("text-sm font-semibold", isTransfer && "text-muted-foreground")} />
      <TxActions tx={r.tx} />
    </div>
  );
}

export function TxList({ rows, group }: { rows: TxView[]; group: boolean }) {
  const groups = useMemo(() => {
    if (!group) {
      const byDate = new Map<string, TxView[]>();
      for (const r of rows) byDate.set(r.date, [...(byDate.get(r.date) ?? []), r]);
      return [...byDate.entries()].map(([k, v]) => ({ key: k, title: formatDateShort(k), items: v, total: v.filter((x) => x.status !== "cancelled" && x.tx.type !== "transfer").reduce((a, x) => a + signed(x), 0) }));
    }
    const byCat = new Map<string, TxView[]>();
    for (const r of rows) {
      const k = r.tx.type === "transfer" ? "Transferências" : (r.category?.name ?? "Sem categoria");
      byCat.set(k, [...(byCat.get(k) ?? []), r]);
    }
    return [...byCat.entries()]
      .map(([k, v]) => ({ key: k, title: k, items: v, total: v.filter((x) => x.status !== "cancelled").reduce((a, x) => a + (x.tx.type === "transfer" ? x.tx.amount_cents : signed(x)), 0) }))
      .sort((a, b) => a.total - b.total);
  }, [rows, group]);

  return (
    <div className="flex flex-col gap-3">
      {groups.map((g) => (
        <Card key={g.key} className="overflow-hidden">
          <div className="flex items-center justify-between border-b bg-muted/40 px-4 py-2 text-xs font-medium text-muted-foreground">
            <span className="capitalize">{g.title}</span>
            <span className="tabular">{formatBRL(g.total)}</span>
          </div>
          <div className="divide-y">
            {g.items.map((r) => (
              <Row key={r.tx.id} r={r} />
            ))}
          </div>
        </Card>
      ))}
    </div>
  );
}
