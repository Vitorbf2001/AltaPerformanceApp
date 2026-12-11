import type { Metadata } from "next";
import Link from "next/link";
import { AlertTriangle, ArrowDownCircle, ArrowUpCircle, CalendarClock, CircleDollarSign, Gauge, Landmark, PiggyBank, Sparkles, TrendingUp, Wallet, Clock } from "lucide-react";
import { getAppContext, monthFromParams, VIEW_LABEL } from "@/lib/data/context";
import { buildMonth, monthlySeries } from "@/lib/data/month";
import { filterTxByView, loadGoals } from "@/lib/data/queries";
import { inView } from "@/lib/data/scope";
import { goalMovements, goalProgress } from "@/lib/finance/goals";
import { toTxLite } from "@/lib/data/draft";
import { addDaysISO, formatDateShort, formatMonthLabel, monthEnd, monthOf } from "@/lib/finance/dates";
import { formatBRL, sumCents } from "@/lib/finance/money";
import { effectiveStatus, dueDateOf } from "@/lib/finance/status";
import { PageHeader, EmptyState } from "@/components/app/page-header";
import { MonthPicker } from "@/components/app/month-picker";
import { StatCard } from "@/components/app/stat-card";
import { FilterBar } from "@/components/app/filter-bar";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Money } from "@/components/app/money";
import { MonthlyBars, BalanceLine, CategoryBars } from "@/components/app/charts";
import { PayButton } from "@/components/app/tx-actions";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "Início" };

type SP = Promise<{ mes?: string; pessoa?: string; conta?: string; categoria?: string }>;

export default async function Inicio({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const ctx = await getAppContext();
  const month = monthFromParams(sp);
  const d = await buildMonth(ctx, month, { memberId: sp.pessoa, accountId: sp.conta, categoryId: sp.categoria });
  const series = monthlySeries(d.txs, d.txAll, d.accounts, d.categories, month, 12, ctx.today);
  const hasData = d.txAll.length > 0 || d.accountsAll.length > 0 || d.lines.length > 0;
  const isCurrent = month === monthOf(ctx.today);
  const isPast = month < monthOf(ctx.today);

  // Próximas obrigações (vencidas + próximos 10 dias)
  const horizon = addDaysISO(ctx.today, 10);
  const upcoming = d.txs
    .filter((t) => (t.status === "pending" || t.status === "planned") && dueDateOf(t) <= horizon)
    .sort((a, b) => dueDateOf(a).localeCompare(dueDateOf(b)))
    .slice(0, 8);

  // Gastos por pessoa (respeita RLS e visão)
  const byPerson = ctx.members
    .map((m) => ({
      name: m.display_name,
      value: sumCents(d.txs.filter((t) => t.type === "expense" && t.status !== "cancelled" && monthOf(t.competence_date) === month && t.responsible_member_id === m.id).map((t) => t.amount_cents)),
    }))
    .filter((x) => x.value !== 0);

  // Evolução da reserva de emergência: aportes acumulados (transferências com categoria de reserva)
  const reserveIds = new Set(d.categories.filter((c) => c.kind === "reserve").map((c) => c.id));
  const allVisible = filterTxByView(d.txAll, ctx.view, ctx);
  const isReserveTx = (t: (typeof allVisible)[number]) => t.type === "transfer" && t.status === "paid" && !!t.category_id && reserveIds.has(t.category_id);
  const firstMonth = series[0]!.month;
  const opening = sumCents(allVisible.filter((t) => isReserveTx(t) && monthOf(t.competence_date) < firstMonth).map((t) => t.amount_cents));
  const monthlyReserve = series.map((s) => sumCents(allVisible.filter((t) => isReserveTx(t) && monthOf(t.competence_date) === s.month).map((t) => t.amount_cents)));
  const categorySeries = series.map((s, i) => ({ month: s.month, balance: opening + sumCents(monthlyReserve.slice(0, i + 1)) }));

  // Metas: total guardado (saldo inicial + aportes − retiradas). Se houver reserva de emergência
  // cadastrada como meta, o gráfico usa o saldo dela; senão, os aportes com categoria de reserva.
  const goals = inView(await loadGoals(ctx.space.id), ctx).filter((g) => !g.archived);
  const goalsSaved = sumCents(goals.map((g) => goalProgress(g, d.txAll, ctx.today).current));
  const emergencyGoal = goals.find((g) => g.kind === "emergency");
  const emergencyMoves = emergencyGoal ? goalMovements(emergencyGoal, d.txAll).filter((m) => m.status === "paid") : [];
  const reserveSeries = emergencyGoal
    ? series.map((s) => ({
        month: s.month,
        balance: emergencyGoal.initial_cents + sumCents(emergencyMoves.filter((m) => monthOf(m.date) <= s.month).map((m) => (m.direction === "in" ? m.amount : -m.amount))),
      }))
    : categorySeries;

  const f = d.forecast;
  const expectedTotalExpenses = d.summary.expensesPaid + d.summary.expensesPending + (isPast ? 0 : d.remainingVariable);

  return (
    <>
      <PageHeader
        title={`Olá, ${ctx.me.display_name.split(" ")[0]}`}
        description={`Visão ${VIEW_LABEL[ctx.view].toLowerCase()} · ${formatMonthLabel(month)}${isCurrent ? ` · mês em andamento (${Math.round(d.progress * 100)}% decorrido)` : isPast ? " · mês encerrado" : " · mês futuro"}`}
        actions={<MonthPicker month={month} />}
      />
      <div className="mb-4">
        <FilterBar />
      </div>

      {!hasData ? (
        <EmptyState
          icon={Sparkles}
          title="Comece cadastrando suas contas e o planejamento"
          description="Crie as contas bancárias, defina a renda de cada pessoa e o orçamento do mês. Depois, registre as transações."
          action={
            <div className="flex gap-2">
              <Button asChild variant="outline">
                <Link href="/contas">Cadastrar contas</Link>
              </Button>
              <Button asChild>
                <Link href="/planejamento">Planejar o mês</Link>
              </Button>
            </div>
          }
        />
      ) : null}

      {d.summary.expensesOverdue > 0 ? (
        <div className="mb-4 flex items-center gap-2 rounded-lg border border-negative/30 bg-negative/8 px-3 py-2 text-sm">
          <AlertTriangle className="size-4 text-negative" />
          <span>
            Há <strong>{formatBRL(d.summary.expensesOverdue)}</strong> em contas vencidas neste mês.
          </span>
          <Link href={`/transacoes?status=overdue${month !== monthOf(ctx.today) ? `&mes=${month}` : ""}`} className="ml-auto text-xs font-medium text-negative underline">
            Ver
          </Link>
        </div>
      ) : null}

      {d.filtered ? <p className="mb-3 text-xs text-muted-foreground">Filtros ativos: os cartões de saldo consideram apenas as contas filtradas.</p> : null}

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label="Saldo projetado no fechamento"
          cents={f.projectedBeforeContributions}
          icon={TrendingUp}
          emphasis
          tone={f.projectedBeforeContributions < 0 ? "negative" : "none"}
          hint={`Após aportes planejados: ${formatBRL(f.projectedAfterAll)}`}
          explain={
            <>
              <p className="font-medium">Saldo atual {formatBRL(f.currentBalance)}</p>
              <p>+ entradas previstas {formatBRL(f.expectedInflows)}</p>
              <p>− saídas pendentes/previstas {formatBRL(f.expectedOutflows)}</p>
              <p>− faturas de cartão a vencer {formatBRL(f.cardInvoicesDue)}</p>
              <p>− orçamento variável ainda não gasto {formatBRL(f.estimatedVariableSpending)}</p>
              <p className="mt-1 text-muted-foreground">Transferências entre suas contas não alteram o total. Aportes planejados ainda não feitos ({formatBRL(f.pendingContributions)}) são descontados só na linha de baixo.</p>
            </>
          }
        />
        <StatCard
          label="Saldo atual das contas"
          cents={d.consolidated}
          icon={Landmark}
          tone={d.consolidated < 0 ? "negative" : "none"}
          hint={`${d.accounts.filter((a) => a.kind !== "credit_card").length} conta(s) · cartão não entra`}
          explain="Soma dos saldos das contas bancárias e dinheiro da visão atual: saldo inicial + tudo que foi efetivamente pago/recebido até hoje. Limite de cartão nunca é dinheiro disponível."
        />
        <StatCard
          label="Disponível para gastar"
          cents={d.remainingBudget}
          icon={Wallet}
          tone={d.remainingBudget <= 0 ? "negative" : "positive"}
          hint="Saldo restante do orçamento de consumo"
          explain="Para cada categoria de consumo: planejado − pago − pendente (sem ficar negativo). Reservas e metas não entram aqui."
        />
        <StatCard label="Orçamento utilizado" value={`${d.usedPct.toLocaleString("pt-BR")}%`} icon={Gauge} tone={d.usedPct > 100 ? "negative" : d.usedPct >= 85 ? "warning" : "none"} explain={`Consumo pago + pendente (${formatBRL(d.usedConsumption)}) ÷ consumo planejado (${formatBRL(d.plannedConsumption)}).`}>
          <Progress value={d.usedPct} tone={d.usedPct > 100 ? "negative" : d.usedPct >= 85 ? "warning" : "primary"} />
        </StatCard>
        <StatCard label="Receita planejada" cents={d.plannedIncome} icon={CircleDollarSign} explain="Soma das rendas líquidas cadastradas no Planejamento, vigentes neste mês. É uma meta, não dinheiro recebido." />
        <StatCard label="Receita recebida" cents={d.summary.incomeReceived} icon={ArrowDownCircle} tone="positive" hint={d.summary.incomeExpected ? `+ ${formatBRL(d.summary.incomeExpected)} a receber` : undefined} explain="Receitas com status recebido e competência neste mês. Transferências entre contas não são receita." />
        <StatCard label="Despesas pagas" cents={d.summary.expensesPaid} icon={ArrowUpCircle} explain="Despesas de consumo pagas com competência neste mês (inclui compras no cartão; o pagamento da fatura não é contado de novo)." />
        <StatCard label="Despesas pendentes" cents={d.summary.expensesPending} icon={Clock} tone={d.summary.expensesOverdue ? "negative" : "none"} hint={d.summary.expensesOverdue ? `${formatBRL(d.summary.expensesOverdue)} vencidas` : "Previstas + pendentes"} explain="Despesas previstas ou pendentes com competência neste mês, ainda não pagas." />
        <StatCard label="Despesas previstas até o fim do mês" cents={expectedTotalExpenses} icon={CalendarClock} explain={`Pagas (${formatBRL(d.summary.expensesPaid)}) + pendentes (${formatBRL(d.summary.expensesPending)}) + orçamento variável ainda não gasto (${formatBRL(isPast ? 0 : d.remainingVariable)}).`} />
        <StatCard
          label="Total reservado para metas"
          cents={goals.length ? goalsSaved : d.reservedTotal}
          icon={PiggyBank}
          hint={`Aportado no mês: ${formatBRL(d.reservedTotal)}${d.pendingContributions ? ` · faltam ${formatBRL(d.pendingContributions)} do planejado` : ""}`}
          explain={
            goals.length
              ? "Soma do saldo das metas e da reserva (saldo inicial + aportes − retiradas). Aportes não são consumo: o dinheiro continua sendo patrimônio, só não está disponível para gastos do mês."
              : "Transferências com categoria de reserva ou meta realizadas neste mês. Cadastre metas em Metas e reservas para acompanhar o total acumulado."
          }
        />
        <StatCard
          label="Economia projetada"
          cents={d.projectedSavings}
          icon={Sparkles}
          tone={d.projectedSavings < 0 ? "negative" : "positive"}
          explain={`Renda (maior entre planejada e lançada: ${formatBRL(d.incomeBase)}) − despesas previstas até o fim do mês (${formatBRL(d.summary.expensesPaid + d.summary.expensesPending + d.remainingVariable)}).`}
        />
      </section>

      <section className="mt-6 grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Receitas x despesas — últimos 12 meses</CardTitle>
            <CardDescription>Por competência, incluindo previstos. Transferências e aportes não entram.</CardDescription>
          </CardHeader>
          <CardContent>
            <MonthlyBars
              data={series}
              series={[
                { key: "income", name: "Receitas", color: "var(--series-1)" },
                { key: "expenses", name: "Despesas", color: "var(--series-2)" },
              ]}
            />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Próximas contas</CardTitle>
            <CardDescription>Vencidas e nos próximos 10 dias</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-1">
            {upcoming.length === 0 ? <p className="py-6 text-center text-sm text-muted-foreground">Nenhuma conta próxima. 🎉</p> : null}
            {upcoming.map((t) => {
              const st = effectiveStatus(t, ctx.today);
              return (
                <div key={t.id} className="flex items-center gap-3 rounded-lg px-1 py-2 hover:bg-muted/50">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{t.description}</p>
                    <p className="text-[11px] text-muted-foreground">
                      {formatDateShort(dueDateOf(t))} {st === "overdue" ? <Badge variant="negative">Vencido</Badge> : null}
                    </p>
                  </div>
                  <Money cents={t.type === "income" ? t.amount_cents : -t.amount_cents} tone={t.type === "income" ? "positive" : "none"} className="text-sm" />
                  <PayButton id={toTxLite(t).id} label={t.type === "income" ? "Receber" : "Pagar"} />
                </div>
              );
            })}
          </CardContent>
        </Card>
      </section>

      <section className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Planejado x realizado por categoria</CardTitle>
            <CardDescription>Barra em vermelho: acima do planejado. Realizado inclui pendentes do mês.</CardDescription>
          </CardHeader>
          <CardContent>
            {d.lines.filter((l) => l.category.kind === "expense").length ? (
              <CategoryBars data={d.lines.filter((l) => l.category.kind === "expense").map((l) => ({ name: l.category.name, value: l.realized + l.committed, planned: l.planned }))} />
            ) : (
              <p className="py-10 text-center text-sm text-muted-foreground">Sem orçamento ou gastos neste mês.</p>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Gastos por categoria</CardTitle>
            <CardDescription>Consumo do mês, maiores primeiro</CardDescription>
          </CardHeader>
          <CardContent>
            {(() => {
              const data = d.lines
                .filter((l) => l.category.kind === "expense" && l.realized + l.committed > 0)
                .map((l) => ({ name: l.category.name, value: l.realized + l.committed }))
                .sort((a, b) => b.value - a.value);
              return data.length ? <CategoryBars data={data} /> : <p className="py-10 text-center text-sm text-muted-foreground">Nenhum gasto registrado neste mês.</p>;
            })()}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Evolução do saldo</CardTitle>
            <CardDescription>Saldo das contas da visão no fim de cada mês (pagos)</CardDescription>
          </CardHeader>
          <CardContent>
            <BalanceLine data={series} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Despesas fixas x variáveis</CardTitle>
            <CardDescription>Pela natureza da categoria</CardDescription>
          </CardHeader>
          <CardContent>
            <MonthlyBars
              stacked
              data={series}
              series={[
                { key: "fixed", name: "Fixas", color: "var(--series-1)" },
                { key: "variable", name: "Variáveis", color: "var(--series-2)" },
              ]}
            />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Reserva de emergência</CardTitle>
            <CardDescription>{emergencyGoal ? "Saldo da reserva no fim de cada mês" : "Aportes acumulados (transferências com categoria de reserva)"}</CardDescription>
          </CardHeader>
          <CardContent>
            <BalanceLine data={reserveSeries} height={200} name="Reserva" />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Gastos de cada pessoa</CardTitle>
            <CardDescription>Despesas do mês por responsável (somente o que você tem permissão de ver)</CardDescription>
          </CardHeader>
          <CardContent>
            {byPerson.length ? <CategoryBars data={byPerson} /> : <p className="py-10 text-center text-sm text-muted-foreground">Sem despesas no mês.</p>}
          </CardContent>
        </Card>
      </section>
      <p className="mt-6 text-center text-[11px] text-muted-foreground">Mês de referência: {formatMonthLabel(month)} · fechamento em {monthEnd(month).split("-").reverse().join("/")} · horário de Salvador (America/Bahia)</p>
    </>
  );
}
