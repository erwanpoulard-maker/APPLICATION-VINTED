import { adviseOffer, resolveLevels, type OfferAdvice, type PriceLevels } from "./pricing";
import { bundlePercent, type BundleDiscount } from "./replies";

/**
 * Négociation : paliers de contre-offre et prix d'un lot. Vendia recommande un
 * montant ; il ne répond jamais et n'accepte jamais d'offre à votre place.
 */

const ceilEuro = (cents: number) => Math.ceil(cents / 100) * 100;

export interface Ladder {
  /** Paliers de contre-offre, du plus haut au plus bas ; le dernier est le plancher. */
  steps: number[];
}

/** 1re contre-offre = prix visé, 2e = entre visé et plancher, dernier prix = plancher. */
export function counterLadder(levels: PriceLevels): Ladder {
  const r = resolveLevels(levels);
  const middle = ceilEuro((r.target + r.floor) / 2);
  const steps = [r.target, middle, r.floor].filter((v, i, all) => v < r.listed && all.indexOf(v) === i);
  if (!steps.length || steps.at(-1) !== r.floor) steps.push(r.floor);
  return { steps: [...new Set(steps)].sort((a, b) => b - a) };
}

export interface BundleLine {
  code: string;
  levels: PriceLevels;
}

export interface BundleQuote {
  count: number;
  /** Somme des prix affichés. */
  subtotal: number;
  vintedPercent: number;
  /** Ce que l'acheteur voit après la remise lot de Vinted. */
  afterVinted: number;
  targetSum: number;
  floorSum: number;
  /** Marge de négociation restante après la remise Vinted (0 si aucune). */
  room: number;
  advice: OfferAdvice | null;
}

/**
 * Prix d'un lot : la remise lot réglée dans Vinted s'applique d'abord ; on ne
 * descend jamais sous la somme des planchers.
 */
export function bundleQuote(lines: BundleLine[], discounts: BundleDiscount[], offer?: number | null): BundleQuote {
  const resolved = lines.map((l) => resolveLevels(l.levels));
  const subtotal = resolved.reduce((s, r) => s + r.listed, 0);
  const vintedPercent = bundlePercent(lines.length, discounts);
  const afterVinted = Math.round(subtotal * (1 - vintedPercent / 100));
  const floorSum = resolved.reduce((s, r) => s + r.floor, 0);
  const targetSum = Math.min(afterVinted, Math.max(floorSum, resolved.reduce((s, r) => s + r.target, 0)));
  const purchaseKnown = lines.every((l) => l.levels.purchase != null);
  const advice =
    offer != null && offer > 0 && lines.length
      ? adviseOffer(offer, {
          listed: afterVinted,
          target: targetSum,
          floor: Math.min(floorSum, afterVinted),
          purchase: purchaseKnown ? lines.reduce((s, l) => s + (l.levels.purchase ?? 0), 0) : null,
        })
      : null;
  return { count: lines.length, subtotal, vintedPercent, afterVinted, targetSum, floorSum, room: Math.max(0, afterVinted - floorSum), advice };
}
