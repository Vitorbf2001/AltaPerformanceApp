"use client";
import { useState } from "react";
import { ArrowDown, ArrowUp, Copy, Plus, Trash2, Wand2, CheckCircle2, AlertTriangle, XCircle, History } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Field, Input, NativeSelect } from "@/components/ui/input";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { InfoTip } from "@/components/ui/tooltip";
import { Money } from "@/components/app/money";
import { useRun } from "@/components/app/tx-actions";
import { copyPreviousBudget, deleteBudgetItem, reorderBudgetItem, saveBudgetItem, setIncome } from "@/lib/actions/budget";
import { seedExamplePlan } from "@/lib/actions/space";
import { formatAmount, formatBRL } from "@/lib/finance/money";
import { formatMonthLabel } from "@/lib/finance/dates";
import type { PlanSummary, BudgetHealth, PlanSection } from "@/lib/finance/budget";
import { cn } from "@/lib/utils";

interface Line {
  itemId: string | null;
  categoryId: string;
  name: string;
  color: string;
  kind: string;
  nature: string;
  section: PlanSection;
  planned: number;
  realized: number;
  committed: number;
  available: number;
  usedPct: number;
  health: BudgetHealth;
  avg3: number | null;
  prevMonth: number;
}

const HEALTH: Record<BudgetHealth, { label: string; variant: "positive" | "warning" | "negative" | "outline"; icon: typeof CheckCircle2 }> = {
  ok: { label: "Dentro", variant: "positive", icon: CheckCircle2 },
  warning: { label: "Próximo do limite", variant: "warning", icon: AlertTriangle },
  over: { label: "Acima", variant: "negative", icon: XCircle },
  none: { label: "Sem plano", variant: "outline", icon: CheckCircle2 },
};

export function PlanningView(props: {
  month: string;
  incomes: Array<{ memberId: string; name: string; amount: number; since: string | null; history: Array<{ from: string; amount: number }> }>;
  plan: PlanSummary;
  lines: Line[];
  categories: Array<{ id: string; name: string; kind: string }>;
  isAdmin: boolean;
  canWrite: boolean;
  progress: number;
}) {
  const { month, incomes, plan, lines, categories, canWrite } = props;
  const { pending, run } = useRun();
  const [adding, setAdding] = useState<PlanSection | null>(null);
  const empty = lines.filter((l) => l.itemId).length === 0;

  const sections: Array<{ key: PlanSection; title: string; desc: string; total: number }> = [
    { key: "expenses", title: "Despesas do mês", desc: "Custos de vida planejados (moradia, mercado, contas...)", total: plan.expenses },
    { key: "distribution", title: "Distribuição do saldo", desc: "O que sobra após as despesas: metas, reservas e lazer", total: plan.distribution },
  ];

  return (
    <div className="flex flex-col gap-5">
      {/* Resumo do plano */}
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <SummaryTile label="Renda planejada" cents={plan.income} />
        <SummaryTile label="Despesas planejadas" cents={plan.expenses} />
        <SummaryTile label="Saldo após despesas" cents={plan.afterExpenses} tone={plan.afterExpenses < 0 ? "negative" : "positive"} />
        <SummaryTile label="Distribuição planejada" cents={plan.distribution} />
        <SummaryTile
          label="Não alocado"
          cents={plan.unallocated}
          tone={plan.unallocated < 0 ? "negative" : plan.unallocated === 0 ? "positive" : "none"}
          tip={plan.unallocated === 0 ? "Toda a renda tem destino (orçamento base zero)." : plan.unallocated > 0 ? "Renda ainda sem destino: distribua para metas ou reservas." : "O plano gasta mais do que a renda."}
        />
      </section>
      <p className="-mt-2 text-xs text-muted-foreground">
        Contabilidade: {formatBRL(plan.consumption)} é consumo (inclui Lazer) e {formatBRL(plan.savings)} são aportes em reservas/metas — aportes não são despesa, o dinheiro continua no seu patrimônio.
      </p>

      {/* Rendas */}
      <Card>
        <CardHeader>
          <CardTitle>Renda líquida de cada pessoa</CardTitle>
          <CardDescription>Alterar o valor vale a partir de {formatMonthLabel(month)}; meses anteriores mantêm o valor antigo (histórico preservado).</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2">
          {incomes.map((i) => (
            <IncomeEditor key={i.memberId} {...i} month={month} canWrite={canWrite} />
          ))}
        </CardContent>
      </Card>

      {empty ? (
        <Card className="border-dashed p-6 text-center">
          <p className="text-sm font-medium">Nenhum orçamento para {formatMonthLabel(month)}</p>
          <div className="mt-3 flex flex-wrap justify-center gap-2">
            {canWrite ? (
              <Button variant="outline" disabled={pending} onClick={() => run(() => copyPreviousBudget(month))}>
                <Copy /> Copiar do mês anterior
              </Button>
            ) : null}
            {props.isAdmin ? (
              <Button variant="outline" disabled={pending} onClick={() => run(() => seedExamplePlan(month))}>
                <Wand2 /> Carregar exemplo (Vitor & Giulia)
              </Button>
            ) : null}
          </div>
        </Card>
      ) : null}

      {sections.map((s) => {
        const items = lines.filter((l) => l.section === s.key && l.itemId);
        return (
          <Card key={s.key}>
            <CardHeader className="flex-row items-start justify-between gap-2">
              <div>
                <CardTitle>
                  {s.title} · <span className="tabular">{formatBRL(s.total)}</span>
                </CardTitle>
                <CardDescription>{s.desc}</CardDescription>
              </div>
              {canWrite ? (
                <Button size="sm" variant="outline" onClick={() => setAdding(s.key)}>
                  <Plus /> Categoria
                </Button>
              ) : null}
            </CardHeader>
            <CardContent className="flex flex-col divide-y p-0">
              {items.length === 0 ? <p className="px-5 py-6 text-center text-sm text-muted-foreground">Nenhum item.</p> : null}
              {items.map((l, idx) => (
                <BudgetRow key={l.categoryId} line={l} month={month} canWrite={canWrite} first={idx === 0} last={idx === items.length - 1} />
              ))}
            </CardContent>
          </Card>
        );
      })}

      {lines.some((l) => !l.itemId) ? (
        <Card>
          <CardHeader>
            <CardTitle>Gastos fora do planejamento</CardTitle>
            <CardDescription>Categorias com despesas neste mês, mas sem valor planejado.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-2">
            {lines
              .filter((l) => !l.itemId)
              .map((l) => (
                <div key={l.categoryId} className="flex items-center justify-between text-sm">
                  <span>{l.name}</span>
                  <Money cents={l.realized + l.committed} className="font-medium text-negative" />
                </div>
              ))}
          </CardContent>
        </Card>
      ) : null}

      {!empty && canWrite ? (
        <div className="flex flex-wrap gap-2">
          <Button variant="ghost" size="sm" disabled={pending} onClick={() => run(() => copyPreviousBudget(month))}>
            <Copy /> Completar com itens do mês anterior
          </Button>
          <Button variant="ghost" size="sm" asChild>
            <a href={`/api/exportar?dados=orcamento&mes=${month}&formato=xlsx`}>Exportar orçamento (Excel)</a>
          </Button>
        </div>
      ) : null}
      <p className="text-[11px] text-muted-foreground">Cenários personalizados (“e se…”) fazem parte do simulador da Fase 4 e nunca alteram os dados reais sem confirmação.</p>

      <Dialog open={adding !== null} onOpenChange={(o) => !o && setAdding(null)}>
        {adding ? (
          <DialogContent title="Adicionar ao orçamento" description={adding === "expenses" ? "Despesas do mês" : "Distribuição do saldo"}>
            <AddItemForm
              month={month}
              section={adding}
              categories={categories.filter((c) => !lines.some((l) => l.itemId && l.categoryId === c.id))}
              onDone={() => setAdding(null)}
            />
          </DialogContent>
        ) : null}
      </Dialog>
    </div>
  );
}

function SummaryTile({ label, cents, tone = "none", tip }: { label: string; cents: number; tone?: "none" | "positive" | "negative"; tip?: string }) {
  return (
    <Card className="p-4">
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        {label}
        {tip ? <InfoTip>{tip}</InfoTip> : null}
      </div>
      <div className={cn("tabular mt-1 text-lg font-semibold", tone === "positive" && "text-positive", tone === "negative" && "text-negative")}>{formatBRL(cents)}</div>
    </Card>
  );
}

function IncomeEditor({ memberId, name, amount, since, history, month, canWrite }: { memberId: string; name: string; amount: number; since: string | null; history: Array<{ from: string; amount: number }>; month: string; canWrite: boolean }) {
  const [value, setValue] = useState(formatAmount(amount));
  const { pending, run } = useRun();
  const [showHist, setShowHist] = useState(false);
  return (
    <div className="rounded-lg border p-3">
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium">{name}</span>
        {history.length > 1 ? (
          <button type="button" className="flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground" onClick={() => setShowHist((s) => !s)}>
            <History className="size-3" /> histórico
          </button>
        ) : null}
      </div>
      <form
        className="mt-2 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          run(() => setIncome({ memberId, month, amount: value }));
        }}
      >
        <div className="relative flex-1">
          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">R$</span>
          <Input inputMode="decimal" className="pl-9 tabular" value={value} onChange={(e) => setValue(e.target.value)} disabled={!canWrite} aria-label={`Renda de ${name}`} />
        </div>
        {canWrite ? (
          <Button type="submit" variant="secondary" disabled={pending}>
            Salvar
          </Button>
        ) : null}
      </form>
      <p className="mt-1 text-[11px] text-muted-foreground">{since ? `Vigente desde ${formatMonthLabel(since)}` : "Não definida"}</p>
      {showHist ? (
        <ul className="mt-2 space-y-0.5 text-[11px] text-muted-foreground">
          {history.map((h) => (
            <li key={h.from} className="flex justify-between">
              <span>{formatMonthLabel(h.from)}</span>
              <span className="tabular">{formatBRL(h.amount)}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function BudgetRow({ line: l, month, canWrite, first, last }: { line: Line; month: string; canWrite: boolean; first: boolean; last: boolean }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(formatAmount(l.planned));
  const { pending, run } = useRun();
  const h = HEALTH[l.health];
  const isSaving = l.kind === "reserve" || l.kind === "goal";
  const variation = l.prevMonth ? Math.round(((l.realized + l.committed - l.prevMonth) / l.prevMonth) * 100) : null;
  return (
    <div className="px-5 py-3">
      <div className="flex items-center gap-3">
        <span className="size-2.5 rounded-full" style={{ background: l.color }} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="truncate text-sm font-medium">{l.name}</span>
            {isSaving ? <Badge variant="primary">{l.kind === "reserve" ? "Reserva" : "Meta"}</Badge> : <Badge variant="outline">{l.nature === "fixed" ? "Fixa" : "Variável"}</Badge>}
            <Badge variant={h.variant}>
              <h.icon className="size-3" /> {h.label}
            </Badge>
          </div>
        </div>
        {editing ? (
          <form
            className="flex items-center gap-1"
            onSubmit={(e) => {
              e.preventDefault();
              run(() => saveBudgetItem({ month, categoryId: l.categoryId, planned: value, section: l.section }));
              setEditing(false);
            }}
          >
            <Input autoFocus inputMode="decimal" className="h-8 w-28 text-right tabular" value={value} onChange={(e) => setValue(e.target.value)} aria-label="Valor planejado" />
            <Button size="sm" type="submit" disabled={pending}>
              OK
            </Button>
          </form>
        ) : (
          <button type="button" disabled={!canWrite} onClick={() => setEditing(true)} className="tabular rounded px-1 text-sm font-semibold hover:bg-muted" title="Editar valor planejado">
            {formatBRL(l.planned)}
          </button>
        )}
        {canWrite ? (
          <div className="flex">
            <Button variant="ghost" size="icon" className="size-7" disabled={first || pending} onClick={() => l.itemId && run(() => reorderBudgetItem(l.itemId!, -1, month))} aria-label="Mover para cima">
              <ArrowUp className="size-3.5" />
            </Button>
            <Button variant="ghost" size="icon" className="size-7" disabled={last || pending} onClick={() => l.itemId && run(() => reorderBudgetItem(l.itemId!, 1, month))} aria-label="Mover para baixo">
              <ArrowDown className="size-3.5" />
            </Button>
            <Button variant="ghost" size="icon" className="size-7" disabled={pending} onClick={() => l.itemId && confirm(`Remover “${l.name}” do orçamento deste mês?`) && run(() => deleteBudgetItem(l.itemId!))} aria-label="Remover">
              <Trash2 className="size-3.5" />
            </Button>
          </div>
        ) : null}
      </div>
      <Progress className="mt-2" value={l.usedPct} tone={l.health === "over" ? "negative" : l.health === "warning" ? "warning" : isSaving ? "positive" : "primary"} />
      <div className="mt-1.5 grid grid-cols-2 gap-x-4 gap-y-0.5 text-[11px] text-muted-foreground sm:grid-cols-5">
        <span>
          {isSaving ? "Aportado" : "Realizado"}: <b className="tabular text-foreground">{formatBRL(l.realized)}</b>
        </span>
        <span>
          Comprometido: <b className="tabular text-foreground">{formatBRL(l.committed)}</b>
        </span>
        <span>
          Saldo: <b className={cn("tabular", l.available < 0 ? "text-negative" : "text-foreground")}>{formatBRL(l.available)}</b> ({l.usedPct.toLocaleString("pt-BR")}%)
        </span>
        {!isSaving ? (
          <>
            <span>Média 3 meses: {l.avg3 !== null ? formatBRL(l.avg3) : "—"}</span>
            <span>vs. mês anterior: {variation === null ? "—" : `${variation > 0 ? "+" : ""}${variation}%`}</span>
          </>
        ) : null}
      </div>
    </div>
  );
}

function AddItemForm({ month, section, categories, onDone }: { month: string; section: PlanSection; categories: Array<{ id: string; name: string; kind: string }>; onDone: () => void }) {
  const [categoryId, setCategoryId] = useState("");
  const [value, setValue] = useState("");
  const { pending, run } = useRun();
  const options = categories.filter((c) => (section === "expenses" ? c.kind === "expense" : true));
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => saveBudgetItem({ month, categoryId, planned: value, section }));
        onDone();
      }}
    >
      <Field label="Categoria" hint="Crie novas categorias em Configurações.">
        <NativeSelect value={categoryId} onChange={(e) => setCategoryId(e.target.value)} required>
          <option value="">Selecione</option>
          {options.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name} {c.kind === "reserve" ? "(reserva)" : c.kind === "goal" ? "(meta)" : ""}
            </option>
          ))}
        </NativeSelect>
      </Field>
      <Field label="Valor planejado">
        <Input inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} placeholder="0,00" required />
      </Field>
      <Button type="submit" disabled={pending || !categoryId}>
        Adicionar
      </Button>
    </form>
  );
}
