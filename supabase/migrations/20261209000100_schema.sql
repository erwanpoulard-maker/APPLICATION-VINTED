-- =====================================================================
-- Pli · schéma de base (phase 1)
-- Source : document de fondation validé le 9 décembre 2026.
-- Règles : la base est la seule source de vérité ; chaque ligne appartient
-- à un compte (account_id) ; montants en centimes (entiers) ; dates en
-- timestamptz ; rien n'est supprimé sans confirmation (suppression douce).
-- =====================================================================

create extension if not exists pgcrypto with schema extensions;
create extension if not exists pg_trgm with schema extensions;

-- ========== COMPTES ==========
create table public.accounts (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  plan text not null default 'solo',                     -- préparation revente
  created_at timestamptz not null default now()
);

create table public.account_members (
  account_id uuid not null references public.accounts on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  role text not null default 'owner' check (role in ('owner', 'editor', 'viewer')),
  created_at timestamptz not null default now(),
  primary key (account_id, user_id)
);
create index on public.account_members (user_id);

create table public.account_settings (
  account_id uuid primary key references public.accounts on delete cascade,
  item_code_prefix text not null default 'A',
  next_item_number int not null default 1,               -- compteur, verrouillé à l'attribution
  reminder_default_days int not null default 21 check (reminder_default_days between 1 and 365),
  auto_release_photos_after_days int check (auto_release_photos_after_days is null or auto_release_photos_after_days > 0), -- null = désactivé (défaut)
  grouping_gap_seconds int not null default 45 check (grouping_gap_seconds > 0),
  timezone text not null default 'Europe/Paris'
);

-- ========== RÉFÉRENTIELS ==========
create table public.categories (
  id uuid primary key default gen_random_uuid(),
  account_id uuid references public.accounts on delete cascade, -- null = catégorie fournie par défaut
  parent_id uuid references public.categories,
  key text,                                              -- clé stable des catégories par défaut ('haut', 'pantalon'…)
  name text not null,
  vinted_path text,                                      -- ex. Homme > Hauts > Sweats
  sort_order int not null default 0,
  unique nulls not distinct (account_id, key)
);

create table public.measure_definitions (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.categories on delete cascade,
  key text not null,                                     -- aisselle_aisselle, longueur, tour_taille, entrejambe
  label text not null,
  unit text not null default 'cm',
  required boolean not null default false,
  sort_order int not null default 0,
  unique (category_id, key)
);

create table public.brands (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts on delete cascade,
  name text not null,
  normalized text not null,                              -- minuscules, sans accents
  unique (account_id, normalized)
);

-- ========== SÉANCES PHOTO ==========
create table public.shoot_sessions (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts on delete cascade,
  label text,                                            -- 'Séance du 9 décembre'
  status text not null default 'saisie' check (status in ('saisie', 'import', 'a_valider', 'validee')),
  created_at timestamptz not null default now()
);
create index on public.shoot_sessions (account_id, created_at desc);

-- ========== ARTICLES ==========
-- 'en_pause' ajouté par rapport au document de fondation : il figure dans la maquette validée.
-- « À réexaminer » n'est pas un statut : c'est un article publié qui a un rappel échu.
create type public.item_status as enum (
  'brouillon', 'photos_a_valider', 'pret', 'publie', 'reserve', 'en_pause',
  'vendu', 'expedie', 'termine', 'retire');

create type public.item_condition as enum (
  'neuf_etiquette', 'neuf', 'tres_bon', 'bon', 'satisfaisant');

create table public.items (
  id uuid primary key default gen_random_uuid(),         -- identifiant technique permanent
  account_id uuid not null references public.accounts on delete cascade,
  item_number int not null,                              -- 1, 2, 3… jamais réutilisé (attribué par trigger)
  code text not null,                                    -- 'A-0001', affiché partout
  shoot_session_id uuid references public.shoot_sessions on delete set null,
  shoot_order int,                                       -- rang de saisie dans la séance
  status public.item_status not null default 'brouillon',
  title text,
  description text,
  brand_id uuid references public.brands on delete set null,
  category_id uuid references public.categories on delete set null,
  size_label text,
  color text,
  material text,
  condition public.item_condition,
  storage_location text,                                 -- bac, étagère
  purchase_price_cents int check (purchase_price_cents is null or purchase_price_cents >= 0),
  purchase_date date,
  purchase_source text,
  current_price_cents int check (current_price_cents is null or current_price_cents >= 0), -- copie du dernier price_history
  main_photo_id uuid,                                    -- FK ajoutée après la table photos
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,                                -- suppression douce, récupérable
  version int not null default 1,                        -- verrou optimiste
  unique (account_id, item_number),
  unique (account_id, code),
  unique (shoot_session_id, shoot_order)
);
create index on public.items (account_id, status) where deleted_at is null;
create index on public.items (account_id, created_at desc) where deleted_at is null;
create index on public.items using gin (title extensions.gin_trgm_ops);

create table public.item_measurements (
  item_id uuid not null references public.items on delete cascade,
  measure_definition_id uuid not null references public.measure_definitions on delete restrict,
  value_cm numeric(6, 1) not null check (value_cm > 0),
  primary key (item_id, measure_definition_id)
);

create table public.item_status_history (
  id bigint generated always as identity primary key,
  item_id uuid not null references public.items on delete cascade,
  from_status public.item_status,
  to_status public.item_status not null,
  changed_at timestamptz not null default now(),
  changed_by uuid references auth.users on delete set null
);
create index on public.item_status_history (item_id, changed_at desc);

-- ========== EXPORTS (référencés par la libération des photos) ==========
create table public.exports (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts on delete cascade,
  kind text not null check (kind in ('excel', 'photos_zip', 'sauvegarde_complete')),
  storage_path text,
  bytes bigint,
  created_at timestamptz not null default now(),
  expires_at timestamptz
);

-- ========== PHOTOS ==========
create table public.photo_imports (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts on delete cascade,
  shoot_session_id uuid references public.shoot_sessions on delete set null,
  client_batch_key text not null,                        -- clé générée par le navigateur : reprise sans doublon
  status text not null default 'en_cours' check (status in ('en_cours', 'interrompu', 'termine')),
  file_count int not null check (file_count >= 0),
  processed_count int not null default 0,
  error_count int not null default 0,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  unique (account_id, client_batch_key)
);

create type public.photo_state as enum ('a_trier', 'proposee', 'attribuee', 'corbeille', 'liberee');

create table public.photos (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts on delete cascade,
  import_id uuid references public.photo_imports on delete set null,
  item_id uuid references public.items on delete set null, -- null tant que non validée
  state public.photo_state not null default 'a_trier',
  sort_order int,                                        -- ordre dans l'article
  original_filename text not null,                       -- information seulement, jamais utilisé pour trier
  original_bytes bigint,
  original_sha256 text not null check (original_sha256 ~ '^[0-9a-f]{64}$'), -- doublon exact
  perceptual_hash bigint,                                -- quasi-doublon
  width int,
  height int,
  taken_at timestamptz,                                  -- date retenue
  taken_at_source text not null check (taken_at_source in ('exif_original', 'exif_digitized', 'manuelle', 'absente')),
  date_status text not null check (date_status in ('ok', 'absente', 'invalide', 'ambigue', 'corrigee')),
  exif_raw jsonb not null default '{}'::jsonb,           -- valeurs EXIF sources conservées telles quelles
  display_path text,                                     -- WebP 1600 px (null une fois libérée)
  display_bytes int,
  thumb_path text not null,                              -- WebP 400 px, conservée pour toujours
  thumb_bytes int,
  trashed_at timestamptz,                                -- corbeille, restaurable
  trash_reason text,
  released_at timestamptz,                               -- version lourde libérée après vente
  created_at timestamptz not null default now(),
  unique (account_id, original_sha256),
  check ((state = 'corbeille') = (trashed_at is not null)),
  check (state <> 'attribuee' or item_id is not null)
);
create index on public.photos (account_id, taken_at);
create index on public.photos (item_id, sort_order);
create index on public.photos (account_id, state);
create index on public.photos (import_id);

alter table public.items
  add constraint items_main_photo_fk foreign key (main_photo_id) references public.photos on delete set null;

create table public.item_defects (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references public.items on delete cascade,
  description text not null,
  photo_id uuid references public.photos on delete set null -- photo qui montre le défaut
);
create index on public.item_defects (item_id);

create table public.photo_group_proposals (
  id uuid primary key default gen_random_uuid(),
  import_id uuid not null references public.photo_imports on delete cascade,
  position int not null,                                 -- 1er bloc, 2e bloc…
  proposed_item_id uuid references public.items on delete set null,
  confidence numeric(3, 2) not null check (confidence between 0 and 1),
  reasons jsonb not null default '[]'::jsonb,            -- écarts de temps, nb photos, similarité (V1.5)
  status text not null default 'proposee' check (status in ('proposee', 'acceptee', 'corrigee', 'rejetee')),
  unique (import_id, position)
);

create table public.photo_group_members (
  proposal_id uuid not null references public.photo_group_proposals on delete cascade,
  photo_id uuid not null references public.photos on delete cascade,
  sort_order int not null,
  primary key (proposal_id, photo_id)
);
create index on public.photo_group_members (photo_id);

create table public.photo_releases (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts on delete cascade,
  mode text not null check (mode in ('unite', 'lot', 'auto')),
  item_ids uuid[] not null,
  export_id uuid references public.exports on delete set null, -- export proposé avant suppression
  bytes_freed bigint,
  requested_at timestamptz not null default now(),
  confirmed_at timestamptz                               -- rien n'est supprimé sans cette date
);

-- ========== VENTE ==========
create table public.price_history (
  id bigint generated always as identity primary key,
  item_id uuid not null references public.items on delete cascade,
  price_cents int not null check (price_cents >= 0),
  kind text not null check (kind in ('achat', 'estimation', 'mise_en_ligne', 'baisse', 'hausse', 'offre_acceptee', 'vente')),
  reason text,
  effective_at timestamptz not null default now()
);
create index on public.price_history (item_id, effective_at desc);

create table public.listings (                           -- publications saisies à la main (aucun accès à Vinted)
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references public.items on delete cascade,
  platform text not null default 'vinted',
  external_url text,
  listed_at timestamptz not null,
  listed_price_cents int check (listed_price_cents is null or listed_price_cents >= 0),
  ended_at timestamptz,
  end_reason text check (end_reason is null or end_reason in ('vendu', 'retire', 'republie'))
);
create index on public.listings (item_id, listed_at desc);
create index on public.listings (listed_at) where ended_at is null;

create table public.listing_snapshots (
  listing_id uuid not null references public.listings on delete cascade,
  captured_at date not null,
  views int,
  favorites int,
  primary key (listing_id, captured_at)
);

create table public.sales (
  item_id uuid primary key references public.items on delete cascade,
  sold_at timestamptz not null,
  sale_price_cents int not null check (sale_price_cents >= 0),
  fees_cents int not null default 0,
  shipping_cents int not null default 0,
  buyer_note text
);
create index on public.sales (sold_at desc);

create table public.reminders (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts on delete cascade,
  item_id uuid references public.items on delete cascade,
  kind text not null check (kind in ('reexaminer_prix', 'republier', 'expedier', 'perso')),
  due_at timestamptz not null,
  status text not null default 'a_faire' check (status in ('a_faire', 'fait', 'reporte', 'annule')),
  dedupe_key text not null,                              -- ex. 'reexam:<listing_id>:21'
  note text,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (account_id, dedupe_key)                        -- relancer la tâche ne crée jamais de doublon
);
create index on public.reminders (account_id, due_at) where status = 'a_faire';

-- ========== EXCEL ==========
create table public.excel_column_mappings (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts on delete cascade,
  name text not null,                                    -- 'Mon tableau fournisseur'
  header_signature text not null,                        -- en-têtes normalisés et triés : reconnaît le même format
  mapping jsonb not null,                                -- {"Taille": {"field": "size_label"}, "Prix achat": {"field": "purchase_price_cents", "transform": "euros_to_cents"}}
  last_used_at timestamptz,
  unique (account_id, header_signature)
);

create table public.excel_imports (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts on delete cascade,
  filename text not null,
  sheet_name text,
  file_sha256 text not null,
  mapping_id uuid references public.excel_column_mappings on delete set null,
  match_key text not null default 'code',                -- comment retrouver un article existant
  status text not null default 'apercu' check (status in ('apercu', 'en_cours', 'termine', 'annule')),
  row_count int,
  created int not null default 0,
  updated int not null default 0,
  skipped int not null default 0,
  errors int not null default 0,
  created_at timestamptz not null default now()
);

create table public.excel_import_rows (
  import_id uuid not null references public.excel_imports on delete cascade,
  row_number int not null,
  raw jsonb not null,                                    -- ligne d'origine, pour revenir en arrière
  item_id uuid references public.items on delete set null,
  action text check (action is null or action in ('creer', 'maj', 'ignorer', 'erreur')),
  error text,
  primary key (import_id, row_number)                    -- reprise après coupure sans doublon
);

-- ========== TEXTES ET SUIVI ==========
create table public.text_templates (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts on delete cascade,
  category_id uuid references public.categories on delete cascade, -- null = toutes catégories
  kind text not null check (kind in ('titre', 'description')),
  template text not null,                                -- '{marque} {type} {couleur} taille {taille}'
  priority int not null default 0
);

create table public.description_examples (               -- V2 : apprentissage par l'exemple
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts on delete cascade,
  item_id uuid references public.items on delete set null,
  category_id uuid references public.categories on delete set null,
  brand_id uuid references public.brands on delete set null,
  title text not null,
  description text not null,
  rating smallint check (rating is null or rating between 1 and 5),
  validated_at timestamptz not null default now()
);

create table public.style_inspirations (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts on delete cascade,
  storage_path text not null,
  notes text,
  created_at timestamptz not null default now()
);

create table public.audit_log (
  id bigint generated always as identity primary key,
  account_id uuid not null,
  actor uuid,
  entity text not null,
  entity_id uuid not null,
  action text not null check (action in ('create', 'update', 'delete', 'restore', 'release')),
  before jsonb,
  after jsonb,
  at timestamptz not null default now()
);
create index on public.audit_log (account_id, entity, entity_id, at desc);

create table public.job_runs (                           -- interne, lisible uniquement par le serveur
  id bigint generated always as identity primary key,
  job text not null,                                     -- reminders_daily | auto_release | backup_export
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  status text not null check (status in ('en_cours', 'ok', 'erreur')),
  details jsonb,
  error text
);
