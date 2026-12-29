import { describe, expect, it } from "vitest";
import { computeMargin, IMPORT_FEE_CENTS } from "./margin";
import { ecrireRayon, lireRayon, moisDeVente, nombreDeVentes, photoTemu, PISTES, pistesPour, REPERE_GENERAL, repereDe, venteAttendue } from "./vetements";

describe("rayons", () => {
  it("s'écrivent et se relisent", () => {
    expect(ecrireRayon("Manteaux", "femme")).toBe("Manteaux femme");
    expect(lireRayon("Manteaux femme")).toEqual({ rayon: "Manteaux", pour: "femme" });
    expect(lireRayon("Pulls et gilets")).toEqual({ rayon: "Pulls et gilets", pour: "mixte" });
  });
  it("ne reconnaissent pas les anciens rayons", () => {
    for (const c of ["Sport", "Papeterie", "Hors sujet", "", null]) expect(lireRayon(c)).toBeNull();
  });
});

describe("prix de revente", () => {
  it("reste dans ce qui a été vu sur Vinted, moins l'offre", () => {
    const doudoune = repereDe("doudoune", "Doudounes");
    expect(venteAttendue(doudoune, 60)).toEqual({ basCents: 425, venteCents: 1700, hautCents: 1700 });
    expect(venteAttendue(doudoune, 1).venteCents).toBe(425);
    expect(venteAttendue(doudoune, 12).venteCents).toBe(1020);
  });
  it("prend le type relevé, sinon la fourchette du rayon, sinon le repère général", () => {
    expect(repereDe("trench", "Manteaux")).toEqual({ bas: 7, milieu: 10, haut: 20 });
    expect(repereDe("autre", "Manteaux")).toEqual({ bas: 7, milieu: 12, haut: 30 });
    expect(repereDe("autre", "Jeans")).toBe(REPERE_GENERAL);
    expect(venteAttendue(repereDe("pull", "Pulls et gilets"), Number.NaN).venteCents).toBe(255);
  });
  it("ajoute les frais d'importation au prix Temu", () => {
    const local = computeMargin({ temuPriceCents: 1000, resaleCents: 1700 });
    const loin = computeMargin({ temuPriceCents: 1000, resaleCents: 1700, importCents: IMPORT_FEE_CENTS });
    expect([local.profitCents, loin.profitCents]).toEqual([670, 170]);
    expect([local.verdict, loin.verdict]).toEqual(["acheter", "tester"]);
  });
});

describe("recherches proposées", () => {
  it("met devant ce qui se vendra une fois l'article reçu et porté", () => {
    expect(moisDeVente(new Date("2026-12-29T12:00:00Z"))).toBe(2);
    const femme = pistesPour("femme", 2);
    expect(femme.slice(0, 4).map((p) => p.cle)).toEqual(["fourrure", "manteau", "cuir", "trench"]);
    expect(femme.findIndex((p) => !p.enSaison)).toBeGreaterThan(3);
  });
  it("ne propose aux hommes que ce qui existe pour eux", () => {
    expect(pistesPour("homme", 5).every((p) => p.mots.includes("homme"))).toBe(true);
    expect(pistesPour("homme", 5).some((p) => p.cle === "robe")).toBe(false);
  });
  it("garde des repères cohérents", () => {
    for (const p of PISTES) expect(p.repere.bas < p.repere.milieu && p.repere.milieu < p.repere.haut).toBe(true);
    expect(new Set(PISTES.map((p) => p.cle)).size).toBe(PISTES.length);
  });
});

describe("ventes et photos Temu", () => {
  it("lit le nombre de ventes pour trier", () => {
    expect(["8 700+ ventes", "10K+ vendus", "179 ventes", "1.2K+", "", null].map(nombreDeVentes)).toEqual([8700, 10000, 179, 1200, 0, 0]);
  });
  it("n'accepte que les images de Temu", () => {
    expect(photoTemu("https://img-eu.kwcdn.com/a/b.jpeg?x=1", 320)).toBe("https://img-eu.kwcdn.com/a/b.jpeg?imageView2/2/w/320/q/70/format/webp");
    for (const u of ["http://img.kwcdn.com/a.jpg", "https://kwcdn.com.exemple.fr/a.jpg", "https://img.kwcdn.com:8443/a.jpg", "https://moi@img.kwcdn.com/a.jpg", "https://169.254.169.254/", "pas une adresse", null]) expect(photoTemu(u, 320)).toBeNull();
  });
});
