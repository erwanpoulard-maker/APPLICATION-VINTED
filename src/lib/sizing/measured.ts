import { matchSize, resolveCategory } from "@/lib/catalog/vinted";
import { sizingForItem } from "./for-item";
import type { SizeGuide } from "./jeans";
import { estimateTopSize } from "./tops";

/**
 * Taille déduite des mesures saisies par le vendeur, avec d'où elle vient.
 * Marche des deux côtés (navigateur pour l'aperçu en direct, serveur pour
 * l'enregistrement). Les mesures sont toujours les siennes, jamais devinées.
 */
export interface MeasuredSize {
  /** Taille à mettre sur la fiche (valeur Vinted), ou null si rien à proposer. */
  proposed: string | null;
  /** Ce que donnent les mesures, lisible (« W33/L34 - 42FR », « S/M »). */
  label: string;
  /** D'où vient la taille, en une phrase. */
  source: string;
  notes: string[];
  /** La taille déjà saisie ne colle pas aux mesures (elle est gardée). */
  conflict: string | null;
  kind: "jean" | "haut";
}

export function measuredSize(
  guides: SizeGuide[] | null,
  item: { categoryKey: string | null | undefined; brand: string | null | undefined; sizeLabel: string | null | undefined },
  measures: Record<string, number | undefined>,
): MeasuredSize | null {
  const cat = resolveCategory(item.categoryKey);
  if (!cat) return null;

  if (cat.sizes === "jeans") {
    if (!guides?.length) return null;
    const s = sizingForItem(guides, item, measures);
    if (!s) return null;
    return {
      proposed: s.proposed,
      label: s.estimate.label,
      source: s.otherBrandGuide
        ? `Barème ${s.otherBrandGuide} (pas encore de barème pour ${item.brand?.trim() || "cette marque"}) : W et L sont des pouces, communs à toutes les marques ; le FR est indicatif.`
        : `Barème ${item.brand?.trim() || ""} : ceinture à plat pour le W, entrejambe pour le L.`,
      notes: [...s.estimate.notes, ...(s.estimate.model ? [s.estimate.model.text] : [])],
      conflict: s.conflict,
      kind: "jean",
    };
  }

  const audience = cat.sizes === "homme_lettres" ? "homme" : cat.sizes === "femme_lettres" ? "femme" : null;
  if (!audience || !cat.measures.includes("aisselle_aisselle")) return null;
  const top = estimateTopSize(audience, measures.aisselle_aisselle);
  if (!top) return null;
  const value = top.size ? (matchSize(cat.key, top.size) ?? top.size) : null;
  const current = item.sizeLabel?.trim() || null;
  const sameAsCurrent = !!current && !!value && (current === value || matchSize(cat.key, current) === value);
  return {
    proposed: value && !sameAsCurrent && !current ? value : null,
    label: top.label,
    source: `Repère moyen ${audience} d’après la largeur aisselle à aisselle (coupe normale). Ce n’est pas le barème de la marque : l’étiquette fait foi.`,
    notes: top.notes,
    conflict: current && value && !sameAsCurrent ? `Ta taille « ${current} » est gardée ; les mesures donnent plutôt ${top.label}.` : null,
    kind: "haut",
  };
}
