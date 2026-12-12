"use client";
import { useState } from "react";
import Link from "next/link";
import { Archive, ArchiveRestore, ArrowDownLeft, ArrowUpRight, Flag, Pencil, Plus, ShieldCheck, Trash2 } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Field, Input, NativeSelect, Textarea } from "@/components/ui/input";
import { Segmented } from "@/components/ui/segmented";
import { Switch } from "@/components/ui/switch";
import { EmptyState } from "@/components/app/page-header";
import { StatCard } from "@/components/app/stat-card";
import { BalanceLine } from "@/components/app/charts";
import { useRun } from "@/components/app/tx-actions";
import { useAppData } from "@/components/app/app-data";
import { archiveGoal, deleteGoal, saveGoal, saveGoalMovement } from "@/lib/actions/goals";
import type { GoalMovement, GoalProgress } from "@/lib/finance/goals";
import type { GoalRow } from "@/lib/data/rows";
import { formatDateBR, formatMonthLabel } from "@/lib/finance/dates";
import { formatAmount, formatBRL, sumCents } from "@/lib/finance/money";

type GoalView = GoalRow & {
  progress: GoalProgress;
  series: Array<{ month: string; balance: number }>;
  accountName: string | null;
  categoryName: string | null;
  movements: GoalMovement[];
};
type Option = { id: string; name: string };

export function GoalsView({
  goals,
  essential,
  goalAccounts,
  goalCategories,
  hasEmergency,
}: {
  goals: GoalView[];
  essential: { value: number; source: "history" | "budget" };
  goalAccounts: Option[];
  goalCategories: Array<Option & { kind: string }>;
  hasEmergency: boolean;
}) {
  const { canWrite } = useAppData();
  const [editing, setEditing] = useState<GoalView | "new" | "emergency" | null>(null);
  const [moving, setMoving] = useState<{ goal: GoalView; direction: "in" | "out" } | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  const active = goals.filter((g) => !g.archived);
  const emergency = active.find((g) => g.kind === "emergency");
  const others = goals.filter((g) => g.kind === "goal" && (showArchived || !g.archived));
  const totalSaved = sumCents(active.map((g) => g.progress.current));
  const totalTarget = sumCents(active.map((g) => g.progress.target));
  const monthlyPlanned = sumCents(active.map((g) => g.monthly_cents));

  return (
    <div className="flex flex-col gap-5">
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Total guardado em metas" cents={totalSaved} tone="positive" explain="Saldo inicial + aportes pagos − retiradas pagas, somando todas as metas ativas. Faz parte do patrimônio." />
        <StatCard label="Objetivo total" cents={totalTarget} hint={totalTarget ? `${Math.round((totalSaved / totalTarget) * 100)}% atingido` : undefined} />
        <StatCard label="Aportes planejados por mês" cents={monthlyPlanned} explain="Soma dos aportes mensais definidos em cada meta." />
        <StatCard label="Despesas essenciais/mês" cents={essential.value} hint={essential.source === "history" ? "Média dos últimos meses completos" : "Pelo orçamento (sem histórico ainda)"} explain="Categorias marcadas como essenciais. Base para a meta da reserva de emergência." />
      </section>

      {emergency ? (
        <GoalCard goal={emergency} essential={essential.value} onEdit={() => setEditing(emergency)} onMove={(d) => setMoving({ goal: emergency, direction: d })} />
      ) : (
        <Card className="border-dashed">
          <CardContent className="flex flex-col items-start gap-3 p-5 sm:flex-row sm:items-center">
            <ShieldCheck className="size-8 text-positive" />
            <div className="flex-1">
              <p className="text-sm font-semibold">Reserva de emergência</p>
              <p className="text-xs text-muted-foreground">
                Recomendação: de 3 a 6 meses de despesas essenciais — hoje entre {formatBRL(essential.value * 3)} e {formatBRL(essential.value * 6)}.
              </p>
            </div>
            {hasEmergency ? (
              <p className="text-xs text-muted-foreground">A reserva já existe, mas não aparece nesta visão. Troque para a visão Casal ou Consolidada.</p>
            ) : canWrite ? (
              <Button onClick={() => setEditing("emergency")}>Configurar reserva</Button>
            ) : null}
          </CardContent>
        </Card>
      )}

      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold">Metas</h2>
        <div className="flex gap-2">
          <Button variant="ghost" size="sm" onClick={() => setShowArchived((s) => !s)}>
            {showArchived ? "Ocultar arquivadas" : "Mostrar arquivadas"}
          </Button>
          {canWrite ? (
            <Button size="sm" onClick={() => setEditing("new")}>
              <Plus /> Nova meta
            </Button>
          ) : null}
        </div>
      </div>
      {others.length === 0 ? (
        <EmptyState icon={Flag} title="Nenhuma meta ainda" description="Viagem, móveis, manutenção do apartamento, troca de carro... Defina o valor, o prazo e o aporte mensal." />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {others.map((g) => (
            <GoalCard key={g.id} goal={g} essential={essential.value} onEdit={() => setEditing(g)} onMove={(d) => setMoving({ goal: g, direction: d })} />
          ))}
        </div>
      )}

      <Dialog open={editing !== null} onOpenChange={(o) => !o && setEditing(null)}>
        {editing ? (
          <DialogContent title={editing === "new" ? "Nova meta" : editing === "emergency" ? "Reserva de emergência" : `Editar ${editing.name}`}>
            <GoalForm
              goal={typeof editing === "string" ? null : editing}
              kind={editing === "emergency" ? "emergency" : typeof editing === "string" ? "goal" : editing.kind}
              essential={essential.value}
              accounts={goalAccounts}
              categories={goalCategories}
              onDone={() => setEditing(null)}
            />
          </DialogContent>
        ) : null}
      </Dialog>
      <Dialog open={moving !== null} onOpenChange={(o) => !o && setMoving(null)}>
        {moving ? (
          <DialogContent title={`${moving.direction === "in" ? "Aporte em" : "Retirada de"} ${moving.goal.name}`} description={`Transferência ${moving.direction === "in" ? "para" : "da"} conta ${moving.goal.accountName ?? ""}. Não é despesa nem receita.`}>
            <MovementForm goal={moving.goal} direction={moving.direction} accounts={goalAccounts.filter((a) => a.id !== moving.goal.account_id)} onDone={() => setMoving(null)} />
          </DialogContent>
        ) : null}
      </Dialog>
    </div>
  );
}

function GoalCard({ goal: g, essential, onEdit, onMove }: { goal: GoalView; essential: number; onEdit: () => void; onMove: (d: "in" | "out") => void }) {
  const { canWrite } = useAppData();
  const { pending, run } = useRun();
  const p = g.progress;
  const [showHistory, setShowHistory] = useState(false);
  const tone = p.pct >= 100 ? "positive" : p.onTrack === false ? "warning" : "primary";
  return (
    <Card className={g.archived ? "opacity-60" : undefined}>
      <CardHeader className="flex-row items-start gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-lg" style={{ background: `${g.color}1f`, color: g.color }}>
          {g.kind === "emergency" ? <ShieldCheck className="size-4" /> : <Flag className="size-4" />}
        </span>
        <div className="min-w-0 flex-1">
          <CardTitle className="flex flex-wrap items-center gap-2">
            {g.name}
            {g.scope === "shared" ? <Badge variant="primary">Casal</Badge> : <Badge variant="outline">Pessoal</Badge>}
            {p.pct >= 100 ? <Badge variant="positive">Concluída</Badge> : p.onTrack === false ? <Badge variant="warning">Fora do prazo</Badge> : p.onTrack ? <Badge variant="positive">No prazo</Badge> : null}
          </CardTitle>
          <CardDescription>
            {g.kind === "emergency"
              ? g.target_cents
                ? "Valor personalizado"
                : `${(g.emergency_months ?? 6).toLocaleString("pt-BR")} meses × ${formatBRL(essential)} de despesas essenciais`
              : g.deadline
                ? `Prazo: ${formatDateBR(g.deadline)}`
                : "Sem prazo definido"}
            {g.accountName ? ` · guardado em ${g.accountName}` : ""}
          </CardDescription>
        </div>
        {canWrite ? (
          <div className="flex">
            <Button variant="ghost" size="icon" onClick={onEdit} aria-label="Editar">
              <Pencil />
            </Button>
            <Button variant="ghost" size="icon" disabled={pending} onClick={() => run(() => archiveGoal(g.id, !g.archived))} aria-label={g.archived ? "Reativar" : "Arquivar"}>
              {g.archived ? <ArchiveRestore /> : <Archive />}
            </Button>
            <Button variant="ghost" size="icon" disabled={pending} onClick={() => confirm(`Excluir a meta “${g.name}”? As transferências já feitas continuam registradas.`) && run(() => deleteGoal(g.id))} aria-label="Excluir">
              <Trash2 />
            </Button>
          </div>
        ) : null}
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <div>
          <div className="mb-1.5 flex items-end justify-between gap-2">
            <span className="tabular text-xl font-semibold">{formatBRL(p.current)}</span>
            <span className="text-xs text-muted-foreground">
              de {formatBRL(p.target)} · {p.pct.toLocaleString("pt-BR")}%
            </span>
          </div>
          <Progress value={p.pct} tone={tone} className="h-2" />
        </div>
        <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
          <dt className="text-muted-foreground">Falta</dt>
          <dd className="tabular text-right">{formatBRL(p.remaining)}</dd>
          <dt className="text-muted-foreground">Aporte mensal planejado</dt>
          <dd className="tabular text-right">{g.monthly_cents ? formatBRL(g.monthly_cents) : "—"}</dd>
          <dt className="text-muted-foreground">Média realizada (3 meses)</dt>
          <dd className="tabular text-right">{formatBRL(p.avgMonthly)}</dd>
          <dt className="text-muted-foreground">Projeção de conclusão</dt>
          <dd className="text-right">{p.remaining === 0 ? "Atingida" : p.projectedMonth ? `${formatMonthLabel(p.projectedMonth)} (${p.monthsToGoal} meses)` : "Defina um aporte mensal"}</dd>
          {p.requiredMonthly ? (
            <>
              <dt className="text-muted-foreground">Necessário para o prazo</dt>
              <dd className="tabular text-right">{formatBRL(p.requiredMonthly)}/mês</dd>
            </>
          ) : null}
          {p.scheduled ? (
            <>
              <dt className="text-muted-foreground">Aportes agendados</dt>
              <dd className="tabular text-right">{formatBRL(p.scheduled)}</dd>
            </>
          ) : null}
          <dt className="text-muted-foreground">Aportes / retiradas</dt>
          <dd className="tabular text-right">
            {formatBRL(p.contributed)} / {formatBRL(p.withdrawn)}
          </dd>
        </dl>
        {p.contributed || p.withdrawn || g.initial_cents ? <BalanceLine data={g.series} height={140} name="Saldo da meta" /> : null}
        {!g.account_id ? (
          <p className="rounded-md bg-warning/10 px-2.5 py-2 text-xs">
            Vincule uma conta (ex.: poupança ou caixinha) para registrar aportes. Crie uma em <Link href="/contas" className="font-medium underline">Contas</Link> se precisar.
          </p>
        ) : canWrite && !g.archived ? (
          <div className="flex gap-2">
            <Button size="sm" onClick={() => onMove("in")}>
              <ArrowDownLeft /> Aportar
            </Button>
            <Button size="sm" variant="outline" onClick={() => onMove("out")}>
              <ArrowUpRight /> Retirar
            </Button>
            {g.movements.length ? (
              <Button size="sm" variant="ghost" className="ml-auto" onClick={() => setShowHistory((s) => !s)}>
                {showHistory ? "Ocultar histórico" : "Histórico"}
              </Button>
            ) : null}
          </div>
        ) : null}
        {showHistory ? (
          <ul className="divide-y rounded-lg border text-xs">
            {g.movements.map((m) => (
              <li key={m.id} className="flex items-center gap-2 px-3 py-1.5">
                <span className="w-20 text-muted-foreground">{formatDateBR(m.date)}</span>
                <span className="flex-1 truncate">{m.description}</span>
                {m.status !== "paid" ? <Badge variant="warning">Agendado</Badge> : null}
                <span className={m.direction === "in" ? "tabular text-positive" : "tabular"}>
                  {m.direction === "in" ? "+" : "−"}
                  {formatBRL(m.amount)}
                </span>
              </li>
            ))}
          </ul>
        ) : null}
        {g.notes ? <p className="text-xs text-muted-foreground">{g.notes}</p> : null}
      </CardContent>
    </Card>
  );
}

function GoalForm({
  goal,
  kind,
  essential,
  accounts,
  categories,
  onDone,
}: {
  goal: GoalView | null;
  kind: "goal" | "emergency";
  essential: number;
  accounts: Option[];
  categories: Array<Option & { kind: string }>;
  onDone: () => void;
}) {
  const { members, meId } = useAppData();
  const { pending, run } = useRun();
  const reserveCat = categories.find((c) => /emerg/i.test(c.name))?.id ?? categories.find((c) => c.kind === "reserve")?.id ?? "";
  const [f, setF] = useState({
    name: goal?.name ?? (kind === "emergency" ? "Reserva de emergência" : ""),
    target: goal?.target_cents ? formatAmount(goal.target_cents) : "",
    emergency_months: String(goal?.emergency_months ?? 6),
    custom: !!(goal?.kind === "emergency" && goal.target_cents),
    initial: goal ? formatAmount(goal.initial_cents) : "",
    monthly: goal?.monthly_cents ? formatAmount(goal.monthly_cents) : "",
    deadline: goal?.deadline ?? "",
    account_id: goal?.account_id ?? "",
    category_id: goal?.category_id ?? (kind === "emergency" ? reserveCat : ""),
    scope: goal?.scope ?? ("shared" as "shared" | "personal"),
    responsible_member_ids: goal?.responsible_member_ids ?? members.map((m) => m.id),
    color: goal?.color ?? (kind === "emergency" ? "#16a34a" : "#0891b2"),
    notes: goal?.notes ?? "",
  });
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((s) => ({ ...s, [k]: v }));
  const isEmergency = kind === "emergency";
  const months = Number(f.emergency_months) || 6;
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        run(() =>
          saveGoal({
            id: goal?.id ?? null,
            name: f.name,
            kind,
            target: isEmergency && !f.custom ? null : f.target,
            emergency_months: isEmergency ? months : null,
            initial: f.initial,
            monthly: f.monthly,
            deadline: f.deadline || null,
            account_id: f.account_id || null,
            category_id: f.category_id || null,
            scope: f.scope,
            responsible_member_ids: f.responsible_member_ids,
            color: f.color,
            notes: f.notes,
          }),
        );
        onDone();
      }}
    >
      <Field label="Nome">
        <Input value={f.name} onChange={(e) => set("name", e.target.value)} required maxLength={60} placeholder="Viagem" />
      </Field>
      {isEmergency ? (
        <div className="flex flex-col gap-2 rounded-lg border p-3">
          <Segmented
            value={f.custom ? "custom" : f.emergency_months}
            onChange={(v) => (v === "custom" ? set("custom", true) : setF((s) => ({ ...s, custom: false, emergency_months: v })))}
            options={[
              { value: "3", label: "3 meses" },
              { value: "4", label: "4" },
              { value: "5", label: "5" },
              { value: "6", label: "6 meses" },
              { value: "custom", label: "Valor" },
            ]}
          />
          {f.custom ? (
            <Field label="Valor desejado">
              <Input inputMode="decimal" value={f.target} onChange={(e) => set("target", e.target.value)} required placeholder="20.000,00" />
            </Field>
          ) : (
            <p className="text-xs text-muted-foreground">
              Meta: {months} × {formatBRL(essential)} = <strong>{formatBRL(Math.round(months * essential))}</strong>. Atualiza automaticamente quando as despesas essenciais mudam.
            </p>
          )}
        </div>
      ) : null}
      <div className="grid grid-cols-2 gap-3">
        {!isEmergency ? (
          <Field label="Valor desejado">
            <Input inputMode="decimal" value={f.target} onChange={(e) => set("target", e.target.value)} required placeholder="10.000,00" />
          </Field>
        ) : null}
        <Field label="Saldo inicial" hint="Quanto já estava guardado antes.">
          <Input inputMode="decimal" value={f.initial} onChange={(e) => set("initial", e.target.value)} placeholder="0,00" />
        </Field>
        <Field label="Aporte mensal">
          <Input inputMode="decimal" value={f.monthly} onChange={(e) => set("monthly", e.target.value)} placeholder="800,00" />
        </Field>
        <Field label="Prazo (opcional)">
          <Input type="date" value={f.deadline} onChange={(e) => set("deadline", e.target.value)} />
        </Field>
        <Field label="Conta onde fica guardado">
          <NativeSelect value={f.account_id} onChange={(e) => set("account_id", e.target.value)}>
            <option value="">— vincular depois —</option>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field label="Categoria (orçamento)">
          <NativeSelect value={f.category_id} onChange={(e) => set("category_id", e.target.value)}>
            <option value="">—</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field label="Cor">
          <Input type="color" value={f.color} onChange={(e) => set("color", e.target.value)} className="h-10 p-1" />
        </Field>
      </div>
      <div className="rounded-lg border px-3 py-2">
        <p className="text-xs font-medium">Responsáveis</p>
        <div className="mt-1.5 flex flex-wrap gap-3">
          {members.map((m) => (
            <label key={m.id} className="flex items-center gap-1.5 text-sm">
              <input
                type="checkbox"
                className="size-4 accent-[var(--primary)]"
                checked={f.responsible_member_ids.includes(m.id)}
                onChange={(e) => set("responsible_member_ids", e.target.checked ? [...f.responsible_member_ids, m.id] : f.responsible_member_ids.filter((x) => x !== m.id))}
              />
              {m.display_name}
              {m.id === meId ? " (você)" : ""}
            </label>
          ))}
        </div>
      </div>
      <label className="flex items-center justify-between rounded-lg border px-3 py-2 text-sm">
        <span>
          Meta compartilhada do casal
          <span className="block text-[11px] text-muted-foreground">Pessoal: visível só para você (salvo autorização).</span>
        </span>
        <Switch checked={f.scope === "shared"} onCheckedChange={(c) => set("scope", c ? "shared" : "personal")} />
      </label>
      <Field label="Observações">
        <Textarea value={f.notes} onChange={(e) => set("notes", e.target.value)} maxLength={500} />
      </Field>
      <Button type="submit" disabled={pending}>
        Salvar
      </Button>
    </form>
  );
}

function MovementForm({ goal, direction, accounts, onDone }: { goal: GoalView; direction: "in" | "out"; accounts: Option[]; onDone: () => void }) {
  const { today } = useAppData();
  const { pending, run } = useRun();
  const [f, setF] = useState({
    amount: direction === "in" && goal.monthly_cents ? formatAmount(goal.monthly_cents) : "",
    other: accounts[0]?.id ?? "",
    date: today,
    status: "paid" as "paid" | "pending" | "planned",
    notes: "",
  });
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((s) => ({ ...s, [k]: v }));
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => saveGoalMovement({ goal_id: goal.id, direction, amount: f.amount, other_account_id: f.other, date: f.date, status: f.status, notes: f.notes }));
        onDone();
      }}
    >
      <div className="grid grid-cols-2 gap-3">
        <Field label="Valor">
          <Input inputMode="decimal" value={f.amount} onChange={(e) => set("amount", e.target.value)} required autoFocus />
        </Field>
        <Field label={direction === "in" ? "Sai da conta" : "Vai para a conta"}>
          <NativeSelect value={f.other} onChange={(e) => set("other", e.target.value)} required>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field label="Data">
          <Input type="date" value={f.date} onChange={(e) => set("date", e.target.value)} required />
        </Field>
        <Field label="Status">
          <NativeSelect value={f.status} onChange={(e) => set("status", e.target.value as typeof f.status)}>
            <option value="paid">Realizado</option>
            <option value="pending">Agendado (pendente)</option>
            <option value="planned">Previsto</option>
          </NativeSelect>
        </Field>
      </div>
      <Field label="Observação">
        <Input value={f.notes} onChange={(e) => set("notes", e.target.value)} maxLength={500} />
      </Field>
      <Button type="submit" disabled={pending || !f.other}>
        {direction === "in" ? "Registrar aporte" : "Registrar retirada"}
      </Button>
    </form>
  );
}
