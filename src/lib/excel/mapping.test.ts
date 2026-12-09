import { describe, expect, it } from "vitest";
import { applyTransform, headerSignature, normalizeHeader, parseDateCell, suggestMapping } from "./mapping";

describe("normalizeHeader / headerSignature", () => {
  it("ignore accents, casse et ponctuation", () => {
    expect(normalizeHeader("  Prix d'achat (€) ")).toBe("prix d achat");
    expect(normalizeHeader("Catégorie")).toBe("categorie");
  });
  it("reconnaît le même format quel que soit l'ordre des colonnes", () => {
    expect(headerSignature(["Taille", "Marque", "Prix"])).toBe(headerSignature(["prix", "MARQUE", "taille "]));
  });
});

describe("suggestMapping", () => {
  it("propose les bons champs pour un tableau typique", () => {
    const s = suggestMapping(["N°", "Marque", "Désignation", "Taille", "Prix d'achat", "Prix de vente", "Aisselle-aisselle", "Longueur", "Commentaire", "Colonne bizarre"]);
    const byHeader = Object.fromEntries(s.map((x) => [x.header, x.field]));
    expect(byHeader).toMatchObject({
      "N°": "code",
      Marque: "brand",
      "Désignation": "title",
      Taille: "size_label",
      "Prix d'achat": "purchase_price_cents",
      "Prix de vente": "current_price_cents",
      "Aisselle-aisselle": "measure:aisselle_aisselle",
      Longueur: "measure:longueur",
      Commentaire: "notes",
      "Colonne bizarre": null,
    });
  });
  it("n'attribue jamais le même champ à deux colonnes", () => {
    const s = suggestMapping(["Prix", "Prix vente"]);
    const fields = s.map((x) => x.field).filter(Boolean);
    expect(new Set(fields).size).toBe(fields.length);
  });
});

describe("applyTransform", () => {
  it("convertit les montants en centimes", () => {
    expect(applyTransform("12,50 €", "euros_to_cents")).toEqual({ ok: true, value: 1250 });
    expect(applyTransform(4, "euros_to_cents")).toEqual({ ok: true, value: 400 });
    expect(applyTransform("1 234,5", "euros_to_cents")).toEqual({ ok: true, value: 123450 });
    expect(applyTransform("gratuit", "euros_to_cents").ok).toBe(false);
  });
  it("lit les mesures", () => {
    expect(applyTransform("56,5 cm", "measure_cm")).toEqual({ ok: true, value: 56.5 });
    expect(applyTransform("-3", "measure_cm").ok).toBe(false);
  });
  it("laisse vides les cellules vides", () => {
    expect(applyTransform("  ", "text")).toEqual({ ok: true, value: null });
  });
});

describe("parseDateCell", () => {
  it("lit les formats courants", () => {
    expect(parseDateCell("09/12/2026")).toBe("2026-12-09");
    expect(parseDateCell("9.12.26")).toBe("2026-12-09");
    expect(parseDateCell("2026-12-09")).toBe("2026-12-09");
    expect(parseDateCell(46365)).toBe("2026-12-09"); // numéro de série Excel
  });
  it("refuse les dates impossibles", () => {
    expect(parseDateCell("31/02/2026")).toBeNull();
  });
});
