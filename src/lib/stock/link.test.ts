import { describe, expect, it } from "vitest";
import { isStockLink, parseTemuLink } from "./link";

describe("parseTemuLink", () => {
  it("page produit copiée dans Chrome : sans les paramètres de suivi", () => {
    expect(parseTemuLink("https://www.temu.com/fr/pull-col-roule-g-601099512345678.html?_x_ads_channel=x&refer_page_sn=10032")).toEqual({
      url: "https://www.temu.com/fr/pull-col-roule-g-601099512345678.html",
      goodsId: "601099512345678",
      share: false,
    });
  });
  it("lien « Partager » de l'application, collé avec du texte autour", () => {
    expect(parseTemuLink("Regarde ça sur Temu ! https://temu.to/k/eabc123XYZ super prix")).toEqual({ url: "https://temu.to/k/eabc123XYZ", goodsId: null, share: true });
    expect(parseTemuLink("http://temu.to/k/abc")?.url).toBe("https://temu.to/k/abc");
  });
  it("forme « goods_id= »", () => {
    expect(parseTemuLink("https://www.temu.com/goods.html?goods_id=601099512345678&x=1")).toMatchObject({ url: "https://www.temu.com/goods.html?goods_id=601099512345678", goodsId: "601099512345678" });
  });
  it("refuse ce qui n'est pas un produit Temu", () => {
    expect(parseTemuLink("https://evil.example/-g-601099512345678.html")).toBeNull();
    expect(parseTemuLink("https://www.temu.com/fr/search_result.html?search_key=pull")).toBeNull();
    expect(parseTemuLink("https://temu.com.evil.example/-g-601099512345678.html")).toBeNull();
    expect(parseTemuLink("pull col roulé")).toBeNull();
    expect(parseTemuLink("https://temu.to/")).toBeNull();
  });
  it("isStockLink", () => {
    expect(isStockLink("https://www.temu.com/fr/a-g-601099512345678.html")).toBe(true);
    expect(isStockLink(null)).toBe(false);
    expect(isStockLink("https://www.temu.com/fr/search_result.html?search_key=pull")).toBe(false);
  });
});
