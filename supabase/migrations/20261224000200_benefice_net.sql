-- Le vrai bénéfice : money_by_shop retire aussi les frais et l'envoi notés sur chaque vente
-- (colonnes sales.fees_cents et sales.shipping_cents, présentes depuis le début).
-- Aucune donnée modifiée. Idempotent : peut être relancé sans risque.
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
             sum(s.sale_price_cents - i.purchase_price_cents - s.fees_cents - s.shipping_cents) filter (where i.purchase_price_cents is not null)::bigint as benefice,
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
