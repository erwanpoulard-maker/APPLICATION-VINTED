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
select pg_temp.check((select check_hours from stock_watchlist()) = 1, 'vérification toutes les heures par défaut');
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
update account_settings set mannequin_prompt = E' Un mannequin,\n de face ' where account_id = current_account_id();
select pg_temp.check((select mannequin_prompt from account_settings where account_id = current_account_id()) = E' Un mannequin,\n de face ', 'prompt mannequin gardé mot pour mot');
select pg_temp.check((select captures = '[]'::jsonb and item_id is null from sourcing_products where title = 'Vers annonce'), 'produit neuf : ni capture ni article');
insert into items (account_id, title) values (current_account_id(), 'Article du produit');
update sourcing_products set item_id = (select id from items where title = 'Article du produit') where title = 'Vers annonce';
reset role;
delete from items where title = 'Article du produit';
select pg_temp.check((select count(*) from sourcing_products where title = 'Vers annonce' and item_id is null) = 1, 'article supprimé : le produit reste');

-- Le numéro écrit par la personne : libre, court, à elle seule ; les étiquettes notées dans « Bac » le deviennent.
set role authenticated;
insert into items (account_id, title, numero) values (current_account_id(), 'Numéroté 1', '1.15'), (current_account_id(), 'Numéroté 2', '1.15');
select pg_temp.check((select count(*) from items where numero = '1.15') = 2, 'deux articles peuvent porter le même numéro');
do $$ begin
  update items set numero = ' 1.16' where title = 'Numéroté 1';
  raise exception 'numéro mal écrit accepté';
exception when check_violation then raise notice 'ok : espaces autour du numéro refusés';
end $$;
do $$ begin
  update items set numero = repeat('9', 21) where title = 'Numéroté 1';
  raise exception 'numéro trop long accepté';
exception when check_violation then raise notice 'ok : numéro trop long refusé';
end $$;
insert into items (account_id, title, storage_location, numero) values
  (current_account_id(), 'Étiquette A1', 'A1', null),
  (current_account_id(), 'Étiquette A2', ' Bac  a2 ', null),
  (current_account_id(), 'Bac partagé 1', 'C3', null),
  (current_account_id(), 'Bac partagé 2', 'c 3', null),
  (current_account_id(), 'Déjà numéroté', 'A4', '7'),
  (current_account_id(), 'Étiquette prise', '1.15', null),
  (current_account_id(), 'Sans étiquette', '  ', null);
insert into items (account_id, title, storage_location, deleted_at) values (current_account_id(), 'Supprimé', 'A5', now());
reset role;
\ir ../migrations/20261228000100_numero_article.sql
\ir ../migrations/20261228000100_numero_article.sql
select pg_temp.check((select array_agg(coalesce(numero, '-') order by item_number) from items where title in ('Étiquette A1', 'Étiquette A2', 'Bac partagé 1', 'Bac partagé 2', 'Déjà numéroté', 'Étiquette prise', 'Sans étiquette', 'Supprimé'))
  = array['A1', 'a2', '-', '-', '7', '-', '-', '-'], 'une étiquette notée dans « Bac » devient le numéro, un bac partagé ou un numéro déjà pris non');
select pg_temp.check((select count(*) from items where storage_location is not null) = 8, 'les anciens bacs restent dans la base');
set role authenticated;
select set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', false);
update items set numero = 'volé' where true;
reset role;
select pg_temp.check((select count(*) from items where numero = 'volé' and title like 'Numéroté%') = 0, 'B ne change pas les numéros de A');

-- Dropshipping : une vente baisse le stock et demande de recommander ; annulée, tout revient ; l'horloge prévient.
set role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
update stock_alerts set seen_at = now();
update sourcing_products set stock_watch = false;
insert into sourcing_products (account_id, title, temu_url, temu_goods_id, stock_watch, units_in_hand)
  values (current_account_id(), 'Manteau long', 'https://www.temu.com/fr/manteau-g-601099333333333.html', '601099333333333', true, 2);
insert into items (account_id, title, sourcing_id, size_label) values (current_account_id(), 'Manteau noir M', (select id from sourcing_products where title = 'Manteau long'), 'M / 38 / 10');
update items set status = 'publie' where title = 'Manteau noir M';
select pg_temp.check((select on_sale from stock_targets(array(select id from sourcing_products where title = 'Manteau long'))) = 1, 'une annonce en ligne pour cet objet');
select pg_temp.check((select taille from stock_targets(array(select id from sourcing_products where title = 'Manteau long'))) = 'M / 38 / 10', 'la taille de l''annonce est celle à surveiller');
update items set status = 'vendu' where title = 'Manteau noir M';
select pg_temp.check((select units_in_hand = 1 and reorder_since is not null from sourcing_products where title = 'Manteau long'), 'vendu : un exemplaire de moins, à recommander');
select pg_temp.check((select body like '%Il vous en reste 1.%' from stock_alerts where kind = 'a_recommander'), 'l''alerte dit ce qu''il reste');
update items set status = 'expedie' where title = 'Manteau noir M';
select pg_temp.check((select units_in_hand from sourcing_products where title = 'Manteau long') = 1 and (select count(*) from stock_alerts where kind = 'a_recommander') = 1, 'expédié après la vente : rien ne compte deux fois');
update items set status = 'publie' where title = 'Manteau noir M';
select pg_temp.check((select units_in_hand = 2 and reorder_since is null from sourcing_products where title = 'Manteau long') and not exists (select 1 from stock_alerts where kind = 'a_recommander'), 'vente annulée : tout revient');
do $$ begin
  update sourcing_products set units_in_hand = -1 where title = 'Manteau long';
  raise exception 'stock négatif accepté';
exception when check_violation then raise notice 'ok : stock négatif refusé';
end $$;
reset role;
select id as manteau from sourcing_products where title = 'Manteau long' \gset
set role authenticated;
select set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', false);
insert into items (account_id, title) values (current_account_id(), 'Article de B');
select set_config('test.manteau', :'manteau', false);
do $$ begin
  update items set sourcing_id = current_setting('test.manteau')::uuid where title = 'Article de B';
  raise exception 'lien vers l''objet d''une autre boutique accepté';
exception when insufficient_privilege then raise notice 'ok : lien vers l''objet d''une autre boutique refusé';
end $$;
reset role;

-- L'heure du test ne doit rien changer : le compte est mis dans un fuseau où il est midi, puis 3 h du matin.
create function pg_temp.il_est(h int) returns void language sql as $$
  update public.account_settings set timezone = 'Etc/GMT' || case when h >= u then '-' || (h - u) else '+' || (u - h) end
    from (select case when extract(hour from now() at time zone 'UTC')::int - h > 12 then extract(hour from now() at time zone 'UTC')::int - 24
                      when h - extract(hour from now() at time zone 'UTC')::int > 14 then extract(hour from now() at time zone 'UTC')::int + 24
                      else extract(hour from now() at time zone 'UTC')::int end as u) x;
$$;
create schema net;
create table net.appels (url text, headers jsonb);
create function net.http_post(url text, body jsonb default '{}', params jsonb default '{}', headers jsonb default '{}', timeout_milliseconds int default 5000) returns bigint
  language sql as $$ insert into net.appels values (url, headers) returning 1::bigint $$;

update sourcing_products set stock_state = 'en_stock', stock_checked_at = now() - interval '10 minutes' where title = 'Manteau long';
select pg_temp.il_est(12);
select pg_temp.check(private.surveiller() = 0 and not exists (select 1 from net.appels), 'surveillance à jour : aucune alerte, aucun appel');
update sourcing_products set stock_checked_at = now() - interval '4 hours' where title = 'Manteau long';
select pg_temp.il_est(3);
select pg_temp.check(private.surveiller() = 0, 'arrêt pendant la nuit : l''alerte attend le matin');
select pg_temp.il_est(12);
select pg_temp.check(private.surveiller() = 1, 'PC éteint depuis 4 h : prévenu');
select pg_temp.check((select title from stock_alerts where kind = 'surveillance') = 'La surveillance Temu est arrêtée' and (select body like '%Votre objet n’est plus vérifié.%' from stock_alerts where kind = 'surveillance'), 'l''alerte dit ce qui ne va pas');
select pg_temp.check(private.surveiller() = 0, 'pas deux alertes le même jour pour le même arrêt');
update stock_alerts set created_at = now() - interval '21 hours' where kind = 'surveillance';
update sourcing_products set stock_checked_at = now() - interval '30 hours' where title = 'Manteau long';
select private.surveiller() as n \gset
select pg_temp.check(:n = 1, 'toujours arrêté le lendemain : un rappel');
update stock_alerts set created_at = now() - interval '21 hours' where kind = 'surveillance';
insert into stock_alerts (account_id, kind, title, created_at) select account_id, 'surveillance', 'rappel', now() - interval '20 hours 30 minutes' from sourcing_products where title = 'Manteau long';
select pg_temp.check(private.surveiller() = 0, 'trois rappels au plus');
delete from stock_alerts where kind = 'surveillance';
select pg_temp.check((select headers ->> 'x-vendia-jeton' from net.appels limit 1) = (select jeton from private.horloge) and (select length(jeton) from private.horloge) = 64, 'Vendia est appelé avec le jeton');
update sourcing_products set stock_checked_at = now(), stock_problem = null where title = 'Manteau long';
update sourcing_products set stock_problem = 'verification', stock_problem_at = now() + interval '1 second' where title = 'Manteau long';
select private.surveiller() as n \gset
select pg_temp.check(:n = 1 and exists (select 1 from stock_alerts where title = 'Temu demande une vérification'), 'vérification demandée par Temu : prévenu tout de suite');
delete from stock_alerts where kind = 'surveillance';
update sourcing_products set stock_problem = 'illisible', stock_problem_at = now(), stock_checked_at = now() - interval '1 hour' where title = 'Manteau long';
select pg_temp.check(private.surveiller() = 0, 'une page ratée une fois : rien');
update sourcing_products set stock_checked_at = now() - interval '4 hours' where title = 'Manteau long';
select private.surveiller() as n \gset
select pg_temp.check(:n = 1 and exists (select 1 from stock_alerts where title = 'Vendia n’arrive plus à lire Temu'), 'plus aucune page lisible : prévenu, ce n''est pas « PC éteint »');
delete from stock_alerts where kind = 'surveillance';
-- Un autre objet se lit très bien : c'est cette page-là qui a un problème.
insert into sourcing_products (account_id, title, temu_url, status, stock_watch, stock_checked_at) select account_id, 'Témoin', 'https://www.temu.com/fr/temoin-g-601099000000009.html', 'garde', true, now() from sourcing_products where title = 'Manteau long';
select pg_temp.check(private.surveiller() = 0, 'un objet illisible depuis 4 h : on attend encore');
update sourcing_products set stock_checked_at = now() - interval '8 hours' where title = 'Manteau long';
select private.surveiller() as n \gset
select pg_temp.check(:n = 1 and (select body like '%« Manteau long »%' from stock_alerts where kind = 'surveillance' and product_id is not null), 'un seul objet plus lisible : prévenu, avec son nom');
select pg_temp.check(private.surveiller() = 0, 'une seule fois');
delete from sourcing_products where title = 'Témoin';
delete from stock_alerts where kind = 'surveillance';
update account_settings set dropshipping = '{"alerteArret": false}';
update sourcing_products set stock_problem = 'verification', stock_problem_at = now() + interval '1 hour' where title = 'Manteau long';
select pg_temp.check(private.surveiller() = 0, 'alerte d''arrêt coupée dans les réglages');
update account_settings set dropshipping = '{}';
update sourcing_products set stock_problem = null, stock_problem_at = null, stock_checked_at = now(), stock_state = 'epuise', stock_since = now() - interval '4 hours' where title = 'Manteau long';
select private.surveiller() as n \gset
select pg_temp.check(:n = 1 and (select count(*) from stock_alerts where kind = 'a_retirer' and item_id is not null) = 1, 'épuisé sur Temu et toujours en vente : rappel');
select pg_temp.check(private.surveiller() = 0, 'pas deux rappels le même jour');
delete from stock_alerts where kind = 'a_retirer';
update sourcing_products set keep_online_at = now() where title = 'Manteau long';
select pg_temp.check(private.surveiller() = 0, 'vous laissez l''annonce en ligne : pas de rappel');
update sourcing_products set keep_online_at = null where title = 'Manteau long';
update items set status = 'retire' where title = 'Manteau noir M';
select pg_temp.check(private.surveiller() = 0, 'annonce retirée : pas de rappel');

-- L'envoi : rien sans le bon jeton, et chaque alerte part une seule fois.
insert into stock_alerts (account_id, kind, title) select account_id, 'surveillance', 'La surveillance Temu est arrêtée' from sourcing_products where title = 'Manteau long';
select jeton from private.horloge \gset
set role anon;
select pg_temp.check(horloge_envois(null) is null and horloge_envois('x') is null, 'sans le jeton de l''horloge : rien');
select pg_temp.check(jsonb_array_length(horloge_envois(:'jeton')) = 1, 'avec le jeton : les alertes à envoyer');
select pg_temp.check(horloge_envois(:'jeton') = '[]'::jsonb, 'une alerte ne part jamais deux fois');
do $$ begin
  perform * from private.horloge;
  raise exception 'jeton lisible';
exception when insufficient_privilege then raise notice 'ok : le jeton ne se lit pas';
end $$;
reset role;
drop schema net cascade;
\ir ../migrations/20261229000100_dropshipping.sql
select pg_temp.check((select count(*) from private.horloge) = 1 and (select jeton from private.horloge) = :'jeton', 'fichier relancé : le jeton ne change pas');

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
