/**
 * Import Excel « intelligent » : les noms et l'ordre des colonnes varient.
 *
 * 1. Les en-têtes sont normalisés (minuscules, sans accents ni ponctuation).
 * 2. Chaque en-tête est comparé à un dictionnaire de synonymes pour proposer
 *    un champ de l'application, avec un niveau de confiance.
 * 3. L'utilisateur confirme ou corrige ; la correspondance est mémorisée
 *    (table excel_column_mappings) sous une « signature » des en-têtes, pour
 *    être réappliquée automatiquement au prochain fichier du même format.
 *
 * Ce module est pur (aucune dépendance au navigateur ni à la base).
 */

import { parseEurosToCents } from "../money";

export type ItemField =
  | "code"
  | "title"
  | "description"
  | "brand"
  | "category"
  | "size_label"
  | "color"
  | "material"
  | "condition"
  | "storage_location"
  | "purchase_price_cents"
  | "purchase_date"
  | "purchase_source"
  | "current_price_cents"
  | "status"
  | "notes"
  | `measure:${string}`;

export type Transform = "text" | "euros_to_cents" | "date" | "measure_cm";

export interface ColumnMapping {
  field: ItemField | null; // null = colonne ignorée
  transform: Transform;
}

export interface MappingSuggestion extends ColumnMapping {
  header: string;
  confidence: number; // 0 à 1
}

export function normalizeHeader(header: string): string {
  return header
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Signature stable d'un format de fichier : en-têtes normalisés, triés. */
export function headerSignature(headers: string[]): string {
  return headers
    .map(normalizeHeader)
    .filter(Boolean)
    .sort()
    .join("|");
}

const SYNONYMS: { field: ItemField; transform: Transform; words: string[] }[] = [
  { field: "code", transform: "text", words: ["code", "numero", "n", "no", "num", "ref", "reference", "id article", "numero article", "n article", "sku"] },
  { field: "title", transform: "text", words: ["titre", "title", "nom", "intitule", "article", "designation", "libelle"] },
  { field: "description", transform: "text", words: ["description", "desc", "texte", "annonce"] },
  { field: "brand", transform: "text", words: ["marque", "brand", "fabricant", "griffe"] },
  { field: "category", transform: "text", words: ["categorie", "category", "type", "type de vetement", "famille", "rayon"] },
  { field: "size_label", transform: "text", words: ["taille", "size", "t", "pointure"] },
  { field: "color", transform: "text", words: ["couleur", "couleurs", "color", "colour", "coloris"] },
  { field: "material", transform: "text", words: ["matiere", "matieres", "composition", "tissu", "material"] },
  { field: "condition", transform: "text", words: ["etat", "condition", "etat article", "usure"] },
  { field: "storage_location", transform: "text", words: ["emplacement", "rangement", "bac", "stockage", "localisation", "etagere", "carton"] },
  { field: "purchase_price_cents", transform: "euros_to_cents", words: ["prix achat", "prix d achat", "achat", "cout", "cout achat", "pa", "prix de revient"] },
  { field: "purchase_date", transform: "date", words: ["date achat", "date d achat", "achete le", "date"] },
  { field: "purchase_source", transform: "text", words: ["source", "provenance", "fournisseur", "lieu achat", "origine"] },
  { field: "current_price_cents", transform: "euros_to_cents", words: ["prix", "prix vente", "prix de vente", "pv", "price", "prix vinted", "tarif"] },
  { field: "status", transform: "text", words: ["statut", "status", "etat vente", "en vente"] },
  { field: "notes", transform: "text", words: ["notes", "note", "remarque", "remarques", "commentaire", "commentaires", "defauts", "defaut"] },
  { field: "measure:aisselle_aisselle", transform: "measure_cm", words: ["aisselle aisselle", "aisselle a aisselle", "largeur", "poitrine", "tour de poitrine", "a a"] },
  { field: "measure:longueur", transform: "measure_cm", words: ["longueur", "long", "longueur totale", "hauteur"] },
  { field: "measure:manche", transform: "measure_cm", words: ["manche", "manches", "longueur manche"] },
  { field: "measure:epaules", transform: "measure_cm", words: ["epaules", "epaule", "largeur epaules"] },
  { field: "measure:tour_taille", transform: "measure_cm", words: ["tour de taille", "taille cm", "ceinture", "tour taille"] },
  { field: "measure:entrejambe", transform: "measure_cm", words: ["entrejambe", "entre jambe", "inseam"] },
];

/** Propose un champ pour chaque colonne. Un champ n'est proposé qu'une fois. */
export function suggestMapping(headers: string[]): MappingSuggestion[] {
  const scored = headers.map((header) => {
    const norm = normalizeHeader(header);
    const candidates = SYNONYMS.map((s) => {
      let best = 0;
      for (const w of s.words) {
        if (norm === w) best = Math.max(best, 1);
        else if (w.length >= 4 && (norm.startsWith(w + " ") || norm.endsWith(" " + w))) best = Math.max(best, 0.75);
        else if (w.length >= 5 && norm.includes(w)) best = Math.max(best, 0.6);
      }
      return { s, score: best };
    })
      .filter((c) => c.score > 0)
      .sort((a, b) => b.score - a.score);
    return { header, candidates };
  });

  // Attribution gloutonne : les meilleures correspondances d'abord, un champ par colonne.
  const taken = new Set<string>();
  const result = new Map<string, MappingSuggestion>();
  const all = scored
    .flatMap(({ header, candidates }, col) => candidates.map((c) => ({ header, col, ...c })))
    .sort((a, b) => b.score - a.score || a.col - b.col);
  const doneCols = new Set<number>();
  for (const c of all) {
    if (doneCols.has(c.col) || taken.has(c.s.field)) continue;
    doneCols.add(c.col);
    taken.add(c.s.field);
    result.set(`${c.col}`, { header: c.header, field: c.s.field, transform: c.s.transform, confidence: c.score });
  }
  return headers.map(
    (header, col) => result.get(`${col}`) ?? { header, field: null, transform: "text", confidence: 0 },
  );
}

export type CellValue = string | number | boolean | Date | null | undefined;

export type TransformResult = { ok: true; value: string | number | null } | { ok: false; error: string };

/** Convertit une cellule selon la transformation choisie. */
export function applyTransform(value: CellValue, transform: Transform): TransformResult {
  if (value == null || (typeof value === "string" && value.trim() === "")) return { ok: true, value: null };
  switch (transform) {
    case "text":
      return { ok: true, value: value instanceof Date ? value.toISOString().slice(0, 10) : String(value).trim() };
    case "euros_to_cents": {
      const cents = parseEurosToCentsLoose(value);
      return cents == null ? { ok: false, error: `Montant illisible : « ${String(value)} »` } : { ok: true, value: cents };
    }
    case "measure_cm": {
      const n = typeof value === "number" ? value : Number(String(value).replace(/cm/i, "").replace(",", ".").trim());
      return Number.isFinite(n) && n > 0 && n < 400
        ? { ok: true, value: Math.round(n * 10) / 10 }
        : { ok: false, error: `Mesure illisible : « ${String(value)} »` };
    }
    case "date": {
      const iso = parseDateCell(value);
      return iso ? { ok: true, value: iso } : { ok: false, error: `Date illisible : « ${String(value)} »` };
    }
  }
}

function parseEurosToCentsLoose(value: CellValue): number | null {
  if (typeof value === "number") return parseEurosToCents(value);
  return parseEurosToCents(String(value));
}

/** Date Excel (numéro de série), JJ/MM/AAAA, AAAA-MM-JJ ou objet Date → AAAA-MM-JJ. */
export function parseDateCell(value: CellValue): string | null {
  const pad = (n: number) => String(n).padStart(2, "0");
  const valid = (y: number, m: number, d: number) => {
    const dt = new Date(Date.UTC(y, m - 1, d));
    return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
  };
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value.toISOString().slice(0, 10);
  if (typeof value === "number") {
    // Numéro de série Excel (base 1899-12-30).
    if (value < 20000 || value > 80000) return null;
    const dt = new Date(Date.UTC(1899, 11, 30) + Math.round(value) * 86400000);
    return dt.toISOString().slice(0, 10);
  }
  const s = String(value).trim();
  let m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/.exec(s);
  if (m) {
    const d = Number(m[1]);
    const mo = Number(m[2]);
    let y = Number(m[3]);
    if (y < 100) y += 2000;
    return valid(y, mo, d) ? `${y}-${pad(mo)}-${pad(d)}` : null;
  }
  m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (m) {
    const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
    return valid(y, mo, d) ? `${y}-${pad(mo)}-${pad(d)}` : null;
  }
  return null;
}
