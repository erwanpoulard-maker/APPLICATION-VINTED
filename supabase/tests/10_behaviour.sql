-- Vérifie le comportement du schéma : numéros d'article, isolation entre comptes,
-- protections, rappels sans doublon. Échoue (ON_ERROR_STOP) au premier écart.
\set ON_ERROR_STOP 1
\set QUIET 1
\o /dev/null

create function pg_temp.check(ok boolean, what text) returns void language plpgsql as $$
begin
  if not ok then raise exception 'ÉCHEC : %', what; end if;
  raise notice 'ok : %', what;
end $$;

insert into auth.users values
  ('11111111-1111-1111-1111-111111111111', 'a@example.test'),
  ('22222222-2222-2222-2222-222222222222', 'b@example.test');

select pg_temp.check((select count(*) from accounts) = 2, 'un compte créé par inscription');
select pg_temp.check((select count(*) from text_templates) = 4, 'modèles de titre et description copiés');

-- Utilisateur A
set role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
insert into items (account_id, title) select account_id, 'Pull Tommy' from account_members;
insert into items (account_id, title) select account_id, 'Jean Levis' from account_members;
select pg_temp.check((select array_agg(code order by item_number) from items) = array['A-0001', 'A-0002'], 'numéros A-0001, A-0002 attribués par la base');

insert into brands (account_id, name) select account_id, '  Ralph   LAURÉN ' from account_members;
select pg_temp.check((select normalized from brands) = 'ralph lauren', 'marque normalisée');

insert into price_history (item_id, price_cents, kind) select id, 2600, 'mise_en_ligne' from items where item_number = 1;
insert into price_history (item_id, price_cents, kind) select id, 400, 'achat' from items where item_number = 1;
select pg_temp.check((select current_price_cents from items where item_number = 1) = 2600, 'prix courant = dernier prix hors achat');

update items set status = 'publie' where item_number = 1;
select pg_temp.check((select count(*) from item_status_history) = 3, 'historique des statuts');

do $$ begin
  update account_settings set next_item_number = 1;
  raise exception 'compteur modifiable';
exception when others then
  if sqlerrm = 'compteur modifiable' then raise; end if;
end $$;
do $$ begin
  update items set code = 'A-9999' where item_number = 1;
  raise exception 'numéro modifiable';
exception when others then
  if sqlerrm = 'numéro modifiable' then raise; end if;
end $$;
select pg_temp.check(true, 'compteur et numéro protégés');

insert into listings (item_id, listed_at) select id, now() - interval '20 days' from items where item_number = 1;

insert into advice_sheets (account_id, slug, theme, title, body) select account_id, 'grade-b', 'prix', 'Grade B', 'texte' from account_members;
update advice_sheets set body = 'texte modifié' where slug = 'grade-b';
select pg_temp.check((select updated_at >= created_at from advice_sheets), 'fiche conseil modifiable');

-- Utilisateur B : ne voit rien de A, numérotation indépendante
select set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', false);
select pg_temp.check((select count(*) from items) = 0, 'B ne voit pas les articles de A');
select pg_temp.check((select count(*) from price_history) = 0, 'B ne voit pas les prix de A');
select pg_temp.check((select count(*) from audit_log) = 0, 'B ne voit pas le journal de A');
select pg_temp.check((select count(*) from advice_sheets) = 0, 'B ne voit pas les fiches de A');
insert into advice_sheets (account_id, slug, theme, title, body) select account_id, 'grade-b', 'prix', 'Grade B', 'texte' from account_members;
select pg_temp.check((select count(*) from advice_sheets) = 1, 'même identifiant de fiche possible dans un autre compte');
select pg_temp.check((select count(*) from size_guides where brand = 'Levi''s') = 2, 'barèmes Levi''s fournis lisibles par tous');
select pg_temp.check((select (data->'waist'->8->>'w')::int = 32 and data->'waist'->8->>'fr' = '42' from size_guides where audience = 'homme'), 'W32 = 42 FR indicatif');
insert into size_guides (account_id, brand, garment, audience, data) select account_id, 'Diesel', 'jean', 'homme', '{"waist":[],"inseam":[]}' from account_members;
select pg_temp.check((select count(*) from size_guides) = 3, 'un compte peut ajouter son barème');
insert into items (account_id, title) select account_id, 'B premier' from account_members;
select pg_temp.check((select code from items) = 'A-0001', 'numérotation propre à chaque compte');
reset role;

do $$
declare a uuid;
begin
  select account_id into a from account_members where user_id = '11111111-1111-1111-1111-111111111111';
  set local role authenticated;
  perform set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', true);
  begin
    insert into items (account_id, title) values (a, 'intrus');
    raise exception 'intrusion acceptée';
  exception when others then
    if sqlerrm = 'intrusion acceptée' then raise; end if;
  end;
end $$;
reset role;
select pg_temp.check(true, 'B ne peut pas écrire chez A');

-- Rappels : idempotents
select pg_temp.check(private.generate_due_reminders() = 1, 'rappel créé à J-1 de l''échéance de 21 jours');
select pg_temp.check(private.generate_due_reminders() = 0, 'relancer la tâche ne crée pas de doublon');
select pg_temp.check((select count(*) from job_runs where status = 'ok') = 2, 'exécutions journalisées');

-- Plusieurs boutiques : A crée la boutique de sa mère.
set role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
select pg_temp.check((select count(*) from items) = 2, 'boutique de départ : ses 2 articles');
do $$ begin
  perform create_shop('Maman', 'a');
  raise exception 'lettre en double acceptée';
exception when others then
  if sqlerrm = 'lettre en double acceptée' then raise; end if;
end $$;
select create_shop('Maman', 'm');
select pg_temp.check((select count(*) from accounts) = 2, 'les deux boutiques sont listées');
select pg_temp.check((select count(*) from items) = 0, 'la nouvelle boutique ouverte est vide');
insert into items (account_id, title) values (current_account_id(), 'Robe Maman');
select pg_temp.check((select code from items) = 'M-0001', 'numéro M-0001 dans la boutique de Maman');
select pg_temp.check((select count(*) from text_templates) = 2, 'modèles copiés dans la nouvelle boutique');
do $$
declare first uuid;
begin
  select a.id into first from accounts a where a.name <> 'Maman';
  begin
    insert into items (account_id, title) values (first, 'mauvaise boutique');
    raise exception 'écriture hors boutique ouverte acceptée';
  exception when others then
    if sqlerrm = 'écriture hors boutique ouverte acceptée' then raise; end if;
  end;
  perform set_active_account(first);
end $$;
select pg_temp.check((select count(*) from items) = 2 and not exists (select 1 from items where title = 'Robe Maman'), 'retour à sa boutique : rien de Maman');
select link_vinted_account((select id from accounts where name = 'Maman'), '123', 'maman.v');
do $$ begin
  perform link_vinted_account(current_account_id(), '123', 'x');
  raise exception 'compte Vinted relié deux fois';
exception when others then
  if sqlerrm = 'compte Vinted relié deux fois' then raise; end if;
end $$;
select pg_temp.check((select vinted_login from accounts where name = 'Maman') = 'maman.v', 'compte Vinted relié à Maman');
reset role;
set role authenticated;
select set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', false);
select pg_temp.check((select count(*) from accounts) = 1, 'B ne voit pas les boutiques de A');
do $$ begin
  perform set_active_account((select account_id from account_members where user_id = '11111111-1111-1111-1111-111111111111' limit 1));
  raise exception 'B ouvre une boutique de A';
exception when others then
  if sqlerrm = 'B ouvre une boutique de A' then raise; end if;
end $$;
reset role;
select pg_temp.check(true, 'B ne peut pas ouvrir une boutique de A');
set role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
select pg_temp.check((select string_agg(prefix || ':' || active::text, ',' order by sort_order) from my_shops()) = 'A:true,M:false', 'liste des boutiques avec la boutique ouverte');
reset role;
