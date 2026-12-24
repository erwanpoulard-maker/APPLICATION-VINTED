-- =====================================================================
-- Du produit Temu à l'annonce Vinted.
--   * captures : captures d'écran rangées sur le produit (référence privée,
--     jamais envoyées dans une annonce) : [{"path": "...", "sha": "..."}] ;
--   * capture_facts : ce que l'IA y a lu (matière, dimensions, tailles…) ;
--   * item_id : l'article créé une fois le produit reçu et utilisé.
-- Rejouable sans risque.
-- =====================================================================
alter table public.sourcing_products add column if not exists captures jsonb not null default '[]'::jsonb;
alter table public.sourcing_products add column if not exists capture_facts jsonb;
alter table public.sourcing_products add column if not exists item_id uuid references public.items on delete set null;
create index if not exists sourcing_products_item on public.sourcing_products (item_id) where item_id is not null;

-- Fond des photos avec Gemini : le prompt de la personne, transmis mot pour mot.
alter table public.account_settings add column if not exists background_prompt text;
alter table public.account_settings drop constraint if exists account_settings_background_prompt_check;
alter table public.account_settings add constraint account_settings_background_prompt_check
  check (background_prompt is null or length(background_prompt) <= 8000);
