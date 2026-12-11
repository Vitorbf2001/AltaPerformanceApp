import type { Metadata } from "next";
import { Download } from "lucide-react";
import { getAppContext, monthFromParams, VIEW_LABEL } from "@/lib/data/context";
import { filterAccountsByView, filterTxByView, loadAccounts, loadAllTransactions, loadBudgetRange, loadCategories, loadRecurringRules } from "@/lib/data/queries";
import { monthlySeries } from "@/lib/data/month";
import { averageOfCompleteMonths, median } from "@/lib/finance/budget";
import { addMonthsToMonth, formatMonthLabel, monthOf, monthStart } from "@/lib/finance/dates";
import { formatBRL, percent, sumCents } from "@/lib/finance/money";
import { monthlyEquivalent } from "@/lib/finance/recurrence";
import { categoryComparison } from "@/lib/finance/compare";
import { PageHeader } from "@/components/app/page-header";
import { MonthPicker } from "@/components/app/month-picker";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { MonthlyBars, CategoryBars } from "@/components/app/charts";
import { StatCard } from "@/components/app/stat-card";

export const metadata: Metadata = { title: "Relatórios" };

const HOUSING = /financiamento|condom|aluguel|iptu|moradia|energia|água|agua|g[aá]s|internet/i;

function Delta({ cur, prev }: { cur: number; prev: number }) {
  if (!prev) return <span className="text-muted-foreground">—</span>;
  const pct = Math.round(((cur - prev) / Math.abs(prev)) * 1000) / 10;
  return <span className={pct > 0 ? "text-negative" : "text-positive"}>{pct > 0 ? "+" : ""}{pct.toLocaleString("pt-BR")}%</span>;
}

export default async function Relatorios({ searchParams }: { searchParams: Promise<{ mes?: string }> }) {
  const sp = await searchParams;
  const ctx = await getAppContext();
  const month = monthFromParams(sp);
  const [all, accountsAll, categories, rules, budgets] = await Promise.all([
    loadAllTransactions(ctx.space.id),
    loadAccounts(ctx.space.id),
    loadCategories(ctx.space.id),
    loadRecurringRules(ctx.space.id),
    loadBudgetRange(ctx.space.id, addMonthsToMonth(month, -23), month),
  ]);
  const txs = filterTxByView(all, ctx.view, ctx);
  const accounts = filterAccountsByView(accountsAll, ctx.view, ctx);
  const s24 = monthlySeries(txs, all, accounts, categories, month, 24, ctx.today);
  const s12 = s24.slice(12);
  const cat = new Map(categories.map((c) => [c.id, c]));

  const avgIncome = averageOfCompleteMonths(s12.map((s) => ({ value: s.income, complete: s.complete })));
  const avgExpense = averageOfCompleteMonths(s12.map((s) => ({ value: s.expenses, complete: s.complete })));
  const complete = s12.filter((s) => s.complete && (s.income || s.expenses));
  const med = median(complete.map((s) => s.expenses));
  const incTotal = sumCents(complete.map((s) => s.income));
  const expTotal = sumCents(complete.map((s) => s.expenses));
  const savingsRate = percent(incTotal - expTotal, incTotal);
  const avgN = (n: number) => averageOfCompleteMonths(s12.slice(-n - 1).map((s) => ({ value: s.expenses, complete: s.complete })));

  // Por categoria (12 meses completos)
  const from12 = complete[0]?.month ?? month;
  const byCat = new Map<string, number>();
  let housing = 0;
  for (const t of txs) {
    if (t.type !== "expense" || t.status === "cancelled") continue;
    const m = monthOf(t.competence_date);
    if (m < from12 || !complete.some((c) => c.month === m)) continue;
    const name = t.category_id ? (cat.get(t.category_id)?.name ?? "Outras") : "Sem categoria";
    byCat.set(name, (byCat.get(name) ?? 0) + t.amount_cents);
    if (HOUSING.test(name)) housing += t.amount_cents;
  }
  const catRows = [...byCat.entries()].map(([name, v]) => ({ name, value: Math.round(v / Math.max(complete.length, 1)) })).sort((a, b) => b.value - a.value);
  const recurringMonthly = sumCents(rules.filter((r) => r.active && r.type === "expense").map((r) => monthlyEquivalent(r.amount_cents, r.frequency)));
  const subscriptionsMonthly = sumCents(rules.filter((r) => r.active && r.is_subscription && r.type === "expense").map((r) => monthlyEquivalent(r.amount_cents, r.frequency)));
  const fixedAvg = averageOfCompleteMonths(s12.map((s) => ({ value: s.fixed, complete: s.complete })));

  // Comparativos
  const cur = s24.find((s) => s.month === month)!;
  const prev = s24.find((s) => s.month === addMonthsToMonth(month, -1))!;
  const quarter = (endIdx: number) => s24.slice(endIdx - 2, endIdx + 1);
  const qCur = quarter(23);
  const qPrev = quarter(20);
  const year = month.slice(0, 4);
  const ytd = (y: string, upto: string) => s24.filter((s) => s.month.startsWith(y) && s.month.slice(5) <= upto.slice(5));
  const yCur = ytd(year, month);
  const yPrev = ytd(String(Number(year) - 1), month);
  const plannedMonth = sumCents(budgets.filter((b) => b.month === monthStart(month) && cat.get(b.category_id)?.kind === "expense").map((b) => b.planned_cents));

  const comparisons = [
    { label: `${formatMonthLabel(month, "short")} x ${formatMonthLabel(prev.month, "short")}`, inc: [cur.income, prev.income], exp: [cur.expenses, prev.expenses] },
    { label: "Realizado x planejado (mês)", inc: [cur.income, 0], exp: [cur.expenses, plannedMonth] },
    { label: "Trimestre atual x anterior", inc: [sumCents(qCur.map((s) => s.income)), sumCents(qPrev.map((s) => s.income))], exp: [sumCents(qCur.map((s) => s.expenses)), sumCents(qPrev.map((s) => s.expenses))] },
    { label: `${year} x ${Number(year) - 1} (acumulado até o mês)`, inc: [sumCents(yCur.map((s) => s.income)), sumCents(yPrev.map((s) => s.income))], exp: [sumCents(yCur.map((s) => s.expenses)), sumCents(yPrev.map((s) => s.expenses))] },
  ];

  const catCompare = categoryComparison(txs, month).slice(0, 15);
  const catLabel = (id: string | null) => (id ? (cat.get(id)?.name ?? "Outras") : "Sem categoria");

  // Por pessoa (respeita permissões: só o que é visível)
  const people = ctx.members.map((m) => ({
    name: m.display_name,
    value: sumCents(txs.filter((t) => t.type === "expense" && t.status !== "cancelled" && monthOf(t.competence_date) === month && t.responsible_member_id === m.id).map((t) => t.amount_cents)),
  }));

  const incompleteNote = complete.length < 12 ? `Médias calculadas com ${complete.length} mês(es) completo(s); o mês em andamento é excluído.` : "Médias dos últimos 12 meses completos.";

  return (
    <>
      <PageHeader
        title="Relatórios e indicadores"
        description={`Visão ${VIEW_LABEL[ctx.view].toLowerCase()}. ${incompleteNote}`}
        actions={
          <>
            <MonthPicker month={month} />
            <Button variant="outline" size="sm" asChild>
              <a href="/api/exportar?formato=xlsx">
                <Download /> Todas as transações (Excel)
              </a>
            </Button>
          </>
        }
      />
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Receita média mensal" value={avgIncome === null ? "—" : formatBRL(avgIncome)} explain="Média das receitas por competência nos meses completos dos últimos 12 meses." />
        <StatCard label="Despesa média mensal" value={avgExpense === null ? "—" : formatBRL(avgExpense)} hint={med !== null ? `Mediana ${formatBRL(med)}` : undefined} explain="Média e mediana das despesas de consumo (transferências e aportes excluídos)." />
        <StatCard label="Taxa de poupança" value={incTotal ? `${savingsRate.toLocaleString("pt-BR")}%` : "—"} tone={savingsRate < 0 ? "negative" : "positive"} explain="(Receitas − despesas) ÷ receitas, nos meses completos." />
        <StatCard label="Moradia na renda" value={incTotal ? `${percent(housing, incTotal).toLocaleString("pt-BR")}%` : "—"} explain="Categorias de moradia (financiamento, condomínio, aluguel, IPTU, energia, água, gás, internet) ÷ receitas, nos meses completos." />
        <StatCard label="Comprometimento com fixas" value={avgIncome ? `${percent(fixedAvg ?? 0, avgIncome).toLocaleString("pt-BR")}%` : "—"} explain="Média de despesas de categorias fixas ÷ receita média." />
        <StatCard label="Recorrentes (mensal equivalente)" cents={recurringMonthly} explain="Soma das despesas recorrentes ativas convertidas para valor mensal (anuais ÷ 12). Apenas análise: o caixa reflete o mês da cobrança." />
        <StatCard label="Assinaturas (mensal equivalente)" cents={subscriptionsMonthly} hint={avgIncome ? `${percent(subscriptionsMonthly, avgIncome).toLocaleString("pt-BR")}% da receita média` : undefined} explain="Assinaturas ativas convertidas para valor mensal. Detalhes em Assinaturas." />
        <StatCard label="Maior categoria (média)" value={catRows[0]?.name ?? "—"} hint={catRows[0] ? `${formatBRL(catRows[0].value)}/mês` : undefined} />
        <StatCard label="Gastos médios 3 / 6 / 12 meses" value={[avgN(3), avgN(6), avgN(12)].map((v) => (v === null ? "—" : formatBRL(v).replace("R$ ", ""))).join(" · ")} explain="Médias das despesas dos últimos 3, 6 e 12 meses completos." />
      </section>

      <section className="mt-6 grid gap-4 lg:grid-cols-2">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Receitas, despesas e aportes — 12 meses</CardTitle>
            <CardDescription>Aportes em reservas/metas aparecem separados: não são consumo.</CardDescription>
          </CardHeader>
          <CardContent>
            <MonthlyBars
              data={s12}
              series={[
                { key: "income", name: "Receitas", color: "var(--series-1)" },
                { key: "expenses", name: "Despesas", color: "var(--series-2)" },
                { key: "contributions", name: "Aportes", color: "var(--series-3)" },
              ]}
            />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Comparativos</CardTitle>
            <CardDescription>Variação das despesas: vermelho = gastou mais</CardDescription>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-muted-foreground">
                  <th className="py-2 font-medium">Período</th>
                  <th className="py-2 text-right font-medium">Despesas</th>
                  <th className="py-2 text-right font-medium">Base</th>
                  <th className="py-2 text-right font-medium">Var.</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {comparisons.map((c) => (
                  <tr key={c.label}>
                    <td className="py-2 pr-2">{c.label}</td>
                    <td className="tabular py-2 text-right">{formatBRL(c.exp[0]!)}</td>
                    <td className="tabular py-2 text-right text-muted-foreground">{formatBRL(c.exp[1]!)}</td>
                    <td className="tabular py-2 text-right">
                      <Delta cur={c.exp[0]!} prev={c.exp[1]!} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Comparativo histórico por categoria — {formatMonthLabel(month)}</CardTitle>
            <CardDescription>
              Despesas por competência. Variação contra a média dos 3 meses anteriores (vermelho = gastou mais).{month === monthOf(ctx.today) ? " O mês atual ainda está em andamento." : ""}
            </CardDescription>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            {catCompare.length ? (
              <table className="w-full min-w-[620px] text-sm">
                <thead>
                  <tr className="text-left text-xs text-muted-foreground">
                    <th className="py-2 font-medium">Categoria</th>
                    <th className="py-2 text-right font-medium">{formatMonthLabel(month, "short")}</th>
                    <th className="py-2 text-right font-medium">{formatMonthLabel(addMonthsToMonth(month, -1), "short")}</th>
                    <th className="py-2 text-right font-medium">Média 3 meses</th>
                    <th className="py-2 text-right font-medium">{formatMonthLabel(addMonthsToMonth(month, -12), "short")}</th>
                    <th className="py-2 text-right font-medium">Var. x média</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {catCompare.map((r) => (
                    <tr key={r.categoryId ?? "none"}>
                      <td className="py-2 pr-2">{catLabel(r.categoryId)}</td>
                      <td className="tabular py-2 text-right font-medium">{formatBRL(r.current)}</td>
                      <td className="tabular py-2 text-right text-muted-foreground">{formatBRL(r.previous)}</td>
                      <td className="tabular py-2 text-right text-muted-foreground">{r.avg3 === null ? "—" : formatBRL(r.avg3)}</td>
                      <td className="tabular py-2 text-right text-muted-foreground">{r.sameMonthLastYear ? formatBRL(r.sameMonthLastYear) : "—"}</td>
                      <td className="tabular py-2 text-right">
                        <Delta cur={r.current} prev={r.avg3 ?? r.previous} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="py-8 text-center text-sm text-muted-foreground">Sem despesas no período.</p>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Média mensal por categoria</CardTitle>
            <CardDescription>Meses completos</CardDescription>
          </CardHeader>
          <CardContent>{catRows.length ? <CategoryBars data={catRows.slice(0, 12)} /> : <p className="py-8 text-center text-sm text-muted-foreground">Ainda não há meses completos com despesas.</p>}</CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Despesas por pessoa — {formatMonthLabel(month)}</CardTitle>
            <CardDescription>Somente lançamentos que você tem permissão de ver</CardDescription>
          </CardHeader>
          <CardContent>
            <CategoryBars data={people} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Evolução patrimonial (contas)</CardTitle>
            <CardDescription>Saldo das contas de ativo no fim de cada mês</CardDescription>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="w-full text-sm">
              <tbody className="divide-y">
                {s12.slice(-6).map((s) => (
                  <tr key={s.month}>
                    <td className="py-1.5">{formatMonthLabel(s.month, "short")}</td>
                    <td className="tabular py-1.5 text-right">{formatBRL(s.balance)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      </section>
    </>
  );
}
