import { matchSize, resolveCategory, sizesFor } from "@/lib/catalog/vinted";
import { vintedColor } from "@/lib/catalog/attributes";

/**
 * « Articles à compléter » : ce qui manque à chaque fiche, en deux familles.
 * - Ce que l'IA peut lire sur les photos (titre, catégorie, marque, couleur,
 *   matière, taille d'étiquette, phrase de présentation).
 * - Ce qui reste au vendeur, JAMAIS deviné : état, prix, bac, mesures.
 */

export const AI_FIELDS = ["titre", "catégorie", "marque", "couleur", "matière", "taille", "présentation"] as const;
/** Cases qu'une proposition peut remplir : celles de l'IA, plus l'état par défaut choisi par le vendeur. */
export type ProposalField = (typeof AI_FIELDS)[number] | "état";
/** Son choix de vendeur : tout article est en « Très bon état » sauf s'il dit autre chose. */
export const DEFAULT_CONDITION = "tres_bon";
export type AiField = (typeof AI_FIELDS)[number];
export const OWN_FIELDS = ["état", "prix", "bac", "mesures"] as const;
export type OwnField = (typeof OWN_FIELDS)[number];

export interface CompletionItem {
  title: string | null;
  categoryKey: string | null;
  brand: string | null;
  color: string | null;
  material: string | null;
  size: string | null;
  presentation: string | null;
  /** Description écrite à la main (null = description automatique du modèle). */
  description: string | null;
  condition: string | null;
  priceCents: number | null;
  storage: string | null;
  measureCount: number;
  photoCount: number;
}

export interface Gaps {
  ai: AiField[];
  own: OwnField[];
}

const empty = (v: string | null | undefined) => !v || !v.trim();
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

export function completionGaps(i: CompletionItem): Gaps {
  const cat = resolveCategory(i.categoryKey);
  const ai: AiField[] = [];
  // Un titre égal au nom de la catégorie (« Jeans ») est un titre par défaut.
  if (empty(i.title) || (cat && same(i.title!, cat.labels.at(-1)!))) ai.push("titre");
  if (!cat || !cat.isLeaf) ai.push("catégorie");
  if (empty(i.brand)) ai.push("marque");
  if (empty(i.color)) ai.push("couleur");
  if (empty(i.material)) ai.push("matière");
  if (empty(i.size) && (!cat || sizesFor(cat.key).length > 1)) ai.push("taille");
  if (empty(i.presentation) && empty(i.description)) ai.push("présentation");

  const own: OwnField[] = [];
  if (empty(i.condition)) own.push("état");
  if (i.priceCents == null) own.push("prix");
  if (empty(i.storage)) own.push("bac");
  if ((cat?.measures.length ?? 0) > 0 && i.measureCount === 0) own.push("mesures");
  return { ai, own };
}

/** Ce que l'IA a lu sur les photos (même forme que la proposition de la fiche). */
export interface AiReading {
  title: string;
  details: string | null;
  brand: string | null;
  color: string | null;
  size: string | null;
  material: string | null;
  categoryKey: string | null;
}

export interface Suggestion {
  field: ProposalField;
  /** Valeur déjà sur la fiche (null si vide). */
  current: string | null;
  /** Valeur proposée, prête à enregistrer (clé du catalogue pour la catégorie). */
  proposed: string;
  /** Texte lisible (chemin de la catégorie). */
  display: string;
  /** Coché d'office : seulement quand le champ est vide (ou une catégorie à préciser). Jamais un champ déjà rempli. */
  checked: boolean;
  /** Mise en garde à afficher (taille qui n'existe pas sur Vinted pour cette catégorie…). */
  note?: string;
}

/**
 * Transforme la lecture de l'IA en propositions, champ par champ.
 * Un champ vide est proposé coché ; un champ déjà rempli par le vendeur n'est
 * proposé que si l'IA lit autre chose, et alors DÉCOCHÉ : rien n'est remplacé
 * sans qu'il le choisisse.
 */
export function suggestionsFor(item: CompletionItem, reading: AiReading): Suggestion[] {
  const gaps = new Set(completionGaps(item).ai);
  const out: Suggestion[] = [];
  const push = (field: ProposalField, current: string | null, proposed: string | null, display?: string) => {
    if (!proposed || !proposed.trim()) return;
    const cur = current && current.trim() ? current.trim() : null;
    if (cur && same(cur, proposed)) return;
    out.push({ field, current: cur, proposed: proposed.trim(), display: (display ?? proposed).trim(), checked: gaps.has(field as AiField) });
  };

  // Catégorie : une catégorie déjà choisie n'est remplacée que si l'IA la précise (même branche, plus fine).
  const currentCat = resolveCategory(item.categoryKey);
  const proposedCat = resolveCategory(reading.categoryKey);
  let catKey = currentCat?.key ?? null;
  if (proposedCat?.isLeaf && proposedCat.key !== currentCat?.key) {
    const refines = !currentCat || (!currentCat.isLeaf && proposedCat.key.startsWith(currentCat.key + "."));
    out.push({ field: "catégorie", current: currentCat?.path ?? null, proposed: proposedCat.key, display: proposedCat.path, checked: refines });
    if (refines) catKey = proposedCat.key;
  }

  push("titre", item.title, reading.title);
  push("marque", item.brand, reading.brand);
  push("couleur", item.color, reading.color ? reading.color.split(/\s*,\s*/).map((c) => vintedColor(c) ?? c).join(", ") : null);
  push("matière", item.material, reading.material);
  // Taille : seulement si l'étiquette est lue, ramenée à une taille Vinted de la catégorie.
  if (reading.size) {
    const options = sizesFor(catKey);
    const matched = matchSize(catKey, reading.size) ?? reading.size;
    push("taille", item.size, matched);
    // Taille lue qui n'est pas dans la liste Vinted de la catégorie : jamais cochée d'office.
    const jeanOk = resolveCategory(catKey)?.sizes === "jeans" && /^W\d{2}/.test(matched);
    if (options.length > 1 && !options.includes(matched) && !jeanOk) {
      const s = out.find((x) => x.field === "taille");
      if (s) Object.assign(s, { checked: false, note: "pas dans la liste de tailles Vinted de cette catégorie : vérifiez l’étiquette" });
    }
  }
  push("présentation", item.presentation, reading.details);

  // État vide : son réglage par défaut, jamais lu sur les photos.
  if (!item.condition) out.push({ field: "état", current: null, proposed: DEFAULT_CONDITION, display: "Très bon état (votre état par défaut)", checked: true });

  // Un titre déjà personnalisé n'est jamais coché d'office, même s'il ressemblait à la catégorie.
  return out.map((s) => (s.field === "titre" && s.current && !gaps.has("titre") ? { ...s, checked: false } : s));
}
