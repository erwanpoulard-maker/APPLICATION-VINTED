/**
 * Photos à compléter : repère un article dont il manque une vue qui compte
 * vraiment avant de le publier : le vêtement EN ENTIER (un jean en longueur,
 * un pull vu en entier), et le gros plan d'un défaut noté.
 * Le nombre de photos ne compte plus : 3 photos suffisent souvent (son choix,
 * 2026-12-16), et le dos ou les étiquettes ne bloquent rien.
 *
 * Ce n'est qu'un signalement : rien n'est bloqué ni modifié tout seul, et la
 * personne peut marquer l'article « complet malgré tout ».
 * Les vues viennent de ce que l'IA a vu sur chaque photo à l'import.
 */


export interface PhotoCheckInput {
  /** Vue de chaque photo de l'article (null = pas analysée). */
  views: (string | null)[];
  /** Nombre de défauts notés sur l'article. */
  defects: number;
  /** Taille déjà connue (lue sur l'étiquette ou saisie). */
  sizeLabel: string | null;
  categoryKey: string | null;
  /** Marqué « complet malgré tout » par la personne. */
  complete: boolean;
}

export interface PhotoCheck {
  /** Vrai s'il faut reprendre des photos (et que ce n'est pas marqué complet). */
  needsWork: boolean;
  /** Vues manquantes, en mots simples (« le dos », « l'étiquette de taille »). */
  missing: string[];
  /** Gardé pour l'affichage existant : toujours faux, le nombre de photos ne compte plus. */
  few: boolean;
  count: number;
  /** Au moins une photo a une vue connue : sinon on ne juge que le nombre. */
  analysed: boolean;
  /** Marqué complet par la personne. */
  forced: boolean;
}

const ENSEMBLE = new Set(["ensemble", "porte"]);

/** Vêtement (et pas chaussures, sac, accessoire) : dos et étiquettes attendus. */
export function isGarmentCategory(key: string | null): boolean {
  return !key || /^[a-z]+\.vet(\.|$)/.test(key);
}

export function checkPhotos(input: PhotoCheckInput): PhotoCheck {
  const count = input.views.length;
  const known = input.views.filter((v): v is string => !!v);
  const has = (v: string) => known.includes(v);
  const analysed = known.length > 0;
  const missing: string[] = [];

  if (count > 0 && analysed) {
    if (!known.some((v) => ENSEMBLE.has(v))) missing.push(wholeView(input.categoryKey));
    if (input.defects > 0 && !has("defaut")) missing.push("un gros plan du défaut");
  }

  return {
    needsWork: !input.complete && count > 0 && missing.length > 0,
    missing,
    few: false,
    count,
    analysed,
    forced: input.complete,
  };
}

/** « le jean en entier (photo en longueur) », « le pull en entier »… selon la catégorie. */
function wholeView(key: string | null): string {
  if (key && /\.(jeans|pantalons)(\.|$)/.test(key)) return "une photo du pantalon en entier, en longueur";
  if (key && !isGarmentCategory(key)) return "une vue d’ensemble de l’article";
  return "une photo du vêtement en entier";
}

/** Une ligne courte : « Il manque le dos et l’étiquette de taille ». */
export function photoCheckSentence(check: PhotoCheck): string {
  const parts: string[] = [];
  if (check.missing.length) parts.push(`il manque ${joinFr(check.missing)}`);
  const text = parts.join(", ");
  return text ? text[0].toUpperCase() + text.slice(1) : "";
}

function joinFr(list: string[]): string {
  if (list.length <= 1) return list.join("");
  return `${list.slice(0, -1).join(", ")} et ${list[list.length - 1]}`;
}
