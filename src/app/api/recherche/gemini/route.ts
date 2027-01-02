import { createHash, randomUUID } from "node:crypto";
import { retouchPathsOf } from "@/lib/data/queries";
import { compareArticle, GeminiError } from "@/lib/photos/gemini";
import { VUES_PREUVE } from "@/lib/photos/gemini-format";
import { rangerMannequin } from "@/lib/data/mannequin";
import { MAX_GEMINI, readCaptures, readGemini, writeImages } from "@/lib/sourcing/listing";
import { sourcingContext } from "@/lib/sourcing/store";
import type { Json } from "@/lib/supabase/database.types";
import { corps, handle, idDe } from "../_auth";

/**
 * Une image rendue par votre Gemini, rangée au bon endroit :
 *   - faite depuis la photo Temu : un aperçu, gardé avec l'objet. Il ne part jamais sur Vinted ;
 *   - faite depuis une de VOS photos : le nouveau fond de cette photo, seulement si l'article est resté le même.
 *     L'original est gardé et revient en un clic ;
 *   - photo mannequin : un aperçu, gardé avec l'article. Il n'entre dans l'annonce que si la personne l'ajoute.
 */
export const maxDuration = 90;
const MAX_BYTES = 3_200_000;
const FOND = { v: 1, intensity: 0, light: false, color: false, straighten: false, angle: null, crop: false, background: false, gemini: true };

function jpegDe(v: unknown): Buffer | null {
  const m = typeof v === "string" ? v.match(/^data:image\/jpeg;base64,([A-Za-z0-9+/]+=*)$/) : null;
  const b = m ? Buffer.from(m[1], "base64") : null;
  return b && b.length <= MAX_BYTES && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff ? b : null;
}

type Contexte = NonNullable<Awaited<ReturnType<typeof sourcingContext>>>;

async function apercu({ supabase, accountId }: Contexte, id: string, image: Buffer) {
  const { data: objet } = await supabase.from("sourcing_products").select("captures").eq("id", id).maybeSingle();
  if (!objet) return { error: "Objet introuvable." };
  const path = `${accountId}/temu-${id}/gemini-${randomUUID()}.jpg`;
  const depot = supabase.storage.from("photos");
  const { error } = await depot.upload(path, image, { contentType: "image/jpeg" });
  if (error) return { error: "Image non enregistrée, réessayez." };
  const toutes = [{ path, sha: createHash("sha256").update(image).digest("hex") }, ...readGemini(objet.captures)];
  const { error: e } = await supabase.from("sourcing_products").update({ captures: writeImages(readCaptures(objet.captures), toutes) as unknown as Json }).eq("id", id);
  const enTrop = e ? [path] : toutes.slice(MAX_GEMINI).map((x) => x.path);
  if (enTrop.length) await depot.remove(enTrop);
  return e ? { error: "Image non enregistrée, réessayez." } : { ok: true };
}

async function fond({ supabase }: Contexte, id: string, image: Buffer, vignette: Buffer | null) {
  const { data: photo } = await supabase.from("photos").select("display_path, view, item_id").eq("id", id).maybeSingle();
  if (!photo?.display_path || !photo.item_id) return { error: "Photo introuvable." };
  if (VUES_PREUVE.has(photo.view ?? "")) return { ok: true, refuse: "cette photo sert de preuve, l’originale est gardée" };
  const depot = supabase.storage.from("photos");
  const { data: avant } = await depot.download(photo.display_path);
  if (!avant) return { error: "Photo introuvable." };
  const type = avant.type === "image/jpeg" ? "image/jpeg" : "image/webp";
  const avis = await compareArticle(
    { mimeType: type, base64: Buffer.from(await avant.arrayBuffer()).toString("base64") },
    { mimeType: "image/jpeg", base64: image.toString("base64") },
  );
  if (!avis.same) return { ok: true, refuse: avis.differences.slice(0, 3).join(", ") || "l’article n’est plus le même" };
  const paths = retouchPathsOf(photo.display_path);
  for (const [path, b] of [[paths.display, image], [paths.thumb, vignette ?? image]] as const) {
    const { error } = await depot.upload(path, b, { upsert: true, contentType: "image/jpeg", cacheControl: "0" });
    if (error) return { error: "Image non enregistrée, réessayez." };
  }
  const { error } = await supabase.from("photos").update({ retouch: { ...FOND, at: new Date().toISOString() } }).eq("id", id);
  return error ? { error: "Image non enregistrée, réessayez." } : { ok: true };
}

export async function POST(request: Request) {
  return handle(async () => {
    const { id: brut, source, image, vignette, dos, photos } = await corps(request);
    const id = idDe(brut);
    const jpeg = jpegDe(image);
    const c = await sourcingContext();
    if (!id || !c) return { error: "Objet inconnu." };
    if (!jpeg) return { error: "Image illisible ou trop lourde." };
    try {
      if (source === "mannequin") {
        // La face, puis le dos quand Gemini a rendu les deux.
        const d = dos && typeof dos === "object" ? (dos as { image?: unknown; vignette?: unknown }) : {};
        const images = [[image, vignette], [d.image, d.vignette]].flatMap(([i, v]) => {
          const grande = jpegDe(i);
          return grande ? [{ image: grande, vignette: jpegDe(v) ?? grande }] : [];
        });
        return await rangerMannequin(c, id, (Array.isArray(photos) ? photos : []).flatMap((p) => idDe(p) ?? []), images);
      }
      return source === "photo" ? await fond(c, id, jpeg, jpegDe(vignette)) : await apercu(c, id, jpeg);
    } catch (error) {
      if (error instanceof GeminiError) return { error: error.message };
      throw error;
    }
  });
}
