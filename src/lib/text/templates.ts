import { stripFiller } from "./filler";
/**
 * Titres et descriptions générés par règles, sans IA.
 *
 * Syntaxe des modèles :
 *   {champ}           → la valeur du champ (vide si inconnue)
 *   {champ?texte}     → « texte » seulement si le champ a une valeur
 *                       (pratique pour « Défauts : » ou une virgule)
 *   {!champ?texte}    → « texte » seulement si le champ est VIDE
 *                       (« Aucun défaut » quand il n'y en a pas)
 * Les espaces en trop et la ponctuation orpheline sont nettoyés.
 */

export type TemplateValues = Record<string, string | number | null | undefined>;

const TOKEN = /\{(!?)([a-z_]+)(\?([^}]*))?\}/g;

export function renderTemplate(template: string, values: TemplateValues): string {
  const has = (k: string) => {
    const v = values[k];
    return v != null && String(v).trim() !== "";
  };
  const out = template.replace(TOKEN, (_m, not: string, key: string, cond: string | undefined, text: string | undefined) => {
    if (cond !== undefined) return has(key) !== (not === "!") ? (text ?? "") : "";
    return has(key) ? String(values[key]).trim() : "";
  });
  return out
    .split("\n")
    .map((line) =>
      line
        .replace(/[ \t]{2,}/g, " ")
        .replace(/\s+([,.;:!?])/g, (_m, p: string) => (p === ":" || p === "!" || p === "?" ? ` ${p}` : p))
        .replace(/^[\s,.;]+/, "")
        .replace(/([,;])(?=[.,;]|$)/g, "")
        .replace(/\.{2,}/g, ".")
        .trim()
        // Une ligne commence toujours par une majuscule (« lavé… » si l'état manque).
        .replace(/^\p{Ll}/u, (c) => c.toUpperCase()),
    )
    .filter((line, i, all) => line !== "" || (i > 0 && all[i - 1] !== ""))
    .join("\n")
    .trim();
}

/** Valeurs disponibles pour les modèles, à partir d'un article. */
export interface ItemForText {
  /** Numéro écrit sur le vêtement (« 1.15 »). */
  numero?: string | null;
  /** Titre court de la fiche (« T-shirt Bisbee vert »). */
  title?: string | null;
  type?: string | null;
  brand?: string | null;
  color?: string | null;
  size?: string | null;
  material?: string | null;
  conditionLabel?: string | null;
  defects?: string[];
  measures?: { label: string; valueCm: number }[];
  /** Une ou deux phrases proposées par l'IA d'après les photos. */
  presentation?: string | null;
}

export function itemTemplateValues(item: ItemForText): TemplateValues {
  const fmt = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 });
  return {
    titre: item.title,
    numero: item.numero,
    type: item.type,
    marque: item.brand,
    couleur: item.color?.toLowerCase(),
    taille: item.size,
    // « M / 38 / 10 » → « M » : plus lisible dans un titre.
    taille_courte: item.size?.split(" / ")[0],
    matiere: item.material,
    etat: item.conditionLabel,
    presentation: stripFiller(item.presentation),
    defauts: item.defects?.length ? item.defects.join(", ") : null,
    mesures: item.measures?.length ? item.measures.map((m) => `- ${m.label} : ${fmt.format(m.valueCm)} cm`).join("\n") : null,
  };
}

/** Champs utilisables dans les modèles, affichés dans les réglages. */
export const TEMPLATE_FIELDS: { key: string; label: string }[] = [
  { key: "titre", label: "titre court de la fiche (« T-shirt Bisbee vert »)" },
  { key: "numero", label: "votre numéro d’article (« 1.15 »), vide s’il n’en a pas" },
  { key: "type", label: "catégorie (« T-shirts »)" },
  { key: "marque", label: "marque" },
  { key: "couleur", label: "couleur" },
  { key: "taille", label: "taille complète (« M / 38 / 10 »)" },
  { key: "taille_courte", label: "taille courte (« M »)" },
  { key: "presentation", label: "présentation proposée par l’IA d’après les photos (vide sinon)" },
  { key: "matiere", label: "matière" },
  { key: "etat", label: "état (« Très bon état »)" },
  { key: "defauts", label: "défauts, séparés par des virgules" },
  { key: "mesures", label: "mesures, une par ligne (vide si aucune mesure saisie)" },
];

/** Titre façon Vinted : « Pull col zippé Tommy Hilfiger gris anthracite – Taille XL ». */
export const DEFAULT_TITLE_TEMPLATE = "{titre}{taille_courte? - Taille }{taille_courte}";

/**
 * Description par défaut, dans le style de l'utilisateur : une phrase simple
 * sur le vêtement, les défauts dits franchement, puis état, taille et envoi.
 * Sobre, quelques émojis discrets. Modifiable dans les réglages.
 */
export const DEFAULT_DESCRIPTION_TEMPLATE = `{presentation}{defauts?
⚠ À noter : }{defauts}{defauts?. Regarde bien les photos.}

➡ État : {etat}{etat?, }lavé avant envoi
{taille?📏 Taille : }{taille}{matiere?
Matière : }{matiere}{mesures?
}{mesures}

📦 Envoi rapide et soigné
Prix négociable raisonnablement.
🎁 Réduction si tu t’abonnes à ma boutique ou si tu prends un lot de plusieurs articles.`;

/** Anciens modèles copiés dans les comptes à l'inscription : remplacés par les nouveaux. */
const LEGACY_TEMPLATES = new Set([
  // Modèle par défaut du 11 décembre au matin (« Regardez » au lieu de « Regarde »).
  `{presentation}{defauts?
⚠ À noter : }{defauts}{defauts?. Regardez bien les photos.}

➡ État : {etat}{etat?, }lavé avant envoi
{taille?📏 Taille : }{taille}{matiere?
Matière : }{matiere}{mesures?
}{mesures}

📦 Envoi rapide et soigné
Prix négociable raisonnablement.
🎁 Réduction si tu t’abonnes à ma boutique ou si tu prends un lot de plusieurs articles.`,
  "{titre} {taille_courte?taille }{taille_courte}",
  // Modèle par défaut du 10 décembre (avant le style émojis).
  `{titre}{taille?, taille }{taille}.{presentation?
}{presentation}{matiere?
Matière : }{matiere}

État :
{etat}{etat?, }lavé avant envoi, envoi rapide.{defauts?
À noter : }{defauts}
Prix négociable raisonnablement.
Réduction possible si tu t’abonnes à ma boutique ou si tu prends un lot de plusieurs articles.
{mesures?
Dimensions (à plat) :
}{mesures}`,
  // Modèle par défaut du 9 décembre, avant l'ajout de {presentation}.
  `{titre}{taille?, taille }{taille}.{matiere?
Matière : }{matiere}

État :
{etat}{etat?, }lavé avant envoi, envoi rapide.{defauts?
À noter : }{defauts}
Prix négociable raisonnablement.
Réduction possible si tu t’abonnes à ma boutique ou si tu prends un lot de plusieurs articles.
{mesures?
Dimensions (à plat) :
}{mesures}`,
  "{type} {marque} {couleur} taille {taille}",
  "{type} {marque} {couleur}{matiere?, }{matiere}. Taille {taille}.\n{etat}{defauts?\nDéfauts : }{defauts}.\n{mesures?Mesures à plat : }{mesures}\nEnvoi rapide et soigné.",
]);

/**
 * Une description enregistrée qui n'est que le rendu d'un ancien modèle (sans
 * retouche à la main) : on la traite comme automatique, pour qu'elle suive le
 * modèle actuel (ex. « Regardez » devenu « Regarde » le 11 décembre).
 */
export function isStaleTemplateRender(saved: string, values: TemplateValues): boolean {
  const norm = (t: string) => t.replace(/\s+/g, " ").trim();
  const target = norm(saved);
  for (const legacy of LEGACY_TEMPLATES) {
    if (norm(renderTemplate(legacy, values)) === target) return true;
  }
  return false;
}

export function effectiveTemplate(kind: "titre" | "description", stored: string | null | undefined): string {
  if (!stored || LEGACY_TEMPLATES.has(stored)) return kind === "titre" ? DEFAULT_TITLE_TEMPLATE : DEFAULT_DESCRIPTION_TEMPLATE;
  return stored;
}
