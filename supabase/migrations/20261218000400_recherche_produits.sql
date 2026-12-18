-- =====================================================================
-- Recherche de produits : des idées à acheter sur Temu, à utiliser,
-- puis à revendre d'occasion sur Vinted, avec le bénéfice possible.
--   * source : d'où vient l'idée (tendances, capture d'écran, page Temu, saisie) ;
--   * prix Temu payé, prix de revente estimé par l'IA, prix relevés sur Vinted ;
--   * statut : nouveau → gardé / écarté → acheté.
-- Rejouable sans risque.
-- =====================================================================

create table if not exists public.sourcing_products (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts on delete cascade,
  source text not null default 'saisie' check (source in ('tendances', 'capture', 'temu', 'saisie')),
  title text not null check (length(trim(title)) > 0),
  category text,
  search_query text,                       -- mots à taper sur Temu et sur Vinted
  temu_url text,
  temu_goods_id text,                      -- numéro produit Temu, pour ne pas l'importer deux fois
  image_url text,
  temu_price_cents int check (temu_price_cents is null or temu_price_cents >= 0),
  temu_sales text,                         -- « 10K+ vendus », tel qu'affiché
  resale_low_cents int check (resale_low_cents is null or resale_low_cents >= 0),
  resale_high_cents int check (resale_high_cents is null or resale_high_cents >= 0),
  resale_cents int check (resale_cents is null or resale_cents >= 0),
  demand smallint check (demand is null or demand between 1 and 5),
  sell_speed text,                         -- « 1 à 2 semaines »
  risk_level text not null default 'ok' check (risk_level in ('ok', 'attention', 'interdit')),
  risk_note text,
  reasoning text,                          -- pourquoi ça se revend (ou pas)
  vinted_prices_cents int[] not null default '{}',   -- prix relevés sur une page Vinted
  vinted_checked_at timestamptz,
  analyzed_at timestamptz,
  status text not null default 'nouveau' check (status in ('nouveau', 'garde', 'ecarte', 'achete')),
  bought_price_cents int check (bought_price_cents is null or bought_price_cents >= 0),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists sourcing_products_goods
  on public.sourcing_products (account_id, temu_goods_id) where temu_goods_id is not null;
create index if not exists sourcing_products_account on public.sourcing_products (account_id, created_at desc);

alter table public.sourcing_products enable row level security;
drop policy if exists sourcing_products_select on public.sourcing_products;
drop policy if exists sourcing_products_write on public.sourcing_products;
create policy sourcing_products_select on public.sourcing_products for select to authenticated
  using (account_id in (select private.my_account_ids()));
create policy sourcing_products_write on public.sourcing_products for all to authenticated
  using (private.can_write(account_id)) with check (private.can_write(account_id));

create or replace function private.touch_sourcing_product()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
drop trigger if exists sourcing_products_touch on public.sourcing_products;
create trigger sourcing_products_touch before update on public.sourcing_products
  for each row execute function private.touch_sourcing_product();

-- Réglages du calcul : bénéfice minimum visé et frais par vente (emballage…).
alter table public.account_settings add column if not exists sourcing_min_profit_cents int not null default 500;
alter table public.account_settings add column if not exists sourcing_cost_per_sale_cents int not null default 30;
