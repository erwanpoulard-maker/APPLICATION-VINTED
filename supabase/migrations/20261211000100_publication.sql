-- =====================================================================
-- Publication plus rapide (vague 1 des idées reprises de Bleam, sans rien
-- qui agisse sur Vinted) :
-- 1. modèles d'annonce à trous, nommés, éventuellement liés à une catégorie ;
-- 2. planning de publication (combien par jour, à quelle heure, quels jours) ;
-- 3. cycle de vie en rappels (J+7 : proposer une baisse, J+14 : proposer de
--    republier soi-même…). L'application propose, l'utilisateur clique.
-- Idempotent : peut être relancé sans risque.
-- =====================================================================

create table if not exists public.listing_templates (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts on delete cascade,
  name text not null check (length(trim(name)) > 0),          -- « Jean Levi's », « Pull laine »
  category_key text,                                          -- catégorie du catalogue ; ses sous-catégories en profitent aussi
  title_template text not null,
  description_template text not null,
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists listing_templates_account on public.listing_templates (account_id, sort_order);

alter table public.listing_templates enable row level security;
drop policy if exists listing_templates_select on public.listing_templates;
drop policy if exists listing_templates_write on public.listing_templates;
create policy listing_templates_select on public.listing_templates for select to authenticated
  using (account_id in (select private.my_account_ids()));
create policy listing_templates_write on public.listing_templates for all to authenticated
  using (private.can_write(account_id)) with check (private.can_write(account_id));

-- Modèle choisi pour un article (null = automatique : celui de sa catégorie, sinon le modèle général).
alter table public.items add column if not exists listing_template_id uuid references public.listing_templates on delete set null;

-- Planning de publication.
alter table public.account_settings add column if not exists publish_per_day int not null default 5 check (publish_per_day between 1 and 50);
alter table public.account_settings add column if not exists publish_time text not null default '17:00' check (publish_time ~ '^[0-2][0-9]:[0-5][0-9]$');
-- Jours de publication : 0 = dimanche … 6 = samedi.
alter table public.account_settings add column if not exists publish_days smallint[] not null default '{1,2,3,4,5,6,0}';

-- Cycle de vie : étapes proposées après la mise en vente.
alter table public.account_settings add column if not exists lifecycle_rules jsonb not null
  default '[{"day": 7, "action": "baisse", "percent": 10}, {"day": 14, "action": "republier"}, {"day": 21, "action": "baisse", "percent": 10}]'::jsonb;
