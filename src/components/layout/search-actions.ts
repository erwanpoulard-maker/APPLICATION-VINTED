"use server";

import { listItems } from "@/lib/data/queries";
import { direNumero } from "@/lib/domain/numero";
import { pieceDe } from "@/lib/revers/piece";
import type { Champ } from "@/lib/revers/champs";

export interface Trouvable {
  code: string;
  numero: string | null;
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
      numero: p.numero,
      titre: p.titre,
      detail: direNumero(p.numero),
      mini: p.mini,
      champ: p.champ,
      mots: [p.numero && `n° ${p.numero}`, p.titre, p.marque, p.taille, p.categorie, r.color].filter(Boolean).join(" "),
    };
  });
}
