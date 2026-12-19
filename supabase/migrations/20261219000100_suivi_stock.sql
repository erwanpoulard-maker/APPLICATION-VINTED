-- =====================================================================
-- Suivi du stock Temu : les produits gardés sont surveillés.
--   * sourcing_products : suivi oui / non, taille (et couleur) voulue,
--     dernier état lu sur la page Temu (disponibilité de chaque variante) ;
--   * stock_alerts : taille épuisée, article épuisé ou retiré, presque
--     épuisé, de retour en stock, prix qui bouge ;
--   * push_keys / push_subscriptions : alertes envoyées au téléphone ;
--   * stock_watchlist / stock_targets / stock_record : la vérification
--     marche quelle que soit la boutique ouverte dans Vendia.
-- La lecture des pages Temu se fait dans Chrome, par l'extension Vendia :
-- la base ne fait que ranger ce qu'elle a lu.
-- Rejouable sans risque.
-- =====================================================================

-- La première fois : les produits déjà gardés passent en suivi (« Garder » = je le choisis pour le vendre).
do $$
declare
  first_time boolean := not exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'sourcing_products' and column_name = 'stock_watch');
begin
  alter table public.sourcing_products add column if not exists stock_watch boolean not null default false;
  if first_time then
    update public.sourcing_products set stock_watch = true where status = 'garde';
  end if;
end $$;
alter table public.sourcing_products add column if not exists stock_choice jsonb not null default '{}'::jsonb;  -- {"Taille": "M", "Couleur": "Noir"}
alter table public.sourcing_products add column if not exists stock_state text not null default 'inconnu';
alter table public.sourcing_products add column if not exists stock_left int;            -- pièces restantes de la variante voulue, si Temu le dit
alter table public.sourcing_products add column if not exists stock_price_cents int;     -- prix actuel de la variante voulue
alter table public.sourcing_products add column if not exists stock_snapshot jsonb;      -- variantes lues : caractéristiques, disponibilité, stock, prix
alter table public.sourcing_products add column if not exists stock_checked_at timestamptz;
alter table public.sourcing_products add column if not exists stock_since timestamptz;   -- depuis quand l'état n'a pas changé
alter table public.sourcing_products add column if not exists stock_problem text;        -- dernière vérification ratée, et pourquoi
alter table public.sourcing_products add column if not exists stock_problem_at timestamptz;

alter table public.sourcing_products drop constraint if exists sourcing_products_stock_state_check;
alter table public.sourcing_products add constraint sourcing_products_stock_state_check
  check (stock_state in ('inconnu', 'en_stock', 'stock_faible', 'taille_epuisee', 'epuise', 'retire'));
alter table public.sourcing_products drop constraint if exists sourcing_products_stock_problem_check;
alter table public.sourcing_products add constraint sourcing_products_stock_problem_check
  check (stock_problem is null or stock_problem in ('verification', 'connexion', 'illisible', 'reseau'));

create index if not exists sourcing_products_watch on public.sourcing_products (account_id) where stock_watch;

-- Fréquence des vérifications automatiques (en heures).
alter table public.account_settings add column if not exists stock_check_hours int not null default 6;
alter table public.account_settings drop constraint if exists account_settings_stock_check_hours_check;
alter table public.account_settings add constraint account_settings_stock_check_hours_check check (stock_check_hours between 1 and 48);

-- Toutes les boutiques dont la personne fait partie (pas seulement la boutique ouverte).
create or replace function private.member_account_ids()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select account_id from public.account_members where user_id = auth.uid()
$$;
grant execute on function private.member_account_ids() to authenticated;

-- ---------------------------------------------------------------------
-- Alertes de stock : celles de toutes vos boutiques vous parviennent,
-- quelle que soit la boutique ouverte. Créées par stock_record seulement.
-- ---------------------------------------------------------------------
create table if not exists public.stock_alerts (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts on delete cascade,
  product_id uuid references public.sourcing_products on delete cascade,
  kind text not null check (kind in ('taille_epuisee', 'epuise', 'retire', 'stock_faible', 'retour', 'prix')),
  title text not null check (length(trim(title)) > 0),
  body text not null default '',
  shop_name text,
  created_at timestamptz not null default now(),
  seen_at timestamptz
);
create index if not exists stock_alerts_unseen on public.stock_alerts (account_id, created_at desc) where seen_at is null;
create index if not exists stock_alerts_product on public.stock_alerts (product_id);
create index if not exists stock_alerts_recent on public.stock_alerts (account_id, created_at desc);

alter table public.stock_alerts enable row level security;
drop policy if exists stock_alerts_select on public.stock_alerts;
drop policy if exists stock_alerts_update on public.stock_alerts;
drop policy if exists stock_alerts_delete on public.stock_alerts;
create policy stock_alerts_select on public.stock_alerts for select to authenticated
  using (account_id in (select private.member_account_ids()));
create policy stock_alerts_update on public.stock_alerts for update to authenticated
  using (account_id in (select private.member_account_ids()))
  with check (account_id in (select private.member_account_ids()));
create policy stock_alerts_delete on public.stock_alerts for delete to authenticated
  using (account_id in (select private.member_account_ids()));

-- ---------------------------------------------------------------------
-- Notifications sur le téléphone (Web Push) : une paire de clés par
-- personne, créée par Vendia au premier usage, et un abonnement par appareil.
-- ---------------------------------------------------------------------
create table if not exists public.push_keys (
  user_id uuid primary key default auth.uid() references auth.users on delete cascade,
  public_key text not null,
  private_key text not null,
  created_at timestamptz not null default now()
);
alter table public.push_keys enable row level security;
drop policy if exists push_keys_own on public.push_keys;
create policy push_keys_own on public.push_keys for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  endpoint text not null check (endpoint like 'https://%'),
  p256dh text not null,
  auth text not null,
  device text,
  created_at timestamptz not null default now(),
  last_ok_at timestamptz,
  unique (user_id, endpoint)
);
alter table public.push_subscriptions enable row level security;
drop policy if exists push_subscriptions_own on public.push_subscriptions;
create policy push_subscriptions_own on public.push_subscriptions for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------
-- Pour l'extension : les produits suivis, toutes boutiques confondues.
-- ---------------------------------------------------------------------
create or replace function public.stock_watchlist()
returns table (
  id uuid, title text, temu_url text, temu_goods_id text, stock_choice jsonb,
  stock_state text, stock_checked_at timestamptz, check_hours int
)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, p.title, p.temu_url, p.temu_goods_id, p.stock_choice, p.stock_state, p.stock_checked_at,
         coalesce(s.stock_check_hours, 6)
  from public.sourcing_products p
  join public.account_members m on m.account_id = p.account_id and m.user_id = auth.uid()
  left join public.account_settings s on s.account_id = p.account_id
  where p.stock_watch and p.temu_url is not null
  order by p.stock_checked_at nulls first, p.created_at
  limit 300
$$;
revoke execute on function public.stock_watchlist() from public, anon;
grant execute on function public.stock_watchlist() to authenticated;

-- État avant la vérification (pour savoir s'il faut alerter).
create or replace function public.stock_targets(p_ids uuid[])
returns table (
  id uuid, title text, stock_choice jsonb, stock_state text, stock_left int,
  stock_price_cents int, stock_checked_at timestamptz, stock_watch boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, p.title, p.stock_choice, p.stock_state, p.stock_left, p.stock_price_cents, p.stock_checked_at, p.stock_watch
  from public.sourcing_products p
  join public.account_members m on m.account_id = p.account_id and m.user_id = auth.uid() and m.role in ('owner', 'editor')
  where p.id = any(p_ids)
$$;
revoke execute on function public.stock_targets(uuid[]) from public, anon;
grant execute on function public.stock_targets(uuid[]) to authenticated;

-- Range une vérification : nouvel état (ou le problème rencontré) et les alertes.
-- Un relevé plus ancien que le dernier rangé est ignoré ; les alertes ne sont
-- créées que si l'état de départ est toujours celui attendu (pas de doublon
-- quand deux relevés arrivent en même temps).
drop function if exists public.stock_record(uuid, timestamptz, text, text, int, int, jsonb, text, jsonb);
create or replace function public.stock_record(
  p_id uuid,
  p_checked_at timestamptz,
  p_prev_state text,
  p_state text,
  p_left int,
  p_price_cents int,
  p_snapshot jsonb,
  p_problem text,
  p_alerts jsonb,
  p_goods_id text default null  -- numéro Temu lu sur la page (lien de partage « temu.to » : on l'apprend ici)
)
returns setof public.stock_alerts
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_account uuid;
  v_state text;
  v_since timestamptz;
  v_checked timestamptz;
  v_shop text;
  v_at timestamptz := least(coalesce(p_checked_at, now()), now());
begin
  select p.account_id, p.stock_state, p.stock_since, p.stock_checked_at
    into v_account, v_state, v_since, v_checked
    from public.sourcing_products p
    join public.account_members m on m.account_id = p.account_id and m.user_id = auth.uid() and m.role in ('owner', 'editor')
   where p.id = p_id
     for update of p;
  if v_account is null then return; end if;
  if v_checked is not null and v_at < v_checked then return; end if;

  if p_problem is not null then
    update public.sourcing_products
       set stock_problem = p_problem, stock_problem_at = v_at
     where id = p_id;
    return;
  end if;

  update public.sourcing_products
     set stock_state = p_state,
         stock_left = p_left,
         stock_price_cents = p_price_cents,
         stock_snapshot = p_snapshot,
         stock_checked_at = v_at,
         stock_since = case when v_state is distinct from p_state or v_since is null then v_at else v_since end,
         stock_problem = null,
         stock_problem_at = null
   where id = p_id;

  if p_goods_id ~ '^[0-9]{6,20}$' then
    update public.sourcing_products q
       set temu_goods_id = p_goods_id
     where q.id = p_id and q.temu_goods_id is null
       and not exists (select 1 from public.sourcing_products o where o.account_id = v_account and o.temu_goods_id = p_goods_id);
  end if;

  if v_state is distinct from p_prev_state then return; end if;
  select a.name into v_shop from public.accounts a where a.id = v_account;
  return query
    insert into public.stock_alerts (account_id, product_id, kind, title, body, shop_name)
    select v_account, p_id, x.kind, left(trim(x.title), 120), left(coalesce(x.body, ''), 400), v_shop
      from jsonb_to_recordset(case when jsonb_typeof(p_alerts) = 'array' then p_alerts else '[]'::jsonb end)
           as x(kind text, title text, body text)
     where x.kind in ('taille_epuisee', 'epuise', 'retire', 'stock_faible', 'retour', 'prix')
       and length(trim(coalesce(x.title, ''))) > 0
    returning *;
end;
$$;
revoke execute on function public.stock_record(uuid, timestamptz, text, text, int, int, jsonb, text, jsonb, text) from public, anon;
grant execute on function public.stock_record(uuid, timestamptz, text, text, int, int, jsonb, text, jsonb, text) to authenticated;
