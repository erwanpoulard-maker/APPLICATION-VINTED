"use server";

import { listItems } from "@/lib/data/queries";
import { direNumero } from "@/lib/domain/numero";
import { pieceDe } from "@/lib/revers/piece";

export interface Trouvable {
  code: string;
  numero: string | null;
  titre: string;
  detail: string;
  mini: string | null;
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
      mots: [p.numero && `n° ${p.numero}`, p.titre, p.marque, p.taille, p.categorie, r.color].filter(Boolean).join(" "),
    };
  });
}
