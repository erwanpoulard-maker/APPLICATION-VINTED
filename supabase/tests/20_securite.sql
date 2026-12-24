-- Garde-fous : échoue dès qu'une table ou une fonction ajoutée oublie sa protection.
\set ON_ERROR_STOP 1
\set QUIET 1
\o /dev/null

create or replace function pg_temp.check_none(fautifs text, what text) returns void language plpgsql as $$
begin
  if fautifs is not null then raise exception 'ÉCHEC : % : %', what, fautifs; end if;
  raise notice 'ok : %', what;
end $$;

select pg_temp.check_none(
  (select string_agg(c.relname, ', ') from pg_class c
    where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p') and not c.relrowsecurity),
  'toute table a ses règles RLS activées');

select pg_temp.check_none(
  (select string_agg(tablename || '.' || policyname, ', ') from pg_policies
    where schemaname in ('public', 'storage') and roles && array['public', 'anon']::name[]),
  'aucune règle n''ouvre une table à une personne non connectée');

select pg_temp.check_none(
  (select string_agg(c.relname, ', ') from pg_class c
    where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p', 'v', 'm')
      and has_table_privilege('anon', c.oid, 'select, insert, update, delete, truncate')),
  'une personne non connectée n''a aucun droit sur les tables');

select pg_temp.check_none(
  (select string_agg(c.relname, ', ') from pg_class c
    where c.relnamespace = 'public'::regnamespace and c.relkind in ('v', 'm')
      and not coalesce(c.reloptions::text like '%security_invoker=%', false)),
  'aucune vue ne contourne les règles RLS');

-- Pour une nouvelle fonction : « revoke execute on function … from public, anon; ».
select pg_temp.check_none(
  (select string_agg(p.oid::regprocedure::text, ', ') from pg_proc p
    where p.pronamespace = 'public'::regnamespace and p.prokind = 'f'
      and p.prorettype not in ('trigger'::regtype, 'event_trigger'::regtype)
      and p.proname not in ('signup_info', 'subscription_offer') and has_function_privilege('anon', p.oid, 'execute')),
  'une personne non connectée n''appelle aucune fonction');

select pg_temp.check_none(
  (select string_agg(p.oid::regprocedure::text, ', ') from pg_proc p
    where p.pronamespace in ('public'::regnamespace, 'private'::regnamespace) and p.prosecdef
      and not coalesce(p.proconfig::text like '%search_path=%', false)),
  'toute fonction à droits étendus fixe son search_path');

select pg_temp.check_none(
  (select string_agg(id, ', ') from storage.buckets where public),
  'aucun dossier de fichiers public');

-- Une table créée plus tard reste fermée elle aussi.
create table public.table_oubliee (id int);
select pg_temp.check_none(
  (select 'table_oubliee' where has_table_privilege('anon', 'public.table_oubliee', 'select')),
  'une future table n''est pas lisible sans connexion');
drop table public.table_oubliee;
