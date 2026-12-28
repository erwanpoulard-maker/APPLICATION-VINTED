-- =====================================================================
-- Le numéro d'article, écrit par la personne : « A1 », « 1.15 », « B3 »…
--
-- C'est le numéro qu'elle note elle-même sur le vêtement ou sur son papier.
-- Vendia en propose un, elle décide. items.code (A-0001) ne change pas : il
-- reste l'identifiant technique (adresses, extension Chrome, bordereaux).
--
-- Deux articles peuvent porter le même numéro (un vendu, puis un nouveau) :
-- Vendia prévient, la base ne bloque pas.
--
-- Rejouable sans risque. N'efface rien : les anciens bacs
-- (items.storage_location) restent dans la base, simplement plus affichés.
-- =====================================================================

alter table public.items add column if not exists numero text;

alter table public.items drop constraint if exists items_numero_lisible;
alter table public.items add constraint items_numero_lisible
  check (numero is null or (numero = btrim(numero) and char_length(numero) between 1 and 20));

comment on column public.items.numero is 'Numéro écrit par la personne sur le vêtement (« 1.15 »). Vide = pas encore numéroté.';

-- La case « Bac » servait déjà à noter l'étiquette de chaque article (A1, A2… A20) :
-- cette étiquette devient son numéro. Un vrai bac, partagé par plusieurs articles,
-- n'est le numéro de personne : il n'est pas repris. Un numéro déjà tapé ne change pas.
-- À relancer juste après la mise en ligne si des bacs ont été remplis entre-temps.
update public.items i
set numero = e.numero
from (
  select id, account_id, numero, cle, count(*) over (partition by account_id, cle) as porteurs
  from (
    select id, account_id, numero, lower(replace(numero, ' ', '')) as cle
    from (
      select id, account_id,
             btrim(left(btrim(regexp_replace(regexp_replace(storage_location, '^\s*bac\s+', '', 'i'), '\s+', ' ', 'g')), 20)) as numero
      from public.items
      where storage_location is not null and deleted_at is null
    ) propre
    where numero <> ''
  ) etiquettes
) e
where e.id = i.id
  and e.porteurs = 1
  and i.numero is null
  and not exists (
    select 1 from public.items autre
    where autre.account_id = e.account_id and autre.id <> e.id and autre.deleted_at is null
      and lower(replace(autre.numero, ' ', '')) = e.cle
  );
