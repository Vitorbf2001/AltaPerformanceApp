"use client";
import { useState } from "react";
import { ArrowRight, Lock, LockOpen, Scale, Send } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Field, Input, NativeSelect } from "@/components/ui/input";
import { Money } from "@/components/app/money";
import { useRun } from "@/components/app/tx-actions";
import { useAppData } from "@/components/app/app-data";
import { closeMonth, reopenMonth, saveSplitRule } from "@/lib/actions/couple";
import { SPLIT_METHOD_LABEL } from "@/lib/finance/split";
import { formatAmount, formatBRL, parseMoney, percent } from "@/lib/finance/money";
import { formatMonthLabel } from "@/lib/finance/dates";
import type { CoupleMonth } from "@/lib/finance/couple";
import type { SplitMethod } from "@/lib/finance/types";

interface Props {
  month: string;
  members: Array<{ id: string; name: string; hasLogin: boolean }>;
  rule: { method: SplitMethod; params: Record<string, number> } | null;
  ruleSince: string | null;
  closed: { at: string } | null;
  result: CoupleMonth;
  transfers: Array<{ account: { id: string; name: string; purpose: string | null }; total: number; shares: Array<{ memberId: string; amount: number; weightBps: number }>; transferred: Record<string, number> }>;
  history: Array<{ month: string; closed: boolean; shared: number; rows: Array<{ memberId: string; share: number; contributed: number; bps: number }> }>;
  goals: Array<{ name: string; planned: number; done: number }>;
  personalAccounts: Array<{ id: string; owner: string | null }>;
  isAdmin: boolean;
  canWrite: boolean;
}

export function CoupleView(p: Props) {
  const { openTransaction, today } = useAppData();
  const { pending, run } = useRun();
  const name = (id: string) => p.members.find((m) => m.id === id)?.name ?? "—";
  const r = p.result;

  return (
    <div className="flex flex-col gap-5">
      {p.closed ? (
        <div className="flex items-center gap-2 rounded-lg border bg-muted/50 px-3 py-2 text-sm">
          <Lock className="size-4" /> Mês fechado em {new Date(p.closed.at).toLocaleDateString("pt-BR")}. Os valores abaixo usam a regra e as rendas congeladas.
          {p.isAdmin ? (
            <Button size="sm" variant="ghost" className="ml-auto" disabled={pending} onClick={() => confirm("Reabrir o mês permite alterar lançamentos dele. Continuar?") && run(() => reopenMonth(p.month))}>
              <LockOpen /> Reabrir
            </Button>
          ) : null}
        </div>
      ) : null}

      {/* Rendas e participação */}
      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="p-4">
          <p className="text-xs text-muted-foreground">Renda total</p>
          <Money cents={r.incomeTotal} className="text-xl font-semibold" />
        </Card>
        <Card className="p-4">
          <p className="text-xs text-muted-foreground">Despesas compartilhadas do mês</p>
          <Money cents={r.sharedExpenses} className="text-xl font-semibold" />
          <p className="text-[11px] text-muted-foreground">Pagas + pendentes, por competência</p>
        </Card>
        {r.rows.map((row) => (
          <Card key={row.memberId} className="p-4">
            <p className="text-xs text-muted-foreground">Renda de {name(row.memberId)}</p>
            <Money cents={row.income} className="text-xl font-semibold" />
            <p className="text-[11px] text-muted-foreground">
              {percent(row.income, r.incomeTotal).toLocaleString("pt-BR")}% da renda · cota {(row.share.weightBps / 100).toLocaleString("pt-BR")}%
            </p>
          </Card>
        ))}
      </section>

      {/* Prestação de contas */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Scale className="size-4" /> Prestação de contas de {formatMonthLabel(p.month)}
          </CardTitle>
          <CardDescription>
            Regra: {p.rule ? SPLIT_METHOD_LABEL[p.rule.method] : "50% para cada (padrão)"}. Contribuição = despesas compartilhadas pagas do próprio bolso + transferências para contas compartilhadas.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2">
          {r.rows.map((row) => {
            const pct = row.share.amount ? Math.round((row.contributed / row.share.amount) * 100) : 100;
            return (
              <div key={row.memberId} className="rounded-lg border p-4">
                <div className="flex items-center justify-between">
                  <span className="font-medium">{name(row.memberId)}</span>
                  {row.pending <= 0 ? <Badge variant="positive">Em dia</Badge> : <Badge variant="warning">Falta {formatBRL(row.pending)}</Badge>}
                </div>
                <Progress className="mt-3" value={pct} tone={row.pending <= 0 ? "positive" : "primary"} />
                <dl className="mt-3 grid grid-cols-2 gap-y-1 text-xs">
                  <dt className="text-muted-foreground">Cota nas despesas</dt>
                  <dd className="tabular text-right font-medium">{formatBRL(row.share.amount)}</dd>
                  <dt className="text-muted-foreground">Já contribuiu</dt>
                  <dd className="tabular text-right">{formatBRL(row.contributed)}</dd>
                  <dt className="text-muted-foreground">{row.pending >= 0 ? "Pendente" : "Contribuiu a mais"}</dt>
                  <dd className="tabular text-right">{formatBRL(Math.abs(row.pending))}</dd>
                  <dt className="text-muted-foreground">Sobra após a cota</dt>
                  <dd className="tabular text-right">
                    <Money cents={row.remainingAfterShare} tone={row.remainingAfterShare < 0 ? "negative" : "positive"} />
                  </dd>
                </dl>
              </div>
            );
          })}
          {r.settlement ? (
            <div className="flex items-center gap-2 rounded-lg bg-accent px-3 py-2 text-sm text-accent-foreground sm:col-span-2">
              Para equilibrar o que já foi pago: <b>{name(r.settlement.from)}</b> <ArrowRight className="size-4" /> <b>{name(r.settlement.to)}</b> {formatBRL(r.settlement.amount)}
            </div>
          ) : null}
        </CardContent>
      </Card>

      {/* Transferências necessárias para contas compartilhadas */}
      <Card>
        <CardHeader>
          <CardTitle>Transferências para contas da casa</CardTitle>
          <CardDescription>Calculado a partir das despesas do mês debitadas em cada conta compartilhada (ex.: financiamento e condomínio no Nubank — Apartamento).</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {p.transfers.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Nenhuma despesa do mês está vinculada a uma conta compartilhada. Gere as obrigações em “Fixas e recorrentes” usando a conta do apartamento.
            </p>
          ) : null}
          {p.transfers.map((t) => (
            <div key={t.account.id} className="rounded-lg border p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-medium">{t.account.name}</p>
                  {t.account.purpose ? <p className="text-[11px] text-muted-foreground">{t.account.purpose}</p> : null}
                </div>
                <Money cents={t.total} className="font-semibold" />
              </div>
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                {t.shares.map((s) => {
                  const done = t.transferred[s.memberId] ?? 0;
                  const left = s.amount - done;
                  const from = p.personalAccounts.find((a) => a.owner === s.memberId)?.id ?? "";
                  return (
                    <div key={s.memberId} className="flex items-center gap-3 rounded-md bg-muted/50 px-3 py-2 text-sm">
                      <div className="flex-1">
                        <p className="font-medium">{name(s.memberId)}</p>
                        <p className="text-[11px] text-muted-foreground">
                          Deve transferir {formatBRL(s.amount)} · feito {formatBRL(done)}
                        </p>
                      </div>
                      {left > 0 && p.canWrite ? (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            openTransaction({
                              type: "transfer",
                              status: "paid",
                              amountText: formatAmount(left),
                              description: `Transferência — ${t.account.name}`,
                              account_id: from,
                              to_account_id: t.account.id,
                              scope: "shared",
                              responsible_member_id: s.memberId,
                              transaction_date: today,
                            })
                          }
                        >
                          <Send /> Registrar
                        </Button>
                      ) : (
                        <Badge variant="positive">Feito</Badge>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <SplitRuleEditor members={p.members} rule={p.rule} since={p.ruleSince} month={p.month} canWrite={p.canWrite && !p.closed} />
        <Card>
          <CardHeader>
            <CardTitle>Metas compartilhadas do mês</CardTitle>
            <CardDescription>Aportes (transferências compartilhadas com categoria de reserva/meta) x planejado. Gestão completa de metas: Fase 3.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            {p.goals.length === 0 ? <p className="text-sm text-muted-foreground">Nenhuma reserva ou meta no orçamento deste mês.</p> : null}
            {p.goals.map((g) => (
              <div key={g.name}>
                <div className="flex justify-between text-sm">
                  <span>{g.name}</span>
                  <span className="tabular text-xs text-muted-foreground">
                    {formatBRL(g.done)} / {formatBRL(g.planned)}
                  </span>
                </div>
                <Progress className="mt-1" tone="positive" value={percent(g.done, g.planned)} />
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex-row items-start justify-between gap-3">
          <div>
            <CardTitle>Histórico de divisão</CardTitle>
            <CardDescription>Meses fechados mantêm a regra da época, mesmo que ela mude depois.</CardDescription>
          </div>
          {!p.closed && p.canWrite ? (
            <Button size="sm" variant="outline" disabled={pending} onClick={() => confirm(`Fechar ${formatMonthLabel(p.month)}? Os lançamentos do mês ficarão bloqueados para edição.`) && run(() => closeMonth(p.month))}>
              <Lock /> Fechar {formatMonthLabel(p.month, "short")}
            </Button>
          ) : null}
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full min-w-[480px] text-sm">
            <thead>
              <tr className="text-left text-xs text-muted-foreground">
                <th className="py-2 font-medium">Mês</th>
                <th className="py-2 text-right font-medium">Compartilhado</th>
                {p.members.map((m) => (
                  <th key={m.id} className="py-2 text-right font-medium">
                    {m.name} (cota / pago)
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y">
              {p.history.map((h) => (
                <tr key={h.month}>
                  <td className="py-2">
                    {formatMonthLabel(h.month, "short")} {h.closed ? <Lock className="inline size-3 text-muted-foreground" aria-label="fechado" /> : null}
                  </td>
                  <td className="tabular py-2 text-right">{formatBRL(h.shared)}</td>
                  {p.members.map((m) => {
                    const row = h.rows.find((x) => x.memberId === m.id);
                    return (
                      <td key={m.id} className="tabular py-2 text-right text-xs">
                        {row ? `${formatBRL(row.share)} / ${formatBRL(row.contributed)}` : "—"}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}

function SplitRuleEditor({ members, rule, since, month, canWrite }: { members: Props["members"]; rule: Props["rule"]; since: string | null; month: string; canWrite: boolean }) {
  const { pending, run } = useRun();
  const [method, setMethod] = useState<SplitMethod>(rule?.method ?? "income_proportional");
  const [vals, setVals] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      members.map((m) => {
        const v = rule?.params[m.id];
        if (v === undefined) return [m.id, method === "custom_percent" ? String(100 / members.length) : ""];
        return [m.id, rule?.method === "custom_percent" ? String(v / 100).replace(".", ",") : formatAmount(v)];
      }),
    ),
  );
  const [from, setFrom] = useState(month);
  return (
    <Card>
      <CardHeader>
        <CardTitle>Regra de divisão</CardTitle>
        <CardDescription>{since ? `Vigente desde ${formatMonthLabel(since)}.` : "Usando o padrão."} Mudanças valem a partir do mês escolhido; meses fechados não mudam.</CardDescription>
      </CardHeader>
      <CardContent>
        <form
          className="flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            const params: Record<string, number> = {};
            if (method === "custom_percent") for (const m of members) params[m.id] = Math.round(Number((vals[m.id] ?? "0").replace(",", ".")) * 100);
            if (method === "fixed_amount") for (const m of members) params[m.id] = parseMoney(vals[m.id] ?? "") ?? 0;
            run(() => saveSplitRule({ method, params, fromMonth: from }));
          }}
        >
          <Field label="Método">
            <NativeSelect value={method} onChange={(e) => setMethod(e.target.value as SplitMethod)} disabled={!canWrite}>
              {Object.entries(SPLIT_METHOD_LABEL).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </NativeSelect>
          </Field>
          {method === "custom_percent" || method === "fixed_amount" ? (
            <div className="grid grid-cols-2 gap-3">
              {members.map((m) => (
                <Field key={m.id} label={`${m.name} ${method === "custom_percent" ? "(%)" : "(R$)"}`}>
                  <Input inputMode="decimal" value={vals[m.id] ?? ""} onChange={(e) => setVals((s) => ({ ...s, [m.id]: e.target.value }))} disabled={!canWrite} />
                </Field>
              ))}
            </div>
          ) : null}
          {method === "fixed_amount" ? <p className="text-[11px] text-muted-foreground">Diferença entre o total e a soma dos valores fixos é dividida igualmente.</p> : null}
          <Field label="Vale a partir de (mês)">
            <Input type="month" value={from} onChange={(e) => setFrom(e.target.value)} disabled={!canWrite} />
          </Field>
          {canWrite ? (
            <Button type="submit" disabled={pending}>
              Salvar regra
            </Button>
          ) : null}
        </form>
      </CardContent>
    </Card>
  );
}
