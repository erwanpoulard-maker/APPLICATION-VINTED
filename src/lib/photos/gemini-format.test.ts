import { describe, expect, it } from "vitest";
import { buildGeminiBody, readGeminiImage } from "./gemini-format";
import { hasGeminiBackground } from "./retouch";

describe("fond avec Gemini", () => {
  it("transmet le prompt mot pour mot, sans rien ajouter", () => {
    const prompt = "  Fond blanc,\n\nombre douce…  « rien d’autre » ";
    const parts = buildGeminiBody(prompt, { mimeType: "image/jpeg", base64: "AA" }).contents[0].parts;
    expect(parts.filter((p) => "text" in p)).toEqual([{ text: prompt }]);
    expect(parts).toHaveLength(2);
  });
  it("prend l'image finale, pas celle de réflexion", () => {
    const img = (data: string, thought?: boolean) => ({ thought, inlineData: { mimeType: "image/png", data } });
    expect(readGeminiImage({ candidates: [{ content: { parts: [img("a", true), { text: "ok" }, img("b")] } }] })).toEqual({ mimeType: "image/png", base64: "b" });
    expect(readGeminiImage({ candidates: [{ content: { parts: [img("a", true)] } }] })).toBeNull();
    expect(readGeminiImage(null)).toBeNull();
  });
  it("reconnaît une photo au fond refait", () => {
    expect(hasGeminiBackground({ gemini: true })).toBe(true);
    expect(hasGeminiBackground({ intensity: 1 })).toBe(false);
    expect(hasGeminiBackground({ gemini: true, declined: true })).toBe(false);
  });
});
