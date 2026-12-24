import { sizesFor } from "@/lib/catalog/vinted";
import type { Piece } from "./piece";
import { nomBac } from "./piece";

/** Ce que « Finir » sait demander, dans l'ordre où l'on a l'étiquette en main. */
export const QUESTIONS = ["taille", "etat", "prix", "bac"] as const;
export type Question = (typeof QUESTIONS)[number];

type AFinir = Pick<Piece, "manque" | "bac">;

/** Questions à poser pour un article. Le bac n'empêche pas de publier, mais on le demande tant qu'on y est. */
export function questionsDe(p: AFinir): Question[] {
  return QUESTIONS.filter((q) => (q === "bac" ? !p.bac : p.manque.includes(q === "etat" ? "état" : q)));
}

/** Ce qui manque et ne se répond pas en un geste (titre, catégorie, photos). */
export function resteAilleurs(p: Pick<Piece, "manque">): string[] {
  return p.manque.filter((m) => !["taille", "état", "prix"].includes(m));
}

/** Tailles proposées en boutons : celles que Vinted accepte, sans noyer l'écran. */
export function taillesProposees(categorieKey: string | null): string[] {
  const toutes = sizesFor(categorieKey).filter((t) => !/^autre/i.test(t));
  if (toutes.length <= 20) return toutes;
  const jeans = toutes.filter((t) => {
    const w = /^W(\d{2})/.exec(t);
    return w && Number(w[1]) >= 26 && Number(w[1]) <= 40;
  });
  return jeans.length ? jeans : toutes.slice(0, 20);
}

/** Famille d'un article pour comparer les prix : « f.vet.jeans » pour tous les jeans femme. */
const famille = (key: string | null) => key?.split(".").slice(0, 3).join(".") ?? null;

/** Prix moyen, à l'euro, des articles de la même famille ; null s'il n'y en a pas. */
export function prixHabituel(p: Piece, tous: Piece[]): { cents: number; nombre: number } | null {
  const f = famille(p.categorieKey);
  const memes = f ? tous.filter((x) => x.prix != null && x.id !== p.id && famille(x.categorieKey) === f) : [];
  if (!memes.length) return null;
  return { cents: Math.round(memes.reduce((s, x) => s + x.prix!, 0) / memes.length / 100) * 100, nombre: memes.length };
}

export interface CaseBac {
  nom: string;
  occupants: Piece[];
}

/**
 * Le mur de bacs, d'après la façon de noter déjà utilisée (« A12 ») : la lettre
 * la plus fréquente, les numéros autour du premier bac libre. Vide si les bacs
 * ont des noms libres (« Étagère du salon ») : on tape alors le nom.
 */
export function murDeBacs(tous: Piece[]): { cases: CaseBac[]; libre: string | null; autres: string[] } {
  const ranges = tous.filter((p) => p.bac && p.etape !== "vendu");
  const lus = ranges.map((p) => ({ p, m: /^([A-Za-z]{1,3})\s?-?(\d{1,3})$/.exec(nomBac(p.bac)!) }));
  const lettres = new Map<string, number>();
  for (const { m } of lus) if (m) lettres.set(m[1].toUpperCase(), (lettres.get(m[1].toUpperCase()) ?? 0) + 1);
  const autres = [...new Set(lus.filter(({ m }) => !m).map(({ p }) => nomBac(p.bac)!))].slice(0, 8);
  if (ranges.length && !lettres.size) return { cases: [], libre: null, autres };
  const lettre = [...lettres].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "A";
  const par = new Map<number, Piece[]>();
  for (const { p, m } of lus) if (m && m[1].toUpperCase() === lettre) par.set(Number(m[2]), [...(par.get(Number(m[2])) ?? []), p]);
  let libre = 1;
  while (par.has(libre)) libre++;
  const debut = libre <= 12 ? 1 : libre - 7;
  return { cases: Array.from({ length: 15 }, (_, i) => ({ nom: `${lettre}${debut + i}`, occupants: par.get(debut + i) ?? [] })), libre: `${lettre}${libre}`, autres };
}
