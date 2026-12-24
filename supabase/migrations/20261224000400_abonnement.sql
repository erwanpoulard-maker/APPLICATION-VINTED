-- =====================================================================
-- Abonnement payant (Stripe). À passer APRÈS « comptes et essais ».
--   * access_config : prix par mois et coordonnées du vendeur (affichées aux clients) ;
--   * user_access : ce que Stripe dit de l'abonnement de la personne ;
--   * subscription_sync : seul chemin d'écriture, réservé au serveur (clé secrète) ;
--   * « fini » : l'abonnement s'est arrêté, on lit encore ses données, on n'écrit plus.
-- Aucun numéro de carte ne passe ici : Stripe les garde.
-- Rejouable sans risque.
-- =====================================================================

alter table public.access_config
  add column if not exists price_cents int not null default 1490 check (price_cents between 100 and 50000),
  add column if not exists seller_name text not null default '',
  add column if not exists seller_address text not null default '',
  add column if not exists seller_siren text not null default '',
  add column if not exists seller_email text not null default '',
  add column if not exists seller_phone text not null default '',
  add column if not exists seller_vat text not null default '',
  add column if not exists seller_mediator text not null default '';

alter table public.user_access
  add column if not exists stripe_customer_id text unique,
  add column if not exists stripe_subscription_id text,
  add column if not exists subscription_status text,
  add column if not exists period_end timestamptz,
  add column if not exists cancel_at timestamptz,
  add column if not exists subscribed_at timestamptz,
  add column if not exists withdrawn_at timestamptz,
  add column if not exists synced_at timestamptz;

alter table public.user_access drop constraint if exists user_access_status_check;
alter table public.user_access add constraint user_access_status_check
  check (status in ('proprietaire', 'essai', 'offert', 'paye', 'fini', 'coupe'));

create or replace function private.has_access()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((
    select case status when 'essai' then trial_ends_at > now() when 'coupe' then false when 'fini' then false else true end
      from public.user_access where user_id = auth.uid()), false)
$$;
grant execute on function private.has_access() to authenticated;

-- Un lien de remise sert aussi à revenir après un abonnement terminé.
create or replace function public.redeem_discount(p_code text)
returns int
language plpgsql security definer set search_path = '' as $$
declare
  v_access public.user_access;
  v_percent int;
begin
  select * into v_access from public.user_access where user_id = auth.uid() for update;
  if v_access.user_id is null or v_access.status not in ('essai', 'fini') then raise exception 'Remise impossible sur ce compte'; end if;
  v_percent := private.discount_percent(p_code);
  if v_percent is null or v_percent <= coalesce(v_access.discount_percent, 0) then return null; end if;
  v_percent := private.claim_discount(p_code);
  if v_percent is null then return null; end if;
  update public.user_access
     set status = case when v_percent = 100 then 'offert' else status end,
         trial_ends_at = case when v_percent = 100 then null else trial_ends_at end,
         discount_percent = v_percent, discount_code = lower(btrim(p_code)),
         ai_used = case when v_percent = 100 then 0 else ai_used end
   where user_id = auth.uid();
  return v_percent;
end;
$$;

-- Prix et vendeur : visibles de tous, c'est ce que montrent les pages Abonnement et Conditions.
create or replace function public.subscription_offer()
returns table (price_cents int, trial_days int, seller_name text, seller_address text, seller_siren text,
               seller_email text, seller_phone text, seller_vat text, seller_mediator text)
language sql stable security definer set search_path = '' as $$
  select c.price_cents, c.trial_days, c.seller_name, c.seller_address, c.seller_siren,
         c.seller_email, c.seller_phone, c.seller_vat, c.seller_mediator
    from public.access_config c
$$;
grant execute on function public.subscription_offer() to anon, authenticated;

-- ---------- Réservé au serveur ----------
-- Vérifié dans la fonction elle-même, en plus des droits plus bas : un droit redonné
-- par erreur à toutes les personnes connectées ne doit pas offrir l'abonnement.
create or replace function private.require_server()
returns void language plpgsql stable set search_path = '' as $$
begin
  if current_setting('role', true) is distinct from 'service_role' then raise exception 'Réservé au serveur'; end if;
end;
$$;

-- Garde le numéro de client Stripe de la personne, avant son premier paiement.
create or replace function public.subscription_customer(p_user uuid, p_customer text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_server();
  update public.user_access set stripe_customer_id = p_customer where user_id = p_user;
end;
$$;

-- Recopie ce que Stripe dit, retrouvé par son numéro de client.
-- p_read_at : heure de lecture chez Stripe ; une lecture plus ancienne que la dernière est ignorée.
-- Un accès offert, coupé ou propriétaire ne change jamais ici.
create or replace function public.subscription_sync(p_customer text, p_subscription text, p_status text,
  p_period_end timestamptz, p_cancel_at timestamptz, p_started_at timestamptz, p_read_at timestamptz)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_open boolean := coalesce(p_status in ('active', 'trialing', 'past_due'), false);
begin
  perform private.require_server();
  update public.user_access u
     set stripe_subscription_id = p_subscription, subscription_status = p_status,
         period_end = p_period_end, cancel_at = p_cancel_at, subscribed_at = p_started_at, synced_at = p_read_at,
         status = case
           when v_open and u.status in ('essai', 'fini') then 'paye'
           when not v_open and u.status = 'paye' then 'fini'
           else u.status end,
         ai_used = case when v_open and u.status = 'essai' then 0 else u.ai_used end
   where u.stripe_customer_id = p_customer and (u.synced_at is null or u.synced_at <= p_read_at);
end;
$$;

-- La personne renonce dans les 14 jours : le propriétaire doit la rembourser.
create or replace function public.subscription_withdraw(p_user uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_server();
  update public.user_access set withdrawn_at = now() where user_id = p_user;
end;
$$;

-- ---------- Réservé au propriétaire de Vendia ----------
create or replace function public.owner_subscribers()
returns table (user_id uuid, stripe_customer_id text, subscription_status text, period_end timestamptz, cancel_at timestamptz, withdrawn_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_app_owner();
  return query select a.user_id, a.stripe_customer_id, a.subscription_status, a.period_end, a.cancel_at, a.withdrawn_at
                 from public.user_access a where a.stripe_customer_id is not null;
end;
$$;

create or replace function public.owner_set_offer(p_price_cents int, p_name text, p_address text, p_siren text,
  p_email text, p_phone text, p_vat text, p_mediator text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_app_owner();
  update public.access_config c
     set price_cents = p_price_cents, seller_name = left(btrim(p_name), 120), seller_address = left(btrim(p_address), 300),
         seller_siren = left(btrim(p_siren), 20), seller_email = left(btrim(p_email), 120), seller_phone = left(btrim(p_phone), 30),
         seller_vat = left(btrim(p_vat), 120), seller_mediator = left(btrim(p_mediator), 300)
   where c.id;
end;
$$;

do $$
declare f text;
begin
  foreach f in array array['owner_subscribers()', 'owner_set_offer(int, text, text, text, text, text, text, text)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
  foreach f in array array['subscription_customer(uuid, text)', 'subscription_withdraw(uuid)',
    'subscription_sync(text, text, text, timestamptz, timestamptz, timestamptz, timestamptz)'] loop
    execute format('revoke execute on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $$;
