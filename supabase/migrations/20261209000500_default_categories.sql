-- =====================================================================
-- Catégories et mesures fournies par défaut (account_id null).
-- Liste standard en attendant vos mesures habituelles : chaque compte
-- pourra ajouter ses propres catégories et mesures depuis les réglages.
-- Idempotent : relançable sans doublon.
-- =====================================================================

insert into public.categories (account_id, key, name, vinted_path, sort_order) values
  (null, 'haut',       'Haut (t-shirt, pull, sweat, chemise)', 'Hauts',              10),
  (null, 'veste',      'Veste et manteau',                     'Manteaux et vestes', 20),
  (null, 'pantalon',   'Pantalon et jean',                     'Pantalons',          30),
  (null, 'short',      'Short',                                'Shorts',             40),
  (null, 'jupe',       'Jupe',                                 'Jupes',              50),
  (null, 'robe',       'Robe',                                 'Robes',              60),
  (null, 'ensemble',   'Ensemble',                             'Ensembles',          70),
  (null, 'chaussures', 'Chaussures',                           'Chaussures',         80),
  (null, 'accessoire', 'Accessoire',                           'Accessoires',        90)
on conflict (account_id, key) do nothing;

insert into public.measure_definitions (category_id, key, label, required, sort_order)
select c.id, m.key, m.label, m.required, m.sort_order
  from (values
    ('haut',       'aisselle_aisselle', 'Aisselle à aisselle', true,  10),
    ('haut',       'longueur',          'Longueur',            true,  20),
    ('haut',       'manche',            'Manche',              false, 30),
    ('haut',       'epaules',           'Épaules',             false, 40),
    ('veste',      'aisselle_aisselle', 'Aisselle à aisselle', true,  10),
    ('veste',      'longueur',          'Longueur',            true,  20),
    ('veste',      'manche',            'Manche',              false, 30),
    ('veste',      'epaules',           'Épaules',             false, 40),
    ('pantalon',   'tour_taille',       'Tour de taille',      true,  10),
    ('pantalon',   'longueur',          'Longueur',            true,  20),
    ('pantalon',   'entrejambe',        'Entrejambe',          true,  30),
    ('pantalon',   'cuisse',            'Cuisse',              false, 40),
    ('pantalon',   'bas_jambe',         'Bas de jambe',        false, 50),
    ('short',      'tour_taille',       'Tour de taille',      true,  10),
    ('short',      'longueur',          'Longueur',            true,  20),
    ('short',      'entrejambe',        'Entrejambe',          false, 30),
    ('jupe',       'tour_taille',       'Tour de taille',      true,  10),
    ('jupe',       'longueur',          'Longueur',            true,  20),
    ('jupe',       'hanches',           'Hanches',             false, 30),
    ('robe',       'aisselle_aisselle', 'Aisselle à aisselle', true,  10),
    ('robe',       'longueur',          'Longueur',            true,  20),
    ('robe',       'tour_taille',       'Tour de taille',      false, 30),
    ('ensemble',   'aisselle_aisselle', 'Haut : aisselle à aisselle', false, 10),
    ('ensemble',   'longueur_haut',     'Haut : longueur',     false, 20),
    ('ensemble',   'tour_taille',       'Bas : tour de taille', false, 30),
    ('ensemble',   'longueur_bas',      'Bas : longueur',      false, 40),
    ('chaussures', 'longueur_semelle',  'Longueur intérieure', false, 10)
  ) as m(category_key, key, label, required, sort_order)
  join public.categories c on c.account_id is null and c.key = m.category_key
on conflict (category_id, key) do nothing;

-- Modèles de titres et descriptions par défaut : copiés dans chaque compte à l'inscription.
create or replace function private.seed_account_templates(p_account uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.text_templates (account_id, category_id, kind, template, priority)
  select p_account, null, v.kind, v.template, 0
    from (values
      ('titre', '{type} {marque} {couleur} taille {taille}'),
      ('description', E'{type} {marque} {couleur}{matiere?, }{matiere}. Taille {taille}.\n{etat}{defauts?\nDéfauts : }{defauts}.\n{mesures?Mesures à plat : }{mesures}\nEnvoi rapide et soigné.')
    ) as v(kind, template)
   where not exists (select 1 from public.text_templates t where t.account_id = p_account);
$$;

create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_account uuid;
begin
  insert into public.accounts (name) values ('Mon atelier') returning id into v_account;
  insert into public.account_settings (account_id) values (v_account);
  insert into public.account_members (account_id, user_id, role) values (v_account, new.id, 'owner');
  perform private.seed_account_templates(v_account);
  return new;
end;
$$;
