-- =====================================================================
-- Finance Hub — esquema inicial (Fases 1 e 2)
-- Dinheiro: SEMPRE em centavos inteiros (bigint). Datas financeiras: date.
-- Segurança: RLS habilitado em todas as tabelas de dados.
-- =====================================================================

-- ---------- Tipos ----------------------------------------------------
create type public.member_role as enum ('owner', 'editor', 'viewer');
create type public.scope_t as enum ('personal', 'shared');
create type public.tx_type as enum ('income', 'expense', 'transfer', 'adjustment');
-- "vencido" é derivado (pendente/previsto com vencimento passado), não armazenado.
create type public.tx_status as enum ('planned', 'pending', 'paid', 'cancelled');
create type public.account_kind as enum ('checking', 'savings', 'cash', 'investment', 'credit_card', 'other');
create type public.category_kind as enum ('income', 'expense', 'reserve', 'goal', 'transfer');
create type public.category_nature as enum ('fixed', 'variable');
create type public.split_method as enum ('equal', 'income_proportional', 'custom_percent', 'fixed_amount');
create type public.frequency_t as enum ('weekly', 'monthly', 'bimonthly', 'quarterly', 'semiannual', 'yearly');
create type public.plan_section as enum ('expenses', 'distribution');
create type public.invite_status as enum ('pending', 'accepted', 'revoked');
create type public.payment_method as enum ('pix', 'debit', 'credit', 'cash', 'boleto', 'transfer', 'auto_debit', 'other');

-- ---------- Utilitários ----------------------------------------------
create or replace function public.touch_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

create or replace function public.random_token() returns text
language sql volatile as $$
  select replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '')
$$;

-- ---------- Perfis ----------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default '' check (char_length(display_name) <= 80),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger profiles_touch before update on public.profiles
  for each row execute function public.touch_updated_at();

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'display_name', split_part(new.email, '@', 1)))
  on conflict (id) do nothing;
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- Espaços e membros ----------------------------------------
create table public.spaces (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 80),
  created_by uuid not null references auth.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger spaces_touch before update on public.spaces
  for each row execute function public.touch_updated_at();

-- Uma "pessoa" do espaço. Pode existir antes de ter login (user_id nulo) para que o
-- planejamento seja montado antes do convite ser aceito.
create table public.space_members (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references public.spaces (id) on delete cascade,
  user_id uuid references auth.users (id) on delete set null,
  display_name text not null check (char_length(display_name) between 1 and 60),
  email text check (email is null or email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  role public.member_role not null default 'editor',
  -- Autoriza os demais membros a VER os lançamentos pessoais desta pessoa.
  share_personal boolean not null default false,
  color text not null default '#0f766e',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (space_id, user_id)
);
create index space_members_user_idx on public.space_members (user_id);
create trigger space_members_touch before update on public.space_members
  for each row execute function public.touch_updated_at();

create table public.space_invites (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references public.spaces (id) on delete cascade,
  member_id uuid not null references public.space_members (id) on delete cascade,
  email text not null check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  role public.member_role not null default 'editor' check (role <> 'owner'),
  token text not null unique default public.random_token(),
  status public.invite_status not null default 'pending',
  invited_by uuid not null references auth.users (id),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '14 days',
  accepted_at timestamptz
);
create index space_invites_space_idx on public.space_invites (space_id);

-- ---------- Funções de autorização (usadas pelas políticas RLS) -------
-- security definer evita recursão de RLS em space_members.
create or replace function public.is_member(p_space uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from space_members where space_id = p_space and user_id = auth.uid())
$$;

create or replace function public.can_write(p_space uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from space_members
                 where space_id = p_space and user_id = auth.uid() and role in ('owner', 'editor'))
$$;

create or replace function public.is_admin(p_space uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from space_members
                 where space_id = p_space and user_id = auth.uid() and role = 'owner')
$$;

create or replace function public.my_member_id(p_space uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select id from space_members where space_id = p_space and user_id = auth.uid()
$$;

-- Pode VER dados pessoais de um membro? Próprio usuário; membro que compartilhou;
-- ou administrador, quando a pessoa ainda não tem login (dados mantidos por ele).
create or replace function public.can_view_owned(p_space uuid, p_owner uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_member(p_space) and (
    p_owner is null or exists (
      select 1 from space_members m
      where m.id = p_owner and m.space_id = p_space
        and (m.user_id = auth.uid() or m.share_personal or (m.user_id is null and public.is_admin(p_space)))
    ))
$$;

-- Pode EDITAR dados pessoais de um membro? Apenas o próprio (ou admin para pessoa sem login).
create or replace function public.can_edit_owned(p_space uuid, p_owner uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.can_write(p_space) and (
    p_owner is null or exists (
      select 1 from space_members m
      where m.id = p_owner and m.space_id = p_space
        and (m.user_id = auth.uid() or (m.user_id is null and public.is_admin(p_space)))
    ))
$$;

-- ---------- Contas ---------------------------------------------------
create table public.accounts (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references public.spaces (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  institution text check (char_length(institution) <= 60),
  kind public.account_kind not null default 'checking',
  scope public.scope_t not null default 'personal',
  owner_member_id uuid references public.space_members (id) on delete restrict,
  purpose text check (char_length(purpose) <= 200),
  initial_balance_cents bigint not null default 0,
  initial_balance_date date not null default current_date,
  credit_limit_cents bigint check (credit_limit_cents is null or credit_limit_cents >= 0),
  closing_day smallint check (closing_day between 1 and 31),
  due_day smallint check (due_day between 1 and 31),
  color text not null default '#64748b',
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint accounts_personal_has_owner check (scope = 'shared' or owner_member_id is not null),
  constraint accounts_card_fields check (kind <> 'credit_card' or (closing_day is not null and due_day is not null))
);
create index accounts_space_idx on public.accounts (space_id);
create trigger accounts_touch before update on public.accounts
  for each row execute function public.touch_updated_at();

-- ---------- Categorias -----------------------------------------------
create table public.categories (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references public.spaces (id) on delete cascade,
  parent_id uuid references public.categories (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  kind public.category_kind not null,
  nature public.category_nature not null default 'variable',
  essential boolean not null default false,
  color text not null default '#64748b',
  icon text not null default 'circle',
  sort_order int not null default 0,
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index categories_unique_name
  on public.categories (space_id, coalesce(parent_id, '00000000-0000-0000-0000-000000000000'::uuid), lower(name));
create trigger categories_touch before update on public.categories
  for each row execute function public.touch_updated_at();

-- ---------- Recorrências ---------------------------------------------
create table public.recurring_rules (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references public.spaces (id) on delete cascade,
  description text not null check (char_length(description) between 1 and 120),
  type public.tx_type not null check (type in ('income', 'expense', 'transfer')),
  amount_cents bigint not null check (amount_cents > 0),
  is_variable boolean not null default false,
  category_id uuid references public.categories (id) on delete set null,
  account_id uuid references public.accounts (id) on delete set null,
  to_account_id uuid references public.accounts (id) on delete set null,
  scope public.scope_t not null default 'shared',
  owner_member_id uuid not null references public.space_members (id) on delete restrict,
  responsible_member_id uuid not null references public.space_members (id) on delete restrict,
  payment_method public.payment_method,
  frequency public.frequency_t not null default 'monthly',
  day_of_month smallint check (day_of_month between 1 and 31),
  start_date date not null,
  end_date date,
  autopay boolean not null default false,
  alert_days_before smallint not null default 3 check (alert_days_before between 0 and 60),
  adjustment_note text check (char_length(adjustment_note) <= 200),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_date is null or end_date >= start_date),
  check (type <> 'transfer' or (account_id is not null and to_account_id is not null))
);
create index recurring_rules_space_idx on public.recurring_rules (space_id);
create trigger recurring_rules_touch before update on public.recurring_rules
  for each row execute function public.touch_updated_at();

-- Histórico de valores (reajustes) — o valor vigente é o de maior effective_from <= data.
create table public.recurring_rule_amounts (
  id uuid primary key default gen_random_uuid(),
  rule_id uuid not null references public.recurring_rules (id) on delete cascade,
  space_id uuid not null references public.spaces (id) on delete cascade,
  effective_from date not null,
  amount_cents bigint not null check (amount_cents > 0),
  note text check (char_length(note) <= 200),
  created_at timestamptz not null default now(),
  unique (rule_id, effective_from)
);

-- ---------- Transações -----------------------------------------------
create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references public.spaces (id) on delete cascade,
  type public.tx_type not null,
  status public.tx_status not null default 'paid',
  amount_cents bigint not null,
  description text not null check (char_length(description) between 1 and 140),
  category_id uuid references public.categories (id) on delete set null,
  subcategory_id uuid references public.categories (id) on delete set null,
  account_id uuid references public.accounts (id) on delete restrict,
  to_account_id uuid references public.accounts (id) on delete restrict,
  scope public.scope_t not null default 'personal',
  owner_member_id uuid not null references public.space_members (id) on delete restrict,
  responsible_member_id uuid not null references public.space_members (id) on delete restrict,
  payment_method public.payment_method,
  transaction_date date not null,
  competence_date date not null,
  due_date date,
  paid_date date,
  notes text check (char_length(notes) <= 1000),
  tags text[] not null default '{}',
  receipt_path text,
  recurring_rule_id uuid references public.recurring_rules (id) on delete set null,
  occurrence_date date,
  installment_group_id uuid,
  installment_number smallint,
  installment_total smallint,
  reversal_of uuid references public.transactions (id) on delete set null,
  import_fingerprint text,
  created_by uuid references auth.users (id) default auth.uid(),
  updated_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Valores: positivos; podem ser negativos apenas ajustes e estornos (reversal_of), nunca zero.
  constraint tx_amount_valid check (amount_cents <> 0 and (type = 'adjustment' or amount_cents > 0 or reversal_of is not null)),
  constraint tx_transfer_accounts check (
    (type = 'transfer' and account_id is not null and to_account_id is not null and account_id <> to_account_id)
    or (type <> 'transfer' and to_account_id is null)),
  constraint tx_paid_has_date check (status <> 'paid' or paid_date is not null),
  constraint tx_installments check (
    (installment_group_id is null and installment_number is null and installment_total is null)
    or (installment_group_id is not null and installment_number between 1 and installment_total
        and installment_total between 1 and 120)),
  constraint tx_recurring_occurrence check (recurring_rule_id is null or occurrence_date is not null),
  constraint tx_tags_limit check (cardinality(tags) <= 20)
);
create index transactions_space_competence_idx on public.transactions (space_id, competence_date);
create index transactions_space_due_idx on public.transactions (space_id, due_date);
create index transactions_account_idx on public.transactions (account_id);
create index transactions_to_account_idx on public.transactions (to_account_id);
create index transactions_installment_idx on public.transactions (installment_group_id);
-- Impede gerar duas vezes a mesma ocorrência de uma recorrência (NULLs não conflitam).
alter table public.transactions add constraint transactions_unique_occurrence unique (recurring_rule_id, occurrence_date);
-- Impede importar duas vezes a mesma linha de extrato.
alter table public.transactions add constraint transactions_unique_import unique (space_id, import_fingerprint);
create trigger transactions_touch before update on public.transactions
  for each row execute function public.touch_updated_at();

-- Consistência: todas as referências do mesmo espaço e categoria compatível com o tipo.
create or replace function public.validate_transaction() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_kind category_kind;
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
  if new.status <> 'paid' then new.paid_date := null; end if;
  new.updated_by := auth.uid();
  return new;
end $$;
create trigger transactions_validate before insert or update on public.transactions
  for each row execute function public.validate_transaction();

-- ---------- Planejamento ---------------------------------------------
-- Renda líquida planejada por pessoa, com histórico (effective_from = 1º dia do mês).
create table public.member_incomes (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references public.spaces (id) on delete cascade,
  member_id uuid not null references public.space_members (id) on delete cascade,
  effective_from date not null check (extract(day from effective_from) = 1),
  amount_cents bigint not null check (amount_cents >= 0),
  created_at timestamptz not null default now(),
  unique (member_id, effective_from)
);

-- Regra de divisão das despesas compartilhadas, com histórico.
-- params: custom_percent => {member_id: pontos-base (5000 = 50%)}; fixed_amount => {member_id: centavos}
create table public.split_rules (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references public.spaces (id) on delete cascade,
  method public.split_method not null,
  params jsonb not null default '{}'::jsonb check (jsonb_typeof(params) = 'object'),
  effective_from date not null check (extract(day from effective_from) = 1),
  created_at timestamptz not null default now(),
  unique (space_id, effective_from)
);

create table public.budget_items (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references public.spaces (id) on delete cascade,
  month date not null check (extract(day from month) = 1),
  category_id uuid not null references public.categories (id) on delete cascade,
  planned_cents bigint not null check (planned_cents >= 0),
  section public.plan_section not null default 'expenses',
  sort_order int not null default 0,
  notes text check (char_length(notes) <= 200),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (space_id, month, category_id)
);
create trigger budget_items_touch before update on public.budget_items
  for each row execute function public.touch_updated_at();

-- Fechamento mensal: congela a regra de divisão, rendas e totais do mês.
create table public.month_closings (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references public.spaces (id) on delete cascade,
  month date not null check (extract(day from month) = 1),
  snapshot jsonb not null,
  closed_by uuid not null references auth.users (id) default auth.uid(),
  closed_at timestamptz not null default now(),
  unique (space_id, month)
);

-- Lançamentos de meses fechados não podem ser alterados; correções entram como ajuste/estorno
-- em um mês aberto (rastreabilidade). Para corrigir, um administrador reabre o mês.
create or replace function public.guard_closed_month() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  r record;
begin
  for r in select * from (values (case when tg_op <> 'INSERT' then old.space_id end, case when tg_op <> 'INSERT' then old.competence_date end),
                                 (case when tg_op <> 'DELETE' then new.space_id end, case when tg_op <> 'DELETE' then new.competence_date end)) v(space_id, d)
  loop
    if r.space_id is not null and exists (
      select 1 from month_closings where space_id = r.space_id and month = date_trunc('month', r.d)::date) then
      raise exception 'O mês % está fechado. Reabra o mês ou registre um ajuste em um mês aberto.', to_char(r.d, 'MM/YYYY');
    end if;
  end loop;
  return coalesce(new, old);
end $$;
create trigger transactions_guard_closed before insert or update or delete on public.transactions
  for each row execute function public.guard_closed_month();

-- ---------- Auditoria ------------------------------------------------
create table public.audit_log (
  id bigint generated always as identity primary key,
  space_id uuid not null references public.spaces (id) on delete cascade,
  table_name text not null,
  row_id uuid not null,
  action text not null,
  old_data jsonb,
  new_data jsonb,
  actor uuid default auth.uid(),
  at timestamptz not null default now()
);
create index audit_log_space_idx on public.audit_log (space_id, at desc);

create or replace function public.audit_row() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_old jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  v_new jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
begin
  if tg_op = 'UPDATE' and (v_old - 'updated_at' - 'updated_by') = (v_new - 'updated_at' - 'updated_by') then
    return new;
  end if;
  insert into audit_log (space_id, table_name, row_id, action, old_data, new_data)
  values (coalesce(v_new ->> 'space_id', v_old ->> 'space_id')::uuid, tg_table_name,
          coalesce(v_new ->> 'id', v_old ->> 'id')::uuid, lower(tg_op), v_old, v_new);
  return coalesce(new, old);
end $$;

do $$
declare t text;
begin
  foreach t in array array['transactions', 'accounts', 'categories', 'recurring_rules', 'budget_items',
                           'member_incomes', 'split_rules', 'month_closings', 'space_members']
  loop
    execute format('create trigger %I_audit after insert or update or delete on public.%I
                    for each row execute function public.audit_row()', t, t);
  end loop;
end $$;

-- ---------- Proteção de papéis ---------------------------------------
-- Não-administradores só podem alterar o próprio nome/cor/compartilhamento.
create or replace function public.guard_member_update() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  -- operações internas (service role / accept_invite)
  if auth.uid() is null or current_setting('app.internal_member_update', true) = 'on' then return new; end if;
  if not public.is_admin(new.space_id) then
    if old.user_id is distinct from auth.uid() then
      raise exception 'Sem permissão para alterar outra pessoa.';
    end if;
    if new.role <> old.role or new.user_id is distinct from old.user_id or new.space_id <> old.space_id then
      raise exception 'Somente administradores alteram papéis e vínculos.';
    end if;
  elsif old.user_id = auth.uid() and new.role <> 'owner' and not exists (
    select 1 from space_members where space_id = new.space_id and role = 'owner' and id <> new.id and user_id is not null) then
    raise exception 'O espaço precisa de ao menos um administrador.';
  end if;
  return new;
end $$;
create trigger space_members_guard before update on public.space_members
  for each row execute function public.guard_member_update();

-- ---------- RLS ------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.spaces enable row level security;
alter table public.space_members enable row level security;
alter table public.space_invites enable row level security;
alter table public.accounts enable row level security;
alter table public.categories enable row level security;
alter table public.recurring_rules enable row level security;
alter table public.recurring_rule_amounts enable row level security;
alter table public.transactions enable row level security;
alter table public.member_incomes enable row level security;
alter table public.split_rules enable row level security;
alter table public.budget_items enable row level security;
alter table public.month_closings enable row level security;
alter table public.audit_log enable row level security;

-- profiles: o próprio usuário e quem divide um espaço com ele
create policy profiles_select on public.profiles for select to authenticated using (
  id = auth.uid() or exists (
    select 1 from space_members a join space_members b on a.space_id = b.space_id
    where a.user_id = auth.uid() and b.user_id = profiles.id));
create policy profiles_update on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- spaces (criação apenas via create_space)
create policy spaces_select on public.spaces for select to authenticated using (public.is_member(id));
create policy spaces_update on public.spaces for update to authenticated
  using (public.is_admin(id)) with check (public.is_admin(id));
create policy spaces_delete on public.spaces for delete to authenticated using (public.is_admin(id));

-- membros
create policy members_select on public.space_members for select to authenticated using (public.is_member(space_id));
create policy members_insert on public.space_members for insert to authenticated
  with check (public.is_admin(space_id) and user_id is null);
create policy members_update on public.space_members for update to authenticated
  using (public.is_admin(space_id) or user_id = auth.uid())
  with check (public.is_admin(space_id) or user_id = auth.uid());
create policy members_delete on public.space_members for delete to authenticated
  using (public.is_admin(space_id) and user_id is distinct from auth.uid());

-- convites: somente administradores
create policy invites_all on public.space_invites for all to authenticated
  using (public.is_admin(space_id)) with check (public.is_admin(space_id) and invited_by = auth.uid());

-- contas: compartilhadas para todos os membros; pessoais conforme autorização
create policy accounts_select on public.accounts for select to authenticated
  using (scope = 'shared' and public.is_member(space_id) or public.can_view_owned(space_id, owner_member_id));
create policy accounts_insert on public.accounts for insert to authenticated
  with check (case when scope = 'shared' then public.can_write(space_id) else public.can_edit_owned(space_id, owner_member_id) end);
create policy accounts_update on public.accounts for update to authenticated
  using (case when scope = 'shared' then public.can_write(space_id) else public.can_edit_owned(space_id, owner_member_id) end)
  with check (case when scope = 'shared' then public.can_write(space_id) else public.can_edit_owned(space_id, owner_member_id) end);
create policy accounts_delete on public.accounts for delete to authenticated
  using (case when scope = 'shared' then public.is_admin(space_id) else public.can_edit_owned(space_id, owner_member_id) end);

-- transações: mesma regra; compartilhadas editáveis por quem pode escrever
create policy tx_select on public.transactions for select to authenticated
  using (scope = 'shared' and public.is_member(space_id) or public.can_view_owned(space_id, owner_member_id));
create policy tx_insert on public.transactions for insert to authenticated
  with check (case when scope = 'shared' then public.can_write(space_id) else public.can_edit_owned(space_id, owner_member_id) end);
create policy tx_update on public.transactions for update to authenticated
  using (case when scope = 'shared' then public.can_write(space_id) else public.can_edit_owned(space_id, owner_member_id) end)
  with check (case when scope = 'shared' then public.can_write(space_id) else public.can_edit_owned(space_id, owner_member_id) end);
create policy tx_delete on public.transactions for delete to authenticated
  using (case when scope = 'shared' then public.can_write(space_id) else public.can_edit_owned(space_id, owner_member_id) end);

create policy rules_select on public.recurring_rules for select to authenticated
  using (scope = 'shared' and public.is_member(space_id) or public.can_view_owned(space_id, owner_member_id));
create policy rules_write on public.recurring_rules for all to authenticated
  using (case when scope = 'shared' then public.can_write(space_id) else public.can_edit_owned(space_id, owner_member_id) end)
  with check (case when scope = 'shared' then public.can_write(space_id) else public.can_edit_owned(space_id, owner_member_id) end);

create policy rule_amounts_select on public.recurring_rule_amounts for select to authenticated
  using (exists (select 1 from recurring_rules r where r.id = rule_id));
create policy rule_amounts_write on public.recurring_rule_amounts for all to authenticated
  using (public.can_write(space_id) and exists (select 1 from recurring_rules r where r.id = rule_id))
  with check (public.can_write(space_id) and exists (select 1 from recurring_rules r where r.id = rule_id and r.space_id = recurring_rule_amounts.space_id));

-- tabelas de planejamento do espaço: leitura por membros, escrita por editores
do $$
declare t text;
begin
  foreach t in array array['categories', 'member_incomes', 'split_rules', 'budget_items']
  loop
    execute format('create policy %I_select on public.%I for select to authenticated using (public.is_member(space_id))', t, t);
    execute format('create policy %I_insert on public.%I for insert to authenticated with check (public.can_write(space_id))', t, t);
    execute format('create policy %I_update on public.%I for update to authenticated using (public.can_write(space_id)) with check (public.can_write(space_id))', t, t);
    execute format('create policy %I_delete on public.%I for delete to authenticated using (public.can_write(space_id))', t, t);
  end loop;
end $$;

create policy closings_select on public.month_closings for select to authenticated using (public.is_member(space_id));
create policy closings_insert on public.month_closings for insert to authenticated
  with check (public.can_write(space_id) and closed_by = auth.uid());
-- reabrir mês: somente administrador
create policy closings_delete on public.month_closings for delete to authenticated using (public.is_admin(space_id));

-- auditoria: leitura por membros (dados pessoais de terceiros filtrados), sem escrita direta
create policy audit_select on public.audit_log for select to authenticated using (
  public.is_member(space_id) and (
    coalesce(new_data, old_data) ->> 'scope' is distinct from 'personal'
    or public.can_view_owned(space_id, (coalesce(new_data, old_data) ->> 'owner_member_id')::uuid)));

-- ---------- Funções RPC ----------------------------------------------
-- Cria um espaço, adiciona o usuário como administrador e semeia categorias padrão.
create or replace function public.create_space(p_name text, p_display_name text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_space uuid;
  v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'Não autenticado.'; end if;
  insert into spaces (name, created_by) values (trim(p_name), v_uid) returning id into v_space;
  insert into space_members (space_id, user_id, display_name, role, email)
  values (v_space, v_uid, trim(p_display_name), 'owner', (select email from auth.users where id = v_uid));

  insert into categories (space_id, name, kind, nature, essential, icon, color, sort_order) values
    (v_space, 'Salário', 'income', 'fixed', false, 'wallet', '#16a34a', 1),
    (v_space, 'Outras receitas', 'income', 'variable', false, 'plus-circle', '#22c55e', 2),
    (v_space, 'Financiamento imobiliário', 'expense', 'fixed', true, 'home', '#0f766e', 10),
    (v_space, 'Condomínio', 'expense', 'fixed', true, 'building', '#0e7490', 11),
    (v_space, 'Mercado', 'expense', 'variable', true, 'shopping-cart', '#65a30d', 12),
    (v_space, 'Carro', 'expense', 'variable', true, 'car', '#2563eb', 13),
    (v_space, 'Energia elétrica', 'expense', 'variable', true, 'zap', '#ca8a04', 14),
    (v_space, 'Internet', 'expense', 'fixed', true, 'wifi', '#7c3aed', 15),
    (v_space, 'IPTU', 'expense', 'fixed', true, 'landmark', '#9333ea', 16),
    (v_space, 'Saúde', 'expense', 'variable', true, 'heart-pulse', '#dc2626', 17),
    (v_space, 'Assinaturas', 'expense', 'fixed', false, 'repeat', '#4f46e5', 18),
    (v_space, 'Lazer', 'expense', 'variable', false, 'party-popper', '#db2777', 19),
    (v_space, 'Diversos', 'expense', 'variable', false, 'shapes', '#64748b', 20),
    (v_space, 'Reserva de emergência', 'reserve', 'fixed', false, 'shield', '#16a34a', 30),
    (v_space, 'Imprevistos extras', 'reserve', 'variable', false, 'life-buoy', '#ea580c', 31),
    (v_space, 'Viagem', 'goal', 'fixed', false, 'plane', '#0891b2', 32),
    (v_space, 'Transferência interna', 'transfer', 'variable', false, 'arrow-left-right', '#94a3b8', 40),
    (v_space, 'Pagamento de fatura', 'transfer', 'variable', false, 'credit-card', '#94a3b8', 41);

  insert into split_rules (space_id, method, effective_from)
  values (v_space, 'income_proportional', date_trunc('month', current_date)::date);
  return v_space;
end $$;

-- Carrega o planejamento de exemplo (editável) no mês informado. Idempotente.
-- Valores: renda 5.449,00; despesas 3.229,75; distribuição 2.219,25.
create or replace function public.seed_example_plan(p_space uuid, p_month date, p_partner_name text default 'Giulia')
returns void language plpgsql security definer set search_path = public as $$
declare
  v_month date := date_trunc('month', p_month)::date;
  v_me uuid;
  v_partner uuid;
  v_apto uuid;
begin
  if not public.is_admin(p_space) then raise exception 'Somente administradores.'; end if;
  v_me := public.my_member_id(p_space);
  select id into v_partner from space_members where space_id = p_space and id <> v_me order by created_at limit 1;
  if v_partner is null then
    insert into space_members (space_id, display_name, role) values (p_space, coalesce(nullif(trim(p_partner_name), ''), 'Giulia'), 'editor')
    returning id into v_partner;
  end if;
  insert into member_incomes (space_id, member_id, effective_from, amount_cents) values
    (p_space, v_me, v_month, 264900), (p_space, v_partner, v_month, 280000)
  on conflict (member_id, effective_from) do nothing;

  insert into budget_items (space_id, month, category_id, planned_cents, section, sort_order)
  select p_space, v_month, c.id, v.cents, v.section::plan_section, v.ord
  from (values ('Financiamento imobiliário', 90000, 'expenses', 1), ('Condomínio', 49975, 'expenses', 2),
               ('Mercado', 60000, 'expenses', 3), ('Carro', 60000, 'expenses', 4),
               ('Energia elétrica', 15000, 'expenses', 5), ('Internet', 12000, 'expenses', 6),
               ('IPTU', 6000, 'expenses', 7), ('Diversos', 30000, 'expenses', 8),
               ('Viagem', 80000, 'distribution', 9), ('Reserva de emergência', 80000, 'distribution', 10),
               ('Lazer', 50000, 'distribution', 11), ('Imprevistos extras', 11925, 'distribution', 12)) v(name, cents, section, ord)
  join categories c on c.space_id = p_space and c.parent_id is null and lower(c.name) = lower(v.name)
  on conflict (space_id, month, category_id) do nothing;

  if not exists (select 1 from accounts where space_id = p_space and name = 'Nubank — Apartamento') then
    insert into accounts (space_id, name, institution, kind, scope, purpose, initial_balance_cents, initial_balance_date)
    values (p_space, 'Nubank — Apartamento', 'Nubank', 'checking', 'shared',
            'Financiamento e condomínio. Recebe transferências mensais de cada pessoa.', 0, v_month)
    returning id into v_apto;
  end if;
end $$;

-- Dados públicos mínimos de um convite (para a tela de aceite).
create or replace function public.get_invite(p_token text)
returns table (space_name text, member_name text, email text, status invite_status, expired boolean)
language sql stable security definer set search_path = public as $$
  select s.name, m.display_name, i.email, i.status, i.expires_at < now()
  from space_invites i join spaces s on s.id = i.space_id join space_members m on m.id = i.member_id
  where i.token = p_token
$$;

-- Aceita um convite: o e-mail do usuário logado precisa ser o e-mail convidado.
create or replace function public.accept_invite(p_token text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_inv space_invites;
  v_uid uuid := auth.uid();
  v_email text;
begin
  if v_uid is null then raise exception 'Não autenticado.'; end if;
  select * into v_inv from space_invites where token = p_token for update;
  if v_inv.id is null or v_inv.status <> 'pending' then raise exception 'Convite inválido ou já utilizado.'; end if;
  if v_inv.expires_at < now() then raise exception 'Convite expirado.'; end if;
  select email into v_email from auth.users where id = v_uid;
  if lower(v_email) <> lower(v_inv.email) then
    raise exception 'Este convite foi enviado para outro e-mail.';
  end if;
  if exists (select 1 from space_members where space_id = v_inv.space_id and user_id = v_uid) then
    raise exception 'Você já participa deste espaço.';
  end if;
  perform set_config('app.internal_member_update', 'on', true);
  update space_members set user_id = v_uid, role = v_inv.role, email = v_email where id = v_inv.member_id and user_id is null;
  if not found then raise exception 'Esta pessoa já está vinculada a outro usuário.'; end if;
  perform set_config('app.internal_member_update', 'off', true);
  update space_invites set status = 'accepted', accepted_at = now() where id = v_inv.id;
  return v_inv.space_id;
end $$;

-- ---------- Grants ---------------------------------------------------
revoke all on all tables in schema public from anon;
grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
revoke insert, update, delete on public.audit_log from authenticated;
revoke execute on all functions in schema public from public, anon;
grant execute on function public.random_token(), public.touch_updated_at() to authenticated;
grant execute on function public.create_space(text, text), public.seed_example_plan(uuid, date, text),
  public.get_invite(text), public.accept_invite(text), public.is_member(uuid), public.can_write(uuid),
  public.is_admin(uuid), public.my_member_id(uuid), public.can_view_owned(uuid, uuid),
  public.can_edit_owned(uuid, uuid) to authenticated;
