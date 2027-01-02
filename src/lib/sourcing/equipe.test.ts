import { describe, expect, it } from "vitest";
import { achatMaxi, coutIaCents, gardeVus, juger, lireDossier, prouve, type Contre, type Expertise } from "./equipe";

const calcul = { offrePct: 15, emballageCents: 30, beneficeMiniCents: 500 };
const preuve = (lien: string, francaise = true) => ({ fait: "1 200 favoris sur Vinted", lien, francaise });
const prix = (site: string, prix_eur: number) => ({ site, prix_eur, occasion: true, lien: `https://${site}/a` });
const expertise: Expertise = {
  resume: "Se revend bien.", variante: "noir", depart: "Chine", poids_g: 400, secours: [],
  prix: [prix("vinted.fr", 25), prix("leboncoin.fr", 28), prix("ebay.fr", 30)],
  plancher: null, vite_eur: 20, juste_eur: 28, haut_eur: 38,
  preuves: [preuve("https://vinted.fr/x"), preuve("https://tiktok.com/y", false)],
  demande: 4, concurrence: 3, concurrence_constat: "", demo: 4, logistique: 4, conformite: 5, feu: "vert", feu_raison: null,
};
const contre: Contre = { juste_eur: 27, haut_eur: 36, leader: "Moins cher.", objections: [] };

describe("l'équipe de la recherche approfondie", () => {
  it("dit oui quand les quatre portes passent, avec le prix le plus prudent des deux avis", () => {
    const j = juger({ coutCents: 900, expertise, contre }, calcul);
    expect(j.verdict).toBe("oui");
    // 27 € affichés, 15 % d'offre : 22,95 €, moins 9 € d'achat et 0,30 € d'emballage.
    expect(j.cas.find((c) => c.nom === "normal")).toEqual({ nom: "normal", venteCents: 2295, resteCents: 1365 });
    expect(j.cas.map((c) => c.nom)).toEqual(["prudent", "normal", "favorable"]);
    expect(j.portes.every((p) => p.ok)).toBe(true);
    expect(j.total).toBe(4 + 4 + 3 + 4 + 4 + 5);
  });
  it("dit non à perte, en disant combien", () => {
    const j = juger({ coutCents: 2600, expertise: { ...expertise, haut_eur: 60 }, contre: { ...contre, haut_eur: 60 } }, calcul);
    expect(j.verdict).toBe("non");
    expect(j.phrase).toContain("3,35 €");
  });
  it("s'arrête sur un feu rouge ou une objection bloquante, même très rentable", () => {
    expect(juger({ coutCents: 100, expertise: { ...expertise, feu: "rouge", feu_raison: "Jouet : normes obligatoires." }, contre }, calcul)).toMatchObject({ verdict: "non", phrase: "Jouet : normes obligatoires." });
    expect(juger({ coutCents: 100, expertise, contre: { ...contre, objections: [{ texte: "Copie d’un modèle déposé.", gravite: "bloquante" }] } }, calcul)).toMatchObject({ verdict: "non", phrase: "Copie d’un modèle déposé." });
  });
  it("réclame une info plutôt que de deviner", () => {
    expect(juger({ coutCents: null, expertise, contre }, calcul)).toMatchObject({ verdict: "info", phrase: "Le prix Temu n’est pas connu." });
    expect(juger({ coutCents: 900, expertise: { ...expertise, prix: [prix("vinted.fr", 25)] }, contre }, calcul).verdict).toBe("info");
  });
  it("refuse ce qu'un magasin vend neuf moins cher, et ce que personne ne cherche", () => {
    expect(juger({ coutCents: 900, expertise: { ...expertise, plancher: { enseigne: "Action", prix_eur: 9.99, lien: "https://action.com/a" } }, contre }, calcul).phrase).toContain("Action le vend neuf 9,99 €");
    expect(juger({ coutCents: 900, expertise: { ...expertise, preuves: [preuve("https://vinted.fr/x")] }, contre }, calcul).verdict).toBe("non");
  });
  it("propose un essai quand un doute sérieux reste, ou sans contre-expert", () => {
    expect(juger({ coutCents: 900, expertise, contre: { ...contre, objections: [{ texte: "La matière peluche.", gravite: "serieuse" }] } }, calcul)).toMatchObject({ verdict: "essai", phrase: "La matière peluche." });
    expect(juger({ coutCents: 900, expertise, contre: null }, calcul).verdict).toBe("essai");
    expect(juger({ coutCents: 900, expertise: { ...expertise, demande: 0 }, contre }, calcul)).toMatchObject({ verdict: "non", phrase: "Demande : 0 sur 5." });
  });
  it("ne garde que les liens vraiment lus", () => {
    const vus = ["https://www.vinted.fr/x/?ref=1", "https://tiktok.com/y"];
    expect(gardeVus([preuve("https://vinted.fr/x"), preuve("https://invente.fr/z"), preuve("rien")], vus)).toHaveLength(1);
    expect(gardeVus([preuve("https://vinted.fr/x"), preuve("rien")], [])).toHaveLength(1);
    expect(prouve([preuve("https://vinted.fr/x"), preuve("https://vinted.fr/x")])).toBe(false);
    expect(prouve([preuve("https://vinted.fr/x"), preuve("https://a.com/b", false)])).toBe(true);
  });
  it("calcule le prix Temu à ne pas dépasser et le coût de l'IA", () => {
    // 28 € affichés : 23,80 € après offre, moins emballage, bénéfice et douane.
    expect(achatMaxi(28, 600, calcul)).toBe(1250);
    expect(achatMaxi(10, 600, calcul)).toBeNull();
    expect(coutIaCents("claude-opus-5-5", { input_tokens: 50_000, output_tokens: 4_000, server_tool_use: { web_search_requests: 6 } })).toBeCloseTo(34);
    expect(coutIaCents("claude-haiku-5-5", { input_tokens: 10_000, output_tokens: 2_000 })).toBeCloseTo(0.2);
  });
  it("ne relit pas une ancienne analyse comme un dossier", () => {
    expect(lireDossier({ verdict: "oui", quality: {} })).toBeNull();
    expect(lireDossier({ v: 2, at: "2026-12-29", coutCents: 900, expertise, contre, controle: true, iaCents: 40 })?.coutCents).toBe(900);
  });
});
