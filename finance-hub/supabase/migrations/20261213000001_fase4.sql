-- =====================================================================
-- Finance Hub — Fase 4: importação de extratos e exclusão da própria conta.
-- =====================================================================

-- ---------- Importação de extratos -----------------------------------
create table public.imports (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references public.spaces (id) on delete cascade,
  account_id uuid references public.accounts (id) on delete set null,
  file_name text not null check (char_length(file_name) between 1 and 200),
  format text not null check (format in ('csv', 'ofx')),
  total_rows integer not null default 0 check (total_rows >= 0),
  imported_rows integer not null default 0 check (imported_rows >= 0),
  skipped_duplicates integer not null default 0 check (skipped_duplicates >= 0),
  skipped_other integer not null default 0 check (skipped_other >= 0),
  created_by uuid references auth.users (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);
create index imports_space_idx on public.imports (space_id, created_at desc);

alter table public.imports enable row level security;
create policy imports_select on public.imports for select to authenticated using (public.is_member(space_id));
create policy imports_insert on public.imports for insert to authenticated with check (public.can_write(space_id));
create policy imports_update on public.imports for update to authenticated using (public.can_write(space_id)) with check (public.can_write(space_id));
create policy imports_delete on public.imports for delete to authenticated using (public.can_write(space_id));
grant select, insert, update, delete on public.imports to authenticated;

-- A conta da importação precisa ser do mesmo espaço.
create or replace function public.validate_import() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.account_id is not null and not exists (select 1 from accounts where id = new.account_id and space_id = new.space_id) then
    raise exception 'Conta inválida para este espaço.';
  end if;
  return new;
end $$;
create trigger imports_validate before insert or update on public.imports
  for each row execute function public.validate_import();

alter table public.transactions add column import_id uuid references public.imports (id) on delete set null;
create index transactions_import_idx on public.transactions (import_id) where import_id is not null;

-- O lançamento importado precisa apontar para uma importação do mesmo espaço.
create or replace function public.validate_transaction_import() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.import_id is not null and not exists (select 1 from imports where id = new.import_id and space_id = new.space_id) then
    raise exception 'Importação inválida para este espaço.';
  end if;
  return new;
end $$;
create trigger transactions_validate_import before insert or update of import_id on public.transactions
  for each row execute function public.validate_transaction_import();

-- ---------- Exclusão da própria conta --------------------------------
-- Referências a auth.users que impediriam a exclusão passam a ficar nulas (o histórico permanece).
alter table public.spaces alter column created_by drop not null;
alter table public.spaces drop constraint spaces_created_by_fkey,
  add constraint spaces_created_by_fkey foreign key (created_by) references auth.users (id) on delete set null;
alter table public.space_invites alter column invited_by drop not null;
alter table public.space_invites drop constraint space_invites_invited_by_fkey,
  add constraint space_invites_invited_by_fkey foreign key (invited_by) references auth.users (id) on delete set null;
alter table public.month_closings alter column closed_by drop not null;
alter table public.month_closings drop constraint month_closings_closed_by_fkey,
  add constraint month_closings_closed_by_fkey foreign key (closed_by) references auth.users (id) on delete set null;
-- Autoria de lançamentos vira informativa (como audit_log.actor): o trigger de validação grava
-- updated_by = auth.uid() em toda atualização, o que tornaria "on delete set null" impossível.
alter table public.transactions drop constraint transactions_created_by_fkey;
alter table public.transactions drop constraint transactions_updated_by_fkey;

-- Durante a exclusão de conta, a trava de mês fechado e a auditoria não se aplicam
-- (o próprio registro de auditoria dos dados pessoais é apagado junto).
create or replace function public.guard_closed_month() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  r record;
begin
  if current_setting('app.deleting_account', true) = 'on' then return coalesce(new, old); end if;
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

create or replace function public.audit_row() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_old jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  v_new jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
begin
  if current_setting('app.deleting_account', true) = 'on' then return coalesce(new, old); end if;
  if tg_op = 'UPDATE' and (v_old - 'updated_at' - 'updated_by') = (v_new - 'updated_at' - 'updated_by') then
    return new;
  end if;
  insert into audit_log (space_id, table_name, row_id, action, old_data, new_data)
  values (coalesce(v_new ->> 'space_id', v_old ->> 'space_id')::uuid, tg_table_name,
          coalesce(v_new ->> 'id', v_old ->> 'id')::uuid, lower(tg_op), v_old, v_new);
  return coalesce(new, old);
end $$;

-- O que será apagado (mostrado antes da confirmação). `receipts` são os arquivos de
-- comprovante que o app remove do Storage antes de chamar delete_my_account.
create or replace function public.account_deletion_preview()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'Não autenticado.'; end if;
  return (
    with mine as (
      select m.id as member_id, m.space_id, s.name,
             not exists (select 1 from space_members o where o.space_id = m.space_id and o.user_id is not null and o.user_id <> v_uid) as sole
      from space_members m join spaces s on s.id = m.space_id
      where m.user_id = v_uid
    )
    select jsonb_build_object(
      'spaces_deleted', coalesce((select jsonb_agg(name order by name) from mine where sole), '[]'::jsonb),
      'spaces_left', coalesce((select jsonb_agg(name order by name) from mine where not sole), '[]'::jsonb),
      'personal_transactions', (select count(*) from transactions t join mine on mine.space_id = t.space_id
                                 where not mine.sole and t.scope = 'personal' and t.owner_member_id = mine.member_id),
      'receipts', coalesce((
        select jsonb_agg(t.receipt_path) from transactions t join mine on mine.space_id = t.space_id
        where t.receipt_path is not null
          and (mine.sole or (t.scope = 'personal' and t.owner_member_id = mine.member_id))), '[]'::jsonb)
    )
  );
end $$;

-- Exclui a conta do usuário logado:
-- - espaços em que ele é a única pessoa com login são apagados por completo;
-- - nos demais, os dados PESSOAIS dele são apagados (lançamentos, recorrências, metas, contas
--   sem uso compartilhado e o histórico de auditoria desses itens). A pessoa continua no espaço
--   como "pessoa sem login", preservando o histórico compartilhado e as divisões já fechadas;
--   se era a única administradora com login, outra pessoa é promovida.
create or replace function public.delete_my_account(p_confirm text)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  r record;
  v_ids uuid[];
begin
  if v_uid is null then raise exception 'Não autenticado.'; end if;
  if p_confirm is distinct from 'EXCLUIR' then raise exception 'Confirmação inválida.'; end if;
  perform set_config('app.deleting_account', 'on', true);
  perform set_config('app.internal_member_update', 'on', true);

  for r in
    select m.id as member_id, m.space_id, m.role,
           not exists (select 1 from space_members o where o.space_id = m.space_id and o.user_id is not null and o.user_id <> v_uid) as sole
    from space_members m where m.user_id = v_uid
  loop
    if r.sole then
      -- Ordem explícita por causa das chaves "on delete restrict".
      delete from transactions where space_id = r.space_id;
      delete from recurring_rules where space_id = r.space_id;
      delete from goals where space_id = r.space_id;
      delete from accounts where space_id = r.space_id;
      delete from spaces where id = r.space_id;
    else
      with del as (
        delete from transactions where space_id = r.space_id and scope = 'personal' and owner_member_id = r.member_id returning id
      ) select array_agg(id) into v_ids from del;
      delete from audit_log where space_id = r.space_id and row_id = any(coalesce(v_ids, '{}'));
      with del as (
        delete from recurring_rules where space_id = r.space_id and scope = 'personal' and owner_member_id = r.member_id returning id
      ) select array_agg(id) into v_ids from del;
      delete from audit_log where space_id = r.space_id and row_id = any(coalesce(v_ids, '{}'));
      delete from goals where space_id = r.space_id and scope = 'personal' and owner_member_id = r.member_id;
      -- Contas pessoais: apagadas se nada mais as usa; senão passam a compartilhadas (o histórico
      -- compartilhado que passou por elas continua consistente).
      with del as (
        delete from accounts a where a.space_id = r.space_id and a.scope = 'personal' and a.owner_member_id = r.member_id
          and not exists (select 1 from transactions t where t.account_id = a.id or t.to_account_id = a.id)
          and not exists (select 1 from recurring_rules x where x.account_id = a.id or x.to_account_id = a.id)
        returning id
      ) select array_agg(id) into v_ids from del;
      delete from audit_log where space_id = r.space_id and row_id = any(coalesce(v_ids, '{}'));
      update accounts set scope = 'shared' where space_id = r.space_id and scope = 'personal' and owner_member_id = r.member_id;
      delete from space_invites where member_id = r.member_id;
      if r.role = 'owner' and not exists (
        select 1 from space_members where space_id = r.space_id and role = 'owner' and user_id is not null and user_id <> v_uid) then
        update space_members set role = 'owner'
        where id = (select id from space_members where space_id = r.space_id and user_id is not null and user_id <> v_uid order by created_at limit 1);
      end if;
      update space_members set user_id = null, email = null, share_personal = false where id = r.member_id;
    end if;
  end loop;

  delete from auth.users where id = v_uid;
end $$;

revoke execute on function public.account_deletion_preview(), public.delete_my_account(text) from public, anon;
grant execute on function public.account_deletion_preview(), public.delete_my_account(text) to authenticated;
