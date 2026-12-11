"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { Check, FlaskConical, Info, Landmark, Plus, RotateCcw, TrendingDown, TrendingUp, Wallet, X } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Field, Input, NativeSelect } from "@/components/ui/input";
import { Segmented } from "@/components/ui/segmented";
import { StatCard } from "@/components/app/stat-card";
import { ProjectionLines } from "@/components/app/charts";
import { useRun } from "@/components/app/tx-actions";
import { useAppData } from "@/components/app/app-data";
import { saveBudgetItem, setIncome } from "@/lib/actions/budget";
import { compareScenario, type MonthBase, type ProjectionStart, type Scenario } from "@/lib/finance/projection";
import { addMonthsToMonth, formatMonthLabel, monthsRange } from "@/lib/finance/dates";
import { formatAmount, formatBRL, parseMoney } from "@/lib/finance/money";
import { cn } from "@/lib/utils";

type Horizon = "3" | "6" | "12";
type CatChange = { key: number; categoryId: string; amount: string };

interface Props {
  start: ProjectionStart;
  bases: MonthBase[];
  categories: Array<{ id: string; name: string; planned: number }>;
  members: Array<{ id: string; name: string; income: number }>;
  budgetSource: string | null;
  nextMonth: string;
  individual: boolean;
  forecast: { current: number; inflows: number; outflows: number; cards: number; variable: number; before: number; contributions: number; after: number; unallocated: number };
}

const money = (s: string) => {
  const v = parseMoney(s);
  return v === null || v < 0 ? null : v;
};

export function ForecastView({ start, bases, categories, members, budgetSource, nextMonth, individual, forecast: f }: Props) {
  const { canWrite, openTransaction } = useAppData();
  const { pending, run } = useRun();
  const [horizon, setHorizon] = useState<Horizon>("6");
  const [cats, setCats] = useState<CatChange[]>([]);
  const [income, setIncomeChange] = useState<{ memberId: string; amount: string; from: string } | null>(null);
  const [saving, setSaving] = useState("");
  const [purchase, setPurchase] = useState<{ amount: string; installments: string; first: string; description: string } | null>(null);
  const [confirm, setConfirm] = useState<null | { title: string; body: string; action: () => void }>(null);

  const months = useMemo(() => bases.slice(0, Number(horizon)), [bases, horizon]);
  const futureMonths = monthsRange(nextMonth, addMonthsToMonth(nextMonth, 11));

  const scenario: Scenario = useMemo(() => {
    const s: Scenario = {};
    const ca: Record<string, number> = {};
    for (const c of cats) {
      const v = money(c.amount);
      if (c.categoryId && v !== null) ca[c.categoryId] = v;
    }
    if (Object.keys(ca).length) s.categoryAmounts = ca;
    if (income) {
      const v = money(income.amount);
      if (income.memberId && v !== null) s.incomeChanges = [{ memberId: income.memberId, amount: v, from: income.from }];
    }
    const sv = money(saving);
    if (saving.trim() && sv !== null) s.monthlySaving = sv;
    if (purchase) {
      const v = money(purchase.amount);
      const n = Math.trunc(Number(purchase.installments));
      if (v && n >= 1 && n <= 120) s.purchases = [{ amount: v, installments: n, firstMonth: purchase.first }];
    }
    return s;
  }, [cats, income, saving, purchase]);
  const active = Object.keys(scenario).length > 0;
  const cmp = useMemo(() => compareScenario(start, months, scenario), [start, months, scenario]);
  const base = cmp.base;
  const sim = cmp.scenario;
  const endBase = base.at(-1)!;
  const endSim = sim.at(-1)!;
  const firstNegBase = base.find((r) => r.free < 0)?.month ?? null;

  const chartData = base.map((r, i) => ({ month: r.month, balance: r.balance, free: r.free, ...(active ? { sBalance: sim[i]!.balance, sFree: sim[i]!.free } : {}) }));
  const catName = (id: string) => categories.find((c) => c.id === id)?.name ?? "Categoria";

  const reset = () => {
    setCats([]);
    setIncomeChange(null);
    setSaving("");
    setPurchase(null);
  };
  const addCat = (categoryId = categories[0]?.id ?? "", amount = "") => setCats((xs) => [...xs, { key: Date.now() + xs.length, categoryId, amount }]);
  const findCat = (re: RegExp) => categories.find((c) => re.test(c.name.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()));

  // Exemplos prontos (preenchem o formulário; nada é salvo).
  const presets: Array<{ label: string; apply: () => void; disabled?: boolean }> = [
    {
      label: "Condomínio +R$ 100",
      disabled: !findCat(/condom/),
      apply: () => {
        const c = findCat(/condom/)!;
        addCat(c.id, formatAmount(c.planned + 10000));
      },
    },
    {
      label: "Aumento de salário",
      disabled: members.length === 0,
      apply: () => {
        const m = members[0]!;
        setIncomeChange({ memberId: m.id, amount: formatAmount(Math.round(m.income * 1.1)), from: nextMonth });
      },
    },
    {
      label: "Mercado em R$ 500",
      disabled: !findCat(/mercado/),
      apply: () => addCat(findCat(/mercado/)!.id, "500,00"),
    },
    { label: "Guardar R$ 1.200/mês", apply: () => setSaving("1.200,00") },
    { label: "Móvel em 10x", apply: () => setPurchase({ amount: "3.000,00", installments: "10", first: nextMonth, description: "Móvel" }) },
  ];

  const applyCat = (c: CatChange) => {
    const v = money(c.amount);
    if (v === null) return;
    setConfirm({
      title: "Aplicar ao orçamento real?",
      body: `O orçamento de ${catName(c.categoryId)} em ${formatMonthLabel(nextMonth)} passa a ser ${formatBRL(v)}. Os meses seguintes sem orçamento próprio seguem este valor na previsão; para copiá-lo, use "Copiar mês anterior" no Planejamento. Meses já planejados não mudam.`,
      action: () => run(() => saveBudgetItem({ month: nextMonth, categoryId: c.categoryId, planned: formatAmount(v) })),
    });
  };
  const applyIncome = () => {
    if (!income) return;
    const v = money(income.amount);
    if (v === null) return;
    const m = members.find((x) => x.id === income.memberId);
    setConfirm({
      title: "Aplicar a nova renda?",
      body: `A renda líquida de ${m?.name ?? "—"} passa a ser ${formatBRL(v)} a partir de ${formatMonthLabel(income.from)}. Os meses anteriores e os meses já fechados são preservados.`,
      action: () => run(() => setIncome({ memberId: income.memberId, month: income.from, amount: formatAmount(v) })),
    });
  };

  return (
    <div className="flex flex-col gap-5">
      {individual ? (
        <p className="flex items-start gap-2 rounded-lg border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
          <Info className="mt-0.5 size-3.5 shrink-0" />
          Visão individual: usa a sua renda e as suas contas, mas o orçamento é o do espaço (compartilhado). Para a previsão da casa, use a visão do casal ou consolidada.
        </p>
      ) : null}

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Saldo bancário atual" cents={f.current} icon={Landmark} explain="Soma das contas bancárias e dinheiro da visão atual, com tudo que já foi pago ou recebido até hoje. Limite de cartão não entra." />
        <StatCard
          label="Fechamento do mês"
          cents={f.before}
          hint="Antes dos aportes planejados"
          icon={TrendingUp}
          tone={f.before < 0 ? "negative" : "none"}
          explain={
            <>
              <p className="font-medium">Saldo atual {formatBRL(f.current)}</p>
              <p>+ entradas previstas {formatBRL(f.inflows)}</p>
              <p>− saídas pendentes e previstas {formatBRL(f.outflows)}</p>
              <p>− faturas de cartão a vencer {formatBRL(f.cards)}</p>
              <p>− orçamento variável ainda não gasto {formatBRL(f.variable)}</p>
            </>
          }
        />
        <StatCard
          label="Disponível após obrigações"
          cents={f.after}
          icon={Wallet}
          emphasis
          tone={f.after < 0 ? "negative" : "positive"}
          explain={`Fechamento do mês menos os aportes planejados ainda não feitos (${formatBRL(f.contributions)}). Aportes não são consumo: o dinheiro continua no patrimônio, só deixa de estar livre.`}
        />
        <StatCard
          label="Não alocado no orçamento"
          cents={f.unallocated}
          tone={f.unallocated < 0 ? "negative" : "none"}
          explain="Renda planejada do mês menos tudo o que foi distribuído no Planejamento (despesas + reservas + metas). Negativo: o plano gasta mais do que a renda."
        />
      </section>

      <Card>
        <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle>Projeção de caixa</CardTitle>
            <CardDescription>
              Saldo no fim de cada mês. &quot;Livre&quot; desconta o que já está guardado em metas e os aportes planejados.
              {budgetSource ? ` Orçamento base: ${formatMonthLabel(budgetSource)} (repetido nos meses sem orçamento).` : " Sem orçamento definido: a projeção usa só os compromissos já lançados."}
            </CardDescription>
          </div>
          <Segmented<Horizon>
            size="sm"
            value={horizon}
            onChange={setHorizon}
            options={[
              { value: "3", label: "3 meses" },
              { value: "6", label: "6 meses" },
              { value: "12", label: "12 meses" },
            ]}
          />
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Mini label={`Saldo total em ${formatMonthLabel(endBase.month, "short")}`} value={endBase.balance} sim={active ? endSim.balance : undefined} />
            <Mini label={`Livre em ${formatMonthLabel(endBase.month, "short")}`} value={endBase.free} sim={active ? endSim.free : undefined} />
            <Mini label="Sobra média por mês" value={avg(base.slice(1).map((r) => r.net - r.contributions))} sim={active ? avg(sim.slice(1).map((r) => r.net - r.contributions)) : undefined} />
            <div className="rounded-lg border p-3">
              <p className="text-xs text-muted-foreground">Primeiro mês no vermelho</p>
              <p className={cn("mt-1 text-sm font-semibold", (active ? cmp.firstNegativeMonth : firstNegBase) ? "text-negative" : "text-positive")}>
                {(active ? cmp.firstNegativeMonth : firstNegBase) ? formatMonthLabel((active ? cmp.firstNegativeMonth : firstNegBase)!) : "Nenhum no período"}
              </p>
            </div>
          </div>
          <ProjectionLines data={chartData} withScenario={active} />
          <div className="-mx-4 overflow-x-auto sm:mx-0">
            <table className="w-full min-w-[640px] text-sm tabular">
              <thead>
                <tr className="border-b text-left text-xs text-muted-foreground">
                  <th className="px-2 py-2 font-medium">Mês</th>
                  <th className="px-2 py-2 text-right font-medium">Receitas</th>
                  <th className="px-2 py-2 text-right font-medium">Despesas</th>
                  <th className="px-2 py-2 text-right font-medium">Aportes</th>
                  <th className="px-2 py-2 text-right font-medium">Saldo total</th>
                  <th className="px-2 py-2 text-right font-medium">Livre</th>
                  {active ? <th className="px-2 py-2 text-right font-medium">Livre no cenário</th> : null}
                </tr>
              </thead>
              <tbody>
                {base.map((r, i) => (
                  <tr key={r.month} className="border-b last:border-0">
                    <td className="px-2 py-2">
                      {formatMonthLabel(r.month, "short")}
                      {i === 0 ? <span className="ml-1 text-[11px] text-muted-foreground">(atual)</span> : null}
                    </td>
                    <td className="px-2 py-2 text-right">{i === 0 ? "—" : formatBRL(r.income)}</td>
                    <td className="px-2 py-2 text-right">{i === 0 ? "—" : formatBRL(r.expenses)}</td>
                    <td className="px-2 py-2 text-right">{formatBRL(r.contributions)}</td>
                    <td className={cn("px-2 py-2 text-right", r.balance < 0 && "text-negative")}>{formatBRL(r.balance)}</td>
                    <td className={cn("px-2 py-2 text-right font-medium", r.free < 0 && "text-negative")}>{formatBRL(r.free)}</td>
                    {active ? (
                      <td className={cn("px-2 py-2 text-right font-medium", sim[i]!.free < 0 && "text-negative")}>
                        {formatBRL(sim[i]!.free)}
                        <Delta value={sim[i]!.free - r.free} />
                      </td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-muted-foreground">
            Mês atual: previsão detalhada (pendências, faturas e orçamento variável restante). Meses seguintes: renda planejada de cada pessoa e, por categoria, o maior valor entre o orçamento e
            o que já está lançado (contas previstas, recorrências, parcelas e faturas de cartão no mês do vencimento) — nunca os dois somados.
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2">
              <FlaskConical className="size-4" /> Simulador de cenários
            </CardTitle>
            {active ? (
              <Button size="sm" variant="ghost" onClick={reset}>
                <RotateCcw /> Limpar cenário
              </Button>
            ) : null}
          </div>
          <CardDescription>Teste mudanças sem tocar nos dados reais. Nada é salvo, a menos que você clique em &quot;Aplicar&quot; e confirme.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-5">
          <div className="flex flex-wrap gap-2">
            {presets.map((p) => (
              <Button key={p.label} size="sm" variant="outline" disabled={p.disabled} onClick={p.apply}>
                E se… {p.label}
              </Button>
            ))}
          </div>

          {active ? (
            <div className={cn("rounded-lg border p-3 text-sm", cmp.freeDelta >= 0 ? "border-positive/30 bg-positive/8" : "border-negative/30 bg-negative/8")}>
              <p className="font-medium">
                {cmp.freeDelta >= 0 ? "Sobra mais" : "Sobra menos"}: {formatBRL(Math.abs(cmp.freeDelta))} em {horizon} meses
                <span className="font-normal text-muted-foreground"> ({cmp.monthlyDelta >= 0 ? "+" : "−"}{formatBRL(Math.abs(cmp.monthlyDelta))} por mês, em média)</span>
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Saldo livre em {formatMonthLabel(endBase.month)}: {formatBRL(endBase.free)} → <strong className="text-foreground">{formatBRL(endSim.free)}</strong>.
                {cmp.firstNegativeMonth ? ` Atenção: o saldo livre fica negativo em ${formatMonthLabel(cmp.firstNegativeMonth)}.` : ""}
              </p>
            </div>
          ) : null}

          <div className="grid gap-4 lg:grid-cols-2">
            <Block title="Valor mensal de categorias" hint="Ex.: condomínio atual + R$ 100, mercado em R$ 500. Substitui o orçamento e o que já está lançado na categoria.">
              {cats.map((c) => (
                <div key={c.key} className="flex flex-wrap items-end gap-2">
                  <Field label="Categoria" className="min-w-48 flex-1" hint={`Orçamento atual: ${formatBRL(categories.find((o) => o.id === c.categoryId)?.planned ?? 0)}`}>
                    <NativeSelect value={c.categoryId} onChange={(e) => setCats((xs) => xs.map((x) => (x.key === c.key ? { ...x, categoryId: e.target.value } : x)))}>
                      {categories.map((o) => (
                        <option key={o.id} value={o.id}>
                          {o.name}
                        </option>
                      ))}
                    </NativeSelect>
                  </Field>
                  <Field label="Novo valor mensal" className="w-36">
                    <Input inputMode="decimal" value={c.amount} placeholder="0,00" onChange={(e) => setCats((xs) => xs.map((x) => (x.key === c.key ? { ...x, amount: e.target.value } : x)))} />
                  </Field>
                  {canWrite && money(c.amount) !== null ? (
                    <Button size="sm" variant="outline" className="mb-0.5" disabled={pending} onClick={() => applyCat(c)}>
                      <Check /> Aplicar
                    </Button>
                  ) : null}
                  <Button size="icon" variant="ghost" className="mb-0.5" aria-label="Remover" onClick={() => setCats((xs) => xs.filter((x) => x.key !== c.key))}>
                    <X />
                  </Button>
                </div>
              ))}
              <Button size="sm" variant="ghost" className="self-start" disabled={categories.length === 0} onClick={() => addCat()}>
                <Plus /> Alterar uma categoria
              </Button>
            </Block>

            <Block title="Renda" hint="Ex.: aumento de salário a partir de um mês.">
              {income ? (
                <div className="flex flex-wrap items-end gap-2">
                  <Field label="Pessoa" className="min-w-32 flex-1">
                    <NativeSelect value={income.memberId} onChange={(e) => setIncomeChange({ ...income, memberId: e.target.value })}>
                      {members.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name} (hoje {formatBRL(m.income)})
                        </option>
                      ))}
                    </NativeSelect>
                  </Field>
                  <Field label="Nova renda líquida" className="w-36">
                    <Input inputMode="decimal" value={income.amount} onChange={(e) => setIncomeChange({ ...income, amount: e.target.value })} />
                  </Field>
                  <Field label="A partir de" className="w-36">
                    <NativeSelect value={income.from} onChange={(e) => setIncomeChange({ ...income, from: e.target.value })}>
                      {futureMonths.map((m) => (
                        <option key={m} value={m}>
                          {formatMonthLabel(m, "short")}
                        </option>
                      ))}
                    </NativeSelect>
                  </Field>
                  {canWrite && money(income.amount) !== null ? (
                    <Button size="sm" variant="outline" className="mb-0.5" disabled={pending} onClick={applyIncome}>
                      <Check /> Aplicar
                    </Button>
                  ) : null}
                  <Button size="icon" variant="ghost" className="mb-0.5" aria-label="Remover" onClick={() => setIncomeChange(null)}>
                    <X />
                  </Button>
                </div>
              ) : (
                <Button size="sm" variant="ghost" className="self-start" disabled={members.length === 0} onClick={() => setIncomeChange({ memberId: members[0]!.id, amount: formatAmount(members[0]!.income), from: nextMonth })}>
                  <Plus /> Simular outra renda
                </Button>
              )}
            </Block>

            <Block title="Quanto guardar por mês" hint="Substitui o total de aportes planejados (reservas + metas). Guardar não é gastar: muda o saldo livre, não o patrimônio.">
              <div className="flex items-end gap-2">
                <Field label="Aporte mensal total" className="w-44">
                  <Input inputMode="decimal" value={saving} placeholder={formatAmount(bases[0]?.contributions ?? 0)} onChange={(e) => setSaving(e.target.value)} />
                </Field>
                {saving ? (
                  <Button size="icon" variant="ghost" className="mb-0.5" aria-label="Remover" onClick={() => setSaving("")}>
                    <X />
                  </Button>
                ) : null}
              </div>
              {saving && canWrite ? (
                <p className="text-xs text-muted-foreground">
                  Para aplicar, ajuste os aportes mensais em{" "}
                  <Link href="/metas" className="underline">
                    Metas
                  </Link>{" "}
                  ou a distribuição no{" "}
                  <Link href="/planejamento" className="underline">
                    Planejamento
                  </Link>
                  .
                </p>
              ) : null}
            </Block>

            <Block title="Compra parcelada" hint="Ex.: móvel em 10x. Cada parcela sai no mês correspondente.">
              {purchase ? (
                <>
                  <div className="flex flex-wrap items-end gap-2">
                    <Field label="Valor total" className="w-32">
                      <Input inputMode="decimal" value={purchase.amount} onChange={(e) => setPurchase({ ...purchase, amount: e.target.value })} />
                    </Field>
                    <Field label="Parcelas" className="w-20">
                      <Input inputMode="numeric" value={purchase.installments} onChange={(e) => setPurchase({ ...purchase, installments: e.target.value })} />
                    </Field>
                    <Field label="1ª parcela" className="w-32">
                      <NativeSelect value={purchase.first} onChange={(e) => setPurchase({ ...purchase, first: e.target.value })}>
                        {futureMonths.map((m) => (
                          <option key={m} value={m}>
                            {formatMonthLabel(m, "short")}
                          </option>
                        ))}
                      </NativeSelect>
                    </Field>
                    <Button size="icon" variant="ghost" className="mb-0.5" aria-label="Remover" onClick={() => setPurchase(null)}>
                      <X />
                    </Button>
                  </div>
                  {money(purchase.amount) && Number(purchase.installments) >= 1 ? (
                    <p className="text-xs text-muted-foreground">
                      {purchase.installments}x de ~{formatBRL(Math.round(money(purchase.amount)! / Math.max(1, Math.trunc(Number(purchase.installments)))))}
                    </p>
                  ) : null}
                  {canWrite && money(purchase.amount) ? (
                    <Button
                      size="sm"
                      variant="outline"
                      className="self-start"
                      onClick={() =>
                        openTransaction({
                          type: "expense",
                          description: purchase.description,
                          amountText: formatAmount(money(purchase.amount)!),
                          installments: Math.max(1, Math.trunc(Number(purchase.installments)) || 1),
                        })
                      }
                    >
                      <Check /> Lançar esta compra…
                    </Button>
                  ) : null}
                </>
              ) : (
                <Button size="sm" variant="ghost" className="self-start" onClick={() => setPurchase({ amount: "", installments: "10", first: nextMonth, description: "" })}>
                  <Plus /> Simular uma compra
                </Button>
              )}
            </Block>
          </div>
        </CardContent>
      </Card>

      <Dialog open={!!confirm} onOpenChange={(o) => !o && setConfirm(null)}>
        <DialogContent title={confirm?.title ?? ""} description="Esta ação altera os dados reais do espaço.">
          <p className="text-sm">{confirm?.body}</p>
          <div className="mt-4 flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setConfirm(null)}>
              Cancelar
            </Button>
            <Button
              disabled={pending}
              onClick={() => {
                confirm?.action();
                setConfirm(null);
              }}
            >
              Confirmar e aplicar
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function avg(xs: number[]) {
  return xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : 0;
}

function Mini({ label, value, sim }: { label: string; value: number; sim?: number }) {
  return (
    <div className="rounded-lg border p-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className={cn("mt-1 text-base font-semibold tabular", value < 0 && "text-negative")}>{formatBRL(value)}</p>
      {sim !== undefined ? (
        <p className="mt-0.5 text-xs tabular text-muted-foreground">
          Cenário: <span className={cn("font-medium", sim < 0 ? "text-negative" : "text-foreground")}>{formatBRL(sim)}</span>
        </p>
      ) : null}
    </div>
  );
}

function Delta({ value }: { value: number }) {
  if (value === 0) return null;
  const Icon = value > 0 ? TrendingUp : TrendingDown;
  return (
    <Badge variant="outline" className={cn("ml-1.5 gap-0.5 px-1 text-[10px]", value > 0 ? "text-positive" : "text-negative")}>
      <Icon className="size-3" />
      {formatBRL(Math.abs(value))}
    </Badge>
  );
}

function Block({ title, hint, children }: { title: string; hint: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-2.5 rounded-lg border p-3">
      <div>
        <p className="text-sm font-medium">{title}</p>
        <p className="text-xs text-muted-foreground">{hint}</p>
      </div>
      {children}
    </div>
  );
}
