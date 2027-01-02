/** Format des échanges avec l'API Gemini (generateContent), sans dépendance : testé tel quel. */

export const OUTPUT_TYPES = ["image/jpeg", "image/png", "image/webp"];

/** Le prompt part exactement comme il a été écrit, seul texte de la demande. */
export function buildGeminiBody(prompt: string, image: { mimeType: string; base64: string }) {
  return {
    contents: [{ parts: [{ text: prompt }, { inline_data: { mime_type: image.mimeType, data: image.base64 } }] }],
    generationConfig: { responseModalities: ["TEXT", "IMAGE"] },
  };
}

type Part = { thought?: boolean; inlineData?: { mimeType?: string; data?: string }; inline_data?: { mime_type?: string; data?: string } };

/** Dernière image finale de la réponse (les images de réflexion sont ignorées). */
export function readGeminiImage(json: unknown): { mimeType: string; base64: string } | null {
  const parts = (json as { candidates?: { content?: { parts?: Part[] } }[] } | null)?.candidates?.[0]?.content?.parts;
  if (!Array.isArray(parts)) return null;
  for (const p of [...parts].reverse()) {
    if (p?.thought) continue;
    const mimeType = p?.inlineData?.mimeType ?? p?.inline_data?.mime_type;
    const base64 = p?.inlineData?.data ?? p?.inline_data?.data;
    if (mimeType && base64 && OUTPUT_TYPES.includes(mimeType)) return { mimeType, base64 };
  }
  return null;
}

/** Photos qui prouvent quelque chose (étiquette, défaut, mesure) : leur fond n'est jamais refait, l'original reste. */
export const VUES_PREUVE: ReadonlySet<string> = new Set(["etiquette_marque", "etiquette_taille", "etiquette_composition", "defaut", "mesure"]);
