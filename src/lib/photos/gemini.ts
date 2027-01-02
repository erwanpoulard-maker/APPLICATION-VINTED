import "server-only";

import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import { VISION_MODEL } from "@/lib/vision/schema";
import { buildGeminiBody, readGeminiImage } from "./gemini-format";

/**
 * Fond d'une photo refait par Gemini. Le prompt est celui de la personne,
 * transmis mot pour mot : rien n'y est ajouté, traduit ou corrigé.
 */
const MODEL = process.env.GEMINI_IMAGE_MODEL || "gemini-nano-banana-3";

export class GeminiError extends Error {}

export async function askGemini(prompt: string, image: { mimeType: string; base64: string }): Promise<{ mimeType: string; base64: string }> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new GeminiError("Gemini n’est pas encore branché : il manque la clé GEMINI_API_KEY dans Vercel.");
  const base = process.env.GEMINI_BASE_URL || "https://generativelanguage.googleapis.com";
  let res: Response;
  try {
    res = await fetch(`${base}/v1/models/${MODEL}:generateContent`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify(buildGeminiBody(prompt, image)),
      signal: AbortSignal.timeout(80_000),
    });
  } catch {
    throw new GeminiError("Gemini ne répond pas, réessayez.");
  }
  if (!res.ok) {
    console.error("gemini:", res.status, (await res.text().catch(() => "")).slice(0, 500));
    if (res.status === 401 || res.status === 403) throw new GeminiError("Google refuse la clé Gemini : vérifiez-la dans Vercel.");
    if (res.status === 429) throw new GeminiError("Quota Gemini atteint : vérifiez que la facturation est activée chez Google, ou réessayez plus tard.");
    throw new GeminiError(`Gemini a répondu une erreur (${res.status}), réessayez.`);
  }
  const out = readGeminiImage(await res.json().catch(() => null));
  if (!out) throw new GeminiError("Gemini n’a pas renvoyé d’image. Essayez une autre photo ou changez votre prompt.");
  return out;
}

const CheckSchema = z.object({
  same_article: z.boolean().describe("true seulement si l'article est le même dans les deux images : forme, couleur, matière, motif, logo, texte, plis marqués, usure et défauts"),
  differences: z.array(z.string()).describe("Ce qui a changé SUR L'ARTICLE, en français simple, vide si rien. Ne parle pas du fond."),
});

/** Compare l'article avant et après, à part de Gemini. L'annonce doit montrer l'article tel qu'il est. */
export async function compareArticle(before: { mimeType: string; base64: string }, after: { mimeType: string; base64: string }): Promise<{ same: boolean; differences: string[] }> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) throw new GeminiError("Le contrôle de la photo n’est pas activé (clé ANTHROPIC_API_KEY manquante).");
  const block = (i: { mimeType: string; base64: string }): Anthropic.ContentBlockParam => ({
    type: "image",
    source: { type: "base64", media_type: i.mimeType as "image/jpeg", data: i.base64 },
  });
  try {
    const response = await new Anthropic({ apiKey }).messages.parse({
      model: VISION_MODEL,
      max_tokens: 4000,
      output_config: { effort: "medium", format: zodOutputFormat(CheckSchema) },
      system:
        "Tu contrôles une photo d'annonce de seconde main dont le fond a été changé. Seul le fond a le droit de changer. Compare l'article avec soin : un défaut effacé, une couleur modifiée, un détail ajouté, un vêtement défroissé ou porté par quelqu'un font same_article = false. Le cadrage, l'ombre au sol et une légère différence de lumière sont acceptés.",
      messages: [{ role: "user", content: [{ type: "text", text: "Avant :" }, block(before), { type: "text", text: "Après :" }, block(after)] }],
    });
    const out = response.parsed_output;
    if (!out) throw new Error("réponse illisible");
    return { same: out.same_article, differences: out.differences.map((d) => d.trim()).filter(Boolean) };
  } catch (error) {
    console.error("contrôle du fond:", error);
    throw new GeminiError("Le contrôle de l’article n’a pas abouti, réessayez.");
  }
}

const EntieresSchema = z.object({
  photos: z.array(
    z.object({
      numero: z.number().int(),
      cadrage: z
        .enum(["entier_deplie", "plie", "porte", "gros_plan"])
        .describe("entier_deplie : tout le vêtement est étalé et visible. plie : une partie est repliée sur l'autre. porte : une personne le porte. gros_plan : une partie dépasse du cadre."),
      cote: z.enum(["face", "dos", "inconnu"]),
    }),
  ),
});

/** Parmi les photos d'un article, celles qui montrent le vêtement déplié en entier, de face et de dos (rang dans la liste, ou null). */
export async function trouverEntieres(photos: { mimeType: string; base64: string }[]): Promise<{ face: number | null; dos: number | null }> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) throw new GeminiError("Clé ANTHROPIC_API_KEY manquante.");
  const response = await new Anthropic({ apiKey }).messages.parse({
    model: VISION_MODEL,
    max_tokens: 2000,
    output_config: { effort: "low", format: zodOutputFormat(EntieresSchema) },
    system:
      "Tu reçois les photos numérotées d'un seul vêtement de seconde main. Décris chaque photo : son cadrage, puis le côté montré. Le piège est le vêtement PLIÉ, photographié en entier : il compte comme plié. Un pantalon est entier_deplie seulement si on voit la ceinture sur toute sa largeur et les DEUX jambes côte à côte, droites, jusqu'aux deux ourlets ; une seule jambe visible, des jambes superposées ou repliées en biais : plie. Un haut est entier_deplie seulement si ses deux manches sont étalées de chaque côté ; replié en carré ou en rectangle : plie. Face d'un pantalon : braguette, bouton, poches en biais. Dos : deux poches plaquées, patch de ceinture.",
    messages: [
      {
        role: "user",
        content: photos.flatMap((p, k): Anthropic.ContentBlockParam[] => [
          { type: "text", text: `Photo ${k + 1}` },
          { type: "image", source: { type: "base64", media_type: p.mimeType as "image/jpeg", data: p.base64 } },
        ]),
      },
    ],
  });
  const out = response.parsed_output;
  if (!out) throw new GeminiError("Les photos n’ont pas pu être lues.");
  const entiere = (cote: "face" | "dos") => {
    const n = out.photos.find((p) => p.cadrage === "entier_deplie" && p.cote === cote)?.numero ?? 0;
    return n >= 1 && n <= photos.length ? n - 1 : null;
  };
  return { face: entiere("face"), dos: entiere("dos") };
}

const MannequinSchema = z.object({
  differences: z.array(z.string()).describe("Ce qui n'est plus pareil SUR LE VÊTEMENT, en français simple, une différence par phrase courte. Vide si tout correspond."),
});

/** Photo mannequin : le vêtement porté est-il bien celui des vraies photos ? Ne juge ni le mannequin, ni le décor, ni les autres habits. */
export async function compareMannequin(vraies: { mimeType: string; base64: string }[], image: { mimeType: string; base64: string }): Promise<string[]> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) throw new GeminiError("Le contrôle de la photo n’est pas activé (clé ANTHROPIC_API_KEY manquante).");
  const block = (i: { mimeType: string; base64: string }): Anthropic.ContentBlockParam => ({
    type: "image",
    source: { type: "base64", media_type: i.mimeType as "image/jpeg", data: i.base64 },
  });
  const response = await new Anthropic({ apiKey }).messages.parse({
    model: VISION_MODEL,
    max_tokens: 4000,
    output_config: { effort: "medium", format: zodOutputFormat(MannequinSchema) },
    system:
      "Tu contrôles une image créée par IA : un mannequin porte un vêtement de seconde main. Compare CE vêtement avec ses vraies photos, prises à plat : couleur et délavage, coupe, longueur, poches, coutures, boutons, fermeture, logos, étiquettes, motifs, trous ou taches visibles. Signale seulement ce qui tromperait un acheteur. Les plis du tissu porté, la lumière, le fond, le mannequin et ses autres habits ne comptent pas, ni ce qui est caché par la pose.",
    messages: [{ role: "user", content: [{ type: "text", text: "Vraies photos :" }, ...vraies.map(block), { type: "text", text: "Image créée :" }, block(image)] }],
  });
  if (!response.parsed_output) throw new GeminiError("Le contrôle de la photo n’a pas abouti.");
  return response.parsed_output.differences.map((d) => d.trim()).filter(Boolean);
}
