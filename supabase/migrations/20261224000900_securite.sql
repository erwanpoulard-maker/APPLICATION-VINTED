-- =====================================================================
-- Une protection de plus : une personne NON connectée n'a plus aucun droit
-- sur les tables ni sur les fonctions.
--
-- Les règles RLS ne lui laissaient déjà rien voir. Mais si une future table
-- oubliait ses règles, la clé publique du site aurait suffi à la lire :
-- ce n'est plus possible.
-- Rejouable sans risque. Ne touche à aucune donnée.
-- =====================================================================

-- Filet : toute table de l'application a ses règles activées.
do $$
declare t regclass;
begin
  for t in select c.oid::regclass from pg_class c
            where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p') and not c.relrowsecurity
  loop
    execute format('alter table %s enable row level security', t);
  end loop;
end $$;

-- Tables et compteurs, ceux d'aujourd'hui et ceux créés plus tard.
revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;
alter default privileges in schema public revoke all on tables from anon;
alter default privileges in schema public revoke all on sequences from anon;

-- Une personne connectée n'a jamais besoin de vider une table entière (les règles RLS ne couvrent pas ce geste).
revoke truncate, references, trigger on all tables in schema public from authenticated;
alter default privileges in schema public revoke truncate, references, trigger on tables from authenticated;

-- Fonctions : fermées aux personnes non connectées, sauf signup_info (page d'inscription) et
-- subscription_offer (prix affiché). Une personne connectée garde les siennes, sans en gagner :
-- celles réservées au serveur (paiement) le restent.
do $$
declare
  f regprocedure;
  connecte boolean;
begin
  for f in select p.oid::regprocedure from pg_proc p
            where p.pronamespace = 'public'::regnamespace and p.prokind = 'f'
              and p.proowner = (select oid from pg_roles where rolname = current_user)
              and p.prorettype not in ('trigger'::regtype, 'event_trigger'::regtype)
              and p.proname not in ('signup_info', 'subscription_offer')
  loop
    connecte := has_function_privilege('authenticated', f, 'execute');
    execute format('revoke execute on function %s from public, anon', f);
    if connecte then execute format('grant execute on function %s to authenticated', f); end if;
  end loop;
end $$;
alter default privileges in schema public revoke execute on functions from anon;
