-- =====================================================================
-- Fonctions et déclencheurs : numéros d'article, historique, journal,
-- création du compte à l'inscription.
-- =====================================================================

-- Fonctions internes, jamais exposées par l'API.
create schema if not exists private;
revoke all on schema private from public;

-- ---------------------------------------------------------------------
-- Comptes dont l'utilisateur connecté est membre (utilisé par les règles RLS).
-- security definer : évite la récursion des règles sur account_members.
-- ---------------------------------------------------------------------
create or replace function private.my_account_ids()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select account_id from public.account_members where user_id = auth.uid()
$$;

create or replace function private.can_write(target_account uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.account_members
    where user_id = auth.uid() and account_id = target_account and role in ('owner', 'editor')
  )
$$;

grant usage on schema private to authenticated;
grant execute on function private.my_account_ids() to authenticated;
grant execute on function private.can_write(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- Numéro d'article : verrou sur account_settings, jamais réutilisé.
-- Deux onglets ouverts ne peuvent pas obtenir le même numéro.
-- ---------------------------------------------------------------------
create or replace function private.assign_item_number()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_prefix text;
  v_number int;
begin
  -- Le numéro est toujours attribué par la base, jamais par le client.
  update public.account_settings
     set next_item_number = next_item_number + 1
   where account_id = new.account_id
  returning item_code_prefix, next_item_number - 1 into v_prefix, v_number;

  if v_number is null then
    raise exception 'Réglages du compte introuvables pour %', new.account_id;
  end if;

  new.item_number := v_number;
  new.code := v_prefix || '-' || lpad(v_number::text, 4, '0');
  return new;
end;
$$;

create trigger items_assign_number
  before insert on public.items
  for each row execute function private.assign_item_number();

-- Le numéro, le code et le compte ne changent jamais après création.
create or replace function private.protect_item_identity()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.item_number <> old.item_number or new.code <> old.code or new.account_id <> old.account_id then
    raise exception 'Le numéro et le compte d''un article ne peuvent pas être modifiés';
  end if;
  new.updated_at := now();
  new.version := old.version + 1;
  return new;
end;
$$;

create trigger items_protect_identity
  before update on public.items
  for each row execute function private.protect_item_identity();

-- ---------------------------------------------------------------------
-- Historique des statuts.
-- ---------------------------------------------------------------------
create or replace function private.log_item_status()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.item_status_history (item_id, from_status, to_status, changed_by)
    values (new.id, null, new.status, auth.uid());
  elsif new.status is distinct from old.status then
    insert into public.item_status_history (item_id, from_status, to_status, changed_by)
    values (new.id, old.status, new.status, auth.uid());
  end if;
  return null;
end;
$$;

create trigger items_status_history
  after insert or update of status on public.items
  for each row execute function private.log_item_status();

-- ---------------------------------------------------------------------
-- Prix courant = dernier prix de l'historique.
-- ---------------------------------------------------------------------
create or replace function private.sync_current_price()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.kind in ('mise_en_ligne', 'baisse', 'hausse', 'offre_acceptee', 'vente', 'estimation') then
    update public.items i
       set current_price_cents = new.price_cents
     where i.id = new.item_id
       and not exists (
         select 1 from public.price_history p
          where p.item_id = new.item_id
            and p.id <> new.id
            and p.kind <> 'achat'
            and p.effective_at > new.effective_at
       );
  end if;
  return null;
end;
$$;

create trigger price_history_sync
  after insert on public.price_history
  for each row execute function private.sync_current_price();

-- ---------------------------------------------------------------------
-- Journal d'audit : état avant et après chaque modification.
-- ---------------------------------------------------------------------
create or replace function private.audit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_action text;
begin
  if tg_op = 'INSERT' then
    v_action := 'create';
  elsif tg_op = 'DELETE' then
    v_action := 'delete';
  elsif (to_jsonb(old) ->> 'deleted_at') is null and (to_jsonb(new) ->> 'deleted_at') is not null then
    v_action := 'delete';
  elsif (to_jsonb(old) ->> 'deleted_at') is not null and (to_jsonb(new) ->> 'deleted_at') is null then
    v_action := 'restore';
  elsif (to_jsonb(old) ->> 'released_at') is null and (to_jsonb(new) ->> 'released_at') is not null then
    v_action := 'release';
  else
    v_action := 'update';
  end if;

  insert into public.audit_log (account_id, actor, entity, entity_id, action, before, after)
  values (
    coalesce(new.account_id, old.account_id),
    auth.uid(),
    tg_table_name,
    coalesce(new.id, old.id),
    v_action,
    case when tg_op = 'INSERT' then null else to_jsonb(old) end,
    case when tg_op = 'DELETE' then null else to_jsonb(new) end
  );
  return null;
end;
$$;

create trigger items_audit
  after insert or update or delete on public.items
  for each row execute function private.audit();

create trigger photos_audit
  after update or delete on public.photos
  for each row execute function private.audit();

-- ---------------------------------------------------------------------
-- Inscription : création automatique du compte, de ses réglages et de
-- l'appartenance « propriétaire ».
-- ---------------------------------------------------------------------
create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_account uuid;
begin
  insert into public.accounts (name) values ('Mon atelier') returning id into v_account;
  insert into public.account_settings (account_id) values (v_account);
  insert into public.account_members (account_id, user_id, role) values (v_account, new.id, 'owner');
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- ---------------------------------------------------------------------
-- Normalisation des marques : « Ralph lauren » et « RALPH LAUREN » = une marque.
-- ---------------------------------------------------------------------
create extension if not exists unaccent with schema extensions;

create or replace function private.normalize_brand()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.name := btrim(regexp_replace(new.name, '\s+', ' ', 'g'));
  new.normalized := lower(extensions.unaccent(new.name));
  return new;
end;
$$;

create trigger brands_normalize
  before insert or update of name on public.brands
  for each row execute function private.normalize_brand();
