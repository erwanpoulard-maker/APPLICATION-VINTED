-- Phrase de présentation proposée par l'IA (ou retouchée), insérée dans la
-- description par le modèle {presentation}. Gardée à part pour que la
-- description reste automatique (mesures, état, taille ajoutés plus tard).
alter table public.items add column if not exists presentation text;
