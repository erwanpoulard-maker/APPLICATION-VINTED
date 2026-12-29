import { describe, expect, it } from "vitest";
import { coutDe, lireReglages, prixAffiche, REGLAGES_DEFAUT, venteDe } from "./reglages";

describe("paramétrage de la mise en vente", () => {
  it("relit des réglages abîmés sans casser", () => {
    expect(lireReglages(null)).toEqual(REGLAGES_DEFAUT);
    expect(lireReglages({ offrePct: 900, importCents: "x", eveil: 1, criteres: 3 })).toEqual({ ...REGLAGES_DEFAUT, offrePct: 50 });
    expect(lireReglages({ criteres: "pas de jouets", alerteArret: false, eveil: true })).toMatchObject({ criteres: "pas de jouets", alerteArret: false, eveil: true });
  });
  it("compte ce que l'objet coûte vraiment", () => {
    const r = { portCents: 299, importCents: 600 };
    expect(coutDe({ temuCents: 1800, local: false }, r)).toEqual({ prixCents: 1800, portCents: 299, importCents: 600, totalCents: 2699 });
    expect(coutDe({ temuCents: 1800, local: true }, r)?.totalCents).toBe(2099);
    // Le total payé à la commande contient déjà tout.
    expect(coutDe({ temuCents: 1800, payeCents: 2150, local: false }, r)?.totalCents).toBe(2150);
    expect(coutDe({ temuCents: null, local: false }, r)).toBeNull();
  });
  it("croit les prix lus sur Vinted avant l'estimation, s'il y en a assez", () => {
    const lus = [1000, 1000, 2000, 2000, 2000];
    expect(venteDe({ prixVinted: lus, estimationCents: 900 }, 15)).toEqual({ cents: 1700, source: "vinted" });
    expect(venteDe({ prixVinted: lus.slice(0, 2), estimationCents: 900 }, 15)).toEqual({ cents: 900, source: "estimation" });
    expect(venteDe({ prixVinted: [], estimationCents: null }, 15)).toBeNull();
  });
  it("laisse de la place aux offres et arrondit à l'euro", () => {
    expect(prixAffiche(1700, 15)).toBe(2000);
    expect(prixAffiche(1700, 0)).toBe(1700);
    expect(prixAffiche(null, 15)).toBeNull();
    expect(prixAffiche(0, 15)).toBeNull();
  });
});
