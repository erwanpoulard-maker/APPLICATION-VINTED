import { cleNumero, comparerNumeros, normaliserNumero } from "./numero";

/** Sans accents, majuscules ni apostrophes : ce qu'on tape se compare à ce qui est écrit. */
export const simple = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f’']/g, "");

export interface Cherchable {
  code: string;
  numero: string | null;
  /** Tout ce qui se cherche, en une ligne. */
  mots: string;
}

/** Le numéro tapé en entier d'abord, puis ceux qui commencent pareil, puis les titres et les marques. */
export function chercherArticles<T extends Cherchable>(items: readonly T[], mot: string): T[] {
  const numero = normaliserNumero(mot);
  if (!numero) return [...items];
  const cle = cleNumero(numero);
  const mots = simple(mot).split(/\s+/).filter(Boolean);
  const rang = (i: T) => {
    const sien = i.numero ? cleNumero(i.numero) : null;
    if (sien === cle || i.code.toLowerCase() === cle) return 0;
    if (sien?.startsWith(cle)) return 1;
    return mots.every((w) => simple(i.mots).includes(w)) ? 2 : 3;
  };
  return items
    .map((i) => ({ i, r: rang(i) }))
    .filter((x) => x.r < 3)
    .sort((a, b) => a.r - b.r || (a.r === 1 ? comparerNumeros(a.i.numero!, b.i.numero!) : 0))
    .map((x) => x.i);
}
