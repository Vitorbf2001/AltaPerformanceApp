"use client";
import { useMemo, useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, FileUp, History, Undo2, Upload } from "lucide-react";
import { toast } from "sonner";
import { useRouter } from "next/navigation";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Field, NativeSelect } from "@/components/ui/input";
import { Segmented } from "@/components/ui/segmented";
import { Switch } from "@/components/ui/switch";
import { EmptyState } from "@/components/app/page-header";
import { useRun } from "@/components/app/tx-actions";
import { useAppData } from "@/components/app/app-data";
import { importStatement, undoImport } from "@/lib/actions/imports";
import { findPossibleDuplicates } from "@/lib/finance/duplicates";
import { fingerprintRows, guessColumns, isOfx, parseCsv, parseOfx, rowsFromCsv, suggestCategory, type ColumnMap, type ParseIssue, type StatementRow } from "@/lib/finance/importing";
import { formatDateBR, monthOf } from "@/lib/finance/dates";
import { formatBRL } from "@/lib/finance/money";
import { cn } from "@/lib/utils";

type Option = { id: string; name: string };
type Existing = { id: string; amount_cents: number; transaction_date: string; account_id: string | null; description: string; type: string; status: string; category_id: string | null };
type HistoryRow = { id: string; file_name: string; format: string; total_rows: number; imported_rows: number; skipped_duplicates: number; skipped_other: number; created_at: string; accountName: string };
type RowState = { type: "income" | "expense" | "skip"; categoryId: string };

/** Lê o arquivo como UTF-8; se não for UTF-8 válido, usa Windows-1252 (comum em bancos brasileiros). */
async function readText(file: File): Promise<string> {
  const buf = await file.arrayBuffer();
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(buf);
  } catch {
    return new TextDecoder("windows-1252").decode(buf);
  }
}

const TRANSFER_HINT = /pagamento\s+(de\s+)?fatura|pgto\s+fatura|fatura\s+cart|pagamento\s+recebido|transf.*mesma\s+titularidade|entre\s+contas|aplicac|resgate|rdb|cdb/i;

export function ImportView({
  accounts,
  categories,
  members,
  meId,
  existing,
  fingerprints,
  closedMonths,
  history,
}: {
  accounts: Array<Option & { kind: string; scope: string }>;
  categories: Array<Option & { kind: string }>;
  members: Option[];
  meId: string;
  existing: Existing[];
  fingerprints: string[];
  closedMonths: string[];
  history: HistoryRow[];
}) {
  const { canWrite } = useAppData();
  const router = useRouter();
  const { pending, run } = useRun();
  const fileRef = useRef<HTMLInputElement>(null);
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? "");
  const [file, setFile] = useState<{ name: string; format: "csv" | "ofx"; table?: string[][]; ofx?: { rows: StatementRow[]; issues: ParseIssue[] } } | null>(null);
  const [hasHeader, setHasHeader] = useState(true);
  const [map, setMap] = useState<ColumnMap | null>(null);
  const [rowState, setRowState] = useState<Record<number, RowState>>({});
  const [scope, setScope] = useState<"shared" | "personal">("shared");
  const [responsibleId, setResponsibleId] = useState(meId);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [undo, setUndo] = useState<HistoryRow | null>(null);

  const account = accounts.find((a) => a.id === accountId);
  const isCard = account?.kind === "credit_card";
  const fpSet = useMemo(() => new Set(fingerprints), [fingerprints]);
  const closed = useMemo(() => new Set(closedMonths), [closedMonths]);

  const parsed = useMemo(() => {
    if (!file) return null;
    if (file.format === "ofx") return file.ofx!;
    if (!file.table || !map) return null;
    return rowsFromCsv(file.table, map, hasHeader);
  }, [file, map, hasHeader]);

  // Linhas com sugestões (tipo, categoria) e marcações de duplicidade.
  const rows = useMemo(() => {
    if (!parsed || !accountId) return [];
    const fps = fingerprintRows(parsed.rows, accountId);
    return parsed.rows.map((r, i) => {
      const income = r.amount > 0;
      const exact = fpSet.has(fps[i]!);
      const similar = exact
        ? []
        : findPossibleDuplicates({ amount_cents: Math.abs(r.amount), transaction_date: r.date, account_id: accountId, description: r.description, type: income ? "income" : "expense" }, existing);
      const looksTransfer = TRANSFER_HINT.test(r.description) || (isCard && income);
      const isClosed = closed.has(monthOf(r.date));
      const suggested = suggestCategory(r.description, income, existing, categories) ?? "";
      const defaultType: RowState["type"] = exact || isClosed || looksTransfer || similar.some((s) => s.confidence === "high") ? "skip" : income ? "income" : "expense";
      return { r, i, fp: fps[i]!, exact, similar, looksTransfer, isClosed, suggested, defaultType, income };
    });
  }, [parsed, accountId, fpSet, existing, categories, isCard, closed]);

  const stateOf = (row: (typeof rows)[number]): RowState => rowState[row.i] ?? { type: row.defaultType, categoryId: row.suggested };
  const setRow = (i: number, patch: Partial<RowState>, row: (typeof rows)[number]) => setRowState((s) => ({ ...s, [i]: { ...stateOf(row), ...patch } }));

  const chosen = rows.filter((x) => stateOf(x).type !== "skip");
  const totals = {
    income: chosen.filter((x) => stateOf(x).type === "income").reduce((a, x) => a + Math.abs(x.r.amount), 0),
    expense: chosen.filter((x) => stateOf(x).type === "expense").reduce((a, x) => a + Math.abs(x.r.amount), 0),
    uncategorized: chosen.filter((x) => !stateOf(x).categoryId).length,
  };

  async function onFile(f: File | undefined) {
    if (!f) return;
    if (f.size > 5 * 1024 * 1024) return toast.error("Arquivo maior que 5 MB.");
    const text = await readText(f);
    setRowState({});
    if (isOfx(text) || /\.ofx$/i.test(f.name)) {
      const ofx = parseOfx(text);
      if (!ofx.rows.length) return toast.error("Nenhuma transação encontrada no OFX.");
      setFile({ name: f.name, format: "ofx", ofx });
      setMap(null);
    } else {
      const table = parseCsv(text);
      if (table.length < 1) return toast.error("Arquivo vazio ou em formato desconhecido.");
      const guessed = guessColumns(table[0]!);
      const headerLooksLikeData = /\d{1,4}[/.-]\d{1,2}[/.-]\d{1,4}/.test(table[0]![guessed.date] ?? "");
      setHasHeader(!headerLooksLikeData);
      setFile({ name: f.name, format: "csv", table });
      setMap(guessed);
    }
  }

  function reset() {
    setFile(null);
    setMap(null);
    setRowState({});
    if (fileRef.current) fileRef.current.value = "";
  }

  async function confirmImport() {
    if (!file) return;
    setBusy(true);
    const r = await importStatement({
      accountId,
      fileName: file.name.slice(0, 200),
      format: file.format,
      scope,
      responsibleId,
      rows: rows.map((x) => {
        const st = stateOf(x);
        return {
          date: x.r.date,
          description: x.r.description,
          amount: x.r.amount,
          externalId: x.r.externalId,
          type: st.type === "income" ? "income" : "expense",
          categoryId: st.type === "skip" || !st.categoryId ? null : st.categoryId,
          include: st.type !== "skip",
        };
      }),
    });
    setBusy(false);
    setConfirmOpen(false);
    if (!r.ok) return toast.error(r.error);
    toast.success(r.message ?? "Importação concluída.");
    reset();
    router.refresh();
  }

  const columns = file?.table?.[0]?.map((h, i) => ({ value: String(i), label: hasHeader ? h || `Coluna ${i + 1}` : `Coluna ${i + 1} (${h})` })) ?? [];
  const colSelect = (label: string, value: number | null, onChange: (v: number | null) => void, optional = false) => (
    <Field label={label} className="min-w-32 flex-1">
      <NativeSelect value={value === null ? "" : String(value)} onChange={(e) => onChange(e.target.value === "" ? null : Number(e.target.value))}>
        {optional ? <option value="">—</option> : null}
        {columns.map((c) => (
          <option key={c.value} value={c.value}>
            {c.label}
          </option>
        ))}
      </NativeSelect>
    </Field>
  );

  if (accounts.length === 0) {
    return <EmptyState icon={FileUp} title="Cadastre uma conta primeiro" description="A importação precisa de uma conta bancária ou cartão de destino." />;
  }

  return (
    <div className="flex flex-col gap-5">
      <Card>
        <CardHeader>
          <CardTitle>1. Arquivo</CardTitle>
          <CardDescription>
            CSV (separado por ponto e vírgula, vírgula ou tabulação) ou OFX. O arquivo é lido no seu navegador; só as linhas que você confirmar são enviadas.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-end gap-3">
          <Field label="Conta do extrato" className="min-w-48 flex-1">
            <NativeSelect value={accountId} onChange={(e) => setAccountId(e.target.value)}>
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                  {a.kind === "credit_card" ? " (cartão)" : ""}
                </option>
              ))}
            </NativeSelect>
          </Field>
          <input ref={fileRef} type="file" accept=".csv,.ofx,.txt,text/csv,application/x-ofx" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} />
          <Button variant={file ? "outline" : "default"} disabled={!canWrite} onClick={() => fileRef.current?.click()}>
            <Upload /> {file ? "Trocar arquivo" : "Escolher arquivo"}
          </Button>
          {file ? (
            <span className="text-sm text-muted-foreground">
              {file.name} · {file.format.toUpperCase()}
            </span>
          ) : null}
          {!canWrite ? <p className="w-full text-xs text-muted-foreground">Seu perfil é somente leitura.</p> : null}
        </CardContent>
      </Card>

      {file?.format === "csv" && map ? (
        <Card>
          <CardHeader>
            <CardTitle>2. Colunas</CardTitle>
            <CardDescription>Identificamos as colunas pelo cabeçalho. Confira e ajuste se precisar.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <div className="flex flex-wrap items-end gap-3">
              {colSelect("Data", map.date, (v) => setMap({ ...map, date: v ?? 0 }))}
              {colSelect("Descrição", map.description, (v) => setMap({ ...map, description: v ?? 0 }))}
              {colSelect("Valor (com sinal)", map.amount, (v) => setMap({ ...map, amount: v }), true)}
              {map.amount === null ? (
                <>
                  {colSelect("Crédito (entradas)", map.credit, (v) => setMap({ ...map, credit: v }), true)}
                  {colSelect("Débito (saídas)", map.debit, (v) => setMap({ ...map, debit: v }), true)}
                </>
              ) : null}
            </div>
            <div className="flex flex-wrap gap-5 text-sm">
              <label className="flex items-center gap-2">
                <Switch checked={hasHeader} onCheckedChange={setHasHeader} /> Primeira linha é cabeçalho
              </label>
              <label className="flex items-center gap-2">
                <Switch checked={map.invert} onCheckedChange={(v) => setMap({ ...map, invert: v })} /> Inverter sinais
                <span className="text-xs text-muted-foreground">(faturas de cartão costumam trazer compras como valores positivos)</span>
              </label>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {parsed ? (
        <Card>
          <CardHeader>
            <CardTitle>{file?.format === "csv" ? "3." : "2."} Prévia e categorias</CardTitle>
            <CardDescription>
              {rows.length} linha(s) lidas{parsed.issues.length ? `, ${parsed.issues.length} ignorada(s) por data ou valor inválido` : ""}. Linhas repetidas, em mês fechado ou que parecem
              transferência entre suas contas começam como &quot;Ignorar&quot;.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            {parsed.issues.length ? (
              <details className="rounded-lg border bg-muted/30 px-3 py-2 text-xs">
                <summary className="cursor-pointer">Linhas não reconhecidas</summary>
                <ul className="mt-1 list-disc pl-5">
                  {parsed.issues.slice(0, 30).map((x) => (
                    <li key={x.line}>
                      Linha {x.line}: {x.message}
                    </li>
                  ))}
                </ul>
              </details>
            ) : null}
            <p className="flex items-start gap-2 text-xs text-muted-foreground">
              <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
              Pagamento de fatura, aplicações e transferências entre suas próprias contas não são receita nem despesa: deixe em &quot;Ignorar&quot; e registre como transferência em
              Transações.
            </p>
            <div className="-mx-4 overflow-x-auto sm:mx-0">
              <table className="w-full min-w-[760px] text-sm">
                <thead>
                  <tr className="border-b text-left text-xs text-muted-foreground">
                    <th className="px-2 py-2 font-medium">Data</th>
                    <th className="px-2 py-2 font-medium">Descrição</th>
                    <th className="px-2 py-2 text-right font-medium">Valor</th>
                    <th className="px-2 py-2 font-medium">Lançar como</th>
                    <th className="px-2 py-2 font-medium">Categoria</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((x) => {
                    const st = stateOf(x);
                    const cats = categories.filter((c) => c.kind === (st.type === "income" ? "income" : "expense"));
                    return (
                      <tr key={x.i} className={cn("border-b align-top last:border-0", st.type === "skip" && "opacity-60")}>
                        <td className="whitespace-nowrap px-2 py-2 tabular">{formatDateBR(x.r.date)}</td>
                        <td className="px-2 py-2">
                          <p className="max-w-[280px] truncate" title={x.r.description}>
                            {x.r.description}
                          </p>
                          <div className="mt-1 flex flex-wrap gap-1">
                            {x.exact ? <Badge variant="outline">Já importada</Badge> : null}
                            {!x.exact && x.similar.length ? (
                              <Badge variant="outline" className="text-warning" title={x.similar.map((s) => `${s.tx.description} · ${formatDateBR(s.tx.transaction_date)}`).join("\n")}>
                                Possível duplicata ({x.similar[0]!.tx.description})
                              </Badge>
                            ) : null}
                            {x.isClosed ? <Badge variant="outline">Mês fechado</Badge> : null}
                            {x.looksTransfer ? <Badge variant="outline">Parece transferência</Badge> : null}
                          </div>
                        </td>
                        <td className={cn("whitespace-nowrap px-2 py-2 text-right tabular font-medium", x.income ? "text-positive" : "")}>{formatBRL(x.r.amount)}</td>
                        <td className="px-2 py-2">
                          <NativeSelect
                            className="h-8 w-32 text-xs"
                            value={st.type}
                            disabled={x.exact || x.isClosed}
                            onChange={(e) => {
                              const type = e.target.value as RowState["type"];
                              const keep = categories.find((c) => c.id === st.categoryId)?.kind === type;
                              setRow(x.i, { type, categoryId: keep ? st.categoryId : (suggestCategory(x.r.description, type === "income", existing, categories) ?? "") }, x);
                            }}
                          >
                            <option value="expense">Despesa</option>
                            <option value="income">Receita</option>
                            <option value="skip">Ignorar</option>
                          </NativeSelect>
                        </td>
                        <td className="px-2 py-2">
                          {st.type !== "skip" ? (
                            <NativeSelect className="h-8 w-44 text-xs" value={st.categoryId} onChange={(e) => setRow(x.i, { categoryId: e.target.value }, x)}>
                              <option value="">Sem categoria</option>
                              {cats.map((c) => (
                                <option key={c.id} value={c.id}>
                                  {c.name}
                                </option>
                              ))}
                            </NativeSelect>
                          ) : null}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="flex flex-wrap items-end gap-3 border-t pt-4">
              <Field label="Os lançamentos são">
                <Segmented<"shared" | "personal">
                  value={scope}
                  onChange={(v) => {
                    setScope(v);
                    if (v === "personal") setResponsibleId(meId);
                  }}
                  options={[
                    { value: "shared", label: "Compartilhados" },
                    { value: "personal", label: "Pessoais" },
                  ]}
                />
              </Field>
              <Field label="Responsável" className="w-44">
                <NativeSelect value={responsibleId} onChange={(e) => setResponsibleId(e.target.value)} disabled={scope === "personal"}>
                  {members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </NativeSelect>
              </Field>
              <div className="ml-auto flex gap-2">
                <Button variant="ghost" onClick={reset}>
                  Cancelar
                </Button>
                <Button disabled={!canWrite || chosen.length === 0} onClick={() => setConfirmOpen(true)}>
                  <CheckCircle2 /> Revisar e importar ({chosen.length})
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <History className="size-4" /> Histórico de importações
          </CardTitle>
          <CardDescription>Desfazer uma importação apaga os lançamentos criados por ela (meses fechados precisam ser reabertos antes).</CardDescription>
        </CardHeader>
        <CardContent>
          {history.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nenhuma importação ainda.</p>
          ) : (
            <ul className="divide-y">
              {history.map((h) => (
                <li key={h.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5 text-sm">
                  <span className="font-medium">{h.file_name}</span>
                  <Badge variant="outline">{h.format.toUpperCase()}</Badge>
                  <span className="text-muted-foreground">{h.accountName}</span>
                  <span className="text-xs text-muted-foreground">
                    {new Date(h.created_at).toLocaleString("pt-BR", { timeZone: "America/Bahia", dateStyle: "short", timeStyle: "short" })}
                  </span>
                  <span className="text-xs">
                    {h.imported_rows} importada(s) de {h.total_rows}
                    {h.skipped_duplicates ? ` · ${h.skipped_duplicates} repetida(s)` : ""}
                    {h.skipped_other ? ` · ${h.skipped_other} ignorada(s)` : ""}
                  </span>
                  {canWrite ? (
                    <Button size="sm" variant="ghost" className="ml-auto" disabled={pending} onClick={() => setUndo(h)}>
                      <Undo2 /> Desfazer
                    </Button>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent title="Confirmar importação" description={`${file?.name ?? ""} → ${account?.name ?? ""}`}>
          <div className="flex flex-col gap-1.5 text-sm">
            <p>
              <strong>{chosen.length}</strong> lançamento(s) como <strong>{scope === "shared" ? "compartilhados" : "pessoais"}</strong>, marcados como pagos na data do extrato.
            </p>
            <p>Receitas: {formatBRL(totals.income)} · Despesas: {formatBRL(totals.expense)}</p>
            {totals.uncategorized ? <p className="text-muted-foreground">{totals.uncategorized} sem categoria (você pode categorizar depois em Transações).</p> : null}
            <p className="text-muted-foreground">{rows.length - chosen.length} linha(s) ignorada(s). Linhas já importadas antes nunca são gravadas de novo.</p>
          </div>
          <div className="mt-4 flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setConfirmOpen(false)}>
              Voltar
            </Button>
            <Button disabled={busy} onClick={confirmImport}>
              {busy ? "Importando…" : "Importar"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={!!undo} onOpenChange={(o) => !o && setUndo(null)}>
        <DialogContent title="Desfazer importação?" description={undo?.file_name}>
          <p className="text-sm">Os {undo?.imported_rows ?? 0} lançamento(s) criados por esta importação serão apagados. Esta ação não pode ser desfeita.</p>
          <div className="mt-4 flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setUndo(null)}>
              Cancelar
            </Button>
            <Button
              variant="destructive"
              disabled={pending}
              onClick={() => {
                const id = undo!.id;
                setUndo(null);
                run(() => undoImport(id));
              }}
            >
              Apagar lançamentos
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
