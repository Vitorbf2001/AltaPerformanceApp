-- =====================================================================
-- Finance Hub — Fase 3: assinaturas, metas/reservas e comprovantes
-- =====================================================================

-- ---------- Assinaturas ----------------------------------------------
-- Assinaturas são recorrências marcadas: reaproveitam geração de obrigações,
-- histórico de reajustes e prevenção de duplicidade. O caixa reflete a cobrança
-- apenas no mês em que ocorre; o equivalente mensal é só para análise.
alter table public.recurring_rules
  add column is_subscription boolean not null default false,
  add column cancelled_on date,
  add column cancel_reason text check (char_length(cancel_reason) <= 200),
  add constraint recurring_cancel_consistent check (cancelled_on is null or not active);

-- ---------- Metas e reservas -----------------------------------------
create type public.goal_kind as enum ('goal', 'emergency');

create table public.goals (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references public.spaces (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  kind public.goal_kind not null default 'goal',
  -- Valor desejado. Para a reserva de emergência pode ficar nulo: é calculado
  -- como emergency_months × despesas essenciais mensais.
  target_cents bigint check (target_cents is null or target_cents > 0),
  emergency_months numeric(4, 1) check (emergency_months is null or emergency_months between 1 and 24),
  initial_cents bigint not null default 0 check (initial_cents >= 0),
  monthly_cents bigint not null default 0 check (monthly_cents >= 0),
  deadline date,
  -- Conta onde o dinheiro da meta fica guardado. Aportes = transferências PARA ela;
  -- retiradas = transferências DELA. Nunca consumo.
  account_id uuid references public.accounts (id) on delete set null,
  category_id uuid references public.categories (id) on delete set null,
  scope public.scope_t not null default 'shared',
  owner_member_id uuid references public.space_members (id) on delete restrict,
  responsible_member_ids uuid[] not null default '{}',
  color text not null default '#0891b2',
  notes text check (char_length(notes) <= 500),
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint goals_personal_has_owner check (scope = 'shared' or owner_member_id is not null),
  constraint goals_target_required check (kind = 'emergency' or target_cents is not null),
  constraint goals_emergency_months check (kind = 'goal' or target_cents is not null or emergency_months is not null)
);
create index goals_space_idx on public.goals (space_id);
-- No máximo uma reserva de emergência ativa por espaço.
create unique index goals_one_emergency on public.goals (space_id) where kind = 'emergency' and not archived;
create trigger goals_touch before update on public.goals
  for each row execute function public.touch_updated_at();
create trigger goals_audit after insert or update or delete on public.goals
  for each row execute function public.audit_row();

create or replace function public.validate_goal() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_kind category_kind;
begin
  if new.account_id is not null and not exists (
    select 1 from accounts where id = new.account_id and space_id = new.space_id and kind <> 'credit_card') then
    raise exception 'A conta da meta deve ser uma conta (não cartão) deste espaço.';
  end if;
  if new.category_id is not null then
    select kind into v_kind from categories where id = new.category_id and space_id = new.space_id;
    if v_kind is null or v_kind not in ('reserve', 'goal') then
      raise exception 'A categoria da meta deve ser de reserva ou meta.';
    end if;
  end if;
  if new.owner_member_id is not null and not exists (
    select 1 from space_members where id = new.owner_member_id and space_id = new.space_id) then
    raise exception 'Responsável não pertence a este espaço.';
  end if;
  if exists (select 1 from unnest(new.responsible_member_ids) r(id)
             where not exists (select 1 from space_members m where m.id = r.id and m.space_id = new.space_id)) then
    raise exception 'Responsável não pertence a este espaço.';
  end if;
  return new;
end $$;
create trigger goals_validate before insert or update on public.goals
  for each row execute function public.validate_goal();

alter table public.goals enable row level security;
create policy goals_select on public.goals for select to authenticated
  using (scope = 'shared' and public.is_member(space_id) or public.can_view_owned(space_id, owner_member_id));
create policy goals_write on public.goals for all to authenticated
  using (case when scope = 'shared' then public.can_write(space_id) else public.can_edit_owned(space_id, owner_member_id) end)
  with check (case when scope = 'shared' then public.can_write(space_id) else public.can_edit_owned(space_id, owner_member_id) end);

-- Movimentos de metas: transações (transferências) vinculadas.
alter table public.transactions add column goal_id uuid references public.goals (id) on delete set null;
create index transactions_goal_idx on public.transactions (goal_id);

-- ---------- Validação de transações (substitui a da Fase 1) -----------
-- Acrescenta: vínculo com metas e caminho do comprovante.
create or replace function public.validate_transaction() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_kind category_kind;
  v_goal_account uuid;
begin
  if new.category_id is not null then
    select kind into v_kind from categories where id = new.category_id and space_id = new.space_id;
    if v_kind is null then raise exception 'Categoria não pertence a este espaço.'; end if;
    if new.type = 'income' and v_kind <> 'income' then
      raise exception 'Receitas exigem categoria do tipo receita.';
    elsif new.type = 'expense' and v_kind <> 'expense' then
      raise exception 'Despesas exigem categoria de consumo (aportes em reserva/metas devem ser transferências).';
    elsif new.type = 'transfer' and v_kind not in ('reserve', 'goal', 'transfer') then
      raise exception 'Transferências só aceitam categorias de reserva, meta ou transferência interna.';
    end if;
  end if;
  if new.subcategory_id is not null and not exists (
    select 1 from categories where id = new.subcategory_id and parent_id = new.category_id) then
    raise exception 'Subcategoria inválida.';
  end if;
  if new.account_id is not null and not exists (select 1 from accounts where id = new.account_id and space_id = new.space_id) then
    raise exception 'Conta não pertence a este espaço.';
  end if;
  if new.to_account_id is not null and not exists (select 1 from accounts where id = new.to_account_id and space_id = new.space_id) then
    raise exception 'Conta de destino não pertence a este espaço.';
  end if;
  if not exists (select 1 from space_members where id = new.owner_member_id and space_id = new.space_id)
     or not exists (select 1 from space_members where id = new.responsible_member_id and space_id = new.space_id) then
    raise exception 'Responsável não pertence a este espaço.';
  end if;
  -- Metas: só transferências que entram ou saem da conta da meta.
  if new.goal_id is not null then
    select account_id into v_goal_account from goals where id = new.goal_id and space_id = new.space_id;
    if not found then raise exception 'Meta não pertence a este espaço.'; end if;
    if new.type <> 'transfer' then
      raise exception 'Aportes e retiradas de metas são transferências, nunca despesas ou receitas.';
    end if;
    if v_goal_account is null or (new.to_account_id is distinct from v_goal_account and new.account_id is distinct from v_goal_account) then
      raise exception 'O aporte/retirada precisa entrar ou sair da conta vinculada à meta.';
    end if;
  end if;
  -- Comprovante: precisa estar na pasta da própria transação (<espaço>/<transação>/...).
  if new.receipt_path is not null and new.receipt_path not like new.space_id::text || '/' || new.id::text || '/%' then
    raise exception 'Caminho de comprovante inválido.';
  end if;
  if new.status <> 'paid' then new.paid_date := null; end if;
  new.updated_by := auth.uid();
  return new;
end $$;

-- ---------- Grants ---------------------------------------------------
revoke all on public.goals from anon;
grant select, insert, update, delete on public.goals to authenticated;
revoke execute on function public.validate_goal() from public, anon;
