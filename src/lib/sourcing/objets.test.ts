import { describe, expect, it } from "vitest";
import { classer, etapeDe, type EnCours, type Exemplaire, type Objet } from "./objets";

const exemplaire = (x: Partial<Exemplaire> = {}): Exemplaire => ({ id: "i", code: "A-0001", titre: "Manteau", statut: "brouillon", prixCents: 2500, photos: [{ id: "p", url: null, fond: "a_refaire" }], manque: [], lienVinted: null, ...x });
const base: Parameters<typeof etapeDe>[0] = {
  stock: { etat: "en_stock", suivi: true, verifieLe: null, depuis: null, probleme: null, choix: null },
  exemplaire: null, laisse: false, enMain: 0, commandes: 0, vendu: null, dejaVendus: 0,
};
const etape = (x: Partial<EnCours>) => etapeDe({ ...base, ...x });

describe("l'étape d'un objet", () => {
  it("suit l'objet de la photo à la vente", () => {
    expect(etape({})).toBe("photos");
    expect(etape({ exemplaire: exemplaire({ photos: [] }) })).toBe("photos");
    expect(etape({ exemplaire: exemplaire({ manque: ["taille"] }) })).toBe("completer");
    expect(etape({ exemplaire: exemplaire() })).toBe("vinted");
    expect(etape({ exemplaire: exemplaire({ statut: "publie" }) })).toBe("en_ligne");
  });
  it("demande de recommander après une vente, sauf s'il en reste", () => {
    const vendu = { vendu: "2026-12-29T10:00:00Z", dejaVendus: 1 };
    expect(etape(vendu)).toBe("recommander");
    expect(etape({ ...vendu, enMain: 2 })).toBe("photos");
    expect(etape({ ...vendu, vendu: null, commandes: 1 })).toBe("attendre");
    expect(etape({ dejaVendus: 1 })).toBe("fini");
  });
  it("fait retirer l'annonce dès que Temu n'a plus l'objet ou la taille", () => {
    const enLigne = { exemplaire: exemplaire({ statut: "publie" }) };
    for (const etat of ["taille_epuisee", "epuise", "retire"] as const) expect(etape({ ...enLigne, stock: { ...base.stock, etat } })).toBe("retirer");
    expect(etape({ ...enLigne, stock: { ...base.stock, etat: "epuise" }, laisse: true })).toBe("en_ligne");
    // Pas encore en ligne : rien à retirer.
    expect(etape({ exemplaire: exemplaire(), stock: { ...base.stock, etat: "epuise" } })).toBe("vinted");
  });
});

describe("classement", () => {
  it("met l'avis de l'équipe devant, puis le bénéfice, puis les ventes Temu", () => {
    const o = (id: string, x: Partial<Objet>) => ({ id, interdit: false, verdict: null, resteCents: null, nbVentes: 0, ...x }) as Objet;
    const liste = classer([
      o("copie", { interdit: true, resteCents: 5000 }), o("inconnu", { nbVentes: 10 }), o("connu", { nbVentes: 9000 }),
      o("perte", { resteCents: -300 }), o("gain", { resteCents: 800 }), o("non", { verdict: { cle: "non", phrase: "" }, resteCents: 900 }), o("oui", { verdict: { cle: "oui", phrase: "" }, resteCents: 500 }),
    ]);
    expect(liste.map((x) => x.id)).toEqual(["oui", "gain", "perte", "connu", "inconnu", "non", "copie"]);
  });
});
