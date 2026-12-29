"use client";

import { useState } from "react";
import { ICI } from "@/components/ui/toast";
import { commitSession, CommitError } from "@/lib/photos/commit";
import { autoRetouch, saveRetouch } from "@/lib/photos/retouch-render";
import { avecMarque, categorieDe } from "@/lib/photos/seance";
import { createClient } from "@/lib/supabase/client";
import type { Envoi } from "./barre";
import type { Seance } from "./use-seance";

/** Ce qui vient d'être enregistré, pour le montrer. */
export interface Enregistre {
  crees: string[];
  /** Articles d'avant qui ont reçu des photos. */
  completes: string[];
  ajoutees: number;
  heure: number;
}

const COUPE =
  "L’envoi a été interrompu (réseau coupé ou écran verrouillé). Appuyez de nouveau sur le bouton : les photos déjà envoyées ne repartent pas, rien ne sera en double.";

/** Chaque vêtement devient un article, ou complète celui qu'on a choisi. */
export function useEnregistrer(s: Seance, retouche: boolean, fini: (e: Enregistre) => void) {
  const [envoi, setEnvoi] = useState<Envoi | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);

  const enregistrer = async () => {
    const total = s.rangement.groups.reduce((n, g) => n + g.photoIds.length, 0);
    setErreur(null);
    setEnvoi({ fait: 0, total, mot: "Préparation" });
    try {
      const { photos, rangement } = await s.finir();
      const supabase = createClient();
      const { items } = await commitSession(supabase, {
        photos: new Map(photos.map((p) => [p.id, p])),
        targets: avecMarque(rangement, s.marque).groups.map((group) => ({ group, itemId: group.targetItemId ?? null })),
        categoryKeyFor: categorieDe,
        onProgress: (fait, surTotal, mot) => {
          // Pour LiveSync : ces photos qui arrivent en ligne viennent d'ici, pas d'un autre appareil.
          window.dispatchEvent(new Event(ICI));
          setEnvoi({ fait, total: surTotal, mot });
        },
        retouch: retouche
          ? async (display, photo) => {
              const faite = await autoRetouch(display);
              await saveRetouch(supabase, photo, faite, faite.settings);
            }
          : undefined,
      });
      s.terminer();
      const avant = items.filter((i) => !i.created);
      fini({
        crees: items.filter((i) => i.created).map((i) => i.itemId),
        completes: avant.map((i) => i.itemId),
        ajoutees: avant.reduce((n, i) => n + i.photoCount, 0),
        heure: Date.now(),
      });
    } catch (e) {
      // La personne lit une phrase simple ; la cause exacte reste dans la console.
      console.error(e);
      s.rouvrir();
      setErreur(e instanceof CommitError ? e.message : COUPE);
    }
    setEnvoi(null);
  };
  return { envoi, erreur, enregistrer };
}
