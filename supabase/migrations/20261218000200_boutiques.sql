-- =====================================================================
-- Plusieurs boutiques (une par compte Vinted : la sienne, son frère, sa mère).
--
-- La base rangeait déjà tout par compte (account_id + RLS). On ajoute :
--   * une « boutique ouverte » par utilisateur (active_accounts) ;
--   * les règles RLS ne laissent plus voir ni modifier QUE la boutique
--     ouverte : aucune page n'a besoin d'être réécrite, et rien ne peut se
--     mélanger d'une boutique à l'autre ;
--   * la liste des boutiques reste lisible en entier (pour le sélecteur) ;
--   * le compte Vinted relié à chaque boutique (pour l'extension).
-- Rejouable sans risque.
-- =====================================================================

alter table public.accounts add column if not exists vinted_member_id text;
alter table public.accounts add column if not exists vinted_login text;
alter table public.accounts add column if not exists sort_order int not null default 0;

create table if not exists public.active_accounts (
  user_id uuid primary key references auth.users on delete cascade,
  account_id uuid not null references public.accounts on delete cascade,
  updated_at timestamptz not null default now()
);
alter table public.active_accounts enable row level security;
drop policy if exists active_accounts_select on public.active_accounts;
create policy active_accounts_select on public.active_accounts for select to authenticated
  using (user_id = auth.uid());

-- Toutes les boutiques dont l'utilisateur est membre (sélecteur, réglages).
create or replace function private.my_member_account_ids()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select account_id from public.account_members where user_id = auth.uid()
$$;

-- La boutique OUVERTE : celle choisie, sinon la plus ancienne.
-- Toutes les règles RLS existantes passent par cette fonction.
create or replace function private.my_account_ids()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select a.account_id from public.active_accounts a
       join public.account_members m on m.account_id = a.account_id and m.user_id = a.user_id
      where a.user_id = auth.uid()),
    (select m.account_id from public.account_members m
      where m.user_id = auth.uid() order by m.created_at, m.account_id limit 1)
  ) as account_id
  where auth.uid() is not null
$$;

-- Écrire : seulement dans la boutique ouverte.
create or replace function private.can_write(target_account uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select target_account in (select private.my_account_ids())
     and exists (
       select 1 from public.account_members
        where user_id = auth.uid() and account_id = target_account and role in ('owner', 'editor')
     )
$$;

create or replace function private.is_owner(target_account uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.account_members
     where user_id = auth.uid() and account_id = target_account and role = 'owner'
  )
$$;

grant execute on function private.my_member_account_ids() to authenticated;
grant execute on function private.is_owner(uuid) to authenticated;

-- Liste des boutiques et des membres : toutes, pas seulement l'ouverte.
drop policy if exists accounts_select on public.accounts;
create policy accounts_select on public.accounts for select to authenticated
  using (id in (select private.my_member_account_ids()));
drop policy if exists accounts_update on public.accounts;
create policy accounts_update on public.accounts for update to authenticated
  using (private.is_owner(id)) with check (private.is_owner(id));
drop policy if exists account_members_select on public.account_members;
create policy account_members_select on public.account_members for select to authenticated
  using (account_id in (select private.my_member_account_ids()));

-- Boutique ouverte (utilisée par le serveur pour ranger ce qu'il crée).
create or replace function public.current_account_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select private.my_account_ids() limit 1
$$;
grant execute on function public.current_account_id() to authenticated;

-- Ouvrir une boutique.
create or replace function public.set_active_account(p_account uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.account_members where user_id = auth.uid() and account_id = p_account) then
    raise exception 'Boutique introuvable';
  end if;
  insert into public.active_accounts (user_id, account_id, updated_at)
  values (auth.uid(), p_account, now())
  on conflict (user_id) do update set account_id = excluded.account_id, updated_at = now();
end;
$$;
grant execute on function public.set_active_account(uuid) to authenticated;

-- Créer une boutique (réservé à quelqu'un qui possède déjà une boutique :
-- les inscriptions restent fermées). Elle devient la boutique ouverte.
create or replace function public.create_shop(p_name text, p_prefix text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_account uuid;
  v_name text := nullif(btrim(p_name), '');
  v_prefix text := upper(nullif(btrim(p_prefix), ''));
begin
  if auth.uid() is null or not exists (
    select 1 from public.account_members where user_id = auth.uid() and role = 'owner'
  ) then
    raise exception 'Création de boutique non autorisée';
  end if;
  if v_name is null then raise exception 'Donnez un nom à la boutique'; end if;
  if v_prefix is null or v_prefix !~ '^[A-Z]{1,3}$' then
    raise exception 'La lettre des numéros doit faire 1 à 3 lettres';
  end if;
  if exists (select 1 from public.account_settings s
               join public.account_members m on m.account_id = s.account_id and m.user_id = auth.uid()
              where upper(s.item_code_prefix) = v_prefix) then
    raise exception 'La lettre % sert déjà à une autre boutique', v_prefix;
  end if;
  insert into public.accounts (name, sort_order)
  values (left(v_name, 40), (select coalesce(max(a.sort_order), 0) + 1 from public.accounts a
                              join public.account_members m on m.account_id = a.id where m.user_id = auth.uid()))
  returning id into v_account;
  insert into public.account_settings (account_id, item_code_prefix) values (v_account, v_prefix);
  insert into public.account_members (account_id, user_id, role) values (v_account, auth.uid(), 'owner');
  perform private.seed_account_templates(v_account);
  insert into public.active_accounts (user_id, account_id, updated_at)
  values (auth.uid(), v_account, now())
  on conflict (user_id) do update set account_id = excluded.account_id, updated_at = now();
  return v_account;
end;
$$;
grant execute on function public.create_shop(text, text) to authenticated;

-- Relier une boutique au compte Vinted vu à l'écran (l'extension le lit au
-- moment où il clique ; il confirme). Un compte Vinted = une seule boutique.
create or replace function public.link_vinted_account(p_account uuid, p_member_id text, p_login text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_other text;
begin
  if not private.is_owner(p_account) then raise exception 'Boutique introuvable'; end if;
  if nullif(btrim(p_member_id), '') is not null then
    select a.name into v_other from public.accounts a
      join public.account_members m on m.account_id = a.id and m.user_id = auth.uid()
     where a.vinted_member_id = btrim(p_member_id) and a.id <> p_account limit 1;
    if v_other is not null then
      raise exception 'Ce compte Vinted est déjà relié à la boutique « % »', v_other;
    end if;
  end if;
  update public.accounts
     set vinted_member_id = nullif(btrim(p_member_id), ''),
         vinted_login = nullif(btrim(p_login), '')
   where id = p_account;
end;
$$;
grant execute on function public.link_vinted_account(uuid, text, text) to authenticated;

-- Les boutiques de l'utilisateur, pour le sélecteur et la page Boutiques.
create or replace function public.my_shops()
returns table (id uuid, name text, prefix text, vinted_member_id text, vinted_login text, active boolean, sort_order int)
language sql
stable
security definer
set search_path = ''
as $$
  select a.id, a.name, s.item_code_prefix, a.vinted_member_id, a.vinted_login,
         a.id in (select private.my_account_ids()), a.sort_order
    from public.accounts a
    join public.account_members m on m.account_id = a.id and m.user_id = auth.uid()
    left join public.account_settings s on s.account_id = a.id
   order by a.sort_order, a.created_at
$$;
grant execute on function public.my_shops() to authenticated;
