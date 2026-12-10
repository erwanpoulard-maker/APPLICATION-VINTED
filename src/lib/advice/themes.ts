/** Thèmes des fiches de conseils, dans l'ordre d'affichage. */
export const ADVICE_THEMES = [
  { key: "photos", label: "Photos" },
  { key: "preparation", label: "Lavage et préparation" },
  { key: "prix", label: "Prix et grades" },
  { key: "annonces", label: "Titres et descriptions" },
  { key: "visibilite", label: "Publication et visibilité" },
  { key: "activite", label: "Faire grandir l’activité" },
  { key: "fiscalite", label: "Fiscalité et statut" },
  { key: "support", label: "Support Vinted" },
  { key: "plateformes", label: "Autres plateformes et outils" },
] as const;

export type AdviceTheme = (typeof ADVICE_THEMES)[number]["key"];

export function themeLabel(key: string): string {
  return ADVICE_THEMES.find((t) => t.key === key)?.label ?? "Autres";
}

export function isAdviceTheme(key: string): key is AdviceTheme {
  return ADVICE_THEMES.some((t) => t.key === key);
}
