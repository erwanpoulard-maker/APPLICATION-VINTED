/**
 * Qualité d'un produit d'après ses matières, sans IA : chaque matière a une
 * note (tenue, toucher, valeur perçue sur Vinted) et un défaut connu à l'usage.
 * La composition « 95 % polyester, 5 % élasthanne » donne une moyenne pondérée,
 * puis un niveau comparé aux enseignes que les acheteurs Vinted connaissent.
 *
 * Comparer à une marque sert seulement à situer la qualité. Une annonce Vinted ne
 * doit jamais citer une marque qui n'est pas celle de l'article.
 */

export type QualityTier = "tres_bas" | "entree" | "milieu" | "bon" | "premium";

export const TIER_LABEL: Record<QualityTier, string> = {
  tres_bas: "Très bas de gamme",
  entree: "Entrée de gamme",
  milieu: "Milieu de gamme",
  bon: "Bonne qualité",
  premium: "Matière premium",
};

/** Où se situe ce niveau, pour un acheteur qui connaît les enseignes. */
export const TIER_REFERENCE: Record<QualityTier, string> = {
  tres_bas: "en dessous de Shein et Primark",
  entree: "comme Shein, Primark",
  milieu: "comme H&M, Zara, Mango",
  bon: "comme Uniqlo, COS, Massimo Dutti",
  premium: "matière digne du haut de gamme (Sandro, Maje, luxe)",
};

interface Material {
  /** Mots qui la désignent dans une composition (sans accents, minuscules). */
  names: string[];
  label: string;
  score: number;
  /** Ce qui arrive à l'usage : utile puisque l'article sera revendu après avoir servi. */
  wear: string;
}

const MATERIALS: Material[] = [
  // Textiles
  { names: ["cachemire", "cashmere"], label: "cachemire", score: 9, wear: "garde sa valeur si on évite les mites et le lavage en machine" },
  { names: ["soie", "silk"], label: "soie", score: 8, wear: "fragile au lavage, mais très recherchée d'occasion" },
  { names: ["merinos", "merino"], label: "laine mérinos", score: 8, wear: "tient bien, bouloche peu" },
  { names: ["laine", "wool", "alpaga", "alpaca", "mohair"], label: "laine", score: 8, wear: "tient bien si lavée à froid" },
  { names: ["lin", "linen"], label: "lin", score: 8, wear: "se froisse mais dure des années" },
  { names: ["cuir veritable", "genuine leather", "cuir de vachette", "cuir pleine fleur", "daim veritable"], label: "cuir véritable", score: 8, wear: "se patine, garde sa valeur" },
  { names: ["lyocell", "tencel"], label: "lyocell", score: 7, wear: "doux et solide" },
  { names: ["coton bio", "organic cotton"], label: "coton bio", score: 7, wear: "solide, se lave bien" },
  { names: ["coton", "cotton"], label: "coton", score: 6, wear: "solide, peut rétrécir un peu" },
  { names: ["modal"], label: "modal", score: 6, wear: "doux, peut boulocher légèrement" },
  { names: ["polyamide", "nylon"], label: "polyamide", score: 5, wear: "résistant, mais toucher synthétique" },
  { names: ["viscose", "rayonne", "rayon"], label: "viscose", score: 4, wear: "se déforme et rétrécit facilement au lavage" },
  { names: ["polyester", "poly"], label: "polyester", score: 3, wear: "bouloche, garde les odeurs, toucher bas de gamme" },
  { names: ["acrylique", "acrylic"], label: "acrylique", score: 2, wear: "bouloche vite, perd sa forme" },
  { names: ["simili", "cuir pu", "pu leather", "polyurethane", "pu", "faux leather", "cuir vegan"], label: "simili-cuir (PU)", score: 2, wear: "pèle et craquelle en 1 à 2 ans" },
  { names: ["elasthanne", "spandex", "elastane", "lycra"], label: "élasthanne", score: 5, wear: "donne de l'élasticité, se détend avec le temps" },
  // Objets
  { names: ["acier inoxydable", "inox", "stainless steel", "acier titane", "titanium steel", "titane"], label: "acier inoxydable", score: 8, wear: "ne rouille pas, ne noircit pas" },
  { names: ["bois massif", "solid wood", "noyer", "chene", "hetre"], label: "bois massif", score: 8, wear: "dure, se répare" },
  { names: ["ceramique", "ceramic", "porcelaine", "gres"], label: "céramique", score: 7, wear: "solide mais casse à l'envoi si mal emballée" },
  { names: ["aluminium", "aluminum"], label: "aluminium", score: 7, wear: "léger et solide" },
  { names: ["verre", "glass", "borosilicate"], label: "verre", score: 6, wear: "casse à l'envoi si mal emballé" },
  { names: ["silicone"], label: "silicone", score: 6, wear: "souple, se nettoie bien" },
  { names: ["bambou", "bamboo"], label: "bambou", score: 6, wear: "correct, peut se fendre à l'humidité" },
  { names: ["abs"], label: "plastique ABS", score: 4, wear: "se raye, se fend sous le choc" },
  { names: ["alliage de zinc", "zinc alloy", "alliage", "alloy"], label: "alliage de zinc", score: 3, wear: "noircit et vert-de-grise sur la peau" },
  { names: ["plaque or", "gold plated", "dore", "plaque argent", "silver plated"], label: "plaqué", score: 3, wear: "le placage s'use vite" },
  { names: ["polypropylene", "pp"], label: "plastique PP", score: 3, wear: "fait bon marché, se déforme à la chaleur" },
  { names: ["mdf", "agglomere", "panneau de particules"], label: "MDF", score: 3, wear: "gonfle à l'humidité, s'abîme au transport" },
  { names: ["pvc"], label: "PVC", score: 2, wear: "jaunit et durcit" },
  { names: ["plastique", "plastic"], label: "plastique", score: 3, wear: "fait bon marché" },
  { names: ["metal", "fer", "iron"], label: "métal", score: 5, wear: "peut rouiller" },
];

const strip = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[’']/g, " ");

export interface Fiber {
  label: string;
  share: number;
  score: number;
  wear: string;
}

/**
 * Lit une composition : « 95 % polyester, 5 % élasthanne », « Coton 100% »,
 * « Matière : ABS + silicone ». Sans pourcentages, les matières citées comptent à parts égales.
 */
export function parseComposition(text: string | null | undefined): Fiber[] {
  if (!text) return [];
  // Les noms longs d'abord (« coton bio » avant « coton », « cuir pu » avant « pu »).
  const names = MATERIALS.flatMap((m) => m.names.map((n) => ({ n, m }))).sort((a, b) => b.n.length - a.n.length);
  const found: { m: Material; share: number | null }[] = [];
  // Un morceau = une matière : « 95 % polyester », « élasthanne 5% », « ABS ».
  const parts = strip(text)
    .split(/[,;+/\n]|\bet\b|\band\b/)
    // « 95 % polyester 5 % élasthanne » ou « polyester 95 % élasthanne 5 % » sans virgule.
    .flatMap((p) => (/^\s*\d/.test(p) ? p.split(/\s+(?=\d{1,3}(?:[.,]\d+)?\s*%)/) : p.split(/(?<=%)\s+/)));
  for (const part of parts) {
    const hit = names.find(({ n }) => new RegExp(`(^|[^a-z])${n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^a-z]|$)`).test(part));
    if (!hit || found.some((f) => f.m === hit.m)) continue;
    const pct = part.match(/(\d{1,3}(?:[.,]\d+)?)\s*%/);
    const share = pct ? Number.parseFloat(pct[1].replace(",", ".")) : null;
    found.push({ m: hit.m, share: share != null && share > 0 && share <= 100 ? share : null });
  }
  if (!found.length) return [];
  const known = found.filter((f) => f.share != null);
  const totalKnown = known.reduce((s, f) => s + (f.share ?? 0), 0);
  const unknown = found.length - known.length;
  const rest = Math.max(0, 100 - totalKnown);
  return found.map((f) => ({
    label: f.m.label,
    share: f.share ?? (known.length ? rest / unknown : 100 / found.length),
    score: f.m.score,
    wear: f.m.wear,
  }));
}

export interface MaterialQuality {
  score: number;
  tier: QualityTier;
  fibers: Fiber[];
  /** Phrase simple : niveau, comparaison, défaut principal à l'usage. */
  summary: string;
}

export function tierOf(score: number): QualityTier {
  if (score < 2.5) return "tres_bas";
  if (score < 4) return "entree";
  if (score < 5.5) return "milieu";
  if (score < 7) return "bon";
  return "premium";
}

export function materialQuality(text: string | null | undefined): MaterialQuality | null {
  const fibers = parseComposition(text);
  if (!fibers.length) return null;
  const total = fibers.reduce((s, f) => s + f.share, 0) || 1;
  // L'élasthanne en petite quantité ne dit rien de la qualité : on ne le compte pas.
  const counted = fibers.filter((f) => !(f.label === "élasthanne" && f.share <= 10));
  const base = counted.length ? counted : fibers;
  const weight = base.reduce((s, f) => s + f.share, 0) || total;
  const raw = base.reduce((s, f) => s + f.score * f.share, 0) / weight;
  const score = Math.min(10, Math.max(1, Math.round(raw)));
  const tier = tierOf(raw);
  const main = [...base].sort((a, b) => b.share - a.share)[0];
  const compo = fibers.map((f) => `${Math.round(f.share)} % ${f.label}`).join(", ");
  return { score, tier, fibers, summary: `${compo} : ${TIER_LABEL[tier].toLowerCase()} (${TIER_REFERENCE[tier]}). À l'usage, le ${main.label} ${main.wear}.` };
}

/** Note finale : la composition lue fait foi, l'avis de l'IA l'affine (finitions, coutures, épaisseur). */
export function blendQuality(fromMaterials: number | null, fromAi: number | null): number | null {
  if (fromMaterials == null) return fromAi;
  if (fromAi == null) return fromMaterials;
  return Math.min(10, Math.max(1, Math.round(fromMaterials * 0.6 + fromAi * 0.4)));
}
