import type { MeasureKey } from "@/lib/catalog/vinted";
import { cleNumero, normaliserNumero } from "@/lib/domain/numero";

/**
 * Lecture d'un tableau de mesures (Excel) : une ligne par article, une colonne
 * « Article » (le numéro écrit sur le vêtement) puis une colonne par mesure, en cm.
 * Les intitulés sont reconnus avec souplesse (« Largeur aisselles »,
 * « Longueur totale », « Largeur cheville »…).
 */

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\(.*?\)|cm\b/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/** Du plus précis au plus général : « longueur manche » avant « longueur ». */
const RULES: [RegExp, "article" | MeasureKey][] = [
  [/^(n|no|num|numero|article|code|ref|reference|id)( (d )?article)?$|^(n|no|numero) /, "article"],
  [/aisselle|poitrine|largeur buste|tour de poitrine/, "aisselle_aisselle"],
  [/manche/, "manche"],
  [/epaule/, "epaules"],
  [/entre ?jambe/, "entrejambe"],
  [/cuisse/, "cuisse"],
  [/cheville|bas (de )?jambe|ourlet|largeur bas/, "bas_jambe"],
  [/hanche|bassin/, "hanches"],
  [/tour de taille|largeur (a la )?taille|ceinture|taille a plat/, "tour_taille"],
  [/semelle|longueur interieure|pied/, "longueur_semelle"],
  [/longueur|hauteur totale/, "longueur"],
  [/profondeur/, "profondeur"],
  [/hauteur/, "hauteur"],
  [/largeur/, "largeur"],
];

export function matchHeader(text: string): "article" | MeasureKey | null {
  const t = norm(text);
  if (!t) return null;
  for (const [re, key] of RULES) if (re.test(t)) return key;
  return null;
}

/**
 * Retrouve l'article d'une ligne : par son numéro (« 1.10 »), sinon par la référence des
 * anciens fichiers (« A-0012 »). Excel réduit le nombre 1,10 à 1,1 : si les deux numéros
 * existent, on ne devine pas.
 */
export function trouverArticle<T extends { code: string; numero: string | null }>(brut: string | number, articles: readonly T[]): { article: T } | { erreur: string } {
  const cle = cleNumero(normaliserNumero(String(brut)) ?? "");
  const par = (n: string) => articles.filter((a) => a.numero && cleNumero(a.numero) === n);
  const trouves = par(cle);
  const proche = typeof brut === "number" && cle.includes(".") ? par(`${cle}0`) : [];
  if (trouves.length && proche.length) return { erreur: `${cle} ou ${cle}0 ? Mettez la colonne « Article » au format Texte` };
  const tous = [...trouves, ...proche];
  if (tous.length > 1) return { erreur: `deux articles portent le numéro ${cle}` };
  const article = tous[0] ?? articles.find((a) => cleNumero(a.code) === cle);
  return article ? { article } : { erreur: "article introuvable" };
}

/** « 52 », « 52,5 », « 52.5 cm » → 52,5 ; vide → null ; illisible → NaN. */
export function parseCm(value: unknown): number | null {
  if (value == null || value === "") return null;
  if (typeof value === "number") return value > 0 && value < 500 ? Math.round(value * 10) / 10 : Number.NaN;
  const t = String(value).trim().toLowerCase().replace(/\s*cm$/, "").replace(",", ".");
  if (!t || /^[-–—]+$/.test(t)) return null;
  const n = Number(t);
  return Number.isFinite(n) && n > 0 && n < 500 ? Math.round(n * 10) / 10 : Number.NaN;
}

export interface SheetEntry {
  /** Numéro de ligne dans le fichier (1 = première ligne). */
  row: number;
  /** La case « Article » telle qu'elle est écrite. */
  article: string | number;
  values: Partial<Record<MeasureKey, number>>;
  /** Cellules illisibles, à corriger dans le fichier. */
  problems: string[];
}

export interface ParsedSheet {
  columns: { index: number; header: string; key: MeasureKey }[];
  ignoredHeaders: string[];
  entries: SheetEntry[];
  error?: string;
}

export function parseMeasureSheet(rows: unknown[][]): ParsedSheet {
  // L'en-tête est la première ligne (parmi les 10 premières) qui a une colonne Article et au moins une mesure.
  let headerRow = -1;
  let articleCol = -1;
  let columns: ParsedSheet["columns"] = [];
  let ignored: string[] = [];
  for (let r = 0; r < Math.min(rows.length, 10) && headerRow < 0; r++) {
    const cells = rows[r].map((c) => (c == null ? "" : String(c)));
    const keys = cells.map(matchHeader);
    const a = keys.indexOf("article");
    const measureCols = keys.flatMap((k, i) => (k && k !== "article" ? [{ index: i, header: cells[i].trim(), key: k }] : []));
    if (a >= 0 && measureCols.length > 0) {
      headerRow = r;
      articleCol = a;
      columns = measureCols;
      ignored = cells.filter((c, i) => c.trim() && keys[i] == null).map((c) => c.trim());
    }
  }
  if (headerRow < 0) {
    return {
      columns: [],
      ignoredHeaders: [],
      entries: [],
      error: "Je ne trouve pas la ligne de titres : il faut une colonne « Article » et au moins une colonne de mesure (ex. « Longueur »).",
    };
  }

  const entries: SheetEntry[] = [];
  for (let r = headerRow + 1; r < rows.length; r++) {
    const row = rows[r];
    const raw = row[articleCol];
    if (raw == null || String(raw).trim() === "") continue;
    const problems: string[] = [];
    const values: SheetEntry["values"] = {};
    for (const c of columns) {
      const v = parseCm(row[c.index]);
      if (v == null) continue;
      if (Number.isNaN(v)) problems.push(`${c.header} : « ${String(row[c.index])} » illisible`);
      else values[c.key] = v;
    }
    entries.push({ row: r + 1, article: typeof raw === "number" ? raw : String(raw).trim(), values, problems });
  }
  return { columns, ignoredHeaders: ignored, entries };
}
