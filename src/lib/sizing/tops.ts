/**
 * Hauts (t-shirts, pulls, sweats, chemises, vestes) : une taille en lettres
 * d'après la largeur aisselle à aisselle, mesurée à plat sur le vêtement.
 *
 * Repère moyen (vêtement coupe normale, aisance comprise), PAS un barème de
 * marque : une coupe slim ou oversize peut décaler d'une taille. L'étiquette
 * fait toujours foi ; ce repère ne sert que quand elle manque ou est coupée.
 */

export interface TopRow {
  size: string;
  /** Largeur aisselle à aisselle à plat, en cm (bornes incluses). */
  min: number;
  max: number;
}

export const TOP_CHART: Record<"homme" | "femme", TopRow[]> = {
  homme: [
    { size: "XS", min: 44, max: 48.9 },
    { size: "S", min: 49, max: 51.9 },
    { size: "M", min: 52, max: 54.9 },
    { size: "L", min: 55, max: 57.9 },
    { size: "XL", min: 58, max: 61.9 },
    { size: "XXL", min: 62, max: 65.9 },
    { size: "XXXL", min: 66, max: 70 },
  ],
  femme: [
    { size: "XS", min: 40, max: 44.9 },
    { size: "S", min: 45, max: 47.9 },
    { size: "M", min: 48, max: 50.9 },
    { size: "L", min: 51, max: 53.9 },
    { size: "XL", min: 54, max: 57.9 },
    { size: "XXL", min: 58, max: 62 },
  ],
};

/** Repères moyens pour recouper la largeur : épaules à plat, et longueur (homme seulement, les coupes femme varient trop). Même ordre que TOP_CHART. */
const CROSS: Record<"homme" | "femme", { epaules: [number, number][]; longueur?: [number, number][] }> = {
  homme: {
    epaules: [[39, 42.9], [43, 44.9], [45, 46.9], [47, 48.9], [49, 50.9], [51, 52.9], [53, 56]],
    longueur: [[62, 67.9], [68, 69.9], [70, 71.9], [72, 73.9], [74, 75.9], [76, 77.9], [78, 82]],
  },
  femme: { epaules: [[33, 36.9], [37, 38.4], [38.5, 39.9], [40, 41.4], [41.5, 42.9], [43, 46]] },
};

/** Taille (rang dans TOP_CHART) qu'indique une mesure de recoupement, ou null hors repère. */
export function topIndex(audience: "homme" | "femme", key: "epaules" | "longueur", cm: number): number | null {
  const rows = CROSS[audience][key];
  if (!rows) return null;
  const i = rows.findIndex(([min, max]) => cm >= min && cm < max + 0.1);
  return i < 0 ? null : i;
}

export interface TopSize {
  /** « M », ou « S/M » quand la mesure tombe à la limite. */
  label: string;
  /** Taille retenue pour la fiche (la plus proche). */
  size: string;
  notes: string[];
}

export function estimateTopSize(audience: "homme" | "femme", chestFlatCm: number | null | undefined): TopSize | null {
  if (!chestFlatCm || chestFlatCm <= 0) return null;
  const notes: string[] = [];
  // Au-delà de 80 cm, c'est un tour complet (poitrine) : on le ramène à plat.
  const flat = chestFlatCm > 80 ? chestFlatCm / 2 : chestFlatCm;
  if (chestFlatCm > 80) notes.push(`Mesure lue comme un tour complet (${fmt(chestFlatCm)} cm), soit ${fmt(flat)} cm à plat.`);
  const chart = TOP_CHART[audience];
  const i = chart.findIndex((r) => flat >= r.min && flat < r.max + 0.1);
  if (i < 0) {
    notes.push("Largeur hors du repère : pas de taille proposée.");
    return { label: "", size: "", notes };
  }
  const row = chart[i];
  // À moins d'un demi-centimètre d'une limite : on annonce les deux tailles.
  const low = i > 0 && flat - row.min < 0.5 ? chart[i - 1] : null;
  const high = i < chart.length - 1 && row.max + 0.1 - flat <= 0.5 ? chart[i + 1] : null;
  const other = low ?? high;
  const label = other ? (low ? `${low.size}/${row.size}` : `${row.size}/${high!.size}`) : row.size;
  if (other) notes.push(`À la limite entre ${label.replace("/", " et ")} : regardez la coupe (ajustée ou ample).`);
  return { label, size: row.size, notes };
}

function fmt(n: number) {
  return new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 }).format(n);
}
