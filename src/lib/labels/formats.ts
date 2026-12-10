/**
 * Planches d'étiquettes A4 courantes (dimensions en mm, d'après les gabarits
 * des fabricants). L'ordre de remplissage suit la lecture : ligne par ligne.
 */
export interface LabelFormat {
  id: string;
  name: string;
  hint: string;
  cols: number;
  rows: number;
  width: number;
  height: number;
  /** Marges de la planche et pas entre deux étiquettes. */
  left: number;
  top: number;
  pitchX: number;
  pitchY: number;
}

export const A4 = { width: 210, height: 297 };

export const LABEL_FORMATS: LabelFormat[] = [
  {
    id: "24",
    name: "24 étiquettes · 70 × 37 mm",
    hint: "Apli, Agipa, Avery 3474 : la planche la plus vendue en France",
    cols: 3,
    rows: 8,
    width: 70,
    height: 37,
    left: 0,
    top: 0.5,
    pitchX: 70,
    pitchY: 37,
  },
  {
    id: "21",
    name: "21 étiquettes · 63,5 × 38,1 mm",
    hint: "Avery L7160 et équivalents",
    cols: 3,
    rows: 7,
    width: 63.5,
    height: 38.1,
    left: 7.2,
    top: 15.15,
    pitchX: 66,
    pitchY: 38.1,
  },
  {
    id: "14",
    name: "14 étiquettes · 99,1 × 38,1 mm",
    hint: "Avery L7163 : plus grandes, plus lisibles",
    cols: 2,
    rows: 7,
    width: 99.1,
    height: 38.1,
    left: 4.65,
    top: 15.15,
    pitchX: 101.6,
    pitchY: 38.1,
  },
];

export function getLabelFormat(id: string | null | undefined): LabelFormat {
  return LABEL_FORMATS.find((f) => f.id === id) ?? LABEL_FORMATS[0];
}

export const perSheet = (f: LabelFormat) => f.cols * f.rows;

/** Position (mm) de la case n° index (0 = en haut à gauche) sur la planche. */
export function labelBox(f: LabelFormat, index: number) {
  const col = index % f.cols;
  const row = Math.floor(index / f.cols) % f.rows;
  return { x: f.left + col * f.pitchX, y: f.top + row * f.pitchY, w: f.width, h: f.height };
}

/**
 * Répartit les étiquettes sur des planches. `skip` = cases déjà utilisées sur la
 * première planche (on reprend une planche entamée). Retourne, par planche, la
 * liste des cases occupées.
 */
export function layoutSheets<T>(f: LabelFormat, labels: T[], skip = 0): { index: number; label: T }[][] {
  const n = perSheet(f);
  const start = Math.max(0, Math.min(n - 1, Math.floor(skip)));
  const sheets: { index: number; label: T }[][] = [];
  labels.forEach((label, i) => {
    const slot = start + i;
    const sheet = Math.floor(slot / n);
    (sheets[sheet] ??= []).push({ index: slot % n, label });
  });
  return sheets;
}
