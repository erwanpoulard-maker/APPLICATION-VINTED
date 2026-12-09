-- =====================================================================
-- Tâches planifiées (pg_cron) et stockage des photos.
-- Chaque tâche est journalisée dans job_runs et peut être relancée sans
-- créer de doublon.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Rappels « réexaminer le prix »
-- Un article publié depuis N jours (21 par défaut, réglable) reçoit un
-- rappel. Après un rappel traité, le compteur repart de la date de
-- traitement. Les rappels sont créés 7 jours à l'avance pour la vue
-- « dans les 7 jours ». La clé dedupe_key rend la tâche idempotente.
-- ---------------------------------------------------------------------
create or replace function private.generate_due_reminders()
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_run bigint;
  v_created int := 0;
begin
  insert into public.job_runs (job, status) values ('reminders_daily', 'en_cours') returning id into v_run;

  begin
    with candidates as (
      select
        i.account_id,
        i.id as item_id,
        greatest(
          l.listed_at,
          coalesce((
            select max(r.completed_at) from public.reminders r
             where r.item_id = i.id and r.kind = 'reexaminer_prix' and r.status = 'fait'
          ), l.listed_at)
        ) + make_interval(days => s.reminder_default_days) as due_at
      from public.items i
      join public.account_settings s on s.account_id = i.account_id
      join lateral (
        select max(listed_at) as listed_at from public.listings
         where item_id = i.id and ended_at is null
      ) l on l.listed_at is not null
      where i.status = 'publie'
        and i.deleted_at is null
        and not exists (
          select 1 from public.reminders r
           where r.item_id = i.id and r.kind = 'reexaminer_prix' and r.status = 'a_faire'
        )
    ),
    inserted as (
      insert into public.reminders (account_id, item_id, kind, due_at, dedupe_key)
      select account_id, item_id, 'reexaminer_prix', due_at,
             'reexam:' || item_id || ':' || to_char(due_at at time zone 'UTC', 'YYYY-MM-DD')
        from candidates
       where due_at <= now() + interval '7 days'
      on conflict (account_id, dedupe_key) do nothing
      returning 1
    )
    select count(*) into v_created from inserted;

    update public.job_runs
       set status = 'ok', finished_at = now(), details = jsonb_build_object('created', v_created)
     where id = v_run;
  exception when others then
    update public.job_runs
       set status = 'erreur', finished_at = now(), error = sqlerrm
     where id = v_run;
    raise;
  end;

  return v_created;
end;
$$;

-- ---------------------------------------------------------------------
-- Libération automatique des photos après vente (désactivée par défaut).
-- Ne supprime RIEN : prépare seulement une demande à confirmer à la main.
-- ---------------------------------------------------------------------
create or replace function private.prepare_auto_releases()
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_run bigint;
  v_created int := 0;
begin
  insert into public.job_runs (job, status) values ('auto_release', 'en_cours') returning id into v_run;

  with eligible as (
    select i.account_id, array_agg(i.id order by i.item_number) as item_ids
      from public.items i
      join public.account_settings s on s.account_id = i.account_id
      join public.sales sa on sa.item_id = i.id
     where s.auto_release_photos_after_days is not null
       and sa.sold_at <= now() - make_interval(days => s.auto_release_photos_after_days)
       and exists (select 1 from public.photos p where p.item_id = i.id and p.display_path is not null)
       -- pas déjà dans une demande en attente
       and not exists (
         select 1 from public.photo_releases r
          where r.account_id = i.account_id and r.confirmed_at is null and i.id = any (r.item_ids)
       )
     group by i.account_id
  ),
  inserted as (
    insert into public.photo_releases (account_id, mode, item_ids)
    select account_id, 'auto', item_ids from eligible
    returning 1
  )
  select count(*) into v_created from inserted;

  update public.job_runs
     set status = 'ok', finished_at = now(), details = jsonb_build_object('requests', v_created)
   where id = v_run;
  return v_created;
end;
$$;

-- ---------------------------------------------------------------------
-- Planification. pg_cron tourne en UTC : 6 h UTC = 7 h à Paris en hiver,
-- 8 h en été. Sans conséquence pour des rappels à la journée.
-- ---------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('reminders_daily', '0 6 * * *', 'select private.generate_due_reminders()');
    perform cron.schedule('auto_release_daily', '15 6 * * *', 'select private.prepare_auto_releases()');
  else
    raise notice 'pg_cron indisponible : tâches non planifiées (normal hors Supabase)';
  end if;
end
$$;

-- ---------------------------------------------------------------------
-- Stockage des photos : seau privé, servi par liens signés.
-- Chemin imposé : <account_id>/<photo_id>/display.webp | thumb.webp
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', false, 5242880, array['image/webp'])
on conflict (id) do nothing;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('exports', 'exports', false, 524288000, null)
on conflict (id) do nothing;

create policy "photos_select_own_account" on storage.objects for select to authenticated
  using (bucket_id in ('photos', 'exports')
    and (storage.foldername(name))[1] in (select id::text from private.my_account_ids() as id));

create policy "photos_insert_own_account" on storage.objects for insert to authenticated
  with check (bucket_id = 'photos'
    and (storage.foldername(name))[1] in (select id::text from private.my_account_ids() as id));

create policy "photos_update_own_account" on storage.objects for update to authenticated
  using (bucket_id = 'photos'
    and (storage.foldername(name))[1] in (select id::text from private.my_account_ids() as id));

create policy "photos_delete_own_account" on storage.objects for delete to authenticated
  using (bucket_id = 'photos'
    and (storage.foldername(name))[1] in (select id::text from private.my_account_ids() as id));
