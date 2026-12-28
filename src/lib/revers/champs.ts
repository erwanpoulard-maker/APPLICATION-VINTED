/** Les aplats de « Le revers » : un fond, et le texte lisible dessus. Jamais derrière une photo. */
export const CHAMPS = {
  klein: { fond: "#1D33F0", texte: "#FFFFFF" },
  jaune: { fond: "#FFD91A", texte: "#0A0A14" },
  rose: { fond: "#FFB0D0", texte: "#0A0A14" },
  rouge: { fond: "#FF4B1F", texte: "#0A0A14" },
  lilas: { fond: "#C7B5FF", texte: "#0A0A14" },
  ciel: { fond: "#B9D3FF", texte: "#0A0A14" },
} as const;
export type Champ = keyof typeof CHAMPS;

const ORDRE: Champ[] = ["klein", "jaune", "rose", "rouge", "lilas", "ciel"];

/** Variables CSS lues par revers.css. */
export function teinte(champ: Champ): React.CSSProperties {
  const c = CHAMPS[champ];
  return { "--c": c.fond, "--ct": c.texte } as React.CSSProperties;
}

/** Les aplats dans l'ordre, pour des rubriques qui se suivent. */
export const couleurs = (rang: number) => teinte(ORDRE[rang % ORDRE.length]);
