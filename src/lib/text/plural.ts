/**
 * « 1 photo », « 3 photos » : écrit le nombre et accorde chaque mot marqué
 * « (s) » (« photo(s) sélectionnée(s) »). Au singulier pour 0 et 1, comme en français.
 */
export function plural(count: number, words: string): string {
  return `${count} ${words.replace(/\(s\)/g, Math.abs(count) >= 2 ? "s" : "")}`;
}
