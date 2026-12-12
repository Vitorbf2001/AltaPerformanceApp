"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Check, Copy, MoreHorizontal, Pencil, Trash2, Undo2, Ban, SplitSquareHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/input";
import { deleteTransaction, duplicateTransaction, markPaid, partialPayment, reverseTransaction, setStatus } from "@/lib/actions/transactions";
import type { ActionResult } from "@/lib/actions/util";
import { formatAmount } from "@/lib/finance/money";
import { useAppData, type TxDraft } from "./app-data";

export interface TxLite {
  id: string;
  type: string;
  status: string;
  amount_cents: number;
  description: string;
  installment_group_id: string | null;
  reversal_of: string | null;
  draft: TxDraft;
}

export function useRun() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const run = (fn: () => Promise<ActionResult<unknown>>) =>
    start(async () => {
      const r = await fn();
      if (!r.ok) toast.error(r.error);
      else {
        if (r.message) toast.success(r.message);
        router.refresh();
      }
    });
  return { pending, run };
}

export function PayButton({ id, label = "Pagar" }: { id: string; label?: string }) {
  const { pending, run } = useRun();
  const { canWrite } = useAppData();
  if (!canWrite) return null;
  return (
    <Button size="sm" variant="outline" disabled={pending} onClick={() => run(() => markPaid(id))}>
      <Check /> {label}
    </Button>
  );
}

export function TxActions({ tx }: { tx: TxLite }) {
  const { openTransaction, canWrite, today } = useAppData();
  const { pending, run } = useRun();
  const [partial, setPartial] = useState(false);
  const [confirmDel, setConfirmDel] = useState(false);
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(today);
  if (!canWrite) return null;
  const open = tx.status === "pending" || tx.status === "planned";
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" aria-label="Ações" disabled={pending}>
            <MoreHorizontal />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuItem onSelect={() => openTransaction({ ...tx.draft, id: tx.id })}>
            <Pencil /> Editar
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => run(() => duplicateTransaction(tx.id))}>
            <Copy /> Duplicar
          </DropdownMenuItem>
          {open ? (
            <>
              <DropdownMenuItem onSelect={() => run(() => markPaid(tx.id))}>
                <Check /> Marcar como {tx.type === "income" ? "recebido" : "pago"}
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => setPartial(true)}>
                <SplitSquareHorizontal /> Pagamento parcial
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => run(() => setStatus(tx.id, "cancelled"))}>
                <Ban /> Cancelar
              </DropdownMenuItem>
            </>
          ) : null}
          {tx.status === "paid" && !tx.reversal_of ? (
            <DropdownMenuItem onSelect={() => run(() => reverseTransaction(tx.id))}>
              <Undo2 /> Estornar
            </DropdownMenuItem>
          ) : null}
          <DropdownMenuSeparator />
          <DropdownMenuItem destructive onSelect={() => setConfirmDel(true)}>
            <Trash2 /> Excluir
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog open={partial} onOpenChange={setPartial}>
        <DialogContent title="Pagamento parcial" description={`${tx.description} — total R$ ${formatAmount(tx.amount_cents)}`}>
          <div className="flex flex-col gap-3">
            <Field label="Valor pago agora">
              <Input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0,00" autoFocus />
            </Field>
            <Field label="Data do pagamento">
              <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </Field>
            <p className="text-xs text-muted-foreground">O valor pago vira um lançamento “pago” e o restante continua pendente. Nada é contado em dobro.</p>
            <Button
              disabled={pending}
              onClick={() => {
                run(() => partialPayment(tx.id, amount, date));
                setPartial(false);
              }}
            >
              Registrar pagamento parcial
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={confirmDel} onOpenChange={setConfirmDel}>
        <DialogContent title="Excluir transação?" description={tx.description}>
          <p className="text-sm text-muted-foreground">A exclusão fica registrada no histórico de alterações. Para pagamentos já realizados, prefira “Estornar”.</p>
          <div className="mt-4 flex flex-col gap-2 sm:flex-row">
            <Button variant="outline" className="flex-1" onClick={() => setConfirmDel(false)}>
              Manter
            </Button>
            {tx.installment_group_id ? (
              <Button
                variant="outline"
                className="flex-1"
                onClick={() => {
                  run(() => deleteTransaction(tx.id, "installments"));
                  setConfirmDel(false);
                }}
              >
                Esta e as próximas parcelas
              </Button>
            ) : null}
            <Button
              variant="destructive"
              className="flex-1"
              onClick={() => {
                run(() => deleteTransaction(tx.id));
                setConfirmDel(false);
              }}
            >
              Excluir
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
