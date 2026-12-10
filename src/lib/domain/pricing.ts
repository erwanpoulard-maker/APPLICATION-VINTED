/**
 * Prix en trois niveaux et conseil face à une offre.
 *
 * Tous les montants sont en centimes. Les montants proposés par l'app sont
 * arrondis à l'euro : c'est ce qu'on tape dans Vinted.
 *
 * Règles Vinted prises en compte (aide Vinted, article 258, vérifié en déc. 2026) :
 * - une offre d'acheteur ne peut pas être plus de 40 % sous le prix affiché ;
 * - accepter une offre ne change pas le prix vu par les autres acheteurs
 *   (Vinted teste toutefois chez certains vendeurs une baisse automatique) ;
 * - le vendeur ne paie pas de commission : il touche le montant de l'offre.
 */

/** Remise maximale qu'un acheteur peut demander sur Vinted. */
export const VINTED_MAX_DISCOUNT = 0.4;

/** Proportions utilisées quand le prix visé ou le plancher ne sont pas saisis. */
export const DEFAULT_TARGET_RATIO = 0.85;
export const DEFAULT_FLOOR_RATIO = 0.7;

/** En dessous de cet écart, on ne négocie pas : on accepte. */
const SMALL_GAP_CENTS = 100;

const roundEuro = (cents: number) => Math.round(cents / 100) * 100;
const ceilEuro = (cents: number) => Math.ceil(cents / 100) * 100;

export interface PriceLevels {
  /** Prix affiché sur Vinted. */
  listed: number;
  /** Prix visé : ce qu'on espère vraiment toucher. */
  target?: number | null;
  /** Prix plancher : en dessous, on ne vend pas. */
  floor?: number | null;
  purchase?: number | null;
  /** Marge minimale acceptée par article (réglages). */
  minMargin?: number | null;
}

/** Offre la plus basse que Vinted laisse faire sur ce prix affiché. */
export function lowestPossibleOffer(listed: number): number {
  return Math.ceil(listed * (1 - VINTED_MAX_DISCOUNT));
}

/** Prix d'achat + marge minimale, ou null si le prix d'achat est inconnu. */
export function marginFloor(purchase?: number | null, minMargin?: number | null): number | null {
  if (purchase == null) return null;
  return purchase + Math.max(0, minMargin ?? 0);
}

/** Prix visé et plancher proposés à partir du prix affiché. */
export function suggestLevels(listed: number, purchase?: number | null, minMargin?: number | null): { target: number; floor: number } {
  const byMargin = marginFloor(purchase, minMargin) ?? 0;
  const floor = Math.min(listed, Math.max(ceilEuro(listed * DEFAULT_FLOOR_RATIO), ceilEuro(byMargin)));
  const target = Math.min(listed, Math.max(roundEuro(listed * DEFAULT_TARGET_RATIO), floor));
  return { target, floor };
}

export interface ResolvedLevels {
  listed: number;
  target: number;
  floor: number;
  /** D'où vient le plancher retenu. */
  floorSource: "saisi" | "marge" | "defaut";
  targetSource: "saisi" | "defaut";
  marginFloor: number | null;
  lowestOffer: number;
}

/**
 * Complète les niveaux manquants. Le plancher retenu ne descend jamais sous
 * la marge minimale, même si un plancher plus bas a été saisi.
 */
export function resolveLevels(levels: PriceLevels): ResolvedLevels {
  const { listed } = levels;
  const byMargin = marginFloor(levels.purchase, levels.minMargin);
  const suggested = suggestLevels(listed, levels.purchase, levels.minMargin);

  let floor: number;
  let floorSource: ResolvedLevels["floorSource"];
  if (levels.floor != null) {
    floor = levels.floor;
    floorSource = "saisi";
  } else {
    floor = suggested.floor;
    floorSource = "defaut";
  }
  if (byMargin != null && byMargin > floor) {
    floor = byMargin;
    floorSource = "marge";
  }

  const target = levels.target != null ? Math.max(levels.target, floor) : Math.max(suggested.target, floor);
  return {
    listed,
    target,
    floor,
    floorSource,
    targetSource: levels.target != null ? "saisi" : "defaut",
    marginFloor: byMargin,
    lowestOffer: lowestPossibleOffer(listed),
  };
}

export interface LevelNote {
  tone: "erreur" | "info";
  text: string;
}

const eur = (cents: number) => (cents % 100 === 0 ? `${cents / 100}` : (cents / 100).toFixed(2).replace(".", ",")) + " €";

/** Remarques à afficher sous les trois champs de prix. */
export function checkLevels(levels: PriceLevels): LevelNote[] {
  const notes: LevelNote[] = [];
  const { listed, target, floor } = levels;
  const byMargin = marginFloor(levels.purchase, levels.minMargin);

  if (target != null && target > listed) notes.push({ tone: "erreur", text: "Le prix visé est plus haut que le prix affiché." });
  if (floor != null && floor > listed) notes.push({ tone: "erreur", text: "Le plancher est plus haut que le prix affiché." });
  else if (floor != null && target != null && floor > target) notes.push({ tone: "erreur", text: "Le plancher est plus haut que le prix visé." });

  if (byMargin != null && byMargin > listed) {
    notes.push({ tone: "erreur", text: `Même au prix affiché, vous n’atteignez pas votre marge minimale (${eur(byMargin)}).` });
  } else if (byMargin != null && floor != null && floor < byMargin) {
    notes.push({ tone: "erreur", text: `Le plancher est sous votre marge minimale : l’app retiendra ${eur(byMargin)}.` });
  }

  const lowest = lowestPossibleOffer(listed);
  if (floor != null && floor < lowest) {
    notes.push({ tone: "info", text: `Vinted refuse déjà les offres sous ${eur(lowest)} : un plancher plus bas ne change rien.` });
  }
  return notes;
}

export type OfferAction = "accepter" | "contre_offre" | "refuser";

export interface OfferAdvice {
  action: OfferAction;
  /** Montant à proposer en contre-offre. */
  counter?: number;
  /** Une phrase qui explique le conseil. */
  reason: string;
  /** Montant touché si l'offre est acceptée (Vinted ne prend rien au vendeur). */
  net: number;
  /** Bénéfice si l'offre est acceptée, quand le prix d'achat est connu. */
  profit: number | null;
  /** Offre plus basse que ce que Vinted permet (arrivée par message par exemple). */
  belowVintedLimit: boolean;
  /** Message prêt à copier pour l'acheteur. */
  message: string;
}

/** Que faire face à une offre ? Accepter, contre-offrir (à combien) ou refuser. */
export function adviseOffer(offer: number, levels: PriceLevels): OfferAdvice {
  const r = resolveLevels(levels);
  const profit = levels.purchase != null ? offer - levels.purchase : null;
  const belowVintedLimit = offer < r.lowestOffer;
  const base = { net: offer, profit, belowVintedLimit };

  const accept = (reason: string): OfferAdvice => ({
    ...base,
    action: "accepter",
    reason,
    message: `Bonjour, c’est d’accord pour ${eur(offer)}, merci !`,
  });

  if (offer >= r.listed) return accept("L’offre atteint votre prix affiché.");
  if (offer >= r.target) return accept("L’offre atteint votre prix visé.");

  // Ce qu'on propose : à mi-chemin entre l'offre et le prix visé, jamais sous le plancher.
  let counter = Math.min(r.listed, Math.max(r.floor, ceilEuro((offer + r.target) / 2)));

  if (offer >= r.floor) {
    if (counter - offer < SMALL_GAP_CENTS) return accept("L’offre est au-dessus de votre plancher et l’écart est trop petit pour négocier.");
    return {
      ...base,
      action: "contre_offre",
      counter,
      reason: `L’offre est au-dessus de votre plancher mais sous votre prix visé. Proposez ${eur(counter)} ; si l’acheteur refuse, accepter ${eur(offer)} reste possible.`,
      message: counterMessage(counter),
    };
  }

  // Sous le plancher.
  if (r.floor >= r.listed) {
    return {
      ...base,
      action: "refuser",
      reason: "Votre plancher est égal au prix affiché : vous ne baissez pas ce prix.",
      message: `Bonjour, merci pour votre offre, mais le prix est déjà au plus juste. Je reste à ${eur(r.listed)}.`,
    };
  }
  counter = Math.max(counter, r.floor);
  return {
    ...base,
    action: "contre_offre",
    counter,
    reason: `L’offre est sous votre plancher (${eur(r.floor)}). Ne l’acceptez pas : proposez ${eur(counter)}, et ne descendez pas sous ${eur(r.floor)}.`,
    message: counterMessage(counter),
  };
}

function counterMessage(counter: number): string {
  return `Bonjour, merci pour votre offre. Je peux vous le faire à ${eur(counter)}, je vous envoie l’offre.`;
}

/** « 12 € », « 12,50 € » (sans espace insécable, pour les messages à copier). */
export const formatEuroShort = eur;
