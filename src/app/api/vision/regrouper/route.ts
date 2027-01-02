import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { VISION_MODEL as MODEL, VISION_SYSTEM_PROMPT, VisionOutputSchema, VisionRequestSchema } from "@/lib/vision/schema";
import { consumeAi } from "@/lib/acces/ia";
import { buildSegments } from "@/lib/vision/segments";
import type { VisionErrorCode } from "@/lib/vision/types";

/**
 * Reconnaissance visuelle des vêtements d'une séance.
 *
 * Le navigateur envoie des JPEG réduits (~768 px, sans EXIF ni GPS) ; la clé
 * ANTHROPIC_API_KEY ne quitte jamais le serveur. Modèle économique (Haiku) :
 * environ un centime pour 100 photos.
 */
export const maxDuration = 120;


const timeFmt = new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit", second: "2-digit", timeZone: "Europe/Paris" });

function fail(code: VisionErrorCode, message: string, status: number) {
  return Response.json({ error: { code, message } }, { status });
}

export async function POST(request: Request) {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) return fail("non_configure", "La reconnaissance visuelle n’est pas encore activée (clé manquante).", 503);

  let knownBrands: string[] = [];
  if (isSupabaseConfigured) {
    const supabase = await createClient();
    const { data } = (await supabase?.auth.getUser()) ?? { data: null };
    if (!data?.user) return fail("non_connecte", "Reconnectez-vous pour lancer l’analyse.", 401);
    // Marques déjà vendues : la liste s'enrichit à chaque article enregistré.
    const { data: brands } = (await supabase?.from("brands").select("name").limit(200)) ?? { data: null };
    knownBrands = (brands ?? []).map((b) => b.name);
  }

  const parsed = VisionRequestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return fail("requete_invalide", "Photos illisibles pour l’analyse.", 400);
  const { photos, expectedGarments, defaultBrand } = parsed.data;
  const refus = await consumeAi(photos.length);
  if (refus) return fail("limite", refus, 403);

  const content: Anthropic.ContentBlockParam[] = [];
  for (const p of photos) {
    const when = p.takenAt ? timeFmt.format(new Date(p.takenAt)) : "heure inconnue";
    content.push({ type: "text", text: `Photo ${p.index} · ${when}` });
    content.push({ type: "image", source: { type: "base64", media_type: "image/jpeg", data: p.jpegBase64 } });
  }
  content.push({
    type: "text",
    text:
      `Voici ${photos.length} photos, numérotées de ${photos[0].index} à ${photos.at(-1)!.index}. ` +
      (expectedGarments
        ? `La personne pense avoir photographié ${expectedGarments} vêtement(s) ; si tu vois clairement un autre nombre, suis ce que tu vois. `
        : photos.length <= 8
          ? "C’est une petite séance : elle n’a peut-être photographié qu’un seul vêtement. "
          : "") +
      (defaultBrand ? `Tous ces vêtements sont normalement de la marque ${defaultBrand}, sauf si une étiquette dit clairement autre chose. ` : "") +
      (knownBrands.length ? `Marques que cette personne vend souvent : ${knownBrands.join(", ")}. ` : "") +
      "Regroupe-les par vêtement.",
  });

  const client = new Anthropic({ apiKey });
  try {
    const response = await client.messages.parse({
      model: MODEL,
      max_tokens: 16000,
      output_config: { effort: "high", format: zodOutputFormat(VisionOutputSchema) },
      system: VISION_SYSTEM_PROMPT,
      messages: [{ role: "user", content }],
    });
    if (response.stop_reason === "refusal" || !response.parsed_output) {
      return fail("erreur_modele", "L’analyse n’a pas abouti pour ce lot de photos.", 502);
    }
    const result = buildSegments(
      photos.map((p) => p.index),
      response.parsed_output,
    );
    return Response.json(result);
  } catch (error) {
    if (error instanceof Anthropic.AuthenticationError) {
      return fail("non_configure", "La clé de reconnaissance visuelle est refusée : vérifiez-la dans Vercel.", 503);
    }
    if (error instanceof Anthropic.RateLimitError) {
      return fail("erreur_modele", "Trop de demandes en même temps, réessayez dans une minute.", 429);
    }
    if (error instanceof Anthropic.APIError) {
      console.error("vision: erreur API", error.status, error.message);
      return fail("erreur_modele", "Le service de reconnaissance visuelle ne répond pas.", 502);
    }
    console.error("vision: erreur", error);
    return fail("erreur_modele", "Erreur inattendue pendant l’analyse.", 500);
  }
}
