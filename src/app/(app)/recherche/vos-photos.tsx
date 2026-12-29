"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { CONDITION_LABELS } from "@/lib/domain/status";
import { uploadPhotosForItem } from "@/lib/photos/add-to-item";
import { USED_CONDITIONS } from "@/lib/sourcing/listing";
import { plural } from "@/lib/text/plural";
import { poster } from "@/lib/sourcing/session";
import { createClient } from "@/lib/supabase/client";
import { attachPhotos } from "../articles/photo-actions";
import { startListing } from "./actions";

/**
 * Vos photos de l'objet que vous avez en main. Vendia crée l'article, écrit le titre et la description,
 * et reprend le prix d'achat. L'annonce ne porte que sur ces photos-là.
 */
export function VosPhotos({ id, itemId, photos, suivant, refusees }: { id: string; itemId: string | null; photos: number; suivant: boolean; refusees: string[] }) {
  const router = useRouter();
  const choisir = useRef<HTMLInputElement>(null);
  const [etat, setEtat] = useState<string>("tres_bon");
  const [servi, setServi] = useState(false);
  const [travail, setTravail] = useState<string | null>(null);
  const [notes, setNotes] = useState<string[]>([]);
  const [erreur, setErreur] = useState<string | null>(null);

  const mener = async (geste: () => Promise<string[]>) => {
    setErreur(null);
    setNotes([]);
    try {
      setNotes(await geste());
    } catch (e) {
      setErreur(e instanceof Error ? e.message : "Ça n’a pas marché, réessayez.");
    } finally {
      setTravail(null);
      if (choisir.current) choisir.current.value = "";
      router.refresh();
    }
  };

  const ecrire = async () => {
    setTravail("Vendia écrit l’annonce…");
    const r = await poster<{ checks: string[]; removed: number }>("/api/recherche/annonce", { id });
    return [...(r.removed ? [`${plural(r.removed, "image(s) de boutique mise(s) de côté")} dans « Photos à trier ».`] : []), ...r.checks];
  };

  const ajouter = (fichiers: File[]) => {
    if (!fichiers.length) return;
    void mener(async () => {
      let article = itemId;
      if (!article) {
        setTravail("Création de l’article…");
        const r = await startListing(id, etat, servi);
        if (r.error || !r.itemId) throw new Error(r.error ?? "Article non créé.");
        article = r.itemId;
      }
      const { photoIds, skipped } = await uploadPhotosForItem(
        createClient(),
        article,
        fichiers,
        (faites, total) => setTravail(`Photo ${Math.min(faites + 1, total)} sur ${total}…`),
        new Set(refusees),
      );
      const reste = skipped.length ? [`Pas ajouté : ${skipped.join(", ")}.`] : [];
      if (photoIds.length) {
        const r = await attachPhotos(article, photoIds);
        if (r.error) throw new Error(r.error);
      } else if (!photos) throw new Error(reste[0] ?? "Aucune photo ajoutée.");
      return [...reste, ...(await ecrire())];
    });
  };

  return (
    <div className="grid gap-4">
      {itemId ? null : (
        <div className="ds-pret">
          <label className="ds-coche">
            <input type="checkbox" checked={servi} onChange={(e) => setServi(e.target.checked)} />
            <span>
              Je l’ai reçu et je m’en suis servi
              <small>Vinted interdit de revendre du neuf acheté pour ça.</small>
            </span>
          </label>
          <label className="ds-champ">
            Son état réel
            <select value={etat} onChange={(e) => setEtat(e.target.value)}>
              {USED_CONDITIONS.map((k) => (
                <option key={k} value={k}>
                  {CONDITION_LABELS[k]}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}
      <input ref={choisir} type="file" accept="image/*,.heic,.heif" multiple hidden onChange={(e) => ajouter(Array.from(e.target.files ?? []))} />
      <div className="ds-boutons">
        <Button variant={photos ? "secondary" : "primary"} disabled={travail != null || (!itemId && !servi)} onClick={() => choisir.current?.click()}>
          {photos ? "Ajouter des photos" : "Ajouter mes photos"}
        </Button>
        {photos ? (
          <button type="button" className="rv-lien" disabled={travail != null} onClick={() => void mener(ecrire)}>
            Compléter ce qui est vide
          </button>
        ) : null}
      </div>
      {photos ? null : (
        <p className="ds-note">
          {suivant ? "Le texte et les mesures du précédent sont repris. Photographiez bien ce nouvel exemplaire." : "L’objet en entier, le dos, l’étiquette, et chaque trace d’usage. Vendia écrit le titre et la description."}
        </p>
      )}
      <div role="status">
        {travail ? (
          <p className="ds-suivi">
            <span className="rv-tourne" />
            {travail}
          </p>
        ) : notes.length ? (
          <ul className="ds-averifier">
            {notes.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
        ) : null}
      </div>
      {erreur ? (
        <p role="alert" className="ds-note text-danger">
          {erreur}
        </p>
      ) : null}
    </div>
  );
}
