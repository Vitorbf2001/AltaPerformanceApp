-- Comprovantes (Supabase Storage). Bucket PRIVADO; caminho: <space_id>/<transaction_id>/<arquivo>
-- Observação: o upload de comprovantes na interface está planejado para a Fase 3.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('receipts', 'receipts', false, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
on conflict (id) do nothing;

-- Leitura: somente se a transação dona do arquivo for visível ao usuário (respeita dados pessoais).
create policy receipts_select on storage.objects for select to authenticated
  using (bucket_id = 'receipts' and exists (select 1 from public.transactions t where t.receipt_path = storage.objects.name));
create policy receipts_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'receipts' and public.can_write(((storage.foldername(name))[1])::uuid));
create policy receipts_delete on storage.objects for delete to authenticated
  using (bucket_id = 'receipts' and public.can_write(((storage.foldername(name))[1])::uuid));
