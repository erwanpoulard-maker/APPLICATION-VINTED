-- =====================================================================
-- Dropshipping : vos objets Temu, votre stock et leur surveillance.
--   * account_settings.dropshipping : vos critères, les frais, vos alertes ;
--   * sourcing_products : exemplaires en main, commandés, à recommander ;
--   * items.sourcing_id : l'objet Temu dont vient l'article (plusieurs
--     articles peuvent venir du même objet, l'un après l'autre) ;
--   * une vente baisse le stock et crée l'alerte « à recommander » ;
--   * toutes les 5 minutes, la base regarde deux choses : la surveillance
--     Temu s'est arrêtée (PC éteint, vérification demandée), ou une annonce
--     est toujours en ligne alors que Temu n'a plus l'objet.
-- La base ne va ni sur Temu ni sur Vinted : elle demande seulement à Vendia
-- d'envoyer l'alerte sur votre téléphone.
-- Rejouable sans risque.
-- =====================================================================

-- Une seule fois : la surveillance passe à une vérification par heure.
do $$
begin
  if not exists (select 1 from information_schema.columns
                  where table_schema = 'public' and table_name = 'account_settings' and column_name = 'dropshipping') then
    update public.account_settings set stock_check_hours = 1 where stock_check_hours = 6;
  end if;
end $$;
alter table public.account_settings alter column stock_check_hours set default 1;

alter table public.account_settings add column if not exists dropshipping jsonb not null default '{}'::jsonb;
alter table public.account_settings drop constraint if exists account_settings_dropshipping_check;
alter table public.account_settings add constraint account_settings_dropshipping_check
  check (jsonb_typeof(dropshipping) = 'object' and length(dropshipping::text) <= 40000);

-- ---------------------------------------------------------------------
-- Votre stock, objet par objet.
-- ---------------------------------------------------------------------
alter table public.sourcing_products add column if not exists units_in_hand int not null default 0;   -- exemplaires chez vous
alter table public.sourcing_products add column if not exists units_ordered int not null default 0;   -- commandés, pas encore reçus
alter table public.sourcing_products add column if not exists reorder_since timestamptz;              -- vendu depuis, à recommander
alter table public.sourcing_products add column if not exists keep_online_at timestamptz;             -- plus sur Temu, mais vous laissez l'annonce
alter table public.sourcing_products drop constraint if exists sourcing_products_units_check;
alter table public.sourcing_products add constraint sourcing_products_units_check
  check (units_in_hand between 0 and 9999 and units_ordered between 0 and 9999);

alter table public.items add column if not exists sourcing_id uuid references public.sourcing_products on delete set null;
create index if not exists items_sourcing on public.items (sourcing_id) where sourcing_id is not null;

alter table public.stock_alerts add column if not exists item_id uuid references public.items on delete cascade;
create index if not exists stock_alerts_item on public.stock_alerts (item_id) where item_id is not null;
-- Envoyée sur le téléphone. Les alertes d'avant cette mise à jour comptent comme déjà envoyées.
do $$
begin
  if not exists (select 1 from information_schema.columns
                  where table_schema = 'public' and table_name = 'stock_alerts' and column_name = 'pushed_at') then
    alter table public.stock_alerts add column pushed_at timestamptz;
    update public.stock_alerts set pushed_at = created_at;
  end if;
end $$;
create index if not exists stock_alerts_to_push on public.stock_alerts (created_at) where pushed_at is null and seen_at is null;
alter table public.stock_alerts drop constraint if exists stock_alerts_kind_check;
alter table public.stock_alerts add constraint stock_alerts_kind_check
  check (kind in ('taille_epuisee', 'epuise', 'retire', 'stock_faible', 'retour', 'prix', 'a_recommander', 'a_retirer', 'surveillance'));

-- Un lien ne peut viser que votre propre boutique (dernier bloc de 20261225000100_liens_meme_boutique.sql).
do $$
declare r record;
begin
  for r in
    select c.conrelid::regclass as tbl,
           string_agg(format('%L, %L', a.attname, cible.relname), ', ' order by a.attname) as args
      from pg_constraint c
      join pg_class cible on cible.oid = c.confrelid
      join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
     where c.contype = 'f' and c.connamespace = 'public'::regnamespace and array_length(c.conkey, 1) = 1
       and exists (select 1 from pg_attribute x where x.attrelid = c.conrelid and x.attname = 'account_id' and not x.attisdropped)
       and exists (select 1 from pg_attribute x where x.attrelid = c.confrelid and x.attname = 'account_id' and not x.attisdropped)
       and exists (select 1 from pg_attribute x where x.attrelid = c.confrelid and x.attname = 'id' and not x.attisdropped)
     group by c.conrelid
  loop
    execute format('drop trigger if exists meme_boutique on %s', r.tbl);
    execute format('create trigger meme_boutique before insert or update on %s for each row execute function private.meme_boutique(%s)', r.tbl, r.args);
  end loop;
end $$;

-- Les articles déjà créés depuis un objet Temu retrouvent leur objet.
update public.items i set sourcing_id = p.id
  from public.sourcing_products p
 where p.item_id = i.id and p.account_id = i.account_id and i.sourcing_id is null;

-- ---------------------------------------------------------------------
-- Vendu : un exemplaire de moins, et l'objet est à recommander.
-- Vente annulée : tout revient comme avant.
-- ---------------------------------------------------------------------
create or replace function private.dropshipping_vente()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  p public.sourcing_products;
  v_shop text;
begin
  if new.status in ('vendu', 'expedie') and old.status not in ('vendu', 'expedie', 'termine') then
    update public.sourcing_products
       set units_in_hand = greatest(units_in_hand - 1, 0), reorder_since = coalesce(reorder_since, now())
     where id = new.sourcing_id and account_id = new.account_id
    returning * into p;
    if p.id is null then return null; end if;
    select a.name into v_shop from public.accounts a where a.id = new.account_id;
    insert into public.stock_alerts (account_id, product_id, item_id, kind, title, body, shop_name)
    values (
      new.account_id, p.id, new.id, 'a_recommander', 'Vendu : à recommander',
      format('« %s » est vendu. ', left(btrim(coalesce(new.title, p.title)), 80))
        || case p.units_in_hand when 0 then 'Il ne vous en reste plus. ' when 1 then 'Il vous en reste 1. ' else format('Il vous en reste %s. ', p.units_in_hand) end
        || case
             when p.stock_state in ('en_stock', 'stock_faible') then 'Il est encore disponible sur Temu.'
             when p.stock_state in ('taille_epuisee', 'epuise', 'retire') then 'Attention : il n’est plus disponible sur Temu.'
             else 'Vérifiez sa disponibilité sur Temu.'
           end,
      v_shop);
  elsif old.status in ('vendu', 'expedie', 'termine') and new.status not in ('vendu', 'expedie', 'termine') then
    delete from public.stock_alerts where item_id = new.id and kind = 'a_recommander';
    if found then
      update public.sourcing_products q
         set units_in_hand = least(q.units_in_hand + 1, 9999),
             reorder_since = case when exists (
               select 1 from public.stock_alerts a where a.product_id = q.id and a.kind = 'a_recommander' and a.created_at >= q.reorder_since
             ) then q.reorder_since end
       where q.id = new.sourcing_id and q.account_id = new.account_id;
    end if;
  end if;
  return null;
end;
$$;
revoke execute on function private.dropshipping_vente() from public;
drop trigger if exists dropshipping_vente on public.items;
create trigger dropshipping_vente after update of status on public.items
  for each row when (new.sourcing_id is not null and new.status is distinct from old.status)
  execute function private.dropshipping_vente();

-- L'état d'avant une vérification, avec le nombre d'annonces en ligne : l'alerte propose alors de les retirer.
drop function if exists public.stock_targets(uuid[]);
create function public.stock_targets(p_ids uuid[])
returns table (
  id uuid, title text, stock_choice jsonb, stock_state text, stock_left int,
  stock_price_cents int, stock_checked_at timestamptz, stock_watch boolean, on_sale int, taille text
)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, p.title, p.stock_choice, p.stock_state, p.stock_left, p.stock_price_cents, p.stock_checked_at, p.stock_watch,
         (select count(*)::int from public.items i where i.sourcing_id = p.id and i.deleted_at is null and i.status in ('publie', 'reserve')),
         -- La taille écrite sur votre annonce, sinon sur votre dernier article : c'est elle qu'il faut surveiller.
         (select i.size_label from public.items i
          where i.sourcing_id = p.id and i.deleted_at is null and i.size_label is not null
          order by (i.status in ('publie', 'reserve')) desc, i.created_at desc limit 1)
  from public.sourcing_products p
  join public.account_members m on m.account_id = p.account_id and m.user_id = auth.uid() and m.role in ('owner', 'editor')
  where p.id = any(p_ids)
$$;
revoke execute on function public.stock_targets(uuid[]) from public, anon;
grant execute on function public.stock_targets(uuid[]) to authenticated;

-- ---------------------------------------------------------------------
-- L'horloge : la base regarde l'heure, même quand votre PC est éteint.
-- ---------------------------------------------------------------------
-- Le mot de passe entre la base et Vendia, tiré au hasard, connu de personne.
create table if not exists private.horloge (
  seul boolean primary key default true check (seul),
  jeton text not null default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  adresse text not null default 'https://application-vinted.vercel.app/api/stock/horloge'
);
alter table private.horloge enable row level security;
revoke all on private.horloge from public, anon, authenticated;
insert into private.horloge default values on conflict do nothing;

create or replace function private.surveiller()
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  h private.horloge;
  v_new int := 0;
  v_n int;
begin
  -- La surveillance s'est arrêtée (PC éteint, Temu qui demande quelque chose, pages illisibles) :
  -- une alerte, puis un rappel par jour, trois au plus, en journée.
  insert into public.stock_alerts (account_id, kind, title, body, shop_name)
  select y.account_id, 'surveillance',
         case y.cause when 'connexion' then 'Temu vous demande de vous connecter'
                      when 'verification' then 'Temu demande une vérification'
                      when 'illisible' then 'Vendia n’arrive plus à lire Temu'
                      else 'La surveillance Temu est arrêtée' end,
         case y.cause when 'eteint' then format('Votre PC ou Chrome est éteint depuis le %s. ', y.depuis)
                      when 'illisible' then format('Les pages Temu ne se laissent plus lire depuis le %s. ', y.depuis)
                      else 'Ouvrez Temu dans Chrome sur votre PC et faites-le vous-même. ' end
           || case y.suivis when 1 then 'Votre objet n’est plus vérifié.' else format('Vos %s objets ne sont plus vérifiés.', y.suivis) end,
         y.boutique
    from (
      select x.*, to_char(coalesce(x.vu, x.essai) at time zone x.fuseau, 'DD/MM "à" HH24"h"MI') as depuis,
             case when x.essai > coalesce(x.vu, '-infinity') and x.probleme in ('connexion', 'verification') then x.probleme
                  when coalesce(x.vu, '-infinity') < x.limite and x.essai >= x.limite then 'illisible'
                  when coalesce(x.vu, x.essai) < x.limite then 'eteint' end as cause
        from (
          -- vu : la dernière page Temu bien lue, tous objets confondus. essai : le dernier essai raté.
          select p.account_id, a.name as boutique, count(*) as suivis, coalesce(s.timezone, 'Europe/Paris') as fuseau,
                 now() - make_interval(hours => coalesce(s.stock_check_hours, 1) + 2) as limite,
                 max(p.stock_checked_at) as vu, max(p.stock_problem_at) as essai,
                 (array_agg(p.stock_problem order by p.stock_problem_at desc nulls last))[1] as probleme
            from public.sourcing_products p
            join public.accounts a on a.id = p.account_id
            left join public.account_settings s on s.account_id = p.account_id
           where p.stock_watch and p.temu_url is not null and coalesce(s.dropshipping ->> 'alerteArret', 'true') <> 'false'
           group by p.account_id, a.name, s.timezone, s.stock_check_hours
        ) x
    ) y
   where y.cause is not null
     and extract(hour from now() at time zone y.fuseau) between 8 and 22
     and not exists (select 1 from public.stock_alerts r where r.account_id = y.account_id and r.kind = 'surveillance' and r.product_id is null
                       and r.created_at > greatest(coalesce(y.vu, '-infinity'), now() - interval '20 hours'))
     and (select count(*) from public.stock_alerts r where r.account_id = y.account_id and r.kind = 'surveillance' and r.product_id is null
             and r.created_at > coalesce(y.vu, '-infinity')) < 3;
  get diagnostics v_n = row_count;
  v_new := v_new + v_n;

  -- Un seul objet ne se laisse plus lire alors que les autres vont bien : sa page a changé ou disparu.
  insert into public.stock_alerts (account_id, product_id, kind, title, body, shop_name)
  select p.account_id, p.id, 'surveillance', 'Un objet n’est plus vérifié',
         format('La page Temu de « %s » ne se laisse plus lire. Regardez-la vous-même : l’objet a peut-être été retiré.', left(btrim(p.title), 80)), a.name
    from public.sourcing_products p
    join public.accounts a on a.id = p.account_id
    left join public.account_settings s on s.account_id = p.account_id
   where p.stock_watch and p.temu_url is not null and p.stock_problem = 'illisible'
     and coalesce(p.stock_checked_at, p.created_at) < now() - make_interval(hours => coalesce(s.stock_check_hours, 1) + 6)
     and extract(hour from now() at time zone coalesce(s.timezone, 'Europe/Paris')) between 8 and 22
     and exists (select 1 from public.sourcing_products q where q.account_id = p.account_id and q.stock_watch and q.id <> p.id
                    and q.stock_checked_at > now() - make_interval(hours => coalesce(s.stock_check_hours, 1) + 2))
     and not exists (select 1 from public.stock_alerts r where r.product_id = p.id and r.kind = 'surveillance' and r.created_at > coalesce(p.stock_checked_at, '-infinity'));
  get diagnostics v_n = row_count;
  v_new := v_new + v_n;

  -- Plus sur Temu depuis 3 heures et toujours en vente sur Vinted : un rappel, puis un par jour, trois au plus.
  insert into public.stock_alerts (account_id, product_id, item_id, kind, title, body, shop_name)
  select i.account_id, p.id, i.id, 'a_retirer', 'Toujours en vente sur Vinted',
         format('« %s » n’est plus disponible sur Temu depuis le %s. Touchez pour retirer l’annonce.',
                left(btrim(coalesce(i.title, p.title)), 80), to_char(p.stock_since at time zone coalesce(s.timezone, 'Europe/Paris'), 'DD/MM "à" HH24"h"MI')),
         a.name
    from public.items i
    join public.sourcing_products p on p.id = i.sourcing_id
    join public.accounts a on a.id = i.account_id
    left join public.account_settings s on s.account_id = i.account_id
   where i.status in ('publie', 'reserve') and i.deleted_at is null
     and p.stock_state in ('taille_epuisee', 'epuise', 'retire') and p.stock_since < now() - interval '3 hours'
     and (p.keep_online_at is null or p.keep_online_at < p.stock_since)
     and extract(hour from now() at time zone coalesce(s.timezone, 'Europe/Paris')) between 8 and 22
     and not exists (select 1 from public.stock_alerts r where r.item_id = i.id and r.kind = 'a_retirer' and r.created_at > now() - interval '20 hours')
     and (select count(*) from public.stock_alerts r where r.item_id = i.id and r.kind = 'a_retirer' and r.created_at > p.stock_since) < 3;
  get diagnostics v_n = row_count;
  v_new := v_new + v_n;

  -- Une alerte attend : Vendia l'envoie sur le téléphone. (« net » est l'extension pg_net de Supabase.)
  if to_regnamespace('net') is not null and exists (
    select 1 from public.stock_alerts where pushed_at is null and seen_at is null and kind <> 'prix' and created_at > now() - interval '1 day'
  ) then
    select * into h from private.horloge limit 1;
    execute 'select net.http_post(url := $1, body := ''{}''::jsonb, headers := $2, timeout_milliseconds := 20000)'
      using h.adresse, jsonb_build_object('Content-Type', 'application/json', 'x-vendia-jeton', h.jeton);
  end if;
  return v_new;
end;
$$;
revoke execute on function private.surveiller() from public;

-- Ce que Vendia doit envoyer, et à quels appareils. Seulement avec le jeton de l'horloge ; chaque alerte part une fois.
create or replace function public.horloge_envois(p_jeton text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v jsonb;
begin
  if p_jeton is null or not exists (select 1 from private.horloge where jeton = p_jeton) then return null; end if;
  with parties as (
    update public.stock_alerts set pushed_at = now()
     where pushed_at is null and seen_at is null and kind <> 'prix' and created_at > now() - interval '1 day'
    returning id, account_id, product_id, kind, title, body, created_at
  ), personnes as (
    select m.user_id,
           jsonb_agg(jsonb_build_object('kind', x.kind, 'title', x.title, 'body', x.body, 'productId', x.product_id) order by x.created_at) as alertes
      from parties x join public.account_members m on m.account_id = x.account_id
     group by m.user_id
  )
  select jsonb_agg(jsonb_build_object(
           'alertes', g.alertes,
           'cles', jsonb_build_object('publicKey', k.public_key, 'privateKey', k.private_key),
           'appareils', (select coalesce(jsonb_agg(jsonb_build_object('endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth)), '[]'::jsonb)
                           from public.push_subscriptions s where s.user_id = g.user_id)))
    into v
    from personnes g join public.push_keys k on k.user_id = g.user_id;
  return coalesce(v, '[]'::jsonb);
end;
$$;
revoke execute on function public.horloge_envois(text) from public, authenticated;
grant execute on function public.horloge_envois(text) to anon;

-- Toutes les 5 minutes (extensions pg_cron et pg_net de Supabase ; sans elles, tout le reste marche).
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') and exists (select 1 from pg_available_extensions where name = 'pg_net') then
    create extension if not exists pg_cron;
    create extension if not exists pg_net;
    perform cron.schedule('vendia-surveillance', '*/5 * * * *', 'select private.surveiller()');
    perform cron.schedule('vendia-menage', '17 4 * * *', 'delete from cron.job_run_details where end_time < now() - interval ''7 days''');
  end if;
end $$;
