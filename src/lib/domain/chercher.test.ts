import { describe, expect, it } from "vitest";
import { chercherArticles } from "./chercher";

const article = (code: string, numero: string | null, mots: string) => ({ code, numero, mots });
const TOUS = [
  article("A-0020", "A12", "Pull torsadé écru Ralph Lauren M"),
  article("A-0019", "A1", "Jean Levi’s 501 bleu W32"),
  article("A-0018", "A10", "Sweat Champion gris L"),
  article("A-0017", null, "Chemise à carreaux A1 Paris"),
];
const codes = (mot: string) => chercherArticles(TOUS, mot).map((a) => a.code);

describe("chercher un article", () => {
  it("met le numéro exact devant, puis ceux qui commencent pareil, puis les titres", () => {
    expect(codes("a1")).toEqual(["A-0019", "A-0018", "A-0020", "A-0017"]);
    expect(codes("n° A12")).toEqual(["A-0020"]);
  });

  it("trouve un titre sans accents, sans apostrophe et dans le désordre", () => {
    expect(codes("lauren torsade")).toEqual(["A-0020"]);
    expect(codes("levis")).toEqual(["A-0019"]);
  });

  it("accepte aussi l'identifiant technique, et rend tout quand rien n'est tapé", () => {
    expect(codes("a-0018")).toEqual(["A-0018"]);
    expect(codes("  ")).toHaveLength(4);
    expect(codes("doudoune")).toEqual([]);
  });
});
