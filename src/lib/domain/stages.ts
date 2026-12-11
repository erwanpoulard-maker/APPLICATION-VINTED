import type { ItemStatus } from "./status";

/**
 * Les quatre parties du stock, telles que l'utilisateur les nomme.
 * L'application ne lit pas Vinted : un article passe d'une partie à l'autre
 * quand on clique le bouton de l'étape suivante.
 */
export type StockView = "tout" | "creation" | "vente" | "a_expedier";

export const STOCK_VIEWS: { id: StockView; label: string; statuses: ItemStatus[] | null; empty: string }[] = [
  { id: "tout", label: "Tout le stock", statuses: null, empty: "Aucun article pour l’instant." },
  { id: "creation", label: "En création", statuses: ["brouillon", "photos_a_valider", "pret"], empty: "Aucun article en préparation." },
  { id: "vente", label: "En vente", statuses: ["publie", "reserve", "en_pause"], empty: "Aucun article marqué « en vente ». Après l’avoir mis sur Vinted, cliquez « Mis en vente »." },
  { id: "a_expedier", label: "Vendu à expédier", statuses: ["vendu"], empty: "Rien à expédier." },
];

export function stageOf(status: ItemStatus): StockView | null {
  return STOCK_VIEWS.find((v) => v.statuses?.includes(status))?.id ?? null;
}

export interface StatusStep {
  to: ItemStatus;
  label: string;
  /** Phrase courte affichée au survol. */
  hint: string;
}

/** Étape suivante : un seul bouton par article. */
export function nextStep(status: ItemStatus): StatusStep | null {
  switch (stageOf(status)) {
    case "creation":
      return { to: "publie", label: "Mis en vente ✓", hint: "Je viens de le publier sur Vinted" };
    case "vente":
      return { to: "vendu", label: "Vendu ✓", hint: "Il est vendu sur Vinted : à expédier" };
    case "a_expedier":
      return { to: "expedie", label: "Expédié ✓", hint: "Colis déposé" };
    default:
      return null;
  }
}

/** Retour en arrière après un clic de trop. */
export function previousStep(status: ItemStatus): StatusStep | null {
  switch (status) {
    case "publie":
    case "reserve":
    case "en_pause":
      return { to: "pret", label: "Remettre en création", hint: "Plus en ligne sur Vinted" };
    case "vendu":
      return { to: "publie", label: "Annuler la vente", hint: "La vente ne s’est pas faite : de nouveau en vente" };
    case "expedie":
      return { to: "vendu", label: "Pas encore expédié", hint: "Remettre dans « Vendu à expédier »" };
    default:
      return null;
  }
}
