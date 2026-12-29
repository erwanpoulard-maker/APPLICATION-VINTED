import { IMPORT_FEE_CENTS, MIN_VINTED_SAMPLE, typicalPrice } from "./margin";

/**
 * « Paramétrage de la mise en vente » (colonne account_settings.dropshipping) :
 * vos critères, vos prix, vos alertes. Relus sans faire confiance à leur forme.
 */
export interface ReglagesDropshipping {
  /** Ce que vous voulez et ne voulez pas, dans vos mots : lu par le tri des objets et par la recherche approfondie. */
  criteres: string;
  /** Place laissée aux offres quand Vendia propose un prix, en %. */
  offrePct: number;
  /** Frais de port ajoutés au prix Temu. */
  portCents: number;
  /** Douane ajoutée à un objet expédié hors de l'Union européenne. */
  importCents: number;
  /** Prévenir quand la surveillance s'arrête (PC éteint, Temu qui demande quelque chose). */
  alerteArret: boolean;
  /** L'extension empêche le PC de se mettre en veille tant que des objets sont suivis. */
  eveil: boolean;
}

export const REGLAGES_DEFAUT: ReglagesDropshipping = { criteres: "", offrePct: 15, portCents: 0, importCents: IMPORT_FEE_CENTS, alerteArret: true, eveil: false };
export const MAX_CRITERES = 3000;

const entier = (v: unknown, min: number, max: number, defaut: number) =>
  typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : defaut;

export function lireReglages(raw: unknown): ReglagesDropshipping {
  const r = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const d = REGLAGES_DEFAUT;
  return {
    criteres: typeof r.criteres === "string" ? r.criteres.slice(0, MAX_CRITERES) : d.criteres,
    offrePct: entier(r.offrePct, 0, 50, d.offrePct),
    portCents: entier(r.portCents, 0, 10_000, d.portCents),
    importCents: entier(r.importCents, 0, 10_000, d.importCents),
    alerteArret: r.alerteArret !== false,
    eveil: r.eveil === true,
  };
}

export interface Cout {
  prixCents: number;
  portCents: number;
  importCents: number;
  totalCents: number;
}

/**
 * Ce que l'objet vous coûte vraiment, un exemplaire. Prix payé connu : c'est lui, tout compris.
 * Sinon : prix Temu, port, et douane s'il ne part pas d'un entrepôt de l'Union européenne.
 */
export function coutDe(p: { temuCents: number | null; payeCents?: number | null; local: boolean }, r: Pick<ReglagesDropshipping, "portCents" | "importCents">): Cout | null {
  if (p.payeCents != null) return { prixCents: p.payeCents, portCents: 0, importCents: 0, totalCents: p.payeCents };
  if (p.temuCents == null) return null;
  const importCents = p.local ? 0 : r.importCents;
  return { prixCents: p.temuCents, portCents: r.portCents, importCents, totalCents: p.temuCents + r.portCents + importCents };
}

export interface Vente {
  cents: number;
  /** vinted : prix lus sur une page Vinted ; estimation : repère du rayon ou étude de l'équipe. */
  source: "vinted" | "estimation";
}

/** Le prix de vente attendu, après offre. Les prix vraiment lus sur Vinted passent devant l'estimation. */
export function venteDe(p: { prixVinted: number[]; estimationCents: number | null }, offrePct: number): Vente | null {
  const lu = p.prixVinted.length >= MIN_VINTED_SAMPLE ? typicalPrice(p.prixVinted) : null;
  if (lu != null) return { cents: Math.round(lu * (1 - offrePct / 100)), source: "vinted" };
  return p.estimationCents != null ? { cents: p.estimationCents, source: "estimation" } : null;
}

/** Prix affiché, à l'euro, pour vendre au prix attendu après une offre. */
export function prixAffiche(venteCents: number | null, offrePct: number): number | null {
  return venteCents != null && venteCents > 0 ? Math.max(100, Math.round(venteCents / (1 - offrePct / 100) / 100) * 100) : null;
}
