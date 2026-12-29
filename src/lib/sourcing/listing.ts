import { brandRisk } from "./margin";

/**
 * Du produit Temu à l'annonce : règles sans IA.
 * Les captures Temu servent à contrôler l'article reçu. Elles ne vont jamais
 * dans l'annonce : Vinted n'accepte que des photos prises par le vendeur, de
 * l'article qu'il a en main.
 */

export interface Capture {
  path: string;
  sha: string;
}

export interface ProductFacts {
  material: string | null;
  dimensions: string | null;
  sizes: string | null;
  color: string | null;
  features: string[];
}

export const MAX_CAPTURES = 8;
/** Images rendues par votre Gemini à partir de la photo Temu, gardées par objet. */
export const MAX_GEMINI = 4;

/** États possibles : seulement l'occasion (Vinted interdit de revendre du neuf acheté pour ça). */
export const USED_CONDITIONS = ["tres_bon", "bon", "satisfaisant"] as const;
export type UsedCondition = (typeof USED_CONDITIONS)[number];
export const isUsedCondition = (v: unknown): v is UsedCondition => (USED_CONDITIONS as readonly unknown[]).includes(v);

const images = (raw: unknown, gemini: boolean): Capture[] =>
  (Array.isArray(raw) ? raw : [])
    .filter((c) => !!c && typeof c.path === "string" && typeof c.sha === "string" && (c.gemini === true) === gemini)
    .map((c) => ({ path: c.path, sha: c.sha }));

/** Vos captures d'écran de la page Temu. */
export const readCaptures = (raw: unknown): Capture[] => images(raw, false).slice(0, MAX_CAPTURES);

/** Les images de votre Gemini faites depuis la photo Temu, la plus récente d'abord. Un aperçu : elles ne partent jamais sur Vinted. */
export const readGemini = (raw: unknown): Capture[] => images(raw, true).slice(0, MAX_GEMINI);

/** Les deux listes, telles qu'elles sont rangées ensemble sur l'objet (colonne « captures »). */
export const writeImages = (captures: Capture[], gemini: Capture[]) => [
  ...captures.slice(0, MAX_CAPTURES).map(({ path, sha }) => ({ path, sha })),
  ...gemini.slice(0, MAX_GEMINI).map(({ path, sha }) => ({ path, sha, gemini: true })),
];

export function readFacts(raw: unknown): ProductFacts | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  const text = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim().slice(0, 300) : null);
  const facts = {
    material: text(r.material),
    dimensions: text(r.dimensions),
    sizes: text(r.sizes),
    color: text(r.color),
    features: Array.isArray(r.features) ? r.features.map(text).filter((v): v is string => !!v).slice(0, 5) : [],
  };
  return facts.material || facts.dimensions || facts.sizes || facts.color || facts.features.length ? facts : null;
}

const words = (v: string) => v.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").match(/[a-z]{4,}|\d+/g) ?? [];

/** Ce que la personne doit contrôler sur l'article reçu : Temu l'annonce, les photos ne le prouvent pas. */
export function toCheck(facts: ProductFacts | null, seen: { material: string | null; size: string | null; brand: string | null; title: string }, orderedSize: string | null): string[] {
  const out: string[] = [];
  if (facts?.material) {
    if (!seen.material) out.push(`Matière : Temu annonce « ${facts.material} », à confirmer sur l’étiquette avant de l’écrire.`);
    else {
      const label = new Set(words(seen.material));
      if (words(facts.material).some((w) => !label.has(w))) out.push(`Matière : l’étiquette dit « ${seen.material} », Temu annonçait « ${facts.material} ». Gardez celle de l’étiquette.`);
    }
  }
  if (facts?.dimensions) out.push(`Dimensions : Temu annonce « ${facts.dimensions} », mesurez avant de les écrire.`);
  if (!seen.size && orderedSize) out.push(`Taille : vous aviez choisi « ${orderedSize} », vérifiez l’étiquette.`);
  const brand = brandRisk(`${seen.brand ?? ""} ${seen.title}`);
  if (brand) out.push(`Marque « ${brand} » visible : un produit Temu de marque est une copie, à ne pas mettre en vente.`);
  return out;
}

/** Taille commandée, d'après le choix fait pour le suivi du stock ({"Taille": "M"}). */
export function orderedSize(choice: Record<string, string>): string | null {
  const hit = Object.entries(choice).find(([k]) => /taille|size|pointure/i.test(k));
  return hit?.[1] ?? null;
}
