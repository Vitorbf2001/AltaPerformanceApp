"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { AlertTriangle, Calculator, CreditCard, Plus, Receipt } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Field, Input, NativeSelect } from "@/components/ui/input";
import { Segmented } from "@/components/ui/segmented";
import { EmptyState } from "@/components/app/page-header";
import { StatCard } from "@/components/app/stat-card";
import { CategoryBars } from "@/components/app/charts";
import { TxActions, useRun } from "@/components/app/tx-actions";
import { useAppData } from "@/components/app/app-data";
import { payInvoice } from "@/lib/actions/cards";
import { toTxLite } from "@/lib/data/draft";
import type { AccountRow, TransactionRow } from "@/lib/data/rows";
import {
  availableLimit,
  cardStatement,
  currentInvoiceMonth,
  invoiceFor,
  INVOICE_STATE_LABEL,
  limitUsage,
  simulatePurchase,
  type InvoiceState,
  type InvoiceStatus,
} from "@/lib/finance/creditCard";
import { formatDateBR, formatMonthLabel } from "@/lib/finance/dates";
import { formatAmount, formatBRL, parseMoney, sumCents } from "@/lib/finance/money";

type CardAcc = AccountRow & { ownerName: string };

const STATE_VARIANT: Record<InvoiceState, "default" | "positive" | "negative" | "warning" | "outline" | "primary"> = {
  open: "primary",
  closed: "warning",
  partial: "warning",
  paid: "positive",
  overdue: "negative",
};

export function CardsView({ cards, txs, payAccounts }: { cards: CardAcc[]; txs: TransactionRow[]; payAccounts: Array<{ id: string; name: string }> }) {
  const [selected, setSelected] = useState(cards[0]?.id ?? "");
  const card = cards.find((c) => c.id === selected) ?? cards[0];
  if (!card) {
    return (
      <EmptyState
        icon={CreditCard}
        title="Nenhum cartão cadastrado"
        description="Cadastre o cartão em Contas, com o tipo “Cartão de crédito”, limite e dias de fechamento e vencimento."
        action={
          <Button asChild>
            <Link href="/contas">
              <Plus /> Cadastrar cartão
            </Link>
          </Button>
        }
      />
    );
  }
  return (
    <div className="flex flex-col gap-5">
      {cards.length > 1 ? (
        <Segmented value={card.id} onChange={setSelected} options={cards.map((c) => ({ value: c.id, label: c.name }))} className="self-start" />
      ) : null}
      <CardDetail key={card.id} card={card} txs={txs.filter((t) => t.account_id === card.id || t.to_account_id === card.id)} payAccounts={payAccounts} />
    </div>
  );
}

function CardDetail({ card, txs, payAccounts }: { card: CardAcc; txs: TransactionRow[]; payAccounts: Array<{ id: string; name: string }> }) {
  const { today, categories, members } = useAppData();
  const statement = useMemo(() => cardStatement(card, txs, today), [card, txs, today]);
  const usage = limitUsage(card, txs);
  const available = availableLimit(card, txs);
  const currentMonth = currentInvoiceMonth(card, today);
  const current = statement.invoices.find((i) => i.month === currentMonth);
  const future = statement.invoices.filter((i) => currentMonth && i.month > currentMonth);
  const toPay = statement.invoices.filter((i) => i.remaining > 0 && i.state !== "open");
  const [invoiceMonth, setInvoiceMonth] = useState<string | null>(toPay[0]?.month ?? currentMonth);
  const [paying, setPaying] = useState<InvoiceStatus | null>(null);
  const catName = new Map(categories.map((c) => [c.id, c.name]));
  const memName = new Map(members.map((m) => [m.id, m.display_name]));

  const purchases = txs
    .filter((t) => t.account_id === card.id && t.type === "expense" && t.status !== "cancelled")
    .map((t) => ({ t, invoice: invoiceFor(t.transaction_date, card.closing_day!, card.due_day!).month }));
  const ofInvoice = purchases.filter((p) => p.invoice === invoiceMonth).sort((a, b) => b.t.transaction_date.localeCompare(a.t.transaction_date));
  const group = <K,>(key: (t: TransactionRow) => K, name: (k: K) => string) => {
    const m = new Map<K, number>();
    for (const p of ofInvoice) m.set(key(p.t), (m.get(key(p.t)) ?? 0) + p.t.amount_cents);
    return [...m.entries()].map(([k, value]) => ({ name: name(k), value })).sort((a, b) => b.value - a.value);
  };
  const byCategory = group((t) => t.category_id, (k) => (k ? (catName.get(k) ?? "Outras") : "Sem categoria"));
  const byPerson = group((t) => t.responsible_member_id, (k) => memName.get(k) ?? "—");

  // Compras parceladas com parcelas ainda por vir
  const installmentGroups = new Map<string, { description: string; total: number; remaining: number; remainingAmount: number; next: string | null }>();
  for (const p of purchases) {
    if (!p.t.installment_group_id || !p.t.installment_total) continue;
    const g = installmentGroups.get(p.t.installment_group_id) ?? { description: p.t.description.replace(/ \(\d+\/\d+\)$/, ""), total: p.t.installment_total, remaining: 0, remainingAmount: 0, next: null };
    if (currentMonth && p.invoice >= currentMonth) {
      g.remaining++;
      g.remainingAmount += p.t.amount_cents;
      if (!g.next || p.invoice < g.next) g.next = p.invoice;
    }
    installmentGroups.set(p.t.installment_group_id, g);
  }
  const activeInstallments = [...installmentGroups.values()].filter((g) => g.remaining > 0);

  const tone = usage.level === "over" ? "negative" : usage.level === "warning" ? "warning" : "primary";
  const shownInvoices = statement.invoices.filter((i) => i.remaining > 0 || (currentMonth && i.month >= currentMonth) || i.month === invoiceMonth).slice(-12);

  return (
    <>
      <Card className="p-5">
        <div className="flex flex-wrap items-start gap-3">
          <span className="grid size-10 place-items-center rounded-lg" style={{ background: `${card.color}1f`, color: card.color }}>
            <CreditCard className="size-5" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-base font-semibold">{card.name}</p>
            <p className="text-xs text-muted-foreground">
              {card.institution ? `${card.institution} · ` : ""}
              {card.ownerName} · fecha dia {card.closing_day}, vence dia {card.due_day}
            </p>
          </div>
          {usage.level !== "ok" ? (
            <Badge variant={usage.level === "over" ? "negative" : "warning"}>
              <AlertTriangle className="size-3" /> {usage.level === "over" ? "Limite estourado" : "Uso alto do limite"}
            </Badge>
          ) : null}
        </div>
        {card.credit_limit_cents ? (
          <div className="mt-4">
            <div className="mb-1.5 flex justify-between text-xs">
              <span className="text-muted-foreground">
                Usado {formatBRL(usage.used)} ({usage.pct.toLocaleString("pt-BR")}%)
              </span>
              <span>
                Disponível <strong className="tabular">{formatBRL(available)}</strong> de {formatBRL(card.credit_limit_cents)}
              </span>
            </div>
            <Progress value={usage.pct} tone={tone} className="h-2" />
            <p className="mt-1.5 text-[11px] text-muted-foreground">O limite não é renda: ele só indica quanto ainda pode ser comprometido. Compras parceladas ocupam o limite pelo valor total.</p>
          </div>
        ) : (
          <p className="mt-3 text-xs text-muted-foreground">Sem limite cadastrado. Edite o cartão em Contas para acompanhar o uso do limite.</p>
        )}
      </Card>

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label={current ? `Fatura atual (${formatMonthLabel(current.month, "short")})` : "Fatura atual"}
          cents={current?.purchases ?? 0}
          hint={current ? `${INVOICE_STATE_LABEL[current.state]} · fecha ${formatDateBR(current.closingDate)}` : "Sem compras"}
          explain="Compras feitas a partir do dia do fechamento anterior até a véspera do próximo fechamento."
        />
        <StatCard label="A pagar agora" cents={sumCents(toPay.map((i) => i.remaining))} tone={toPay.some((i) => i.state === "overdue") ? "negative" : "none"} hint={toPay.length ? `${toPay.length} fatura(s) fechada(s)` : "Nada fechado em aberto"} explain="Faturas já fechadas (ou vencidas) com saldo a pagar. Pagamentos quitam primeiro as faturas mais antigas." />
        <StatCard label="Faturas futuras" cents={sumCents(future.map((i) => i.purchases))} hint={`${future.length} fatura(s) com parcelas`} explain="Parcelas de compras já feitas que cairão nas próximas faturas." />
        <StatCard label="Parcelamentos ativos" value={String(activeInstallments.length)} hint={activeInstallments.length ? `${formatBRL(sumCents(activeInstallments.map((g) => g.remainingAmount)))} a vencer` : undefined} />
      </section>

      <div className="grid gap-4 lg:grid-cols-[1.1fr_1fr]">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Receipt className="size-4" /> Faturas
            </CardTitle>
            <CardDescription>Clique em uma fatura para ver as compras.</CardDescription>
          </CardHeader>
          <CardContent className="overflow-x-auto px-0 sm:px-5">
            {shownInvoices.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">Nenhuma compra registrada neste cartão.</p>
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-muted-foreground">
                    <th className="px-3 py-2 font-medium sm:px-0">Fatura</th>
                    <th className="py-2 font-medium">Situação</th>
                    <th className="py-2 text-right font-medium">Total</th>
                    <th className="py-2 text-right font-medium">A pagar</th>
                    <th />
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {shownInvoices.map((i) => (
                    <tr key={i.month} className={i.month === invoiceMonth ? "bg-accent/50" : "cursor-pointer hover:bg-muted/50"} onClick={() => setInvoiceMonth(i.month)}>
                      <td className="px-3 py-2 sm:px-0">
                        <p className="font-medium">{formatMonthLabel(i.month, "short")}</p>
                        <p className="text-[11px] text-muted-foreground">vence {formatDateBR(i.dueDate)}</p>
                      </td>
                      <td className="py-2">
                        <Badge variant={STATE_VARIANT[i.state]}>{INVOICE_STATE_LABEL[i.state]}</Badge>
                      </td>
                      <td className="tabular py-2 text-right">{formatBRL(i.purchases)}</td>
                      <td className="tabular py-2 text-right">{i.remaining ? formatBRL(i.remaining) : "—"}</td>
                      <td className="py-2 pl-2 pr-3 text-right sm:pr-0">
                        {i.remaining > 0 ? (
                          <Button
                            size="sm"
                            variant={i.state === "open" ? "ghost" : "outline"}
                            onClick={(e) => {
                              e.stopPropagation();
                              setPaying(i);
                            }}
                          >
                            {i.state === "open" ? "Antecipar" : "Pagar"}
                          </Button>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {statement.previousDebt > 0 ? <p className="mt-2 px-3 text-xs text-muted-foreground sm:px-0">Saldo anterior ao cadastro ainda não pago: {formatBRL(statement.previousDebt)}.</p> : null}
            {statement.credit > 0 ? <p className="mt-2 px-3 text-xs text-muted-foreground sm:px-0">Crédito a favor (pagamentos acima do devido): {formatBRL(statement.credit)}.</p> : null}
          </CardContent>
        </Card>

        <Simulator card={card} txs={txs} />
      </div>

      {invoiceMonth ? (
        <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
          <Card>
            <CardHeader>
              <CardTitle>Compras da fatura de {formatMonthLabel(invoiceMonth)}</CardTitle>
              <CardDescription>{ofInvoice.length} compra(s) · {formatBRL(sumCents(ofInvoice.map((p) => p.t.amount_cents)))}</CardDescription>
            </CardHeader>
            <CardContent className="px-0 sm:px-5">
              {ofInvoice.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted-foreground">Nenhuma compra nesta fatura.</p>
              ) : (
                <ul className="divide-y">
                  {ofInvoice.map(({ t }) => (
                    <li key={t.id} className="flex items-center gap-3 px-3 py-2 sm:px-0">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm">{t.description}</p>
                        <p className="text-[11px] text-muted-foreground">
                          {formatDateBR(t.transaction_date)} · {t.category_id ? (catName.get(t.category_id) ?? "—") : "Sem categoria"} · {memName.get(t.responsible_member_id) ?? "—"}
                        </p>
                      </div>
                      <span className="tabular text-sm font-medium">{formatBRL(t.amount_cents)}</span>
                      <TxActions tx={toTxLite(t)} />
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
          <div className="flex flex-col gap-4">
            <Card>
              <CardHeader>
                <CardTitle>Por categoria</CardTitle>
              </CardHeader>
              <CardContent>{byCategory.length ? <CategoryBars data={byCategory} /> : <p className="text-sm text-muted-foreground">—</p>}</CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>Por responsável</CardTitle>
              </CardHeader>
              <CardContent>{byPerson.length ? <CategoryBars data={byPerson} /> : <p className="text-sm text-muted-foreground">—</p>}</CardContent>
            </Card>
          </div>
        </div>
      ) : null}

      {activeInstallments.length ? (
        <Card>
          <CardHeader>
            <CardTitle>Compras parceladas em andamento</CardTitle>
            <CardDescription>Parcelas que ainda vão entrar nas faturas (a partir da fatura atual).</CardDescription>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-muted-foreground">
                  <th className="py-2 font-medium">Compra</th>
                  <th className="py-2 text-right font-medium">Parcelas restantes</th>
                  <th className="py-2 text-right font-medium">Valor restante</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {activeInstallments.map((g, idx) => (
                  <tr key={idx}>
                    <td className="py-2">{g.description}</td>
                    <td className="tabular py-2 text-right">
                      {g.remaining} de {g.total}
                    </td>
                    <td className="tabular py-2 text-right">{formatBRL(g.remainingAmount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      ) : null}

      <Dialog open={paying !== null} onOpenChange={(o) => !o && setPaying(null)}>
        {paying ? (
          <DialogContent title={`Pagar fatura de ${formatMonthLabel(paying.month)}`} description={`${card.name} · vence ${formatDateBR(paying.dueDate)} · em aberto ${formatBRL(paying.remaining)}`}>
            <PayForm card={card} invoice={paying} payAccounts={payAccounts} onDone={() => setPaying(null)} />
          </DialogContent>
        ) : null}
      </Dialog>
    </>
  );
}

function PayForm({ card, invoice, payAccounts, onDone }: { card: CardAcc; invoice: InvoiceStatus; payAccounts: Array<{ id: string; name: string }>; onDone: () => void }) {
  const { today } = useAppData();
  const { pending, run } = useRun();
  const [from, setFrom] = useState(payAccounts[0]?.id ?? "");
  const [amount, setAmount] = useState(formatAmount(invoice.remaining));
  const [date, setDate] = useState(today);
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => payInvoice({ card_id: card.id, from_account_id: from, amount, date, invoice_label: formatMonthLabel(invoice.month, "short") }));
        onDone();
      }}
    >
      <Field label="Pagar com a conta">
        <NativeSelect value={from} onChange={(e) => setFrom(e.target.value)} required>
          {payAccounts.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </NativeSelect>
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Valor" hint="Pode ser parcial.">
          <Input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} required />
        </Field>
        <Field label="Data do pagamento">
          <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
        </Field>
      </div>
      <p className="text-xs text-muted-foreground">Registrado como transferência da conta para o cartão: o saldo da conta diminui e a fatura é quitada, sem contar as compras de novo como despesa.</p>
      <Button type="submit" disabled={pending || !from || parseMoney(amount) === null}>
        Registrar pagamento
      </Button>
    </form>
  );
}

function Simulator({ card, txs }: { card: CardAcc; txs: TransactionRow[] }) {
  const { today, openTransaction, canWrite } = useAppData();
  const [amount, setAmount] = useState("");
  const [n, setN] = useState("1");
  const [date, setDate] = useState(today);
  const cents = parseMoney(amount);
  const sim = cents && cents > 0 ? simulatePurchase(card, txs, { amount: cents, installments: Number(n) || 1, date }, today) : null;
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Calculator className="size-4" /> Simular nova compra
        </CardTitle>
        <CardDescription>Nada é gravado: veja o impacto nas faturas antes de comprar.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <div className="grid grid-cols-3 gap-2">
          <Field label="Valor total">
            <Input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="1.200,00" />
          </Field>
          <Field label="Parcelas">
            <Input type="number" min={1} max={24} value={n} onChange={(e) => setN(e.target.value)} />
          </Field>
          <Field label="Data">
            <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
        </div>
        {sim ? (
          <>
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left text-muted-foreground">
                  <th className="py-1 font-medium">Fatura</th>
                  <th className="py-1 text-right font-medium">Hoje</th>
                  <th className="py-1 text-right font-medium">Com a compra</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {sim.invoices.map((i) => (
                  <tr key={i.month}>
                    <td className="py-1">{formatMonthLabel(i.month, "short")}</td>
                    <td className="tabular py-1 text-right text-muted-foreground">{formatBRL(i.before)}</td>
                    <td className="tabular py-1 text-right font-medium">{formatBRL(i.after)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className={sim.exceedsLimit ? "text-xs font-medium text-negative" : "text-xs text-muted-foreground"}>
              {card.credit_limit_cents ? <>Limite disponível depois da compra: {formatBRL(sim.limitAfter)}. </> : null}
              {sim.exceedsLimit ? "A compra ultrapassa o limite disponível." : null}
            </p>
            {canWrite ? (
              <Button
                variant="outline"
                size="sm"
                className="self-start"
                onClick={() =>
                  openTransaction({
                    type: "expense",
                    status: "paid",
                    amountText: amount,
                    account_id: card.id,
                    payment_method: "credit",
                    scope: card.scope,
                    transaction_date: date,
                    installments: Number(n) || 1,
                  })
                }
              >
                Registrar esta compra
              </Button>
            ) : null}
          </>
        ) : (
          <p className="text-xs text-muted-foreground">Informe o valor para ver em quais faturas as parcelas cairão.</p>
        )}
      </CardContent>
    </Card>
  );
}
