"use client";
import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ChevronDown, Sparkles, AlertTriangle } from "lucide-react";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Field, Input, NativeSelect, Textarea } from "@/components/ui/input";
import { Segmented } from "@/components/ui/segmented";
import { Switch } from "@/components/ui/switch";
import { saveTransaction } from "@/lib/actions/transactions";
import { parseQuickAdd } from "@/lib/finance/quickAdd";
import { formatAmount, parseMoney } from "@/lib/finance/money";
import { formatDateBR } from "@/lib/finance/dates";
import { useAppData } from "./app-data";
import { ReceiptField, uploadReceipt, validateReceipt, RECEIPT_TYPES } from "./receipt";
import { cn } from "@/lib/utils";

type TxType = "expense" | "income" | "transfer" | "adjustment";
type Status = "planned" | "pending" | "paid" | "cancelled";

const PAYMENT_METHODS = [
  ["", "—"],
  ["pix", "Pix"],
  ["debit", "Débito"],
  ["credit", "Cartão de crédito"],
  ["cash", "Dinheiro"],
  ["boleto", "Boleto"],
  ["transfer", "Transferência/TED"],
  ["auto_debit", "Débito automático"],
  ["other", "Outro"],
] as const;

interface FormState {
  id: string | null;
  type: TxType;
  status: Status;
  amount: string;
  adjustmentSign: "+" | "-";
  description: string;
  category_id: string;
  subcategory_id: string;
  account_id: string;
  to_account_id: string;
  scope: "personal" | "shared";
  responsible_member_id: string;
  payment_method: string;
  transaction_date: string;
  competence_date: string;
  due_date: string;
  paid_date: string;
  notes: string;
  tags: string;
  installments: string;
}

export function TransactionDialog() {
  const data = useAppData();
  const { draft, closeTransaction } = data;
  const open = draft !== null;
  return (
    <Dialog open={open} onOpenChange={(o) => !o && closeTransaction()}>
      {open ? (
        <DialogContent title={draft?.id ? "Editar transação" : "Nova transação"} description={draft?.id ? undefined : "Dica: escreva “Mercado — 185,90 — Nubank — Hoje” no registro rápido."}>
          <TransactionForm key={draft?.id ?? "new"} />
        </DialogContent>
      ) : null}
    </Dialog>
  );
}

function TransactionForm() {
  const { draft, closeTransaction, accounts, categories, members, meId, today, spaceId, canWrite } = useAppData();
  const [file, setFile] = useState<File | null>(null);
  const router = useRouter();
  const [pending, start] = useTransition();
  const [more, setMore] = useState(!!draft?.id || Number(draft?.installments ?? 1) > 1);
  const [quick, setQuick] = useState("");
  const [dups, setDups] = useState<Array<{ id: string; description: string; date: string }> | null>(null);
  const [f, setF] = useState<FormState>(() => ({
    id: draft?.id ?? null,
    type: (draft?.type as TxType) ?? "expense",
    status: (draft?.status as Status) ?? "paid",
    amount: draft?.amountText ?? (typeof draft?.amount === "number" ? formatAmount(Math.abs(draft.amount)) : (draft?.amount as string) ?? ""),
    adjustmentSign: draft?.adjustmentSign ?? "+",
    description: draft?.description ?? "",
    category_id: draft?.category_id ?? "",
    subcategory_id: draft?.subcategory_id ?? "",
    account_id: draft?.account_id ?? "",
    to_account_id: draft?.to_account_id ?? "",
    scope: draft?.scope ?? "personal",
    responsible_member_id: draft?.responsible_member_id ?? meId,
    payment_method: draft?.payment_method ?? "",
    transaction_date: draft?.transaction_date ?? today,
    competence_date: draft?.competence_date ?? "",
    due_date: draft?.due_date ?? "",
    paid_date: draft?.paid_date ?? "",
    notes: draft?.notes ?? "",
    tags: (draft?.tags ?? []).join(", "),
    installments: draft?.installments ? String(draft.installments) : "1",
  }));
  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => setF((s) => ({ ...s, [k]: v }));

  const activeAccounts = accounts.filter((a) => !a.archived || a.id === f.account_id || a.id === f.to_account_id);
  const catKinds: Record<TxType, string[]> = { expense: ["expense"], income: ["income"], transfer: ["reserve", "goal", "transfer"], adjustment: [] };
  const catOptions = categories.filter((c) => !c.parent_id && catKinds[f.type].includes(c.kind) && (!c.archived || c.id === f.category_id));
  const subOptions = categories.filter((c) => c.parent_id && c.parent_id === f.category_id && !c.archived);

  /** Atualiza contas/tipo e ajusta o escopo: conta compartilhada => compartilhado (só em novos lançamentos). */
  const setAccounts = (patch: Partial<Pick<FormState, "account_id" | "to_account_id" | "type">>) =>
    setF((s) => {
      const next = { ...s, ...patch };
      if (next.id) return next;
      const acc = accounts.find((a) => a.id === next.account_id);
      const to = next.type === "transfer" ? accounts.find((a) => a.id === next.to_account_id) : undefined;
      if (!acc && !to) return next;
      // Transferência que envolve conta compartilhada é visível ao casal (prestação de contas).
      return { ...next, scope: acc?.scope === "shared" || to?.scope === "shared" ? "shared" : "personal" };
    });

  const preview = useMemo(() => (quick.trim() ? parseQuickAdd(quick, { today, accounts: activeAccounts, categories: categories.filter((c) => c.kind === "expense" || c.kind === "income") }) : null), [quick, today, activeAccounts, categories]);

  const applyQuick = () => {
    if (!preview) return;
    if (preview.accountId) setAccounts({ account_id: preview.accountId, type: preview.type });
    setF((s) => ({
      ...s,
      type: preview.type,
      amount: preview.amount ? formatAmount(preview.amount) : s.amount,
      description: preview.description || s.description,
      account_id: preview.accountId ?? s.account_id,
      category_id: preview.categoryId ?? s.category_id,
      transaction_date: preview.date,
      installments: preview.installments ? String(preview.installments) : s.installments,
    }));
    setQuick("");
  };

  const submit = (ignoreDuplicates = false) => {
    start(async () => {
      const res = await saveTransaction({
        id: f.id,
        type: f.type,
        status: f.status,
        amount: f.amount,
        adjustmentSign: f.adjustmentSign,
        description: f.description,
        category_id: f.category_id || null,
        subcategory_id: f.subcategory_id || null,
        account_id: f.account_id || null,
        to_account_id: f.to_account_id || null,
        scope: f.scope,
        responsible_member_id: f.responsible_member_id,
        payment_method: (f.payment_method || null) as never,
        transaction_date: f.transaction_date,
        competence_date: f.competence_date || null,
        due_date: f.due_date || null,
        paid_date: f.paid_date || null,
        notes: f.notes || null,
        tags: f.tags.split(",").map((t) => t.trim()).filter(Boolean),
        installments: Number(f.installments) || 1,
        ignoreDuplicates,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      if (res.data?.duplicates?.length) {
        setDups(res.data.duplicates);
        return;
      }
      const newId = res.data?.ids[0];
      if (file && newId && !f.id) {
        const err = await uploadReceipt(spaceId, newId, file);
        if (err) toast.error(`Transação salva, mas o comprovante não foi anexado: ${err}`);
      }
      toast.success(res.message ?? "Salvo.");
      closeTransaction();
      router.refresh();
    });
  };

  const amountCents = parseMoney(f.amount);
  const n = Number(f.installments) || 1;

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        submit(false);
      }}
    >
      {!f.id ? (
        <div className="rounded-lg border border-dashed bg-muted/40 p-2.5">
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Sparkles className="absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-primary" />
              <Input
                value={quick}
                onChange={(e) => setQuick(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    applyQuick();
                  }
                }}
                placeholder="Registro rápido: Mercado — 185,90 — Nubank — Hoje"
                className="pl-8"
                aria-label="Registro rápido"
              />
            </div>
            <Button type="button" variant="secondary" onClick={applyQuick} disabled={!preview}>
              Aplicar
            </Button>
          </div>
          {preview ? (
            <p className="mt-1.5 text-[11px] text-muted-foreground">
              {preview.type === "income" ? "Receita" : "Despesa"} · {preview.description || "sem descrição"} · {preview.amount ? `R$ ${formatAmount(preview.amount)}` : "valor?"} ·{" "}
              {preview.accountId ? accounts.find((a) => a.id === preview.accountId)?.name : "conta?"} · {formatDateBR(preview.date)}
              {preview.installments ? ` · ${preview.installments}x` : ""}
            </p>
          ) : null}
        </div>
      ) : null}

      <Segmented
        value={f.type}
        onChange={(v) => setF((s) => ({ ...s, type: v, category_id: "", subcategory_id: "", installments: "1" }))}
        options={[
          { value: "expense", label: "Despesa" },
          { value: "income", label: "Receita" },
          { value: "transfer", label: "Transferência" },
          { value: "adjustment", label: "Ajuste" },
        ]}
      />

      <div className="grid grid-cols-[1fr_auto] items-end gap-3">
        <Field label={f.type === "adjustment" ? "Valor do ajuste" : n > 1 ? "Valor total da compra" : "Valor"}>
          <div className="relative">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">R$</span>
            <Input
              autoFocus={!f.id}
              inputMode="decimal"
              value={f.amount}
              onChange={(e) => set("amount", e.target.value)}
              placeholder="0,00"
              className={cn("h-12 pl-9 text-lg font-semibold tabular", f.amount && amountCents === null && "border-negative")}
              aria-label="Valor"
              required
            />
          </div>
        </Field>
        {f.type === "adjustment" ? (
          <Segmented value={f.adjustmentSign} onChange={(v) => set("adjustmentSign", v)} options={[{ value: "+", label: "+ Entrada" }, { value: "-", label: "− Saída" }]} />
        ) : null}
      </div>

      <Field label="Descrição">
        <Input value={f.description} onChange={(e) => set("description", e.target.value)} placeholder="Ex.: Mercado do mês" required maxLength={140} />
      </Field>

      <div className="grid grid-cols-2 gap-3">
        {f.type !== "adjustment" ? (
          <Field label={f.type === "transfer" ? "Categoria (reserva/meta)" : "Categoria"}>
            <NativeSelect value={f.category_id} onChange={(e) => setF((s) => ({ ...s, category_id: e.target.value, subcategory_id: "" }))}>
              <option value="">{f.type === "transfer" ? "Transferência simples" : "Sem categoria"}</option>
              {catOptions.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </NativeSelect>
          </Field>
        ) : null}
        <Field label={f.type === "transfer" ? "Conta de origem" : "Conta"}>
          <NativeSelect value={f.account_id} onChange={(e) => setAccounts({ account_id: e.target.value })} required={f.type === "transfer" || f.type === "adjustment"}>
            <option value="">{f.type === "transfer" || f.type === "adjustment" ? "Selecione" : "Sem conta"}</option>
            {activeAccounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </NativeSelect>
        </Field>
        {f.type === "transfer" ? (
          <Field label="Conta de destino">
            <NativeSelect value={f.to_account_id} onChange={(e) => setAccounts({ to_account_id: e.target.value })} required>
              <option value="">Selecione</option>
              {activeAccounts
                .filter((a) => a.id !== f.account_id)
                .map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
            </NativeSelect>
          </Field>
        ) : null}
        <Field label="Data">
          <Input type="date" value={f.transaction_date} onChange={(e) => set("transaction_date", e.target.value)} required />
        </Field>
        <Field label="Status">
          <NativeSelect value={f.status} onChange={(e) => set("status", e.target.value as Status)}>
            <option value="paid">{f.type === "income" ? "Recebido" : "Pago"}</option>
            <option value="pending">Pendente</option>
            <option value="planned">Previsto</option>
            {f.id ? <option value="cancelled">Cancelado</option> : null}
          </NativeSelect>
        </Field>
      </div>

      <div className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2.5">
        <div>
          <p className="text-sm font-medium">{f.scope === "shared" ? "Compartilhado do casal" : "Pessoal"}</p>
          <p className="text-[11px] text-muted-foreground">
            {f.scope === "shared" ? "Entra na divisão de despesas e é visível para todos." : "Visível apenas para o responsável (salvo autorização)."}
          </p>
        </div>
        <Switch checked={f.scope === "shared"} onCheckedChange={(c) => set("scope", c ? "shared" : "personal")} aria-label="Compartilhado" />
      </div>

      <button type="button" onClick={() => setMore((m) => !m)} className="flex items-center gap-1 self-start text-xs font-medium text-primary">
        <ChevronDown className={cn("size-3.5 transition-transform", more && "rotate-180")} /> {more ? "Menos detalhes" : "Mais detalhes (datas, parcelas, tags...)"}
      </button>

      {more ? (
        <div className="grid grid-cols-2 gap-3 animate-in">
          <Field label="Responsável">
            <NativeSelect value={f.responsible_member_id} onChange={(e) => set("responsible_member_id", e.target.value)}>
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.display_name}
                  {m.id === meId ? " (você)" : ""}
                </option>
              ))}
            </NativeSelect>
          </Field>
          <Field label="Forma de pagamento">
            <NativeSelect value={f.payment_method} onChange={(e) => set("payment_method", e.target.value)}>
              {PAYMENT_METHODS.map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </NativeSelect>
          </Field>
          {subOptions.length ? (
            <Field label="Subcategoria">
              <NativeSelect value={f.subcategory_id} onChange={(e) => set("subcategory_id", e.target.value)}>
                <option value="">—</option>
                {subOptions.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </NativeSelect>
            </Field>
          ) : null}
          <Field label="Competência" hint="Mês a que a despesa pertence. Padrão: data.">
            <Input type="date" value={f.competence_date} onChange={(e) => set("competence_date", e.target.value)} />
          </Field>
          <Field label="Vencimento">
            <Input type="date" value={f.due_date} onChange={(e) => set("due_date", e.target.value)} />
          </Field>
          {f.status === "paid" ? (
            <Field label="Data do pagamento" hint="Padrão: data da transação.">
              <Input type="date" value={f.paid_date} onChange={(e) => set("paid_date", e.target.value)} />
            </Field>
          ) : null}
          {!f.id && f.type === "expense" ? (
            <Field label="Parcelas" hint={n > 1 && amountCents ? `${n}x de ~R$ ${formatAmount(Math.floor(amountCents / n))}` : "1 = à vista"}>
              <Input type="number" min={1} max={120} value={f.installments} onChange={(e) => set("installments", e.target.value)} />
            </Field>
          ) : null}
          <Field label="Tags" hint="Separadas por vírgula" className="col-span-2">
            <Input value={f.tags} onChange={(e) => set("tags", e.target.value)} placeholder="viagem, presente" />
          </Field>
          <Field label="Observações" className="col-span-2">
            <Textarea value={f.notes} onChange={(e) => set("notes", e.target.value)} maxLength={1000} />
          </Field>
          <div className="col-span-2">
            {f.id ? (
              <ReceiptField spaceId={spaceId} txId={f.id} hasReceipt={!!draft?.receipt_path} canWrite={canWrite} />
            ) : (
              <Field label="Comprovante (opcional)" hint={file ? file.name : "JPG, PNG, WEBP ou PDF até 5 MB. Fica em armazenamento privado."}>
                <Input
                  type="file"
                  accept={RECEIPT_TYPES.join(",")}
                  onChange={(e) => {
                    const chosen = e.target.files?.[0] ?? null;
                    const err = chosen ? validateReceipt(chosen) : null;
                    if (err) {
                      toast.error(err);
                      e.target.value = "";
                      setFile(null);
                    } else setFile(chosen);
                  }}
                />
              </Field>
            )}
          </div>
        </div>
      ) : null}

      {dups ? (
        <div className="rounded-lg border border-warning/40 bg-warning/10 p-3 text-xs">
          <p className="flex items-center gap-1.5 font-medium">
            <AlertTriangle className="size-4 text-warning" /> Possível duplicidade
          </p>
          <ul className="mt-1.5 list-disc pl-5 text-muted-foreground">
            {dups.map((d) => (
              <li key={d.id}>
                {d.description} — {formatDateBR(d.date)}
              </li>
            ))}
          </ul>
          <div className="mt-2 flex gap-2">
            <Button type="button" size="sm" variant="outline" onClick={() => setDups(null)}>
              Revisar
            </Button>
            <Button type="button" size="sm" onClick={() => submit(true)} disabled={pending}>
              Salvar mesmo assim
            </Button>
          </div>
        </div>
      ) : null}

      <div className="sticky bottom-0 -mx-5 flex gap-2 border-t bg-card px-5 pt-3">
        <Button type="button" variant="outline" className="flex-1" onClick={closeTransaction}>
          Cancelar
        </Button>
        <Button type="submit" className="flex-1" disabled={pending || !!dups}>
          {pending ? "Salvando..." : f.id ? "Salvar alterações" : n > 1 ? `Criar ${n} parcelas` : "Registrar"}
        </Button>
      </div>
    </form>
  );
}
