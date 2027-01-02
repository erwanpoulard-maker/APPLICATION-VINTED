-- =====================================================================
-- Photos mannequin, créées par le Gemini de la personne.
--   * mannequin_prompt : son prompt, gardé tel qu'elle l'écrit ;
--   * mannequin : l'aperçu en attente de son choix, {"id","path","thumb","at","differences"}.
--     Il n'entre dans l'annonce que si elle l'ajoute.
-- Rejouable sans risque.
-- =====================================================================
alter table public.account_settings add column if not exists mannequin_prompt text;
alter table public.account_settings drop constraint if exists account_settings_mannequin_prompt_check;
alter table public.account_settings add constraint account_settings_mannequin_prompt_check
  check (mannequin_prompt is null or length(mannequin_prompt) <= 8000);

alter table public.items add column if not exists mannequin jsonb;

-- Les images de Gemini (et les photos envoyées depuis un iPhone) sont en JPEG :
-- le dépôt de photos n'acceptait officiellement que le WebP.
update storage.buckets set allowed_mime_types = array['image/webp', 'image/jpeg'] where id = 'photos';
