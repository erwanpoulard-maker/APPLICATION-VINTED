/**
 * Lettre des numéros d'une nouvelle boutique, proposée à partir du prénom :
 * « Maman » → M, « Frère » → F ; si la lettre est prise, la suivante du prénom, puis la première libre.
 */
export function suggestPrefix(name: string, used: string[]): string {
  const taken = new Set(used.map((u) => u.toUpperCase()));
  const letters = name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/[^A-Z]/g, "");
  for (const l of letters) if (!taken.has(l)) return l;
  for (const l of "ABCDEFGHIJKLMNOPQRSTUVWXYZ") if (!taken.has(l)) return l;
  return "";
}
