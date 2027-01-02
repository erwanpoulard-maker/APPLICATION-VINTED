/**
 * Dropshipping : les rayons, les recherches de vêtements proposées, et ce que ces vêtements valent
 * vraiment sur Vinted. Les autres objets n'ont pas de repère : leur prix de vente vient d'un relevé
 * Vinted ou de la recherche approfondie, jamais d'une supposition.
 */

export const RAYONS = ["Manteaux", "Doudounes", "Vestes", "Pulls et gilets", "Sweats", "Hauts", "Robes", "Jupes", "Pantalons", "Jeans", "Ensembles"] as const;
export type Rayon = (typeof RAYONS)[number];
export type Public = "femme" | "homme" | "mixte";

/** Rangé dans « category » : trouvé par la recherche, mais ce n'est pas ce que vous cherchiez. */
export const HORS_SUJET = "Hors sujet";
/** Rangé dans « notes » : l'objet part d'un entrepôt de l'Union européenne, donc sans douane. */
export const ENTREPOT_LOCAL = "entrepot_local";

export const ecrireRayon = (rayon: Rayon, pour: Public) => (pour === "mixte" ? rayon : `${rayon} ${pour}`);

/** « Manteaux femme » → Manteaux, femme. null pour ce qui n'est pas un vêtement (« Maison », « Sport »…). */
export function lireRayon(category: string | null): { rayon: Rayon; pour: Public } | null {
  const m = category?.match(/^(.*?)(?: (femme|homme))?$/);
  const rayon = RAYONS.find((r) => r === m?.[1]);
  return rayon ? { rayon, pour: (m?.[2] as Public | undefined) ?? "mixte" } : null;
}

/** Prix demandés sur Vinted, en euros : un quart des annonces sous « bas », la moitié sous « milieu », une sur dix au-dessus de « haut ». */
export interface Repere {
  bas: number;
  milieu: number;
  haut: number;
}

export interface Piste {
  cle: string;
  nom: string;
  rayon: Rayon;
  /** Les mots tapés sur Temu. Pas de « homme » quand le type n'existe pas pour eux. */
  femme: string;
  homme?: string;
  /** Mois où ça se vend le mieux d'occasion. */
  mois: number[];
  repere: Repere;
}

/**
 * Les recherches proposées. Leurs repères sont des prix DEMANDÉS pour du Shein en très bon état, ce qui ressemble
 * le plus à un vêtement Temu porté puis revendu : une page de recherche Vinted par type, 86 à 96 annonces chacune,
 * lue le 29 décembre 2026. N'ajouter un type ici qu'avec un vrai relevé.
 */
export const REPERES_LE = "29 décembre 2026";
export const PISTES: Piste[] = [
  { cle: "fourrure", nom: "Fausse fourrure", rayon: "Manteaux", femme: "manteau fausse fourrure femme", homme: "veste peau lainée homme", mois: [10, 11, 12, 1, 2], repere: { bas: 10, milieu: 20, haut: 30 } },
  { cle: "manteau", nom: "Manteau long", rayon: "Manteaux", femme: "manteau long femme", homme: "manteau long homme", mois: [9, 10, 11, 12, 1, 2], repere: { bas: 8, milieu: 12, haut: 25 } },
  { cle: "cuir", nom: "Veste façon cuir", rayon: "Vestes", femme: "veste simili cuir femme", homme: "veste façon cuir homme", mois: [2, 3, 4, 5, 9, 10, 11], repere: { bas: 8, milieu: 10, haut: 22 } },
  { cle: "trench", nom: "Trench", rayon: "Manteaux", femme: "trench long femme", homme: "trench long homme", mois: [2, 3, 4, 5, 9, 10], repere: { bas: 7, milieu: 10, haut: 20 } },
  { cle: "doudoune", nom: "Doudoune", rayon: "Doudounes", femme: "doudoune femme", homme: "doudoune homme", mois: [9, 10, 11, 12, 1], repere: { bas: 5, milieu: 10, haut: 20 } },
  { cle: "tailleur", nom: "Ensemble tailleur", rayon: "Ensembles", femme: "ensemble tailleur femme", homme: "costume homme ensemble", mois: [1, 2, 3, 4, 5, 9, 10], repere: { bas: 6, milieu: 10, haut: 18 } },
  { cle: "soiree", nom: "Robe de soirée", rayon: "Robes", femme: "robe de soirée longue femme", mois: [3, 4, 5, 6, 7, 11, 12], repere: { bas: 5, milieu: 7.5, haut: 20 } },
  { cle: "robe", nom: "Robe longue", rayon: "Robes", femme: "robe longue femme", mois: [3, 4, 5, 6, 7, 8], repere: { bas: 4, milieu: 6.5, haut: 14 } },
  { cle: "pull", nom: "Pull torsadé", rayon: "Pulls et gilets", femme: "pull torsadé femme", homme: "pull torsadé homme", mois: [9, 10, 11, 12, 1, 2], repere: { bas: 2, milieu: 3, haut: 7.5 } },
];

/**
 * Pour les rayons sans relevé : tout Shein confondu sur Vinted, médiane 3 €, un quart sous 2 €, 20 € au plus
 * (friptadium.com, « Revendre Shein et Temu sur Vinted »).
 */
export const REPERE_GENERAL: Repere = { bas: 2, milieu: 3, haut: 20 };

/** Ce que vaut un vêtement sur Vinted : son type précis s'il a été relevé, sinon la fourchette de son rayon. */
export function repereDe(type: string, rayon: Rayon): Repere {
  const piste = PISTES.find((p) => p.cle === type);
  if (piste) return piste.repere;
  const connus = PISTES.filter((p) => p.rayon === rayon).map((p) => p.repere);
  if (!connus.length) return REPERE_GENERAL;
  const milieux = connus.map((r) => r.milieu).sort((a, b) => a - b);
  return { bas: Math.min(...connus.map((r) => r.bas)), milieu: milieux[Math.floor((milieux.length - 1) / 2)], haut: Math.max(...connus.map((r) => r.haut)) };
}

/** Prix demandé (euros) ramené dans la fourchette vue sur Vinted, puis prix de vente attendu après offre (centimes). */
export function venteAttendue(r: Repere, prixDemande: number, offrePct: number): { basCents: number; venteCents: number; hautCents: number } {
  const prix = Number.isFinite(prixDemande) && prixDemande > 0 ? Math.min(Math.max(prixDemande, r.bas), r.haut) : r.milieu;
  const cents = (euros: number) => Math.round(euros * (100 - offrePct));
  return { basCents: cents(r.bas), venteCents: cents(prix), hautCents: cents(r.haut) };
}

/** Commandé aujourd'hui, l'article est reçu, porté et mis en vente dans cinq semaines environ. */
const DELAI_JOURS = 35;
export function moisDeVente(now: Date): number {
  return new Date(now.getTime() + DELAI_JOURS * 86_400_000).getUTCMonth() + 1;
}

/** Les recherches dans l'ordre utile : celles du moment d'abord, les mieux revendues en tête. */
export function pistesPour(pour: "femme" | "homme", mois: number): (Piste & { mots: string; enSaison: boolean })[] {
  return PISTES.flatMap((p) => {
    const mots = p[pour];
    return mots ? [{ ...p, mots, enSaison: p.mois.includes(mois) }] : [];
  }).sort((a, b) => Number(b.enSaison) - Number(a.enSaison) || b.repere.milieu - a.repere.milieu);
}

/** Celles cochées d'office : quatre recherches, soit environ 80 vêtements. */
export const PRECOCHEES = 4;

/** « 8 700+ ventes », « 10K+ vendus » → 8700, 10000 (pour trier). */
export function nombreDeVentes(texte: string | null): number {
  const m = (texte ?? "").replace(/\s/g, "").match(/(\d[\d.,]*)(k?)/i);
  if (!m) return 0;
  const n = m[2] ? Number.parseFloat(m[1].replace(",", ".")) * 1000 : Number.parseInt(m[1].replace(/[.,]/g, ""), 10);
  return Number.isFinite(n) ? Math.round(n) : 0;
}

/** Une photo Temu à la bonne taille. Seulement les images de Temu, en https ; null pour toute autre adresse. */
export function photoTemu(raw: string | null, largeur: number): string | null {
  if (!raw) return null;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  const host = url.hostname.toLowerCase();
  if (url.protocol !== "https:" || url.port || url.username || url.password || !/(^|\.)(kwcdn|temu)\.com$/.test(host)) return null;
  return `https://${host}${url.pathname}?imageView2/2/w/${largeur}/q/70/format/webp`;
}
