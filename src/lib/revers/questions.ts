import { sizesFor } from "@/lib/catalog/vinted";
import type { Piece } from "./piece";

/** Ce que « Finir » sait demander, dans l'ordre où l'on a l'étiquette en main. */
export const QUESTIONS = ["taille", "etat", "prix", "numero"] as const;
export type Question = (typeof QUESTIONS)[number];

/** Ce qui manque et se répond en un geste. */
export function aRepondre(manque: readonly string[]): Question[] {
  return QUESTIONS.filter((q) => manque.includes(q === "etat" ? "état" : q));
}

/** Questions à poser pour un article. Le numéro n'empêche pas de publier, mais on le demande tant qu'on y est. */
export function questionsDe(p: Pick<Piece, "manque" | "numero">): Question[] {
  return [...aRepondre(p.manque), ...(p.numero ? [] : (["numero"] as const))];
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
