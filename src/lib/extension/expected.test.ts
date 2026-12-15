import { describe, expect, it } from "vitest";
import { browserKind, compareVersions, extensionsPage } from "./expected";

const UA = {
  chrome: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36",
  edge: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36 Edg/143.0.0.0",
  firefox: "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:146.0) Gecko/20100101 Firefox/146.0",
  safari: "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/19.0 Safari/605.1.15",
  iphone: "Mozilla/5.0 (iPhone; CPU iPhone OS 19_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/143.0 Mobile/15E148 Safari/604.1",
  android: "Mozilla/5.0 (Linux; Android 16) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36",
};

describe("extension attendue", () => {
  it("compare les versions chiffre par chiffre", () => {
    expect(compareVersions("1.2.0", "1.3.0")).toBe(-1);
    expect(compareVersions("1.10.0", "1.9.9")).toBe(1);
    expect(compareVersions("1.3", "1.3.0")).toBe(0);
  });
  it("reconnaît les navigateurs qui acceptent l'extension", () => {
    expect(browserKind(UA.chrome)).toBe("chrome");
    expect(browserKind(UA.edge)).toBe("edge");
    expect(browserKind(UA.firefox)).toBe("other");
    expect(browserKind(UA.safari)).toBe("other");
    expect(browserKind(UA.iphone)).toBe("phone");
    expect(browserKind(UA.android)).toBe("phone");
    expect(browserKind(UA.safari, true)).toBe("phone");
    expect(extensionsPage("edge")).toBe("edge://extensions");
    expect(extensionsPage("chrome")).toBe("chrome://extensions");
  });
});
