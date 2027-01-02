/**
 * Taille d'un jean d'après les mesures saisies par le vendeur.
 *
 * Méthode de son « Guide des tailles et mesures des jeans Levi's » :
 * - W : ceinture à plat × 2 ÷ 2,54 (W × 1,27 = ceinture à plat nominale).
 *   Entre deux W, on annonce les deux (« W31/W32 »), sans trancher.
 * - L : uniquement depuis l'ENTREJAMBE. La longueur totale ne donne pas le L.
 * - FR : indicatif, tel que rangé dans le barème (jamais inventé s'il manque).
 * - Modèle : simple piste d'après l'ouverture du bas, à confirmer sur
 *   l'étiquette, jamais une certitude.
 * Le barème vient de la base (table size_guides), pas du code.
 */

export interface SizeGuideData {
  waist: { w: number; flat_cm: number; fr: string | null }[];
  inseam: { l: number; cm: number }[];
  fits?: { model: string; fit: string; leg_opening_flat_cm: number }[];
  /** Taille de référence des repères de coupe (W32 chez Levi's). */
  fits_ref_w?: number;
  fr_note?: string;
}

export interface SizeGuide {
  brand: string;
  garment: string;
  audience: string;
  data: SizeGuideData;
}

export interface JeanMeasures {
  /** « Tour de taille » saisi : à plat (< 60 cm) ou tour complet (≥ 60 cm). */
  waistCm?: number | null;
  /** Entrejambe, pour le L. */
  inseamCm?: number | null;
  /** Bas de jambe, à plat (ou pourtour si > 30 cm). */
  legOpeningCm?: number | null;
}

export interface ModelHint {
  model: string;
  fit: string;
  /** Phrase prête à afficher, toujours au conditionnel. */
  text: string;
}

export interface JeanSize {
  /** Un W, ou deux quand la ceinture tombe entre deux tailles. */
  w: number[];
  /** Le W le plus proche de la ceinture mesurée, même entre deux tailles. */
  proche: { w: number; fr: string | null } | null;
  l: number | null;
  fr: string | null;
  /** « W33/L34 - 42FR », « W31/W32 - 40/42FR », « W33 - 42FR ». */
  label: string;
  notes: string[];
  model: ModelHint | null;
}

const FLAT_OR_FULL_LIMIT = 60;

/** Choisit le barème : celui de la marque, sinon celui de repli (« * »), sinon le premier jean du bon rayon. */
export function pickGuide(guides: SizeGuide[], brand: string | null | undefined, audience: "homme" | "femme"): { guide: SizeGuide; sameBrand: boolean } | null {
  const forAudience = guides.filter((g) => g.garment === "jean" && g.audience === audience);
  const b = normalizeBrand(brand);
  const exact = b ? forAudience.find((g) => normalizeBrand(g.brand) === b) : undefined;
  if (exact) return { guide: exact, sameBrand: true };
  const fallback = forAudience.find((g) => g.brand === "*") ?? forAudience[0];
  return fallback ? { guide: fallback, sameBrand: false } : null;
}

export function normalizeBrand(brand: string | null | undefined): string {
  return (brand ?? "").toLowerCase().replace(/[’`]/g, "'").replace(/[^a-z0-9']/g, "");
}

/** Lit un W déjà connu (étiquette) : « W32 », « W32/L34 », « W32 L34 », « 32/34 ». */
export function parseWrittenJeanSize(written: string | null | undefined): { w: number; l: number | null } | null {
  if (!written) return null;
  const m = /^\s*W?\s*(\d{2})\s*(?:[/ ]\s*L?\s*(\d{2}))?\s*(?:-.*)?$/i.exec(written.replace(/\bL(?=\d)/i, " L"));
  if (!m) return null;
  return { w: Number(m[1]), l: m[2] ? Number(m[2]) : null };
}

export function estimateJeanSize(guide: SizeGuideData, m: JeanMeasures, opts: { suggestModel?: boolean } = {}): JeanSize | null {
  const notes: string[] = [];
  let w: number[] = [];
  let proche: JeanSize["proche"] = null;

  if (m.waistCm && m.waistCm > 0) {
    const flat = m.waistCm >= FLAT_OR_FULL_LIMIT ? m.waistCm / 2 : m.waistCm;
    if (m.waistCm >= FLAT_OR_FULL_LIMIT) notes.push(`Tour de taille lu comme un tour complet (${fmt(m.waistCm)} cm), soit ${fmt(flat)} cm à plat.`);
    const rows = [...guide.waist].sort((a, b) => Math.abs(a.flat_cm - flat) - Math.abs(b.flat_cm - flat));
    const [first, second] = rows;
    if (first && Math.abs(first.flat_cm - flat) <= 2) {
      proche = { w: first.w, fr: first.fr };
      // Plus de 0,4 cm d'écart (≈ un tiers de pouce) : on est entre deux tailles.
      if (Math.abs(first.flat_cm - flat) > 0.4 && second && Math.abs(second.flat_cm - flat) <= 1.3) {
        w = [first.w, second.w].sort((a, b) => a - b);
        notes.push(`Ceinture entre deux tailles : W${w[0]} ou W${w[1]} (l’étiquette tranche).`);
      } else {
        w = [first.w];
      }
    } else {
      notes.push("Ceinture hors du barème : pas de taille W proposée.");
    }
  }

  let l: number | null = null;
  if (m.inseamCm && m.inseamCm > 0) {
    const near = [...guide.inseam].sort((a, b) => Math.abs(a.cm - m.inseamCm!) - Math.abs(b.cm - m.inseamCm!))[0];
    if (near && Math.abs(near.cm - m.inseamCm) <= 2.5) l = near.l;
    else notes.push("Entrejambe hors du barème : pas de L proposé.");
  } else if (w.length) {
    notes.push("Pas d’entrejambe saisi : le L ne se déduit pas de la longueur totale.");
  }

  if (!w.length && l == null) return null;

  // FR seulement si le barème le donne pour chaque W proposé (W30/W31 → « 40 », W31/W32 → « 40/42 »).
  const frList = w.map((x) => guide.waist.find((r) => r.w === x)?.fr ?? null);
  const fr = w.length && frList.every(Boolean) ? [...new Set(frList)].join("/") : null;

  const model = opts.suggestModel ? modelHint(guide, m.legOpeningCm, w) : null;
  return { w, proche, l, fr, label: formatJeanSize(w, l, fr), notes, model };
}

export function formatJeanSize(w: number[], l: number | null, fr: string | null): string {
  const parts = [w.map((x) => `W${x}`).join("/"), l != null ? `L${l}` : ""].filter(Boolean).join("/");
  return fr ? `${parts} - ${fr}FR` : parts;
}

function modelHint(guide: SizeGuideData, legOpening: number | null | undefined, w: number[]): ModelHint | null {
  if (!legOpening || !guide.fits?.length) return null;
  const flat = legOpening > 30 ? legOpening / 2 : legOpening;
  // Les repères sont donnés pour une taille 32 : loin de cette taille, on s'abstient.
  const ref = guide.fits_ref_w ?? 32;
  if (w.length && w.every((x) => Math.abs(x - ref) > 3)) return null;
  const best = [...guide.fits].sort((a, b) => Math.abs(a.leg_opening_flat_cm - flat) - Math.abs(b.leg_opening_flat_cm - flat))[0];
  if (!best || Math.abs(best.leg_opening_flat_cm - flat) > 1) return null;
  return {
    model: best.model,
    fit: best.fit,
    text: `Bas de jambe de ${fmt(flat)} cm à plat : coupe ${best.fit} probable, comme un ${best.model}. À confirmer sur l’étiquette intérieure.`,
  };
}

function fmt(n: number) {
  return new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 }).format(n);
}

/**
 * L'« entrejambe » se mesure de deux façons. Sur un jean de 102 cm, 24 cm est la fourche (ceinture → entrejambe) :
 * la jambe intérieure, qui donne le L, est alors la longueur totale moins la fourche.
 */
export function jambeInterieure(m: Record<string, number | undefined>): { cm: number | undefined; fourche: boolean } {
  const { entrejambe, longueur } = m;
  if (entrejambe && longueur && longueur >= 60 && entrejambe <= longueur * 0.45) return { cm: Math.round((longueur - entrejambe) * 10) / 10, fourche: true };
  return { cm: entrejambe, fourche: false };
}

/** Ajoute le modèle au titre après la marque (« Jean Levi's coupe droite » → « Jean Levi's 501 coupe droite »). */
export function titleWithModel(title: string, brand: string | null | undefined, model: string): string {
  if (new RegExp(`\\b${model}\\b`).test(title)) return title;
  if (brand) {
    const i = title.toLowerCase().indexOf(brand.toLowerCase());
    if (i >= 0) {
      const end = i + brand.length;
      return `${title.slice(0, end)} ${model}${title.slice(end)}`;
    }
  }
  return `${title} ${model}`;
}
