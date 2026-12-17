/**
 * Modifier plusieurs fiches d'un coup, dans Vendia seulement : rien ne change sur
 * Vinted. Le nouveau prix est arrondi à l'euro et ne passe jamais sous le
 * prix plancher de l'article.
 */

export type PriceOp = "baisser" | "monter" | "fixer";

export interface PriceChange {
  /** Nouveau prix, ou null si l'article est laissé tel quel. */
  next: number | null;
  /** Raison quand l'article est laissé tel quel. */
  skipped?: "sans_prix" | "sous_plancher" | "identique";
}

export function bulkPrice(current: number | null, op: PriceOp, value: number, floor: number | null): PriceChange {
  if (op !== "fixer" && current == null) return { next: null, skipped: "sans_prix" };
  let next: number;
  if (op === "fixer") next = value;
  else {
    const factor = op === "baisser" ? 1 - value / 100 : 1 + value / 100;
    next = Math.round((current! * factor) / 100) * 100;
  }
  next = Math.max(0, Math.round(next));
  if (floor != null && next < floor) return { next: null, skipped: "sous_plancher" };
  if (next === current) return { next: null, skipped: "identique" };
  return { next };
}

/** Prix de lot réparti : un même prix d'achat pour chaque article coché. */
export function splitEvenly(totalCents: number, count: number): number[] {
  if (count <= 0) return [];
  const base = Math.floor(totalCents / count);
  const rest = totalCents - base * count;
  return Array.from({ length: count }, (_, i) => base + (i < rest ? 1 : 0));
}
