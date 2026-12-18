-- =====================================================================
-- Boutiques au quotidien :
--   * déplacer un article vers une autre boutique (erreur d'import), sans rien refaire ;
--   * un coup d'œil sur toutes les boutiques depuis l'accueil.
-- Rejouable sans risque.
-- =====================================================================

-- Les fichiers (photos, bordereaux) d'un article déplacé restent rangés sous le dossier
-- de sa boutique d'origine : on les laisse lisibles depuis toutes SES boutiques.
-- (L'envoi de nouveaux fichiers reste limité à la boutique ouverte.)
drop policy if exists "photos_select_own_account" on storage.objects;
create policy "photos_select_own_account" on storage.objects for select to authenticated
  using (bucket_id in ('photos', 'exports')
    and (storage.foldername(name))[1] in (select id::text from private.my_member_account_ids() as id));
drop policy if exists "photos_update_own_account" on storage.objects;
create policy "photos_update_own_account" on storage.objects for update to authenticated
  using (bucket_id = 'photos'
    and (storage.foldername(name))[1] in (select id::text from private.my_member_account_ids() as id));
drop policy if exists "photos_delete_own_account" on storage.objects;
create policy "photos_delete_own_account" on storage.objects for delete to authenticated
  using (bucket_id = 'photos'
    and (storage.foldername(name))[1] in (select id::text from private.my_member_account_ids() as id));
drop policy if exists "bordereaux_select_own_account" on storage.objects;
create policy "bordereaux_select_own_account" on storage.objects for select to authenticated
  using (bucket_id = 'bordereaux'
    and (storage.foldername(name))[1] in (select id::text from private.my_member_account_ids() as id));
drop policy if exists "bordereaux_update_own_account" on storage.objects;
create policy "bordereaux_update_own_account" on storage.objects for update to authenticated
  using (bucket_id = 'bordereaux'
    and (storage.foldername(name))[1] in (select id::text from private.my_member_account_ids() as id));
drop policy if exists "bordereaux_delete_own_account" on storage.objects;
create policy "bordereaux_delete_own_account" on storage.objects for delete to authenticated
  using (bucket_id = 'bordereaux'
    and (storage.foldername(name))[1] in (select id::text from private.my_member_account_ids() as id));

-- Le numéro et la boutique d'un article ne changent jamais… sauf par move_item_to_shop.
create or replace function private.protect_item_identity()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (new.item_number <> old.item_number or new.code <> old.code or new.account_id <> old.account_id)
     and coalesce(current_setting('vendia.moving_item', true), '') <> old.id::text then
    raise exception 'Le numéro et le compte d''un article ne peuvent pas être modifiés';
  end if;
  new.updated_at := now();
  new.version := old.version + 1;
  return new;
end;
$$;

-- Déplacer un article de la boutique ouverte vers une autre de SES boutiques.
-- Il prend un numéro de la boutique d'arrivée (M-0001…) ; photos, mesures, défauts,
-- prix, ventes et bordereau le suivent. Renvoie le nouveau numéro.
create or replace function public.move_item_to_shop(p_item uuid, p_target uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_item public.items;
  v_num int;
  v_prefix text;
  v_code text;
  v_brand uuid;
  v_cat uuid;
  v_oldcat public.categories;
begin
  select * into v_item from public.items where id = p_item;
  if v_item.id is null or not private.can_write(v_item.account_id) then
    raise exception 'Article introuvable dans la boutique ouverte';
  end if;
  if not private.is_owner(p_target) then raise exception 'Boutique introuvable'; end if;
  if p_target = v_item.account_id then return v_item.code; end if;

  -- Nouveau numéro dans la boutique d'arrivée.
  update public.account_settings
     set next_item_number = next_item_number + 1
   where account_id = p_target
  returning next_item_number - 1, item_code_prefix into v_num, v_prefix;
  if v_num is null then raise exception 'Réglages de la boutique introuvables'; end if;
  v_code := v_prefix || '-' || lpad(v_num::text, 4, '0');

  -- Marque : la même dans la boutique d'arrivée (créée si besoin).
  if v_item.brand_id is not null then
    insert into public.brands (account_id, name)
    select p_target, b.name from public.brands b where b.id = v_item.brand_id
    on conflict do nothing;
    select t.id into v_brand from public.brands t
      join public.brands b on b.id = v_item.brand_id and t.normalized = b.normalized
     where t.account_id = p_target limit 1;
  end if;

  -- Catégorie : partagée, ou la même (même clé) dans la boutique d'arrivée, copiée si besoin.
  if v_item.category_id is not null then
    select * into v_oldcat from public.categories where id = v_item.category_id;
    if v_oldcat.account_id is null then
      v_cat := v_oldcat.id;
    else
      select id into v_cat from public.categories
       where account_id = p_target and ((v_oldcat.key is not null and key = v_oldcat.key) or (v_oldcat.key is null and name = v_oldcat.name))
       limit 1;
      if v_cat is null then
        insert into public.categories (account_id, key, name, vinted_path, sort_order)
        values (p_target, v_oldcat.key, v_oldcat.name, v_oldcat.vinted_path, v_oldcat.sort_order)
        returning id into v_cat;
        insert into public.measure_definitions (category_id, key, label, unit, required, sort_order)
        select v_cat, key, label, unit, required, sort_order from public.measure_definitions where category_id = v_oldcat.id;
      end if;
      -- Les mesures suivent la définition de même clé.
      update public.item_measurements m
         set measure_definition_id = n.id
        from public.measure_definitions o, public.measure_definitions n
       where m.item_id = p_item and o.id = m.measure_definition_id
         and n.category_id = v_cat and n.key = o.key;
    end if;
  end if;

  perform set_config('vendia.moving_item', p_item::text, true);
  update public.items
     set account_id = p_target, item_number = v_num, code = v_code,
         brand_id = v_brand, category_id = v_cat,
         shoot_session_id = null, listing_template_id = null, lot_id = null
   where id = p_item;
  perform set_config('vendia.moving_item', '', true);

  update public.photos set account_id = p_target where item_id = p_item;
  update public.reminders set account_id = p_target where item_id = p_item;
  update public.buyer_followups set account_id = p_target where item_id = p_item;
  delete from public.description_examples where item_id = p_item;
  return v_code;
end;
$$;
grant execute on function public.move_item_to_shop(uuid, uuid) to authenticated;

-- Accueil : ce qui attend dans chaque boutique, sans basculer.
create or replace function public.shops_overview()
returns table (id uuid, name text, prefix text, active boolean, a_preparer int, prets int, en_vente int, a_expedier int)
language sql
stable
security definer
set search_path = ''
as $$
  select a.id, a.name, s.item_code_prefix, a.id in (select private.my_account_ids()),
         count(i.id) filter (where i.status in ('brouillon', 'photos_a_valider'))::int,
         count(i.id) filter (where i.status = 'pret')::int,
         count(i.id) filter (where i.status in ('publie', 'reserve', 'en_pause'))::int,
         count(i.id) filter (where i.status = 'vendu')::int
    from public.accounts a
    join public.account_members m on m.account_id = a.id and m.user_id = auth.uid()
    left join public.account_settings s on s.account_id = a.id
    left join public.items i on i.account_id = a.id and i.deleted_at is null
   group by a.id, a.name, s.item_code_prefix, a.sort_order, a.created_at
   order by a.sort_order, a.created_at
$$;
grant execute on function public.shops_overview() to authenticated;
