/**
 * Lettre des numéros d'une nouvelle boutique : la première lettre libre (A, B, C…).
 * Avec un nom donné, on essaie d'abord ses lettres (gardé pour un renommage éventuel).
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

/** Nom de la boutique suivante : « Boutique 2 », « Boutique 3 »… le premier numéro libre. */
export function nextShopName(names: string[]): string {
  const taken = new Set(names.map((n) => n.trim().toLowerCase()));
  let n = 1;
  while (taken.has(`boutique ${n}`)) n++;
  return `Boutique ${n}`;
}
