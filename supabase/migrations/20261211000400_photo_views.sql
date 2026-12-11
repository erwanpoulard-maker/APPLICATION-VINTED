-- Photos à compléter.
-- photos.view : ce que l'IA a vu sur la photo à l'import (ensemble, dos,
-- etiquette_marque, etiquette_taille, defaut…). Sert à dire quelle vue manque.
-- items.photos_complete : la personne a marqué l'article complet malgré tout.
alter table public.photos add column if not exists view text;
alter table public.items add column if not exists photos_complete boolean not null default false;
