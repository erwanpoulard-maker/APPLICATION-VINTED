import { describe, expect, it } from "vitest";
import { abonnementRetenu, estOuvert, finRetractation, montantRemise, premierPaiement, vendeurComplet, type Offre } from "./regles";

const vendeur: Offre = { price_cents: 1490, trial_days: 14, seller_name: "A", seller_address: "B", seller_siren: "C", seller_email: "D", seller_phone: "E", seller_vat: "", seller_mediator: "" };

describe("abonnement", () => {
  it("calcule la remise au centime et garde le minimum de Stripe", () => {
    expect(montantRemise(1490, 30)).toBe(447);
    expect(montantRemise(1490, 15)).toBe(224);
    expect(montantRemise(1490, null)).toBe(0);
    expect(montantRemise(1490, 99)).toBe(1440);
  });
  it("attend la fin de l'essai, sauf dans les deux derniers jours", () => {
    const now = Date.parse("2026-12-24T12:00:00Z");
    expect(premierPaiement("2027-01-03T12:00:00Z", now)?.toISOString()).toBe("2027-01-03T12:00:00.000Z");
    expect(premierPaiement("2026-12-26T12:00:00Z", now)).toBeNull();
    expect(premierPaiement("2026-12-01T12:00:00Z", now)).toBeNull();
    expect(premierPaiement(null, now)).toBeNull();
  });
  it("retient l'abonnement qui donne accès, même plus ancien", () => {
    const liste = [{ status: "incomplete", created: 3 }, { status: "active", created: 2 }, { status: "canceled", created: 1 }];
    expect(abonnementRetenu(liste)?.created).toBe(2);
    expect(abonnementRetenu(liste.slice(2))?.created).toBe(1);
    expect(abonnementRetenu([])).toBeNull();
    expect(estOuvert("unpaid")).toBe(false);
  });
  it("laisse 14 jours pour renoncer", () => {
    expect(finRetractation("2026-12-24T12:00:00Z").toISOString()).toBe("2027-01-07T12:00:00.000Z");
  });
  it("n'ouvre pas la vente sans les coordonnées du vendeur", () => {
    expect(vendeurComplet(vendeur)).toBe(true);
    expect(vendeurComplet({ ...vendeur, seller_siren: " " })).toBe(false);
  });
});
