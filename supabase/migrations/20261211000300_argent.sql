-- =====================================================================
-- L'argent (vague 3 des idées reprises de Bleam) :
-- 1. lots fournisseur : un achat groupé (« PRL1 », 40 pièces pour 120 €)
--    et sa rentabilité (combien vendu, combien rentré, bénéfice) ;
-- 2. livre des recettes : nom de l'acheteur et mode de règlement par vente.
-- La fusion des bordereaux se fait dans le navigateur : rien en base.
-- Idempotent : peut être relancé sans risque.
-- =====================================================================

create table if not exists public.supplier_lots (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts on delete cascade,
  code text not null check (length(trim(code)) > 0),   -- « PRL1 », repris dans la référence des articles
  supplier text,                                       -- fournisseur, friperie, vide-grenier…
  bought_at date,
  total_cost_cents int check (total_cost_cents is null or total_cost_cents >= 0),
  notes text,
  created_at timestamptz not null default now(),
  unique (account_id, code)
);
alter table public.supplier_lots enable row level security;
drop policy if exists supplier_lots_select on public.supplier_lots;
drop policy if exists supplier_lots_write on public.supplier_lots;
create policy supplier_lots_select on public.supplier_lots for select to authenticated
  using (account_id in (select private.my_account_ids()));
create policy supplier_lots_write on public.supplier_lots for all to authenticated
  using (private.can_write(account_id)) with check (private.can_write(account_id));

alter table public.items add column if not exists lot_id uuid references public.supplier_lots on delete set null;
create index if not exists items_lot on public.items (lot_id) where lot_id is not null;

-- Livre des recettes : identité du client et mode de règlement.
alter table public.sales add column if not exists buyer_name text;
alter table public.sales add column if not exists payment_method text not null default 'Vinted';
