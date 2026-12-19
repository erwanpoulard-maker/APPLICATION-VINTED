-- Boutiques numérotées et créées toutes seules.
-- 1. Plus de prénom : les boutiques s'appellent « Boutique 1 », « Boutique 2 »…
--    La boutique de départ « Mon atelier » devient « Boutique 1 » (ses articles ne bougent pas).
-- 2. create_shop_for_vinted : l'extension a vu sur Vinted un compte relié à aucune boutique,
--    Vendia crée la boutique suivante et la relie à ce compte. La boutique ouverte ne change pas.
-- 3. money_by_shop : l'argent de TOUTES les boutiques (tout compte dans le même bénéfice),
--    avec le détail par boutique. Les articles, eux, restent rangés par boutique.

update public.accounts set name = 'Boutique 1' where name = 'Mon atelier';

create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_account uuid;
begin
  insert into public.accounts (name) values ('Boutique 1') returning id into v_account;
  insert into public.account_settings (account_id) values (v_account);
  insert into public.account_members (account_id, user_id, role) values (v_account, new.id, 'owner');
  perform private.seed_account_templates(v_account);
  return new;
end;
$$;

-- Nom libre suivant (« Boutique N ») et première lettre de numéros libre (A, B, C…).
create or replace function private.next_shop_slot(out o_name text, out o_prefix text)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  n int := 1;
  l text;
begin
  loop
    o_name := 'Boutique ' || n;
    exit when not exists (
      select 1 from public.accounts a
        join public.account_members m on m.account_id = a.id and m.user_id = auth.uid()
       where lower(a.name) = lower(o_name));
    n := n + 1;
  end loop;
  foreach l in array string_to_array('A,B,C,D,E,F,G,H,I,J,K,L,M,N,O,P,Q,R,S,T,U,V,W,X,Y,Z', ',') loop
    if not exists (
      select 1 from public.account_settings s
        join public.account_members m on m.account_id = s.account_id and m.user_id = auth.uid()
       where upper(s.item_code_prefix) = l) then
      o_prefix := l;
      return;
    end if;
  end loop;
  raise exception 'Plus de lettre libre pour une nouvelle boutique';
end;
$$;

create or replace function public.create_shop_for_vinted(p_member_id text, p_login text)
returns table (id uuid, name text, created boolean)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_member text := nullif(btrim(p_member_id), '');
  v_account uuid;
  v_name text;
  v_prefix text;
begin
  if auth.uid() is null or not exists (
    select 1 from public.account_members where user_id = auth.uid() and role = 'owner'
  ) then
    raise exception 'Création de boutique non autorisée';
  end if;
  if v_member is null or v_member !~ '^\d{1,20}$' then raise exception 'Compte Vinted inconnu'; end if;
  -- Déjà relié : rien à créer (deux onglets, deux appareils).
  select a.id, a.name into v_account, v_name from public.accounts a
    join public.account_members m on m.account_id = a.id and m.user_id = auth.uid()
   where a.vinted_member_id = v_member limit 1;
  if v_account is not null then
    return query select v_account, v_name, false;
    return;
  end if;
  select o_name, o_prefix into v_name, v_prefix from private.next_shop_slot();
  insert into public.accounts (name, sort_order, vinted_member_id, vinted_login)
  values (v_name,
          (select coalesce(max(a.sort_order), 0) + 1 from public.accounts a
             join public.account_members m on m.account_id = a.id where m.user_id = auth.uid()),
          v_member, nullif(left(btrim(coalesce(p_login, '')), 80), ''))
  returning accounts.id into v_account;
  insert into public.account_settings (account_id, item_code_prefix) values (v_account, v_prefix);
  insert into public.account_members (account_id, user_id, role) values (v_account, auth.uid(), 'owner');
  perform private.seed_account_templates(v_account);
  return query select v_account, v_name, true;
end;
$$;
grant execute on function public.create_shop_for_vinted(text, text) to authenticated;

-- L'argent de chaque boutique, depuis p_from (null = depuis toujours) jusqu'à p_to.
create or replace function public.money_by_shop(p_from timestamptz default null, p_to timestamptz default null)
returns table (id uuid, name text, active boolean, ventes int, encaisse bigint, benefice bigint,
               sans_prix_achat int, stock int, stock_cout bigint)
language sql
stable
security definer
set search_path = ''
as $$
  select a.id, a.name, a.id in (select private.my_account_ids()),
         coalesce(v.ventes, 0), coalesce(v.encaisse, 0), coalesce(v.benefice, 0), coalesce(v.sans_prix, 0),
         coalesce(st.n, 0), coalesce(st.cout, 0)
    from public.accounts a
    join public.account_members m on m.account_id = a.id and m.user_id = auth.uid()
    left join lateral (
      select count(*)::int as ventes,
             sum(s.sale_price_cents)::bigint as encaisse,
             sum(s.sale_price_cents - i.purchase_price_cents) filter (where i.purchase_price_cents is not null)::bigint as benefice,
             count(*) filter (where i.purchase_price_cents is null)::int as sans_prix
        from public.sales s
        join public.items i on i.id = s.item_id and i.deleted_at is null
       where i.account_id = a.id
         and (p_from is null or s.sold_at >= p_from)
         and (p_to is null or s.sold_at < p_to)
    ) v on true
    left join lateral (
      select count(*)::int as n, sum(coalesce(i.purchase_price_cents, 0))::bigint as cout
        from public.items i
       where i.account_id = a.id and i.deleted_at is null
         and i.status in ('brouillon', 'photos_a_valider', 'pret', 'publie', 'reserve', 'en_pause')
    ) st on true
   order by a.sort_order, a.created_at
$$;
grant execute on function public.money_by_shop(timestamptz, timestamptz) to authenticated;
