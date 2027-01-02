import { dire } from "@/components/ui/toast";
import { plural } from "@/lib/text/plural";
import { jeterPhotos, remettrePhotos } from "./photo-actions";

/** Jette ces photos, avec « Annuler » en bas de l'écran. Renvoie l'erreur à montrer, s'il y en a une. */
export async function jeterEnsemble(itemId: string, ids: string[]): Promise<{ error?: string }> {
  const r = await jeterPhotos(itemId, ids).catch(() => ({ error: "Connexion perdue, réessayez.", avant: undefined }));
  const avant = r.avant;
  if (r.error || !avant) return { error: r.error ?? "Photos non jetées, réessayez." };
  dire(`${plural(ids.length, "photo(s) jetée(s)")}.`, () => {
    void remettrePhotos(itemId, ids, avant)
      .catch(() => ({ error: "Photos non remises : elles sont dans la corbeille." }))
      .then((u) => u.error && dire(u.error));
  });
  return {};
}
