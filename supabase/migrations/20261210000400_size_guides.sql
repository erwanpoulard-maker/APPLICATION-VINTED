-- =====================================================================
-- Barèmes de tailles (jeans) : des mesures à plat vers W, L et FR.
-- Lignes à account_id nul = barèmes fournis par l'application, lisibles par
-- tous ; un compte peut ajouter les siens (autres marques). Idempotent.
-- =====================================================================

create table if not exists public.size_guides (
  id uuid primary key default gen_random_uuid(),
  account_id uuid references public.accounts on delete cascade,  -- null = fourni par l'application
  brand text not null,             -- « Levi's » ; « * » = barème de repli pour toutes les marques
  garment text not null,           -- jean
  audience text not null,          -- homme, femme
  data jsonb not null,             -- waist [{w, flat_cm, fr}], inseam [{l, cm}], fits [{model, fit, leg_opening_flat_cm}]
  source text,
  updated_at timestamptz not null default now()
);

create unique index if not exists size_guides_unique
  on public.size_guides (coalesce(account_id, '00000000-0000-0000-0000-000000000000'::uuid), lower(brand), garment, audience);

alter table public.size_guides enable row level security;

drop policy if exists size_guides_select on public.size_guides;
drop policy if exists size_guides_write on public.size_guides;
create policy size_guides_select on public.size_guides for select to authenticated
  using (account_id is null or account_id in (select private.my_account_ids()));
create policy size_guides_write on public.size_guides for all to authenticated
  using (account_id is not null and private.can_write(account_id))
  with check (account_id is not null and private.can_write(account_id));

delete from public.size_guides where account_id is null and lower(brand) = 'levi''s' and garment = 'jean';
insert into public.size_guides (account_id, brand, garment, audience, data, source) values
  (null, 'Levi''s', 'jean', 'homme', '{"waist": [{"w": 24, "flat_cm": 30.5, "fr": "34"}, {"w": 25, "flat_cm": 31.8, "fr": "34"}, {"w": 26, "flat_cm": 33.0, "fr": "36"}, {"w": 27, "flat_cm": 34.3, "fr": "36"}, {"w": 28, "flat_cm": 35.6, "fr": "38"}, {"w": 29, "flat_cm": 36.8, "fr": "38"}, {"w": 30, "flat_cm": 38.1, "fr": "40"}, {"w": 31, "flat_cm": 39.4, "fr": "40"}, {"w": 32, "flat_cm": 40.6, "fr": "42"}, {"w": 33, "flat_cm": 41.9, "fr": "42"}, {"w": 34, "flat_cm": 43.2, "fr": "44"}, {"w": 35, "flat_cm": 44.5, "fr": "44"}, {"w": 36, "flat_cm": 45.7, "fr": "46"}, {"w": 38, "flat_cm": 48.3, "fr": "48"}, {"w": 40, "flat_cm": 50.8, "fr": "50"}, {"w": 42, "flat_cm": 53.3, "fr": "52"}, {"w": 44, "flat_cm": 55.9, "fr": "54"}], "inseam": [{"l": 30, "cm": 76.2}, {"l": 32, "cm": 81.3}, {"l": 34, "cm": 86.4}, {"l": 36, "cm": 91.4}, {"l": 38, "cm": 96.5}], "fits": [{"model": "512", "fit": "slim taper", "leg_opening_flat_cm": 16.2}, {"model": "511", "fit": "slim", "leg_opening_flat_cm": 18.4}, {"model": "501", "fit": "droite", "leg_opening_flat_cm": 20.3}, {"model": "501", "fit": "droite", "leg_opening_flat_cm": 21.6}], "fits_ref_w": 32, "fr_note": "FR indicatif, non officiel : règle « W + 10 », arrondie à la taille paire en dessous pour les W impairs (W33 → 42)."}'::jsonb, 'Guide des tailles et mesures des jeans Levi''s (déc. 2026) : levi.com size chart et fiches 501, 511, 512 en taille 32.'),
  (null, 'Levi''s', 'jean', 'femme', '{"waist": [{"w": 23, "flat_cm": 29.2, "fr": "30"}, {"w": 24, "flat_cm": 30.5, "fr": "32"}, {"w": 25, "flat_cm": 31.8, "fr": "34"}, {"w": 26, "flat_cm": 33.0, "fr": "36"}, {"w": 27, "flat_cm": 34.3, "fr": null}, {"w": 28, "flat_cm": 35.6, "fr": null}, {"w": 29, "flat_cm": 36.8, "fr": null}, {"w": 30, "flat_cm": 38.1, "fr": null}, {"w": 31, "flat_cm": 39.4, "fr": null}, {"w": 32, "flat_cm": 40.6, "fr": null}, {"w": 33, "flat_cm": 41.9, "fr": null}, {"w": 34, "flat_cm": 43.2, "fr": null}], "inseam": [{"l": 30, "cm": 76.2}, {"l": 32, "cm": 81.3}, {"l": 34, "cm": 86.4}, {"l": 36, "cm": 91.4}, {"l": 38, "cm": 96.5}], "fits": [], "fr_note": "FR officiel Levi''s connu seulement de W23 à W26 ; au-delà, pas de FR plutôt qu''un chiffre inventé."}'::jsonb, 'Guide des tailles et mesures des jeans Levi''s (déc. 2026) : levi.com size chart et fiches 501, 511, 512 en taille 32.');
