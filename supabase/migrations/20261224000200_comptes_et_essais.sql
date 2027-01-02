-- =====================================================================
-- Créer un compte : essai limité dans le temps, ou lien de remise.
--   * user_access : l'accès de chaque personne (propriétaire, essai, offert, payé, coupé) ;
--   * discount_links : les liens de remise créés par le propriétaire de Vendia ;
--   * access_config : durée de l'essai et nombre d'essais en même temps (0 = fermé) ;
--   * essai fini ou accès coupé : on lit encore ses données, on n'écrit plus ;
--   * plafonds d'IA et de photos, car la facture arrive chez le propriétaire.
-- Tout est contrôlé ici, dans la base : la clé publique du site permet à
-- n'importe qui d'appeler l'inscription sans passer par la page.
-- Rejouable sans risque.
-- =====================================================================

create table if not exists public.access_config (
  id boolean primary key default true check (id),
  trial_days int not null default 14 check (trial_days between 1 and 90),
  max_trials int not null default 10 check (max_trials between 0 and 1000)
);
insert into public.access_config (id) values (true) on conflict do nothing;
alter table public.access_config enable row level security;

create table if not exists public.discount_links (
  code text primary key,
  label text not null default '',
  percent int not null check (percent between 1 and 100),
  max_uses int not null default 1 check (max_uses between 1 and 1000),
  uses int not null default 0,
  active boolean not null default true,
  expires_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.discount_links enable row level security;

create table if not exists public.user_access (
  user_id uuid primary key references auth.users on delete cascade,
  status text not null check (status in ('proprietaire', 'essai', 'offert', 'paye', 'coupe')),
  trial_ends_at timestamptz,
  discount_percent int check (discount_percent between 1 and 100),
  discount_code text references public.discount_links on delete set null,
  ai_used int not null default 0,
  ai_month date not null default date_trunc('month', now())::date,
  created_at timestamptz not null default now(),
  check (status <> 'essai' or trial_ends_at is not null)
);
-- Aucune règle d'écriture : ces trois tables ne changent que par les fonctions ci-dessous.
alter table public.user_access enable row level security;
drop policy if exists user_access_select on public.user_access;
create policy user_access_select on public.user_access for select to authenticated
  using (user_id = (select auth.uid()));

-- Les personnes déjà inscrites : la première est propriétaire, les autres gardent leur accès.
insert into public.user_access (user_id, status)
select u.id, case when row_number() over (order by u.created_at, u.id) = 1
                   and not exists (select 1 from public.user_access where status = 'proprietaire')
             then 'proprietaire' else 'offert' end
  from auth.users u
on conflict do nothing;

create or replace function private.is_app_owner()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.user_access where user_id = auth.uid() and status = 'proprietaire')
$$;

create or replace function private.has_access()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((
    select case status when 'essai' then trial_ends_at > now() when 'coupe' then false else true end
      from public.user_access where user_id = auth.uid()), false)
$$;
grant execute on function private.has_access() to authenticated;

-- Écrire : dans la boutique ouverte, et seulement tant que l'accès est ouvert.
create or replace function private.can_write(target_account uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select target_account in (select private.my_account_ids())
     and private.has_access()
     and exists (
       select 1 from public.account_members
        where user_id = auth.uid() and account_id = target_account and role in ('owner', 'editor')
     )
$$;

-- Envoyer un fichier : accès ouvert, et 750 fichiers au plus pendant l'essai (environ 100 Mo).
create or replace function private.can_upload()
returns boolean language sql stable security definer set search_path = '' as $$
  select private.has_access() and (
    not exists (select 1 from public.user_access where user_id = auth.uid() and status = 'essai')
    or (select count(*) from storage.objects o
         where o.bucket_id in ('photos', 'bordereaux')
           and (storage.foldername(o.name))[1] in (select id::text from private.my_member_account_ids() as id)) < 750)
$$;
grant execute on function private.can_upload() to authenticated;

drop policy if exists "photos_insert_own_account" on storage.objects;
create policy "photos_insert_own_account" on storage.objects for insert to authenticated
  with check (bucket_id = 'photos'
    and (storage.foldername(name))[1] in (select id::text from private.my_account_ids() as id)
    and (select private.can_upload()));
drop policy if exists "bordereaux_insert_own_account" on storage.objects;
create policy "bordereaux_insert_own_account" on storage.objects for insert to authenticated
  with check (bucket_id = 'bordereaux'
    and (storage.foldername(name))[1] in (select id::text from private.my_account_ids() as id)
    and (select private.can_upload()));

-- ---------- Liens de remise ----------
create or replace function private.discount_percent(p_code text)
returns int language sql stable security definer set search_path = '' as $$
  select percent from public.discount_links
   where code = lower(btrim(p_code)) and active and uses < max_uses and (expires_at is null or expires_at > now())
$$;

-- Consomme une utilisation ; renvoie la remise, ou null si le lien n'est plus valable.
create or replace function private.claim_discount(p_code text)
returns int language sql security definer set search_path = '' as $$
  update public.discount_links set uses = uses + 1
   where code = lower(btrim(p_code)) and active and uses < max_uses and (expires_at is null or expires_at > now())
  returning percent
$$;

create or replace function private.trial_open()
returns boolean language sql stable security definer set search_path = '' as $$
  select (select count(*) from public.user_access where status = 'essai' and trial_ends_at > now())
       < (select max_trials from public.access_config)
$$;

-- ---------- Inscription ----------
create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_account uuid;
  v_code text := nullif(lower(btrim(new.raw_user_meta_data->>'remise')), '');
  v_percent int;
begin
  -- Une inscription à la fois : le nombre d'essais et d'utilisations d'un lien reste juste.
  perform pg_advisory_xact_lock(hashtext('vendia.inscription'));
  if not exists (select 1 from auth.users where id <> new.id) then
    insert into public.user_access (user_id, status) values (new.id, 'proprietaire');
  else
    if v_code is not null then v_percent := private.claim_discount(v_code); end if;
    if v_percent = 100 then
      insert into public.user_access (user_id, status, discount_percent, discount_code) values (new.id, 'offert', 100, v_code);
    else
      if not private.trial_open() then raise exception 'Inscriptions fermées'; end if;
      insert into public.user_access (user_id, status, trial_ends_at, discount_percent, discount_code)
      values (new.id, 'essai', now() + make_interval(days => (select trial_days from public.access_config)),
              v_percent, case when v_percent is not null then v_code end);
    end if;
  end if;
  insert into public.accounts (name) values ('Boutique 1') returning id into v_account;
  insert into public.account_settings (account_id) values (v_account);
  insert into public.account_members (account_id, user_id, role) values (v_account, new.id, 'owner');
  perform private.seed_account_templates(v_account);
  return new;
end;
$$;

-- Avant de s'inscrire (personne non connectée) : essais ouverts ? durée ? remise du lien ?
create or replace function public.signup_info(p_code text default null)
returns table (trial_open boolean, trial_days int, percent int)
language sql stable security definer set search_path = '' as $$
  select private.trial_open(), c.trial_days, private.discount_percent(p_code) from public.access_config c
$$;
grant execute on function public.signup_info(text) to anon, authenticated;

-- Utiliser un lien de remise quand on a déjà un compte. Renvoie la remise obtenue.
create or replace function public.redeem_discount(p_code text)
returns int
language plpgsql security definer set search_path = '' as $$
declare
  v_access public.user_access;
  v_percent int;
begin
  select * into v_access from public.user_access where user_id = auth.uid() for update;
  if v_access.user_id is null or v_access.status <> 'essai' then raise exception 'Remise impossible sur ce compte'; end if;
  v_percent := private.discount_percent(p_code);
  if v_percent is null or v_percent <= coalesce(v_access.discount_percent, 0) then return null; end if;
  v_percent := private.claim_discount(p_code);
  if v_percent is null then return null; end if;
  update public.user_access
     set status = case when v_percent = 100 then 'offert' else 'essai' end,
         trial_ends_at = case when v_percent = 100 then null else trial_ends_at end,
         discount_percent = v_percent, discount_code = lower(btrim(p_code)),
         ai_used = case when v_percent = 100 then 0 else ai_used end
   where user_id = auth.uid();
  return v_percent;
end;
$$;

-- ---------- Plafond d'IA ----------
-- 1 unité ≈ une photo lue. Essai : 600 pour tout l'essai. Offert ou payé : 4 000 par mois.
-- Propriétaire : sans limite. Renvoie null si c'est bon, sinon la raison.
create or replace function public.ai_consume(p_units int)
returns text
language plpgsql security definer set search_path = '' as $$
declare
  v public.user_access;
  v_month date := date_trunc('month', now())::date;
  v_used int;
begin
  if p_units is null or p_units < 1 or p_units > 1000 then raise exception 'Quantité invalide'; end if;
  select * into v from public.user_access where user_id = auth.uid() for update;
  if v.user_id is null then return 'coupe'; end if;
  if v.status = 'proprietaire' then return null; end if;
  if not private.has_access() then return case v.status when 'essai' then 'essai_fini' else 'coupe' end; end if;
  v_used := case when v.status <> 'essai' and v.ai_month < v_month then 0 else v.ai_used end;
  if v_used + p_units > (case v.status when 'essai' then 600 else 4000 end) then
    return case v.status when 'essai' then 'limite_essai' else 'limite_mois' end;
  end if;
  update public.user_access set ai_used = v_used + p_units, ai_month = v_month where user_id = auth.uid();
  return null;
end;
$$;

-- ---------- Réservé au propriétaire de Vendia ----------
create or replace function private.require_app_owner()
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_app_owner() then raise exception 'Réservé au propriétaire de Vendia'; end if;
end;
$$;

create or replace function public.owner_people()
returns table (user_id uuid, email text, status text, trial_ends_at timestamptz, discount_percent int, link_label text, items int, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_app_owner();
  return query
    select a.user_id, u.email::text, a.status, a.trial_ends_at, a.discount_percent, l.label,
           (select count(*)::int from public.items i join public.account_members m on m.account_id = i.account_id
             where m.user_id = a.user_id and i.deleted_at is null),
           a.created_at
      from public.user_access a
      join auth.users u on u.id = a.user_id
      left join public.discount_links l on l.code = a.discount_code
     where a.status <> 'proprietaire'
     order by a.created_at desc;
end;
$$;

create or replace function public.owner_links()
returns setof public.discount_links
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_app_owner();
  return query select * from public.discount_links order by discount_links.created_at desc;
end;
$$;

create or replace function public.owner_create_link(p_label text, p_percent int, p_max_uses int)
returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_code text := left(replace(gen_random_uuid()::text, '-', ''), 12);
begin
  perform private.require_app_owner();
  insert into public.discount_links (code, label, percent, max_uses)
  values (v_code, left(btrim(coalesce(p_label, '')), 60), p_percent, p_max_uses);
  return v_code;
end;
$$;

create or replace function public.owner_stop_link(p_code text)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_app_owner();
  update public.discount_links set active = false where code = p_code;
end;
$$;

-- Offrir l'accès, ou le couper. Jamais sur le propriétaire.
create or replace function public.owner_set_access(p_user uuid, p_status text)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_app_owner();
  if p_status is null or p_status not in ('offert', 'coupe') then raise exception 'Choix inconnu'; end if;
  update public.user_access set status = p_status where user_id = p_user and status <> 'proprietaire';
end;
$$;

create or replace function public.owner_config(p_trial_days int default null, p_max_trials int default null)
returns table (trial_days int, max_trials int)
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_app_owner();
  update public.access_config c
     set trial_days = coalesce(p_trial_days, c.trial_days), max_trials = coalesce(p_max_trials, c.max_trials)
   where c.id;
  return query select c.trial_days, c.max_trials from public.access_config c;
end;
$$;

-- Ces fonctions ne servent qu'à une personne connectée.
do $$
declare f text;
begin
  foreach f in array array[
    'redeem_discount(text)', 'ai_consume(int)', 'owner_people()', 'owner_links()', 'owner_create_link(text, int, int)',
    'owner_stop_link(text)', 'owner_set_access(uuid, text)', 'owner_config(int, int)']
  loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
