/**
 * Photos à compléter : repère un article dont il manque des vues avant de le
 * publier (vue d'ensemble, dos, étiquettes, gros plan du défaut).
 *
 * Ce n'est qu'un signalement : rien n'est bloqué ni modifié tout seul, et la
 * personne peut marquer l'article « complet malgré tout ».
 * Les vues viennent de ce que l'IA a vu sur chaque photo à l'import.
 */

/** En dessous, une annonce paraît pauvre, même si toutes les vues sont là. */
export const MIN_PHOTOS = 4;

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
  /** Moins de MIN_PHOTOS photos. */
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
    if (!known.some((v) => ENSEMBLE.has(v))) missing.push("la vue d’ensemble");
    if (isGarmentCategory(input.categoryKey)) {
      if (!has("dos")) missing.push("le dos");
      if (!has("etiquette_marque")) missing.push("l’étiquette de marque");
      // Sur un jean, l'étiquette cuir porte souvent la marque ET la taille.
      const sizeSeen = has("etiquette_taille") || (has("etiquette_marque") && !!input.sizeLabel?.trim());
      if (!sizeSeen) missing.push("l’étiquette de taille");
    }
    if (input.defects > 0 && !has("defaut")) missing.push("un gros plan du défaut");
  }

  const few = count > 0 && count < MIN_PHOTOS;
  return {
    needsWork: !input.complete && count > 0 && (few || missing.length > 0),
    missing,
    few,
    count,
    analysed,
    forced: input.complete,
  };
}

/** Une ligne courte : « Il manque le dos et l’étiquette de taille ». */
export function photoCheckSentence(check: PhotoCheck): string {
  const parts: string[] = [];
  if (check.missing.length) parts.push(`il manque ${joinFr(check.missing)}`);
  if (check.few) parts.push(`seulement ${check.count} photo${check.count > 1 ? "s" : ""}`);
  const text = parts.join(", ");
  return text ? text[0].toUpperCase() + text.slice(1) : "";
}

function joinFr(list: string[]): string {
  if (list.length <= 1) return list.join("");
  return `${list.slice(0, -1).join(", ")} et ${list[list.length - 1]}`;
}
