import type { ItemListRow } from "@/lib/data/queries";
import { displayStatus, type DisplayStatus, type ItemCondition } from "@/lib/domain/status";
import { champDe, type Champ } from "./champs";
import { etapeDe, type Etape } from "./etapes";
import { jourDe } from "./jours";

/** Un article tel que les grandes scènes le montrent : son image, sa couleur, son étape. */
export interface Piece {
  id: string;
  /** Rang de création, qui ne change jamais. */
  n: number;
  /** Identifiant technique (« A-0012 ») : pour les adresses, pas pour l'écran. */
  code: string;
  /** Le numéro écrit par la personne sur le vêtement (« 1.15 »), s'il y en a un. */
  numero: string | null;
  /** Jour où l'article est entré dans Vendia (« 2026-12-28 »). */
  jour: string;
  titre: string;
  marque: string | null;
  categorie: string | null;
  categorieKey: string | null;
  taille: string | null;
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
    numero: r.numero,
    jour: jourDe(r.created_at),
    titre: r.title?.trim() || "Sans titre",
    marque: r.brand,
    categorie: r.category,
    categorieKey: r.categoryKey,
    taille: r.size_label,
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
