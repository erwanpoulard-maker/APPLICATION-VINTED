import type { ItemListRow } from "@/lib/data/queries";
import { displayStatus, type DisplayStatus, type ItemCondition } from "@/lib/domain/status";
import { champDe, type Champ } from "./champs";
import { etapeDe, type Etape } from "./etapes";

/** Un article tel que les grandes scènes le montrent : son image, sa couleur, son étape. */
export interface Piece {
  id: string;
  n: number;
  code: string;
  titre: string;
  marque: string | null;
  categorie: string | null;
  categorieKey: string | null;
  taille: string | null;
  bac: string | null;
  prix: number | null;
  achat: number | null;
  condition: ItemCondition | null;
  statut: DisplayStatus;
  etape: Etape;
  manque: string[];
  champ: Champ;
  /** Vêtement détouré, sinon la photo entière, sinon rien. */
  img: string | null;
  mini: string | null;
  /** Photo principale pas encore détourée. */
  aDetourer: { displayPath: string; url: string } | null;
}

export function pieceDe(r: ItemListRow): Piece {
  return {
    id: r.id,
    n: r.item_number,
    code: r.code,
    titre: r.title?.trim() || "Sans titre",
    marque: r.brand,
    categorie: r.category,
    categorieKey: r.categoryKey,
    taille: r.size_label,
    bac: r.storage_location,
    prix: r.current_price_cents,
    achat: r.purchase_price_cents,
    condition: r.condition,
    statut: displayStatus(r.status, r.dueReminder),
    etape: etapeDe(r.status),
    manque: r.missing,
    champ: champDe(r.item_number, r.color),
    img: r.cutUrl ?? r.photoUrl ?? r.thumbUrl,
    mini: r.cutUrl ?? r.thumbUrl,
    aDetourer: !r.cutUrl && r.displayPath && r.photoUrl ? { displayPath: r.displayPath, url: r.photoUrl } : null,
  };
}

/** « Bac A12 » et « bac a12 » s'affichent « A12 » : le mot « bac » est déjà écrit à côté. */
export const nomBac = (bac: string | null): string | null => (bac ? bac.replace(/^bac\s+(?=\S)/i, "") : null);
