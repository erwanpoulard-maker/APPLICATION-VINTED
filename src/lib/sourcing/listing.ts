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

/** États possibles : seulement l'occasion (Vinted interdit de revendre du neuf acheté pour ça). */
export const USED_CONDITIONS = ["tres_bon", "bon", "satisfaisant"] as const;
export type UsedCondition = (typeof USED_CONDITIONS)[number];
export const isUsedCondition = (v: unknown): v is UsedCondition => (USED_CONDITIONS as readonly unknown[]).includes(v);

export function readCaptures(raw: unknown): Capture[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((c): c is Capture => !!c && typeof c.path === "string" && typeof c.sha === "string").slice(0, MAX_CAPTURES);
}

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

/** Prix affiché, à l'euro : 15 % au-dessus du prix de vente attendu, pour garder de la place aux offres. */
export function askingPriceCents(saleCents: number | null): number | null {
  return saleCents != null && saleCents > 0 ? Math.max(100, Math.round(saleCents / 0.85 / 100) * 100) : null;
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
