import { describe, expect, it } from "vitest";
import { allCategories, chainOf, childrenOf, guessCategory, guessCategoryWithTitle, matchSize, resolveCategory, sizeDisplay, sizesFor } from "./vinted";
import { splitColors, vintedColor } from "./attributes";

describe("catalogue Vinted", () => {
  it("a des clés uniques et des chemins lisibles", () => {
    const all = allCategories();
    expect(new Set(all.map((c) => c.key)).size).toBe(all.length);
    expect(resolveCategory("f.vet.maillots.une_piece")?.path).toBe("Femmes > Vêtements > Maillots de bain > Une pièce");
    expect(resolveCategory("f.vet.sweats.sweats.sweats_manche")?.path).toBe("Femmes > Vêtements > Sweats et sweats à capuche > Sweats > Sweats manche ¾");
  });

  it("reprend l'arbre homme des captures", () => {
    expect(childrenOf("h").map((c) => c.label)).toEqual(
      expect.arrayContaining(["Vêtements", "Chaussures", "Sacs et sacoches", "Chapeaux et casquettes", "Soins"]),
    );
    expect(childrenOf("h.vet.jeans").map((c) => c.label)).toEqual(["Jeans skinny", "Jeans slim", "Jeans coupe droite"]);
    expect(childrenOf("h.vet.hauts").map((c) => c.label)).toEqual(["Chemises", "T-shirts", "Polos", "T-shirts sans manches"]);
    expect(resolveCategory("h.vet.maillots")?.isLeaf).toBe(true);
    expect(childrenOf("h.vet.sweats").map((c) => c.label)).toEqual(["Sweats", "Pulls et pulls à capuche", "Cardigans", "Vestes", "Autres"]);
  });

  it("reprend l'arbre femme des captures", () => {
    expect(childrenOf("f.vet.sweats").map((c) => c.label)).toEqual([
      "Sweats & sweats à capuche",
      "Sweats",
      "Kimonos",
      "Cardigans",
      "Boléros",
      "Vestes",
      "Autres pull-overs & sweat-shirts",
    ]);
    expect(childrenOf("f.vet.combinaisons").map((c) => c.label)).toEqual(["Combinaisons", "Combi Shorts", "Autres combinaisons & combishorts"]);
    expect(childrenOf("f.sacs").map((c) => c.label)).toContain("Fourre-tout et sacs marins");
    expect(childrenOf("f.vet.jeans").map((c) => c.label)).toEqual(["Jeans boyfriend", "Jeans évasés", "Jeans taille haute", "Jeans skinny", "Jeans droits", "Autre"]);
  });

  it("redirige les anciennes clés", () => {
    expect(resolveCategory("h.vet.maillots.shorts_de_bain")?.key).toBe("h.vet.maillots");
    expect(resolveCategory("h.vet.jeans.jeans_droits")?.key).toBe("h.vet.jeans.jeans_coupe_droite");
    expect(chainOf("h.vet.manteaux.doudounes")).toEqual(["h", "h.vet", "h.vet.manteaux", "h.vet.manteaux.vestes"]);
    // Sous-catégorie disparue : remonte à la parente, jamais au-dessus de la famille.
    expect(resolveCategory("h.vet.pantalons.cargo")?.key).toBe("h.vet.pantalons");
    // « Accessoires » n'existe pas chez Vinted dans Femmes/Hommes : rayon « Accessoires de mode ».
    expect(resolveCategory("f.accessoires")?.path).toBe("Accessoires de mode");
    expect(resolveCategory("f.vet.lingerie.soutiens_gorge")?.path).toBe("Femmes > Vêtements > Lingerie et pyjamas > Soutiens-gorge");
    expect(resolveCategory("f.chaussures.bottes.bottines")?.isLeaf).toBe(true);
    expect(resolveCategory("h.vet.manteaux.vestes")?.isLeaf).toBe(false);
    expect(resolveCategory("h.inconnu")).toBeNull();
  });

  it("hérite des tailles et des mesures", () => {
    const c = resolveCategory("f.vet.maillots.deux_pieces")!;
    expect(c.sizes).toBe("femme_lettres");
    expect(c.measures).toContain("hanches");
    expect(resolveCategory("h.vet.jeans.jeans_slim")?.sizes).toBe("jeans");
    expect(sizesFor("f.chaussures")).toContain("38,5");
    expect(sizesFor("h.vet.hauts.t_shirts")).toContain("8XL");
    expect(sizesFor("e.filles.robes")).toContain("3 mois / 62 cm");
  });

  it("donne les tailles de jeans comme Vinted", () => {
    const s = sizesFor("h.vet.jeans.jeans_slim");
    expect(s[0]).toBe("W23 - 32FR");
    expect(s).toContain("W54 - 64FR");
    expect(sizeDisplay("jeans", "W33 - 42FR")).toBe("W33 | FR 42");
  });

  it("devine la catégorie d'après la reconnaissance visuelle", () => {
    expect(guessCategory("maillot de bain une pièce", "femme")).toBe("f.vet.maillots.une_piece");
    expect(guessCategory("bikini", "femme")).toBe("f.vet.maillots.deux_pieces");
    expect(guessCategory("short de bain", "homme")).toBe("h.vet.maillots");
    expect(guessCategory("T-shirt", "homme")).toBe("h.vet.hauts.t_shirts");
    expect(guessCategory("t-shirt", null)).toBe("f.vet.hauts.t_shirts");
    expect(guessCategory("sweat à capuche", "homme")).toBe("h.vet.sweats.pulls_et_pulls_a_capuche");
    expect(guessCategory("veste en jean", "femme")).toBe("f.vet.manteaux.vestes");
    expect(guessCategory("jean slim", "homme")).toBe("h.vet.jeans.jeans_slim");
    expect(guessCategory("jean", "homme")).toBe("h.vet.jeans");
    expect(guessCategory("pull jacquard", "homme")).toBe("h.vet.sweats.pulls_et_pulls_a_capuche");
    expect(guessCategory("robe", "enfant")).toBe("e.filles.robes");
    expect(guessCategory("objet", "homme")).toBeNull();
  });

  it("toutes les règles de devinette pointent vers une vraie catégorie", () => {
    const types = ["bikini", "doudoune", "parka", "blazer", "costume", "trench", "manteau", "blouson", "survetement", "casquette", "bonnet", "sac a dos", "botte", "bottine", "mocassin", "pyjama", "chaussette", "cravate"];
    for (const t of types) for (const a of ["femme", "homme", "enfant"] as const) expect(guessCategory(t, a), `${t} ${a}`).not.toBeNull();
  });

  it("retrouve la taille Vinted à partir de l'étiquette", () => {
    expect(matchSize("f.vet.hauts.t_shirts", "M")).toBe("M / 38 / 10");
    expect(matchSize("f.vet.hauts.t_shirts", "38")).toBe("M / 38 / 10");
    expect(matchSize("h.vet.hauts.t_shirts", "xl")).toBe("XL");
    expect(matchSize("h.vet.hauts.t_shirts", "2XL")).toBe("XXL");
    expect(matchSize("h.vet.jeans.jeans_slim", "W32 L34")).toBe("W32/L34 - 42FR");
    expect(matchSize("h.vet.jeans.jeans_slim", "32/34")).toBe("W32/L34 - 42FR");
    expect(matchSize("h.vet.jeans.jeans_slim", "32")).toBe("W32 - 42FR");
    expect(matchSize("e.filles.robes", "8 ans")).toBe("8 ans / 128 cm");
    expect(matchSize("e.filles.robes", "128")).toBe("8 ans / 128 cm");
    expect(matchSize("e.filles.robes", "18 mois")).toBe("18 mois / 86 cm");
    expect(matchSize("f.vet.hauts.t_shirts", "taille bizarre")).toBe("taille bizarre");
  });
});

describe("couleurs Vinted", () => {
  it("range une couleur décrite dans la liste Vinted", () => {
    expect(vintedColor("bleu marine")).toBe("Marine");
    expect(vintedColor("gris chiné")).toBe("Gris");
    expect(vintedColor("gris anthracite")).toBe("Gris");
    expect(vintedColor("Bleu")).toBe("Bleu");
    expect(vintedColor("vert olive")).toBe("Kaki");
    expect(vintedColor("écru")).toBe("Crème");
    expect(vintedColor("bizarre")).toBeNull();
  });
  it("lit deux couleurs au plus", () => {
    expect(splitColors("bleu marine et blanc")).toEqual(["Marine", "Blanc"]);
    expect(splitColors("Noir, Rouge, Jaune")).toEqual(["Noir", "Rouge"]);
  });
});

describe("catégorie précisée par le titre", () => {
  it("descend dans la même famille", () => {
    expect(guessCategoryWithTitle("Pull", "Pull col V Tommy Hilfiger losanges", "femme")).toBe("f.vet.sweats.sweats.pulls_col_v");
    expect(guessCategoryWithTitle("Pull", "Pull col roulé laine", "femme")).toBe("f.vet.sweats.sweats.pulls_col_roule");
  });
  it("ne change pas de famille à cause d'un mot du titre", () => {
    expect(guessCategoryWithTitle("Pull", "Pull bleu jean délavé", "femme")).toBe("f.vet.sweats.sweats.autres_sweats");
    expect(guessCategoryWithTitle(null, "Robe fleurie", "femme")).toBe("f.vet.robes.autres_robes");
  });
});
