-- Bordereaux gardés dans Vendia, rangés avec l'article vendu.
-- Chemin imposé : <account_id>/<item_id>.pdf dans le seau privé « bordereaux ».
alter table public.items add column if not exists label_path text;
alter table public.items add column if not exists label_saved_at timestamptz;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('bordereaux', 'bordereaux', false, 2097152, array['application/pdf'])
on conflict (id) do nothing;

create policy "bordereaux_select_own_account" on storage.objects for select to authenticated
  using (bucket_id = 'bordereaux'
    and (storage.foldername(name))[1] in (select id::text from private.my_account_ids() as id));

create policy "bordereaux_insert_own_account" on storage.objects for insert to authenticated
  with check (bucket_id = 'bordereaux'
    and (storage.foldername(name))[1] in (select id::text from private.my_account_ids() as id));

create policy "bordereaux_update_own_account" on storage.objects for update to authenticated
  using (bucket_id = 'bordereaux'
    and (storage.foldername(name))[1] in (select id::text from private.my_account_ids() as id));

create policy "bordereaux_delete_own_account" on storage.objects for delete to authenticated
  using (bucket_id = 'bordereaux'
    and (storage.foldername(name))[1] in (select id::text from private.my_account_ids() as id));
