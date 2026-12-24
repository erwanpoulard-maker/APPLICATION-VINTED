/** Règles de l'abonnement, sans accès réseau (testées dans regles.test.ts). */

const JOUR = 86_400_000;
export const JOURS_RETRACTATION = 14;

export interface Offre {
  price_cents: number;
  trial_days: number;
  seller_name: string;
  seller_address: string;
  seller_siren: string;
  seller_email: string;
  seller_phone: string;
  seller_vat: string;
  seller_mediator: string;
}

/** Ce que la loi demande d'afficher avant de vendre : sans cela, la page reste sur « bientôt ». */
export function vendeurComplet(o: Offre): boolean {
  return [o.seller_name, o.seller_address, o.seller_siren, o.seller_email, o.seller_phone].every((v) => v.trim() !== "");
}

/** Montant retiré par la remise. Il reste toujours au moins 0,50 €, le minimum de Stripe. */
export function montantRemise(prix: number, percent: number | null): number {
  if (!percent) return 0;
  return Math.max(0, Math.min(Math.round((prix * percent) / 100), prix - 50));
}

/** L'abonnement donne accès : payé, en essai avec carte, ou carte refusée pendant les relances de Stripe. */
export function estOuvert(status: string | null | undefined): boolean {
  return status === "active" || status === "trialing" || status === "past_due";
}

/**
 * S'abonner pendant l'essai ne fait pas perdre les jours gratuits : le premier paiement
 * attend la fin de l'essai. Stripe demande au moins 48 h, sinon on paie tout de suite.
 */
export function premierPaiement(finEssai: string | null, now: number = Date.now()): Date | null {
  const fin = finEssai ? Date.parse(finEssai) : NaN;
  return fin > now + 2 * JOUR + 3_600_000 ? new Date(fin) : null;
}

/** Dernier moment pour renoncer, 14 jours après la souscription. */
export function finRetractation(souscrit: string): Date {
  return new Date(Date.parse(souscrit) + JOURS_RETRACTATION * JOUR);
}

interface AbonnementStripe {
  status: string;
  created: number;
}

/** Celui qui donne accès s'il y en a un, sinon le plus récent. */
export function abonnementRetenu<T extends AbonnementStripe>(liste: T[]): T | null {
  const recents = [...liste].sort((a, b) => b.created - a.created);
  return recents.find((s) => estOuvert(s.status)) ?? recents[0] ?? null;
}
