-- =====================================================================
-- Recherche de produits, suite : qualité et concurrence.
--   * matières, note de qualité, niveau comparé aux marques, tenue à l'usage ;
--   * saison de vente, taille du colis ;
--   * note et avis Temu, fiche technique lue sur Temu ;
--   * relevé Vinted détaillé (favoris, état des annonces) ;
--   * analyse approfondie d'un produit.
-- Rejouable sans risque.
-- =====================================================================

alter table public.sourcing_products add column if not exists materials text;
alter table public.sourcing_products add column if not exists quality_score smallint check (quality_score is null or quality_score between 1 and 10);
alter table public.sourcing_products add column if not exists quality_tier text check (quality_tier is null or quality_tier in ('tres_bas', 'entree', 'milieu', 'bon', 'premium'));
alter table public.sourcing_products add column if not exists quality_note text;
alter table public.sourcing_products add column if not exists durability text;
alter table public.sourcing_products add column if not exists season text;
alter table public.sourcing_products add column if not exists shipping_size text check (shipping_size is null or shipping_size in ('petit', 'moyen', 'grand'));
alter table public.sourcing_products add column if not exists temu_rating numeric(2, 1);
alter table public.sourcing_products add column if not exists temu_reviews int;
alter table public.sourcing_products add column if not exists temu_specs text;
alter table public.sourcing_products add column if not exists vinted_snapshot jsonb;
alter table public.sourcing_products add column if not exists deep_analysis jsonb;
alter table public.sourcing_products add column if not exists deep_at timestamptz;
