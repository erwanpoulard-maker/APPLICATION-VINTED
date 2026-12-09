/** Statuts d'un article : couleur + icône + mot (jamais la couleur seule). */

export const ITEM_STATUSES = [
  "brouillon",
  "photos_a_valider",
  "pret",
  "publie",
  "reserve",
  "en_pause",
  "vendu",
  "expedie",
  "termine",
  "retire",
] as const;

export type ItemStatus = (typeof ITEM_STATUSES)[number];

/** Le statut affiché ajoute « à réexaminer » : un article publié avec un rappel échu. */
export type DisplayStatus = ItemStatus | "a_reexaminer";

export type StatusIcon = "dashed" | "check" | "dot" | "clock" | "bookmark" | "pause" | "sold" | "truck" | "box" | "photos";

export interface StatusStyle {
  label: string;
  icon: StatusIcon;
  /** Classe Tailwind du badge (voir globals.css). */
  tone: "neutral" | "blue" | "green" | "orange" | "teal" | "slate" | "violet";
}

export const STATUS_STYLES: Record<DisplayStatus, StatusStyle> = {
  brouillon: { label: "À préparer", icon: "dashed", tone: "neutral" },
  photos_a_valider: { label: "Photos à valider", icon: "photos", tone: "neutral" },
  pret: { label: "Prêt à publier", icon: "check", tone: "blue" },
  publie: { label: "En vente", icon: "dot", tone: "green" },
  a_reexaminer: { label: "À réexaminer", icon: "clock", tone: "orange" },
  reserve: { label: "Réservé", icon: "bookmark", tone: "teal" },
  en_pause: { label: "En pause", icon: "pause", tone: "slate" },
  vendu: { label: "Vendu", icon: "sold", tone: "violet" },
  expedie: { label: "Expédié", icon: "truck", tone: "violet" },
  termine: { label: "Archivé", icon: "box", tone: "slate" },
  retire: { label: "Retiré", icon: "box", tone: "slate" },
};

export const CONDITION_LABELS = {
  neuf_etiquette: "Neuf avec étiquette",
  neuf: "Neuf sans étiquette",
  tres_bon: "Très bon état",
  bon: "Bon état",
  satisfaisant: "Satisfaisant",
} as const;

export type ItemCondition = keyof typeof CONDITION_LABELS;

export function displayStatus(status: ItemStatus, hasDueReminder: boolean): DisplayStatus {
  return status === "publie" && hasDueReminder ? "a_reexaminer" : status;
}
