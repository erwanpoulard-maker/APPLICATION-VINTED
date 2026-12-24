import type { ItemStatus } from "@/lib/domain/status";

/** Les quatre étapes d'un article, comme on en parle : à finir, prêt, en vente, vendu. */
export type Etape = "finir" | "pret" | "vente" | "vendu";

export const ETAPES: { cle: Etape; un: string; tous: string }[] = [
  { cle: "finir", un: "À finir", tous: "À finir" },
  { cle: "pret", un: "Prêt", tous: "Prêts" },
  { cle: "vente", un: "En vente", tous: "En vente" },
  { cle: "vendu", un: "Vendu", tous: "Vendus" },
];

const DE: Record<ItemStatus, Etape> = {
  brouillon: "finir",
  photos_a_valider: "finir",
  pret: "pret",
  publie: "vente",
  reserve: "vente",
  en_pause: "vente",
  vendu: "vendu",
  expedie: "vendu",
  termine: "vendu",
  retire: "vendu",
};
export const etapeDe = (s: ItemStatus): Etape => DE[s];

const NOMS: Record<string, string> = {
  prix: "le prix",
  taille: "la taille",
  état: "l’état",
  titre: "le titre",
  catégorie: "la catégorie",
  "catégorie à préciser": "la catégorie exacte",
  photos: "des photos",
  "photos à compléter": "des photos",
  bac: "le bac",
};

/** « la taille, le prix et le bac » */
export function direManque(missing: readonly string[]): string {
  const l = [...new Set(missing.map((m) => NOMS[m] ?? m))];
  return l.length < 2 ? (l[0] ?? "") : `${l.slice(0, -1).join(", ")} et ${l.at(-1)}`;
}
