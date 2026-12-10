-- Prix en trois niveaux : prix affiché (current_price_cents, déjà là),
-- prix visé et prix plancher. Plus la marge minimale acceptée par article,
-- réglée une fois pour tout le compte.
alter table public.items add column if not exists target_price_cents int check (target_price_cents is null or target_price_cents >= 0);
alter table public.items add column if not exists floor_price_cents int check (floor_price_cents is null or floor_price_cents >= 0);
alter table public.account_settings add column if not exists min_margin_cents int not null default 0 check (min_margin_cents >= 0);
