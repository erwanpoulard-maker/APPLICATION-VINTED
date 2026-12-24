/**
 * Le vrai bénéfice d'une vente : ce que l'acheteur a payé pour l'article, moins
 * le prix d'achat, les frais (emballage, mise en avant…) et l'envoi quand il est
 * à la charge du vendeur. Tout est en centimes, avant impôts et cotisations.
 *
 * Sur Vinted, un particulier ne paie pas de commission et l'acheteur paie le
 * port : les frais sont donc surtout l'emballage, et l'envoi vaut 0 en général.
 */
export interface Vente {
  saleCents: number;
  /** null : prix d'achat inconnu, donc bénéfice inconnu. */
  purchaseCents: number | null;
  feesCents?: number | null;
  shippingCents?: number | null;
}

/** Ce qu'il reste au vendeur, ou null tant que le prix d'achat est inconnu. */
export function beneficeNet(v: Vente): number | null {
  if (v.purchaseCents == null) return null;
  return v.saleCents - v.purchaseCents - (v.feesCents ?? 0) - (v.shippingCents ?? 0);
}

export interface Compte {
  count: number;
  /** Encaissé sur toutes les ventes. */
  revenue: number;
  /** Achats, frais et envois des ventes comptées dans le bénéfice. */
  purchases: number;
  fees: number;
  shipping: number;
  profit: number;
  /** Ventes laissées de côté : prix d'achat inconnu. */
  missingPurchase: number;
  /** Ce que ces ventes ont encaissé (revenue - missingRevenue - purchases - fees - shipping = profit). */
  missingRevenue: number;
}

export const compteVide = (): Compte => ({ count: 0, revenue: 0, purchases: 0, fees: 0, shipping: 0, profit: 0, missingPurchase: 0, missingRevenue: 0 });

/** Ajoute une vente au compte (modifie `c`). */
export function compter(c: Compte, v: Vente): void {
  c.count++;
  c.revenue += v.saleCents;
  const net = beneficeNet(v);
  if (net == null) {
    c.missingPurchase++;
    c.missingRevenue += v.saleCents;
    return;
  }
  c.purchases += v.purchaseCents ?? 0;
  c.fees += v.feesCents ?? 0;
  c.shipping += v.shippingCents ?? 0;
  c.profit += net;
}
