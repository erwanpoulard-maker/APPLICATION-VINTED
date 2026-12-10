/**
 * Choisit les fiches de conseils utiles pour un article, d'après ce que
 * le vendeur a saisi. Aucune IA : de simples règles lisibles.
 */
export interface ItemAdviceInput {
  category?: string | null;
  title?: string | null;
  material?: string | null;
  condition?: string | null;
  defects?: string[];
  hasPrice?: boolean;
}

export interface ItemAdviceLink {
  slug: string;
  /** Pourquoi cette fiche est proposée, en une phrase. */
  reason: string;
}

const KNIT = /pull|cardigan|col roulé|maille|knit|gilet/i;
const NOBLE = /laine|wool|mohair|cachemire|cashmere|alpaga|alpaca/i;
const OUTERWEAR = /doudoune|parka|blouson|anorak|imperméable/i;

export function adviceForItem(input: ItemAdviceInput): ItemAdviceLink[] {
  const text = [input.category, input.title].filter(Boolean).join(" ");
  const material = input.material ?? "";
  const out: ItemAdviceLink[] = [];

  if ((input.defects?.length ?? 0) > 0 || input.condition === "satisfaisant") {
    out.push({ slug: "grade-b", reason: "Article avec défaut : prix adapté et défaut montré en photo." });
  }
  if (KNIT.test(text)) {
    out.push({ slug: "pulls-printed", reason: "Pull : vérifiez matière, épaisseur, broderie et pays de fabrication." });
  }
  if (NOBLE.test(material) || NOBLE.test(text)) {
    out.push({ slug: "lavage-defroissage", reason: "Laine ou cachemire : à froid, jamais au sèche-linge." });
  } else if (OUTERWEAR.test(text)) {
    out.push({ slug: "lavage-defroissage", reason: "Blouson ou doudoune : lisez l’étiquette avant la machine." });
  }
  if (!input.hasPrice) {
    out.push({ slug: "prix-simples", reason: "Pas encore de prix : comparez, puis choisissez un prix simple." });
  }
  return out;
}
