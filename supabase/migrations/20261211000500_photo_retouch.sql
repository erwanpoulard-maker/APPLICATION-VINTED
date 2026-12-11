-- =====================================================================
-- Retouche douce des photos.
-- La photo d'origine n'est jamais remplacée : la version retouchée est
-- enregistrée à côté (retouche.webp et retouche-thumb.webp dans le même
-- dossier du stockage), et ses réglages ici pour pouvoir la reprendre.
-- null = pas de retouche, on montre et on envoie l'original.
-- Idempotent : peut être relancé sans risque.
-- =====================================================================
alter table public.photos add column if not exists retouch jsonb;
