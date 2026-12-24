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

insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'a@example.test');
insert into auth.users (id, email) values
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

-- Déplacer un article vers la boutique de Maman.
set role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
update items set brand_id = (select id from brands limit 1) where title = 'Pull Tommy';
select pg_temp.check(move_item_to_shop((select id from items where title = 'Pull Tommy'), (select id from accounts where name = 'Maman')) = 'M-0002', 'article déplacé : nouveau numéro M-0002');
select pg_temp.check(not exists (select 1 from items where title = 'Pull Tommy'), 'il quitte la boutique ouverte');
select set_active_account((select id from accounts where name = 'Maman'));
select pg_temp.check((select b.normalized from items i join brands b on b.id = i.brand_id where i.title = 'Pull Tommy') = 'ralph lauren', 'sa marque le suit dans la boutique de Maman');
select pg_temp.check((select count(*) from price_history p join items i on i.id = p.item_id where i.title = 'Pull Tommy') >= 1, 'son historique de prix le suit');
select pg_temp.check((select string_agg(prefix || ':' || a_preparer || '/' || en_vente, ',' order by prefix) from shops_overview()) is not null, 'vue d''ensemble des boutiques');
do $$ begin
  update items set code = 'X-1' where title = 'Pull Tommy';
  raise exception 'code modifié à la main';
exception when others then
  if sqlerrm = 'code modifié à la main' then raise; end if;
end $$;
reset role;
select pg_temp.check(true, 'le numéro reste protégé hors déplacement');

-- Suivi du stock Temu : la surveillance continue quelle que soit la boutique ouverte,
-- un relevé plus ancien ne remplace pas le dernier, et une alerte n'est jamais créée deux fois.
set role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
select set_active_account((select a.id from accounts a where a.name <> 'Maman'));
insert into sourcing_products (account_id, title, temu_url, temu_goods_id, stock_watch, stock_choice)
  values (current_account_id(), 'Pull col roulé', 'https://www.temu.com/fr/pull-g-601099111111111.html', '601099111111111', true, '{"Taille": "M"}');
insert into sourcing_products (account_id, title, stock_watch) values (current_account_id(), 'Sans lien Temu', true);
select pg_temp.check((select count(*) from stock_watchlist()) = 1, 'surveillance : seulement les produits avec un lien Temu');
select pg_temp.check((select check_hours from stock_watchlist()) = 6, 'vérification toutes les 6 h par défaut');
select set_active_account((select id from accounts where name = 'Maman'));
select pg_temp.check((select count(*) from sourcing_products) = 0, 'la boutique de Maman ne voit pas le produit');
select pg_temp.check((select count(*) from stock_watchlist()) = 1, 'la surveillance continue dans une autre boutique');
select pg_temp.check((select stock_state from stock_targets(array(select id from stock_watchlist()))) = 'inconnu', 'état de départ : inconnu');
select pg_temp.check((select count(*) from stock_record((select id from stock_watchlist()), now() - interval '2 hours', 'inconnu', 'en_stock', 12, 849, '{"variants": []}', null, '[]')) = 0, 'premier relevé rangé, sans alerte');
select pg_temp.check((select count(*) from stock_record((select id from stock_watchlist()), now() - interval '1 hour', 'en_stock', 'taille_epuisee', 0, 849, '{"variants": []}', null,
  '[{"kind": "taille_epuisee", "title": "Plus en stock en M", "body": "Pull col roulé"}]')) = 1, 'taille épuisée : une alerte');
select pg_temp.check((select count(*) from stock_record((select id from stock_watchlist()), now() - interval '30 minutes', 'en_stock', 'taille_epuisee', 0, 849, '{}', null,
  '[{"kind": "taille_epuisee", "title": "Plus en stock en M", "body": "Pull col roulé"}]')) = 0, 'pas d''alerte en double');
select stock_record((select id from stock_watchlist()), now() - interval '3 hours', 'taille_epuisee', 'en_stock', 5, 849, '{}', null, '[]');
select pg_temp.check((select stock_state from stock_targets(array(select id from stock_watchlist()))) = 'taille_epuisee', 'un relevé plus ancien ne remplace pas le dernier');
select stock_record((select id from stock_watchlist()), now(), 'taille_epuisee', null, null, null, null, 'verification', null);
select pg_temp.check((select stock_state from stock_targets(array(select id from stock_watchlist()))) = 'taille_epuisee', 'vérification ratée : l''état est gardé');
select pg_temp.check((select count(*) from stock_alerts where seen_at is null) = 1, 'l''alerte se voit depuis la boutique de Maman');
select pg_temp.check((select shop_name from stock_alerts) <> 'Maman', 'l''alerte dit de quelle boutique elle vient');
update stock_alerts set seen_at = now();
select pg_temp.check((select count(*) from stock_alerts where seen_at is null) = 0, 'alerte marquée comme vue');
select set_active_account((select a.id from accounts a where a.name <> 'Maman'));
insert into sourcing_products (account_id, title, temu_url, stock_watch) values (current_account_id(), 'Lien partagé', 'https://temu.to/k/abc123', true);
insert into sourcing_products (account_id, title, temu_url, stock_watch) values (current_account_id(), 'Doublon partagé', 'https://temu.to/k/def456', true);
select stock_record((select id from sourcing_products where title = 'Lien partagé'), now(), 'inconnu', 'en_stock', null, 500, '{}', null, '[]', '601099222222222');
select pg_temp.check((select temu_goods_id from sourcing_products where title = 'Lien partagé') = '601099222222222', 'lien de partage : le numéro Temu est appris à la lecture');
select stock_record((select id from sourcing_products where title = 'Doublon partagé'), now(), 'inconnu', 'en_stock', null, 500, '{}', null, '[]', '601099222222222');
select pg_temp.check((select temu_goods_id from sourcing_products where title = 'Doublon partagé') is null and (select stock_state from sourcing_products where title = 'Doublon partagé') = 'en_stock',
  'numéro déjà pris dans la boutique : relevé rangé, sans doublon');
insert into push_keys (public_key, private_key) values ('cle-publique', 'cle-privee');
insert into push_subscriptions (endpoint, p256dh, auth, device) values ('https://web.push.apple.com/abc', 'p', 'a', 'iPhone');
reset role;
select id as stock_pid from sourcing_products where title = 'Pull col roulé' \gset
set role authenticated;
select set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', false);
select pg_temp.check((select count(*) from stock_watchlist()) = 0, 'B ne voit pas la surveillance de A');
select pg_temp.check((select count(*) from stock_targets(array[:'stock_pid'::uuid])) = 0, 'B ne lit pas l''état d''un produit de A');
select pg_temp.check((select count(*) from stock_alerts) = 0, 'B ne voit pas les alertes de A');
select pg_temp.check((select count(*) from push_keys) + (select count(*) from push_subscriptions) = 0, 'B ne voit pas les notifications de A');
select stock_record(:'stock_pid'::uuid, now(), 'taille_epuisee', 'epuise', null, null, null, null, '[{"kind": "epuise", "title": "intrus"}]');
reset role;
select pg_temp.check((select stock_state from sourcing_products where id = :'stock_pid'::uuid) = 'taille_epuisee' and (select count(*) from stock_alerts) = 1, 'B ne peut rien ranger chez A');

-- Boutiques numérotées, créées toutes seules pour un nouveau compte Vinted ; argent de toutes les boutiques.
set role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
select pg_temp.check((select name from accounts order by sort_order, created_at limit 1) = 'Boutique 1', 'la boutique de départ s''appelle Boutique 1');
select set_active_account((select id from accounts where name = 'Boutique 1'));
select pg_temp.check((select name || ':' || created::text from create_shop_for_vinted('555', 'cousin.v')) = 'Boutique 2:true', 'nouveau compte Vinted : Boutique 2 créée');
select pg_temp.check((select active from my_shops() where name = 'Boutique 1'), 'la boutique ouverte ne change pas');
select pg_temp.check((select prefix || ':' || vinted_login from my_shops() where name = 'Boutique 2') = 'B:cousin.v', 'lettre B et compte relié');
select pg_temp.check((select created from create_shop_for_vinted('555', 'cousin.v')) = false, 'même compte revu : pas de doublon');
select pg_temp.check((select name from create_shop_for_vinted('123', 'maman.v')) = 'Maman', 'compte déjà relié : sa boutique existante');
select pg_temp.check((select count(*) from money_by_shop()) = 3, 'argent : une ligne par boutique');
select pg_temp.check((select sum(stock) from money_by_shop()) >= (select count(*) from items where status in ('brouillon', 'pret')), 'argent : le stock de toutes les boutiques');
reset role;
select set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', false);
set role authenticated;
select pg_temp.check((select count(*) from money_by_shop()) = 1, 'B ne voit que l''argent de sa boutique');
reset role;

-- Du produit Temu à l'annonce : l'article lié peut disparaître sans emporter le produit.
set role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
insert into sourcing_products (account_id, title) values (current_account_id(), 'Vers annonce');
update account_settings set background_prompt = E'  Fond blanc,\n ombre douce ' where account_id = current_account_id();
select pg_temp.check((select background_prompt from account_settings where account_id = current_account_id()) = E'  Fond blanc,\n ombre douce ', 'prompt Gemini gardé mot pour mot');
select pg_temp.check((select captures = '[]'::jsonb and item_id is null from sourcing_products where title = 'Vers annonce'), 'produit neuf : ni capture ni article');
insert into items (account_id, title) values (current_account_id(), 'Article du produit');
update sourcing_products set item_id = (select id from items where title = 'Article du produit') where title = 'Vers annonce';
reset role;
delete from items where title = 'Article du produit';
select pg_temp.check((select count(*) from sourcing_products where title = 'Vers annonce' and item_id is null) = 1, 'article supprimé : le produit reste');

-- Création de compte : A (premier inscrit) est propriétaire, B est à l'essai.
select pg_temp.check((select string_agg(status, ',' order by user_id) from user_access) = 'proprietaire,essai', 'A propriétaire, B à l''essai');
set role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
select owner_create_link('Cousin', 100, 1) as lien100 \gset
select owner_create_link('Promo', 30, 5) as lien30 \gset
select pg_temp.check((select count(*) from owner_people()) = 1, 'A voit les inscrits');
select pg_temp.check(ai_consume(1000) is null and ai_consume(1000) is null, 'propriétaire : IA sans limite');
select pg_temp.check((select count(*) from user_access) = 1, 'chacun ne lit que son accès');
reset role;
set role anon;
select set_config('request.jwt.claim.sub', '', false);
select pg_temp.check((select trial_open and percent = 100 from signup_info(:'lien100')), 'lien reconnu avant inscription');
select pg_temp.check((select percent is null from signup_info('faux')), 'faux lien refusé');
reset role;
insert into auth.users (id, email, raw_user_meta_data) values ('33333333-3333-3333-3333-333333333333', 'c@example.test', jsonb_build_object('remise', :'lien100'));
select pg_temp.check((select status from user_access where user_id::text like '3333%') = 'offert', 'lien 100 % : accès offert');
insert into auth.users (id, email, raw_user_meta_data) values ('44444444-4444-4444-4444-444444444444', 'd@example.test', jsonb_build_object('remise', :'lien100'));
select pg_temp.check((select status = 'essai' and discount_percent is null from user_access where user_id::text like '4444%'), 'lien déjà utilisé : simple essai');
update access_config set max_trials = 2;
do $$ begin
  insert into auth.users (id, email) values ('55555555-5555-5555-5555-555555555555', 'e@example.test');
  raise exception 'plafond ignoré';
exception when others then
  if sqlerrm <> 'Inscriptions fermées' then raise; end if;
end $$;
select pg_temp.check((select count(*) from auth.users) = 4, 'plus de place : aucun compte créé');

-- B, à l'essai : plafonds, puis essai fini.
set role authenticated;
select set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', false);
select pg_temp.check(ai_consume(590) is null and ai_consume(20) = 'limite_essai', 'essai : IA plafonnée');
do $$ begin
  perform owner_create_link('pirate', 100, 1);
  raise exception 'création de lien par un inscrit';
exception when others then
  if sqlerrm <> 'Réservé au propriétaire de Vendia' then raise; end if;
end $$;
do $$ begin
  perform * from discount_links;
  if found then raise exception 'liens visibles'; end if;
  update user_access set status = 'offert';
  if found then raise exception 'accès modifiable'; end if;
end $$;
insert into storage.objects (bucket_id, name) values ('photos', current_account_id() || '/x/a.webp');
select pg_temp.check(redeem_discount(:'lien30') = 30 and redeem_discount(:'lien30') is null, 'remise de 30 % utilisée une seule fois par personne');
reset role;
update user_access set trial_ends_at = now() - interval '1 minute' where user_id::text like '2222%';
set role authenticated;
select pg_temp.check((select count(*) from accounts) >= 1 and not private.has_access(), 'essai fini : les données restent lisibles');
do $$ begin
  insert into items (account_id, title) values (current_account_id(), 'trop tard');
  raise exception 'écriture après essai';
exception when insufficient_privilege then null; end $$;
do $$ begin
  insert into storage.objects (bucket_id, name) values ('photos', current_account_id() || '/x/b.webp');
  raise exception 'envoi après essai';
exception when insufficient_privilege then null; end $$;
select pg_temp.check(ai_consume(1) = 'essai_fini', 'essai fini : plus d''IA');
reset role;
set role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
select owner_set_access('22222222-2222-2222-2222-222222222222', 'offert');
select owner_set_access('11111111-1111-1111-1111-111111111111', 'coupe');
select pg_temp.check(private.has_access(), 'le propriétaire ne peut pas se couper lui-même');
select set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', false);
insert into items (account_id, title) values (current_account_id(), 'de retour');
reset role;

-- Isolation complète : C, tout neuf, ne voit aucune ligne d'une autre personne, dans aucune table.
select set_config('request.jwt.claim.sub', '33333333-3333-3333-3333-333333333333', false);
do $$
declare t record; n bigint; mine uuid; begin
  select account_id into mine from account_members where user_id = '33333333-3333-3333-3333-333333333333';
  for t in select c.relname, c.relrowsecurity, exists (select 1 from pg_attribute a where a.attrelid = c.oid and a.attname = 'account_id') as acc
             from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p') loop
    if not t.relrowsecurity then raise exception 'ÉCHEC : table % sans protection', t.relname; end if;
    set local role authenticated;
    if t.acc then execute format('select count(*) from public.%I where account_id is not null and account_id <> %L', t.relname, mine) into n;
    elsif t.relname in ('accounts', 'measure_definitions', 'user_access') then n := 0;
    else execute format('select count(*) from public.%I', t.relname) into n; end if;
    reset role;
    if n > 0 then raise exception 'ÉCHEC : % ligne(s) des autres visibles dans %', n, t.relname; end if;
  end loop;
end $$;
set role authenticated;
select pg_temp.check((select count(*) from accounts) = 1, 'C ne voit que sa boutique');
select pg_temp.check((select count(*) from storage.objects) = 0, 'C ne voit aucun fichier des autres');
reset role;

-- Abonnement Stripe : seul le serveur écrit, une lecture ancienne ne compte pas, coupé reste coupé.
select set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', false);
update user_access set status = 'essai', trial_ends_at = now() - interval '1 day' where user_id::text like '2222%';
set role authenticated;
do $$ begin
  perform subscription_sync('cus_b', 'sub_1', 'active', now(), null, now(), now());
  raise exception 'abonnement écrit par un inscrit';
exception when insufficient_privilege then null; end $$;
do $$ begin
  perform subscription_customer('22222222-2222-2222-2222-222222222222', 'cus_vole');
  raise exception 'client écrit par un inscrit';
exception when insufficient_privilege then null; end $$;
do $$ begin
  perform owner_set_offer(100, '', '', '', '', '', '', '');
  raise exception 'prix changé par un inscrit';
exception when others then
  if sqlerrm <> 'Réservé au propriétaire de Vendia' then raise; end if;
end $$;
reset role;
set role service_role;
select subscription_customer('22222222-2222-2222-2222-222222222222', 'cus_b');
select subscription_sync('cus_b', 'sub_1', 'active', now() + interval '1 month', null, now(), now());
reset role;
set role authenticated;
select pg_temp.check(private.has_access() and (select status = 'paye' and ai_used = 0 from user_access), 'payé : accès rouvert, IA remise à zéro');
reset role;
set role service_role;
select subscription_sync('cus_b', 'sub_1', 'canceled', null, null, now(), now() - interval '1 hour');
reset role;
select pg_temp.check((select status from user_access where user_id::text like '2222%') = 'paye', 'lecture ancienne ignorée');
set role service_role;
select subscription_sync('cus_b', 'sub_1', 'past_due', now(), null, now(), now());
reset role;
select pg_temp.check((select status from user_access where user_id::text like '2222%') = 'paye', 'carte refusée : accès gardé pendant les relances');
set role service_role;
select subscription_sync('cus_b', 'sub_1', 'canceled', null, null, now(), now());
reset role;
set role authenticated;
select pg_temp.check(not private.has_access() and (select status = 'fini' from user_access), 'abonnement terminé : accès fermé');
reset role;
update user_access set status = 'coupe' where user_id::text like '2222%';
set role service_role;
select subscription_sync('cus_b', 'sub_1', 'active', now(), null, now(), now());
reset role;
select pg_temp.check((select status from user_access where user_id::text like '2222%') = 'coupe', 'coupé par le propriétaire : un paiement ne rouvre pas');
set role anon;
select pg_temp.check((select price_cents from subscription_offer()) = 1490, 'prix visible sans compte');
reset role;

-- Même avec un droit redonné par erreur, une personne connectée ne peut pas s'offrir l'abonnement.
grant execute on function subscription_sync(text, text, text, timestamptz, timestamptz, timestamptz, timestamptz), subscription_customer(uuid, text) to authenticated;
set role authenticated;
do $$ begin
  perform subscription_sync('cus_b', 'sub_1', 'active', now(), null, now(), now());
  raise exception 'abonnement offert à soi-même';
exception when others then
  if sqlerrm <> 'Réservé au serveur' then raise; end if;
end $$;
do $$ begin
  perform subscription_customer('22222222-2222-2222-2222-222222222222', 'cus_vole');
  raise exception 'client écrit par un inscrit';
exception when others then
  if sqlerrm <> 'Réservé au serveur' then raise; end if;
end $$;
reset role;
revoke execute on function subscription_sync(text, text, text, timestamptz, timestamptz, timestamptz, timestamptz), subscription_customer(uuid, text) from authenticated;
