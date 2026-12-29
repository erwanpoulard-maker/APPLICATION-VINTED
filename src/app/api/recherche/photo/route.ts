import { sourcingContext } from "@/lib/sourcing/store";
import { lireVignette } from "@/lib/sourcing/vignettes";
import { idDe } from "../_auth";

/**
 * La vraie photo, à copier dans votre Gemini : celle de l'objet sur Temu, ou (source=photo) une des vôtres.
 * Seulement pour la personne connectée, et seulement ses objets et ses photos.
 */
const LARGEUR = 1200;

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const id = idDe(params.get("id"));
  const c = await sourcingContext();
  if (!c) return new Response(null, { status: 401 });
  if (!id) return new Response(null, { status: 400 });
  const image = (type: string, data: ArrayBuffer | Uint8Array<ArrayBuffer>) =>
    new Response(data, { headers: { "content-type": type, "cache-control": "private, max-age=300", "x-content-type-options": "nosniff" } });

  if (params.get("source") === "photo") {
    const { data: photo } = await c.supabase.from("photos").select("display_path").eq("id", id).maybeSingle();
    const { data: file } = photo?.display_path ? await c.supabase.storage.from("photos").download(photo.display_path) : { data: null };
    if (!file) return new Response(null, { status: 404 });
    return image(file.type === "image/jpeg" ? "image/jpeg" : "image/webp", await file.arrayBuffer());
  }
  const { data: objet } = await c.supabase.from("sourcing_products").select("image_url").eq("id", id).maybeSingle();
  const vue = objet ? await lireVignette(objet.image_url, LARGEUR) : null;
  return vue ? image(vue.type, new Uint8Array(Buffer.from(vue.base64, "base64"))) : new Response(null, { status: 404 });
}
