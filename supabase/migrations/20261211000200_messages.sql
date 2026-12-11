-- =====================================================================
-- Messages aux acheteurs (vague 2 des idées reprises de Bleam). Pli ne lit
-- ni n'envoie aucun message Vinted : il prépare le texte, l'utilisateur le
-- copie et l'envoie lui-même.
-- 1. réponses toutes prêtes, modifiables, remplies avec la fiche ;
-- 2. jours d'envoi (pour « je peux l'envoyer demain ») et remises lot Vinted ;
-- 3. acheteurs à relancer (notés à la main, rappel au bout de 24 h).
-- L'après-vente utilise la table reminders (clé « apres:<article>:<étape> »).
-- Idempotent : peut être relancé sans risque.
-- =====================================================================

create table if not exists public.reply_templates (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts on delete cascade,
  key text not null,                 -- dispo, mesures, defauts… ou perso_xxx
  label text not null,
  body text not null,
  sort_order int not null default 0,
  uses int not null default 0,       -- combien de fois copiée
  sales int not null default 0,      -- combien de fois notée « a mené à une vente »
  unique (account_id, key)
);
alter table public.reply_templates enable row level security;
drop policy if exists reply_templates_select on public.reply_templates;
drop policy if exists reply_templates_write on public.reply_templates;
create policy reply_templates_select on public.reply_templates for select to authenticated
  using (account_id in (select private.my_account_ids()));
create policy reply_templates_write on public.reply_templates for all to authenticated
  using (private.can_write(account_id)) with check (private.can_write(account_id));

-- Jours où l'on dépose les colis (0 = dimanche … 6 = samedi) et heure limite du jour.
alter table public.account_settings add column if not exists shipping_days smallint[] not null default '{1,2,3,4,5,6}';
alter table public.account_settings add column if not exists shipping_cutoff text not null default '14:00' check (shipping_cutoff ~ '^[0-2][0-9]:[0-5][0-9]$');
-- Remises lot réglées dans Vinted (Vinted les applique tout seul) : [{"min": 2, "percent": 10}, …]
alter table public.account_settings add column if not exists vinted_bundle_discounts jsonb not null default '[]'::jsonb;

create table if not exists public.buyer_followups (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts on delete cascade,
  item_id uuid references public.items on delete set null,
  buyer text,                        -- pseudo Vinted, noté à la main
  offer_cents int check (offer_cents is null or offer_cents >= 0),
  note text,
  due_at timestamptz not null,
  status text not null default 'a_faire' check (status in ('a_faire', 'fait', 'annule')),
  created_at timestamptz not null default now()
);
create index if not exists buyer_followups_due on public.buyer_followups (account_id, due_at) where status = 'a_faire';
alter table public.buyer_followups enable row level security;
drop policy if exists buyer_followups_select on public.buyer_followups;
drop policy if exists buyer_followups_write on public.buyer_followups;
create policy buyer_followups_select on public.buyer_followups for select to authenticated
  using (account_id in (select private.my_account_ids()));
create policy buyer_followups_write on public.buyer_followups for all to authenticated
  using (private.can_write(account_id)) with check (private.can_write(account_id));
