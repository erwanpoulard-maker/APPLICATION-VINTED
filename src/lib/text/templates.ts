/**
 * Titres et descriptions générés par règles, sans IA.
 *
 * Syntaxe des modèles :
 *   {champ}           → la valeur du champ (vide si inconnue)
 *   {champ?texte}     → « texte » seulement si le champ a une valeur
 *                       (pratique pour « Défauts : » ou une virgule)
 * Les espaces en trop et la ponctuation orpheline sont nettoyés.
 */

export type TemplateValues = Record<string, string | number | null | undefined>;

const TOKEN = /\{([a-z_]+)(\?([^}]*))?\}/g;

export function renderTemplate(template: string, values: TemplateValues): string {
  const has = (k: string) => {
    const v = values[k];
    return v != null && String(v).trim() !== "";
  };
  const out = template.replace(TOKEN, (_m, key: string, cond: string | undefined, text: string | undefined) => {
    if (cond !== undefined) return has(key) ? (text ?? "") : "";
    return has(key) ? String(values[key]).trim() : "";
  });
  return out
    .split("\n")
    .map((line) =>
      line
        .replace(/[ \t]{2,}/g, " ")
        .replace(/\s+([,.;:!?])/g, (_m, p: string) => (p === ":" || p === "!" || p === "?" ? ` ${p}` : p))
        .replace(/^[\s,.;]+/, "")
        .replace(/([,;])(?=[.,;]|$)/g, "")
        .replace(/\.{2,}/g, ".")
        .trim(),
    )
    .filter((line, i, all) => line !== "" || (i > 0 && all[i - 1] !== ""))
    .join("\n")
    .trim();
}

/** Valeurs disponibles pour les modèles, à partir d'un article. */
export interface ItemForText {
  type?: string | null;
  brand?: string | null;
  color?: string | null;
  size?: string | null;
  material?: string | null;
  conditionLabel?: string | null;
  defects?: string[];
  measures?: { label: string; valueCm: number }[];
}

export function itemTemplateValues(item: ItemForText): TemplateValues {
  const fmt = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 });
  return {
    type: item.type,
    marque: item.brand,
    couleur: item.color?.toLowerCase(),
    taille: item.size,
    matiere: item.material,
    etat: item.conditionLabel ? `${item.conditionLabel}.` : null,
    defauts: item.defects?.length ? item.defects.join(", ") : null,
    mesures: item.measures?.length
      ? item.measures.map((m) => `${m.label.toLowerCase()} ${fmt.format(m.valueCm)} cm`).join(", ") + "."
      : null,
  };
}
