"use client";
import { useState } from "react";
import { BellRing, Ban, Pause, Pencil, Play, Plus, Trash2, Tv } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Field, Input, NativeSelect } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { EmptyState } from "@/components/app/page-header";
import { StatCard } from "@/components/app/stat-card";
import { useRun } from "@/components/app/tx-actions";
import { useAppData } from "@/components/app/app-data";
import { cancelSubscription, deleteRecurringRule, saveRecurringRule, toggleRecurringRule } from "@/lib/actions/recurring";
import { FREQUENCY_LABEL, type Frequency } from "@/lib/finance/recurrence";
import type { SubscriptionState, SubscriptionSummary } from "@/lib/finance/subscriptions";
import { formatDateBR } from "@/lib/finance/dates";
import { formatAmount, formatBRL, sumCents } from "@/lib/finance/money";
import type { RecurringRuleRow } from "@/lib/data/rows";

type Sub = RecurringRuleRow & {
  state: SubscriptionState;
  current: number;
  monthly: number;
  next: string | null;
  accountName: string;
  categoryName: string;
  responsibleName: string;
  changes: Array<{ date: string; from: number; to: number; pct: number }>;
  paidCount: number;
  paidTotal: number;
};

const STATE_LABEL: Record<SubscriptionState, string> = { active: "Ativa", paused: "Pausada", cancelled: "Cancelada" };
const CYCLES: Frequency[] = ["monthly", "quarterly", "semiannual", "yearly"];
const SUGGESTIONS = ["Netflix", "Spotify", "iCloud", "YouTube Premium", "ChatGPT", "Amazon Prime", "Disney+", "Max"];

export function SubscriptionsView({ subs, summary, defaultCategory }: { subs: Sub[]; summary: SubscriptionSummary; defaultCategory: string | null }) {
  const { canWrite } = useAppData();
  const [editing, setEditing] = useState<Sub | "new" | null>(null);
  const [cancelling, setCancelling] = useState<Sub | null>(null);
  const [simulate, setSimulate] = useState<Set<string>>(new Set());
  const active = subs.filter((s) => s.state === "active");
  const paused = subs.filter((s) => s.state === "paused");
  const cancelled = subs.filter((s) => s.state === "cancelled");
  const byId = new Map(subs.map((s) => [s.id, s]));
  const potential = sumCents(active.filter((s) => simulate.has(s.id)).map((s) => s.monthly));
  const renewals = summary.upcoming.filter((u) => u.annual);

  return (
    <div className="flex flex-col gap-5">
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Total mensal (equivalente)" cents={summary.monthlyEquivalent} explain="Soma das assinaturas ativas convertidas para valor mensal (anual ÷ 12, trimestral ÷ 3...). Apenas para análise." />
        <StatCard label="Total anual equivalente" cents={summary.annualEquivalent} />
        <StatCard label="Assinaturas ativas" value={String(summary.activeCount)} hint={paused.length ? `${paused.length} pausada(s)` : undefined} />
        <StatCard label="Economia com cancelamentos" cents={summary.savedMonthly} tone={summary.savedMonthly > 0 ? "positive" : "none"} hint={summary.savedMonthly ? `${formatBRL(summary.savedMonthly * 12)} por ano` : "Nenhuma cancelada"} explain="Equivalente mensal das assinaturas que vocês cancelaram." />
      </section>

      {renewals.length ? (
        <Card className="border-warning/40 bg-warning/5">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <BellRing className="size-4 text-warning" /> Renovações anuais próximas
            </CardTitle>
            <CardDescription>Assinaturas anuais cobram o valor inteiro de uma vez. Cancele antes da renovação se não for usar.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-1.5 text-sm">
            {renewals.map((u) => (
              <p key={u.id}>
                <strong>{byId.get(u.id)?.description}</strong> renova em {formatDateBR(u.date)} ({u.daysLeft === 0 ? "hoje" : `em ${u.daysLeft} dia(s)`}) — {formatBRL(u.amount)}
              </p>
            ))}
          </CardContent>
        </Card>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-[1.6fr_1fr]">
        <Card>
          <CardHeader className="flex-row items-start justify-between gap-3">
            <div>
              <CardTitle>Ativas</CardTitle>
              <CardDescription>Marque as que vocês poderiam cancelar para ver a economia potencial.</CardDescription>
            </div>
            {canWrite ? (
              <Button size="sm" onClick={() => setEditing("new")}>
                <Plus /> Nova assinatura
              </Button>
            ) : null}
          </CardHeader>
          <CardContent className="p-0">
            {active.length === 0 ? (
              <div className="p-5">
                <EmptyState icon={Tv} title="Nenhuma assinatura ativa" description="Cadastre os serviços que vocês pagam. As cobranças entram nas obrigações do mês como pendentes." />
              </div>
            ) : (
              <ul className="divide-y">
                {active.map((s) => (
                  <SubRow key={s.id} s={s} checked={simulate.has(s.id)} onCheck={(c) => setSimulate((prev) => { const n = new Set(prev); if (c) n.add(s.id); else n.delete(s.id); return n; })} onEdit={() => setEditing(s)} onCancel={() => setCancelling(s)} />
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <div className="flex flex-col gap-4">
          <Card>
            <CardHeader>
              <CardTitle>Economia potencial</CardTitle>
              <CardDescription>Simulação: nada é cancelado até você confirmar.</CardDescription>
            </CardHeader>
            <CardContent>
              <p className="tabular text-2xl font-semibold text-positive">{formatBRL(potential)}<span className="text-sm font-normal text-muted-foreground">/mês</span></p>
              <p className="text-xs text-muted-foreground">{formatBRL(potential * 12)} por ano · {simulate.size} selecionada(s)</p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Próximas cobranças (30 dias)</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-1.5 text-sm">
              {summary.upcoming.length === 0 ? <p className="text-muted-foreground">Nenhuma cobrança nos próximos 30 dias.</p> : null}
              {summary.upcoming.map((u) => (
                <div key={u.id} className="flex items-center gap-2">
                  <span className="w-12 text-xs text-muted-foreground">{formatDateBR(u.date).slice(0, 5)}</span>
                  <span className="flex-1 truncate">{byId.get(u.id)?.description}</span>
                  {u.annual ? <Badge variant="warning">Anual</Badge> : null}
                  <span className="tabular">{formatBRL(u.amount)}</span>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      </div>

      {paused.length || cancelled.length ? (
        <Card>
          <CardHeader>
            <CardTitle>Pausadas e canceladas</CardTitle>
            <CardDescription>Cobranças já pagas continuam no histórico.</CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            <ul className="divide-y">
              {[...paused, ...cancelled].map((s) => (
                <SubRow key={s.id} s={s} onEdit={() => setEditing(s)} onCancel={() => setCancelling(s)} />
              ))}
            </ul>
          </CardContent>
        </Card>
      ) : null}

      <Dialog open={editing !== null} onOpenChange={(o) => !o && setEditing(null)}>
        {editing ? (
          <DialogContent title={editing === "new" ? "Nova assinatura" : `Editar ${editing.description}`}>
            <SubForm sub={editing === "new" ? null : editing} defaultCategory={defaultCategory} onDone={() => setEditing(null)} />
          </DialogContent>
        ) : null}
      </Dialog>
      <Dialog open={cancelling !== null} onOpenChange={(o) => !o && setCancelling(null)}>
        {cancelling ? (
          <DialogContent title={`Cancelar ${cancelling.description}?`} description={`Economia de ${formatBRL(cancelling.monthly)}/mês (${formatBRL(cancelling.monthly * 12)}/ano).`}>
            <CancelForm sub={cancelling} onDone={() => setCancelling(null)} />
          </DialogContent>
        ) : null}
      </Dialog>
    </div>
  );
}

function SubRow({ s, checked, onCheck, onEdit, onCancel }: { s: Sub; checked?: boolean; onCheck?: (c: boolean) => void; onEdit: () => void; onCancel: () => void }) {
  const { canWrite } = useAppData();
  const { pending, run } = useRun();
  return (
    <li className={s.state === "active" ? "px-5 py-3" : "px-5 py-3 opacity-70"}>
      <div className="flex items-center gap-3">
        {onCheck ? <input type="checkbox" className="size-4 accent-[var(--primary)]" checked={checked} onChange={(e) => onCheck(e.target.checked)} aria-label={`Simular cancelamento de ${s.description}`} /> : null}
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-2 truncate text-sm font-medium">
            {s.description}
            {s.state !== "active" ? <Badge variant={s.state === "cancelled" ? "outline" : "default"}>{STATE_LABEL[s.state]}</Badge> : null}
            {s.scope === "shared" ? <Badge variant="primary">Casal</Badge> : null}
          </p>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            {FREQUENCY_LABEL[s.frequency]} · {s.next ? `próxima ${formatDateBR(s.next)}` : s.cancelled_on ? `cancelada em ${formatDateBR(s.cancelled_on)}` : "sem próxima cobrança"} · {s.accountName} · {s.responsibleName} · desde {formatDateBR(s.start_date)}
          </p>
          {s.changes.length ? (
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              Reajustes: {s.changes.map((c) => `${formatDateBR(c.date)} ${formatBRL(c.from)} → ${formatBRL(c.to)} (${c.pct > 0 ? "+" : ""}${c.pct.toLocaleString("pt-BR")}%)`).join(" · ")}
            </p>
          ) : null}
          {s.cancel_reason ? <p className="mt-0.5 text-[11px] text-muted-foreground">Motivo: {s.cancel_reason}</p> : null}
          {s.paidCount ? <p className="mt-0.5 text-[11px] text-muted-foreground">{s.paidCount} cobrança(s) paga(s), total {formatBRL(s.paidTotal)}</p> : null}
        </div>
        <div className="text-right">
          <p className="tabular text-sm font-semibold">{formatBRL(s.current)}</p>
          {s.frequency !== "monthly" ? <p className="text-[10px] text-muted-foreground">≈ {formatBRL(s.monthly)}/mês</p> : null}
        </div>
        {canWrite ? (
          <div className="flex">
            <Button variant="ghost" size="icon" onClick={onEdit} aria-label="Editar">
              <Pencil />
            </Button>
            {s.state === "active" ? (
              <>
                <Button variant="ghost" size="icon" disabled={pending} onClick={() => run(() => toggleRecurringRule(s.id, false))} aria-label="Pausar">
                  <Pause />
                </Button>
                <Button variant="ghost" size="icon" onClick={onCancel} aria-label="Cancelar assinatura">
                  <Ban />
                </Button>
              </>
            ) : (
              <Button variant="ghost" size="icon" disabled={pending} onClick={() => run(() => toggleRecurringRule(s.id, true))} aria-label="Reativar">
                <Play />
              </Button>
            )}
            <Button
              variant="ghost"
              size="icon"
              disabled={pending}
              onClick={() => confirm(`Excluir “${s.description}” definitivamente? Prefira “Cancelar” para manter o histórico. Cobranças pagas são mantidas.`) && run(() => deleteRecurringRule(s.id))}
              aria-label="Excluir"
            >
              <Trash2 />
            </Button>
          </div>
        ) : null}
      </div>
    </li>
  );
}

function CancelForm({ sub, onDone }: { sub: Sub; onDone: () => void }) {
  const { today } = useAppData();
  const { pending, run } = useRun();
  const [date, setDate] = useState(today);
  const [reason, setReason] = useState("");
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => cancelSubscription(sub.id, date, reason));
        onDone();
      }}
    >
      <Field label="Cancelada a partir de" hint="Cobranças pendentes a partir desta data são removidas.">
        <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
      </Field>
      <Field label="Motivo (opcional)">
        <Input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={200} placeholder="Pouco uso" />
      </Field>
      <Button type="submit" variant="destructive" disabled={pending}>
        Confirmar cancelamento
      </Button>
    </form>
  );
}

function SubForm({ sub, defaultCategory, onDone }: { sub: Sub | null; defaultCategory: string | null; onDone: () => void }) {
  const { accounts, categories, members, meId, today } = useAppData();
  const { pending, run } = useRun();
  const [f, setF] = useState({
    description: sub?.description ?? "",
    amount: sub ? formatAmount(sub.current) : "",
    frequency: (sub?.frequency ?? "monthly") as Frequency,
    start_date: sub?.start_date ?? today,
    day_of_month: sub?.day_of_month ? String(sub.day_of_month) : String(Number(today.slice(8))),
    account_id: sub?.account_id ?? "",
    category_id: sub?.category_id ?? defaultCategory ?? "",
    responsible_member_id: sub?.responsible_member_id ?? meId,
    scope: sub?.scope ?? "personal",
    alert_days_before: String(sub?.alert_days_before ?? (sub?.frequency === "yearly" ? 15 : 3)),
    amount_effective_from: today,
    adjustment_note: "",
  });
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((s) => ({ ...s, [k]: v }));
  const amountChanged = sub && f.amount !== formatAmount(sub.current);
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        run(() =>
          saveRecurringRule({
            id: sub?.id ?? null,
            type: "expense",
            description: f.description,
            amount: f.amount,
            is_variable: false,
            category_id: f.category_id || null,
            account_id: f.account_id || null,
            to_account_id: null,
            scope: f.scope,
            responsible_member_id: f.responsible_member_id,
            payment_method: accounts.find((a) => a.id === f.account_id)?.kind === "credit_card" ? "credit" : null,
            frequency: f.frequency,
            day_of_month: Number(f.day_of_month),
            start_date: f.start_date,
            end_date: null,
            autopay: true,
            alert_days_before: Number(f.alert_days_before),
            adjustment_note: f.adjustment_note,
            amount_effective_from: f.amount_effective_from,
            is_subscription: true,
          }),
        );
        onDone();
      }}
    >
      {!sub ? (
        <div className="flex flex-wrap gap-1.5">
          {SUGGESTIONS.map((s) => (
            <button key={s} type="button" onClick={() => set("description", s)} className="rounded-full border px-2.5 py-1 text-xs hover:bg-muted">
              {s}
            </button>
          ))}
        </div>
      ) : null}
      <Field label="Serviço">
        <Input value={f.description} onChange={(e) => set("description", e.target.value)} required maxLength={120} placeholder="Netflix" />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Valor por cobrança">
          <Input inputMode="decimal" value={f.amount} onChange={(e) => set("amount", e.target.value)} required placeholder="44,90" />
        </Field>
        <Field label="Ciclo">
          <NativeSelect value={f.frequency} onChange={(e) => set("frequency", e.target.value as Frequency)}>
            {CYCLES.map((k) => (
              <option key={k} value={k}>
                {FREQUENCY_LABEL[k]}
              </option>
            ))}
          </NativeSelect>
        </Field>
        {amountChanged ? (
          <>
            <Field label="Novo valor a partir de">
              <Input type="date" value={f.amount_effective_from} onChange={(e) => set("amount_effective_from", e.target.value)} />
            </Field>
            <Field label="Motivo do reajuste">
              <Input value={f.adjustment_note} onChange={(e) => set("adjustment_note", e.target.value)} placeholder="Reajuste do serviço" />
            </Field>
          </>
        ) : null}
        <Field label="Data de início" hint={f.frequency === "yearly" ? "A cobrança anual ocorre todo ano neste mês." : undefined}>
          <Input type="date" value={f.start_date} onChange={(e) => set("start_date", e.target.value)} required />
        </Field>
        <Field label="Dia da cobrança">
          <Input type="number" min={1} max={31} value={f.day_of_month} onChange={(e) => set("day_of_month", e.target.value)} required />
        </Field>
        <Field label="Meio de pagamento">
          <NativeSelect value={f.account_id} onChange={(e) => set("account_id", e.target.value)}>
            <option value="">—</option>
            {accounts.filter((a) => !a.archived).map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field label="Categoria">
          <NativeSelect value={f.category_id} onChange={(e) => set("category_id", e.target.value)}>
            <option value="">—</option>
            {categories.filter((c) => c.kind === "expense" && !c.parent_id && !c.archived).map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field label="Responsável">
          <NativeSelect value={f.responsible_member_id} onChange={(e) => set("responsible_member_id", e.target.value)}>
            {members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.display_name}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field label="Alertar dias antes">
          <Input type="number" min={0} max={60} value={f.alert_days_before} onChange={(e) => set("alert_days_before", e.target.value)} />
        </Field>
      </div>
      <label className="flex items-center justify-between rounded-lg border px-3 py-2 text-sm">
        Compartilhada do casal <Switch checked={f.scope === "shared"} onCheckedChange={(c) => set("scope", c ? "shared" : "personal")} />
      </label>
      <p className="text-[11px] text-muted-foreground">Cada cobrança entra nas obrigações do mês como pendente (gere em “Fixas e recorrentes”) e só conta como paga após sua confirmação. No cartão, a cobrança entra na fatura correspondente.</p>
      <Button type="submit" disabled={pending}>
        Salvar
      </Button>
    </form>
  );
}
