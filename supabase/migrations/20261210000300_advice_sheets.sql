-- =====================================================================
-- Fiches de conseils (base de connaissances) propres à chaque compte.
-- Les fiches fournies par l'application sont ajoutées par l'app à la
-- première visite de la page Conseils ; le vendeur peut les modifier
-- et en écrire de nouvelles. Idempotent : relançable sans erreur.
-- =====================================================================

create table if not exists public.advice_sheets (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts on delete cascade,
  slug text not null,                         -- identifiant lisible, unique par compte
  theme text not null,                        -- photos, preparation, prix, annonces, visibilite, activite, fiscalite, support, plateformes
  title text not null,
  summary text not null default '',           -- une phrase : l'essentiel
  body text not null default '',              -- texte simple : paragraphes, listes « - », intertitres « ## »
  tags text[] not null default '{}',          -- mots-clés pour relier la fiche aux articles
  source text,                                -- d'où vient le conseil (vos guides, vous, ...)
  builtin boolean not null default false,     -- fournie par l'application
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (account_id, slug)
);

create index if not exists advice_sheets_theme_idx on public.advice_sheets (account_id, theme, sort_order);

alter table public.advice_sheets enable row level security;

drop policy if exists advice_sheets_select on public.advice_sheets;
drop policy if exists advice_sheets_insert on public.advice_sheets;
drop policy if exists advice_sheets_update on public.advice_sheets;
drop policy if exists advice_sheets_delete on public.advice_sheets;
create policy advice_sheets_select on public.advice_sheets for select to authenticated
  using (account_id in (select private.my_account_ids()));
create policy advice_sheets_insert on public.advice_sheets for insert to authenticated
  with check (private.can_write(account_id));
create policy advice_sheets_update on public.advice_sheets for update to authenticated
  using (private.can_write(account_id)) with check (private.can_write(account_id));
create policy advice_sheets_delete on public.advice_sheets for delete to authenticated
  using (private.can_write(account_id));

create or replace function private.touch_advice_sheet()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists advice_sheets_touch on public.advice_sheets;
create trigger advice_sheets_touch
  before update on public.advice_sheets
  for each row execute function private.touch_advice_sheet();
