import { consumeAi } from "@/lib/acces/ia";
import { askGemini, compareArticle, GeminiError } from "@/lib/photos/gemini";
import { createClient, getCurrentAccountId } from "@/lib/supabase/server";

/**
 * Fond d'une photo de la personne refait par Gemini, avec son prompt enregistré.
 * Rien n'est enregistré ici : la personne voit l'avant et l'après, puis choisit.
 */
export const maxDuration = 120;

/** Photos qui prouvent quelque chose (étiquette, défaut…) : l'original reste. */
const KEEP = new Set(["etiquette_marque", "etiquette_taille", "etiquette_composition", "defaut", "mesure"]);

export async function POST(request: Request) {
  const supabase = await createClient();
  const { data: auth } = (await supabase?.auth.getUser()) ?? { data: null };
  if (!supabase || !auth?.user) return Response.json({ error: "Reconnectez-vous." }, { status: 401 });
  const fail = (error: string, status = 400) => Response.json({ error }, { status });
  const body = (await request.json().catch(() => null)) as { photoId?: unknown } | null;
  const id = typeof body?.photoId === "string" && /^[0-9a-f-]{36}$/i.test(body.photoId) ? body.photoId : null;
  const accountId = await getCurrentAccountId();
  if (!id || !accountId) return fail("Photo inconnue.");

  const [{ data: photo }, { data: settings, error: settingsError }] = await Promise.all([
    supabase.from("photos").select("display_path, view, item_id").eq("id", id).maybeSingle(),
    supabase.from("account_settings").select("background_prompt").eq("account_id", accountId).maybeSingle(),
  ]);
  if (settingsError) return fail("La base doit d’abord recevoir le fichier ajout-produit-vers-annonce.sql.");
  const prompt = settings?.background_prompt;
  if (!prompt?.trim()) return fail("Écrivez et enregistrez d’abord votre prompt.");
  if (!photo?.display_path || !photo.item_id) return fail("Photo introuvable.");
  if (KEEP.has(photo.view ?? "")) return fail("Étiquette, défaut ou mesure : cette photo sert de preuve, gardez l’originale.");

  const refus = await consumeAi(60);
  if (refus) return fail(refus, 403);

  const { data: file } = await supabase.storage.from("photos").download(photo.display_path);
  if (!file) return fail("Photo introuvable, rechargez la page.");
  const mimeType = photo.display_path.endsWith(".webp") && file.type !== "image/jpeg" ? "image/webp" : "image/jpeg";
  const before = { mimeType, base64: Buffer.from(await file.arrayBuffer()).toString("base64") };
  try {
    const after = await askGemini(prompt, before);
    // Limite d'une réponse Vercel : 4,5 Mo.
    if (after.base64.length > 4_000_000) return fail("L’image de Gemini est trop lourde, réessayez.", 502);
    const check = await compareArticle(before, after);
    return Response.json({ image: `data:${after.mimeType};base64,${after.base64}`, same: check.same, differences: check.differences });
  } catch (error) {
    if (error instanceof GeminiError) return fail(error.message, 502);
    console.error("fond gemini:", error);
    return fail("Le changement de fond n’a pas abouti, réessayez.", 500);
  }
}
