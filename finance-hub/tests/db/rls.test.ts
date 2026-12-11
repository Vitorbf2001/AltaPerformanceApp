/**
 * Testes de integração do banco: aplicam a migração real em um Postgres embutido (PGlite)
 * e verificam RLS, permissões, restrições contábeis e prevenção de duplicidade.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "../..");
const stub = readFileSync(path.join(root, "tests/db/supabase-stub.sql"), "utf8");
const migration = readFileSync(path.join(root, "supabase/migrations/20261211000001_init.sql"), "utf8");
const phase3 = readFileSync(path.join(root, "supabase/migrations/20261212000001_fase3.sql"), "utf8");
const phase4 = readFileSync(path.join(root, "supabase/migrations/20261213000001_fase4.sql"), "utf8");

const VITOR = "11111111-1111-1111-1111-111111111111";
const GIULIA = "22222222-2222-2222-2222-222222222222";
const MALLORY = "33333333-3333-3333-3333-333333333333";

let db: PGlite;

async function as<T = Record<string, unknown>>(uid: string | null, sql: string, params: unknown[] = []): Promise<T[]> {
  await db.exec(`reset role; select set_config('request.jwt.claim.sub', '${uid ?? ""}', false);`);
  if (uid) await db.exec("set role authenticated;");
  try {
    const r = await db.query<T>(sql, params);
    return r.rows;
  } finally {
    await db.exec("reset role;");
  }
}
const one = async <T = Record<string, unknown>>(uid: string | null, sql: string, params: unknown[] = []) =>
  (await as<T>(uid, sql, params))[0]!;

let space: string;
let vitorMember: string;
let giuliaMember: string;
let cat: Record<string, string>;
let personalAcc: string;
let aptoAcc: string;

const insertTx = (uid: string, fields: Record<string, unknown>) => {
  const base = {
    space_id: space,
    type: "expense",
    status: "paid",
    amount_cents: 1000,
    description: "teste",
    scope: "shared",
    owner_member_id: vitorMember,
    responsible_member_id: vitorMember,
    transaction_date: "2026-12-05",
    competence_date: "2026-12-05",
    paid_date: "2026-12-05",
    ...fields,
  };
  const keys = Object.keys(base);
  return one<{ id: string }>(
    uid,
    `insert into transactions (${keys.join(",")}) values (${keys.map((_, i) => `$${i + 1}`).join(",")}) returning id`,
    Object.values(base),
  );
};

beforeAll(async () => {
  db = new PGlite();
  await db.exec(stub);
  await db.exec(migration);
  await db.exec(phase3);
  await db.exec(phase4);
  await db.exec(`insert into auth.users (id, email) values
    ('${VITOR}', 'vitor@example.com'), ('${GIULIA}', 'giulia@example.com'), ('${MALLORY}', 'mallory@example.com');`);
  space = (await one<{ create_space: string }>(VITOR, "select create_space('Casa', 'Vitor')")).create_space;
  vitorMember = (await one<{ id: string }>(VITOR, "select my_member_id($1) as id", [space])).id;
  await as(VITOR, "select seed_example_plan($1, '2026-12-01', 'Giulia')", [space]);
  giuliaMember = (await one<{ id: string }>(VITOR, "select id from space_members where space_id = $1 and display_name = 'Giulia'", [space])).id;
  const cats = await as<{ id: string; name: string }>(VITOR, "select id, name from categories where space_id = $1", [space]);
  cat = Object.fromEntries(cats.map((c) => [c.name, c.id]));
  aptoAcc = (await one<{ id: string }>(VITOR, "select id from accounts where name = 'Nubank — Apartamento'")).id;
  personalAcc = (
    await one<{ id: string }>(
      VITOR,
      "insert into accounts (space_id, name, kind, scope, owner_member_id, initial_balance_cents) values ($1, 'Nubank', 'checking', 'personal', $2, 100000) returning id",
      [space, vitorMember],
    )
  ).id;
});

describe("criação do espaço e planejamento de exemplo", () => {
  it("perfil criado automaticamente ao cadastrar usuário", async () => {
    expect((await one<{ display_name: string }>(VITOR, "select display_name from profiles where id = $1", [VITOR])).display_name).toBe("vitor");
  });

  it("semeia categorias e o plano: 3.229,75 de despesas e 2.219,25 de distribuição", async () => {
    expect(Object.keys(cat).length).toBe(18);
    const rows = await as<{ section: string; total: string }>(
      VITOR,
      "select section::text, sum(planned_cents)::text as total from budget_items where space_id = $1 group by section order by section",
      [space],
    );
    expect(rows).toEqual([
      { section: "distribution", total: "221925" },
      { section: "expenses", total: "322975" },
    ]);
    const inc = await one<{ total: string }>(VITOR, "select sum(amount_cents)::text as total from member_incomes where space_id = $1", [space]);
    expect(inc.total).toBe("544900");
  });

  it("seed é idempotente (não duplica)", async () => {
    await as(VITOR, "select seed_example_plan($1, '2026-12-01', 'Giulia')", [space]);
    const c = await one<{ n: number }>(VITOR, "select count(*)::int as n from budget_items where space_id = $1", [space]);
    expect(c.n).toBe(12);
  });
});

describe("convites", () => {
  let token: string;
  it("pessoa de fora não enxerga o espaço", async () => {
    expect(await as(GIULIA, "select * from spaces")).toEqual([]);
    expect(await as(GIULIA, "select * from categories")).toEqual([]);
  });
  it("administrador cria convite", async () => {
    token = (
      await one<{ token: string }>(
        VITOR,
        "insert into space_invites (space_id, member_id, email, invited_by) values ($1, $2, 'giulia@example.com', $3) returning token",
        [space, giuliaMember, VITOR],
      )
    ).token;
    expect(token).toHaveLength(64);
  });
  it("convite não pode ser aceito por outro e-mail", async () => {
    await expect(as(MALLORY, "select accept_invite($1)", [token])).rejects.toThrow(/outro e-mail/);
  });
  it("Giulia aceita e passa a ver o espaço", async () => {
    const r = await one<{ accept_invite: string }>(GIULIA, "select accept_invite($1)", [token]);
    expect(r.accept_invite).toBe(space);
    expect((await as(GIULIA, "select id from spaces")).length).toBe(1);
    await expect(as(GIULIA, "select accept_invite($1)", [token])).rejects.toThrow(/inválido/);
  });
  it("não-admin não muda o próprio papel nem dados de outra pessoa", async () => {
    await expect(as(GIULIA, "update space_members set role = 'owner' where id = $1", [giuliaMember])).rejects.toThrow(/administradores/);
    const r = await as(GIULIA, "update space_members set display_name = 'X' where id = $1 returning id", [vitorMember]);
    expect(r).toEqual([]); // RLS filtra a linha
    const ok = await as(GIULIA, "update space_members set color = '#000000' where id = $1 returning id", [giuliaMember]);
    expect(ok.length).toBe(1);
  });
});

describe("privacidade de dados pessoais", () => {
  let personalTx: string;
  it("transação pessoal do Vitor é invisível para Giulia; compartilhada é visível", async () => {
    personalTx = (await insertTx(VITOR, { scope: "personal", account_id: personalAcc, category_id: cat["Lazer"], description: "Presente" })).id;
    await insertTx(VITOR, { scope: "shared", account_id: aptoAcc, category_id: cat["Condomínio"], amount_cents: 49975, description: "Condomínio" });
    const seen = await as<{ description: string }>(GIULIA, "select description from transactions order by description");
    expect(seen.map((s) => s.description)).toEqual(["Condomínio"]);
    expect((await as(GIULIA, "select id from accounts")).length).toBe(1); // só a conta compartilhada
  });
  it("Giulia não consegue criar lançamento pessoal em nome do Vitor", async () => {
    await expect(insertTx(GIULIA, { scope: "personal", owner_member_id: vitorMember, category_id: cat["Mercado"] })).rejects.toThrow(/row-level security/);
  });
  it("Giulia não consegue editar nem apagar a transação pessoal do Vitor", async () => {
    expect(await as(GIULIA, "update transactions set amount_cents = 1 where id = $1 returning id", [personalTx])).toEqual([]);
    expect(await as(GIULIA, "delete from transactions where id = $1 returning id", [personalTx])).toEqual([]);
  });
  it("com autorização (share_personal), Giulia passa a ver — mas continua sem editar", async () => {
    await as(VITOR, "update space_members set share_personal = true where id = $1", [vitorMember]);
    expect((await as(GIULIA, "select id from transactions where id = $1", [personalTx])).length).toBe(1);
    expect(await as(GIULIA, "update transactions set amount_cents = 1 where id = $1 returning id", [personalTx])).toEqual([]);
    await as(VITOR, "update space_members set share_personal = false where id = $1", [vitorMember]);
  });
  it("usuário de fora não vê nada", async () => {
    for (const t of ["transactions", "accounts", "categories", "budget_items", "member_incomes", "space_members", "audit_log"]) {
      expect(await as(MALLORY, `select * from ${t}`)).toEqual([]);
    }
  });
  it("auditoria não vaza dados pessoais de outra pessoa", async () => {
    const rows = await as<{ row_id: string }>(GIULIA, "select row_id from audit_log where table_name = 'transactions'");
    expect(rows.map((r) => r.row_id)).not.toContain(personalTx);
  });
  it("visualizador não pode escrever", async () => {
    await as(VITOR, "update space_members set role = 'viewer' where id = $1", [giuliaMember]);
    await expect(insertTx(GIULIA, { owner_member_id: giuliaMember, responsible_member_id: giuliaMember, category_id: cat["Mercado"] })).rejects.toThrow(
      /row-level security/,
    );
    await as(VITOR, "update space_members set role = 'editor' where id = $1", [giuliaMember]);
  });
});

describe("regras contábeis no banco", () => {
  it("aporte em reserva não pode ser lançado como despesa", async () => {
    await expect(insertTx(VITOR, { category_id: cat["Reserva de emergência"] })).rejects.toThrow(/aportes/);
  });
  it("aporte como transferência com categoria de reserva é aceito", async () => {
    await insertTx(VITOR, { type: "transfer", account_id: personalAcc, to_account_id: aptoAcc, category_id: cat["Reserva de emergência"], amount_cents: 80000 });
  });
  it("transferência exige duas contas diferentes", async () => {
    await expect(insertTx(VITOR, { type: "transfer", account_id: personalAcc })).rejects.toThrow(/tx_transfer_accounts/);
    await expect(insertTx(VITOR, { type: "transfer", account_id: personalAcc, to_account_id: personalAcc })).rejects.toThrow(/tx_transfer_accounts/);
  });
  it("valor zero/negativo é rejeitado (exceto ajuste)", async () => {
    await expect(insertTx(VITOR, { amount_cents: 0 })).rejects.toThrow(/tx_amount_valid/);
    await expect(insertTx(VITOR, { amount_cents: -10 })).rejects.toThrow(/tx_amount_valid/);
    await insertTx(VITOR, { type: "adjustment", amount_cents: -10, account_id: personalAcc, scope: "personal" });
  });
  it("receita exige categoria de receita", async () => {
    await expect(insertTx(VITOR, { type: "income", category_id: cat["Mercado"] })).rejects.toThrow(/receita/);
  });
  it("pago exige data de pagamento; não pago perde a data", async () => {
    await expect(insertTx(VITOR, { paid_date: null })).rejects.toThrow(/tx_paid_has_date/);
    const t = await insertTx(VITOR, { status: "pending", due_date: "2026-12-20" });
    const r = await one<{ paid_date: string | null }>(VITOR, "select paid_date from transactions where id = $1", [t.id]);
    expect(r.paid_date).toBeNull();
  });
  it("ocorrência de recorrência não é gerada em duplicidade", async () => {
    const rule = await one<{ id: string }>(
      VITOR,
      `insert into recurring_rules (space_id, description, type, amount_cents, category_id, account_id, scope, owner_member_id, responsible_member_id, day_of_month, start_date)
       values ($1, 'Internet', 'expense', 12000, $2, $3, 'shared', $4, $4, 10, '2026-12-01') returning id`,
      [space, cat["Internet"], aptoAcc, vitorMember],
    );
    const sql = `insert into transactions (space_id, type, status, amount_cents, description, category_id, account_id, scope, owner_member_id, responsible_member_id,
                 transaction_date, competence_date, due_date, recurring_rule_id, occurrence_date)
                 values ($1, 'expense', 'planned', 12000, 'Internet', $2, $3, 'shared', $4, $4, '2026-12-10', '2026-12-10', '2026-12-10', $5, '2026-12-10')
                 on conflict do nothing returning id`;
    const params = [space, cat["Internet"], aptoAcc, vitorMember, rule.id];
    expect((await as(VITOR, sql, params)).length).toBe(1);
    expect((await as(VITOR, sql, params)).length).toBe(0);
  });
  it("transações de outro espaço não podem referenciar este", async () => {
    const other = (await one<{ create_space: string }>(MALLORY, "select create_space('Outro', 'M')")).create_space;
    const m = (await one<{ id: string }>(MALLORY, "select my_member_id($1) as id", [other])).id;
    await expect(
      one(
        MALLORY,
        `insert into transactions (space_id, type, amount_cents, description, account_id, scope, owner_member_id, responsible_member_id, transaction_date, competence_date, paid_date)
         values ($1, 'expense', 100, 'x', $2, 'shared', $3, $3, '2026-12-01', '2026-12-01', '2026-12-01')`,
        [other, aptoAcc, m],
      ),
    ).rejects.toThrow(/Conta não pertence/);
  });
});

describe("fechamento mensal e auditoria", () => {
  it("mês fechado bloqueia alterações; reabrir é exclusivo do admin", async () => {
    const t = await insertTx(VITOR, { competence_date: "2026-11-20", transaction_date: "2026-11-20", paid_date: "2026-11-20", category_id: cat["Mercado"] });
    await as(VITOR, "insert into month_closings (space_id, month, snapshot, closed_by) values ($1, '2026-11-01', '{}', $2)", [space, VITOR]);
    await expect(as(VITOR, "update transactions set amount_cents = 5 where id = $1", [t.id])).rejects.toThrow(/fechado/);
    await expect(insertTx(VITOR, { competence_date: "2026-11-02" })).rejects.toThrow(/fechado/);
    expect(await as(GIULIA, "delete from month_closings where space_id = $1 returning id", [space])).toEqual([]);
    expect((await as(VITOR, "delete from month_closings where space_id = $1 returning id", [space])).length).toBe(1);
    await as(VITOR, "update transactions set amount_cents = 5 where id = $1", [t.id]);
  });
  it("alterações ficam registradas na auditoria", async () => {
    const rows = await as<{ action: string }>(VITOR, "select action from audit_log where table_name = 'transactions' and action = 'update'");
    expect(rows.length).toBeGreaterThan(0);
  });
  it("auditoria não pode ser escrita diretamente", async () => {
    await expect(as(VITOR, "delete from audit_log")).rejects.toThrow(/permission denied/);
  });
});

describe("estorno com rastreabilidade", () => {
  it("estorno é um lançamento negativo vinculado ao original", async () => {
    const orig = await insertTx(VITOR, { category_id: cat["Mercado"], amount_cents: 18590, account_id: aptoAcc });
    await insertTx(VITOR, { category_id: cat["Mercado"], amount_cents: -18590, account_id: aptoAcc, reversal_of: orig.id, description: "Estorno: Mercado" });
    const r = await one<{ total: string }>(VITOR, "select sum(amount_cents)::text as total from transactions where id = $1 or reversal_of = $1", [orig.id]);
    expect(r.total).toBe("0");
    await expect(insertTx(VITOR, { amount_cents: -1 })).rejects.toThrow(/tx_amount_valid/);
  });
});

describe("Fase 3 — metas, assinaturas e comprovantes", () => {
  let poupanca: string;
  let goal: string;
  beforeAll(async () => {
    poupanca = (
      await one<{ id: string }>(VITOR, "insert into accounts (space_id, name, kind, scope) values ($1, 'Caixinha Viagem', 'savings', 'shared') returning id", [space])
    ).id;
    goal = (
      await one<{ id: string }>(
        VITOR,
        "insert into goals (space_id, name, target_cents, monthly_cents, account_id, category_id) values ($1, 'Viagem', 1000000, 80000, $2, $3) returning id",
        [space, poupanca, cat["Viagem"]],
      )
    ).id;
  });

  it("aporte em meta é transferência para a conta da meta", async () => {
    await insertTx(VITOR, { type: "transfer", account_id: aptoAcc, to_account_id: poupanca, goal_id: goal, category_id: cat["Viagem"], amount_cents: 80000 });
    const r = await one<{ n: string }>(GIULIA, "select count(*)::text as n from transactions where goal_id = $1", [goal]);
    expect(r.n).toBe("1");
  });

  it("meta não aceita despesa nem transferência fora da conta da meta", async () => {
    await expect(insertTx(VITOR, { type: "expense", category_id: cat["Mercado"], goal_id: goal, account_id: aptoAcc })).rejects.toThrow(/nunca despesas/);
    await expect(insertTx(VITOR, { type: "transfer", account_id: personalAcc, to_account_id: aptoAcc, goal_id: goal, scope: "personal" })).rejects.toThrow(/conta vinculada/);
  });

  it("meta exige categoria de reserva/meta e conta que não seja cartão", async () => {
    await expect(as(VITOR, "insert into goals (space_id, name, target_cents, category_id) values ($1, 'X', 100, $2)", [space, cat["Mercado"]])).rejects.toThrow(/reserva ou meta/);
    const card = await one<{ id: string }>(VITOR, "insert into accounts (space_id, name, kind, scope, closing_day, due_day) values ($1, 'Cartão', 'credit_card', 'shared', 5, 12) returning id", [space]);
    await expect(as(VITOR, "insert into goals (space_id, name, target_cents, account_id) values ($1, 'X', 100, $2)", [space, card.id])).rejects.toThrow(/não cartão/);
  });

  it("apenas uma reserva de emergência ativa; alvo calculado por meses", async () => {
    await as(VITOR, "insert into goals (space_id, name, kind, emergency_months) values ($1, 'Reserva', 'emergency', 6)", [space]);
    await expect(as(VITOR, "insert into goals (space_id, name, kind, emergency_months) values ($1, 'Reserva 2', 'emergency', 3)", [space])).rejects.toThrow(/duplicate|goals_one_emergency/);
    await expect(as(VITOR, "insert into goals (space_id, name, kind) values ($1, 'Sem alvo', 'goal')", [space])).rejects.toThrow(/goals_target_required/);
  });

  it("meta pessoal da Giulia é invisível para o Vitor sem autorização; leitor não cria metas", async () => {
    await as(GIULIA, "update space_members set share_personal = false where id = $1", [giuliaMember]);
    await as(GIULIA, "insert into goals (space_id, name, target_cents, scope, owner_member_id) values ($1, 'Curso', 50000, 'personal', $2)", [space, giuliaMember]);
    const seen = await as(VITOR, "select id from goals where name = 'Curso'");
    expect(seen).toHaveLength(0);
    await expect(as(MALLORY, "insert into goals (space_id, name, target_cents) values ($1, 'Hack', 100)", [space])).rejects.toThrow(/row-level security/);
  });

  it("assinatura cancelada não pode continuar ativa", async () => {
    await expect(
      as(VITOR, "insert into recurring_rules (space_id, description, type, amount_cents, owner_member_id, responsible_member_id, start_date, is_subscription, active, cancelled_on) values ($1, 'Netflix', 'expense', 4490, $2, $2, '2026-01-15', true, true, '2026-12-01')", [space, vitorMember]),
    ).rejects.toThrow(/recurring_cancel_consistent/);
    const r = await one<{ id: string }>(
      VITOR,
      "insert into recurring_rules (space_id, description, type, amount_cents, owner_member_id, responsible_member_id, start_date, is_subscription) values ($1, 'Netflix', 'expense', 4490, $2, $2, '2026-01-15', true) returning id",
      [space, vitorMember],
    );
    await as(VITOR, "update recurring_rules set active = false, cancelled_on = '2026-12-11' where id = $1", [r.id]);
  });

  it("comprovante só pode apontar para a pasta da própria transação", async () => {
    const t = await insertTx(VITOR, { category_id: cat["Mercado"], account_id: aptoAcc });
    await as(VITOR, "update transactions set receipt_path = $1 where id = $2", [`${space}/${t.id}/nota.pdf`, t.id]);
    await expect(as(VITOR, "update transactions set receipt_path = $1 where id = $2", [`${space}/outra/nota.pdf`, t.id])).rejects.toThrow(/comprovante inválido/);
  });
});

describe("Fase 4 — importação de extratos", () => {
  it("histórico por espaço; impressão digital impede importar a mesma linha duas vezes", async () => {
    const imp = await one<{ id: string }>(VITOR, "insert into imports (space_id, account_id, file_name, format, total_rows) values ($1, $2, 'extrato.csv', 'csv', 2) returning id", [space, aptoAcc]);
    await insertTx(VITOR, { account_id: aptoAcc, category_id: cat["Mercado"], import_id: imp.id, import_fingerprint: "apto|2026-12-05|-1000|mercado" });
    await expect(insertTx(VITOR, { account_id: aptoAcc, category_id: cat["Mercado"], import_id: imp.id, import_fingerprint: "apto|2026-12-05|-1000|mercado" })).rejects.toThrow(/duplicate|transactions_unique_import/);
    // ON CONFLICT DO NOTHING (usado pelo app) ignora a repetida sem erro
    const again = await as(
      VITOR,
      `insert into transactions (space_id, type, status, amount_cents, description, scope, owner_member_id, responsible_member_id, transaction_date, competence_date, paid_date, account_id, import_fingerprint)
       values ($1, 'expense', 'paid', 1000, 'mercado', 'shared', $2, $2, '2026-12-05', '2026-12-05', '2026-12-05', $3, 'apto|2026-12-05|-1000|mercado')
       on conflict (space_id, import_fingerprint) do nothing returning id`,
      [space, vitorMember, aptoAcc],
    );
    expect(again).toEqual([]);
    expect(await as(MALLORY, "select id from imports")).toEqual([]);
    await expect(as(MALLORY, "insert into imports (space_id, file_name, format) values ($1, 'x.csv', 'csv')", [space])).rejects.toThrow(/row-level security/);
  });

  it("lançamento não pode apontar para importação de outro espaço", async () => {
    const other = (await one<{ create_space: string }>(MALLORY, "select create_space('Outro', 'M')")).create_space;
    const imp = await one<{ id: string }>(MALLORY, "insert into imports (space_id, file_name, format) values ($1, 'm.ofx', 'ofx') returning id", [other]);
    await expect(insertTx(VITOR, { account_id: aptoAcc, category_id: cat["Mercado"], import_id: imp.id })).rejects.toThrow(/Importação inválida/);
  });
});

describe("Fase 4 — exclusão da própria conta", () => {
  it("exige confirmação", async () => {
    await expect(as(GIULIA, "select delete_my_account('sim')")).rejects.toThrow(/Confirmação inválida/);
  });

  it("em espaço compartilhado: apaga só os dados pessoais e mantém o histórico compartilhado", async () => {
    const personal = await insertTx(GIULIA, { scope: "personal", owner_member_id: giuliaMember, responsible_member_id: giuliaMember, category_id: cat["Lazer"], account_id: null, description: "pessoal giulia" });
    const shared = await insertTx(GIULIA, { owner_member_id: giuliaMember, responsible_member_id: giuliaMember, category_id: cat["Mercado"], account_id: aptoAcc, description: "mercado giulia" });
    const preview = await one<{ account_deletion_preview: { spaces_deleted: string[]; spaces_left: string[]; personal_transactions: number } }>(GIULIA, "select account_deletion_preview()");
    expect(preview.account_deletion_preview.spaces_left).toEqual(["Casa"]);
    expect(preview.account_deletion_preview.spaces_deleted).toEqual([]);
    expect(Number(preview.account_deletion_preview.personal_transactions)).toBeGreaterThanOrEqual(1);

    await as(GIULIA, "select delete_my_account('EXCLUIR')");
    expect(await as(null, "select id from auth.users where id = $1", [GIULIA])).toEqual([]);
    expect(await as(null, "select id from transactions where id = $1", [personal.id])).toEqual([]);
    expect(await as(null, "select id from audit_log where row_id = $1", [personal.id])).toEqual([]);
    expect((await as(VITOR, "select id from transactions where id = $1", [shared.id])).length).toBe(1);
    const m = await one<{ user_id: string | null; email: string | null }>(VITOR, "select user_id, email from space_members where id = $1", [giuliaMember]);
    expect(m).toEqual({ user_id: null, email: null });
    expect((await one<{ role: string }>(VITOR, "select role from space_members where id = $1", [vitorMember])).role).toBe("owner");
  });

  it("única pessoa com login: o espaço inteiro é apagado, mesmo com mês fechado", async () => {
    const other = (await one<{ id: string }>(MALLORY, "select id from spaces where name = 'Outro'")).id;
    const mm = (await one<{ id: string }>(MALLORY, "select my_member_id($1) as id", [other])).id;
    const acc = await one<{ id: string }>(MALLORY, "insert into accounts (space_id, name, scope, owner_member_id) values ($1, 'Conta', 'personal', $2) returning id", [other, mm]);
    await as(
      MALLORY,
      "insert into transactions (space_id, type, status, amount_cents, description, scope, owner_member_id, responsible_member_id, transaction_date, competence_date, paid_date, account_id) values ($1, 'expense', 'paid', 500, 'x', 'personal', $2, $2, '2026-10-05', '2026-10-05', '2026-10-05', $3)",
      [other, mm, acc.id],
    );
    await as(MALLORY, "insert into month_closings (space_id, month, snapshot) values ($1, '2026-10-01', '{}')", [other]);
    await as(MALLORY, "select delete_my_account('EXCLUIR')");
    expect(await as(null, "select id from spaces where id = $1", [other])).toEqual([]);
    expect(await as(null, "select id from transactions where space_id = $1", [other])).toEqual([]);
    expect(await as(null, "select id from auth.users where id = $1", [MALLORY])).toEqual([]);
    // a trava de mês fechado continua valendo fora da exclusão
    expect(await as(null, "select current_setting('app.deleting_account', true) as v")).toEqual([{ v: "" }]);
  });
});
