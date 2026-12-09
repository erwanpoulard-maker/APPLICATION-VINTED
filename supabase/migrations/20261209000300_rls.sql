-- =====================================================================
-- Sécurité ligne par ligne (RLS) : un utilisateur ne voit et ne modifie
-- que les lignes des comptes dont il est membre. La clé publique utilisée
-- par le navigateur est donc inoffensive.
-- =====================================================================

-- ---------- Tables portant directement account_id ----------
do $$
declare
  t text;
begin
  foreach t in array array[
    'brands', 'shoot_sessions', 'items', 'exports', 'photo_imports', 'photos',
    'photo_releases', 'reminders', 'excel_column_mappings', 'excel_imports',
    'text_templates', 'description_examples', 'style_inspirations'
  ]
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format($p$create policy "%1$s_select" on public.%1$I for select to authenticated
      using (account_id in (select private.my_account_ids()))$p$, t);
    execute format($p$create policy "%1$s_insert" on public.%1$I for insert to authenticated
      with check (private.can_write(account_id))$p$, t);
    execute format($p$create policy "%1$s_update" on public.%1$I for update to authenticated
      using (private.can_write(account_id)) with check (private.can_write(account_id))$p$, t);
    execute format($p$create policy "%1$s_delete" on public.%1$I for delete to authenticated
      using (private.can_write(account_id))$p$, t);
  end loop;
end
$$;

-- ---------- Comptes ----------
alter table public.accounts enable row level security;
create policy accounts_select on public.accounts for select to authenticated
  using (id in (select private.my_account_ids()));
create policy accounts_update on public.accounts for update to authenticated
  using (private.can_write(id)) with check (private.can_write(id));

alter table public.account_members enable row level security;
create policy account_members_select on public.account_members for select to authenticated
  using (account_id in (select private.my_account_ids()));

alter table public.account_settings enable row level security;
create policy account_settings_select on public.account_settings for select to authenticated
  using (account_id in (select private.my_account_ids()));
create policy account_settings_update on public.account_settings for update to authenticated
  using (private.can_write(account_id)) with check (private.can_write(account_id));
-- Le compteur de numéros n'est modifiable que par le déclencheur d'attribution
-- (qui s'exécute avec les droits du propriétaire de la base, pas ceux du client).
create or replace function private.protect_item_counter()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.next_item_number is distinct from old.next_item_number
     and current_user in ('authenticated', 'anon') then
    raise exception 'Le compteur de numéros d''article ne se modifie pas à la main';
  end if;
  return new;
end;
$$;

create trigger account_settings_protect_counter
  before update on public.account_settings
  for each row execute function private.protect_item_counter();

-- ---------- Catégories : celles par défaut (account_id null) sont lisibles par tous ----------
alter table public.categories enable row level security;
create policy categories_select on public.categories for select to authenticated
  using (account_id is null or account_id in (select private.my_account_ids()));
create policy categories_write on public.categories for all to authenticated
  using (account_id is not null and private.can_write(account_id))
  with check (account_id is not null and private.can_write(account_id));

alter table public.measure_definitions enable row level security;
create policy measure_definitions_select on public.measure_definitions for select to authenticated
  using (exists (select 1 from public.categories c where c.id = category_id
    and (c.account_id is null or c.account_id in (select private.my_account_ids()))));
create policy measure_definitions_write on public.measure_definitions for all to authenticated
  using (exists (select 1 from public.categories c where c.id = category_id
    and c.account_id is not null and private.can_write(c.account_id)))
  with check (exists (select 1 from public.categories c where c.id = category_id
    and c.account_id is not null and private.can_write(c.account_id)));

-- ---------- Tables enfants d'un article ----------
do $$
declare
  t text;
begin
  foreach t in array array['item_measurements', 'item_defects', 'price_history', 'listings', 'sales']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format($p$create policy "%1$s_select" on public.%1$I for select to authenticated
      using (exists (select 1 from public.items i where i.id = item_id
        and i.account_id in (select private.my_account_ids())))$p$, t);
    execute format($p$create policy "%1$s_write" on public.%1$I for all to authenticated
      using (exists (select 1 from public.items i where i.id = item_id and private.can_write(i.account_id)))
      with check (exists (select 1 from public.items i where i.id = item_id and private.can_write(i.account_id)))$p$, t);
  end loop;
end
$$;

-- Historique des statuts : lecture seule (écrit par déclencheur).
alter table public.item_status_history enable row level security;
create policy item_status_history_select on public.item_status_history for select to authenticated
  using (exists (select 1 from public.items i where i.id = item_id
    and i.account_id in (select private.my_account_ids())));

alter table public.listing_snapshots enable row level security;
create policy listing_snapshots_select on public.listing_snapshots for select to authenticated
  using (exists (select 1 from public.listings l join public.items i on i.id = l.item_id
    where l.id = listing_id and i.account_id in (select private.my_account_ids())));
create policy listing_snapshots_write on public.listing_snapshots for all to authenticated
  using (exists (select 1 from public.listings l join public.items i on i.id = l.item_id
    where l.id = listing_id and private.can_write(i.account_id)))
  with check (exists (select 1 from public.listings l join public.items i on i.id = l.item_id
    where l.id = listing_id and private.can_write(i.account_id)));

-- ---------- Regroupement des photos ----------
alter table public.photo_group_proposals enable row level security;
create policy photo_group_proposals_select on public.photo_group_proposals for select to authenticated
  using (exists (select 1 from public.photo_imports pi where pi.id = import_id
    and pi.account_id in (select private.my_account_ids())));
create policy photo_group_proposals_write on public.photo_group_proposals for all to authenticated
  using (exists (select 1 from public.photo_imports pi where pi.id = import_id and private.can_write(pi.account_id)))
  with check (exists (select 1 from public.photo_imports pi where pi.id = import_id and private.can_write(pi.account_id)));

alter table public.photo_group_members enable row level security;
create policy photo_group_members_select on public.photo_group_members for select to authenticated
  using (exists (select 1 from public.photo_group_proposals g join public.photo_imports pi on pi.id = g.import_id
    where g.id = proposal_id and pi.account_id in (select private.my_account_ids())));
create policy photo_group_members_write on public.photo_group_members for all to authenticated
  using (exists (select 1 from public.photo_group_proposals g join public.photo_imports pi on pi.id = g.import_id
    where g.id = proposal_id and private.can_write(pi.account_id)))
  with check (exists (select 1 from public.photo_group_proposals g join public.photo_imports pi on pi.id = g.import_id
    where g.id = proposal_id and private.can_write(pi.account_id)));

-- ---------- Import Excel ----------
alter table public.excel_import_rows enable row level security;
create policy excel_import_rows_select on public.excel_import_rows for select to authenticated
  using (exists (select 1 from public.excel_imports e where e.id = import_id
    and e.account_id in (select private.my_account_ids())));
create policy excel_import_rows_write on public.excel_import_rows for all to authenticated
  using (exists (select 1 from public.excel_imports e where e.id = import_id and private.can_write(e.account_id)))
  with check (exists (select 1 from public.excel_imports e where e.id = import_id and private.can_write(e.account_id)));

-- ---------- Journal : lecture seule ----------
alter table public.audit_log enable row level security;
create policy audit_log_select on public.audit_log for select to authenticated
  using (account_id in (select private.my_account_ids()));

-- ---------- Tâches planifiées : serveur uniquement (aucune règle = aucun accès client) ----------
alter table public.job_runs enable row level security;
