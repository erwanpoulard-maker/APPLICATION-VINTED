import { describe, expect, it } from "vitest";
import { parseBlocks, parseInline, plainText } from "./blocks";
import { DEFAULT_SHEETS } from "./defaults";
import { adviceForItem } from "./for-item";
import { formatMonths, monthPlan, nextSellMonth, SEASON_GROUPS, seasonGroupFor, seasonHint } from "./seasons";
import { isAdviceTheme } from "./themes";

describe("fiches fournies", () => {
  it("ont un identifiant unique et un thème connu", () => {
    const slugs = DEFAULT_SHEETS.map((s) => s.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const s of DEFAULT_SHEETS) {
      expect(isAdviceTheme(s.theme)).toBe(true);
      expect(s.summary.length).toBeGreaterThan(10);
      expect(s.slug).not.toBe("nouvelle");
    }
  });

  it("ne reprennent ni lien d'affiliation ni numéro de téléphone", () => {
    for (const s of DEFAULT_SHEETS) {
      const all = `${s.title} ${s.summary} ${s.body}`;
      expect(all).not.toMatch(/https?:\/\//);
      expect(all).not.toMatch(/code=|invite\/|BABAVINTEE/i);
      expect(all).not.toMatch(/\+\d{2}\s?\d/);
    }
  });

  it("rappellent que la fiscalité ne remplace pas un comptable", () => {
    for (const s of DEFAULT_SHEETS.filter((x) => ["dac7", "micro-entreprise", "tva"].includes(x.slug))) {
      expect(s.body).toMatch(/ne remplace pas l’avis d’un comptable/);
    }
  });
});

describe("texte d'une fiche", () => {
  it("découpe intertitres, listes et paragraphes", () => {
    const blocks = parseBlocks("Intro\nsuite\n\n## Titre\n- un\n- **deux**\nfin");
    expect(blocks.map((b) => b.kind)).toEqual(["paragraph", "heading", "list", "paragraph"]);
    expect(blocks[2]).toEqual({ kind: "list", items: [[{ text: "un", bold: false }], [{ text: "deux", bold: true }]] });
  });

  it("gère le gras au milieu d'une phrase", () => {
    expect(parseInline("a **b** c")).toEqual([
      { text: "a ", bold: false },
      { text: "b", bold: true },
      { text: " c", bold: false },
    ]);
  });

  it("donne un texte brut pour la recherche", () => {
    expect(plainText("## Titre\n- **gras**")).toBe("Titre\ngras");
  });
});

describe("calendrier des saisons", () => {
  it("chaque mois a quelque chose à publier", () => {
    for (let m = 1; m <= 12; m++) expect(monthPlan(m).publish.length).toBeGreaterThan(0);
  });

  it("écrit les plages de mois, y compris à cheval sur l'année", () => {
    expect(formatMonths([9, 10, 11, 12, 1])).toBe("septembre à janvier");
    expect(formatMonths([3, 4, 5, 9, 10])).toBe("mars à mai et septembre à octobre");
    expect(formatMonths([11, 12, 1, 2])).toBe("novembre à février");
  });

  it("reconnaît l'article par le bout le plus précis de la catégorie", () => {
    expect(seasonGroupFor({ category: "Hommes > Vêtements > Manteaux et vestes > Vestes en jean" })?.key).toBe("mi_saison");
    expect(seasonGroupFor({ category: "Hommes > Vêtements > Manteaux et vestes > Doudounes" })?.key).toBe("manteaux");
    expect(seasonGroupFor({ category: "Hommes > Vêtements > Maillots de bain > Shorts de bain" })?.key).toBe("maillots");
    expect(seasonGroupFor({ category: "Femmes > Vêtements > Hauts et t-shirts > Chemises" })?.key).toBe("ete");
    expect(seasonGroupFor({ title: "Pull Tommy Hilfiger losanges" })?.key).toBe("maille");
    expect(seasonGroupFor({ title: "Casquette" })).toBeNull();
  });

  it("dit si l'article est de saison", () => {
    expect(seasonHint({ title: "Doudoune The North Face" }, 12)?.inSeason).toBe(true);
    const off = seasonHint({ title: "Maillot de bain" }, 12);
    expect(off?.inSeason).toBe(false);
    expect(off?.text).toContain("avril à juillet");
    expect(seasonHint({ title: "Jean Levi's 501" }, 3)?.inSeason).toBe(true);
  });

  it("donne le prochain mois de vente", () => {
    const veste = SEASON_GROUPS.find((g) => g.key === "mi_saison")!;
    expect(nextSellMonth(veste, 7)).toBe(9);
    expect(nextSellMonth(veste, 1)).toBe(3);
  });
});

describe("conseils pour un article", () => {
  it("propose le Grade B pour un article avec défaut", () => {
    expect(adviceForItem({ title: "Jean", defects: ["petite tache"], hasPrice: true }).map((a) => a.slug)).toEqual(["grade-b"]);
  });

  it("propose les critères des pulls et le lavage de la laine", () => {
    const slugs = adviceForItem({ category: "Hommes > Vêtements > Sweats et pulls > Pulls", material: "100 % laine", hasPrice: true }).map((a) => a.slug);
    expect(slugs).toEqual(["pulls-printed", "lavage-defroissage"]);
  });

  it("rappelle de fixer un prix s'il manque", () => {
    expect(adviceForItem({ title: "T-shirt", hasPrice: false }).map((a) => a.slug)).toEqual(["prix-simples"]);
  });

  it("toutes les fiches proposées existent", () => {
    const known = new Set(DEFAULT_SHEETS.map((s) => s.slug));
    const all = adviceForItem({ title: "Pull doudoune", material: "laine", defects: ["trou"], hasPrice: false });
    for (const a of all) expect(known.has(a.slug)).toBe(true);
  });
});
