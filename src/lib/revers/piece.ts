import type { ItemListRow } from "@/lib/data/queries";
import { displayStatus, STATUS_STYLES, type DisplayStatus, type ItemCondition } from "@/lib/domain/status";
import { formatCents } from "@/lib/money";
import { ETAPES, etapeDe, type Etape } from "./etapes";
import { jourDe } from "./jours";

/** Un article tel que les listes le montrent : sa photo, son numéro, son étape. */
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
  /** Sa photo principale, telle qu'elle a été prise ; `mini` pour les petites tailles. */
  img: string | null;
  mini: string | null;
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
    img: r.photoUrl ?? r.thumbUrl,
    mini: r.thumbUrl ?? r.photoUrl,
  };
}

/** Où en est l'article, en un mot : « À finir », « Prêt », « En vente », « Réservé »… */
export const etiquette = (p: Pick<Piece, "etape" | "statut">) =>
  p.etape === "vente" && p.statut !== "publie" ? STATUS_STYLES[p.statut].label : p.statut === "expedie" ? "Expédié" : ETAPES.find((e) => e.cle === p.etape)!.un;

export const euros = (c: number | null) => (c == null ? "" : formatCents(c, { round: true }));
