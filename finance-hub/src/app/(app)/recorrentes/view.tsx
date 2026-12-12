"use client";
import { useState } from "react";
import Link from "next/link";
import { Bell, Pause, Pencil, Play, Plus, Repeat, Trash2, Wand2 } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Field, Input, NativeSelect } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Segmented } from "@/components/ui/segmented";
import { Money } from "@/components/app/money";
import { EmptyState } from "@/components/app/page-header";
import { PayButton, TxActions, useRun, type TxLite } from "@/components/app/tx-actions";
import { useAppData } from "@/components/app/app-data";
import { deleteRecurringRule, generateRecurring, saveRecurringRule, toggleRecurringRule } from "@/lib/actions/recurring";
import { FREQUENCY_LABEL, type Frequency } from "@/lib/finance/recurrence";
import { formatAmount, formatBRL } from "@/lib/finance/money";
import { formatDateBR, formatDateShort, formatMonthLabel } from "@/lib/finance/dates";
import { STATUS_LABEL } from "@/lib/finance/status";
import type { EffectiveStatus } from "@/lib/finance/types";
import type { RecurringRuleRow } from "@/lib/data/rows";

type Rule = RecurringRuleRow & { categoryName: string; accountName: string; responsibleName: string; monthly: number; history: Array<{ from: string; amount: number; note: string | null }> };

export function RecurringView({ month, rules, occurrences, alerts, subscriptionCount }: { month: string; subscriptionCount: number; rules: Rule[]; occurrences: Array<{ tx: TxLite; due: string; status: EffectiveStatus }>; alerts: Array<{ id: string; description: string; amount: number; due: string; days: number; type: string }> }) {
  const { canWrite } = useAppData();
  const { pending, run } = useRun();
  const [editing, setEditing] = useState<Rule | "new" | null>(null);
  const active = rules.filter((r) => r.active);
  const monthlyTotal = active.filter((r) => r.type === "expense").reduce((a, r) => a + r.monthly, 0);

  return (
    <div className="flex flex-col gap-5">
      {alerts.length ? (
        <Card className="border-warning/40 bg-warning/5">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Bell className="size-4 text-warning" /> Alertas de vencimento
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-2">
            {alerts.map((a) => (
              <div key={a.id} className="flex items-center gap-3 text-sm">
                <span className="flex-1">
                  {a.description} — {a.days < 0 ? <b className="text-negative">vencida há {-a.days} dia(s)</b> : a.days === 0 ? <b>vence hoje</b> : `vence em ${a.days} dia(s)`} ({formatDateBR(a.due)})
                </span>
                <Money cents={a.amount} />
                <PayButton id={a.id} label={a.type === "income" ? "Receber" : "Pagar"} />
              </div>
            ))}
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader className="flex-row items-start justify-between gap-3">
          <div>
            <CardTitle>Obrigações de {formatMonthLabel(month)}</CardTitle>
            <CardDescription>Geradas a partir das regras. Lançamentos manuais equivalentes são vinculados automaticamente para evitar duplicidade.</CardDescription>
          </div>
          {canWrite ? (
            <Button size="sm" disabled={pending} onClick={() => run(() => generateRecurring(month))}>
              <Wand2 /> Gerar do mês
            </Button>
          ) : null}
        </CardHeader>
        <CardContent className="flex flex-col divide-y p-0">
          {occurrences.length === 0 ? <p className="px-5 py-6 text-center text-sm text-muted-foreground">Nenhuma obrigação gerada para este mês ainda.</p> : null}
          {occurrences.map((o) => (
            <div key={o.tx.id} className="flex items-center gap-3 px-5 py-2.5">
              <span className="w-14 text-xs text-muted-foreground">{formatDateShort(o.due)}</span>
              <span className="min-w-0 flex-1 truncate text-sm">{o.tx.description}</span>
              <Badge variant={o.status === "paid" ? "positive" : o.status === "overdue" ? "negative" : o.status === "cancelled" ? "outline" : "warning"}>{STATUS_LABEL[o.status]}</Badge>
              <Money cents={o.tx.amount_cents} className="text-sm font-medium" />
              {o.status !== "paid" && o.status !== "cancelled" ? <PayButton id={o.tx.id} label={o.tx.type === "income" ? "Receber" : "Pagar"} /> : null}
              <TxActions tx={o.tx} />
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex-row items-start justify-between gap-3">
          <div>
            <CardTitle>Regras ({active.length} ativas)</CardTitle>
            <CardDescription>
              Compromisso mensal equivalente em despesas: {formatBRL(monthlyTotal)}
              {subscriptionCount ? (
                <>
                  {" "}· {subscriptionCount} assinatura(s) ativa(s) em{" "}
                  <Link href="/assinaturas" className="font-medium text-primary underline-offset-2 hover:underline">
                    Assinaturas
                  </Link>
                </>
              ) : null}
            </CardDescription>
          </div>
          {canWrite ? (
            <Button size="sm" variant="outline" onClick={() => setEditing("new")}>
              <Plus /> Nova regra
            </Button>
          ) : null}
        </CardHeader>
        <CardContent className="p-0">
          {rules.length === 0 ? (
            <div className="p-5">
              <EmptyState icon={Repeat} title="Nenhuma despesa fixa cadastrada" description="Cadastre financiamento, condomínio, energia, internet, academia, seguro, escola..." />
            </div>
          ) : (
            <div className="divide-y">
              {rules.map((r) => (
                <div key={r.id} className={r.active ? "px-5 py-3" : "px-5 py-3 opacity-60"}>
                  <div className="flex items-center gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{r.description}</p>
                      <p className="mt-0.5 flex flex-wrap gap-1.5 text-[11px] text-muted-foreground">
                        <span>{FREQUENCY_LABEL[r.frequency]}</span>
                        {r.day_of_month ? <span>· dia {r.day_of_month}</span> : null}
                        <span>· {r.categoryName}</span>
                        <span>· {r.accountName}</span>
                        <span>· {r.responsibleName}</span>
                        {r.scope === "shared" ? <Badge variant="primary">Casal</Badge> : null}
                        {r.is_variable ? <Badge variant="outline">Valor variável</Badge> : null}
                        {r.autopay ? <Badge variant="outline">Débito automático</Badge> : null}
                        {!r.active ? <Badge>Pausada</Badge> : null}
                      </p>
                    </div>
                    <div className="text-right">
                      <Money cents={r.amount_cents} className="text-sm font-semibold" />
                      {r.frequency !== "monthly" ? <p className="text-[10px] text-muted-foreground">≈ {formatBRL(r.monthly)}/mês</p> : null}
                    </div>
                    {canWrite ? (
                      <div className="flex">
                        <Button variant="ghost" size="icon" onClick={() => setEditing(r)} aria-label="Editar">
                          <Pencil />
                        </Button>
                        <Button variant="ghost" size="icon" disabled={pending} onClick={() => run(() => toggleRecurringRule(r.id, !r.active))} aria-label={r.active ? "Pausar" : "Reativar"}>
                          {r.active ? <Pause /> : <Play />}
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          disabled={pending}
                          onClick={() => confirm(`Excluir “${r.description}”? Ocorrências futuras não pagas serão removidas; as pagas ficam no histórico.`) && run(() => deleteRecurringRule(r.id))}
                          aria-label="Excluir"
                        >
                          <Trash2 />
                        </Button>
                      </div>
                    ) : null}
                  </div>
                  {r.history.length ? (
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      Histórico de valores: {r.history.map((h) => `${formatDateBR(h.from)}: ${formatBRL(h.amount)}`).join(" → ")}
                    </p>
                  ) : null}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={editing !== null} onOpenChange={(o) => !o && setEditing(null)}>
        {editing ? (
          <DialogContent title={editing === "new" ? "Nova despesa recorrente" : "Editar recorrência"}>
            <RuleForm rule={editing === "new" ? null : editing} onDone={() => setEditing(null)} />
          </DialogContent>
        ) : null}
      </Dialog>
    </div>
  );
}

function RuleForm({ rule, onDone }: { rule: Rule | null; onDone: () => void }) {
  const { accounts, categories, members, meId, today } = useAppData();
  const { pending, run } = useRun();
  const [type, setType] = useState<"expense" | "income" | "transfer">(rule?.type ?? "expense");
  const [f, setF] = useState({
    description: rule?.description ?? "",
    amount: rule ? formatAmount(rule.amount_cents) : "",
    is_variable: rule?.is_variable ?? false,
    category_id: rule?.category_id ?? "",
    account_id: rule?.account_id ?? "",
    to_account_id: rule?.to_account_id ?? "",
    scope: rule?.scope ?? "shared",
    responsible_member_id: rule?.responsible_member_id ?? meId,
    payment_method: rule?.payment_method ?? "",
    frequency: (rule?.frequency ?? "monthly") as Frequency,
    day_of_month: rule?.day_of_month ? String(rule.day_of_month) : "10",
    start_date: rule?.start_date ?? today,
    end_date: rule?.end_date ?? "",
    autopay: rule?.autopay ?? false,
    alert_days_before: String(rule?.alert_days_before ?? 3),
    adjustment_note: "",
    amount_effective_from: today,
  });
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((s) => ({ ...s, [k]: v }));
  const kinds = type === "expense" ? ["expense"] : type === "income" ? ["income"] : ["reserve", "goal", "transfer"];
  const amountChanged = rule && f.amount !== formatAmount(rule.amount_cents);
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        run(() =>
          saveRecurringRule({
            id: rule?.id ?? null,
            type,
            ...f,
            payment_method: (f.payment_method || null) as never,
            category_id: f.category_id || null,
            account_id: f.account_id || null,
            to_account_id: f.to_account_id || null,
            end_date: f.end_date || null,
            day_of_month: f.frequency === "weekly" ? null : Number(f.day_of_month),
            alert_days_before: Number(f.alert_days_before),
          }),
        );
        onDone();
      }}
    >
      <Segmented value={type} onChange={(v) => { setType(v); set("category_id", ""); }} options={[{ value: "expense", label: "Despesa" }, { value: "income", label: "Receita" }, { value: "transfer", label: "Transferência" }]} />
      <Field label="Descrição">
        <Input value={f.description} onChange={(e) => set("description", e.target.value)} required placeholder="Condomínio" />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label={f.is_variable ? "Valor estimado" : "Valor"}>
          <Input inputMode="decimal" value={f.amount} onChange={(e) => set("amount", e.target.value)} required placeholder="0,00" />
        </Field>
        <Field label="Frequência">
          <NativeSelect value={f.frequency} onChange={(e) => set("frequency", e.target.value as Frequency)}>
            {Object.entries(FREQUENCY_LABEL).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </NativeSelect>
        </Field>
        {amountChanged ? (
          <>
            <Field label="Novo valor vale a partir de">
              <Input type="date" value={f.amount_effective_from} onChange={(e) => set("amount_effective_from", e.target.value)} />
            </Field>
            <Field label="Motivo do reajuste">
              <Input value={f.adjustment_note} onChange={(e) => set("adjustment_note", e.target.value)} placeholder="Reajuste anual" />
            </Field>
          </>
        ) : null}
        {f.frequency !== "weekly" ? (
          <Field label="Dia do vencimento">
            <Input type="number" min={1} max={31} value={f.day_of_month} onChange={(e) => set("day_of_month", e.target.value)} />
          </Field>
        ) : null}
        <Field label="Categoria">
          <NativeSelect value={f.category_id} onChange={(e) => set("category_id", e.target.value)}>
            <option value="">—</option>
            {categories.filter((c) => !c.parent_id && !c.archived && kinds.includes(c.kind)).map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field label={type === "transfer" ? "Conta de origem" : "Conta de pagamento"}>
          <NativeSelect value={f.account_id} onChange={(e) => set("account_id", e.target.value)} required={type === "transfer"}>
            <option value="">—</option>
            {accounts.filter((a) => !a.archived).map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </NativeSelect>
        </Field>
        {type === "transfer" ? (
          <Field label="Conta de destino">
            <NativeSelect value={f.to_account_id} onChange={(e) => set("to_account_id", e.target.value)} required>
              <option value="">—</option>
              {accounts.filter((a) => !a.archived && a.id !== f.account_id).map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </NativeSelect>
          </Field>
        ) : null}
        <Field label="Responsável">
          <NativeSelect value={f.responsible_member_id} onChange={(e) => set("responsible_member_id", e.target.value)}>
            {members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.display_name}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field label="Início">
          <Input type="date" value={f.start_date} onChange={(e) => set("start_date", e.target.value)} required />
        </Field>
        <Field label="Término (opcional)">
          <Input type="date" value={f.end_date} onChange={(e) => set("end_date", e.target.value)} />
        </Field>
        <Field label="Alertar dias antes">
          <Input type="number" min={0} max={60} value={f.alert_days_before} onChange={(e) => set("alert_days_before", e.target.value)} />
        </Field>
      </div>
      <label className="flex items-center justify-between rounded-lg border px-3 py-2 text-sm">
        Compartilhado do casal <Switch checked={f.scope === "shared"} onCheckedChange={(c) => set("scope", c ? "shared" : "personal")} />
      </label>
      <label className="flex items-center justify-between rounded-lg border px-3 py-2 text-sm">
        Valor variável (ex.: energia) <Switch checked={f.is_variable} onCheckedChange={(c) => set("is_variable", c)} />
      </label>
      <label className="flex items-center justify-between rounded-lg border px-3 py-2 text-sm">
        <span>
          Débito automático
          <span className="block text-[11px] text-muted-foreground">Mesmo assim, só conta como pago após sua confirmação.</span>
        </span>
        <Switch checked={f.autopay} onCheckedChange={(c) => set("autopay", c)} />
      </label>
      <Button type="submit" disabled={pending}>
        Salvar
      </Button>
    </form>
  );
}
