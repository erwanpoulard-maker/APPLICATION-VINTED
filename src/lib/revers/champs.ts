import { splitColors } from "@/lib/catalog/attributes";

/** Les aplats de « Le revers » : fond, texte lisible dessus, et couleur du revers du tissu. */
export const CHAMPS = {
  klein: { fond: "#1D33F0", texte: "#FFFFFF", verso: "#B9D3FF" },
  jaune: { fond: "#FFD91A", texte: "#0A0A14", verso: "#1D33F0" },
  rose: { fond: "#FFB0D0", texte: "#0A0A14", verso: "#1D33F0" },
  rouge: { fond: "#FF4B1F", texte: "#0A0A14", verso: "#1D33F0" },
  lilas: { fond: "#C7B5FF", texte: "#0A0A14", verso: "#1D33F0" },
  ciel: { fond: "#B9D3FF", texte: "#0A0A14", verso: "#1D33F0" },
} as const;
export type Champ = keyof typeof CHAMPS;

const ORDRE: Champ[] = ["klein", "jaune", "rose", "rouge", "lilas", "ciel"];

/** Un vêtement ne va jamais sur un aplat de sa propre couleur : on ne le verrait plus. */
const EVITER: [RegExp, Champ[]][] = [
  [/rouge|corail|orange|bordeaux/i, ["rouge"]],
  [/rose|fuchsia/i, ["rose"]],
  [/jaune|moutarde|doré/i, ["jaune"]],
  [/lila|violet|mauve/i, ["lilas"]],
  [/bleu clair|turquoise|menthe/i, ["ciel"]],
  [/^bleu$|marine/i, ["klein"]],
];

/** Couleur de fond d'un article : toujours la même pour un même numéro, et différente de ses voisins. */
export function champDe(numero: number, couleur?: string | null): Champ {
  const evites = new Set(splitColors(couleur).slice(0, 1).flatMap((c) => EVITER.filter(([r]) => r.test(c)).flatMap(([, k]) => k)));
  const base = ((numero % ORDRE.length) + ORDRE.length) % ORDRE.length;
  for (const pas of [0, 3, 2, 4, 1, 5]) {
    const k = ORDRE[(base + pas) % ORDRE.length];
    if (!evites.has(k)) return k;
  }
  return ORDRE[base];
}

/** Variables CSS lues par revers.css. */
export function teinte(champ: Champ): React.CSSProperties {
  const c = CHAMPS[champ];
  return { "--c": c.fond, "--ct": c.texte, "--rv": c.verso } as React.CSSProperties;
}

/** Les aplats dans l'ordre, pour des rubriques qui se suivent. */
export const couleurs = (rang: number) => teinte(ORDRE[rang % ORDRE.length]);

/** Couleur au format attendu par WebGL (0 à 1). */
export const rgb = (hex: string): [number, number, number] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number];
