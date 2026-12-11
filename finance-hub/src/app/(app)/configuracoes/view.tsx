"use client";
import { useState } from "react";
import { Archive, ArchiveRestore, Copy, Download, Link2, Pencil, Plus, Shield, Trash2, UserPlus, X } from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Field, Input, NativeSelect } from "@/components/ui/input";
import { useRun } from "@/components/app/tx-actions";
import { ThemeToggle } from "@/components/app/theme";
import { addMember, createInvite, removeMember, renameSpace, revokeInvite, updateMember } from "@/lib/actions/space";
import { accountDeletionPreview, deleteMyAccount, type DeletionPreview } from "@/lib/actions/account";
import { deleteCategory, restoreCategory, saveCategory } from "@/lib/actions/categories";
import type { CategoryRow, Member } from "@/lib/data/rows";

const ROLE_LABEL = { owner: "Administrador", editor: "Editor", viewer: "Visualizador" } as const;
const KIND_LABEL = { income: "Receitas", expense: "Despesas (consumo)", reserve: "Reservas", goal: "Metas", transfer: "Transferências internas" } as const;

export function SettingsView(p: {
  space: { id: string; name: string };
  meId: string;
  isAdmin: boolean;
  canWrite: boolean;
  members: Member[];
  categories: CategoryRow[];
  invites: Array<{ id: string; member_id: string; email: string; expires_at: string }>;
  audit: Array<{ id: number; at: string; what: string; action: string; who: string }>;
}) {
  const { pending, run } = useRun();
  const [spaceName, setSpaceName] = useState(p.space.name);
  const [inviteFor, setInviteFor] = useState<Member | null>(null);
  const [newPerson, setNewPerson] = useState(false);
  const [editCat, setEditCat] = useState<CategoryRow | "new" | null>(null);
  const me = p.members.find((m) => m.id === p.meId)!;

  return (
    <div className="flex flex-col gap-5">
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Espaço financeiro</CardTitle>
          </CardHeader>
          <CardContent>
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                run(() => renameSpace(spaceName));
              }}
            >
              <Input value={spaceName} onChange={(e) => setSpaceName(e.target.value)} disabled={!p.isAdmin} aria-label="Nome do espaço" />
              {p.isAdmin ? (
                <Button type="submit" variant="secondary" disabled={pending}>
                  Salvar
                </Button>
              ) : null}
            </form>
            <div className="mt-4 flex items-center justify-between text-sm">
              Tema claro/escuro <ThemeToggle />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Shield className="size-4" /> Minha privacidade
            </CardTitle>
            <CardDescription>Seus lançamentos e contas pessoais são privados por padrão. As despesas compartilhadas são sempre visíveis ao casal.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <label className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2.5 text-sm">
              <span>
                Permitir que as outras pessoas do espaço VEJAM meus lançamentos pessoais
                <span className="block text-[11px] text-muted-foreground">Elas nunca poderão editá-los. Habilita a visão consolidada para elas.</span>
              </span>
              <Switch checked={me.share_personal} disabled={pending} onCheckedChange={(c) => run(() => updateMember({ id: me.id, share_personal: c }))} />
            </label>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" asChild>
                <a href="/api/meus-dados">
                  <Download /> Exportar meus dados (JSON)
                </a>
              </Button>
            </div>
            <DeleteAccount />
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex-row items-start justify-between gap-3">
          <div>
            <CardTitle>Pessoas e permissões</CardTitle>
            <CardDescription>Administrador: tudo. Editor: lança e planeja. Visualizador: somente leitura. Dados pessoais seguem a privacidade de cada um.</CardDescription>
          </div>
          {p.isAdmin ? (
            <Button size="sm" variant="outline" onClick={() => setNewPerson(true)}>
              <Plus /> Pessoa
            </Button>
          ) : null}
        </CardHeader>
        <CardContent className="flex flex-col divide-y p-0">
          {p.members.map((m) => {
            const invite = p.invites.find((i) => i.member_id === m.id);
            return (
              <div key={m.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
                <span className="grid size-8 place-items-center rounded-full text-xs font-semibold text-white" style={{ background: m.color }}>
                  {m.display_name.slice(0, 1).toUpperCase()}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium">
                    {m.display_name} {m.id === p.meId ? <span className="text-muted-foreground">(você)</span> : null}
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    {m.user_id ? (m.email ?? "com acesso") : invite ? `Convite pendente para ${invite.email}` : "Sem acesso ainda"}
                    {m.share_personal ? " · compartilha dados pessoais" : ""}
                  </p>
                </div>
                {p.isAdmin && m.id !== p.meId ? (
                  <NativeSelect className="h-8 w-auto text-xs" value={m.role} disabled={pending} onChange={(e) => run(() => updateMember({ id: m.id, role: e.target.value as Member["role"] }))} aria-label="Papel">
                    {Object.entries(ROLE_LABEL).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </NativeSelect>
                ) : (
                  <Badge>{ROLE_LABEL[m.role]}</Badge>
                )}
                {p.isAdmin && !m.user_id ? (
                  invite ? (
                    <Button size="sm" variant="ghost" disabled={pending} onClick={() => run(() => revokeInvite(invite.id))}>
                      <X /> Revogar
                    </Button>
                  ) : (
                    <Button size="sm" variant="outline" onClick={() => setInviteFor(m)}>
                      <UserPlus /> Convidar
                    </Button>
                  )
                ) : null}
                {p.isAdmin && m.id !== p.meId ? (
                  <Button size="icon" variant="ghost" disabled={pending} onClick={() => confirm(`Remover ${m.display_name} do espaço?`) && run(() => removeMember(m.id))} aria-label="Remover">
                    <Trash2 />
                  </Button>
                ) : null}
              </div>
            );
          })}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex-row items-start justify-between gap-3">
          <div>
            <CardTitle>Categorias</CardTitle>
            <CardDescription>A natureza define a contabilidade: só “Despesas” somam como consumo; reservas e metas são patrimônio; transferências internas nunca são receita nem despesa.</CardDescription>
          </div>
          {p.canWrite ? (
            <Button size="sm" variant="outline" onClick={() => setEditCat("new")}>
              <Plus /> Categoria
            </Button>
          ) : null}
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-2">
          {(Object.keys(KIND_LABEL) as Array<keyof typeof KIND_LABEL>).map((k) => (
            <div key={k}>
              <p className="mb-1.5 text-xs font-medium text-muted-foreground">{KIND_LABEL[k]}</p>
              <ul className="flex flex-col gap-1">
                {p.categories
                  .filter((c) => c.kind === k && !c.parent_id)
                  .map((c) => (
                    <li key={c.id}>
                      <CatItem c={c} canWrite={p.canWrite} onEdit={() => setEditCat(c)} />
                      <ul className="ml-5 flex flex-col">
                        {p.categories
                          .filter((s) => s.parent_id === c.id)
                          .map((s) => (
                            <li key={s.id}>
                              <CatItem c={s} canWrite={p.canWrite} onEdit={() => setEditCat(s)} />
                            </li>
                          ))}
                      </ul>
                    </li>
                  ))}
              </ul>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Histórico de alterações</CardTitle>
          <CardDescription>Registro automático (no banco) de criações, edições e exclusões. Lançamentos pessoais de terceiros não aparecem.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col divide-y text-sm">
          {p.audit.length === 0 ? <p className="text-muted-foreground">Sem registros.</p> : null}
          {p.audit.map((a) => (
            <div key={a.id} className="flex items-center gap-3 py-1.5">
              <Badge variant={a.action === "delete" ? "negative" : a.action === "insert" ? "positive" : "default"}>{a.action === "insert" ? "criou" : a.action === "update" ? "editou" : "excluiu"}</Badge>
              <span className="min-w-0 flex-1 truncate">{a.what}</span>
              <span className="text-[11px] text-muted-foreground">
                {a.who} · {new Date(a.at).toLocaleString("pt-BR", { timeZone: "America/Bahia", dateStyle: "short", timeStyle: "short" })}
              </span>
            </div>
          ))}
        </CardContent>
      </Card>

      <Dialog open={!!inviteFor} onOpenChange={(o) => !o && setInviteFor(null)}>
        {inviteFor ? (
          <DialogContent title={`Convidar ${inviteFor.display_name}`} description="Gera um link válido por 14 dias, que só funciona para o e-mail informado.">
            <InviteForm member={inviteFor} />
          </DialogContent>
        ) : null}
      </Dialog>
      <Dialog open={newPerson} onOpenChange={setNewPerson}>
        {newPerson ? (
          <DialogContent title="Adicionar pessoa" description="Você pode planejar com ela antes mesmo de ela criar uma conta.">
            <NewPersonForm onDone={() => setNewPerson(false)} />
          </DialogContent>
        ) : null}
      </Dialog>
      <Dialog open={editCat !== null} onOpenChange={(o) => !o && setEditCat(null)}>
        {editCat ? (
          <DialogContent title={editCat === "new" ? "Nova categoria" : "Editar categoria"}>
            <CategoryForm cat={editCat === "new" ? null : editCat} parents={p.categories.filter((c) => !c.parent_id && !c.archived)} onDone={() => setEditCat(null)} />
          </DialogContent>
        ) : null}
      </Dialog>
    </div>
  );
}

function CatItem({ c, canWrite, onEdit }: { c: CategoryRow; canWrite: boolean; onEdit: () => void }) {
  const { pending, run } = useRun();
  return (
    <div className={c.archived ? "flex items-center gap-2 py-0.5 text-sm opacity-50" : "flex items-center gap-2 py-0.5 text-sm"}>
      <span className="size-2.5 rounded-full" style={{ background: c.color }} />
      <span className="flex-1">{c.name}</span>
      {c.kind === "expense" ? <span className="text-[10px] text-muted-foreground">{c.nature === "fixed" ? "fixa" : "variável"}{c.essential ? " · essencial" : ""}</span> : null}
      {canWrite ? (
        <>
          <Button size="icon" variant="ghost" className="size-7" onClick={onEdit} aria-label="Editar">
            <Pencil className="size-3.5" />
          </Button>
          <Button size="icon" variant="ghost" className="size-7" disabled={pending} onClick={() => run(() => (c.archived ? restoreCategory(c.id) : deleteCategory(c.id)))} aria-label={c.archived ? "Reativar" : "Excluir ou arquivar"}>
            {c.archived ? <ArchiveRestore className="size-3.5" /> : <Archive className="size-3.5" />}
          </Button>
        </>
      ) : null}
    </div>
  );
}

function InviteForm({ member }: { member: Member }) {
  const [email, setEmail] = useState(member.email ?? "");
  const [role, setRole] = useState<"editor" | "viewer">("editor");
  const [sendEmail, setSendEmail] = useState(true);
  const [url, setUrl] = useState<string | null>(null);
  const [emailNote, setEmailNote] = useState<string | null>(null);
  const { pending, run } = useRun();
  if (url)
    return (
      <div className="flex flex-col gap-3">
        {emailNote ? <p className="text-sm">{emailNote}</p> : null}
        <p className="text-sm text-muted-foreground">Você também pode enviar este link para {email} (WhatsApp, e-mail...). Ele só funciona para esse e-mail.</p>
        <div className="flex gap-2">
          <Input readOnly value={url} onFocus={(e) => e.currentTarget.select()} />
          <Button
            variant="secondary"
            onClick={() => {
              navigator.clipboard.writeText(url).then(() => toast.success("Link copiado."));
            }}
          >
            <Copy />
          </Button>
        </div>
      </div>
    );
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        run(async () => {
          const r = await createInvite({ memberId: member.id, email, role, sendEmail });
          if (r.ok && r.data) {
            setUrl(r.data.url);
            setEmailNote(
              !sendEmail ? null : r.data.emailed ? `E-mail enviado para ${email}. O link do e-mail leva direto ao convite.` : `Não foi possível enviar o e-mail (${r.data.emailError ?? "erro"}).`,
            );
          }
          return r;
        });
      }}
    >
      <Field label="E-mail da pessoa">
        <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
      </Field>
      <Field label="Permissão">
        <NativeSelect value={role} onChange={(e) => setRole(e.target.value as "editor" | "viewer")}>
          <option value="editor">Editor — lança e planeja</option>
          <option value="viewer">Visualizador — somente leitura</option>
        </NativeSelect>
      </Field>
      <label className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2.5 text-sm">
        <span>
          Enviar o convite por e-mail
          <span className="block text-[11px] text-muted-foreground">Pelo e-mail do Supabase. Em produção, exige SMTP próprio configurado (veja a documentação).</span>
        </span>
        <Switch checked={sendEmail} onCheckedChange={setSendEmail} />
      </label>
      <Button type="submit" disabled={pending}>
        <Link2 /> {sendEmail ? "Gerar link e enviar" : "Gerar link de convite"}
      </Button>
    </form>
  );
}

function NewPersonForm({ onDone }: { onDone: () => void }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const { pending, run } = useRun();
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => addMember({ displayName: name, email }));
        onDone();
      }}
    >
      <Field label="Nome">
        <Input value={name} onChange={(e) => setName(e.target.value)} required maxLength={60} />
      </Field>
      <Field label="E-mail (opcional)">
        <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
      </Field>
      <Button type="submit" disabled={pending}>
        Adicionar
      </Button>
    </form>
  );
}

function CategoryForm({ cat, parents, onDone }: { cat: CategoryRow | null; parents: CategoryRow[]; onDone: () => void }) {
  const [f, setF] = useState({
    name: cat?.name ?? "",
    kind: cat?.kind ?? "expense",
    nature: cat?.nature ?? "variable",
    essential: cat?.essential ?? false,
    color: cat?.color ?? "#64748b",
    parent_id: cat?.parent_id ?? "",
  });
  const { pending, run } = useRun();
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => saveCategory({ id: cat?.id ?? null, ...f, parent_id: f.parent_id || null }));
        onDone();
      }}
    >
      <Field label="Nome">
        <Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required maxLength={60} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Natureza contábil">
          <NativeSelect value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value as typeof f.kind, parent_id: "" })} disabled={!!cat}>
            {Object.entries(KIND_LABEL).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field label="Subcategoria de">
          <NativeSelect value={f.parent_id} onChange={(e) => setF({ ...f, parent_id: e.target.value })}>
            <option value="">— (categoria principal)</option>
            {parents.filter((c) => c.kind === f.kind && c.id !== cat?.id).map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field label="Fixa ou variável">
          <NativeSelect value={f.nature} onChange={(e) => setF({ ...f, nature: e.target.value as typeof f.nature })}>
            <option value="fixed">Fixa</option>
            <option value="variable">Variável</option>
          </NativeSelect>
        </Field>
        <Field label="Cor">
          <Input type="color" className="h-10 p-1" value={f.color} onChange={(e) => setF({ ...f, color: e.target.value })} />
        </Field>
      </div>
      <label className="flex items-center justify-between rounded-lg border px-3 py-2 text-sm">
        Essencial (entra no cálculo da reserva de emergência) <Switch checked={f.essential} onCheckedChange={(c) => setF({ ...f, essential: c })} />
      </label>
      {cat ? <p className="text-[11px] text-muted-foreground">A natureza contábil não pode ser alterada depois de criada, para não reclassificar o histórico.</p> : null}
      <Button type="submit" disabled={pending}>
        Salvar
      </Button>
    </form>
  );
}

function DeleteAccount() {
  const [open, setOpen] = useState(false);
  const [preview, setPreview] = useState<DeletionPreview | null>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  async function start() {
    setOpen(true);
    setText("");
    setPreview(null);
    const r = await accountDeletionPreview();
    if (!r.ok) {
      toast.error(r.error);
      setOpen(false);
    } else setPreview(r.data ?? null);
  }
  return (
    <>
      <Button variant="ghost" size="sm" className="self-start text-negative hover:text-negative" onClick={start}>
        <Trash2 /> Excluir minha conta
      </Button>
      <Dialog open={open} onOpenChange={(o) => !busy && setOpen(o)}>
        <DialogContent title="Excluir minha conta" description="Exclusão definitiva. Exporte seus dados antes, se quiser guardá-los.">
          {!preview ? (
            <p className="text-sm text-muted-foreground">Calculando o que será apagado…</p>
          ) : (
            <div className="flex flex-col gap-3 text-sm">
              {preview.spaces_deleted.length ? (
                <p>
                  <strong>Apagados por completo</strong> (você é a única pessoa com acesso): {preview.spaces_deleted.join(", ")}.
                </p>
              ) : null}
              {preview.spaces_left.length ? (
                <p>
                  <strong>Em {preview.spaces_left.join(", ")}</strong>: seus {preview.personal_transactions} lançamento(s) pessoais, recorrências, metas e contas pessoais são apagados. O histórico
                  compartilhado é mantido, e você continua listado como &quot;pessoa sem login&quot; para preservar as divisões já feitas.
                </p>
              ) : null}
              {preview.receipts ? <p>{preview.receipts} comprovante(s) serão apagados do armazenamento.</p> : null}
              <p>Seu login e seu perfil são excluídos. Esta ação não pode ser desfeita.</p>
              <Field label='Digite EXCLUIR para confirmar'>
                <Input value={text} onChange={(e) => setText(e.target.value)} autoComplete="off" />
              </Field>
              <div className="flex justify-end gap-2">
                <Button variant="ghost" disabled={busy} onClick={() => setOpen(false)}>
                  Cancelar
                </Button>
                <Button
                  variant="destructive"
                  disabled={text !== "EXCLUIR" || busy}
                  onClick={async () => {
                    setBusy(true);
                    const r = await deleteMyAccount(text);
                    // Em caso de sucesso, a ação redireciona para a tela de entrada.
                    setBusy(false);
                    if (r && !r.ok) toast.error(r.error);
                  }}
                >
                  {busy ? "Excluindo…" : "Excluir definitivamente"}
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
