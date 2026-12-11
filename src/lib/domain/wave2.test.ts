import { describe, expect, it } from "vitest";
import { renderTemplate, itemTemplateValues } from "@/lib/text/templates";
import { DEFAULT_REPLIES, bundlePercent, extraReplyValues, mergeReplies, nextShipDay, parseBundleDiscounts } from "./replies";
import { bundleQuote, counterLadder } from "./negotiation";

const body = (k: string) => DEFAULT_REPLIES.find((r) => r.key === k)!.body;

describe("modèles : condition inverse", () => {
  it("{!champ?texte} n'écrit le texte que si le champ est vide", () => {
    expect(renderTemplate("A{!x?vide}{x?plein}", { x: "" })).toBe("Avide");
    expect(renderTemplate("A{!x?vide}{x?plein}", { x: "1" })).toBe("Aplein");
  });
});

describe("jour d'envoi", () => {
  const days = [1, 2, 3, 4, 5, 6]; // pas le dimanche
  it("aujourd'hui avant l'heure limite, demain après", () => {
    expect(nextShipDay(Date.parse("2026-12-10T09:00:00Z"), days, "14:00")).toBe("aujourd’hui"); // jeudi 10 h
    expect(nextShipDay(Date.parse("2026-12-10T15:00:00Z"), days, "14:00")).toBe("demain"); // jeudi 16 h
  });
  it("saute le dimanche", () => {
    expect(nextShipDay(Date.parse("2026-12-12T16:00:00Z"), days, "14:00")).toBe("lundi"); // samedi 17 h
  });
});

describe("réponses", () => {
  const item = itemTemplateValues({ title: "Pull", conditionLabel: "Très bon état", size: "M", brand: "Tommy Hilfiger", measures: [{ label: "Longueur", valueCm: 70 }] });
  const extra = (o: Partial<Parameters<typeof extraReplyValues>[0]> = {}) =>
    extraReplyValues({ nowMs: Date.parse("2026-12-10T09:00:00Z"), shippingDays: [1, 2, 3, 4, 5, 6], cutoff: "14:00", priceLabel: "25 €", conditionLabel: "Très bon état", hasDefects: false, similar: null, discounts: [], ...o });
  it("sans défaut", () => {
    expect(renderTemplate(body("defauts"), { ...item, ...extra() })).toBe("Bonjour, aucun défaut, il est en très bon état. N’hésitez pas si vous voulez une photo d’un détail.");
  });
  it("avec défaut", () => {
    const t = renderTemplate(body("defauts"), { ...item, defauts: "petite tache au dos", ...extra({ hasDefects: true }) });
    expect(t).toBe("Bonjour, oui, à noter : petite tache au dos. C’est visible sur les photos. N’hésitez pas si vous voulez une photo d’un détail.");
  });
  it("mesures présentes ou non", () => {
    expect(renderTemplate(body("mesures"), { ...item, ...extra() })).toBe("Bonjour, voici les mesures à plat :\n- Longueur : 70 cm");
    expect(renderTemplate(body("mesures"), { ...item, mesures: null, ...extra() })).toBe("Bonjour, je le mesure et je reviens vers vous très vite.");
    expect(renderTemplate(body("porte"), { ...item, mesures: null, ...extra() })).toBe("Bonjour, je ne fais pas de photo portée, désolé. Je peux vous donner les mesures si vous voulez.");
  });
  it("disponible + jour d'envoi", () => {
    expect(renderTemplate(body("dispo"), { ...item, ...extra() })).toContain("Je peux l’envoyer aujourd’hui.");
  });
  it("les réponses enregistrées remplacent celles de départ", () => {
    const all = mergeReplies([{ key: "dispo", label: "Dispo", body: "Oui !" }, { key: "perso_1", label: "Perso", body: "x" }]);
    expect(all.find((r) => r.key === "dispo")!.body).toBe("Oui !");
    expect(all.at(-1)!.key).toBe("perso_1");
    expect(all.some((r) => r.key === "apres_avis")).toBe(true);
    // Ligne de compteurs seulement (texte vide) : le texte de départ reste, les compteurs aussi.
    const counted = mergeReplies([{ key: "mesures", label: "x", body: "", uses: 4, sales: 1 }]).find((r) => r.key === "mesures")!;
    expect(counted.body).toContain("mesures à plat");
    expect(counted).toMatchObject({ uses: 4, sales: 1 });
  });
});

describe("négociation", () => {
  it("paliers : visé, intermédiaire, plancher", () => {
    expect(counterLadder({ listed: 2500, target: 2200, floor: 1800 }).steps).toEqual([2200, 2000, 1800]);
    expect(counterLadder({ listed: 1000, target: 1000, floor: 1000 }).steps).toEqual([1000]);
  });
  it("lot : remise Vinted d'abord, jamais sous la somme des planchers", () => {
    const discounts = parseBundleDiscounts([{ min: 2, percent: 10 }, { min: 3, percent: 15 }, { min: 1, percent: 5 }]);
    expect(discounts).toHaveLength(2);
    expect(bundlePercent(2, discounts)).toBe(10);
    expect(bundlePercent(5, discounts)).toBe(15);
    const q = bundleQuote(
      [
        { code: "A", levels: { listed: 2000, target: 1800, floor: 1500 } },
        { code: "B", levels: { listed: 3000, target: 2600, floor: 2200 } },
      ],
      discounts,
      3500,
    );
    expect(q.afterVinted).toBe(4500);
    expect(q.floorSum).toBe(3700);
    expect(q.room).toBe(800);
    expect(q.advice!.action).toBe("contre_offre");
    expect(q.advice!.counter).toBeGreaterThanOrEqual(3700);
  });
});
