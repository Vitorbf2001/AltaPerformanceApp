"use client";
import { useState } from "react";
import Link from "next/link";
import { Archive, ArchiveRestore, CreditCard, Landmark, Pencil, Plus, Trash2, Wallet, PiggyBank } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Field, Input, NativeSelect } from "@/components/ui/input";
import { Segmented } from "@/components/ui/segmented";
import { Money } from "@/components/app/money";
import { EmptyState } from "@/components/app/page-header";
import { useRun } from "@/components/app/tx-actions";
import { useAppData } from "@/components/app/app-data";
import { archiveAccount, deleteAccount, saveAccount } from "@/lib/actions/accounts";
import { formatAmount, formatBRL } from "@/lib/finance/money";
import type { AccountRow } from "@/lib/data/rows";
import type { AccountBalance } from "@/lib/finance/ledger";

type Acc = AccountRow & { ownerName: string; balance: AccountBalance; available: number | null; canEdit: boolean };

const KIND_LABEL: Record<string, string> = { checking: "Conta corrente", savings: "Poupança", cash: "Dinheiro físico", investment: "Investimento", credit_card: "Cartão de crédito", other: "Outra" };
const KIND_ICON = { checking: Landmark, savings: PiggyBank, cash: Wallet, investment: PiggyBank, credit_card: CreditCard, other: Landmark } as const;

export function AccountsView({ accounts, total }: { accounts: Acc[]; total: number }) {
  const { canWrite } = useAppData();
  const [editing, setEditing] = useState<Acc | "new" | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  const visible = accounts.filter((a) => showArchived || !a.archived);
  const assets = visible.filter((a) => a.kind !== "credit_card");
  const cards = visible.filter((a) => a.kind === "credit_card");
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center gap-3">
        <Card className="flex-1 p-4">
          <p className="text-xs text-muted-foreground">Saldo consolidado (sem cartões)</p>
          <Money cents={total} className="text-2xl font-semibold" />
        </Card>
        <div className="flex gap-2">
          <Button variant="ghost" size="sm" onClick={() => setShowArchived((s) => !s)}>
            {showArchived ? "Ocultar arquivadas" : "Mostrar arquivadas"}
          </Button>
          {canWrite ? (
            <Button onClick={() => setEditing("new")}>
              <Plus /> Nova conta
            </Button>
          ) : null}
        </div>
      </div>

      {accounts.length === 0 ? <EmptyState icon={Landmark} title="Nenhuma conta nesta visão" description="Cadastre Nubank, Banco do Brasil, Itaú, Caixa, dinheiro físico... Use dados fictícios ou apenas o apelido — nunca o número completo da conta." /> : null}

      {assets.length ? (
        <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {assets.map((a) => (
            <AccountCard key={a.id} a={a} onEdit={() => setEditing(a)} />
          ))}
        </section>
      ) : null}
      {cards.length ? (
        <>
          <h2 className="text-sm font-semibold">Cartões de crédito</h2>
          <p className="-mt-3 text-xs text-muted-foreground">Compras no cartão contam como despesa na data da compra. O pagamento da fatura é uma transferência da conta corrente para o cartão (não gera nova despesa). Faturas, parcelas e simulador em <Link href="/cartoes" className="font-medium text-primary hover:underline">Cartões</Link>.</p>
          <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {cards.map((a) => (
              <AccountCard key={a.id} a={a} onEdit={() => setEditing(a)} />
            ))}
          </section>
        </>
      ) : null}

      <Dialog open={editing !== null} onOpenChange={(o) => !o && setEditing(null)}>
        {editing ? (
          <DialogContent title={editing === "new" ? "Nova conta" : "Editar conta"}>
            <AccountForm account={editing === "new" ? null : editing} onDone={() => setEditing(null)} />
          </DialogContent>
        ) : null}
      </Dialog>
    </div>
  );
}

function AccountCard({ a, onEdit }: { a: Acc; onEdit: () => void }) {
  const { pending, run } = useRun();
  const Icon = KIND_ICON[a.kind as keyof typeof KIND_ICON] ?? Landmark;
  const b = a.balance;
  return (
    <Card className={a.archived ? "p-4 opacity-60" : "p-4"}>
      <div className="flex items-start gap-3">
        <span className="grid size-9 place-items-center rounded-lg" style={{ background: `${a.color}1f`, color: a.color }}>
          <Icon className="size-4" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">{a.name}</p>
          <p className="text-[11px] text-muted-foreground">
            {KIND_LABEL[a.kind]} · {a.ownerName}
          </p>
        </div>
        {a.scope === "shared" ? <Badge variant="primary">Casal</Badge> : <Badge variant="outline">Pessoal</Badge>}
      </div>
      <div className="mt-3">
        <p className="text-[11px] text-muted-foreground">{a.kind === "credit_card" ? "Saldo (negativo = fatura em aberto)" : "Saldo atual"}</p>
        <Money cents={b.balance} className="text-xl font-semibold" />
        {a.kind === "credit_card" && a.available !== null ? (
          <p className="text-[11px] text-muted-foreground">
            Limite disponível {formatBRL(a.available)} de {formatBRL(a.credit_limit_cents ?? 0)} · fecha dia {a.closing_day}, vence dia {a.due_day}
          </p>
        ) : null}
      </div>
      <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1 text-[11px]">
        <dt className="text-muted-foreground">Saldo inicial</dt>
        <dd className="tabular text-right">{formatBRL(b.initial)}</dd>
        <dt className="text-muted-foreground">Entradas</dt>
        <dd className="tabular text-right text-positive">{formatBRL(b.inflows)}</dd>
        <dt className="text-muted-foreground">Saídas</dt>
        <dd className="tabular text-right">{formatBRL(-b.outflows)}</dd>
        <dt className="text-muted-foreground">Transferências</dt>
        <dd className="tabular text-right">
          +{formatAmount(b.transfersIn)} / −{formatAmount(b.transfersOut)}
        </dd>
        {b.adjustments ? (
          <>
            <dt className="text-muted-foreground">Ajustes</dt>
            <dd className="tabular text-right">{formatBRL(b.adjustments)}</dd>
          </>
        ) : null}
      </dl>
      {a.purpose ? <p className="mt-2 rounded-md bg-muted/60 px-2 py-1.5 text-[11px] text-muted-foreground">{a.purpose}</p> : null}
      <div className="mt-3 flex items-center gap-1 border-t pt-2">
        <Button variant="ghost" size="sm" asChild>
          <Link href={`/transacoes?conta=${a.id}`}>Movimentações</Link>
        </Button>
        {a.canEdit ? (
          <div className="ml-auto flex">
            <Button variant="ghost" size="icon" onClick={onEdit} aria-label="Editar">
              <Pencil />
            </Button>
            <Button variant="ghost" size="icon" disabled={pending} onClick={() => run(() => archiveAccount(a.id, !a.archived))} aria-label={a.archived ? "Reativar" : "Arquivar"}>
              {a.archived ? <ArchiveRestore /> : <Archive />}
            </Button>
            <Button variant="ghost" size="icon" disabled={pending} onClick={() => confirm(`Excluir a conta “${a.name}”? Só é possível se não houver movimentações.`) && run(() => deleteAccount(a.id))} aria-label="Excluir">
              <Trash2 />
            </Button>
          </div>
        ) : null}
      </div>
    </Card>
  );
}

function AccountForm({ account, onDone }: { account: Acc | null; onDone: () => void }) {
  const { members, meId, today } = useAppData();
  const { pending, run } = useRun();
  const [f, setF] = useState({
    name: account?.name ?? "",
    institution: account?.institution ?? "",
    kind: account?.kind ?? "checking",
    scope: account?.scope ?? "personal",
    owner_member_id: account?.owner_member_id ?? meId,
    purpose: account?.purpose ?? "",
    initial_balance: account ? formatAmount(account.initial_balance_cents) : "0,00",
    initial_balance_date: account?.initial_balance_date ?? today,
    credit_limit: account?.credit_limit_cents ? formatAmount(account.credit_limit_cents) : "",
    closing_day: account?.closing_day ? String(account.closing_day) : "",
    due_day: account?.due_day ? String(account.due_day) : "",
    color: account?.color ?? "#0f766e",
  });
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((s) => ({ ...s, [k]: v }));
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        run(() =>
          saveAccount({
            id: account?.id ?? null,
            ...f,
            closing_day: f.closing_day ? Number(f.closing_day) : null,
            due_day: f.due_day ? Number(f.due_day) : null,
          }),
        );
        onDone();
      }}
    >
      <Segmented value={f.scope} onChange={(v) => set("scope", v)} options={[{ value: "personal", label: "Pessoal" }, { value: "shared", label: "Compartilhada" }]} />
      <div className="grid grid-cols-2 gap-3">
        <Field label="Nome" className="col-span-2">
          <Input value={f.name} onChange={(e) => set("name", e.target.value)} required placeholder="Nubank — Apartamento" maxLength={60} />
        </Field>
        <Field label="Instituição">
          <Input value={f.institution} onChange={(e) => set("institution", e.target.value)} placeholder="Nubank" />
        </Field>
        <Field label="Tipo">
          <NativeSelect value={f.kind} onChange={(e) => set("kind", e.target.value as typeof f.kind)}>
            {Object.entries(KIND_LABEL).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </NativeSelect>
        </Field>
        {f.scope === "personal" ? (
          <Field label="Titular">
            <NativeSelect value={f.owner_member_id ?? ""} onChange={(e) => set("owner_member_id", e.target.value)}>
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.display_name}
                </option>
              ))}
            </NativeSelect>
          </Field>
        ) : null}
        <Field label={f.kind === "credit_card" ? "Fatura em aberto inicial (negativo)" : "Saldo inicial"}>
          <Input inputMode="decimal" value={f.initial_balance} onChange={(e) => set("initial_balance", e.target.value)} />
        </Field>
        <Field label="Data do saldo inicial">
          <Input type="date" value={f.initial_balance_date} onChange={(e) => set("initial_balance_date", e.target.value)} />
        </Field>
        {f.kind === "credit_card" ? (
          <>
            <Field label="Limite total">
              <Input inputMode="decimal" value={f.credit_limit} onChange={(e) => set("credit_limit", e.target.value)} placeholder="1.100,00" />
            </Field>
            <Field label="Dia de fechamento">
              <Input type="number" min={1} max={31} value={f.closing_day} onChange={(e) => set("closing_day", e.target.value)} required />
            </Field>
            <Field label="Dia de vencimento">
              <Input type="number" min={1} max={31} value={f.due_day} onChange={(e) => set("due_day", e.target.value)} required />
            </Field>
          </>
        ) : null}
        <Field label="Cor">
          <Input type="color" value={f.color} onChange={(e) => set("color", e.target.value)} className="h-10 p-1" />
        </Field>
        <Field label="Finalidade" className="col-span-2">
          <Input value={f.purpose} onChange={(e) => set("purpose", e.target.value)} placeholder="Ex.: financiamento e condomínio" maxLength={200} />
        </Field>
      </div>
      <p className="text-[11px] text-muted-foreground">Não informe número completo de conta, agência ou chave Pix — não são necessários.</p>
      <Button type="submit" disabled={pending}>
        Salvar
      </Button>
    </form>
  );
}
