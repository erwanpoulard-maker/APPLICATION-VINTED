"use server";

import { listItems } from "@/lib/data/queries";
import { pieceDe } from "@/lib/revers/piece";
import type { Champ } from "@/lib/revers/champs";

export interface Trouvable {
  code: string;
  titre: string;
  detail: string;
  mini: string | null;
  champ: Champ;
  /** Tout ce qui se cherche, en une ligne. */
  mots: string;
}

/** Articles à chercher dans la fenêtre Ctrl K. */
export async function chargerRecherche(): Promise<Trouvable[]> {
  const rows = (await listItems()) ?? [];
  return rows.map((r) => {
    const p = pieceDe(r);
    return {
      code: p.code,
      titre: p.titre,
      detail: p.bac ? `Bac ${p.bac.replace(/^bac\s+/i, "")}` : p.code,
      mini: p.mini,
      champ: p.champ,
      mots: [p.titre, p.code, p.n, p.marque, p.taille, p.bac, p.bac ? `bac ${p.bac}` : null, p.categorie, r.color].filter(Boolean).join(" "),
    };
  });
}
